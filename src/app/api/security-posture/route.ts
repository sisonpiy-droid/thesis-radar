// Module 6 — Security & Trust Centre Posture API
// Reports ONLY implemented, verified controls — explicitly separating implemented,
// partially implemented, and unconfigured security controls. Never fabricates guarantees.

import { NextRequest, NextResponse } from 'next/server';
import { isAuthSecretConfigured, resolvePrincipal } from '@/lib/platform/auth';
import { isEncryptionKeyConfigured } from '@/lib/platform/crypto';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { isGeminiDirectConfigured } from '@/lib/platform/geminiDirect';
import { isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import {
  getDbStatusSummary,
  hasRoleAtLeast,
  listOrgAuditLogs,
  listOrgMembers,
} from '@/lib/platform/store';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

export type SecurityControlStatus = 'implemented' | 'partial' | 'unconfigured';

export interface SecurityControlItem {
  id: string;
  area: string;
  title: string;
  status: SecurityControlStatus;
  summary: string;
  verificationBasis: string;
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const rawDbStatus = getDbStatusSummary();
  const rawStorageDurability = getStorageDurabilityMeta();
  const authSecretOk = isAuthSecretConfigured();
  const encryptionKeyConfigured = isEncryptionKeyConfigured();
  const geminiConfigured = isGeminiDirectConfigured();
  const openRouterConfigured = isOpenRouterConfigured();
  const tavilyConfigured = Boolean(process.env.TAVILY_API_KEY?.trim());
  const exaConfigured = Boolean(process.env.EXA_API_KEY?.trim());
  const firecrawlConfigured = Boolean(process.env.FIRECRAWL_API_KEY?.trim());

  const isAdmin = principal.authenticated && principal.role === 'admin';
  const canViewDirectory = principal.authenticated && hasRoleAtLeast(principal.role, 'partner');

  const [orgMembers, auditLogs] = canViewDirectory
    ? await Promise.all([
        listOrgMembers(principal.orgId),
        listOrgAuditLogs(principal.orgId, 60),
      ])
    : [[], []];

  // Redact low-level host and raw error details for non-admin / unauthenticated callers
  const sanitizedWarning = rawDbStatus.durableProduction
    ? undefined
    : rawDbStatus.engine === 'sqlite-local-dev'
      ? 'Running in local normalized SQLite development mode.'
      : 'PostgreSQL unavailable; running in non-durable ephemeral preview mode.';

  const dbStatus = isAdmin
    ? rawDbStatus
    : {
        engine: rawDbStatus.engine,
        databaseConfigured: rawDbStatus.databaseConfigured,
        durableProduction: rawDbStatus.durableProduction,
        schemaVersion: rawDbStatus.schemaVersion,
        writeIntegrityMode: rawDbStatus.writeIntegrityMode,
        connectionHost: null,
        ...(sanitizedWarning ? { warning: sanitizedWarning } : {}),
      };

  const storageDurability = isAdmin
    ? rawStorageDurability
    : {
        durable: rawStorageDurability.durable,
        engine: rawStorageDurability.engine,
        writeIntegrityMode: rawStorageDurability.writeIntegrityMode,
        ...(rawStorageDurability.durable
          ? {}
          : sanitizedWarning
            ? { warning: sanitizedWarning }
            : {}),
      };

  const controls: SecurityControlItem[] = [
    {
      id: 'ctrl_postgres_durability',
      area: 'Persistence & Recovery',
      title: 'Durable Multi-Tenant PostgreSQL Storage',
      status: rawDbStatus.durableProduction ? 'implemented' : 'unconfigured',
      summary: rawDbStatus.durableProduction
        ? `Connected to managed PostgreSQL${isAdmin && rawDbStatus.connectionHost ? ` (${rawDbStatus.connectionHost})` : ''} on schema ${rawDbStatus.schemaVersion} with transactional write/read probe.`
        : `Currently running in ${rawDbStatus.engine} fallback (${(isAdmin ? rawDbStatus.warning : sanitizedWarning) ?? 'PostgreSQL unavailable'}).`,
      verificationBasis: 'Live runtime getDatabaseStatus() & /api/health?probe=1',
    },
    {
      id: 'ctrl_public_demo_access',
      area: 'Access Model',
      title: 'Public Demo Access (no login required)',
      status: 'implemented',
      summary:
        'Anyone can open the product and read the public, read-only demo organisation without signing in. The demo organisation cannot be written to: every mutation route requires a server-validated session and is rejected with 401 before any handler logic runs.',
      verificationBasis: 'test/security-remediation.test.mjs: anonymous GET succeeds; anonymous POST/PATCH/DELETE return 401',
    },
    {
      id: 'ctrl_visitor_session_isolation',
      area: 'Access Model',
      title: 'Isolated Anonymous Visitor Sessions',
      status: 'implemented',
      summary:
        'Each browser can start a server-issued visitor session: a private, expiring (3 days) organisation with no password. The organisation id is generated on the server and bound to a signed cookie; a client-supplied organisation id is never accepted as proof of ownership. One visitor cannot read or modify another visitor\'s records.',
      verificationBasis: 'test/security-remediation.test.mjs: two visitors cannot read each other\'s data; manipulated ids return not found',
    },
    {
      id: 'ctrl_route_policy',
      area: 'Access Control',
      title: 'Explicit Policy On Every API Route',
      status: 'implemented',
      summary:
        'Every API route handler is wrapped with an explicit policy (public, demo-read, member-read, write, ai, partner, system). Authorization, CSRF and quota checks run before the handler. A test fails if any route handler is added without a policy.',
      verificationBasis: 'test/security-remediation.test.mjs: route coverage test enumerates all route files',
    },
    {
      id: 'ctrl_csrf',
      area: 'Request Integrity',
      title: 'CSRF Protection For Cookie-Authenticated Mutations',
      status: 'implemented',
      summary:
        'State-changing requests with a session cookie must carry a same-origin proof (Origin host equals request host, or Sec-Fetch-Site same-origin) or the per-session x-csrf-token. Foreign origins are rejected. Cookies are also HttpOnly and SameSite=Lax.',
      verificationBasis: 'test/security-remediation.test.mjs: cross-origin mutation returns 403 CSRF_REJECTED',
    },
    {
      id: 'ctrl_rate_limit',
      area: 'Abuse Control',
      title: 'Rate Limits And Quotas On Writes And AI Endpoints',
      status: rawDbStatus.durableProduction ? 'implemented' : 'partial',
      summary: rawDbStatus.durableProduction
        ? 'Per-IP and per-session hourly limits are counted in the shared PostgreSQL database (atomic upsert), so they hold across serverless instances. AI and outbound-search routes have a stricter quota. New visitor sessions are limited per IP.'
        : 'The shared database limiter is not active in this runtime (no durable PostgreSQL); limits fall back to in-process counters, which do not hold across serverless instances.',
      verificationBasis: 'test/security-remediation.test.mjs: policy limits enforced; shared counter requires PostgreSQL (not exercised by unit tests)',
    },
    {
      id: 'ctrl_tenant_isolation',
      area: 'Fund-Level Isolation',
      title: 'Organisation Tenant Isolation (application level)',
      status: 'partial',
      summary:
        'Queries scope by org_id taken from the server-side session. There is no PostgreSQL row-level security as a second line of defence, so a missed org_id filter in new code would not be caught by the database.',
      verificationBasis: 'Automated cross-tenant tests (A2, 3.0, P7-3, P7-4, security-remediation); no RLS in migrations',
    },
    {
      id: 'ctrl_rbac',
      area: 'Access Control',
      title: 'Role-Based Access Control (Admin / Partner / Analyst / Viewer)',
      status: 'implemented',
      summary:
        'Writes need at least the analyst role; integrations, org and webhook changes need a real account with the partner role (visitor sessions are refused); scheduler and admin routes need an admin account or the scheduler token. Enforced in the route policy layer and inside handlers.',
      verificationBasis: 'test/security-remediation.test.mjs: decidePolicy matrix and route-level checks',
    },
    {
      id: 'ctrl_restricted_rooms',
      area: 'Document Access',
      title: 'Restricted-Room Record ACLs',
      status: 'implemented',
      summary:
        'canPrincipalAccessRecord() guards read, transactional upsert (both existing and target room), delete, and organisation export (?export=1) on restricted_room_id records (e.g., IC-confidential / board-sensitive rooms).',
      verificationBasis: 'Verified by automated ACL tests (ASC-09, P7-2)',
    },
    {
      id: 'ctrl_session_signing',
      area: 'Authentication',
      title: 'Signed HTTP-Only Session Cookies & Scrypt Password Hashing',
      status: authSecretOk ? 'implemented' : 'partial',
      summary: authSecretOk
        ? 'AUTH_SECRET is configured for stable cross-instance HMAC-SHA256 session cookie verification with per-user salted scrypt password hashes and sliding-window login/register rate limiting.'
        : 'AUTH_SECRET is not set; ephemeral per-process signing secret is active (sessions will not survive cold serverless restarts).',
      verificationBasis: 'Runtime process.env.AUTH_SECRET check & sliding-window auth rate limiters',
    },
    {
      id: 'ctrl_encryption',
      area: 'Encryption',
      title: 'Application-Level Secret Encryption at Rest',
      status: encryptionKeyConfigured ? 'partial' : 'unconfigured',
      summary: encryptionKeyConfigured
        ? 'CREDENTIAL_ENCRYPTION_KEY (or AUTH_SECRET fallback) is configured for AES-256-GCM encryption of stored integration credentials, alongside TLS in transit and provider-managed disk encryption. Client-side end-to-end encryption (E2EE) is NOT implemented.'
        : 'CREDENTIAL_ENCRYPTION_KEY / AUTH_SECRET is not configured; stored credential encryption is running on an ephemeral dev key only. Client-side E2EE is NOT implemented.',
      verificationBasis: 'Runtime isEncryptionKeyConfigured() check — no unsupported E2EE claims',
    },
    {
      id: 'ctrl_audit_logging',
      area: 'Governance',
      title: 'Persisted Audit Log & Optimistic Concurrency',
      status: 'partial',
      summary:
        'Selected routes (auth, org administration, thesis changes and others) write rows to audit_logs and shared edits use expectedVersion checks. Audit coverage is not complete across all mutation routes and the log is not tamper-evident.',
      verificationBasis: 'P7-3 concurrency tests; audit coverage not exhaustively tested',
    },
    {
      id: 'ctrl_backup_recovery',
      area: 'Backup & Recovery',
      title: 'Database Backup & Verification Tooling',
      status: 'partial',
      summary:
        'Non-destructive JSON snapshot & write/read verification CLI (scripts/db-backup-and-verify.mjs) is implemented. Automated scheduled point-in-time recovery (PITR) depends on your managed PostgreSQL provider billing tier.',
      verificationBasis: 'Verified scripts/db-backup-and-verify.mjs --verify-write',
    },
    {
      id: 'ctrl_sso_retention',
      area: 'Enterprise Controls',
      title: 'Enterprise SSO (SAML/OIDC) & Automated Retention Purging',
      status: 'unconfigured',
      summary:
        'Email/password accounts are implemented. SAML/OIDC SSO is not configured. Expired visitor sessions, users and organisations are purged opportunistically; stored research records of expired visitors and retention purging for registered accounts are not yet automated.',
      verificationBasis: 'Honest configuration disclosure',
    },
  ];

  const aiProviderDisclosures = [
    {
      provider: 'Google AI Studio (Direct Gemini)',
      configured: geminiConfigured,
      purpose: 'Primary LLM synthesis, refinement & structured analysis',
      dataHandlingDisclosure:
        'Prompts and document excerpts sent for AI synthesis are governed by your Google AI Studio / Gemini API tier terms. ThesisRadar does NOT claim contractual zero-data-retention unless you attach a paid Enterprise / Vertex DPA key.',
    },
    {
      provider: 'OpenRouter (Google-Models-Only Fallback)',
      configured: openRouterConfigured,
      purpose: `Backup gateway strictly restricted to Google models (${VERIFIED_GOOGLE_MODELS.default})`,
      dataHandlingDisclosure:
        'Invoked only as fallback; non-Google vendors remain policy-blocked in code. Subject to OpenRouter and Google API data policies.',
    },
    {
      provider: 'Public Web Search Adapters (Tavily / Exa / Firecrawl)',
      configured: tavilyConfigured || exaConfigured || firecrawlConfigured,
      purpose: 'Public industry research & Commercial Signal Radar indexing',
      dataHandlingDisclosure:
        'Only public company/sector search queries are sent to search adapters. Uploaded private pitch decks and MIS files are parsed locally on the server and are NOT sent to public search APIs.',
    },
  ];

  return NextResponse.json({
    organisation: {
      orgId: principal.orgId,
      orgName: principal.orgName,
      authenticated: principal.authenticated,
      isVisitor: Boolean(principal.isVisitor),
      currentUserRole: principal.role,
      restrictedRoomIds: canViewDirectory ? principal.restrictedRoomIds : [],
    },
    directoryRestricted: !canViewDirectory,
    databaseStatus: dbStatus,
    storageDurability,
    controls,
    summaryCounts: {
      implemented: controls.filter((c) => c.status === 'implemented').length,
      partial: controls.filter((c) => c.status === 'partial').length,
      unconfigured: controls.filter((c) => c.status === 'unconfigured').length,
    },
    aiProviderDisclosures,
    members: orgMembers,
    auditLogs,
    checkedAt: new Date().toISOString(),
  });
}

export const GET = withPolicy('GET /api/security-posture', 'public', handleGET);
