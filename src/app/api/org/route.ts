import { NextRequest, NextResponse } from 'next/server';
import {
  assertRole,
  inviteOrgMember,
  resolvePrincipal,
  setSessionCookie,
  switchActiveOrg,
} from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  GOOGLE_PROVIDER_ROUTING,
  VERIFIED_GOOGLE_MODELS,
  isOpenRouterConfigured,
} from '@/lib/platform/openrouter';
import { getDb, getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  canPrincipalAccessRecord,
  getDbStatusSummary,
  getGatewayMetricsSummary,
  getOrganisationById,
  hasRoleAtLeast,
  insertSingleAuditLogRow,
  listOrgAuditLogs,
  listOrgExportSnapshot,
  listOrgMembers,
} from '@/lib/platform/store';
import type { OrgRole } from '@/lib/platform/types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const wantExport = searchParams?.get('export') === '1';

  if (wantExport) {
    try {
      assertRole(principal, 'partner');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Forbidden' },
        { status: principal.authenticated ? 403 : 401 }
      );
    }

    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'org.export',
      resourceType: 'organisation',
      resourceId: principal.orgId,
      details: { format: 'json' },
    });

    const [org, members, auditLogs, snapshot] = await Promise.all([
      getOrganisationById(principal.orgId),
      listOrgMembers(principal.orgId),
      listOrgAuditLogs(principal.orgId, 60),
      listOrgExportSnapshot(principal.orgId),
    ]);

    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      organisation: org,
      members,
      runs: snapshot.runs.filter((r) => canPrincipalAccessRecord(principal, r)),
      entities: snapshot.entities.filter((e) => canPrincipalAccessRecord(principal, e)),
      memories: snapshot.memories.filter((m) => canPrincipalAccessRecord(principal, m)),
      evidence: snapshot.evidence.filter((e) => canPrincipalAccessRecord(principal, e)),
      outcomes: snapshot.outcomes,
      auditLogs,
    });
  }

  const isAdmin = principal.authenticated && principal.role === 'admin';
  const canViewDirectory = principal.authenticated && hasRoleAtLeast(principal.role, 'partner');

  const [org, gatewayMetrics, members, auditLogs] = await Promise.all([
    getOrganisationById(principal.orgId),
    getGatewayMetricsSummary(),
    canViewDirectory ? listOrgMembers(principal.orgId) : Promise.resolve([]),
    canViewDirectory ? listOrgAuditLogs(principal.orgId, 60) : Promise.resolve([]),
  ]);

  const rawDbStatus = getDbStatusSummary();
  const databaseStatus = isAdmin
    ? rawDbStatus
    : {
        engine: rawDbStatus.engine,
        databaseConfigured: rawDbStatus.databaseConfigured,
        durableProduction: rawDbStatus.durableProduction,
        schemaVersion: rawDbStatus.schemaVersion,
        writeIntegrityMode: rawDbStatus.writeIntegrityMode,
        connectionHost: null,
        appliedMigrations: rawDbStatus.appliedMigrations,
      };

  const sanitizedPrincipal = canViewDirectory
    ? principal
    : { ...principal, restrictedRoomIds: [] };

  return NextResponse.json({
    organisation: org,
    principal: sanitizedPrincipal,
    directoryRestricted: !canViewDirectory,
    members,
    auditLogs,
    databaseStatus,
    gatewayMetrics,
    aiGateway: {
      gateway: 'openrouter',
      vendorPolicy: 'google-only',
      infrastructurePin: [...GOOGLE_PROVIDER_ROUTING.only],
      liveConfigured: isOpenRouterConfigured(),
      models: VERIFIED_GOOGLE_MODELS,
    },
  });
}

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  let body: {
    action?: 'invite' | 'switch' | 'update_retention';
    email?: string;
    displayName?: string;
    role?: OrgRole;
    restrictedRoomIds?: string[];
    temporaryPassword?: string;
    targetOrgId?: string;
    retentionDays?: number;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    if (body.action === 'invite') {
      const member = await inviteOrgMember(principal, {
        email: body.email || '',
        displayName: body.displayName || '',
        role: body.role || 'analyst',
        restrictedRoomIds: body.restrictedRoomIds,
        temporaryPassword: body.temporaryPassword,
      });
      return NextResponse.json(
        { member, storageDurability: getStorageDurabilityMeta() },
        { status: 201 }
      );
    }

    if (body.action === 'switch') {
      if (!body.targetOrgId) {
        return NextResponse.json({ error: 'targetOrgId is required.' }, { status: 400 });
      }
      const switched = await switchActiveOrg(req, principal, body.targetOrgId);
      const res = NextResponse.json({
        principal: switched.principal,
        storageDurability: getStorageDurabilityMeta(),
      });
      setSessionCookie(res, switched.signedToken);
      return res;
    }

    if (body.action === 'update_retention') {
      assertRole(principal, 'admin');
      const days = Math.max(30, Math.min(3650, Number(body.retentionDays ?? 365)));
      const db = await getDb();
      const now = new Date().toISOString();
      const res = await db.query(
        'UPDATE organisations SET retention_days = $1, updated_at = $2 WHERE id = $3',
        [days, now, principal.orgId]
      );
      if (res.rowCount === 0) {
        throw new Error('Organisation not found.');
      }
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'org.update_retention',
        resourceType: 'organisation',
        resourceId: principal.orgId,
        details: { retentionDays: days },
      });
      const updated = await getOrganisationById(principal.orgId);
      return NextResponse.json({
        organisation: updated,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    return NextResponse.json({ error: 'Unsupported org action.' }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Org action failed.';
    const status = msg.startsWith('UNAUTHORIZED:') ? 401 : msg.startsWith('FORBIDDEN:') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export const GET = withPolicy('GET /api/org', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/org', 'write', handlePOST);
