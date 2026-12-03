'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, History, Loader2, Play, ShieldCheck } from 'lucide-react';
import type { BacktestRunResult } from '@/lib/radar/v3Types';

const USER_EDITABLE_COHORT_TEMPLATE = JSON.stringify(
  [
    {
      id: 'hist-1',
      companyName: 'Example Cohort Co A (Replace With Your Real Historical Portfolio)',
      sector: 'India Consumer Brands',
      stageAtAsOf: 'Seed',
      geography: 'India',
      foundedDate: '2021-03-01',
      knownOutcome: 'breakout',
      actualBreakoutDate: '2025-06-01',
      observableCriteria: { RQ: 4, MO: 4, UE: 4, CA: 4, FM: 4, DA: 3, VF: 4 },
      signals: [
        {
          date: '2022-05-15',
          channel: 'filing',
          description: 'Owned manufacturing & 64% gross margin verified in early deck',
        },
        {
          date: '2022-08-10',
          channel: 'cohort_audit',
          description: '2.4x organic repeat cohort in Metro Tier-1',
        },
        {
          date: '2024-09-01',
          channel: 'post_cutoff',
          description: 'POST-CUTOFF SIGNAL — must be stripped when asOfDate is 2023-01-01',
        },
      ],
    },
    {
      id: 'hist-2',
      companyName: 'Example Cohort Co B (Replace With Real Passed / Written-Off Deal)',
      sector: 'India Consumer Brands',
      stageAtAsOf: 'Seed',
      geography: 'India',
      foundedDate: '2021-07-01',
      knownOutcome: 'failed',
      observableCriteria: { RQ: 1, MO: 2, UE: 1, CA: 1, FM: 2, DA: 1, VF: 2 },
      signals: [
        {
          date: '2022-06-20',
          channel: 'audit',
          description: 'Imported white-label SKUs with 32% gross margin',
        },
        {
          date: '2022-09-12',
          channel: 'cohort_audit',
          description: 'Paid-ads-only funnel; <12% 90-day repeat',
        },
      ],
    },
  ],
  null,
  2
);

export function BacktestLabView() {
  const [backtests, setBacktests] = useState<BacktestRunResult[]>([]);
  const [name, setName] = useState('Historical Portfolio Point-in-Time Validation');
  const [asOfDate, setAsOfDate] = useState('2023-01-01');
  const [cohortJson, setCohortJson] = useState('');
  const [running, setRunning] = useState(false);
  const [activeResult, setActiveResult] = useState<BacktestRunResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadBacktests = useCallback(async () => {
    try {
      const res = await fetch('/api/backtest', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setBacktests(Array.isArray(data.backtests) ? data.backtests : []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadBacktests();
  }, [loadBacktests]);

  async function handleRunBacktest() {
    setErrorMsg(null);
    if (!cohortJson.trim()) {
      setErrorMsg('Paste your user-supplied historical cohort JSON (or click Load JSON Schema Template to see the expected format).');
      return;
    }
    let parsedCohort: unknown;
    try {
      parsedCohort = JSON.parse(cohortJson);
    } catch {
      setErrorMsg('Invalid JSON syntax in historical cohort input.');
      return;
    }

    setRunning(true);
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim() || `Backtest as of ${asOfDate}`,
          asOfDate,
          cohort: parsedCohort,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backtest failed');
      setActiveResult(data.backtest as BacktestRunResult);
      await loadBacktests();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backtest execution error');
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#2EC4B6]">
          Point-in-Time Historical Thesis Backtesting Engine
        </span>
        <h1 className="font-display text-2xl font-bold text-[#F5EFE6] mt-0.5">
          Anti-Lookahead Retrospective Evaluator (Recall@K · Precision@K · Lead Time)
        </h1>
      </div>

      <section className="espresso-card rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-mono text-[10px] uppercase text-[#857A6D] mb-1">Backtest Run Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] text-xs text-[#F5EFE6]"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#857A6D] mb-1">
              Strict Cutoff Date (asOfDate)
            </label>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2F2821] font-mono text-xs text-[#F5EFE6]"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="font-mono text-[10px] uppercase text-[#857A6D]">
              User-Supplied Historical Cohort JSON (Dated Signals &amp; Realized Outcomes)
            </label>
            <button
              type="button"
              onClick={() => setCohortJson(USER_EDITABLE_COHORT_TEMPLATE)}
              className="px-2.5 py-1 rounded-lg bg-[#211C17] border border-[#332B23] font-mono text-[10px] text-[#D4A373]"
            >
              Load Editable JSON Format Template
            </button>
          </div>
          <textarea
            rows={9}
            value={cohortJson}
            onChange={(e) => setCohortJson(e.target.value)}
            placeholder="Paste an array of historical companies with dated pre-cutoff signals and actual outcomes. Any signal observed after asOfDate is strictly masked out to prevent look-ahead bias."
            className="w-full px-3 py-2.5 rounded-xl bg-[#120F0D] border border-[#2F2821] font-mono text-xs text-[#F5EFE6]"
          />
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#E63946]/15 border border-[#E63946]/40 text-xs text-[#F5EFE6]">
            {errorMsg}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunBacktest()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs disabled:opacity-60"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Point-in-Time Backtest
          </button>
        </div>
      </section>

      {activeResult && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A241E] pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#F5EFE6]">{activeResult.name}</h2>
              <p className="text-xs font-mono text-[#2EC4B6]">
                Cutoff: {activeResult.asOfDate} · Masked {activeResult.lookAheadSignalsStripped} post-cutoff signals (zero look-ahead leakage)
              </p>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2EC4B6]/15 font-mono text-[10px] text-[#2EC4B6]">
              <ShieldCheck className="h-3.5 w-3.5" />
              Point-in-Time Verified
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
            <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
              <div className="text-[10px] text-[#857A6D]">Coverage @ Cutoff</div>
              <div className="text-lg font-bold text-[#F5EFE6] mt-0.5">{activeResult.coveragePct}%</div>
            </div>
            <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
              <div className="text-[10px] text-[#857A6D]">Recall@K (Top Bucket)</div>
              <div className="text-lg font-bold text-[#2EC4B6] mt-0.5">
                {activeResult.metricsByK[0]?.recallAtKPct ?? 0}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
              <div className="text-[10px] text-[#857A6D]">Precision@K</div>
              <div className="text-lg font-bold text-[#D4A373] mt-0.5">
                {activeResult.metricsByK[0]?.precisionAtKPct ?? 0}%
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
              <div className="text-[10px] text-[#857A6D]">Mean Lead Time</div>
              <div className="text-lg font-bold text-[#E07A5F] mt-0.5">
                {activeResult.meanDiscoveryLeadTimeDays !== null ? `${activeResult.meanDiscoveryLeadTimeDays}d` : 'N/A'}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#D4A373]/30 text-[11px] text-[#B8ADA0] flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-[#D4A373] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#D4A373]">Honest Backtest Limitation Disclosure:</strong>{' '}
              {activeResult.survivorshipBiasDisclosure} {activeResult.limitations.join(' ')}
            </div>
          </div>
        </section>
      )}

      {/* Saved Runs */}
      <section className="espresso-card rounded-2xl p-5 space-y-3">
        <h3 className="font-display text-base font-bold text-[#F5EFE6] flex items-center gap-2">
          <History className="h-4 w-4 text-[#D4A373]" />
          Saved Historical Backtests ({backtests.length})
        </h3>
        {backtests.length === 0 ? (
          <p className="text-xs text-[#857A6D]">No backtest runs saved in this workspace yet.</p>
        ) : (
          <div className="space-y-2">
            {backtests.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveResult(b)}
                className="w-full p-3 rounded-xl bg-[#120F0D] hover:bg-[#191512] border border-[#26201B] text-left flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#F5EFE6]">{b.name}</div>
                  <div className="font-mono text-[10px] text-[#857A6D]">
                    Cutoff {b.asOfDate} · {b.cohortSize} cos · Masked {b.lookAheadSignalsStripped} future signals
                  </div>
                </div>
                <span className="font-mono text-[#2EC4B6]">Coverage {b.coveragePct}%</span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
