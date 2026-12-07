'use client';

// Module 6 — Security & Trust Centre (Administration / Governance)
// Displays ONLY verified runtime security posture — strictly distinguishing
// Implemented, Partially Implemented, and Unconfigured controls.
// Never makes unsupported claims (e.g. zero-training or client-side E2EE).

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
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
import type { SecurityControlItem, SecurityControlStatus } from '@/app/api/security-posture/route';

interface SecurityPosturePayload {
  organisation: {
    orgId: string;
    orgName: string;
    authenticated: boolean;
    currentUserRole: string;
    restrictedRoomIds: string[];
  };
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

  const loadPosture = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/security-posture', { cache: 'no-store' });
      if (res.ok) {
        setData((await res.json()) as SecurityPosturePayload);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosture();
  }, [loadPosture]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#0F766E] font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Module 6 · Platform Administration &amp; Trust</span>
            </div>
            <h1 className="editorial-heading text-[28px] leading-tight text-[#111318] font-normal">
              Security &amp; Trust Centre
            </h1>
            <p className="text-xs text-[#52525B] max-w-2xl leading-relaxed">
              Live server-verified security posture for institutional VC review. Every control below is classified strictly as Implemented, Partially Implemented, or Unconfigured based on actual runtime state — with zero unverified marketing guarantees.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPosture()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#111318]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Re-Verify Posture
          </button>
        </div>

        {data && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#F0EEE8] font-mono">
            <div className="rounded-xl bg-[#ECFDF5]/70 border border-[#A7F3D0] p-3">
              <div className="text-[10px] uppercase text-[#0F766E]">Implemented Controls</div>
              <div className="text-xl font-bold text-[#0F766E] mt-0.5">{data.summaryCounts.implemented}</div>
            </div>
            <div className="rounded-xl bg-[#FFFBEB]/70 border border-[#FDE68A] p-3">
              <div className="text-[10px] uppercase text-[#B45309]">Partially Implemented</div>
              <div className="text-xl font-bold text-[#B45309] mt-0.5">{data.summaryCounts.partial}</div>
            </div>
            <div className="rounded-xl bg-[#F4F4F5] border border-[#E4E4E7] p-3">
              <div className="text-[10px] uppercase text-[#52525B]">Unconfigured Controls</div>
              <div className="text-xl font-bold text-[#52525B] mt-0.5">{data.summaryCounts.unconfigured}</div>
            </div>
            <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] p-3">
              <div className="text-[10px] uppercase text-[#71717A]">Active Session Role</div>
              <div className="text-sm font-bold text-[#111318] mt-1 uppercase">
                {data.organisation.currentUserRole} · {data.organisation.authenticated ? 'Signed In' : 'Guest'}
              </div>
              <div className="text-[10px] text-[#71717A] truncate">{data.organisation.orgName}</div>
            </div>
          </div>
        )}
      </header>

      {/* Verified Security Control Matrix */}
      {data && (
        <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
          <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" />
            Verified Security &amp; Governance Controls
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {data.controls.map((ctrl) => {
              const st = CONTROL_STYLE[ctrl.status];
              return (
                <article
                  key={ctrl.id}
                  className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[9.5px] uppercase text-[#71717A]">{ctrl.area}</div>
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
                  <div className="font-mono text-[10px] text-[#71717A] pt-1 border-t border-[#ECEAE3]">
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
        <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-3">
          <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5" />
            AI Provider &amp; Data-Handling Disclosures
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {data.aiProviderDisclosures.map((p) => (
              <div key={p.provider} className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#111318]">{p.provider}</span>
                  <span
                    className={`font-mono text-[10px] px-1.5 py-0.5 rounded border ${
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

      {/* Live Database Health, Backup/Recovery & Team Governance */}
      <DatabaseAndTeamAdminPanel />

      {/* Persisted Audit & Access History */}
      {data && (
        <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" />
              Organisation Audit &amp; Access History ({data.auditLogs.length})
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-[#71717A]">
              <Users className="h-3.5 w-3.5" />
              <span>{data.members.length} team member(s)</span>
            </div>
          </div>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-[#71717A]">No audit events recorded for this organisation yet.</p>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DE] font-mono text-[10px] uppercase text-[#71717A]">
                    <th className="py-2 pr-3">Timestamp (UTC)</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 px-3">Resource</th>
                    <th className="py-2 pl-3">Actor Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEE8] font-mono text-[11px]">
                  {data.auditLogs.map((a) => (
                    <tr key={a.id}>
                      <td className="py-1.5 pr-3 text-[#71717A]">{a.createdAt.slice(0, 19).replace('T', ' ')}</td>
                      <td className="py-1.5 px-3 font-semibold text-[#111318]">{a.action}</td>
                      <td className="py-1.5 px-3 text-[#52525B]">
                        {a.resourceType}
                        {a.resourceId ? ` · ${a.resourceId.slice(0, 22)}` : ''}
                      </td>
                      <td className="py-1.5 pl-3 uppercase text-[#0F766E]">{a.actorRole}</td>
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
