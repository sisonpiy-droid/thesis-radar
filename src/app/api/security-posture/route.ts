// Module 6 — Security & Trust Centre Posture API
// Reports ONLY implemented, verified controls — explicitly separating implemented,
// partially implemented, and unconfigured security controls. Never fabricates guarantees.

import { NextRequest, NextResponse } from 'next/server';
import { isAuthSecretConfigured, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { isGeminiDirectConfigured } from '@/lib/platform/geminiDirect';
import { isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import { getDbStatusSummary, loadPlatformState } from '@/lib/platform/store';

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

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const dbStatus = getDbStatusSummary();
  const storageDurability = getStorageDurabilityMeta();
  const authSecretOk = isAuthSecretConfigured();
  const encryptionKeyConfigured = Boolean(
    process.env.ASCENSION_ENCRYPTION_KEY && process.env.ASCENSION_ENCRYPTION_KEY.trim().length >= 16
  );
  const geminiConfigured = isGeminiDirectConfigured();
  const openRouterConfigured = isOpenRouterConfigured();
  const tavilyConfigured = Boolean(process.env.TAVILY_API_KEY?.trim());
  const exaConfigured = Boolean(process.env.EXA_API_KEY?.trim());
  const firecrawlConfigured = Boolean(process.env.FIRECRAWL_API_KEY?.trim());

  const state = await loadPlatformState();
  const orgMembers = state.memberships
    .filter((m) => m.orgId === principal.orgId)
    .map((m) => {
      const u = state.users.find((x) => x.id === m.userId);
      return {
        userId: m.userId,
        email: u?.email ?? 'unknown',
        displayName: u?.displayName ?? 'Member',
        role: m.role,
        restrictedRoomIds: m.restrictedRoomIds,
        joinedAt: m.joinedAt,
      };
    });

  const auditLogs = state.auditLogs
    .filter((a) => a.orgId === principal.orgId)
    .slice(0, 50);

  const controls: SecurityControlItem[] = [
    {
      id: 'ctrl_postgres_durability',
      area: 'Persistence & Recovery',
      title: 'Durable Multi-Tenant PostgreSQL Storage',
      status: dbStatus.durableProduction ? 'implemented' : 'unconfigured',
      summary: dbStatus.durableProduction
        ? `Connected to managed PostgreSQL (${dbStatus.connectionHost ?? 'configured'}) on schema ${dbStatus.schemaVersion} with transactional write/read probe.`
        : `Currently running in ${dbStatus.engine} fallback (${dbStatus.warning ?? 'PostgreSQL unavailable'}).`,
      verificationBasis: 'Live runtime getDatabaseStatus() & /api/health?probe=1',
    },
    {
      id: 'ctrl_tenant_isolation',
      area: 'Fund-Level Isolation',
      title: 'Strict Organisation & Fund Tenant Isolation',
      status: 'implemented',
      summary:
        'All PostgreSQL queries across theses, company profiles, commercial signals, deal rooms, financial models, IC packs, memory and audit logs scope strictly by org_id. Session thesis cache partitions by orgId and clears on org switch/logout.',
      verificationBasis: 'Verified by automated cross-tenant isolation tests (A2, 3.0, P7-3, P7-4)',
    },
    {
      id: 'ctrl_rbac',
      area: 'Access Control',
      title: 'Role-Based Access Control (Admin / Partner / Analyst / Viewer)',
      status: 'implemented',
      summary:
        'Server-side assertRole() enforces mutation permissions across API routes, blocks partner-to-admin privilege escalation, and prevents granting unheld restricted rooms.',
      verificationBasis: 'Verified by automated RBAC tests (A1, V5-6, P7-2)',
    },
    {
      id: 'ctrl_restricted_rooms',
      area: 'Document Access',
      title: 'Restricted-Room Record ACLs',
      status: 'implemented',
      summary:
        'canPrincipalAccessRecord() guards read, upsert, delete, and organisation export (?export=1) on restricted_room_id records (e.g., IC-confidential / board-sensitive rooms).',
      verificationBasis: 'Verified by automated ACL tests (ASC-09, P7-2)',
    },
    {
      id: 'ctrl_session_signing',
      area: 'Authentication',
      title: 'Signed HTTP-Only Session Cookies & Scrypt Password Hashing',
      status: authSecretOk ? 'implemented' : 'partial',
      summary: authSecretOk
        ? 'AUTH_SECRET is configured for stable cross-instance HMAC-SHA256 session cookie verification with per-user salted scrypt password hashes.'
        : 'AUTH_SECRET is not set; ephemeral per-process signing secret is active (sessions will not survive cold serverless restarts).',
      verificationBasis: 'Runtime process.env.AUTH_SECRET check',
    },
    {
      id: 'ctrl_encryption',
      area: 'Encryption',
      title: 'Application-Level Secret Encryption at Rest',
      status: encryptionKeyConfigured ? 'partial' : 'unconfigured',
      summary: encryptionKeyConfigured
        ? 'ASCENSION_ENCRYPTION_KEY is configured for AES-256-GCM encryption of stored integration credentials, alongside TLS in transit and provider-managed disk encryption. Client-side end-to-end encryption (E2EE) is NOT implemented.'
        : 'ASCENSION_ENCRYPTION_KEY is not configured; application-level credential encryption is inactive. Client-side E2EE is NOT implemented.',
      verificationBasis: 'Runtime ASCENSION_ENCRYPTION_KEY check — no unsupported E2EE claims',
    },
    {
      id: 'ctrl_audit_logging',
      area: 'Governance',
      title: 'Persisted Audit Log & Optimistic Concurrency',
      status: 'implemented',
      summary:
        'Mutations across auth, org invites, theses, commercial scans, deal rooms, financial models, and IC pack exports write immutable rows to audit_logs; shared edits enforce expectedVersion (HTTP 409 on conflict).',
      verificationBasis: 'Verified against PostgreSQL audit_logs table & P7-3 concurrency tests',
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
        'Email/password authentication is implemented. SAML/OIDC SSO and automated scheduled data-retention purge policies are not yet configured.',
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
      currentUserRole: principal.role,
      restrictedRoomIds: principal.restrictedRoomIds,
    },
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
