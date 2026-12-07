'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  HelpCircle,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  compareTheses,
  type ThesisComparisonColumn,
  type ThesisComparisonMatrixRow,
  type ThesisComparisonReport,
} from '@/lib/radar/thesisCompare';
import { getCachedSessionThesis } from '@/lib/navigation/sessionThesisCache';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import type { InvestabilityVerdictV4 } from '@/lib/radar/v4Types';
import type { ThesisSummaryCard } from './HomeWorkspaceView';
import {
  CrossThesisComparisonChart,
  type CrossThesisMetricItem,
} from './ThesisVisualizationsV5';

interface ThesisCompareViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onCreateNew: () => void;
}

const VERDICT_META: Record<InvestabilityVerdictV4, { label: string; cls: string }> = {
  investable_high_conviction: {
    label: 'Investable · High Conviction',
    cls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/25',
  },
  investable_conditional: {
    label: 'Investable · Conditional',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/25',
  },
  monitor_only: {
    label: 'Monitor Only',
    cls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  },
  not_investable: {
    label: 'Do Not Invest',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25',
  },
};

const MATRIX_SECTIONS: Array<{
  category: ThesisComparisonMatrixRow['category'];
  title: string;
}> = [
  { category: 'verdict', title: 'Investability Verdict & Conviction' },
  { category: 'market_and_unit_economics', title: 'Market Sizing & Unit Economics' },
  { category: 'returns_and_risk', title: 'Venture Returns & Downside Risk' },
  { category: 'pipeline_and_evidence', title: 'Evidence Rigor & Diligence Coverage' },
  { category: 'scope', title: 'Mandate Scope & Execution Depth' },
];

function formatMatrixCell(row: ThesisComparisonMatrixRow, col: ThesisComparisonColumn): React.ReactNode {
  const val = row.valuesByThesisId[col.thesisId];
  if (val === null || val === undefined || val === 'unknown') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#B45309]/10 border border-[#B45309]/25 font-mono text-[11px] font-medium text-[#B45309]">
        unknown
      </span>
    );
  }

  if (row.metricKey === 'investabilityVerdict') {
    const v = String(val) as InvestabilityVerdictV4;
    const meta = VERDICT_META[v] ?? VERDICT_META.investable_conditional;
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[11px] font-semibold ${meta.cls}`}>
        {meta.label}
      </span>
    );
  }

  if (row.metricKey === 'expectedMoic') {
    const num = Number(val);
    const tone = num >= 2.5 ? 'text-[#0F766E]' : num >= 1.5 ? 'text-[#1D4ED8]' : 'text-[#B91C1C]';
    return <span className={`font-mono text-sm font-semibold tabular-nums ${tone}`}>{num.toFixed(2)}x</span>;
  }

  if (row.metricKey === 'downsideLossProbabilityPct') {
    const num = Number(val);
    const tone = num >= 60 ? 'text-[#B91C1C]' : num >= 45 ? 'text-[#B45309]' : 'text-[#0F766E]';
    return <span className={`font-mono text-xs font-semibold tabular-nums ${tone}`}>{num.toFixed(1)}%</span>;
  }

  if (
    row.metricKey === 'shareSamLikeForLikePct' ||
    row.metricKey === 'contributionMarginPct' ||
    row.metricKey === 'breakoutProbabilityPct' ||
    row.metricKey === 'verifiedOrFilingEvidencePct'
  ) {
    const num = Number(val);
    return <span className="font-mono text-xs font-medium text-[#0F172A] tabular-nums">{num.toFixed(1)}%</span>;
  }

  if (row.metricKey === 'ltvToPaidCac') {
    const num = Number(val);
    const tone = num >= 3 ? 'text-[#0F766E]' : num >= 1.5 ? 'text-[#B45309]' : 'text-[#B91C1C]';
    return <span className={`font-mono text-xs font-semibold tabular-nums ${tone}`}>{num.toFixed(2)}x</span>;
  }

  if (row.metricKey === 'primaryResearchScore') {
    return <span className="font-mono text-xs font-medium text-[#0F172A] tabular-nums">{val} / 10</span>;
  }

  if (row.metricKey === 'somBaseRevenue') {
    return <span className="font-mono text-xs font-semibold text-[#0F172A] tabular-nums">{String(val)}</span>;
  }

  if (row.metricKey === 'archetype' || row.metricKey === 'researchMode') {
    return (
      <span className="font-mono text-[11px] text-[#475569] uppercase">
        {String(val).replace(/_/g, ' ')}
      </span>
    );
  }

  return <span className="text-xs text-[#0F172A] font-medium">{String(val)}</span>;
}

export function ThesisCompareView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onOpenThesis,
  onCloneReference,
  onCreateNew,
}: ThesisCompareViewProps) {
  const selectableTheses = useMemo<ThesisSummaryCard[]>(() => {
    const map = new Map<string, ThesisSummaryCard>();
    // Prioritize session-cached workspace theses first so freshly created/cloned theses
    // always resolve cleanly even across ephemeral serverless preview containers.
    const sessionBacked: ThesisSummaryCard[] = [];
    const serverOnly: ThesisSummaryCard[] = [];
    for (const t of orgTheses) {
      if (getCachedSessionThesis(t.id)) sessionBacked.push(t);
      else serverOnly.push(t);
    }
    for (const t of sessionBacked) map.set(t.id, t);
    map.set(referenceCase.id, referenceCase);
    for (const t of serverOnly) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [orgTheses, referenceCase]);

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    selectableTheses.slice(0, Math.min(2, selectableTheses.length)).map((t) => t.id)
  );
  const [report, setReport] = useState<ThesisComparisonReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [v5MetaById, setV5MetaById] = useState<
    Record<string, { mandateFitScore: number | null; skepticismScore: number | null }>
  >({});
  const [loadingV5Meta, setLoadingV5Meta] = useState(false);

  // Keep selectedIds valid whenever thesis list grows/shrinks (preserve reference when unchanged to avoid redundant re-fetches)
  useEffect(() => {
    const validIds = new Set(selectableTheses.map((t) => t.id));
    setSelectedIds((prev) => {
      const kept = prev.filter((id) => validIds.has(id));
      const next =
        kept.length >= 2
          ? kept
          : selectableTheses.length >= 2
            ? selectableTheses.slice(0, 2).map((t) => t.id)
            : selectableTheses.map((t) => t.id);
      if (next.length === prev.length && next.every((id, i) => id === prev[i])) {
        return prev;
      }
      return next;
    });
  }, [selectableTheses]);

  const runComparison = useCallback(async (ids: string[]) => {
    if (ids.length < 2) {
      setReport(null);
      return;
    }
    setLoading(true);
    setLoadingV5Meta(true);
    setErrorMsg(null);
    try {
      const [compareRes, ...detailResults] = await Promise.all([
        fetch('/api/theses/compare', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ thesisIds: ids }),
        }),
        ...ids.map(async (id) => {
          try {
            const r = await fetch(`/api/theses/${encodeURIComponent(id)}`, { cache: 'no-store' });
            if (!r.ok) return null;
            const json = (await r.json()) as { thesis?: ThesisDocument };
            if (!json.thesis) return null;
            return {
              id,
              mandateFitScore: json.thesis.v5MandateAlignment?.overallFitScore ?? null,
              skepticismScore: json.thesis.v5DevilsAdvocate?.overallSkepticismScore ?? null,
            };
          } catch {
            return null;
          }
        }),
      ]);

      const nextMeta: Record<string, { mandateFitScore: number | null; skepticismScore: number | null }> = {};
      for (const item of detailResults) {
        if (item) {
          nextMeta[item.id] = {
            mandateFitScore: item.mandateFitScore,
            skepticismScore: item.skepticismScore,
          };
        }
      }
      if (Object.keys(nextMeta).length > 0) {
        setV5MetaById((prev) => ({ ...prev, ...nextMeta }));
      }

      const data = await compareRes.json().catch(() => ({}));
      if (!compareRes.ok) {
        // Fallback for ephemeral preview sessions when a newly cloned/generated thesis
        // lives in session cache across serverless Lambda hops.
        const resolvedDocs: ThesisDocument[] = [];
        for (const id of ids) {
          const cached = getCachedSessionThesis(id);
          if (cached) {
            resolvedDocs.push(cached);
            continue;
          }
          try {
            const r = await fetch(`/api/theses/${encodeURIComponent(id)}`, { cache: 'no-store' });
            if (r.ok) {
              const j = (await r.json()) as { thesis?: ThesisDocument };
              if (j.thesis) resolvedDocs.push(j.thesis);
            }
          } catch {
            /* skip */
          }
        }
        if (resolvedDocs.length < 2 && !resolvedDocs.some((d) => d.id === referenceCase.id)) {
          try {
            const refRes = await fetch(`/api/theses/${encodeURIComponent(referenceCase.id)}`, { cache: 'no-store' });
            if (refRes.ok) {
              const refJson = (await refRes.json()) as { thesis?: ThesisDocument };
              if (refJson.thesis) resolvedDocs.push(refJson.thesis);
            }
          } catch {
            /* skip */
          }
        }
        if (resolvedDocs.length >= 2) {
          const fallbackMeta: Record<string, { mandateFitScore: number | null; skepticismScore: number | null }> = {};
          for (const d of resolvedDocs) {
            fallbackMeta[d.id] = {
              mandateFitScore: d.v5MandateAlignment?.overallFitScore ?? null,
              skepticismScore: d.v5DevilsAdvocate?.overallSkepticismScore ?? null,
            };
          }
          setV5MetaById((prev) => ({ ...prev, ...fallbackMeta }));
          setReport(compareTheses(resolvedDocs));
          return;
        }
        setErrorMsg(
          'One of the selected preview theses is no longer cached in this serverless instance. Select the Reference Case plus any thesis created in this session, or clone a fresh copy to compare.'
        );
        setReport(null);
        return;
      }
      setReport((data.comparison ?? null) as ThesisComparisonReport | null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error comparing theses.');
      setReport(null);
    } finally {
      setLoading(false);
      setLoadingV5Meta(false);
    }
  }, [referenceCase.id]);

  const visualComparisonItems = useMemo<CrossThesisMetricItem[]>(() => {
    if (!report) return [];
    const rankById = new Map(
      report.capitalAllocationSummary.evidenceAdjustedRanking.map((r) => [r.thesisId, r])
    );
    return report.columns.map((col) => {
      const rankRow = rankById.get(col.thesisId);
      const v5 = v5MetaById[col.thesisId];
      return {
        thesisId: col.thesisId,
        label: col.industry || col.title,
        geography: col.geography,
        mandateFitScore: v5?.mandateFitScore ?? null,
        expectedMoic: col.expectedMoic,
        evidenceCoverageScore: rankRow?.evidenceCoverageScore ?? col.verifiedOrFilingEvidencePct,
        skepticismScore: v5?.skepticismScore ?? null,
      };
    });
  }, [report, v5MetaById]);

  useEffect(() => {
    if (selectedIds.length >= 2) {
      void runComparison(selectedIds);
    } else {
      setReport(null);
    }
  }, [selectedIds, runComparison]);

  function toggleSelection(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev;
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  }

  if (selectableTheses.length < 2) {
    return (
      <section className="rounded-2xl bg-white border border-[#E5E7EB] p-8 sm:p-10 text-center space-y-4 shadow-sm">
        <div className="mx-auto h-11 w-11 rounded-xl bg-[#1D4ED8]/10 border border-[#1D4ED8]/20 flex items-center justify-center text-[#1D4ED8]">
          <Scale className="h-5 w-5" />
        </div>
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            At least 2 theses are needed for side-by-side comparison
          </h2>
          <p className="text-sm text-[#475569] leading-relaxed">
            Generate a thesis for any industry or clone the Reference Study to compare market sizing, unit economics, expected MOIC, evidence coverage, and capital-allocation rank side-by-side.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-semibold transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Generate New Thesis
          </button>
          <button
            type="button"
            disabled={isCloningRef}
            onClick={onCloneReference}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition disabled:opacity-60"
          >
            {isCloningRef ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" /> : <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />}
            {isCloningRef ? 'Cloning Reference Study...' : 'Clone Reference Study'}
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Selector Bar */}
      <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
              Side-by-Side Comparison Studio · Select 2–4 Theses
            </div>
            <h2 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
              Compare Market Depth, Unit Economics, Risk &amp; Evidence Rigor
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#64748B] tabular-nums">
              {selectedIds.length} / 4 selected
            </span>
            <button
              type="button"
              disabled={loading || selectedIds.length < 2}
              onClick={() => void runComparison(selectedIds)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F4F6] hover:bg-[#E5E7EB] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#1D4ED8] ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {selectableTheses.map((t) => {
            const isSelected = selectedIds.includes(t.id);
            const canAdd = selectedIds.length < 4;
            const canRemove = selectedIds.length > 2;
            const disabled = (!isSelected && !canAdd) || (isSelected && !canRemove);
            return (
              <button
                key={t.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSelection(t.id)}
                className={`p-3 rounded-xl border text-left transition flex items-start gap-2.5 ${
                  isSelected
                    ? 'bg-[#1D4ED8]/[0.05] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/15'
                    : 'bg-[#F9FAFB] border-[#E5E7EB] hover:border-[#CBD5E1] disabled:opacity-50'
                }`}
              >
                <span
                  className={`mt-0.5 h-4 w-4 rounded flex items-center justify-center shrink-0 border transition ${
                    isSelected
                      ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                      : 'bg-white border-[#CBD5E1]'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3 stroke-[2.5]" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-[#0F172A] truncate">{t.industry || t.title}</span>
                    <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                      {t.isReferenceCase ? 'REF' : `v${t.version}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                    {t.geography} · {t.expectedMoic.toFixed(2)}x MOIC
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[#B91C1C]/30 bg-[#B91C1C]/[0.06] px-4 py-2.5 text-xs text-[#B91C1C] flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {loading && !report && (
        <div className="rounded-2xl bg-white border border-[#E5E7EB] p-12 text-center space-y-2">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8] mx-auto" />
          <div className="text-xs text-[#475569]">Computing deterministic comparison matrix...</div>
        </div>
      )}

      {report && (
        <div className="space-y-6 archival-rise">
          {/* Side-by-Side Cross-Thesis Visual Comparison Bar Chart */}
          <CrossThesisComparisonChart
            items={visualComparisonItems}
            loadingV5={loadingV5Meta}
            onOpenThesis={onOpenThesis}
          />

          {/* Evidence-Adjusted Capital-Allocation Summary Card */}
          <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#E5E7EB] bg-[#F9FAFB] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
                  Evidence-Adjusted Capital-Allocation Summary
                </div>
                <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
                  Deterministic Decision-Support Synthesis Across {report.thesisCount} Theses
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-white border border-[#E5E7EB] font-mono text-[11px] text-[#64748B]">
                Analytical Decision Support Only
              </span>
            </div>

            <div className="p-5 space-y-5">
              {/* 3 Spotlight Cards */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
                      <TrendingUp className="h-3.5 w-3.5" />
                      Expected Return Leader
                    </span>
                    <span className="font-mono text-sm font-bold text-[#1D4ED8] tabular-nums">
                      {report.capitalAllocationSummary.expectedReturnLeader.expectedMoic.toFixed(2)}x
                    </span>
                  </div>
                  <div className="font-display text-sm font-semibold text-[#0F172A]">
                    {report.capitalAllocationSummary.expectedReturnLeader.industry}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {report.capitalAllocationSummary.expectedReturnLeader.rationale}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#0F766E] font-medium">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Strongest Evidence Leader
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0F766E] tabular-nums">
                      {report.capitalAllocationSummary.strongestEvidenceLeader.evidenceCoverageScore}/100
                    </span>
                  </div>
                  <div className="font-display text-sm font-semibold text-[#0F172A]">
                    {report.capitalAllocationSummary.strongestEvidenceLeader.industry}
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    {report.capitalAllocationSummary.strongestEvidenceLeader.rationale}
                  </p>
                </div>

                <div className="rounded-xl border border-[#B45309]/25 bg-[#B45309]/[0.04] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#B45309] font-medium">
                      <HelpCircle className="h-3.5 w-3.5" />
                      #1 Rank-Flipping VOI Question
                    </span>
                    {report.capitalAllocationSummary.rankFlippingVoiQuestion.voiScore !== null && (
                      <span className="px-2 py-0.5 rounded bg-[#B45309]/10 font-mono text-[10px] font-semibold text-[#B45309]">
                        VOI {report.capitalAllocationSummary.rankFlippingVoiQuestion.voiScore.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs font-semibold text-[#0F172A] leading-snug">
                    {report.capitalAllocationSummary.rankFlippingVoiQuestion.question}
                  </div>
                  <div className="font-mono text-[11px] text-[#64748B]">
                    {report.capitalAllocationSummary.rankFlippingVoiQuestion.industry} · via{' '}
                    {report.capitalAllocationSummary.rankFlippingVoiQuestion.recommendedChannel.replace(/_/g, ' ')}
                  </div>
                  <p className="text-[11px] text-[#475569] leading-relaxed">
                    {report.capitalAllocationSummary.rankFlippingVoiQuestion.whyItCouldFlipRank}
                  </p>
                </div>
              </div>

              {/* Evidence-Adjusted Ranking Rows */}
              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#64748B]">
                  Evidence-Adjusted Priority Ranking
                </div>
                <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#E5E7EB] bg-white overflow-hidden">
                  {report.capitalAllocationSummary.evidenceAdjustedRanking.map((row) => {
                    const vm = VERDICT_META[row.investabilityVerdict] ?? VERDICT_META.investable_conditional;
                    const v5Meta = v5MetaById[row.thesisId];
                    return (
                      <div key={row.thesisId} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          <span className="h-6 w-6 rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] font-mono text-xs font-semibold text-[#0F172A] flex items-center justify-center shrink-0">
                            #{row.rank}
                          </span>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onOpenThesis(row.thesisId)}
                                className="text-sm font-semibold text-[#0F172A] hover:text-[#1D4ED8] inline-flex items-center gap-1 transition"
                              >
                                {row.industry}
                                <ArrowUpRight className="h-3.5 w-3.5 text-[#64748B]" />
                              </button>
                              <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${vm.cls}`}>
                                {vm.label}
                              </span>
                            </div>
                            <p className="text-xs text-[#475569]">{row.rationale}</p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#64748B]">Mandate Fit</div>
                            <div className="font-semibold text-[#0F172A]">
                              {v5Meta?.mandateFitScore !== null && v5Meta?.mandateFitScore !== undefined
                                ? `${v5Meta.mandateFitScore}/100`
                                : '—'}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#64748B]">Skepticism</div>
                            <div className="font-semibold text-[#B45309]">
                              {v5Meta?.skepticismScore !== null && v5Meta?.skepticismScore !== undefined
                                ? `${v5Meta.skepticismScore}/100`
                                : '—'}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#64748B]">MOIC</div>
                            <div className="font-semibold text-[#0F172A]">{row.expectedMoic.toFixed(2)}x</div>
                          </div>
                          <div className="text-right">
                            <div className="text-[10px] uppercase text-[#64748B]">Evidence</div>
                            <div className="font-semibold text-[#0F766E]">{row.evidenceCoverageScore}</div>
                          </div>
                          <div className="text-right pl-3 border-l border-[#E5E7EB]">
                            <div className="text-[10px] uppercase text-[#64748B]">Adj. Score</div>
                            <div className="text-sm font-bold text-[#1D4ED8]">{row.evidenceAdjustedScore}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] px-4 py-3 space-y-1">
                <p className="text-[11px] font-medium text-[#475569]">
                  {report.capitalAllocationSummary.decisionSupportDisclaimer}
                </p>
                <p className="font-mono text-[10px] text-[#64748B] leading-relaxed">
                  {report.capitalAllocationSummary.scoringFormula}
                </p>
              </div>
            </div>
          </section>

          {/* PitchBook-Grade Side-by-Side Comparison Matrix */}
          <section className="rounded-2xl bg-white border border-[#E5E7EB] overflow-hidden shadow-sm">
            <div className="px-5 py-4 border-b border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#0F172A]">
                Institutional Side-by-Side Matrix
              </h3>
              <span className="font-mono text-[11px] text-[#64748B]">
                Unknown inputs preserved explicitly — zero synthetic placeholders
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F9FAFB] border-b border-[#E5E7EB]">
                    <th className="py-3.5 px-4 text-[11px] font-mono uppercase tracking-wider text-[#64748B] min-w-[230px] sticky left-0 bg-[#F9FAFB] z-10 border-r border-[#E5E7EB]">
                      Metric &amp; Epistemic Basis
                    </th>
                    {report.columns.map((col) => (
                      <th key={col.thesisId} className="py-3.5 px-4 min-w-[210px] align-top">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenThesis(col.thesisId)}
                            className="text-left group"
                          >
                            <div className="text-sm font-semibold text-[#0F172A] group-hover:text-[#1D4ED8] transition inline-flex items-center gap-1">
                              {col.industry}
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#64748B] group-hover:text-[#1D4ED8]" />
                            </div>
                            <div className="font-mono text-[10px] text-[#64748B] mt-0.5">
                              {col.isReferenceCase ? 'Reference Study' : `Workspace v${col.version}`} · {col.geography}
                            </div>
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {MATRIX_SECTIONS.map((sec) => {
                    const rows = report.matrixRows.filter((r) => r.category === sec.category);
                    if (rows.length === 0) return null;
                    return (
                      <React.Fragment key={sec.category}>
                        <tr className="bg-[#F3F4F6]/80 border-y border-[#E5E7EB]">
                          <td
                            colSpan={report.columns.length + 1}
                            className="py-2 px-4 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]"
                          >
                            {sec.title}
                          </td>
                        </tr>
                        {rows.map((row) => (
                          <tr
                            key={row.metricKey}
                            className="border-b border-[#E5E7EB] last:border-0 hover:bg-[#F9FAFB]/70 transition"
                          >
                            <td className="py-3 px-4 sticky left-0 bg-white border-r border-[#E5E7EB] align-top">
                              <div className="text-xs font-medium text-[#0F172A]">{row.label}</div>
                              <div className="text-[11px] text-[#64748B] mt-0.5">{row.epistemicNote}</div>
                            </td>
                            {report.columns.map((col) => (
                              <td key={col.thesisId} className="py-3 px-4 align-top">
                                {formatMatrixCell(row, col)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Top Ranked Startups & Fatal Kill Conditions Band */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4 shadow-sm">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
                  Top Ranked Startups (Uncertainty-Bounded)
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Centre score with full [min–max] unknown-weight band preserved.
                </p>
              </div>
              <div className="space-y-4">
                {report.columns.map((col) => (
                  <div key={col.thesisId} className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">{col.industry}</span>
                      <span className="font-mono text-[11px] text-[#64748B]">
                        {col.companiesScreened} screened
                      </span>
                    </div>
                    {col.topRankedCompanies.length === 0 ? (
                      <div className="text-xs text-[#64748B] italic">
                        No startups indexed yet — zero fabricated companies.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#E5E7EB]">
                        {col.topRankedCompanies.map((c, idx) => (
                          <div key={c.companyId} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="font-mono text-[11px] text-[#64748B] mr-1.5">#{idx + 1}</span>
                              <span className="text-xs font-medium text-[#0F172A]">{c.companyName}</span>
                              <span className="ml-2 font-mono text-[10px] text-[#64748B] uppercase">
                                {c.funnelStatus.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <div className="font-mono text-xs tabular-nums shrink-0 text-right">
                              <span className="font-semibold text-[#0F766E]">{c.centreScore}</span>
                              <span className="text-[#64748B] ml-1">[{c.uncertaintyBand}]</span>
                              <span className="text-[10px] text-[#64748B] ml-1.5">{c.knownWeightPct}% known</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl bg-white border border-[#E5E7EB] p-5 space-y-4 shadow-sm">
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#B91C1C] font-medium">
                  Fatal Kill Conditions &amp; Falsification Triggers
                </div>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Measurable thresholds that invalidate each thesis before capital deployment.
                </p>
              </div>
              <div className="space-y-4">
                {report.columns.map((col) => (
                  <div key={col.thesisId} className="rounded-xl border border-[#B91C1C]/20 bg-[#B91C1C]/[0.025] p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A]">{col.industry}</span>
                      <span className="font-mono text-[10px] text-[#B91C1C]">
                        {col.openVoiGapsCount} open VOI gaps
                      </span>
                    </div>
                    {col.fatalKillConditions.length === 0 ? (
                      <div className="text-xs text-[#64748B]">No kill conditions recorded.</div>
                    ) : (
                      <ul className="space-y-1.5">
                        {col.fatalKillConditions.map((cond, idx) => (
                          <li key={idx} className="text-xs text-[#475569] leading-relaxed flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#B91C1C] shrink-0" />
                            <span>{cond}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
