'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Loader2,
  Lock,
  PlugZap,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { SourceConnectionCard } from '@/app/api/sources/route';

export function SourceConnectionCenterView() {
  const [sources, setSources] = useState<SourceConnectionCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [probeQuery, setProbeQuery] = useState('pet nutrition india');
  const [probing, setProbing] = useState(false);
  const [probeSummary, setProbeSummary] = useState<string | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/sources', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setSources(Array.isArray(data.sources) ? data.sources : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
  }, [loadSources]);

  async function runLiveProbe() {
    setProbing(true);
    setProbeSummary(null);
    try {
      const res = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: probeQuery.trim() || 'consumer brand',
          sources: ['hn_algolia', 'github_search'],
        }),
      });
      const data = await res.json();
      const report = data.report;
      setProbeSummary(
        `Live harvest complete: ${report?.candidates?.length ?? 0} real candidates discovered across ${report?.adapterRuns?.length ?? 0} adapters (${(report?.adapterRuns || []).map((r: { source: string; status: string; fetchedCount: number }) => `${r.source}: ${r.status} (${r.fetchedCount})`).join(', ')}).`
      );
    } catch {
      setProbeSummary('Network error probing public adapters.');
    } finally {
      setProbing(false);
    }
  }

  const liveSources = sources.filter((s) => s.status === 'live');
  const unconnectedSources = sources.filter((s) => s.status !== 'live');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#2EC4B6]">
            Honest Source Connection Centre
          </span>
          <h1 className="font-display text-2xl font-bold text-[#F5EFE6] mt-0.5">
            Live Public Adapters vs Unconnected Private Registries
          </h1>
          <p className="text-xs text-[#B8ADA0] mt-1">
            ThesisRadar clearly distinguishes live public APIs from unconnected commercial registries (MCA21, Tracxn, Blinkit shelf telemetry) and never fabricates data from unconnected sources.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSources()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] border border-[#332B23] text-xs text-[#F5EFE6]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {/* Live Public Signal Probe */}
      <section className="espresso-card rounded-2xl p-5 space-y-3">
        <div className="font-display text-sm font-bold text-[#F5EFE6] flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#2EC4B6]" />
          Verify Live Public Adapters (HN Algolia + GitHub Search API)
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={probeQuery}
            onChange={(e) => setProbeQuery(e.target.value)}
            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
          />
          <button
            type="button"
            disabled={probing}
            onClick={() => void runLiveProbe()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2EC4B6] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
          >
            {probing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            Run Live Harvest Probe
          </button>
        </div>
        {probeSummary && (
          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#2EC4B6]/35 font-mono text-xs text-[#2EC4B6]">
            {probeSummary}
          </div>
        )}
      </section>

      {/* Active Live Adapters */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#2EC4B6]" />
          Live &amp; Active Connectors ({liveSources.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {liveSources.map((s) => (
            <div key={s.id} className="espresso-card rounded-2xl p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-[#F5EFE6]">{s.name}</div>
                <span className="px-2 py-0.5 rounded-full bg-[#2EC4B6]/15 border border-[#2EC4B6]/40 font-mono text-[10px] text-[#2EC4B6] uppercase shrink-0">
                  LIVE
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#D4A373]">{s.authMode}</div>
              <p className="text-xs text-[#B8ADA0]">{s.coverageScope}</p>
              <p className="text-[11px] text-[#857A6D]">Limitation: {s.limitations}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Unconnected / Credential-Gated Sources */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#D4A373]" />
          Unconnected Enterprise Registries &amp; Credential-Gated Gateways ({unconnectedSources.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {unconnectedSources.map((s) => (
            <div key={s.id} className="espresso-card rounded-2xl p-4 space-y-2 border-[#332B23]">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-[#F5EFE6]">{s.name}</div>
                <span className="px-2 py-0.5 rounded-full bg-[#D4A373]/15 border border-[#D4A373]/40 font-mono text-[10px] text-[#D4A373] uppercase shrink-0">
                  {s.status.replace('_', ' ')}
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#857A6D]">{s.authMode}</div>
              <p className="text-xs text-[#B8ADA0]">{s.coverageScope}</p>
              <p className="text-[11px] text-[#E07A5F]">Honest Status: {s.limitations}</p>
              <div className="text-[11px] text-[#2EC4B6] flex items-center gap-1 pt-1">
                <PlugZap className="h-3 w-3" />
                {s.actionHint}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
