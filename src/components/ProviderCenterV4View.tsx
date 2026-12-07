'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import type { AgentContractSpec } from '@/lib/platform/agentContracts';
import type {
  ProviderCategory,
  ProviderReadinessRow,
  ProviderStatus,
} from '@/lib/platform/providerConfig';

interface ProviderTestOutcome {
  providerKey: string;
  ok: boolean;
  status: ProviderStatus;
  latencyMs: number;
  message: string;
}

interface ProviderSummary {
  total: number;
  essentialConfigured: number;
  essentialTotal: number;
  publicReady: number;
  unconnected: number;
}

const STATUS_BADGES: Record<ProviderStatus, { label: string; cls: string }> = {
  connected_verified: { label: 'CONNECTED & VERIFIED', cls: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/40' },
  public_no_key_required: { label: 'PUBLIC · NO KEY REQUIRED', cls: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/35' },
  configured_unverified: { label: 'CONFIGURED · UNVERIFIED', cls: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/40' },
  unconnected: { label: 'UNCONNECTED', cls: 'bg-[#DFE6E2] text-[#3F4542] border-[#A5B9AF]' },
  error: { label: 'ERROR', cls: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/45' },
};

const CATEGORY_LABELS: Record<'all' | ProviderCategory, string> = {
  all: 'All Providers',
  database: 'Database',
  ai_provider: 'AI Gateways',
  research_provider: 'Research Sources',
  vc_integration: 'VC Stack Integrations',
};

export function ProviderCenterV4View() {
  const [providers, setProviders] = useState<ProviderReadinessRow[]>([]);
  const [summary, setSummary] = useState<ProviderSummary | null>(null);
  const [contracts, setContracts] = useState<AgentContractSpec[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProviderCategory>('all');
  const [loading, setLoading] = useState(true);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestOutcome>>({});
  const [showContracts, setShowContracts] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/providers', { cache: 'no-store' });
      if (!res.ok) {
        setLoadError('Could not load provider readiness matrix.');
        return;
      }
      const data = await res.json();
      setProviders(Array.isArray(data.providers) ? (data.providers as ProviderReadinessRow[]) : []);
      if (data.summary) setSummary(data.summary as ProviderSummary);
      if (Array.isArray(data.agentContracts)) {
        setContracts(data.agentContracts as AgentContractSpec[]);
      }
    } catch {
      setLoadError('Network error loading provider readiness matrix.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  async function handleTestProvider(providerKey: string) {
    setTestingKey(providerKey);
    try {
      const res = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResults((prev) => ({
          ...prev,
          [providerKey]: {
            providerKey,
            ok: false,
            status: 'error',
            latencyMs: 0,
            message: data.error || 'Provider connection check failed.',
          },
        }));
        return;
      }
      setTestResults((prev) => ({
        ...prev,
        [providerKey]: data as ProviderTestOutcome,
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerKey]: {
          providerKey,
          ok: false,
          status: 'error',
          latencyMs: 0,
          message: 'Network error calling /api/providers.',
        },
      }));
    } finally {
      setTestingKey(null);
    }
  }

  const filtered = useMemo(() => {
    if (categoryFilter === 'all') return providers;
    return providers.filter((p) => p.category === categoryFilter);
  }, [providers, categoryFilter]);

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] font-medium">
              Data Sources, AI Gateways &amp; Stack Integrations
            </span>
            <h1 className="editorial-heading text-[26px] font-normal text-[#111318] mt-0.5 leading-tight">
              AI Gateways, Research Sources &amp; VC Stack Readiness
            </h1>
            <p className="text-xs text-[#3F4542] mt-1 max-w-3xl">
              Honestly distinguishes live public unauthenticated registries from credential-gated commercial APIs and upload-only workflows. Never fabricates a connected status without verified credentials.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowContracts((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#8A5A12]"
            >
              <Cpu className="h-3.5 w-3.5" />
              {showContracts ? 'Hide Agent Contracts' : `Agent Contracts (${contracts.length})`}
            </button>
            <button
              type="button"
              onClick={() => void loadMatrix()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#14171A]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Matrix
            </button>
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl border border-[#B3261E]/35 bg-[#B3261E]/10 text-xs text-[#B3261E]">
            {loadError}
          </div>
        )}

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
              <div className="text-[10px] uppercase text-[#626A66]">Total Catalog</div>
              <div className="text-lg font-bold text-[#14171A] mt-0.5">{summary.total} providers</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
              <div className="text-[10px] uppercase text-[#626A66]">Essential Configured</div>
              <div className="text-lg font-bold text-[#D93A0F] mt-0.5">
                {summary.essentialConfigured} / {summary.essentialTotal}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
              <div className="text-[10px] uppercase text-[#626A66]">Public Ready Now</div>
              <div className="text-lg font-bold text-[#17694A] mt-0.5">{summary.publicReady}</div>
            </div>
            <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
              <div className="text-[10px] uppercase text-[#626A66]">Awaiting Credentials</div>
              <div className="text-lg font-bold text-[#8A5A12] mt-0.5">{summary.unconnected}</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#BECEC6]">
          {(['all', 'database', 'ai_provider', 'research_provider', 'vc_integration'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                categoryFilter === cat
                  ? 'bg-[#111318] text-white font-semibold'
                  : 'bg-[#F4F2EC] text-[#52525B] hover:text-[#111318]'
              }`}
            >
              {CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>
      </section>

      {/* Provider Cards Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map((p) => {
          const outcome = testResults[p.key];
          const effectiveStatus = outcome ? outcome.status : p.status;
          const badge = STATUS_BADGES[effectiveStatus] ?? STATUS_BADGES.unconnected;
          const CatIcon =
            p.category === 'database'
              ? Database
              : p.category === 'ai_provider'
                ? Cpu
                : p.category === 'research_provider'
                  ? Globe
                  : Webhook;

          return (
            <div key={p.key} className="espresso-card rounded-2xl p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="h-8 w-8 rounded-xl bg-[#DFE6E2] border border-[#B3C6BC] flex items-center justify-center text-[#8A5A12] shrink-0">
                      <CatIcon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-display text-sm font-bold text-[#14171A]">{p.name}</h3>
                        {p.essential && (
                          <span className="px-1.5 py-0.5 rounded bg-[#D93A0F]/15 border border-[#D93A0F]/35 font-mono text-[9px] text-[#D93A0F]">
                            ESSENTIAL
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#626A66]">{p.authMethod}</div>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full border font-mono text-[9px] shrink-0 ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                <p className="text-xs text-[#353A38] leading-relaxed">{p.honestNote}</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-[#F6F4EE] border border-[#D7E1DC] rounded-xl p-3">
                  <div>
                    <div className="font-mono text-[9px] uppercase text-[#626A66]">Required Env Vars</div>
                    <div className="font-mono text-[#8A5A12] mt-0.5">
                      {p.envVars.length > 0 ? p.envVars.join(', ') : 'None (public open endpoint)'}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9px] uppercase text-[#626A66]">Rate Limit Policy</div>
                    <div className="font-mono text-[#3F4542] mt-0.5">
                      {p.rateLimitPolicy.requestsPerMinute} rpm · {p.rateLimitPolicy.maxRetries} retries
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="font-mono text-[9px] uppercase text-[#626A66]">Fallback Mode</div>
                    <div className="text-[#3F4542] mt-0.5">{p.fallbackMode}</div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="font-mono text-[9px] uppercase text-[#626A66]">Dependent Features</div>
                    <div className="text-[#3F4542] mt-0.5">{p.dependentFeatures.join(' · ')}</div>
                  </div>
                </div>

                {outcome && (
                  <div
                    className={`p-2.5 rounded-xl border text-xs font-mono ${
                      outcome.ok
                        ? 'bg-[#17694A]/10 border-[#17694A]/40 text-[#17694A]'
                        : 'bg-[#B3122A]/10 border-[#B3122A]/40 text-[#14171A]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        {outcome.ok ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5 text-[#B3122A]" />}
                        {outcome.status}
                      </span>
                      <span className="text-[10px] text-[#626A66]">{outcome.latencyMs}ms</span>
                    </div>
                    <div className="font-sans text-[11px] mt-1">{outcome.message}</div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7E1DC]">
                <span className="font-mono text-[10px] text-[#626A66] truncate">
                  {p.officialApiAvailable ? p.verificationEndpointDescription : 'Upload-only (no public scraping API)'}
                </span>
                <button
                  type="button"
                  disabled={testingKey === p.key}
                  onClick={() => void handleTestProvider(p.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] shrink-0 disabled:opacity-60"
                >
                  {testingKey === p.key ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#17694A]" />
                  ) : p.officialApiAvailable ? (
                    <PlugZap className="h-3.5 w-3.5 text-[#17694A]" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-[#8A5A12]" />
                  )}
                  Test Connection
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Formal V4 Agent Execution Contracts */}
      {showContracts && contracts.length > 0 && (
        <section className="espresso-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-bold text-[#14171A]">
            Formal Ascension V4 Agent Execution Contracts ({contracts.length})
          </h2>
          <div className="overflow-x-auto border border-[#BECEC6] rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#E3EAE6] text-[#626A66] font-mono text-[10px] uppercase">
                <tr>
                  <th className="px-3 py-2">Agent</th>
                  <th className="px-3 py-2">Loops</th>
                  <th className="px-3 py-2">Budget</th>
                  <th className="px-3 py-2">Responsibility</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BECEC6]">
                {contracts.map((c) => (
                  <tr key={c.agentId}>
                    <td className="px-3 py-2 font-semibold text-[#14171A] whitespace-nowrap">
                      {c.name}
                      <div className="font-mono text-[10px] text-[#626A66]">{c.agentId}</div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-[#17694A]">
                      {c.loopTypes.join(', ')}
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-[#8A5A12] whitespace-nowrap">
                      {c.resourceBudget.maxIterations} iters · {c.resourceBudget.maxToolCalls} calls · {Math.round(c.resourceBudget.maxElapsedMs / 1000)}s
                    </td>
                    <td className="px-3 py-2 text-[#3F4542]">{c.responsibility}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
