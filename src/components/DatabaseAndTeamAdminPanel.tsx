'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import type { DatabaseRoundTripProbe, DatabaseStatus, OrgRole } from '@/lib/platform/types';

interface OrgMemberRow {
  userId: string;
  email: string;
  displayName: string;
  role: OrgRole;
  restrictedRoomIds: string[];
  joinedAt: string;
}

interface AuditRow {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId: string;
  createdAt: string;
  details?: Record<string, unknown>;
}

interface OrgPayload {
  organisation?: { id: string; name: string; slug: string; retentionDays: number };
  principal?: {
    authenticated: boolean;
    email: string;
    displayName: string;
    role: OrgRole;
    orgName: string;
    orgId: string;
  };
  directoryRestricted?: boolean;
  members?: OrgMemberRow[];
  auditLogs?: AuditRow[];
  databaseStatus?: DatabaseStatus;
}

export interface DatabaseAndTeamAdminPanelProps {
  initialDatabaseStatus?: DatabaseStatus | null;
  hideOrgSection?: boolean;
}

export function DatabaseAndTeamAdminPanel({
  initialDatabaseStatus,
  hideOrgSection = false,
}: DatabaseAndTeamAdminPanelProps = {}) {
  const [healthDb, setHealthDb] = useState<DatabaseStatus | null>(initialDatabaseStatus ?? null);
  const [loadingHealth, setLoadingHealth] = useState<boolean>(!initialDatabaseStatus);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [probe, setProbe] = useState<DatabaseRoundTripProbe | null>(null);
  const [probing, setProbing] = useState(false);

  const [orgData, setOrgData] = useState<OrgPayload | null>(null);
  const [loadingOrg, setLoadingOrg] = useState(!hideOrgSection);
  const [orgError, setOrgError] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<OrgRole>('analyst');
  const [inviting, setInviting] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (initialDatabaseStatus) {
      setHealthDb(initialDatabaseStatus);
      setLoadingHealth(false);
      setHealthError(null);
    }
  }, [initialDatabaseStatus]);

  const loadHealth = useCallback(async (runProbe = false) => {
    if (runProbe) {
      setProbing(true);
    } else {
      setLoadingHealth(true);
    }
    setHealthError(null);
    try {
      const hRes = await fetch(
        runProbe ? '/api/health?probe=1&retry=1' : '/api/health',
        { cache: 'no-store' }
      );
      if (!hRes.ok) {
        const errJson = await hRes.json().catch(() => ({}));
        throw new Error(errJson?.error || `Database health check failed (HTTP ${hRes.status}).`);
      }
      const hJson = await hRes.json();
      setHealthDb(hJson.databaseStatus ?? null);
      if (hJson.databaseProbe) setProbe(hJson.databaseProbe);
    } catch (err) {
      setHealthError(
        err instanceof Error ? err.message : 'Unable to verify database persistence status.'
      );
    } finally {
      setProbing(false);
      setLoadingHealth(false);
    }
  }, []);

  const loadOrg = useCallback(async () => {
    setLoadingOrg(true);
    setOrgError(null);
    try {
      const oRes = await fetch('/api/org', { cache: 'no-store' });
      if (!oRes.ok) {
        const errJson = await oRes.json().catch(() => ({}));
        throw new Error(errJson?.error || `Could not load organisation governance (HTTP ${oRes.status}).`);
      }
      const oJson = (await oRes.json()) as OrgPayload;
      setOrgData(oJson);
    } catch (err) {
      setOrgError(err instanceof Error ? err.message : 'Unable to load organisation details.');
    } finally {
      setLoadingOrg(false);
    }
  }, []);

  useEffect(() => {
    if (initialDatabaseStatus === undefined) {
      void loadHealth(false);
    }
  }, [initialDatabaseStatus, loadHealth]);

  useEffect(() => {
    if (!hideOrgSection) {
      void loadOrg();
    }
  }, [hideOrgSection, loadOrg]);

  async function handleInviteMember(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteMsg(null);
    try {
      const res = await fetch('/api/org', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite',
          email: inviteEmail.trim(),
          displayName: inviteName.trim() || inviteEmail.trim().split('@')[0],
          role: inviteRole,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setInviteMsg({ tone: 'err', text: json.error || 'Could not invite teammate.' });
        return;
      }
      const tempNote = json.member?.temporaryPasswordIssued
        ? ` Temporary password: ${json.member.temporaryPasswordIssued}`
        : '';
      const durNote =
        json.storageDurability?.durable === false
          ? ' (Saved in active session only — restore PostgreSQL for cross-device login.)'
          : '';
      setInviteMsg({
        tone: 'ok',
        text: `Added ${json.member?.email} as ${json.member?.role}.${tempNote}${durNote}`,
      });
      setInviteEmail('');
      setInviteName('');
      await loadOrg();
    } catch {
      setInviteMsg({ tone: 'err', text: 'Network error sending invitation.' });
    } finally {
      setInviting(false);
    }
  }

  const isCheckingHealth = loadingHealth && !healthDb;
  const isHealthError = !loadingHealth && !healthDb && Boolean(healthError);
  const durable = healthDb?.durableProduction === true;
  const isLocalDev = !durable && healthDb?.engine === 'sqlite-local-dev';
  const principal = orgData?.principal;
  const isDirectoryRestricted = orgData?.directoryRestricted === true;
  const canInvite =
    principal?.authenticated && (principal.role === 'admin' || principal.role === 'partner');

  return (
    <div className="space-y-4">
      {/* 1. Production Database & Write-Integrity Health */}
      <section className="rounded-xl bg-white border border-[#E6E4DE] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 ${
                isCheckingHealth
                  ? 'bg-[#F4F2EC] border-[#E6E4DE] text-[#52525B]'
                  : isHealthError
                    ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                    : durable
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F766E]'
                      : isLocalDev
                        ? 'bg-[#F4F2EC] border-[#E6E4DE] text-[#3F3F46]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
              }`}
            >
              <Database className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-semibold text-[#111318]">
                  PostgreSQL Persistence &amp; Write Integrity
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-medium border ${
                    isCheckingHealth
                      ? 'bg-slate-50 text-slate-600 border-slate-200'
                      : isHealthError
                        ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                        : durable
                          ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                          : isLocalDev
                            ? 'bg-slate-50 text-slate-700 border-slate-200'
                            : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                  }`}
                >
                  {isCheckingHealth ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isHealthError ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : durable || isLocalDev ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  {isCheckingHealth
                    ? 'Checking persistence...'
                    : isHealthError
                      ? 'HEALTH CHECK UNAVAILABLE'
                      : durable
                        ? 'DURABLE POSTGRESQL'
                        : isLocalDev
                          ? 'LOCAL SQLITE DEV'
                          : 'EPHEMERAL PREVIEW FALLBACK'}
                </span>
              </div>
              <p className="text-xs text-[#52525B] mt-0.5">
                Authoritative server storage status for theses, Fund DNA mandates, startup watchlists, and team audit logs.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={probing}
            onClick={() => void loadHealth(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition disabled:opacity-60"
          >
            {probing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {probing ? 'Running Live Probe...' : 'Run Live DB Write/Read Probe'}
          </button>
        </div>

        {healthError && (
          <div
            role="alert"
            className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#991B1B] flex flex-wrap items-center justify-between gap-2"
          >
            <span>{healthError}</span>
            <button
              type="button"
              onClick={() => void loadHealth(false)}
              className="px-2.5 py-1 rounded-md bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] font-medium text-[11px] transition"
            >
              Retry
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] p-3">
            <div className="font-mono text-[10px] uppercase text-[#71717A]">Active Engine</div>
            <div className="font-mono font-semibold text-[#111318] mt-1">
              {isCheckingHealth ? 'Checking...' : healthDb?.engine || 'Unavailable'}
            </div>
            <div className="text-[11px] text-[#71717A] mt-0.5">
              Source: {isCheckingHealth ? 'verifying...' : healthDb?.connectionSource || 'managed'}
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] p-3">
            <div className="font-mono text-[10px] uppercase text-[#71717A]">Host &amp; Schema</div>
            <div className="font-mono font-semibold text-[#111318] mt-1 truncate">
              {isCheckingHealth
                ? 'Checking...'
                : healthDb?.connectionHost || (durable ? 'managed-postgresql' : 'local-ephemeral')}
            </div>
            <div className="text-[11px] text-[#71717A] mt-0.5 font-mono truncate">
              {healthDb?.schemaVersion || '0003_ascension_v4_intelligence'}
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] p-3">
            <div className="font-mono text-[10px] uppercase text-[#71717A]">Error Code / Retries</div>
            <div className="font-mono font-semibold text-[#111318] mt-1">
              {isCheckingHealth ? 'Checking...' : healthDb?.lastErrorCode ? `PG ${healthDb.lastErrorCode}` : 'None'}
            </div>
            <div className="text-[11px] text-[#71717A] mt-0.5">
              Failures: {healthDb?.consecutiveFailures ?? 0}
            </div>
          </div>
          <div className="rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] p-3">
            <div className="font-mono text-[10px] uppercase text-[#71717A]">Last Live Probe</div>
            <div className="font-mono font-semibold text-[#111318] mt-1">
              {probe ? `${probe.writeReadVerified ? 'PASS' : 'FAIL'} (${probe.latencyMs}ms)` : 'Not run yet'}
            </div>
            <div className="text-[11px] text-[#71717A] mt-0.5">
              {probe ? `Engine: ${probe.engine}` : 'Click Probe to verify round-trip'}
            </div>
          </div>
        </div>

        {healthDb?.warning && (
          <div className="rounded-lg bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E] space-y-1">
            <div className="font-medium">{healthDb.warning}</div>
            <div className="text-[11px] text-[#B45309]">
              Recovery options: (1) Upgrade or free compute quota on your Neon installation, or (2) set{' '}
              <code className="font-mono bg-white/80 px-1 rounded">PRIMARY_DATABASE_URL</code> on Vercel to a fresh managed PostgreSQL instance without deleting the existing Neon database, then run{' '}
              <code className="font-mono bg-white/80 px-1 rounded">node scripts/db-backup-and-verify.mjs --verify-write</code>.
            </div>
          </div>
        )}

        {probe?.tableCounts && (
          <div className="flex flex-wrap gap-2 pt-1">
            {Object.entries(probe.tableCounts).map(([tbl, count]) => (
              <span
                key={tbl}
                className="px-2 py-0.5 rounded bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10.5px] text-[#3F3F46]"
              >
                {tbl}: <strong>{count}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 2. Multi-User Organisation Workspace, Roles & Audit Trail */}
      {!hideOrgSection && (
        <section className="rounded-xl bg-white border border-[#E6E4DE] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-[#F4F2EC] border border-[#E6E4DE] flex items-center justify-center text-[#111318] shrink-0">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-sm font-semibold text-[#111318]">
                    Multi-User Organisation &amp; Audit Governance
                  </h2>
                  {principal && (
                    <span className="px-2 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10px] text-[#3F3F46]">
                      {principal.orgName} · {principal.role.toUpperCase()}
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#52525B] mt-0.5">
                  Shared research visibility, RBAC enforcement, optimistic concurrency protection, and live workspace audit log.
                </p>
              </div>
            </div>
            {principal?.authenticated ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#0F766E]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Signed in as {principal.email}
              </span>
            ) : (
              <span className="text-[11px] text-[#71717A]">
                Sign in via the bottom-right IC Copilot dock to invite teammates &amp; isolate your fund workspace.
              </span>
            )}
          </div>

          {orgError && (
            <div
              role="alert"
              className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs text-[#991B1B] flex items-center justify-between gap-2"
            >
              <span>{orgError}</span>
              <button
                type="button"
                onClick={() => void loadOrg()}
                className="px-2.5 py-1 rounded-md bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] font-medium text-[11px] transition"
              >
                Retry
              </button>
            </div>
          )}

          {loadingOrg ? (
            <div className="text-xs text-[#71717A] inline-flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Loading organisation members &amp; audit trail...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Team Members + Invite */}
              <div className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#52525B] font-semibold">
                    {isDirectoryRestricted
                      ? 'Team Members'
                      : `Team Members (${orgData?.members?.length ?? 0})`}
                  </span>
                  <span className="text-[10.5px] text-[#71717A]">
                    {isDirectoryRestricted ? 'Partner / Admin Access' : 'Admin · Partner · Analyst · Viewer'}
                  </span>
                </div>
                {isDirectoryRestricted ? (
                  <div className="rounded-lg border border-[#E6E4DE] bg-white px-3 py-2.5 text-xs text-[#52525B] leading-relaxed">
                    <span className="font-medium text-[#111318]">Partner or Admin role required.</span>{' '}
                    {principal?.authenticated
                      ? `Your current role (${principal.role}) cannot inspect the organisation member directory or invite teammates.`
                      : 'Sign in with a Partner or Admin account via the bottom-right IC Copilot dock to view team members and send invitations.'}
                  </div>
                ) : (orgData?.members?.length ?? 0) === 0 ? (
                  <div className="text-xs text-[#71717A] py-2">
                    No additional members in this workspace yet. Invite teammates below to collaborate with role-based access.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E6E4DE] bg-white rounded-lg border border-[#E6E4DE]">
                    {(orgData?.members ?? []).map((m) => (
                      <div key={m.userId} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium text-[#111318] truncate">{m.displayName}</div>
                          <div className="text-[11px] text-[#71717A] truncate">{m.email}</div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10px] uppercase text-[#3F3F46] shrink-0">
                          {m.role}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {canInvite && (
                  <form onSubmit={(e) => void handleInviteMember(e)} className="pt-2 border-t border-[#E6E4DE] space-y-2">
                    <div className="text-[11px] font-medium text-[#111318] flex items-center gap-1.5">
                      <UserPlus className="h-3.5 w-3.5" />
                      Invite Team Member
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="email"
                        required
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="partner@sauce.vc"
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-white text-xs text-[#111318]"
                      />
                      <input
                        type="text"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        placeholder="Full name"
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-white text-xs text-[#111318]"
                      />
                      <select
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as OrgRole)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] bg-white text-xs text-[#111318]"
                      >
                        <option value="analyst">Analyst (Edit/Research)</option>
                        <option value="partner">Partner (Approve/Invite)</option>
                        <option value="viewer">Viewer (Read-Only)</option>
                        {principal?.role === 'admin' && <option value="admin">Admin (Full Control)</option>}
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={inviting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition disabled:opacity-60"
                    >
                      {inviting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />}
                      Add to Workspace
                    </button>
                    {inviteMsg && (
                      <div
                        className={`text-[11px] px-2.5 py-1.5 rounded border ${
                          inviteMsg.tone === 'ok'
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F766E]'
                            : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        }`}
                      >
                        {inviteMsg.text}
                      </div>
                    )}
                  </form>
                )}
              </div>

              {/* Recent Workspace Audit Trail */}
              <div className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[#52525B] font-semibold flex items-center gap-1.5">
                    <Activity className="h-3.5 w-3.5" />
                    {isDirectoryRestricted
                      ? 'Recent Audit Activity'
                      : `Recent Audit Activity (${orgData?.auditLogs?.length ?? 0})`}
                  </span>
                  {isDirectoryRestricted && (
                    <span className="text-[10.5px] text-[#71717A]">Partner / Admin Access</span>
                  )}
                </div>
                {isDirectoryRestricted ? (
                  <div className="rounded-lg border border-[#E6E4DE] bg-white px-3 py-2.5 text-xs text-[#52525B] leading-relaxed">
                    <span className="font-medium text-[#111318]">Audit log access is restricted.</span>{' '}
                    Organisation audit trails are visible only to authenticated Partner and Admin roles to protect operational metadata.
                  </div>
                ) : (orgData?.auditLogs?.length ?? 0) === 0 ? (
                  <div className="text-xs text-[#71717A] py-2">
                    No audit events logged yet in this workspace. Creating, refining, or saving theses and company scores logs automatically.
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-[#E6E4DE] bg-white rounded-lg border border-[#E6E4DE]">
                    {(orgData?.auditLogs ?? []).slice(0, 12).map((a) => (
                      <div key={a.id} className="px-3 py-2 text-[11px] flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-mono font-medium text-[#111318] truncate">{a.action}</div>
                          <div className="text-[#71717A] truncate">
                            {a.resourceType}: {a.resourceId} · role {a.actorRole}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-[#71717A] shrink-0">
                          {a.createdAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
