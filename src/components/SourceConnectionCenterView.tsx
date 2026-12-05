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
      } else {
        setProbeSummary('Could not load source readiness telemetry.');
      }
    } catch {
      setProbeSummary('Network error loading source readiness telemetry.');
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
      if (!res.ok) {
        setProbeSummary(data.error || 'Live adapter probe failed.');
        return;
      }
      const report = data.report;
      const entitiesCount = Array.isArray(report?.canonicalEntities) ? report.canonicalEntities.length : 0;
      const healthRows = Array.isArray(report?.sourcesHealth)
        ? (report.sourcesHealth as Array<{ adapter: string; status: string; itemCount: number }>)
        : [];
      setProbeSummary(
        `Live harvest complete: ${entitiesCount} real candidate(s) discovered across ${healthRows.length} adapter(s) (${healthRows.map((r) => `${r.adapter}: ${r.status} (${r.itemCount})`).join(', ')}).`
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
          <span className="font-mono text-[10px] uppercase tracking-wider text-[#17694A]">
            Honest Source Connection Centre
          </span>
          <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
            Live Public Adapters vs Unconnected Private Registries
          </h1>
          <p className="text-xs text-[#3F4542] mt-1">
            ThesisRadar clearly distinguishes live public APIs from unconnected commercial registries (MCA21, Tracxn, Blinkit shelf telemetry) and never fabricates data from unconnected sources.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSources()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] border border-[#B3C6BC] text-xs text-[#14171A]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Status
        </button>
      </div>

      {/* Live Public Signal Probe */}
      <section className="espresso-card rounded-2xl p-5 space-y-3">
        <div className="font-display text-sm font-bold text-[#14171A] flex items-center gap-2">
          <Globe className="h-4 w-4 text-[#17694A]" />
          Verify Live Public Adapters (HN Algolia + GitHub Search API)
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={probeQuery}
            onChange={(e) => setProbeQuery(e.target.value)}
            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-xs text-[#14171A]"
          />
          <button
            type="button"
            disabled={probing}
            onClick={() => void runLiveProbe()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
          >
            {probing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
            Run Live Harvest Probe
          </button>
        </div>
        {probeSummary && (
          <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#17694A]/35 font-mono text-xs text-[#17694A]">
            {probeSummary}
          </div>
        )}
      </section>

      {/* Active Live Adapters */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-[#17694A]" />
          Live &amp; Active Connectors ({liveSources.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {liveSources.map((s) => (
            <div key={s.id} className="espresso-card rounded-2xl p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-[#14171A]">{s.name}</div>
                <span className="px-2 py-0.5 rounded-full bg-[#17694A]/15 border border-[#17694A]/40 font-mono text-[10px] text-[#17694A] uppercase shrink-0">
                  LIVE
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#8A5A12]">{s.authMode}</div>
              <p className="text-xs text-[#3F4542]">{s.coverageScope}</p>
              <p className="text-[11px] text-[#626A66]">Limitation: {s.limitations}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Unconnected / Credential-Gated Sources */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#8A5A12]" />
          Unconnected Enterprise Registries &amp; Credential-Gated Gateways ({unconnectedSources.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {unconnectedSources.map((s) => (
            <div key={s.id} className="espresso-card rounded-2xl p-4 space-y-2 border-[#B3C6BC]">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-sm text-[#14171A]">{s.name}</div>
                <span className="px-2 py-0.5 rounded-full bg-[#8A5A12]/15 border border-[#8A5A12]/40 font-mono text-[10px] text-[#8A5A12] uppercase shrink-0">
                  {s.status.replace('_', ' ')}
                </span>
              </div>
              <div className="font-mono text-[10px] text-[#626A66]">{s.authMode}</div>
              <p className="text-xs text-[#3F4542]">{s.coverageScope}</p>
              <p className="text-[11px] text-[#D93A0F]">Honest Status: {s.limitations}</p>
              <div className="text-[11px] text-[#17694A] flex items-center gap-1 pt-1">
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
