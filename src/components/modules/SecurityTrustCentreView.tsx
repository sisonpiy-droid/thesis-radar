'use client';

// Module 6 — Security & Trust Centre (Administration / Governance)
// Displays ONLY verified runtime security posture — strictly distinguishing
// Implemented, Partially Implemented, and Unconfigured controls.
// Never makes unsupported claims (e.g. zero-training or client-side E2EE).

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { DatabaseAndTeamAdminPanel } from '@/components/DatabaseAndTeamAdminPanel';
import { SkeletonBlock } from '@/components/ui/DesignPrimitives';
import { useAnimeStaggerReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';
import type { SecurityControlItem, SecurityControlStatus } from '@/app/api/security-posture/route';
import type { DatabaseStatus } from '@/lib/platform/types';

interface SecurityPosturePayload {
  organisation: {
    orgId: string;
    orgName: string;
    authenticated: boolean;
    isVisitor?: boolean;
    currentUserRole: string;
    restrictedRoomIds: string[];
  };
  directoryRestricted?: boolean;
  databaseStatus?: DatabaseStatus;
  controls: SecurityControlItem[];
  summaryCounts: { implemented: number; partial: number; unconfigured: number };
  aiProviderDisclosures: Array<{
    provider: string;
    configured: boolean;
    purpose: string;
    dataHandlingDisclosure: string;
  }>;
  members: Array<{
    userId: string;
    email: string;
    displayName: string;
    role: string;
    restrictedRoomIds: string[];
    joinedAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    actorId: string;
    actorRole: string;
    action: string;
    resourceType: string;
    resourceId?: string;
    createdAt: string;
  }>;
  checkedAt: string;
}

const CONTROL_STYLE: Record<SecurityControlStatus, { label: string; cls: string }> = {
  implemented: {
    label: 'Implemented',
    cls: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
  partial: {
    label: 'Partially Implemented',
    cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  unconfigured: {
    label: 'Unconfigured',
    cls: 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]',
  },
};

export function SecurityTrustCentreView() {
  const [data, setData] = useState<SecurityPosturePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const verifiedStampRef = useRef<HTMLSpanElement | null>(null);

  useAnimeStaggerReveal(
    containerRef,
    '[data-motion-sec]',
    [loading, data?.controls?.length],
    {
      y: 7,
      duration: 320,
      staggerMs: 38,
      disabled: loading || !data,
    }
  );

  useAnimeStateConfirm(verifiedStampRef, data?.checkedAt ?? null);

  const loadPosture = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/security-posture', { cache: 'no-store' });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody?.error || `Failed to verify security posture (HTTP ${res.status}).`
        );
      }
      const json = (await res.json()) as SecurityPosturePayload;
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Network error verifying runtime security posture.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosture();
  }, [loadPosture]);

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#0F766E] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>06 · Security &amp; Trust Centre</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.15] text-[#111318]">
              Security &amp; Trust Centre
            </h1>
            <p className="max-w-[66ch] text-[13.5px] text-[#52525B] leading-relaxed">
              Live server-verified security posture classifying runtime controls as Implemented, Partially Implemented, or Unconfigured with zero unverified claims.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {data?.checkedAt && (
              <span
                ref={verifiedStampRef}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[10.5px] tabular-nums text-[#52525B]"
              >
                <CheckCircle2 className="h-3 w-3 text-[#0F766E]" />
                Verified {data.checkedAt.slice(11, 19)} UTC
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadPosture()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#111318] interactive-press"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
              Re-Verify Posture
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#EEECE6]">
            <SkeletonBlock className="h-[66px] w-full" />
            <SkeletonBlock className="h-[66px] w-full" />
            <SkeletonBlock className="h-[66px] w-full" />
            <SkeletonBlock className="h-[66px] w-full" />
          </div>
        ) : data ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#EEECE6] font-mono tabular-nums">
            <div data-motion-sec="summary" className="rounded-xl bg-[#ECFDF5]/70 border border-[#A7F3D0] p-3.5">
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#0F766E]">Implemented Controls</div>
              <div className="text-xl font-bold text-[#0F766E] mt-0.5">{data.summaryCounts.implemented}</div>
            </div>
            <div data-motion-sec="summary" className="rounded-xl bg-[#FFFBEB]/70 border border-[#FDE68A] p-3.5">
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#B45309]">Partially Implemented</div>
              <div className="text-xl font-bold text-[#B45309] mt-0.5">{data.summaryCounts.partial}</div>
            </div>
            <div data-motion-sec="summary" className="rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] p-3.5">
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#52525B]">Unconfigured Controls</div>
              <div className="text-xl font-bold text-[#52525B] mt-0.5">{data.summaryCounts.unconfigured}</div>
            </div>
            <div data-motion-sec="summary" className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] p-3.5">
              <div className="text-[10px] uppercase tracking-[0.06em] text-[#71717A]">Active Session Role</div>
              <div className="text-sm font-bold text-[#111318] mt-1 uppercase">
                {data.organisation.currentUserRole} · {data.organisation.isVisitor ? 'Visitor session' : data.organisation.authenticated ? 'Signed In' : 'Public demo'}
              </div>
              <div className="text-[10px] text-[#71717A] truncate">{data.organisation.orgName}</div>
            </div>
          </div>
        ) : null}
      </header>

      {/* Error Recovery State */}
      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#991B1B]">
                Unable to verify runtime security posture
              </div>
              <p className="text-xs text-[#7F1D1D]">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadPosture()}
            disabled={loading}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium interactive-press disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} />
            Retry Verification
          </button>
        </div>
      )}

      {/* Clean Skeleton Loading Layout */}
      {loading && !data && (
        <div className="space-y-6" aria-busy="true" aria-label="Loading security posture">
          <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-4">
            <SkeletonBlock className="h-4 w-56" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <SkeletonBlock className="h-32 w-full" />
              <SkeletonBlock className="h-32 w-full" />
              <SkeletonBlock className="h-32 w-full" />
              <SkeletonBlock className="h-32 w-full" />
            </div>
          </section>
          <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
            <SkeletonBlock className="h-4 w-48" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <SkeletonBlock className="h-24 w-full" />
              <SkeletonBlock className="h-24 w-full" />
              <SkeletonBlock className="h-24 w-full" />
            </div>
          </section>
          <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
            <SkeletonBlock className="h-5 w-64" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SkeletonBlock className="h-16 w-full" />
              <SkeletonBlock className="h-16 w-full" />
              <SkeletonBlock className="h-16 w-full" />
              <SkeletonBlock className="h-16 w-full" />
            </div>
          </section>
        </div>
      )}

      {/* Verified Security Control Matrix */}
      {data && (
        <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-4">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318] flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            Verified Security &amp; Governance Controls
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {data.controls.map((ctrl) => {
              const st = CONTROL_STYLE[ctrl.status];
              return (
                <article
                  key={ctrl.id}
                  data-motion-sec="control"
                  className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors duration-[140ms] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#71717A]">{ctrl.area}</div>
                      <div className="text-xs font-semibold text-[#111318] mt-0.5">{ctrl.title}</div>
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold shrink-0 ${st.cls}`}>
                      {ctrl.status === 'implemented' && <CheckCircle2 className="h-3 w-3" />}
                      {ctrl.status === 'partial' && <AlertCircle className="h-3 w-3" />}
                      {ctrl.status === 'unconfigured' && <XCircle className="h-3 w-3" />}
                      {st.label}
                    </span>
                  </div>
                  <p className="text-xs text-[#3F3F46] leading-relaxed">{ctrl.summary}</p>
                  <div className="font-mono text-[10px] text-[#71717A] pt-2 border-t border-[#EEECE6]">
                    Verification: {ctrl.verificationBasis}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Truthful AI Provider & Data-Handling Disclosures */}
      {data && (
        <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3.5">
          <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[#111318] flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 shrink-0" />
            AI Provider &amp; Data-Handling Disclosures
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {data.aiProviderDisclosures.map((p) => (
              <div
                key={p.provider}
                data-motion-sec="provider"
                className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors duration-[140ms] p-4 space-y-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#111318]">{p.provider}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${
                      p.configured
                        ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                        : 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]'
                    }`}
                  >
                    {p.configured ? 'Configured' : 'Unconfigured'}
                  </span>
                </div>
                <div className="text-[11px] text-[#52525B] font-medium">{p.purpose}</div>
                <p className="text-[11px] text-[#71717A] leading-relaxed">{p.dataHandlingDisclosure}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Live Database Health & Write-Integrity Probe (reuses posture databaseStatus; org/audit rendered once below) */}
      {data && (
        <DatabaseAndTeamAdminPanel
          initialDatabaseStatus={data.databaseStatus ?? null}
          hideOrgSection={true}
        />
      )}

      {/* Persisted Audit & Access History */}
      {data && (
        <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318] flex items-center gap-1.5">
              <History className="h-3.5 w-3.5 shrink-0" />
              {data.directoryRestricted
                ? 'Organisation Audit & Access History'
                : `Organisation Audit & Access History (${data.auditLogs.length})`}
            </div>
            {data.directoryRestricted ? (
              <span className="self-start sm:self-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E7E5E0] font-mono text-[10px] text-[#52525B]">
                <Lock className="h-3 w-3" />
                Partner / Admin Only
              </span>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs tabular-nums text-[#71717A]">
                <Users className="h-3.5 w-3.5" />
                <span>{data.members.length} team member(s)</span>
              </div>
            )}
          </div>
          {data.directoryRestricted ? (
            <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-4 py-3.5 text-xs text-[#52525B] leading-relaxed">
              <span className="font-medium text-[#111318]">
                Role-based access control active.
              </span>{' '}
              {data.organisation.isVisitor
                ? 'You are using an isolated, temporary visitor session (no login). Only this browser can see its saved work. Create a workspace account via the IC Copilot dock to keep private research across devices and to unlock member directory and audit history (Partner/Admin roles).'
                : data.organisation.authenticated
                ? `The organisation member directory and workspace audit history are restricted to Partner and Admin roles (current session role: ${data.organisation.currentUserRole}).`
                : 'You are viewing the read-only public demo. Sign in with a Partner or Admin account via the bottom-right IC Copilot dock to inspect organisation members and persisted audit logs.'}
            </div>
          ) : data.auditLogs.length === 0 ? (
            <div className="py-10 px-6 text-center space-y-2.5">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <History className="h-4 w-4" />
              </div>
              <p className="text-xs text-[#71717A] leading-relaxed">
                No audit events recorded for this organisation yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#EEECE6] font-mono text-[10px] uppercase tracking-[0.06em] text-[#71717A]">
                    <th className="py-2.5 pr-3 whitespace-nowrap">Timestamp (UTC)</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Action</th>
                    <th className="py-2.5 px-3 whitespace-nowrap">Resource</th>
                    <th className="py-2.5 pl-3 whitespace-nowrap">Actor Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEECE6] font-mono text-[11px] tabular-nums">
                  {data.auditLogs.map((a) => (
                    <tr key={a.id} className="transition-colors duration-[140ms] hover:bg-[#FAF9F5]">
                      <td className="py-2 pr-3 text-[#71717A] whitespace-nowrap">{a.createdAt.slice(0, 19).replace('T', ' ')}</td>
                      <td className="py-2 px-3 font-semibold text-[#111318] whitespace-nowrap">{a.action}</td>
                      <td className="py-2 px-3 text-[#52525B] whitespace-nowrap">
                        {a.resourceType}
                        {a.resourceId ? ` · ${a.resourceId.slice(0, 22)}` : ''}
                      </td>
                      <td className="py-2 pl-3 uppercase text-[#0F766E] whitespace-nowrap">{a.actorRole}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
