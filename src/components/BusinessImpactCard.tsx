'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, ClipboardCheck, Clock, Plus, RefreshCw } from 'lucide-react';
import type { ImpactSummary } from '@/lib/platform/outcomes';
import type { MetricBasis, OutcomeRecord } from '@/lib/platform/types';

export function BusinessImpactCard() {
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [outcomes, setOutcomes] = useState<OutcomeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [category, setCategory] = useState('thesis-research');
  const [metricBasis, setMetricBasis] = useState<MetricBasis>('measured');
  const [baselineMinutes, setBaselineMinutes] = useState('180');
  const [actualMinutes, setActualMinutes] = useState('45');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [actualOutcome, setActualOutcome] = useState('');

  const loadOutcomes = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/outcomes', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { outcomes?: OutcomeRecord[]; summary?: ImpactSummary };
        setOutcomes(Array.isArray(data.outcomes) ? data.outcomes : []);
        setSummary(data.summary ?? null);
      }
    } catch {
      // Honest degraded load — never fabricate fallback savings
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOutcomes();
  }, [loadOutcomes]);

  async function handleRecordOutcome(e: React.FormEvent) {
    e.preventDefault();
    if (!expectedOutcome.trim() || !actualOutcome.trim()) {
      setErrorMsg('Enter both expected outcome and observed actual outcome.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/outcomes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          metricBasis,
          recommendationAccepted: true,
          reworkRequired: false,
          baselineMinutes: Number(baselineMinutes) || undefined,
          actualMinutes: Number(actualMinutes) || undefined,
          expectedOutcome: expectedOutcome.trim(),
          actualOutcome: actualOutcome.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Sign in to persist measured outcomes in your private workspace.');
      } else {
        setExpectedOutcome('');
        setActualOutcome('');
        setShowForm(false);
        await loadOutcomes();
      }
    } catch {
      setErrorMsg('Network error recording outcome.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#BECEC6] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#17694A]/35 bg-[#17694A]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#17694A]">
            <Activity className="h-3 w-3" />
            Measured Workspace Impact Ledger (/api/outcomes)
          </span>
          <h2 className="mt-2 font-display text-lg font-semibold text-[#14171A]">
            Verified Research &amp; Diligence Outcomes (Zero Fabricated ROI)
          </h2>
          <p className="mt-1 text-xs text-[#3F4542] max-w-2xl">
            Reads live tenant-scoped outcomes from <code className="font-mono text-[#8A5A12]">/api/outcomes</code>. Measured capacity recovered (minutes) is reported separately from user estimates and never conflated with cash savings.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOutcomes()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#3F4542] hover:text-[#14171A] transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D93A0F]/15 hover:bg-[#D93A0F] border border-[#D93A0F]/40 text-xs font-semibold text-[#D93A0F] hover:text-[#E4EAE7] transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Log Measured Outcome
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={(e) => void handleRecordOutcome(e)} className="mt-4 p-4 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs text-[#14171A]"
              >
                <option value="thesis-research">Thesis Research</option>
                <option value="startup-screening">Startup Screening</option>
                <option value="financial-modelling">Financial Modelling</option>
                <option value="ic-diligence">IC Diligence</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Metric Basis</label>
              <select
                value={metricBasis}
                onChange={(e) => setMetricBasis(e.target.value as MetricBasis)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs text-[#14171A]"
              >
                <option value="measured">Measured (timed)</option>
                <option value="user_reported">User-Reported</option>
                <option value="estimated">Estimated</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Baseline Minutes</label>
              <input
                type="number"
                min={0}
                value={baselineMinutes}
                onChange={(e) => setBaselineMinutes(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-[#626A66] mb-1">Actual Minutes</label>
              <input
                type="number"
                min={0}
                value={actualMinutes}
                onChange={(e) => setActualMinutes(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs font-mono text-[#14171A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={expectedOutcome}
              onChange={(e) => setExpectedOutcome(e.target.value)}
              placeholder="Expected outcome (e.g., Screen 20 pet-nutrition startups & size SAM)"
              className="w-full px-3 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs text-[#14171A]"
            />
            <input
              type="text"
              value={actualOutcome}
              onChange={(e) => setActualOutcome(e.target.value)}
              placeholder="Observed actual outcome (e.g., Produced verified workbook & 2 diligence leads)"
              className="w-full px-3 py-2 rounded-lg bg-[#E3EAE6] border border-[#C6D4CD] text-xs text-[#14171A]"
            />
          </div>
          {errorMsg && <p className="text-xs text-[#B3122A]">{errorMsg}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-3 py-1.5 rounded-lg bg-[#DFE6E2] text-xs text-[#3F4542]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 rounded-lg bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Outcome Record'}
            </button>
          </div>
        </form>
      )}

      {!summary || summary.totalOutcomesLogged === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[#B3C6BC] bg-[#F6F4EE] p-5 text-center space-y-1.5">
          <div className="text-xs font-semibold text-[#14171A]">
            No measured outcomes recorded in this workspace yet (0 logged)
          </div>
          <p className="text-[11px] text-[#626A66] max-w-xl mx-auto">
            ThesisRadar never fabricates hours saved or projected dollar ROI. Log actual timed research cycles or partner decisions via <strong className="text-[#3F4542]">Log Measured Outcome</strong> to track verifiable team leverage.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[#BECEC6] bg-[#E4EAE7] p-4">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#626A66]">
                <ClipboardCheck className="h-3.5 w-3.5 text-[#17694A]" />
                Measured Outcomes
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#17694A] tabular-nums">
                {summary.measuredCount}
              </div>
              <p className="mt-1 text-[11px] text-[#626A66]">
                User-reported: {summary.userReportedCount} · Estimated: {summary.estimatedCount}
              </p>
            </div>
            <div className="rounded-xl border border-[#BECEC6] bg-[#E4EAE7] p-4">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#626A66]">
                <Clock className="h-3.5 w-3.5 text-[#8A5A12]" />
                Measured Capacity Recovered
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#8A5A12] tabular-nums">
                {summary.measuredMinutesRecovered} min
              </div>
              <p className="mt-1 text-[11px] text-[#626A66]">
                Estimated (kept separate): {summary.estimatedMinutesRecovered} min
              </p>
            </div>
            <div className="rounded-xl border border-[#BECEC6] bg-[#E4EAE7] p-4">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#626A66]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D93A0F]" />
                Acceptance Rate
              </div>
              <div className="mt-2 font-mono text-2xl font-bold text-[#D93A0F] tabular-nums">
                {summary.acceptanceRatePct !== null ? `${summary.acceptanceRatePct}%` : 'Insufficient data'}
              </div>
              <p className="mt-1 text-[11px] text-[#626A66]">
                {summary.acceptedRecommendations} accepted / {summary.rejectedRecommendations} rejected
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {outcomes.slice(0, 4).map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-xs">
                <div className="min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-[#DFE6E2] border border-[#B3C6BC] font-mono text-[10px] text-[#8A5A12] mr-2 uppercase">
                    {o.metricBasis}
                  </span>
                  <span className="text-[#14171A] font-medium">{o.actualOutcome}</span>
                </div>
                <span className="font-mono text-[10px] text-[#626A66]">{o.createdAt.slice(0, 10)}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#626A66]">{summary.policyDisclosure}</p>
        </div>
      )}
    </section>
  );
}
