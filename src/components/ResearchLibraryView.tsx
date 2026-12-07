'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Copy,
  Filter,
  Library,
  Loader2,
  Plus,
  RotateCcw,
  Scale,
  Trash2,
} from 'lucide-react';
import type { EvidenceRegisterItem, ThesisDocument } from '@/lib/radar/v3Types';
import type {
  InvestabilityVerdictV4,
  MandateAlignmentReportV5,
  ResearchDepthBriefV5,
} from '@/lib/radar/v4Types';
import type { ThesisSummaryCard } from './HomeWorkspaceView';
import { getCachedSessionThesis } from '@/lib/navigation/sessionThesisCache';
import { ThesisCompareView } from './ThesisCompareView';
import { EpistemicDistributionStrip } from './ThesisVisualizationsV5';

export type LibraryMode = 'saved' | 'compare';

type VerdictFilter = 'ALL' | InvestabilityVerdictV4;
type MandateFitFilter = 'ALL' | 'strong' | 'conditional' | 'weak' | 'unscored';

interface LibraryEnrichedMeta {
  mandateFitScore: number | null;
  alignmentVerdict: MandateAlignmentReportV5['alignmentVerdict'] | null;
  investabilityVerdict: InvestabilityVerdictV4;
  epistemicBreakdown: ResearchDepthBriefV5['epistemicBreakdown'] | null;
  evidenceRegister: EvidenceRegisterItem[];
  skepticismScore: number | null;
}

const VERDICT_BADGE_META: Record<
  InvestabilityVerdictV4,
  { label: string; short: string; cls: string }
> = {
  investable_high_conviction: {
    label: 'High Conviction',
    short: 'High Conviction',
    cls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
  investable_conditional: {
    label: 'Conditional',
    short: 'Conditional',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  },
  monitor_only: {
    label: 'Monitor Only',
    short: 'Monitor',
    cls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  },
  not_investable: {
    label: 'Do Not Invest',
    short: 'Not Investable',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  },
};

function normalizeVerdict(raw?: string | null): InvestabilityVerdictV4 {
  if (
    raw === 'investable_high_conviction' ||
    raw === 'investable_conditional' ||
    raw === 'monitor_only' ||
    raw === 'not_investable'
  ) {
    return raw;
  }
  return 'investable_conditional';
}

function parseMandateFitFromSummary(card: ThesisSummaryCard): number | null {
  const m = card.convictionLevel?.match(/Mandate Fit:[^()]*\((\d{1,3})\/100/i);
  if (m) {
    const val = Number(m[1]);
    if (Number.isFinite(val) && val >= 0 && val <= 100) return val;
  }
  return null;
}

function getMandateBadgeCls(score: number | null): string {
  if (score === null) return 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]';
  if (score >= 75) return 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30';
  if (score >= 50) return 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30';
  if (score >= 30) return 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30';
  return 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35';
}

function matchesMandateFilter(score: number | null, filter: MandateFitFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'unscored') return score === null;
  if (score === null) return false;
  if (filter === 'strong') return score >= 75;
  if (filter === 'conditional') return score >= 50 && score < 75;
  return score < 50;
}

interface ResearchLibraryViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onDeleteThesis: (id: string) => void;
  onCreateNew: () => void;
  initialMode?: LibraryMode;
  onModeChange?: (mode: LibraryMode) => void;
}

export function ResearchLibraryView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onOpenThesis,
  onCloneReference,
  onDeleteThesis,
  onCreateNew,
  initialMode = 'saved',
  onModeChange,
}: ResearchLibraryViewProps) {
  const [mode, setMode] = useState<LibraryMode>(initialMode);
  const [verdictFilter, setVerdictFilter] = useState<VerdictFilter>('ALL');
  const [mandateFilter, setMandateFilter] = useState<MandateFitFilter>('ALL');
  const [enrichedById, setEnrichedById] = useState<Record<string, LibraryEnrichedMeta>>({});
  const [hydratingMeta, setHydratingMeta] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const allIdsKey = useMemo(
    () => [referenceCase.id, ...orgTheses.map((t) => `${t.id}:v${t.version}`)].join('|'),
    [orgTheses, referenceCase.id]
  );

  useEffect(() => {
    if (mode !== 'saved') return;
    let cancelled = false;
    const idsToFetch = Array.from(new Set([referenceCase.id, ...orgTheses.map((t) => t.id)]));
    if (idsToFetch.length === 0) return;

    setHydratingMeta(true);
    const versionById = new Map<string, number>();
    versionById.set(referenceCase.id, referenceCase.version);
    for (const t of orgTheses) versionById.set(t.id, t.version);

    Promise.allSettled(
      idsToFetch.map(async (id) => {
        const cached = getCachedSessionThesis(id);
        const expectedVer = versionById.get(id) ?? 0;
        let doc: ThesisDocument | undefined =
          cached && cached.version >= expectedVer ? cached : undefined;
        if (!doc) {
          const res = await fetch(`/api/theses/${encodeURIComponent(id)}`, { cache: 'no-store' });
          if (!res.ok) return null;
          const data = (await res.json()) as { thesis?: ThesisDocument };
          doc = data.thesis;
        }
        if (!doc) return null;
        const meta: LibraryEnrichedMeta = {
          mandateFitScore: doc.v5MandateAlignment?.overallFitScore ?? null,
          alignmentVerdict: doc.v5MandateAlignment?.alignmentVerdict ?? null,
          investabilityVerdict: normalizeVerdict(
            doc.v4Assassination?.investabilityVerdict ?? doc.investabilityVerdict
          ),
          epistemicBreakdown: doc.v5ResearchDepth?.epistemicBreakdown ?? null,
          evidenceRegister: doc.evidenceRegister ?? [],
          skepticismScore: doc.v5DevilsAdvocate?.overallSkepticismScore ?? null,
        };
        return { id, meta };
      })
    )
      .then((results) => {
        if (cancelled) return;
        const next: Record<string, LibraryEnrichedMeta> = {};
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value) {
            next[r.value.id] = r.value.meta;
          }
        }
        setEnrichedById((prev) => ({ ...prev, ...next }));
      })
      .finally(() => {
        if (!cancelled) setHydratingMeta(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, allIdsKey, orgTheses, referenceCase.id]);

  function handleSwitchMode(next: LibraryMode) {
    setMode(next);
    onModeChange?.(next);
  }

  const enrichedOrgTheses = useMemo(() => {
    return orgTheses.map((t) => {
      const meta = enrichedById[t.id];
      const verdict = meta?.investabilityVerdict ?? normalizeVerdict(t.investabilityVerdict);
      const mandateFitScore =
        meta !== undefined ? meta.mandateFitScore : parseMandateFitFromSummary(t);
      return { card: t, meta, verdict, mandateFitScore };
    });
  }, [orgTheses, enrichedById]);

  const verdictCounts = useMemo(() => {
    const counts: Record<InvestabilityVerdictV4, number> = {
      investable_high_conviction: 0,
      investable_conditional: 0,
      monitor_only: 0,
      not_investable: 0,
    };
    for (const item of enrichedOrgTheses) {
      counts[item.verdict] += 1;
    }
    return counts;
  }, [enrichedOrgTheses]);

  const filteredOrgTheses = useMemo(() => {
    return enrichedOrgTheses.filter((item) => {
      if (verdictFilter !== 'ALL' && item.verdict !== verdictFilter) return false;
      if (!matchesMandateFilter(item.mandateFitScore, mandateFilter)) return false;
      return true;
    });
  }, [enrichedOrgTheses, verdictFilter, mandateFilter]);

  const hasActiveFilter = verdictFilter !== 'ALL' || mandateFilter !== 'ALL';
  const refMeta = enrichedById[referenceCase.id];
  const refVerdict =
    refMeta?.investabilityVerdict ?? normalizeVerdict(referenceCase.investabilityVerdict);
  const refMandateFit =
    refMeta !== undefined ? refMeta.mandateFitScore : parseMandateFitFromSummary(referenceCase);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Institutional Research Library
          </div>
          <h1 className="font-display text-2xl font-bold text-[#0F172A] mt-0.5">
            {mode === 'compare'
              ? 'Side-by-Side Investment Thesis Comparison'
              : 'Workspace Theses & Reference Benchmark'}
          </h1>
        </div>

        {!onModeChange && (
          <div className="flex flex-wrap items-center gap-3">
            <div
              className="inline-flex items-center p-1 rounded-xl bg-[#F3F4F6] border border-[#E5E7EB]"
              role="tablist"
              aria-label="Library view mode"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'saved'}
                onClick={() => handleSwitchMode('saved')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  mode === 'saved'
                    ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Library className="h-3.5 w-3.5" />
                Saved Theses ({orgTheses.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'compare'}
                onClick={() => handleSwitchMode('compare')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition ${
                  mode === 'compare'
                    ? 'bg-white text-[#1D4ED8] font-semibold shadow-sm border border-[#E5E7EB]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                Compare Side-by-Side
              </button>
            </div>

            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-semibold text-xs transition shadow-sm"
            >
              <Plus className="h-3.5 w-3.5" />
              New Thesis
            </button>
          </div>
        )}
      </div>

      {mode === 'compare' ? (
        <ThesisCompareView
          orgTheses={orgTheses}
          referenceCase={referenceCase}
          isCloningRef={isCloningRef}
          onOpenThesis={onOpenThesis}
          onCloneReference={onCloneReference}
          onCreateNew={onCreateNew}
        />
      ) : (
        <div className="flex flex-col gap-6">
          {/* Section 1: Customer's Private Workspace Theses (reorders below Benchmark when empty so best work leads) */}
          <section
            className={`rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4 ${
              orgTheses.length === 0 ? 'order-2' : 'order-1'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E4DE] pb-3.5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#111318]">
                  Your Workspace Theses ({filteredOrgTheses.length}
                  {hasActiveFilter ? ` of ${orgTheses.length}` : ''})
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Private investment memos generated or cloned by your team, isolated from shared benchmarks.
                </p>
              </div>
              {orgTheses.length >= 1 && (
                <button
                  type="button"
                  onClick={() => handleSwitchMode('compare')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1D4ED8]/[0.07] hover:bg-[#1D4ED8]/[0.12] border border-[#1D4ED8]/20 text-xs font-semibold text-[#1D4ED8] transition"
                >
                  <Scale className="h-3.5 w-3.5" />
                  Compare Against Reference
                </button>
              )}
            </div>

            {/* Compact Mandate Fit & Investability Verdict Filter Strip */}
            {orgTheses.length > 0 && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#475569] font-semibold">
                    <Filter className="h-3 w-3 text-[#1D4ED8]" />
                    Filter by Investability Verdict &amp; Mandate Fit
                    {hydratingMeta && (
                      <span className="inline-flex items-center gap-1 text-[#64748B] font-normal ml-1">
                        <Loader2 className="h-3 w-3 animate-spin" /> syncing V5 scores
                      </span>
                    )}
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={() => {
                        setVerdictFilter('ALL');
                        setMandateFilter('ALL');
                      }}
                      className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#1D4ED8] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset Filters
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-mono text-[10px] uppercase text-[#64748B] mr-1">Verdict:</span>
                    <button
                      type="button"
                      onClick={() => setVerdictFilter('ALL')}
                      className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] transition ${
                        verdictFilter === 'ALL'
                          ? 'bg-[#0F172A] text-white border-[#0F172A] font-semibold'
                          : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
                      }`}
                    >
                      All ({orgTheses.length})
                    </button>
                    {(Object.keys(VERDICT_BADGE_META) as InvestabilityVerdictV4[]).map((vk) => (
                      <button
                        key={vk}
                        type="button"
                        onClick={() => setVerdictFilter(vk)}
                        className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] transition tabular-nums ${
                          verdictFilter === vk
                            ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] font-semibold'
                            : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
                        }`}
                      >
                        {VERDICT_BADGE_META[vk].short} ({verdictCounts[vk]})
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="font-mono text-[10px] uppercase text-[#64748B] mr-1">
                      Mandate Fit:
                    </span>
                    {(
                      [
                        { id: 'ALL', label: 'Any' },
                        { id: 'strong', label: 'Strong ≥75' },
                        { id: 'conditional', label: '50–74' },
                        { id: 'weak', label: '<50' },
                        { id: 'unscored', label: 'Unscored' },
                      ] as Array<{ id: MandateFitFilter; label: string }>
                    ).map((mf) => (
                      <button
                        key={mf.id}
                        type="button"
                        onClick={() => setMandateFilter(mf.id)}
                        className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] transition ${
                          mandateFilter === mf.id
                            ? 'bg-[#0F766E] text-white border-[#0F766E] font-semibold'
                            : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
                        }`}
                      >
                        {mf.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {orgTheses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-3">
                <div className="font-display text-sm font-semibold text-[#0F172A]">
                  Your workspace research library is currently empty
                </div>
                <p className="text-xs text-[#64748B] max-w-lg mx-auto leading-relaxed">
                  Generate an autonomous thesis for any industry or clone the isolated Reference Study above to test custom assumptions and side-by-side comparisons.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={onCreateNew}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-semibold text-xs transition"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create New Thesis
                    </button>
                  <button
                    type="button"
                    disabled={isCloningRef}
                    onClick={onCloneReference}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition"
                  >
                    {isCloningRef ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
                    )}
                    Clone Reference Study
                  </button>
                </div>
              </div>
            ) : filteredOrgTheses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center space-y-2">
                <div className="text-xs font-semibold text-[#0F172A]">
                  No workspace theses match the selected Verdict and Mandate Fit filters.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setVerdictFilter('ALL');
                    setMandateFilter('ALL');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-medium text-[#1D4ED8] hover:bg-[#F8FAFC]"
                >
                  <RotateCcw className="h-3 w-3" /> Clear Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredOrgTheses.map(({ card: t, meta, verdict, mandateFitScore }) => {
                  const vMeta = VERDICT_BADGE_META[verdict];
                  return (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] transition flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#0F766E]/10 border border-[#0F766E]/25 text-[#0F766E] font-mono text-[10px] font-medium uppercase">
                              {t.provenance} · v{t.version}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${vMeta.cls}`}>
                              {vMeta.label}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold tabular-nums ${getMandateBadgeCls(
                                mandateFitScore
                              )}`}
                            >
                              {mandateFitScore !== null ? `Fit ${mandateFitScore}/100` : 'Fit: Unscored'}
                            </span>
                          </div>
                          <span className="font-mono text-[11px] text-[#64748B]">{t.preparedDate}</span>
                        </div>
                        <h3 className="font-display text-sm font-semibold text-[#0F172A]">{t.title}</h3>
                        <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">{t.subtitle}</p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 font-mono text-center text-xs">
                        <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B] uppercase">Base SOM</div>
                          <div className="font-semibold text-[#0F766E] tabular-nums mt-0.5">
                            {t.somBaseRevenue > 0
                              ? `${t.currencySymbol}${t.somBaseRevenue.toLocaleString()}${t.unitLabel}`
                              : 'unknown'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B] uppercase">Exp MOIC</div>
                          <div className="font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                            {t.expectedMoic.toFixed(2)}x
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B] uppercase">Universe</div>
                          <div className="font-semibold text-[#0F172A] tabular-nums mt-0.5">
                            {t.companiesCount} cos
                          </div>
                        </div>
                      </div>

                      {/* Epistemic Coverage Visual Bar per Thesis Row */}
                      <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5">
                        {meta ? (
                          <EpistemicDistributionStrip
                            compact
                            breakdown={meta.epistemicBreakdown}
                            evidenceRegister={meta.evidenceRegister}
                          />
                        ) : (
                          <div className="font-mono text-[10px] text-[#64748B]">
                            {hydratingMeta
                              ? 'Loading epistemic evidence distribution...'
                              : 'Open thesis to inspect epistemic coverage.'}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#E2E8F0]">
                        <button
                          type="button"
                          onClick={() => onOpenThesis(t.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs transition"
                        >
                          Open Reader
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteThesis(t.id)}
                          className="p-1.5 rounded-lg text-[#64748B] hover:text-[#B91C1C] hover:bg-[#B91C1C]/10 transition"
                          title="Delete workspace thesis"
                          aria-label={`Delete ${t.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Isolated Reference Case Shelf */}
          <section
            className={`rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4 ${
              orgTheses.length === 0 ? 'order-1' : 'order-2'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3.5">
              <div>
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#B45309] font-medium">
                  Isolated Reference Study
                </span>
                <h2 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
                  {referenceCase.title}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] font-semibold ${VERDICT_BADGE_META[refVerdict].cls}`}
                >
                  {VERDICT_BADGE_META[refVerdict].label}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[10.5px] font-semibold tabular-nums ${getMandateBadgeCls(
                    refMandateFit
                  )}`}
                >
                  {refMandateFit !== null ? `Fit ${refMandateFit}/100` : 'Fit: Unscored'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#B45309]/10 border border-[#B45309]/25 font-mono text-[10.5px] font-medium text-[#B45309]">
                  {referenceCase.provenance}
                </span>
              </div>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              {referenceCase.provenanceDisclaimer}
            </p>

            {refMeta && (
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                <EpistemicDistributionStrip
                  compact
                  breakdown={refMeta.epistemicBreakdown}
                  evidenceRegister={refMeta.evidenceRegister}
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white font-semibold text-xs transition"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Open Full 25-Section Reader
              </button>
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F3F4F6] border border-[#E5E7EB] text-xs font-medium text-[#0F172A] transition disabled:opacity-60"
              >
                {isCloningRef ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1D4ED8]" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
                )}
                {isCloningRef ? 'Cloning...' : 'Clone Editable Copy to Workspace'}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
