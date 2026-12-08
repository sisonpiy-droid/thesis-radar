'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Target,
  XCircle,
} from 'lucide-react';
import {
  BklitAreaChart,
  type BklitChartPoint,
  type BklitChartSeries,
  type BklitRangeOption,
  type BklitReferenceLine,
} from '@/components/charts/BklitAreaChart';
import { useAnimeStaggerReveal } from '@/lib/motion/animeMotion';
import { computeVentureReturnModel } from '@/lib/radar/financialLab';
import type {
  EvidenceRegisterItem,
  MarketSizingModel,
  ScoredCompanyRecord,
  ThesisDocument,
  VentureReturnModel,
} from '@/lib/radar/v3Types';
import type {
  CompanyDecisionRationaleV5,
  CompanyEvidenceScoreV4,
  CompiledFinancialModelBundleV4,
  DevilsAdvocateQuestionV5,
  DevilsAdvocateReviewV5,
  EpistemicFourClassV5,
  MandateAlignmentReportV5,
  MandateDimensionCheckV5,
  ResearchDepthBriefV5,
  UniverseScoringReportV4,
  ValueChainLayerV5,
} from '@/lib/radar/v4Types';

/* -------------------------------------------------------------------------- */
/* Shared Institutional Tokens & Epistemic Metadata                           */
/* -------------------------------------------------------------------------- */

export const EPISTEMIC_V5_META: Record<
  EpistemicFourClassV5,
  { label: string; short: string; color: string; pillCls: string }
> = {
  verified_fact: {
    label: 'Verified Fact',
    short: 'Verified',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
  estimate: {
    label: 'Estimate',
    short: 'Estimate',
    color: '#1D4ED8',
    pillCls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  },
  assumption: {
    label: 'Assumption',
    short: 'Assumption',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  },
  investment_opinion: {
    label: 'Investment Opinion',
    short: 'Opinion',
    color: '#334155',
    pillCls: 'bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]',
  },
};

export type CompanyDispositionV5 = CompanyDecisionRationaleV5['disposition'];

export const DISPOSITION_META: Record<
  CompanyDispositionV5,
  { label: string; shortLabel: string; color: string; bgTint: string; badgeCls: string }
> = {
  shortlisted: {
    label: 'Shortlisted',
    shortLabel: 'Shortlisted',
    color: '#0F766E',
    bgTint: 'rgba(15, 118, 110, 0.12)',
    badgeCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
  diligence_flag: {
    label: 'Diligence Flag (Stealth-Protected)',
    shortLabel: 'Diligence Flag',
    color: '#1D4ED8',
    bgTint: 'rgba(29, 78, 216, 0.12)',
    badgeCls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  },
  safe_bucket: {
    label: 'Safe Bucket',
    shortLabel: 'Safe Bucket',
    color: '#B45309',
    bgTint: 'rgba(180, 83, 9, 0.12)',
    badgeCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  },
  rejected: {
    label: 'Rejected',
    shortLabel: 'Rejected',
    color: '#B91C1C',
    bgTint: 'rgba(185, 28, 28, 0.10)',
    badgeCls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30',
  },
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function roundTo(val: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function matchCompanyV4Score(
  company: ScoredCompanyRecord,
  v4Scoring?: UniverseScoringReportV4 | null
): CompanyEvidenceScoreV4 | undefined {
  if (!v4Scoring?.rankedCompanies?.length) return undefined;
  const byId = v4Scoring.rankedCompanies.find((r) => r.companyId === company.id);
  if (byId) return byId;
  const needle = company.companyName.trim().toLowerCase();
  return v4Scoring.rankedCompanies.find((r) => r.companyName.trim().toLowerCase() === needle);
}

export function resolveCompanyDisposition(
  company: ScoredCompanyRecord,
  v4Score?: CompanyEvidenceScoreV4
): CompanyDispositionV5 {
  if (v4Score?.decisionRationaleV5?.disposition) {
    return v4Score.decisionRationaleV5.disposition;
  }
  if (
    company.funnelStatus === 'eliminated_l1' ||
    company.funnelStatus === 'eliminated_l2' ||
    company.funnelStatus === 'eliminated_scope'
  ) {
    return 'rejected';
  }
  if (company.sparseDataProtected || (v4Score?.stealthProtected ?? false)) {
    return 'diligence_flag';
  }
  if (company.funnelStatus === 'diligence_priority' || company.funnelStatus === 'shortlist') {
    return company.knownWeightPct < 55 ? 'diligence_flag' : 'shortlisted';
  }
  if (company.funnelStatus === 'safe_bucket' || company.funnelStatus === 'quality_benchmark') {
    return 'safe_bucket';
  }
  if (company.funnelStatus === 'insufficient_data') {
    return company.centreScore >= 60 ? 'diligence_flag' : 'safe_bucket';
  }
  return 'safe_bucket';
}

export function deriveEpistemicBreakdown(
  breakdown?: ResearchDepthBriefV5['epistemicBreakdown'] | null,
  evidenceRegister?: EvidenceRegisterItem[]
): ResearchDepthBriefV5['epistemicBreakdown'] {
  if (breakdown) {
    const sum =
      breakdown.verifiedFacts +
      breakdown.estimates +
      breakdown.assumptions +
      breakdown.opinions +
      breakdown.unknowns;
    if (sum > 0) return breakdown;
  }
  const counts = {
    verifiedFacts: 0,
    estimates: 0,
    assumptions: 0,
    opinions: 0,
    unknowns: 0,
  };
  for (const item of evidenceRegister ?? []) {
    // STRICT EPISTEMIC INTEGRITY: ONLY tag === 'V' counts as a primary verified fact.
    // Never elevate [F] founder/company-reported or status === 'user_verified' non-[V] rows.
    if (item.tag === 'V') {
      counts.verifiedFacts += 1;
    } else if (item.tag === 'S' || item.tag === 'F') {
      counts.estimates += 1;
    } else if (item.tag === 'A' || item.tag === 'H') {
      counts.assumptions += 1;
    } else if (item.tag === 'I') {
      counts.opinions += 1;
    } else {
      counts.unknowns += 1;
    }
  }
  return counts;
}

/* -------------------------------------------------------------------------- */
/* Epistemic Distribution Strip (Full & Compact)                              */
/* -------------------------------------------------------------------------- */

export interface EpistemicDistributionStripProps {
  breakdown?: ResearchDepthBriefV5['epistemicBreakdown'] | null;
  evidenceRegister?: EvidenceRegisterItem[];
  compact?: boolean;
  title?: string;
}

export function EpistemicDistributionStrip({
  breakdown,
  evidenceRegister,
  compact = false,
  title = 'Epistemic Provenance Distribution',
}: EpistemicDistributionStripProps) {
  const counts = useMemo(
    () => deriveEpistemicBreakdown(breakdown, evidenceRegister),
    [breakdown, evidenceRegister]
  );

  const total =
    counts.verifiedFacts +
    counts.estimates +
    counts.assumptions +
    counts.opinions +
    counts.unknowns;

  const segments = [
    { key: 'verifiedFacts', label: 'Verified Facts', short: 'Verified', count: counts.verifiedFacts, color: '#0F766E' },
    { key: 'estimates', label: 'Estimates / Reported', short: 'Estimates', count: counts.estimates, color: '#1D4ED8' },
    { key: 'assumptions', label: 'Assumptions', short: 'Assumptions', count: counts.assumptions, color: '#B45309' },
    { key: 'opinions', label: 'Opinions / Inferences', short: 'Opinions', count: counts.opinions, color: '#475569' },
    { key: 'unknowns', label: 'Unknowns', short: 'Unknowns', count: counts.unknowns, color: '#B91C1C' },
  ];

  if (total === 0) {
    return (
      <div
        className={`rounded-xl border border-dashed border-[#E2E8F0] bg-[#F8FAFC] ${
          compact ? 'px-3 py-2 text-[11px]' : 'p-4 text-xs'
        } text-[#64748B]`}
      >
        Epistemic distribution unavailable — ingest verified sources or primary evidence to populate epistemic coverage.
      </div>
    );
  }

  let runningX = 0;
  const barWidth = 400;
  const rects = segments
    .filter((s) => s.count > 0)
    .map((s) => {
      const w = (s.count / total) * barWidth;
      const x = runningX;
      runningX += w;
      return { ...s, x, w, pct: Math.round((s.count / total) * 100) };
    });

  if (compact) {
    const verifiedPct = Math.round((counts.verifiedFacts / total) * 100);
    const unknownPct = Math.round((counts.unknowns / total) * 100);
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
          <span className="text-[#475569] uppercase tracking-wide">Epistemic Coverage ({total})</span>
          <span className="text-[#0F766E] font-medium">
            {verifiedPct}% Verified · {unknownPct}% Unknown
          </span>
        </div>
        <svg
          viewBox={`0 0 ${barWidth} 8`}
          className="w-full h-2 rounded-full overflow-hidden bg-[#E2E8F0]"
          role="img"
          aria-label={`Epistemic distribution: ${counts.verifiedFacts} verified facts, ${counts.estimates} estimates, ${counts.assumptions} assumptions, ${counts.opinions} opinions, ${counts.unknowns} unknowns`}
        >
          {rects.map((r) => (
            <rect key={r.key} x={r.x} y={0} width={Math.max(1, r.w)} height={8} fill={r.color}>
              <title>{`${r.label}: ${r.count} (${r.pct}%)`}</title>
            </rect>
          ))}
        </svg>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono text-[#64748B] tabular-nums">
          {segments.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span>
                {s.short} {s.count}
              </span>
            </span>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#64748B]">
            Epistemic Accounting · Anti-Fabrication Audit
          </div>
          <h3 className="font-display text-sm font-semibold text-[#0F172A] mt-0.5">{title}</h3>
        </div>
        <div className="font-mono text-xs text-[#334155] tabular-nums">
          <span className="font-semibold text-[#0F766E]">
            {Math.round((counts.verifiedFacts / total) * 100)}%
          </span>{' '}
          verified of {total} tracked items
        </div>
      </div>

      <svg
        viewBox={`0 0 ${barWidth} 14`}
        className="w-full h-3.5 rounded-md overflow-hidden bg-[#F8FAFC] border border-[#E2E8F0]"
        role="img"
        aria-label={`Epistemic breakdown across ${total} items: ${counts.verifiedFacts} verified, ${counts.estimates} estimates, ${counts.assumptions} assumptions, ${counts.opinions} opinions, ${counts.unknowns} unknowns`}
      >
        {rects.map((r) => (
          <rect key={r.key} x={r.x} y={0} width={Math.max(1.5, r.w)} height={14} fill={r.color}>
            <title>{`${r.label}: ${r.count} (${r.pct}%)`}</title>
          </rect>
        ))}
      </svg>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {segments.map((s) => {
          const pct = Math.round((s.count / total) * 100);
          return (
            <div
              key={s.key}
              className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-2 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                  <span className="text-[11px] font-medium text-[#334155] truncate">{s.short}</span>
                </div>
                <div className="font-mono text-[10px] text-[#64748B] tabular-nums mt-0.5">{pct}%</div>
              </div>
              <span className="font-mono text-sm font-bold text-[#0F172A] tabular-nums">{s.count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 1 — OpportunityConfidenceQuadrantChart                               */
/* -------------------------------------------------------------------------- */

export interface OpportunityConfidenceQuadrantChartProps {
  companies: ScoredCompanyRecord[];
  v4Scoring?: UniverseScoringReportV4 | null;
  selectedCompanyId?: string | null;
  onSelectCompany?: (companyId: string) => void;
}

interface PlottedCompanyPoint {
  company: ScoredCompanyRecord;
  v4Score?: CompanyEvidenceScoreV4;
  disposition: CompanyDispositionV5;
  attractiveness: number;
  confidence: number;
  minScore: number;
  maxScore: number;
  stealthProtected: boolean;
  knownWeightPct: number;
  plotXVal: number;
  plotYVal: number;
}

export function OpportunityConfidenceQuadrantChart({
  companies,
  v4Scoring,
  selectedCompanyId,
  onSelectCompany,
}: OpportunityConfidenceQuadrantChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dispositionFilter, setDispositionFilter] = useState<'ALL' | CompanyDispositionV5>('ALL');
  const [showErrorBars, setShowErrorBars] = useState(true);

  const plottedPoints = useMemo<PlottedCompanyPoint[]>(() => {
    const raw = companies.map((company) => {
      const v4Score = matchCompanyV4Score(company, v4Scoring);
      const disposition = resolveCompanyDisposition(company, v4Score);
      const attractiveness = clamp(
        v4Score?.dimensions.opportunityQuality ?? company.centreScore,
        0,
        100
      );
      const confidence = clamp(
        v4Score?.dimensions.evidenceConfidence ?? company.knownWeightPct,
        0,
        100
      );
      const minScore = clamp(v4Score?.scoreBandLow ?? company.minScore, 0, 100);
      const maxScore = clamp(v4Score?.scoreBandHigh ?? company.maxScore, 0, 100);
      const stealthProtected = Boolean(
        v4Score?.stealthProtected || company.sparseDataProtected || disposition === 'diligence_flag'
      );
      return {
        company,
        v4Score,
        disposition,
        attractiveness,
        confidence,
        minScore,
        maxScore,
        stealthProtected,
        knownWeightPct: v4Score?.knownWeightPct ?? company.knownWeightPct,
        plotXVal: confidence,
        plotYVal: attractiveness,
      };
    });

    // Deterministic minimal collision separation ONLY for exact-coordinate duplicates so every dot stays clickable
    const bucketCounts = new Map<string, number>();
    return raw.map((pt) => {
      const key = `${Math.round(pt.confidence)}_${Math.round(pt.attractiveness)}`;
      const seen = bucketCounts.get(key) ?? 0;
      bucketCounts.set(key, seen + 1);
      if (seen === 0) return pt;
      const angle = (seen * 137.5 * Math.PI) / 180;
      const radius = Math.min(2.6, 1.1 + seen * 0.45);
      return {
        ...pt,
        plotXVal: clamp(pt.confidence + Math.cos(angle) * radius, 2, 98),
        plotYVal: clamp(pt.attractiveness + Math.sin(angle) * radius, 2, 98),
      };
    });
  }, [companies, v4Scoring]);

  const countsByDisposition = useMemo(() => {
    const out: Record<CompanyDispositionV5, number> = {
      shortlisted: 0,
      diligence_flag: 0,
      safe_bucket: 0,
      rejected: 0,
    };
    for (const p of plottedPoints) out[p.disposition] += 1;
    return out;
  }, [plottedPoints]);

  const visiblePoints = useMemo(
    () =>
      dispositionFilter === 'ALL'
        ? plottedPoints
        : plottedPoints.filter((p) => p.disposition === dispositionFilter),
    [plottedPoints, dispositionFilter]
  );

  const activePoint = useMemo(() => {
    const targetId = hoveredId ?? selectedCompanyId;
    if (targetId) {
      const found = plottedPoints.find((p) => p.company.id === targetId);
      if (found) return found;
    }
    // Prefer highlighting a stealth-protected diligence_flag or top shortlisted company initially
    return (
      visiblePoints.find((p) => p.disposition === 'diligence_flag') ??
      visiblePoints[0] ??
      null
    );
  }, [hoveredId, selectedCompanyId, plottedPoints, visiblePoints]);

  if (companies.length === 0) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Chart 1 · Opportunity vs. Data Confidence Quadrant
          </div>
          <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
            No Startups Indexed — Zero Fabricated Data Points
          </h3>
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-xs text-[#475569] leading-relaxed space-y-2">
          <p>
            This 2D quadrant separates <strong className="text-[#0F172A]">Investment Attractiveness</strong> from{' '}
            <strong className="text-[#0F172A]">Data Confidence</strong> so promising early-stage stealth startups appear in the
            upper-left <em>High Attractiveness · Diligence Priority</em> zone rather than being penalized.
          </p>
          <p className="font-mono text-[11px] text-[#64748B]">
            Primary diligence input needed: Discover real entities via Startup Discovery or import a seed company CSV/JSON in the workspace.
          </p>
        </div>
      </section>
    );
  }

  // SVG Coordinate System
  const W = 720;
  const H = 400;
  const padL = 56;
  const padR = 24;
  const padT = 26;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xScale = (v: number) => padL + (clamp(v, 0, 100) / 100) * plotW;
  const yScale = (v: number) => padT + ((100 - clamp(v, 0, 100)) / 100) * plotH;

  const midX = xScale(50);
  const midY = yScale(60);

  // Label top 6 distinct high-signal companies + hovered/selected without crowding
  const labeledIds = new Set<string>();
  const priorityLabelPool = [...visiblePoints].sort((a, b) => {
    const aBoost = a.disposition === 'diligence_flag' ? 12 : a.disposition === 'shortlisted' ? 10 : 0;
    const bBoost = b.disposition === 'diligence_flag' ? 12 : b.disposition === 'shortlisted' ? 10 : 0;
    return b.attractiveness + bBoost - (a.attractiveness + aBoost);
  });
  for (const pt of priorityLabelPool.slice(0, 6)) {
    labeledIds.add(pt.company.id);
  }
  if (selectedCompanyId) labeledIds.add(selectedCompanyId);
  if (hoveredId) labeledIds.add(hoveredId);

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Opportunity Quality vs. Evidence Confidence · Stealth-Protected Quadrant
          </div>
          <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            Investment Attractiveness vs. Data Confidence ({companies.length} Companies)
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Vertical whiskers display full <span className="font-mono text-[#334155]">[min–max]</span> rubric uncertainty bands. Stealth startups sit in the upper-left priority zone instead of being penalized.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowErrorBars((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
              showErrorBars
                ? 'bg-[#1D4ED8]/10 border-[#1D4ED8]/30 text-[#1D4ED8] font-semibold hover:bg-[#1D4ED8]/15'
                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
            }`}
          >
            {showErrorBars ? 'Whiskers: ON' : 'Whiskers: OFF'}
          </button>
        </div>
      </div>

      {/* Disposition Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setDispositionFilter('ALL')}
          className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
            dispositionFilter === 'ALL'
              ? 'bg-[#0F172A] text-white border-[#0F172A] font-semibold shadow-sm'
              : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
          }`}
        >
          All ({plottedPoints.length})
        </button>
        {(Object.keys(DISPOSITION_META) as CompanyDispositionV5[]).map((disp) => {
          const meta = DISPOSITION_META[disp];
          const active = dispositionFilter === disp;
          return (
            <button
              key={disp}
              type="button"
              onClick={() => setDispositionFilter(disp)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                active
                  ? 'bg-white border-[#0F172A] text-[#0F172A] font-semibold shadow-sm'
                  : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: meta.color }} />
              {meta.shortLabel} ({countsByDisposition[disp]})
            </button>
          );
        })}
      </div>

      {/* Responsive SVG Scatter Plot */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2 sm:p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Opportunity versus Evidence Confidence scatter plot for ${visiblePoints.length} companies with uncertainty error bars`}
        >
          <title>Investment Attractiveness vs. Data Confidence Quadrant</title>
          <desc>
            Each company is plotted by Data Confidence on the X-axis and Investment Attractiveness on the Y-axis with vertical uncertainty bands.
          </desc>

          {/* 4 Quadrant Fills */}
          {/* Top-Left: High Attractiveness · Diligence Priority (Stealth Zone) */}
          <rect
            x={padL}
            y={padT}
            width={midX - padL}
            height={midY - padT}
            fill="#1D4ED8"
            fillOpacity={0.055}
          />
          {/* Top-Right: High Conviction Shortlist */}
          <rect
            x={midX}
            y={padT}
            width={padL + plotW - midX}
            height={midY - padT}
            fill="#0F766E"
            fillOpacity={0.05}
          />
          {/* Bottom-Left: Sparse Monitor */}
          <rect
            x={padL}
            y={midY}
            width={midX - padL}
            height={padT + plotH - midY}
            fill="#FFFFFF"
            fillOpacity={0.65}
          />
          {/* Bottom-Right: Evidenced Pass */}
          <rect
            x={midX}
            y={midY}
            width={padL + plotW - midX}
            height={padT + plotH - midY}
            fill="#B91C1C"
            fillOpacity={0.03}
          />

          {/* Gridlines */}
          {[0, 20, 40, 60, 80, 100].map((tick) => (
            <g key={`grid-${tick}`}>
              <line
                x1={padL}
                y1={yScale(tick)}
                x2={padL + plotW}
                y2={yScale(tick)}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={yScale(tick) + 3.5}
                textAnchor="end"
                className="font-mono fill-[#64748B]"
                fontSize={10}
              >
                {tick}
              </text>
              <line
                x1={xScale(tick)}
                y1={padT}
                x2={xScale(tick)}
                y2={padT + plotH}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
              <text
                x={xScale(tick)}
                y={padT + plotH + 16}
                textAnchor="middle"
                className="font-mono fill-[#64748B]"
                fontSize={10}
              >
                {tick}%
              </text>
            </g>
          ))}

          {/* Quadrant Crosshair Dividers */}
          <line
            x1={midX}
            y1={padT}
            x2={midX}
            y2={padT + plotH}
            stroke="#94A3B8"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />
          <line
            x1={padL}
            y1={midY}
            x2={padL + plotW}
            y2={midY}
            stroke="#94A3B8"
            strokeWidth={1.25}
            strokeDasharray="4 4"
          />

          {/* Outer Frame */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#CBD5E1"
            strokeWidth={1}
          />

          {/* Quadrant Labels */}
          <text
            x={padL + 10}
            y={padT + 16}
            className="font-mono font-semibold fill-[#1D4ED8]"
            fontSize={9.5}
          >
            HIGH ATTRACTIVENESS · DILIGENCE PRIORITY (STEALTH-PROTECTED)
          </text>
          <text
            x={padL + plotW - 10}
            y={padT + 16}
            textAnchor="end"
            className="font-mono font-semibold fill-[#0F766E]"
            fontSize={9.5}
          >
            HIGH CONVICTION · ACTIONABLE SHORTLIST
          </text>
          <text
            x={padL + 10}
            y={padT + plotH - 8}
            className="font-mono fill-[#64748B]"
            fontSize={9}
          >
            SPARSE EVIDENCE · MONITOR / WATCHLIST
          </text>
          <text
            x={padL + plotW - 10}
            y={padT + plotH - 8}
            textAnchor="end"
            className="font-mono fill-[#B91C1C]"
            fontSize={9}
          >
            EVIDENCED PASS / STRUCTURAL GAPS
          </text>

          {/* Axis Titles */}
          <text
            x={padL + plotW / 2}
            y={H - 8}
            textAnchor="middle"
            className="font-mono font-medium fill-[#334155]"
            fontSize={10.5}
          >
            Data Confidence / Evidence Coverage (%) →
          </text>
          <text
            x={16}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 16 ${padT + plotH / 2})`}
            className="font-mono font-medium fill-[#334155]"
            fontSize={10.5}
          >
            Investment Attractiveness (0–100) →
          </text>

          {/* Uncertainty Error Bars (drawn behind nodes) */}
          {showErrorBars &&
            visiblePoints.map((pt) => {
              const cx = xScale(pt.plotXVal);
              const yLow = yScale(pt.minScore);
              const yHigh = yScale(pt.maxScore);
              const meta = DISPOSITION_META[pt.disposition];
              const isFocus =
                pt.company.id === selectedCompanyId || pt.company.id === hoveredId;
              return (
                <g key={`err-${pt.company.id}`} opacity={isFocus ? 0.95 : 0.42}>
                  <line
                    x1={cx}
                    y1={yHigh}
                    x2={cx}
                    y2={yLow}
                    stroke={meta.color}
                    strokeWidth={isFocus ? 2 : 1.25}
                  />
                  <line
                    x1={cx - 3.5}
                    y1={yHigh}
                    x2={cx + 3.5}
                    y2={yHigh}
                    stroke={meta.color}
                    strokeWidth={isFocus ? 1.75 : 1}
                  />
                  <line
                    x1={cx - 3.5}
                    y1={yLow}
                    x2={cx + 3.5}
                    y2={yLow}
                    stroke={meta.color}
                    strokeWidth={isFocus ? 1.75 : 1}
                  />
                </g>
              );
            })}

          {/* Company Data Points */}
          {visiblePoints.map((pt) => {
            const cx = xScale(pt.plotXVal);
            const cy = yScale(pt.plotYVal);
            const meta = DISPOSITION_META[pt.disposition];
            const isSelected = pt.company.id === selectedCompanyId;
            const isHovered = pt.company.id === hoveredId;
            const isFocus = isSelected || isHovered;
            const showLabel = labeledIds.has(pt.company.id);
            const labelRight = pt.plotXVal < 78;

            return (
              <g
                key={pt.company.id}
                role="button"
                tabIndex={0}
                aria-label={`${pt.company.companyName}: Attractiveness ${pt.attractiveness}, Confidence ${pt.confidence}%, Band ${pt.minScore} to ${pt.maxScore}, Status ${meta.label}`}
                aria-pressed={isSelected}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setHoveredId(pt.company.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === pt.company.id ? null : prev))}
                onFocus={() => setHoveredId(pt.company.id)}
                onBlur={() => setHoveredId((prev) => (prev === pt.company.id ? null : prev))}
                onClick={() => onSelectCompany?.(pt.company.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectCompany?.(pt.company.id);
                  }
                }}
              >
                {/* Invisible wider hit target for crisp accessibility */}
                <circle cx={cx} cy={cy} r={12} fill="transparent" />

                {/* Selection / Stealth Ring */}
                {(isFocus || pt.disposition === 'diligence_flag') && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isFocus ? 10 : 8.5}
                    fill={meta.bgTint}
                    stroke={isFocus ? '#0F172A' : meta.color}
                    strokeWidth={isFocus ? 1.5 : 1}
                    strokeDasharray={pt.disposition === 'diligence_flag' && !isFocus ? '2.5 2' : undefined}
                  />
                )}

                {pt.disposition === 'diligence_flag' ? (
                  /* Diamond marker for Stealth-Protected Diligence Priority */
                  <polygon
                    points={`${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}`}
                    fill={meta.color}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                ) : (
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isFocus ? 6.5 : 5.2}
                    fill={meta.color}
                    fillOpacity={pt.disposition === 'rejected' && !isFocus ? 0.65 : 1}
                    stroke="#FFFFFF"
                    strokeWidth={1.5}
                  />
                )}

                {showLabel && (
                  <text
                    x={labelRight ? cx + 9 : cx - 9}
                    y={cy + 3.5}
                    textAnchor={labelRight ? 'start' : 'end'}
                    className={`font-sans ${isFocus ? 'font-bold fill-[#0F172A]' : 'font-medium fill-[#334155]'}`}
                    fontSize={isFocus ? 11 : 10}
                  >
                    {pt.company.companyName.length > 20
                      ? `${pt.company.companyName.slice(0, 19)}…`
                      : pt.company.companyName}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Inspection Card (always crisp, zero clipping on mobile/desktop) */}
      {activePoint && (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-[#0F172A]">
                  {activePoint.company.companyName}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${
                    DISPOSITION_META[activePoint.disposition].badgeCls
                  }`}
                >
                  {DISPOSITION_META[activePoint.disposition].label}
                </span>
                {activePoint.stealthProtected && (
                  <span className="px-2 py-0.5 rounded-md bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 font-mono text-[10px] text-[#1D4ED8] font-medium">
                    Stealth-Protected
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                {activePoint.company.subCategory} · {activePoint.company.stage} · {activePoint.company.geography}
              </div>
            </div>

            <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
              <div className="text-right">
                <div className="text-[10px] uppercase text-[#64748B]">Attractiveness</div>
                <div className="font-bold text-[#0F766E]">
                  {activePoint.attractiveness}{' '}
                  <span className="text-[10px] font-normal text-[#64748B]">
                    [{activePoint.minScore}–{activePoint.maxScore}]
                  </span>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase text-[#64748B]">Data Confidence</div>
                <div className="font-bold text-[#1D4ED8]">
                  {activePoint.confidence}%{' '}
                  <span className="text-[10px] font-normal text-[#64748B]">
                    ({activePoint.knownWeightPct}% rubric)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-[#334155] leading-relaxed">
            {activePoint.v4Score?.decisionRationaleV5?.headlineReason ??
              activePoint.v4Score?.stealthProtectionNote ??
              `${activePoint.company.revenueSummary} ${activePoint.company.fundingSummary}`.trim()}
          </p>

          {activePoint.v4Score?.decisionRationaleV5?.attractivenessVsConfidenceNote && (
            <div className="text-[11px] text-[#1D4ED8] bg-[#1D4ED8]/[0.05] border border-[#1D4ED8]/20 rounded-lg px-3 py-1.5">
              {activePoint.v4Score.decisionRationaleV5.attractivenessVsConfidenceNote}
            </div>
          )}

          {onSelectCompany && activePoint.company.id !== selectedCompanyId && (
            <button
              type="button"
              onClick={() => onSelectCompany(activePoint.company.id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] interactive-press"
            >
              Inspect full company diligence rationale <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 2 — ScreeningFunnelVisualizer                                        */
/* -------------------------------------------------------------------------- */

export interface ScreeningFunnelVisualizerProps {
  screeningFunnel: ThesisDocument['screeningFunnel'];
  companies: ScoredCompanyRecord[];
  safeBucket: ThesisDocument['rankingAnalysis']['safeBucket'];
  v4Scoring?: UniverseScoringReportV4 | null;
  onSelectCompany?: (companyId: string) => void;
}

export function ScreeningFunnelVisualizer({
  screeningFunnel,
  companies,
  safeBucket,
  v4Scoring,
  onSelectCompany,
}: ScreeningFunnelVisualizerProps) {
  const [selectedStageIdx, setSelectedStageIdx] = useState<number | 'safe_bucket'>(0);
  const stagePillsRef = useRef<HTMLDivElement | null>(null);
  const safeBucketGridRef = useRef<HTMLDivElement | null>(null);

  const stages = screeningFunnel?.stages ?? [];

  useAnimeStaggerReveal(stagePillsRef, '[data-motion-stage]', [stages.length, companies.length], {
    y: 6,
    staggerMs: 40,
    disabled: stages.length === 0,
  });

  useAnimeStaggerReveal(
    safeBucketGridRef,
    '[data-motion-card]',
    [selectedStageIdx, safeBucket.length, companies.length],
    {
      y: 6,
      staggerMs: 40,
      disabled: selectedStageIdx !== 'safe_bucket',
    }
  );
  const safeCompaniesFromUniverse = useMemo(
    () =>
      companies.filter((c) => {
        const v4 = matchCompanyV4Score(c, v4Scoring);
        return resolveCompanyDisposition(c, v4) === 'safe_bucket' || c.funnelStatus === 'safe_bucket';
      }),
    [companies, v4Scoring]
  );

  const combinedSafeBucket = useMemo(() => {
    const items: Array<{ companyId?: string; companyName: string; cutAt: string; bringBackTrigger: string }> =
      safeBucket.map((sb) => {
        const match = companies.find(
          (c) => c.companyName.toLowerCase() === sb.companyName.toLowerCase()
        );
        return {
          companyId: match?.id,
          companyName: sb.companyName,
          cutAt: sb.cutAt,
          bringBackTrigger: sb.bringBackTrigger,
        };
      });
    const seen = new Set(items.map((i) => i.companyName.toLowerCase()));
    for (const c of safeCompaniesFromUniverse) {
      if (!seen.has(c.companyName.toLowerCase())) {
        const v4 = matchCompanyV4Score(c, v4Scoring);
        items.push({
          companyId: c.id,
          companyName: c.companyName,
          cutAt: c.eliminationStage ?? c.funnelStatus.replace(/_/g, ' '),
          bringBackTrigger:
            c.bringBackTrigger ??
            v4?.decisionRationaleV5?.bringBackTrigger ??
            'Re-evaluate once verified unit economics or entry-stage valuation aligns with mandate.',
        });
      }
    }
    return items;
  }, [safeBucket, safeCompaniesFromUniverse, companies, v4Scoring]);

  if (stages.length === 0 && companies.length === 0) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
          Chart 2 · Multi-Gate Startup Screening Funnel
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-xs text-[#64748B]">
          No screening funnel stages recorded yet. Run autonomous startup discovery or import candidate companies to inspect gate-by-gate drop-offs and Safe-Bucket bring-back triggers.
        </div>
      </section>
    );
  }

  const maxCount = Math.max(1, ...stages.map((s) => s.count));
  const rowH = 54;
  const svgW = 720;
  const svgH = Math.max(120, stages.length * rowH + 24);
  const labelW = 190;
  const rightMetaW = 135;
  const maxBarW = svgW - labelW - rightMetaW - 24;

  const activeStage =
    typeof selectedStageIdx === 'number' ? stages[selectedStageIdx] ?? stages[0] : null;
  const prevStage =
    typeof selectedStageIdx === 'number' && selectedStageIdx > 0
      ? stages[selectedStageIdx - 1]
      : null;

  const matchingBiasAudits =
    activeStage && screeningFunnel.filterBiasAudit?.length
      ? screeningFunnel.filterBiasAudit.filter((a) => {
          const tokens = activeStage.stage
            .toLowerCase()
            .split(/\W+/)
            .filter((t) => t.length > 3);
          const hay = `${a.filter} ${a.challenge}`.toLowerCase();
          return tokens.some((tk) => hay.includes(tk));
        })
      : [];

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Multi-Gate Screening Funnel &amp; Safe-Bucket Watchlist
          </div>
          <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            Sequential Elimination Architecture ({stages[0]?.count ?? companies.length} →{' '}
            {stages[stages.length - 1]?.count ?? 0})
          </h3>
          {screeningFunnel.funnelSummary && (
            <p className="text-xs text-[#64748B] mt-0.5 max-w-3xl leading-relaxed">
              {screeningFunnel.funnelSummary}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSelectedStageIdx('safe_bucket')}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B45309]/40 ${
            selectedStageIdx === 'safe_bucket'
              ? 'bg-[#B45309] text-white border-[#B45309] font-semibold shadow-sm'
              : 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30 hover:bg-[#B45309]/15 hover:border-[#B45309]/45'
          }`}
        >
          <span>Safe Bucket Watchlist</span>
          <span className="px-1.5 py-0.5 rounded bg-white/20 font-bold tabular-nums">
            {combinedSafeBucket.length}
          </span>
        </button>
      </div>

      {/* Stage Summary Pills (Staggered Entrance) */}
      {stages.length > 0 && (
        <div
          ref={stagePillsRef}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
        >
          {stages.map((st, idx) => {
            const isSelected = selectedStageIdx === idx;
            const prevCount = idx > 0 ? stages[idx - 1].count : st.count;
            const dropOff = idx > 0 ? Math.max(0, prevCount - st.count) : 0;
            const retainPct = prevCount > 0 ? Math.round((st.count / prevCount) * 100) : 0;
            return (
              <button
                key={`pill-${st.stage}-${idx}`}
                type="button"
                data-motion-stage
                aria-pressed={isSelected}
                onClick={() => setSelectedStageIdx(idx)}
                className={`rounded-xl border px-3 py-2 text-left interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                  isSelected
                    ? 'bg-[#1D4ED8]/[0.06] border-[#1D4ED8]/45 shadow-sm'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#CBD5E1] hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 font-mono text-[10px]">
                  <span className={isSelected ? 'text-[#1D4ED8] font-semibold' : 'text-[#64748B]'}>
                    GATE {idx + 1}
                  </span>
                  <span
                    className={`tabular-nums font-semibold ${
                      idx === 0
                        ? 'text-[#334155]'
                        : dropOff > 0
                          ? 'text-[#B91C1C]'
                          : 'text-[#0F766E]'
                    }`}
                  >
                    {idx === 0 ? '100%' : `${retainPct}%`}
                  </span>
                </div>
                <div className="text-[11.5px] font-semibold text-[#0F172A] truncate mt-0.5">
                  {st.stage}
                </div>
                <div className="font-mono text-[11px] tabular-nums mt-0.5 flex items-center justify-between text-[#475569]">
                  <span className="font-bold text-[#0F172A]">{st.count}</span>
                  <span className="text-[9.5px] text-[#64748B]">
                    {idx === 0 ? 'universe' : dropOff > 0 ? `−${dropOff} cut` : '0 cut'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive SVG Stepped Funnel */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Multi-gate screening funnel with ${stages.length} gates from ${stages[0]?.count ?? 0} down to ${stages[stages.length - 1]?.count ?? 0} companies`}
        >
          <title>Multi-Gate Startup Screening Funnel</title>
          {stages.map((st, idx) => {
            const y = 12 + idx * rowH;
            const ratio = st.count / maxCount;
            const barW = Math.max(st.count > 0 ? 28 : 8, ratio * maxBarW);
            const barX = labelW + (maxBarW - barW) / 2;
            const isSelected = selectedStageIdx === idx;
            const isFinal = idx === stages.length - 1;
            const prevCount = idx > 0 ? stages[idx - 1].count : st.count;
            const dropOff = idx > 0 ? prevCount - st.count : 0;
            const retainPct = prevCount > 0 ? Math.round((st.count / prevCount) * 100) : 0;

            const fillColor = isSelected
              ? '#1D4ED8'
              : isFinal
                ? '#0F766E'
                : idx === 0
                  ? '#334155'
                  : '#475569';

            // Trapezoid connector to next gate
            let connectorPoints: string | null = null;
            if (idx < stages.length - 1) {
              const nextSt = stages[idx + 1];
              const nextW = Math.max(nextSt.count > 0 ? 28 : 8, (nextSt.count / maxCount) * maxBarW);
              const nextX = labelW + (maxBarW - nextW) / 2;
              connectorPoints = `${barX},${y + 34} ${barX + barW},${y + 34} ${nextX + nextW},${y + rowH} ${nextX},${y + rowH}`;
            }

            return (
              <g
                key={`${st.stage}-${idx}`}
                role="button"
                tabIndex={0}
                aria-label={`Gate ${idx + 1}: ${st.stage}, ${st.count} companies${idx > 0 ? `, dropped ${dropOff}` : ''}`}
                aria-pressed={isSelected}
                className="cursor-pointer outline-none"
                onClick={() => setSelectedStageIdx(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedStageIdx(idx);
                  }
                }}
              >
                {connectorPoints && (
                  <polygon points={connectorPoints} fill="#CBD5E1" fillOpacity={0.32} />
                )}

                {/* Stage Title */}
                <text
                  x={10}
                  y={y + 15}
                  className={`font-sans ${isSelected ? 'font-bold fill-[#1D4ED8]' : 'font-semibold fill-[#0F172A]'}`}
                  fontSize={11.5}
                >
                  {idx + 1}. {st.stage.length > 24 ? `${st.stage.slice(0, 23)}…` : st.stage}
                </text>
                <text x={10} y={y + 29} className="font-mono fill-[#64748B]" fontSize={9.5}>
                  {idx === 0 ? 'Initial Universe' : `${retainPct}% passed prior gate`}
                </text>

                {/* Centered Funnel Bar */}
                <rect
                  x={barX}
                  y={y + 2}
                  width={barW}
                  height={32}
                  rx={6}
                  fill={fillColor}
                  fillOpacity={isSelected ? 1 : 0.86}
                  stroke={isSelected ? '#0F172A' : 'none'}
                  strokeWidth={isSelected ? 1.5 : 0}
                />

                {/* Count Inside or Beside Bar */}
                <text
                  x={barX + barW / 2}
                  y={y + 22}
                  textAnchor="middle"
                  className="font-mono font-bold fill-white"
                  fontSize={12.5}
                >
                  {st.count}
                </text>

                {/* Right Drop-Off Telemetry */}
                <text
                  x={svgW - 10}
                  y={y + 16}
                  textAnchor="end"
                  className={`font-mono font-semibold ${
                    dropOff > 0 ? 'fill-[#B91C1C]' : 'fill-[#0F766E]'
                  }`}
                  fontSize={10.5}
                >
                  {idx === 0 ? `${st.count} total` : dropOff > 0 ? `−${dropOff} cut` : '0 cut'}
                </text>
                <text
                  x={svgW - 10}
                  y={y + 30}
                  textAnchor="end"
                  className="font-mono fill-[#64748B]"
                  fontSize={9.5}
                >
                  {Math.round((st.count / maxCount) * 100)}% of universe
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Gate / Safe Bucket Drill-Down Panel */}
      {selectedStageIdx === 'safe_bucket' ? (
        <div className="rounded-xl border border-[#B45309]/30 bg-[#B45309]/[0.04] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[10px] uppercase text-[#B45309] font-semibold">
                Safe Bucket · Re-Entry Watchlist ({combinedSafeBucket.length})
              </div>
              <div className="text-xs text-[#334155] mt-0.5">
                Startups excluded today for stage, valuation, or unverified metrics — with explicit quantitative bring-back triggers.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStageIdx(0)}
              className="text-[11px] font-mono text-[#1D4ED8] hover:underline interactive-press"
            >
              ← Back to Gate 1
            </button>
          </div>

          {combinedSafeBucket.length === 0 ? (
            <div className="text-xs text-[#64748B] italic">
              No startups are currently placed in the Safe Bucket watchlist.
            </div>
          ) : (
            <div ref={safeBucketGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {combinedSafeBucket.map((item, idx) => (
                <div
                  key={`${item.companyName}-${idx}`}
                  data-motion-card
                  className="rounded-lg bg-white border border-[#E2E8F0] hover:border-[#CBD5E1] transition p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#0F172A]">{item.companyName}</span>
                    <span className="font-mono text-[10px] text-[#B45309] uppercase">{item.cutAt}</span>
                  </div>
                  <div className="text-[11px] text-[#475569]">
                    <strong className="text-[#0F766E]">Bring-Back Trigger:</strong> {item.bringBackTrigger}
                  </div>
                  {item.companyId && onSelectCompany && (
                    <button
                      type="button"
                      onClick={() => onSelectCompany(item.companyId!)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline pt-0.5 interactive-press"
                    >
                      Inspect in Quadrant &amp; Table <ArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeStage ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-[#0F172A]">
              Gate {(selectedStageIdx as number) + 1}: {activeStage.stage}
            </div>
            <div className="font-mono text-[11px] tabular-nums text-[#334155]">
              {prevStage ? (
                <>
                  Entered <strong className="text-[#0F172A]">{prevStage.count}</strong> → Passed{' '}
                  <strong className="text-[#0F766E]">{activeStage.count}</strong> (
                  <span className="text-[#B91C1C]">
                    −{Math.max(0, prevStage.count - activeStage.count)} cut
                  </span>
                  )
                </>
              ) : (
                <>
                  Universe Size: <strong className="text-[#0F172A]">{activeStage.count}</strong>
                </>
              )}
            </div>
          </div>

          <div className="text-[#334155] leading-relaxed">
            <strong className="text-[#0F172A]">Exact Gate Criterion:</strong> {activeStage.rule}
          </div>

          {matchingBiasAudits.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
              <div className="font-mono text-[10px] uppercase text-[#B45309]">
                Confirmation-Bias Audit for This Gate
              </div>
              {matchingBiasAudits.map((aud, i) => (
                <div key={i} className="rounded-lg bg-white border border-[#E2E8F0] p-2.5 space-y-1">
                  <div className="text-[#B91C1C]">
                    <strong>Challenge:</strong> {aud.challenge}
                  </div>
                  <div className="text-[#0F766E]">
                    <strong>Resolution:</strong> {aud.resolution}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 3 — MarketSizingBridgeChart                                          */
/* -------------------------------------------------------------------------- */

export interface MarketSizingBridgeChartProps {
  marketSizing: MarketSizingModel;
  currencySymbol: string;
  unitLabel: string;
  compiledModel?: CompiledFinancialModelBundleV4 | null;
}

export function MarketSizingBridgeChart({
  marketSizing,
  currencySymbol,
  unitLabel,
  compiledModel,
}: MarketSizingBridgeChartProps) {
  const [scenarioIdx, setScenarioIdx] = useState<0 | 1 | 2>(1); // Default Base
  const [hoveredStepKey, setHoveredStepKey] = useState<string | null>(null);
  const [trajectoryMode, setTrajectoryMode] = useState<'brand_som' | 'retail_tam'>('brand_som');

  const baseRetail = marketSizing.input.baseMarketRetailValue;
  const activeScen = marketSizing.scenarios[scenarioIdx] ?? marketSizing.scenarios[1];
  const isUnknown =
    baseRetail <= 0 ||
    (compiledModel &&
      !compiledModel.sectionReadiness.marketSizing.computable &&
      activeScen.somBrandNetRevenue <= 0);

  const numberLocale = currencySymbol.trim() === '₹' ? 'en-IN' : 'en-US';
  const isInrCr =
    currencySymbol.trim() === '₹' && /\bcr\b|crore/i.test(unitLabel.trim());

  // Annual compounded Market Growth Trajectory strictly derived from real marketSizing.scenarios
  // (NEVER computed when baseRetail <= 0 or unverified)
  const trajectoryBundle = useMemo(() => {
    if (isUnknown || baseRetail <= 0 || marketSizing.scenarios.length < 3) {
      return null;
    }

    const [bearScen, baseScen, bullScen] = marketSizing.scenarios;
    const baseYear = Number.isFinite(marketSizing.input.baseYear)
      ? Math.round(marketSizing.input.baseYear)
      : 2025;
    const rawHorizon = Number.isFinite(marketSizing.input.horizonYear)
      ? Math.round(marketSizing.input.horizonYear)
      : baseYear + 5;
    const totalYears = Math.max(1, Math.min(20, rawHorizon > baseYear ? rawHorizon - baseYear : 5));
    const horizonYear = baseYear + totalYears;

    const computeScenarioValue = (
      scen: MarketSizingModel['scenarios'][number],
      yearOffset: number
    ): number => {
      if (trajectoryMode === 'retail_tam') {
        if (yearOffset === 0) return Math.round(baseRetail);
        if (yearOffset === totalYears) return scen.tamHorizonRetail;
        return Math.round(baseRetail * Math.pow(1 + scen.cagrPct / 100, yearOffset));
      }

      // Brand Net SOM mode: exact annual compounding matching financialLab.ts
      if (yearOffset === totalYears) return scen.somBrandNetRevenue;
      const samMultiplier =
        (scen.addressableHouseholdsPct / 100) * (scen.accessibleChannelsPct / 100);
      if (yearOffset === 0) {
        const samBase =
          scen.samBaseYearRetail > 0
            ? scen.samBaseYearRetail
            : baseRetail * (scen.segmentShareStartPct / 100) * samMultiplier;
        return Math.round(
          samBase * (scen.leaderSomSharePct / 100) * (scen.brandNetRealisationPct / 100)
        );
      }
      const progress = yearOffset / totalYears;
      const tamYear = baseRetail * Math.pow(1 + scen.cagrPct / 100, yearOffset);
      const segSharePct =
        scen.segmentShareStartPct +
        (scen.segmentShareEndPct - scen.segmentShareStartPct) * progress;
      const samYear = tamYear * (segSharePct / 100) * samMultiplier;
      return Math.round(
        samYear * (scen.leaderSomSharePct / 100) * (scen.brandNetRealisationPct / 100)
      );
    };

    const points: BklitChartPoint[] = [];
    for (let t = 0; t <= totalYears; t += 1) {
      const yr = baseYear + t;
      points.push({
        label: String(yr),
        sublabel: t === 0 ? 'Base Year' : t === totalYears ? 'Horizon' : `Yr +${t}`,
        values: {
          bull: computeScenarioValue(bullScen, t),
          base: computeScenarioValue(baseScen, t),
          bear: computeScenarioValue(bearScen, t),
        },
      });
    }

    // Use dashedFromIndex = 1 when >= 3 points so Bklit renders solid base launch -> dashed projected CAGR horizon tail
    const dashedFrom = points.length >= 3 ? 1 : undefined;
    const allDashed = points.length < 3;

    const series: BklitChartSeries[] = [
      {
        key: 'bull',
        label: `Bull (${bullScen.cagrPct}% CAGR)`,
        color: '#0F766E',
        fillOpacity: 0.1,
        strokeWidth: 1.75,
        dashedFromIndex: dashedFrom,
        dashed: allDashed,
      },
      {
        key: 'base',
        label: `Base (${baseScen.cagrPct}% CAGR)`,
        color: '#1D4ED8',
        fillOpacity: 0.18,
        strokeWidth: 2.25,
        dashedFromIndex: dashedFrom,
        dashed: allDashed,
      },
      {
        key: 'bear',
        label: `Bear (${bearScen.cagrPct}% CAGR)`,
        color: '#B45309',
        fillOpacity: 0.08,
        strokeWidth: 1.75,
        dashedFromIndex: dashedFrom,
        dashed: allDashed,
      },
    ];

    const ranges: BklitRangeOption[] | undefined =
      totalYears >= 6
        ? [
            { key: '3y', label: '3Y', startIndex: 0, endIndex: 4 },
            { key: '5y', label: '5Y', startIndex: 0, endIndex: 6 },
            { key: 'full', label: `${totalYears}Y Full`, startIndex: 0, endIndex: points.length },
          ]
        : totalYears >= 4
          ? [
              { key: '3y', label: '3Y', startIndex: 0, endIndex: 4 },
              { key: 'full', label: `${totalYears}Y Full`, startIndex: 0, endIndex: points.length },
            ]
          : totalYears === 3
            ? [
                { key: '2y', label: '2Y', startIndex: 0, endIndex: 3 },
                { key: 'full', label: '3Y Full', startIndex: 0, endIndex: points.length },
              ]
            : undefined;

    const referenceLine: BklitReferenceLine | null =
      trajectoryMode === 'brand_som' && isInrCr
        ? {
            value: 500,
            label: 'Sauce ₹500cr Scale Bar',
            color: '#2B0D2C',
          }
        : trajectoryMode === 'brand_som' && marketSizing.input.targetBrandNetRevenue > 0
          ? {
              value: marketSizing.input.targetBrandNetRevenue,
              label: `Target Scale: ${currencySymbol}${marketSizing.input.targetBrandNetRevenue.toLocaleString(numberLocale)}${unitLabel}`,
              color: '#0F766E',
            }
          : null;

    const sourceNote = marketSizing.input.baseMarketSourceNote
      ? `Baseline (${baseYear}): ${marketSizing.input.baseMarketSourceNote} · Compounded ${baseYear}–${horizonYear}`
      : `Compounded strictly from ${baseYear} retail baseline (${currencySymbol}${baseRetail.toLocaleString(numberLocale)}${unitLabel}) across Bear / Base / Bull CAGRs.`;

    return {
      baseYear,
      horizonYear,
      points,
      series,
      ranges,
      referenceLine,
      sourceNote,
    };
  }, [
    isUnknown,
    baseRetail,
    marketSizing.input.baseYear,
    marketSizing.input.horizonYear,
    marketSizing.input.baseMarketSourceNote,
    marketSizing.input.targetBrandNetRevenue,
    marketSizing.scenarios,
    trajectoryMode,
    isInrCr,
    currencySymbol,
    unitLabel,
    numberLocale,
  ]);

  if (isUnknown) {
    const missing = compiledModel?.sectionReadiness.marketSizing.missingVariables ?? [
      'base_market_retail_value',
    ];
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309] font-medium">
              Chart 3 · Market Sizing Bridge (TAM → SAM → Retail-Adjusted Brand Net SOM)
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
              Unknown Market Sizing Inputs — Zero Hardcoded Defaults
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-[#B45309]/10 border border-[#B45309]/30 font-mono text-[10px] font-semibold text-[#B45309]">
            UNKNOWN INPUT
          </span>
        </div>

        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 space-y-3 text-xs text-[#475569]">
          <p className="leading-relaxed">
            Base retail market size is currently unverified (<code className="font-mono text-[#B91C1C]">0 {unitLabel}</code>).
            ThesisRadar never fabricates TAM/SAM/SOM bars when primary or researched retail inputs are missing.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((v) => (
              <span
                key={v}
                className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono text-[10px] text-[#B91C1C]"
              >
                Missing: {v}
              </span>
            ))}
          </div>
          <p className="font-mono text-[11px] text-[#1D4ED8]">
            Action: Enter a researched Base TAM ({currencySymbol}
            {unitLabel}) in the editable Financial Lab controls below to render the live retail-to-brand waterfall.
          </p>
        </div>
      </section>
    );
  }

  const leaderRetailGmv = Math.round(
    activeScen.samHorizonRetail * (activeScen.leaderSomSharePct / 100)
  );
  const channelMarginWedge = Math.max(0, leaderRetailGmv - activeScen.somBrandNetRevenue);
  const denomMultiplier = roundTo(
    1 / Math.max(0.05, activeScen.brandNetRealisationPct / 100),
    1
  );

  const steps = [
    {
      key: 'base_tam',
      label: `Base TAM (${marketSizing.input.baseYear} Retail)`,
      value: baseRetail,
      color: '#64748B',
      badge: 'Retail GMV',
      detail: `Base year end-buyer retail market (${marketSizing.input.baseMarketSourceNote || 'researched baseline'}).`,
    },
    {
      key: 'horizon_tam',
      label: `Horizon TAM (${marketSizing.input.horizonYear} · ${activeScen.cagrPct}% CAGR)`,
      value: activeScen.tamHorizonRetail,
      color: '#334155',
      badge: 'Retail GMV',
      detail: `Compounded at ${activeScen.cagrPct}% CAGR from ${marketSizing.input.baseYear} to ${marketSizing.input.horizonYear}.`,
    },
    {
      key: 'segment',
      label: `Target Segment (${activeScen.segmentShareEndPct}% share)`,
      value: activeScen.segmentHorizonRetail,
      color: '#1D4ED8',
      badge: 'Retail GMV',
      detail: `${marketSizing.input.segmentName}: expands from ${activeScen.segmentShareStartPct}% to ${activeScen.segmentShareEndPct}% of TAM.`,
    },
    {
      key: 'sam',
      label: `Addressable SAM (${activeScen.addressableHouseholdsPct}% × ${activeScen.accessibleChannelsPct}%)`,
      value: activeScen.samHorizonRetail,
      color: '#1D4ED8',
      badge: 'Addressable Retail',
      detail: `Filtered by ${activeScen.addressableHouseholdsPct}% addressable buyer pool × ${activeScen.accessibleChannelsPct}% accessible distribution channels.`,
    },
    {
      key: 'leader_gmv',
      label: `Leader Retail GMV (${activeScen.leaderSomSharePct}% SAM)`,
      value: leaderRetailGmv,
      color: '#B45309',
      badge: 'Pre-Adjustment GMV',
      detail: `Category leader capturing ${activeScen.leaderSomSharePct}% of SAM at end-buyer retail prices BEFORE deducting ~${100 - activeScen.brandNetRealisationPct}% trade/platform/tax/return wedge.`,
    },
    {
      key: 'brand_som',
      label: `Brand Net SOM (${activeScen.brandNetRealisationPct}% Realization)`,
      value: activeScen.somBrandNetRevenue,
      color: '#0F766E',
      badge: 'Brand Net Revenue',
      detail: `Retail-to-brand denominator adjusted (${activeScen.brandNetRealisationPct}% net realization; −${currencySymbol}${channelMarginWedge.toLocaleString()}${unitLabel} channel/tax/returns wedge).`,
    },
  ];

  const maxVal = Math.max(
    1,
    ...steps.map((s) => s.value),
    marketSizing.input.targetBrandNetRevenue
  );

  const svgW = 720;
  const rowH = 44;
  const svgH = steps.length * rowH + 26;
  const labelW = 248;
  const valueW = 115;
  const barAreaW = svgW - labelW - valueW - 18;

  const activeStep = steps.find((s) => s.key === hoveredStepKey) ?? steps[steps.length - 1];

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Bottom-Up Market Sizing Bridge · Retail GMV vs. Brand Net Realization
          </div>
          <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            TAM → SAM → Retail-Adjusted Brand Net SOM ({activeScen.label})
          </h3>
        </div>

        {/* Bear / Base / Bull Switcher */}
        <div
          className="inline-flex items-center p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
          role="tablist"
          aria-label="Market sizing scenario"
        >
          {marketSizing.scenarios.map((sc, idx) => (
            <button
              key={sc.label}
              type="button"
              role="tab"
              aria-selected={scenarioIdx === idx}
              onClick={() => setScenarioIdx(idx as 0 | 1 | 2)}
              className={`px-3 py-1 rounded-lg font-mono text-[11px] tabular-nums interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                scenarioIdx === idx
                  ? 'bg-[#1D4ED8] text-white font-semibold shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-white/80'
              }`}
            >
              {sc.label === 'Conservative'
                ? 'Bear'
                : sc.label === 'Aggressive'
                  ? 'Bull'
                  : 'Base'}{' '}
              ({currencySymbol}
              {sc.somBrandNetRevenue.toLocaleString()}
              {unitLabel})
            </button>
          ))}
        </div>
      </div>

      {/* Bklit Compounded Market Growth Trajectory (Strictly Real Scenarios when baseRetail > 0) */}
      {trajectoryBundle && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#52525B]">
              Annual Compounded Trajectory ({trajectoryBundle.baseYear}–{trajectoryBundle.horizonYear}) ·{' '}
              {trajectoryMode === 'brand_som'
                ? 'Retail-Adjusted Brand Net SOM'
                : 'Whole-Market Retail TAM'}
            </div>
            <div
              role="group"
              aria-label="Trajectory metric mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-[#F4F2EC] border border-[#E6E4DE]"
            >
              <button
                type="button"
                aria-pressed={trajectoryMode === 'brand_som'}
                onClick={() => setTrajectoryMode('brand_som')}
                className={`px-2.5 py-1 rounded-md font-mono text-[10px] interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                  trajectoryMode === 'brand_som'
                    ? 'bg-white text-[#111318] font-semibold shadow-sm'
                    : 'text-[#52525B] hover:text-[#111318]'
                }`}
              >
                Brand Net SOM
              </button>
              <button
                type="button"
                aria-pressed={trajectoryMode === 'retail_tam'}
                onClick={() => setTrajectoryMode('retail_tam')}
                className={`px-2.5 py-1 rounded-md font-mono text-[10px] interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                  trajectoryMode === 'retail_tam'
                    ? 'bg-white text-[#111318] font-semibold shadow-sm'
                    : 'text-[#52525B] hover:text-[#111318]'
                }`}
              >
                Retail TAM
              </button>
            </div>
          </div>

          <BklitAreaChart
            key={trajectoryMode}
            eyebrow={`Market Growth Trajectory · ${trajectoryBundle.baseYear} → ${trajectoryBundle.horizonYear}`}
            title={
              trajectoryMode === 'brand_som'
                ? `Compounded Brand Net SOM Fan (Bear / Base / Bull)`
                : `Compounded Whole-Market Retail TAM Fan (Bear / Base / Bull)`
            }
            subtitle={
              trajectoryMode === 'brand_som'
                ? `Category leader net revenue after retail-to-brand realization wedge (${marketSizing.input.segmentName})`
                : `End-buyer retail GMV compounded annually from ${currencySymbol}${baseRetail.toLocaleString(numberLocale)}${unitLabel} (${trajectoryBundle.baseYear})`
            }
            data={trajectoryBundle.points}
            series={trajectoryBundle.series}
            ranges={trajectoryBundle.ranges}
            defaultRangeKey="full"
            referenceLine={trajectoryBundle.referenceLine}
            sourceNote={trajectoryBundle.sourceNote}
            height={232}
            allowSeriesToggle
            valueFormatter={(val) =>
              `${currencySymbol}${Math.round(val).toLocaleString(numberLocale)}${unitLabel}`
            }
            yAxisFormatter={(val) => {
              if (!Number.isFinite(val)) return '—';
              if (Math.abs(val) >= 10000) {
                return `${currencySymbol}${(val / 1000).toFixed(1).replace(/\.0$/, '')}k`;
              }
              return `${currencySymbol}${Math.round(val).toLocaleString(numberLocale)}`;
            }}
            ariaLabel={`Compounded ${trajectoryMode === 'brand_som' ? 'Brand Net SOM' : 'Retail TAM'} trajectory from ${trajectoryBundle.baseYear} to ${trajectoryBundle.horizonYear} across Bear, Base, and Bull scenarios`}
            className="bg-[#FAF9F6]/60"
          />
        </div>
      )}

      {/* Explicit Retail-to-Brand Denominator Adjustment Callout */}
      <div className="rounded-xl border border-[#B45309]/30 bg-[#B45309]/[0.05] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-start gap-2 text-[#0F172A]">
          <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[#B45309]">Retail-to-Brand Denominator Adjustment:</strong> Brand books{' '}
            <strong className="font-mono tabular-nums">{activeScen.brandNetRealisationPct}%</strong> net realization vs. retail GMV (~
            <span className="font-mono tabular-nums">{denomMultiplier}x</span> share understatement if dividing brand revenue by raw retail TAM).
          </span>
        </div>
        <span className="font-mono text-[11px] font-semibold text-[#B45309] tabular-nums">
          Wedge: −{currencySymbol}
          {channelMarginWedge.toLocaleString()}
          {unitLabel}
        </span>
      </div>

      {/* Horizontal Bridge SVG */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Market sizing waterfall for ${activeScen.label} scenario from ${currencySymbol}${baseRetail}${unitLabel} Base TAM to ${currencySymbol}${activeScen.somBrandNetRevenue}${unitLabel} Brand Net SOM`}
        >
          <title>Market Sizing Bridge Chart</title>

          {/* Optional Target Brand Net Revenue Reference Line */}
          {marketSizing.input.targetBrandNetRevenue > 0 &&
            marketSizing.input.targetBrandNetRevenue <= maxVal && (
              <g>
                <line
                  x1={labelW + (marketSizing.input.targetBrandNetRevenue / maxVal) * barAreaW}
                  y1={4}
                  x2={labelW + (marketSizing.input.targetBrandNetRevenue / maxVal) * barAreaW}
                  y2={svgH - 18}
                  stroke="#0F766E"
                  strokeWidth={1.25}
                  strokeDasharray="3 3"
                />
                <text
                  x={labelW + (marketSizing.input.targetBrandNetRevenue / maxVal) * barAreaW + 4}
                  y={svgH - 6}
                  className="font-mono fill-[#0F766E] font-medium"
                  fontSize={9}
                >
                  Target Scale: {currencySymbol}
                  {marketSizing.input.targetBrandNetRevenue.toLocaleString()}
                  {unitLabel}
                </text>
              </g>
            )}

          {steps.map((st, idx) => {
            const y = 8 + idx * rowH;
            const w = Math.max(4, (st.value / maxVal) * barAreaW);
            const isHovered = activeStep.key === st.key;
            const pctOfHorizon =
              activeScen.tamHorizonRetail > 0
                ? roundTo((st.value / activeScen.tamHorizonRetail) * 100, 1)
                : 0;

            return (
              <g
                key={st.key}
                role="button"
                tabIndex={0}
                aria-label={`${st.label}: ${currencySymbol}${st.value.toLocaleString()} ${unitLabel}`}
                className="cursor-pointer outline-none"
                onMouseEnter={() => setHoveredStepKey(st.key)}
                onFocus={() => setHoveredStepKey(st.key)}
                onClick={() => setHoveredStepKey(st.key)}
              >
                {/* Row highlight */}
                {isHovered && (
                  <rect
                    x={2}
                    y={y - 2}
                    width={svgW - 4}
                    height={rowH - 4}
                    rx={6}
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth={1}
                  />
                )}

                <text
                  x={10}
                  y={y + 15}
                  className={`font-sans ${isHovered ? 'font-bold fill-[#0F172A]' : 'font-medium fill-[#334155]'}`}
                  fontSize={11}
                >
                  {st.label}
                </text>
                <text x={10} y={y + 28} className="font-mono fill-[#64748B]" fontSize={9}>
                  {st.badge} · {pctOfHorizon}% of Horizon TAM
                </text>

                {/* Track */}
                <rect
                  x={labelW}
                  y={y + 8}
                  width={barAreaW}
                  height={20}
                  rx={4}
                  fill="#E2E8F0"
                  fillOpacity={0.55}
                />

                {/* Value Bar */}
                <rect
                  x={labelW}
                  y={y + 8}
                  width={w}
                  height={20}
                  rx={4}
                  fill={st.color}
                  fillOpacity={isHovered ? 1 : 0.88}
                />

                {/* Highlight channel wedge on Brand Net SOM row */}
                {st.key === 'brand_som' && leaderRetailGmv > st.value && (
                  <rect
                    x={labelW + w}
                    y={y + 8}
                    width={Math.max(2, ((leaderRetailGmv - st.value) / maxVal) * barAreaW)}
                    height={20}
                    rx={2}
                    fill="#B45309"
                    fillOpacity={0.28}
                    stroke="#B45309"
                    strokeWidth={0.75}
                    strokeDasharray="2 2"
                  />
                )}

                <text
                  x={svgW - 10}
                  y={y + 22}
                  textAnchor="end"
                  className="font-mono font-bold fill-[#0F172A]"
                  fontSize={11.5}
                >
                  {currencySymbol}
                  {st.value.toLocaleString()} {unitLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Hover / Focus Detail + 4-Denominator Audit Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 text-xs">
        <div className="lg:col-span-5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1">
          <div className="font-mono text-[10px] uppercase text-[#1D4ED8] font-semibold">
            Selected Bridge Stage · {activeStep.badge}
          </div>
          <div className="font-semibold text-[#0F172A]">
            {activeStep.label}: {currencySymbol}
            {activeStep.value.toLocaleString()} {unitLabel}
          </div>
          <p className="text-[11px] text-[#475569] leading-relaxed">{activeStep.detail}</p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
          <div className="rounded-xl bg-[#B91C1C]/[0.05] border border-[#B91C1C]/25 p-2.5">
            <div className="text-[9.5px] uppercase text-[#B91C1C]">Naive TAM Share</div>
            <div className="text-sm font-bold text-[#B91C1C] mt-0.5">
              {activeScen.shareWholeNaivePct}%
            </div>
            <div className="text-[9.5px] text-[#64748B]">Denominator mismatch</div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
            <div className="text-[9.5px] uppercase text-[#64748B]">Like-for-Like TAM</div>
            <div className="text-sm font-bold text-[#0F172A] mt-0.5">
              {activeScen.shareWholeLikeForLikePct}%
            </div>
            <div className="text-[9.5px] text-[#64748B]">Retail-equivalent</div>
          </div>
          <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
            <div className="text-[9.5px] uppercase text-[#64748B]">Segment Share</div>
            <div className="text-sm font-bold text-[#334155] mt-0.5">
              {activeScen.shareSegmentLikeForLikePct}%
            </div>
            <div className="text-[9.5px] text-[#64748B]">Of target segment</div>
          </div>
          <div className="rounded-xl bg-[#1D4ED8]/[0.06] border border-[#1D4ED8]/25 p-2.5">
            <div className="text-[9.5px] uppercase text-[#1D4ED8]">SAM Share Req.</div>
            <div className="text-sm font-bold text-[#1D4ED8] mt-0.5">
              {activeScen.shareSamLikeForLikePct}%
            </div>
            <div className="text-[9.5px] text-[#64748B]">
              For {currencySymbol}
              {marketSizing.input.targetBrandNetRevenue.toLocaleString()}
              {unitLabel}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 4 — MoicSensitivityHeatmap                                           */
/* -------------------------------------------------------------------------- */

export interface MoicSensitivityHeatmapProps {
  ventureReturns: VentureReturnModel;
  compiledModel?: CompiledFinancialModelBundleV4 | null;
}

function getMoicCellPalette(moic: number): {
  fill: string;
  text: string;
  border: string;
  tierLabel: string;
} {
  if (moic >= 3.0) {
    return {
      fill: '#0F766E',
      text: '#FFFFFF',
      border: '#0F766E',
      tierLabel: 'Venture-Scale (≥ 3.0x)',
    };
  }
  if (moic >= 2.0) {
    return {
      fill: '#1D4ED8',
      text: '#FFFFFF',
      border: '#1D4ED8',
      tierLabel: 'Attractive (2.0–2.99x)',
    };
  }
  if (moic >= 1.2) {
    return {
      fill: '#FEF3C7',
      text: '#B45309',
      border: '#F59E0B',
      tierLabel: 'Marginal (1.2–1.99x)',
    };
  }
  return {
    fill: '#FEE2E2',
    text: '#B91C1C',
    border: '#EF4444',
    tierLabel: 'Sub-Hurdle (< 1.2x)',
  };
}

const EXIT_SCALE_FACTORS = [
  { key: '0.6x', factor: 0.6, label: '0.6× Exit Scale' },
  { key: '0.8x', factor: 0.8, label: '0.8× Haircut' },
  { key: '1.0x', factor: 1.0, label: '1.0× Base Case' },
  { key: '1.25x', factor: 1.25, label: '1.25× Multiple' },
  { key: '1.5x', factor: 1.5, label: '1.5× Upside' },
];

export function MoicSensitivityHeatmap({
  ventureReturns,
  compiledModel,
}: MoicSensitivityHeatmapProps) {
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);

  const validModel =
    ventureReturns.input.entryPostMoney > 0 &&
    ventureReturns.input.checkSize > 0 &&
    ventureReturns.outcomes.length > 0;

  const sym = ventureReturns.input.currencySymbol;
  const unit = ventureReturns.input.unitLabel;

  // Include live entryPostMoney inside the sorted unique Entry Valuation rows
  const entryValRows = useMemo(() => {
    const baseList = [...(ventureReturns.input.entryValSensitivities ?? [])];
    if (ventureReturns.input.entryPostMoney > 0) {
      baseList.push(ventureReturns.input.entryPostMoney);
    }
    const unique = Array.from(new Set(baseList.filter((v) => Number.isFinite(v) && v > 0))).sort(
      (a, b) => a - b
    );
    return unique;
  }, [ventureReturns.input.entryValSensitivities, ventureReturns.input.entryPostMoney]);

  const heatmapMatrix = useMemo(() => {
    if (!validModel) return [];
    return entryValRows.map((entryVal) =>
      EXIT_SCALE_FACTORS.map((col) => {
        const scaledOutcomes = ventureReturns.input.outcomes.map((o) => ({
          ...o,
          evMultiple: roundTo(o.evMultiple * col.factor, 2),
        }));
        const sim = computeVentureReturnModel({
          ...ventureReturns.input,
          entryPostMoney: entryVal,
          outcomes: scaledOutcomes,
        });
        const activeOutcomes = sim.outcomes.filter((o) => o.exitRevenue > 0);
        const avgDilutionPct =
          activeOutcomes.length > 0
            ? roundTo(
                activeOutcomes.reduce((acc, o) => acc + o.cumulativeDilutionPct, 0) /
                  activeOutcomes.length,
                1
              )
            : 0;
        const breakout =
          sim.outcomes.find((o) => o.id === 'breakout') ??
          sim.outcomes[sim.outcomes.length - 1];
        return {
          entryPostMoney: entryVal,
          scaleLabel: col.label,
          scaleFactor: col.factor,
          initialOwnershipPct: sim.initialOwnershipPct,
          avgDilutionPct,
          expectedMoic: sim.expectedMoic,
          expectedProceeds: sim.expectedProceeds,
          breakoutEv: breakout?.enterpriseValue ?? 0,
          breakoutExitOwnPct: breakout?.ownershipAtExitPct ?? 0,
          isBaseCase:
            Math.abs(entryVal - ventureReturns.input.entryPostMoney) < 0.01 && col.factor === 1.0,
        };
      })
    );
  }, [validModel, entryValRows, ventureReturns.input]);

  if (!validModel) {
    const missing = compiledModel?.sectionReadiness.ventureReturns.missingVariables ?? [
      'entry_post_money',
      'check_size',
    ];
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#B45309] font-medium">
          Chart 4 · Venture Return MOIC Sensitivity Heatmap
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-xs text-[#64748B] space-y-2">
          <p>
            Venture return inputs are incomplete — enter check size and entry post-money valuation to compute deterministic 6-outcome MOIC sensitivity.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((m) => (
              <span
                key={m}
                className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono text-[10px] text-[#B91C1C]"
              >
                Missing: {m}
              </span>
            ))}
          </div>
        </div>
      </section>
    );
  }

  const baseRowIdx = Math.max(
    0,
    entryValRows.findIndex((v) => Math.abs(v - ventureReturns.input.entryPostMoney) < 0.01)
  );
  const inspectedPos = selectedCell ?? { r: baseRowIdx, c: 2 };
  const inspected =
    heatmapMatrix[inspectedPos.r]?.[inspectedPos.c] ?? heatmapMatrix[0]?.[2] ?? null;

  const svgW = 720;
  const headerH = 38;
  const cellH = 44;
  const labelW = 138;
  const colW = (svgW - labelW - 12) / EXIT_SCALE_FACTORS.length;
  const svgH = headerH + entryValRows.length * cellH + 14;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Deterministic 6-Outcome Venture Returns · Live Sensitivity Matrix
          </div>
          <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            Entry Post-Money × Exit Scale Probability-Weighted MOIC Heatmap
          </h3>
          <p className="text-xs text-[#64748B] mt-0.5">
            Cheque {sym}
            {ventureReturns.input.checkSize}
            {unit}
            {ventureReturns.input.followOnCapital > 0
              ? ` + ${sym}${ventureReturns.input.followOnCapital}${unit} follow-on`
              : ''}{' '}
            · Click or hover any cell to inspect exact initial ownership %, dilution, and expected proceeds.
          </p>
        </div>

        {/* Clean Color Legend */}
        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0F766E] text-white">
            ≥ 3.0x
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1D4ED8] text-white">
            2.0–2.99x
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] border border-[#F59E0B]/40">
            1.2–1.99x
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] border border-[#EF4444]/40">
            &lt; 1.2x
          </span>
        </div>
      </div>

      {/* Responsive SVG Heatmap */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Probability-weighted MOIC heatmap across ${entryValRows.length} entry post-money valuations and ${EXIT_SCALE_FACTORS.length} exit scale factors`}
        >
          <title>Entry Valuation by Exit Scale MOIC Sensitivity Heatmap</title>

          {/* Column Headers */}
          <text
            x={10}
            y={23}
            className="font-mono font-semibold fill-[#64748B]"
            fontSize={9.5}
          >
            ENTRY POST \ EXIT
          </text>
          {EXIT_SCALE_FACTORS.map((col, cIdx) => (
            <text
              key={col.key}
              x={labelW + cIdx * colW + colW / 2}
              y={23}
              textAnchor="middle"
              className={`font-mono ${
                col.factor === 1.0 ? 'font-bold fill-[#0F172A]' : 'font-medium fill-[#475569]'
              }`}
              fontSize={10}
            >
              {col.label}
            </text>
          ))}

          {/* Rows & Cells */}
          {heatmapMatrix.map((row, rIdx) => {
            const y = headerH + rIdx * cellH;
            const entryVal = entryValRows[rIdx];
            const isLiveRow = Math.abs(entryVal - ventureReturns.input.entryPostMoney) < 0.01;

            return (
              <g key={`row-${entryVal}`}>
                <text
                  x={10}
                  y={y + 20}
                  className={`font-mono ${isLiveRow ? 'font-bold fill-[#1D4ED8]' : 'font-semibold fill-[#0F172A]'}`}
                  fontSize={11}
                >
                  {sym}
                  {entryVal.toLocaleString()} {unit}
                  {isLiveRow ? ' ★' : ''}
                </text>
                <text x={10} y={y + 33} className="font-mono fill-[#64748B]" fontSize={9}>
                  {row[0]?.initialOwnershipPct ?? 0}% init own
                </text>

                {row.map((cell, cIdx) => {
                  const x = labelW + cIdx * colW + 3;
                  const palette = getMoicCellPalette(cell.expectedMoic);
                  const isSelected = inspectedPos.r === rIdx && inspectedPos.c === cIdx;

                  return (
                    <g
                      key={`cell-${rIdx}-${cIdx}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Entry ${sym}${cell.entryPostMoney}${unit}, ${cell.scaleLabel}: Expected MOIC ${cell.expectedMoic.toFixed(2)}x, Ownership ${cell.initialOwnershipPct}%`}
                      aria-pressed={isSelected}
                      className="cursor-pointer outline-none"
                      onMouseEnter={() => setSelectedCell({ r: rIdx, c: cIdx })}
                      onFocus={() => setSelectedCell({ r: rIdx, c: cIdx })}
                      onClick={() => setSelectedCell({ r: rIdx, c: cIdx })}
                    >
                      <rect
                        x={x}
                        y={y + 3}
                        width={colW - 6}
                        height={cellH - 6}
                        rx={7}
                        fill={palette.fill}
                        stroke={isSelected ? '#0F172A' : cell.isBaseCase ? '#0F172A' : palette.border}
                        strokeWidth={isSelected ? 2.2 : cell.isBaseCase ? 1.5 : 0.75}
                      />
                      <text
                        x={x + (colW - 6) / 2}
                        y={y + 22}
                        textAnchor="middle"
                        className="font-mono font-bold"
                        fill={palette.text}
                        fontSize={12.5}
                      >
                        {cell.expectedMoic.toFixed(2)}x
                      </text>
                      <text
                        x={x + (colW - 6) / 2}
                        y={y + 34}
                        textAnchor="middle"
                        className="font-mono"
                        fill={palette.text}
                        fillOpacity={0.85}
                        fontSize={8.5}
                      >
                        {cell.isBaseCase ? 'BASE CASE' : `${sym}${cell.expectedProceeds}${unit}`}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Cell Inspection Strip */}
      {inspected && (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs tabular-nums">
          <div>
            <div className="text-[10px] uppercase text-[#64748B]">Inspected Cell</div>
            <div className="font-semibold text-[#0F172A] mt-0.5">
              {sym}
              {inspected.entryPostMoney.toLocaleString()}
              {unit} · {inspected.scaleFactor}×
            </div>
            <div className="text-[10px] text-[#64748B]">
              {getMoicCellPalette(inspected.expectedMoic).tierLabel}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#64748B]">Expected MOIC</div>
            <div className="text-base font-bold text-[#1D4ED8] mt-0.5">
              {inspected.expectedMoic.toFixed(2)}x
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#64748B]">Expected Proceeds</div>
            <div className="text-base font-bold text-[#0F766E] mt-0.5">
              {sym}
              {inspected.expectedProceeds.toLocaleString()} {unit}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#64748B]">Initial → Exit Own</div>
            <div className="font-semibold text-[#0F172A] mt-0.5">
              {inspected.initialOwnershipPct}% → {inspected.breakoutExitOwnPct}%
            </div>
            <div className="text-[10px] text-[#64748B]">Avg dilution {inspected.avgDilutionPct}%</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-[#64748B]">Breakout Exit EV</div>
            <div className="font-semibold text-[#0F172A] mt-0.5">
              {sym}
              {inspected.breakoutEv.toLocaleString()} {unit}
            </div>
            <div className="text-[10px] text-[#64748B]">
              Prob sum: {ventureReturns.probabilitySumPct}%
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 5 — ValueChainMarginMap                                              */
/* -------------------------------------------------------------------------- */

export interface ValueChainMarginMapProps {
  layers?: ValueChainLayerV5[] | null;
  fallbackLayers?: ThesisDocument['centralThesis']['valueAccrualTable'];
  industry?: string;
  compact?: boolean;
}

const CAPTURE_META: Record<
  ValueChainLayerV5['ventureCapturePotential'],
  { label: string; color: string; pillCls: string }
> = {
  high: {
    label: 'High Capture',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
  selective: {
    label: 'Selective',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  },
  low_trap: {
    label: 'Low-Margin Trap',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30',
  },
};

const INCUMBENT_META: Record<
  ValueChainLayerV5['incumbentControl'],
  { label: string; pct: number; color: string }
> = {
  high: { label: 'High Incumbent Control', pct: 88, color: '#B91C1C' },
  moderate: { label: 'Moderate Control', pct: 55, color: '#B45309' },
  fragmented: { label: 'Fragmented', pct: 25, color: '#0F766E' },
};

export function ValueChainMarginMap({
  layers,
  fallbackLayers,
  industry,
  compact = false,
}: ValueChainMarginMapProps) {
  const normalizedLayers = useMemo<ValueChainLayerV5[]>(() => {
    if (layers && layers.length > 0) return layers;
    if (fallbackLayers && fallbackLayers.length > 0) {
      return fallbackLayers.map((fl) => ({
        layer: fl.layer,
        role: fl.whoCapturesValue,
        typicalMarginStructure: fl.evidenceAndClass,
        marginTag:
          fl.tag === 'V'
            ? 'verified_fact'
            : fl.tag === 'S' || fl.tag === 'F'
              ? 'estimate'
              : fl.tag === 'I'
                ? 'investment_opinion'
                : 'assumption',
        incumbentControl: 'moderate',
        ventureCapturePotential: 'selective',
        structuralInsight: `${fl.whoCapturesValue} (${fl.evidenceAndClass})`,
      }));
    }
    return [];
  }, [layers, fallbackLayers]);

  const defaultSelected = useMemo(() => {
    const highIdx = normalizedLayers.findIndex((l) => l.ventureCapturePotential === 'high');
    return highIdx >= 0 ? highIdx : 0;
  }, [normalizedLayers]);

  const [selectedIdx, setSelectedIdx] = useState<number>(defaultSelected);

  if (normalizedLayers.length === 0) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
          Chart 5 · Value-Chain Margin Pool Architecture
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-xs text-[#64748B]">
          No value-chain margin layers recorded for this thesis yet. Run Flagship V5 Research Depth to map incumbent control vs. venture capture potential across industry layers.
        </div>
      </section>
    );
  }

  const safeIdx = Math.min(selectedIdx, normalizedLayers.length - 1);
  const activeLayer = normalizedLayers[safeIdx];
  const count = normalizedLayers.length;

  // Horizontal SVG Schematic Connector Strip
  const nodeW = 148;
  const gapW = 24;
  const svgW = count * nodeW + Math.max(0, count - 1) * gapW + 16;
  const svgH = 114;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Value-Chain Architecture &amp; Margin Pool Deconstruction
          </div>
          <h3 className="font-display text-lg font-semibold text-[#0F172A] mt-0.5">
            Where Venture Margin Accrues{industry ? ` · ${industry}` : ''} ({count} Layers)
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="px-2 py-0.5 rounded border bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30">
            High Capture
          </span>
          <span className="px-2 py-0.5 rounded border bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30">
            Selective
          </span>
          <span className="px-2 py-0.5 rounded border bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30">
            Low-Margin Trap
          </span>
        </div>
      </div>

      {/* Horizontal Flow SVG Diagram (scales cleanly; cards below provide crisp mobile readability) */}
      <div className="hidden md:block rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Horizontal value chain diagram with ${count} layers showing venture capture potential and incumbent control`}
        >
          <title>Value Chain Margin Pool Architecture</title>
          {normalizedLayers.map((layer, idx) => {
            const x = 8 + idx * (nodeW + gapW);
            const cap = CAPTURE_META[layer.ventureCapturePotential] ?? CAPTURE_META.selective;
            const inc = INCUMBENT_META[layer.incumbentControl] ?? INCUMBENT_META.moderate;
            const ep = EPISTEMIC_V5_META[layer.marginTag] ?? EPISTEMIC_V5_META.assumption;
            const isSelected = idx === safeIdx;

            return (
              <g key={`${layer.layer}-${idx}`}>
                {/* Directional Connector Arrow */}
                {idx < count - 1 && (
                  <g>
                    <line
                      x1={x + nodeW + 3}
                      y1={svgH / 2}
                      x2={x + nodeW + gapW - 6}
                      y2={svgH / 2}
                      stroke="#94A3B8"
                      strokeWidth={1.5}
                    />
                    <polygon
                      points={`${x + nodeW + gapW - 7},${svgH / 2 - 4} ${x + nodeW + gapW - 1},${svgH / 2} ${x + nodeW + gapW - 7},${svgH / 2 + 4}`}
                      fill="#64748B"
                    />
                  </g>
                )}

                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`${layer.layer}: ${cap.label}, ${inc.label}, margin ${layer.typicalMarginStructure}`}
                  aria-pressed={isSelected}
                  className="cursor-pointer outline-none"
                  onClick={() => setSelectedIdx(idx)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedIdx(idx);
                    }
                  }}
                >
                  <rect
                    x={x}
                    y={8}
                    width={nodeW}
                    height={svgH - 16}
                    rx={10}
                    fill="#FFFFFF"
                    stroke={isSelected ? '#1D4ED8' : '#CBD5E1'}
                    strokeWidth={isSelected ? 2 : 1}
                  />
                  {/* Top Capture Signal Bar */}
                  <rect
                    x={x + 1}
                    y={9}
                    width={nodeW - 2}
                    height={5}
                    rx={2.5}
                    fill={cap.color}
                  />

                  <text
                    x={x + 10}
                    y={28}
                    className="font-mono font-semibold"
                    fill={cap.color}
                    fontSize={8.5}
                  >
                    {cap.label.toUpperCase()}
                  </text>
                  <text
                    x={x + nodeW - 10}
                    y={28}
                    textAnchor="end"
                    className="font-mono"
                    fill={ep.color}
                    fontSize={8}
                  >
                    {ep.short}
                  </text>

                  <text
                    x={x + 10}
                    y={46}
                    className="font-sans font-bold fill-[#0F172A]"
                    fontSize={10.5}
                  >
                    {layer.layer.length > 20 ? `${layer.layer.slice(0, 19)}…` : layer.layer}
                  </text>

                  <text
                    x={x + 10}
                    y={62}
                    className="font-mono fill-[#334155]"
                    fontSize={9}
                  >
                    {layer.typicalMarginStructure.length > 22
                      ? `${layer.typicalMarginStructure.slice(0, 21)}…`
                      : layer.typicalMarginStructure}
                  </text>

                  {/* Incumbent Control Meter */}
                  <text x={x + 10} y={80} className="font-mono fill-[#64748B]" fontSize={8}>
                    Incumbent: {layer.incumbentControl}
                  </text>
                  <rect
                    x={x + 10}
                    y={86}
                    width={nodeW - 20}
                    height={5}
                    rx={2.5}
                    fill="#E2E8F0"
                  />
                  <rect
                    x={x + 10}
                    y={86}
                    width={((nodeW - 20) * inc.pct) / 100}
                    height={5}
                    rx={2.5}
                    fill={inc.color}
                  />
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Mobile-Friendly Interactive Layer Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:hidden gap-2">
        {normalizedLayers.map((layer, idx) => {
          const cap = CAPTURE_META[layer.ventureCapturePotential] ?? CAPTURE_META.selective;
          const ep = EPISTEMIC_V5_META[layer.marginTag] ?? EPISTEMIC_V5_META.assumption;
          const isSelected = idx === safeIdx;
          return (
            <button
              key={`${layer.layer}-${idx}`}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`p-3 rounded-xl border text-left space-y-1.5 transition ${
                isSelected
                  ? 'bg-[#1D4ED8]/[0.05] border-[#1D4ED8]'
                  : 'bg-[#F8FAFC] border-[#E2E8F0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold ${cap.pillCls}`}>
                  {cap.label}
                </span>
                <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] ${ep.pillCls}`}>
                  {ep.short}
                </span>
              </div>
              <div className="text-xs font-semibold text-[#0F172A]">{layer.layer}</div>
              <div className="font-mono text-[10.5px] text-[#475569]">{layer.typicalMarginStructure}</div>
            </button>
          );
        })}
      </div>

      {/* Click-to-Expand Structural Insight Panel */}
      {activeLayer && (
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] uppercase text-[#64748B]">
                Layer {safeIdx + 1} of {count}
              </span>
              <span className="font-display text-sm font-bold text-[#0F172A]">
                {activeLayer.layer}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${
                  (CAPTURE_META[activeLayer.ventureCapturePotential] ?? CAPTURE_META.selective).pillCls
                }`}
              >
                {(CAPTURE_META[activeLayer.ventureCapturePotential] ?? CAPTURE_META.selective).label}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md border font-mono text-[10px] ${
                  (EPISTEMIC_V5_META[activeLayer.marginTag] ?? EPISTEMIC_V5_META.assumption).pillCls
                }`}
              >
                {(EPISTEMIC_V5_META[activeLayer.marginTag] ?? EPISTEMIC_V5_META.assumption).label}
              </span>
            </div>
            <span className="font-mono text-[11px] text-[#334155]">
              Incumbent Control:{' '}
              <strong className="uppercase">{activeLayer.incumbentControl}</strong>
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-1">
              <div className="font-mono text-[10px] uppercase text-[#64748B]">
                Role &amp; Typical Margin Structure
              </div>
              <div className="font-medium text-[#0F172A]">{activeLayer.role}</div>
              <div className="font-mono text-[11px] text-[#1D4ED8] font-semibold">
                {activeLayer.typicalMarginStructure}
              </div>
            </div>
            <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-1">
              <div className="font-mono text-[10px] uppercase text-[#0F766E]">
                Structural Venture Insight
              </div>
              <p className="text-[#334155] leading-relaxed">{activeLayer.structuralInsight}</p>
            </div>
          </div>

          {!compact && count > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {normalizedLayers.map((l, idx) => (
                <button
                  key={`pill-${idx}`}
                  type="button"
                  onClick={() => setSelectedIdx(idx)}
                  className={`px-2.5 py-1 rounded-lg font-mono text-[10px] border transition ${
                    idx === safeIdx
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] font-semibold'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  {idx + 1}. {l.layer}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 6A — DevilsAdvocateScorecard                                         */
/* -------------------------------------------------------------------------- */

export interface DevilsAdvocateScorecardProps {
  review?: DevilsAdvocateReviewV5 | null;
  onRunAssassination?: () => void;
  runningAssassination?: boolean;
}

const VERDICT_IMPACT_META: Record<
  DevilsAdvocateReviewV5['verdictImpact'],
  { label: string; cls: string }
> = {
  downgraded_to_not_investable: {
    label: 'DOWNGRADED → NOT INVESTABLE',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  },
  capped_at_monitor_only: {
    label: 'CAPPED AT MONITOR ONLY',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/35',
  },
  conditional_with_gates: {
    label: 'CONDITIONAL WITH GATES',
    cls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  },
  survived_challenge: {
    label: 'SURVIVED CHALLENGE',
    cls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
};

const DA_SEVERITY_META: Record<
  DevilsAdvocateQuestionV5['severity'],
  { label: string; color: string; pillCls: string }
> = {
  fatal: {
    label: 'FATAL',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/15 text-[#B91C1C] border-[#B91C1C]/35',
  },
  severe: {
    label: 'SEVERE',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/15 text-[#B45309] border-[#B45309]/35',
  },
  moderate: {
    label: 'MODERATE',
    color: '#1D4ED8',
    pillCls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  },
  watch: {
    label: 'WATCH',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
};

export function DevilsAdvocateScorecard({
  review,
  onRunAssassination,
  runningAssassination,
}: DevilsAdvocateScorecardProps) {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | DevilsAdvocateQuestionV5['severity']>('ALL');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const q of review?.sevenPointChallenge ?? []) {
      if (q.severity === 'fatal' || q.severity === 'severe') {
        initial.add(q.id);
      }
    }
    if (initial.size === 0 && review?.sevenPointChallenge?.[0]) {
      initial.add(review.sevenPointChallenge[0].id);
    }
    return initial;
  });

  if (!review) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#B91C1C] font-medium">
              Chart 6 · Mandatory 7-Point Devil&apos;s Advocate Pre-IC Scorecard
            </div>
            <h3 className="font-display text-base font-semibold text-[#0F172A] mt-0.5">
              Devil&apos;s Advocate Review Not Yet Generated
            </h3>
          </div>
          {onRunAssassination && (
            <button
              type="button"
              disabled={runningAssassination}
              onClick={onRunAssassination}
              className="px-3.5 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold disabled:opacity-60"
            >
              {runningAssassination ? 'Running...' : 'Run Stress Test'}
            </button>
          )}
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-5 text-xs text-[#64748B]">
          No 7-point Devil&apos;s Advocate review attached to this thesis yet. Execute the Thesis Assassination engine or regenerate with V5 research depth to inspect the 7 mandatory IC challenges.
        </div>
      </section>
    );
  }

  const score = clamp(review.overallSkepticismScore, 0, 100);
  const gaugeColor =
    score >= 70 ? '#B91C1C' : score >= 45 ? '#B45309' : score >= 25 ? '#1D4ED8' : '#0F766E';
  const impactMeta =
    VERDICT_IMPACT_META[review.verdictImpact] ?? VERDICT_IMPACT_META.conditional_with_gates;

  // Semi-circular arc math (radius 64, circumference half = pi * r)
  const r = 64;
  const halfCirc = Math.PI * r;
  const dashOffset = halfCirc * (1 - score / 100);

  const severityCounts = {
    fatal: review.sevenPointChallenge.filter((q) => q.severity === 'fatal').length,
    severe: review.sevenPointChallenge.filter((q) => q.severity === 'severe').length,
    moderate: review.sevenPointChallenge.filter((q) => q.severity === 'moderate').length,
    watch: review.sevenPointChallenge.filter((q) => q.severity === 'watch').length,
  };

  const visibleChallenges =
    severityFilter === 'ALL'
      ? review.sevenPointChallenge
      : review.sevenPointChallenge.filter((q) => q.severity === severityFilter);

  function toggleQuestion(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function expandAll() {
    setExpandedIds(new Set(review!.sevenPointChallenge.map((q) => q.id)));
  }

  function collapseAll() {
    setExpandedIds(new Set());
  }

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-5">
      {/* Top Row: Skepticism Gauge + Verdict Impact + Bear Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        {/* SVG Semi-Circular Skepticism Gauge */}
        <div className="lg:col-span-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-col items-center justify-center">
          <svg
            viewBox="0 0 180 108"
            className="w-44 h-auto block"
            role="img"
            aria-label={`Devil's Advocate Skepticism Score: ${score} out of 100`}
          >
            <title>Devil&apos;s Advocate Skepticism Gauge</title>
            {/* Background Semi-Arc */}
            <path
              d="M 26 92 A 64 64 0 0 1 154 92"
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={12}
              strokeLinecap="round"
            />
            {/* Active Skepticism Semi-Arc */}
            <path
              d="M 26 92 A 64 64 0 0 1 154 92"
              fill="none"
              stroke={gaugeColor}
              strokeWidth={12}
              strokeLinecap="round"
              strokeDasharray={halfCirc}
              strokeDashoffset={dashOffset}
            />
            <text
              x={90}
              y={74}
              textAnchor="middle"
              className="font-mono font-bold"
              fill={gaugeColor}
              fontSize={28}
            >
              {score}
            </text>
            <text
              x={90}
              y={90}
              textAnchor="middle"
              className="font-mono fill-[#64748B]"
              fontSize={9.5}
            >
              SKEPTICISM / 100
            </text>
            <text x={24} y={105} textAnchor="middle" className="font-mono fill-[#64748B]" fontSize={8.5}>
              0
            </text>
            <text x={156} y={105} textAnchor="middle" className="font-mono fill-[#64748B]" fontSize={8.5}>
              100
            </text>
          </svg>
          <span
            className={`mt-2 px-2.5 py-0.5 rounded-md border font-mono text-[10px] font-semibold text-center ${impactMeta.cls}`}
          >
            {impactMeta.label}
          </span>
        </div>

        {/* Summary & Severity Counters */}
        <div className="lg:col-span-8 space-y-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#B91C1C] font-medium">
              Mandatory Pre-IC Devil&apos;s Advocate Review · 7 Hard Questions
            </div>
            <h3 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">
              Adversarial Bear-Case Scorecard · {review.industry} ({review.geography})
            </h3>
          </div>

          <p className="text-xs text-[#334155] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3.5">
            {review.executiveBearSummary}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs tabular-nums">
            <div className="rounded-lg bg-[#B91C1C]/[0.05] border border-[#B91C1C]/25 p-2.5">
              <div className="text-[10px] uppercase text-[#B91C1C]">Fatal Flaws</div>
              <div className="text-lg font-bold text-[#B91C1C]">{review.fatalFlawsCount}</div>
            </div>
            <div className="rounded-lg bg-[#B45309]/[0.05] border border-[#B45309]/25 p-2.5">
              <div className="text-[10px] uppercase text-[#B45309]">Severe Risks</div>
              <div className="text-lg font-bold text-[#B45309]">{severityCounts.severe}</div>
            </div>
            <div className="rounded-lg bg-[#1D4ED8]/[0.05] border border-[#1D4ED8]/25 p-2.5">
              <div className="text-[10px] uppercase text-[#1D4ED8]">Contradictions</div>
              <div className="text-lg font-bold text-[#1D4ED8]">
                {review.unresolvedContradictionsCount}
              </div>
            </div>
            <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5">
              <div className="text-[10px] uppercase text-[#64748B]">IC Questions</div>
              <div className="text-lg font-bold text-[#0F172A]">
                {review.sevenPointChallenge.length} / 7
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Expand Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSeverityFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] border transition ${
              severityFilter === 'ALL'
                ? 'bg-[#0F172A] text-white border-[#0F172A] font-semibold'
                : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
            }`}
          >
            All ({review.sevenPointChallenge.length})
          </button>
          {(['fatal', 'severe', 'moderate', 'watch'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSeverityFilter(sev)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] border transition ${
                severityFilter === sev
                  ? 'bg-white border-[#0F172A] text-[#0F172A] font-semibold'
                  : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0]'
              }`}
            >
              {DA_SEVERITY_META[sev].label} ({severityCounts[sev]})
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 font-mono text-[10.5px]">
          <button type="button" onClick={expandAll} className="text-[#1D4ED8] hover:underline">
            Expand All
          </button>
          <span className="text-[#CBD5E1]">·</span>
          <button type="button" onClick={collapseAll} className="text-[#64748B] hover:underline">
            Collapse All
          </button>
        </div>
      </div>

      {/* 7 Mandatory Expandable IC Challenge Cards */}
      <div className="space-y-2.5">
        {visibleChallenges.map((q, idx) => {
          const isOpen = expandedIds.has(q.id);
          const sev = DA_SEVERITY_META[q.severity] ?? DA_SEVERITY_META.moderate;
          const ep = EPISTEMIC_V5_META[q.epistemicClass] ?? EPISTEMIC_V5_META.investment_opinion;

          return (
            <div
              key={q.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleQuestion(q.id)}
                className="w-full px-4 py-3 text-left flex items-start justify-between gap-3 hover:bg-white/70 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#64748B]">
                      IC-{idx + 1}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold ${sev.pillCls}`}>
                      {sev.label}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${ep.pillCls}`}>
                      {ep.label}
                    </span>
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#0F172A] leading-snug">
                    {q.question}
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 text-[#64748B] shrink-0 mt-1" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#64748B] shrink-0 mt-1" />
                )}
              </button>

              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-[#E2E8F0] bg-white space-y-2.5 text-xs">
                  <p className="text-[#334155] leading-relaxed">{q.answer}</p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <div className="rounded-lg bg-[#B91C1C]/[0.04] border border-[#B91C1C]/20 p-3 space-y-1">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#B91C1C]">
                        Disconfirmation Trigger
                      </div>
                      <p className="text-[11.5px] text-[#0F172A] leading-relaxed">
                        {q.disconfirmationTrigger}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#0F766E]/[0.04] border border-[#0F766E]/20 p-3 space-y-1">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#0F766E]">
                        Diligence / Mitigation Action
                      </div>
                      <p className="text-[11.5px] text-[#0F172A] leading-relaxed">
                        {q.mitigationOrDiligenceAction}
                      </p>
                    </div>
                  </div>

                  {q.supportingEvidenceIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="font-mono text-[10px] text-[#64748B]">Evidence Refs:</span>
                      {q.supportingEvidenceIds.map((evId) => (
                        <span
                          key={evId}
                          className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#1D4ED8]"
                        >
                          {evId}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* CHART 6B — MandateAlignmentRadarBar                                        */
/* -------------------------------------------------------------------------- */

export interface MandateAlignmentRadarBarProps {
  alignment?: MandateAlignmentReportV5 | null;
  compact?: boolean;
}

const ALIGNMENT_VERDICT_META: Record<
  MandateAlignmentReportV5['alignmentVerdict'],
  { label: string; color: string; pillCls: string }
> = {
  strong_mandate_fit: {
    label: 'Strong Mandate Fit',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  },
  conditional_mandate_fit: {
    label: 'Conditional Mandate Fit',
    color: '#1D4ED8',
    pillCls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  },
  weak_mandate_fit: {
    label: 'Weak Mandate Fit',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  },
  outside_mandate: {
    label: 'Outside Mandate',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  },
};

const DIM_STATUS_META: Record<
  MandateDimensionCheckV5['status'],
  { label: string; color: string; pillCls: string }
> = {
  aligned: {
    label: 'Aligned',
    color: '#0F766E',
    pillCls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/25',
  },
  partial: {
    label: 'Partial',
    color: '#B45309',
    pillCls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/25',
  },
  misaligned: {
    label: 'Misaligned',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/25',
  },
  excluded: {
    label: 'Excluded',
    color: '#B91C1C',
    pillCls: 'bg-[#B91C1C]/15 text-[#B91C1C] border-[#B91C1C]/35',
  },
};

export function MandateAlignmentRadarBar({
  alignment,
  compact = false,
}: MandateAlignmentRadarBarProps) {
  const [selectedDim, setSelectedDim] = useState<string | null>(null);

  if (!alignment) {
    return (
      <section className="rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 space-y-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
          Fund DNA Mandate Alignment (6 Dimensions)
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 text-xs text-[#64748B]">
          Mandate alignment has not been evaluated against a Fund DNA profile for this thesis yet.
        </div>
      </section>
    );
  }

  const verdictMeta =
    ALIGNMENT_VERDICT_META[alignment.alignmentVerdict] ??
    ALIGNMENT_VERDICT_META.conditional_mandate_fit;
  const activeDim =
    alignment.dimensionChecks.find((d) => d.dimension === selectedDim) ??
    alignment.dimensionChecks.find((d) => d.status !== 'aligned') ??
    alignment.dimensionChecks[0] ??
    null;

  const svgW = 640;
  const rowH = compact ? 28 : 34;
  const svgH = Math.max(60, alignment.dimensionChecks.length * rowH + 8);
  const labelW = 165;
  const rightW = 92;
  const barW = svgW - labelW - rightW - 12;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Fund DNA Mandate Alignment · {alignment.fundName}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-0.5">
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#0F172A]">
              Overall Fit:{' '}
              <span className="font-mono tabular-nums" style={{ color: verdictMeta.color }}>
                {alignment.overallFitScore}/100
              </span>
            </h3>
            <span
              className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${verdictMeta.pillCls}`}
            >
              {verdictMeta.label}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#334155] uppercase">
              {alignment.recommendedAction.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
      </div>

      {alignment.excludedByMandate && alignment.exclusionReasons.length > 0 && (
        <div className="rounded-xl border border-[#B91C1C]/35 bg-[#B91C1C]/[0.06] px-3.5 py-2.5 text-xs text-[#B91C1C] space-y-1">
          <div className="font-mono text-[10px] uppercase font-bold flex items-center gap-1.5">
            <XCircle className="h-3.5 w-3.5" /> Hard Mandate Exclusion Triggered
          </div>
          {alignment.exclusionReasons.map((r, i) => (
            <div key={i} className="text-[#0F172A]">
              • {r}
            </div>
          ))}
        </div>
      )}

      {/* 6-Dimension SVG Breakdown Bars */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 overflow-hidden">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`6-dimension mandate alignment breakdown for ${alignment.fundName}, overall score ${alignment.overallFitScore} out of 100`}
        >
          <title>6-Dimension Fund Mandate Alignment Bar Chart</title>
          {alignment.dimensionChecks.map((dim, idx) => {
            const y = 4 + idx * rowH;
            const st = DIM_STATUS_META[dim.status] ?? DIM_STATUS_META.partial;
            const fillW = Math.max(2, (clamp(dim.score, 0, 100) / 100) * barW);
            const isSelected = activeDim?.dimension === dim.dimension;

            return (
              <g
                key={dim.dimension}
                role="button"
                tabIndex={0}
                aria-label={`${dim.label}: ${dim.score} out of 100, ${st.label}, weight ${dim.weightPct}%`}
                className="cursor-pointer outline-none"
                onClick={() => setSelectedDim(dim.dimension)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedDim(dim.dimension);
                  }
                }}
              >
                {isSelected && !compact && (
                  <rect
                    x={2}
                    y={y}
                    width={svgW - 4}
                    height={rowH - 2}
                    rx={6}
                    fill="#FFFFFF"
                    stroke="#CBD5E1"
                    strokeWidth={1}
                  />
                )}
                <text
                  x={10}
                  y={y + rowH * 0.62}
                  className={`font-sans ${isSelected && !compact ? 'font-bold fill-[#0F172A]' : 'font-medium fill-[#334155]'}`}
                  fontSize={compact ? 10.5 : 11}
                >
                  {dim.label} ({dim.weightPct}%)
                </text>

                <rect
                  x={labelW}
                  y={y + rowH * 0.28}
                  width={barW}
                  height={compact ? 11 : 13}
                  rx={4}
                  fill="#E2E8F0"
                />
                <rect
                  x={labelW}
                  y={y + rowH * 0.28}
                  width={fillW}
                  height={compact ? 11 : 13}
                  rx={4}
                  fill={st.color}
                />

                <text
                  x={svgW - 10}
                  y={y + rowH * 0.63}
                  textAnchor="end"
                  className="font-mono font-bold"
                  fill={st.color}
                  fontSize={compact ? 10.5 : 11}
                >
                  {dim.score}/100
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Detailed Dimension Inspection & IC Focus (hidden in compact Partner Brief) */}
      {!compact && activeDim && (
        <div className="space-y-3">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#0F172A]">
                {activeDim.label} ({activeDim.weightPct}% weight)
              </span>
              <span
                className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                  (DIM_STATUS_META[activeDim.status] ?? DIM_STATUS_META.partial).pillCls
                }`}
              >
                {(DIM_STATUS_META[activeDim.status] ?? DIM_STATUS_META.partial).label} ·{' '}
                {activeDim.score}/100
              </span>
            </div>
            <div className="text-[#475569]">
              <strong className="text-[#0F172A]">Mandate Rule:</strong> {activeDim.mandateRule}
            </div>
            <div className="text-[#475569]">
              <strong className="text-[#0F172A]">Observed Industry Reality:</strong>{' '}
              {activeDim.industryObserved}
            </div>
            <div className="text-[#1D4ED8]">
              <strong>Verdict Impact:</strong> {activeDim.impactOnVerdict}
            </div>
          </div>

          {alignment.partnerHeadline && (
            <p className="text-xs text-[#334155] leading-relaxed">{alignment.partnerHeadline}</p>
          )}

          {alignment.tailoredIcFocusPoints.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-[#64748B]">
                Tailored IC Focus Points ({alignment.fundName})
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {alignment.tailoredIcFocusPoints.slice(0, 4).map((pt, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-[11.5px] text-[#334155] flex items-start gap-2"
                  >
                    <Target className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Cross-Thesis Visual Comparison Bar Chart (for ThesisCompareView.tsx)       */
/* -------------------------------------------------------------------------- */

export interface CrossThesisMetricItem {
  thesisId: string;
  label: string;
  geography: string;
  mandateFitScore: number | null; // 0..100 or null when unknown
  expectedMoic: number; // e.g. 1.66
  evidenceCoverageScore: number; // 0..100
  skepticismScore: number | null; // 0..100 or null when unknown
}

export interface CrossThesisComparisonChartProps {
  items: CrossThesisMetricItem[];
  loadingV5?: boolean;
  onOpenThesis?: (id: string) => void;
}

const THESIS_SERIES_COLORS = ['#1D4ED8', '#0F766E', '#B45309', '#475569'];

export function CrossThesisComparisonChart({
  items,
  loadingV5 = false,
  onOpenThesis,
}: CrossThesisComparisonChartProps) {
  const [activeMetric, setActiveMetric] = useState<'all' | 'mandate' | 'moic' | 'evidence' | 'skepticism'>('all');
  const comparisonBarsRef = useRef<HTMLDivElement | null>(null);
  const itemIdsKey = items.map((i) => i.thesisId).join(',');

  useAnimeStaggerReveal(
    comparisonBarsRef,
    '[data-motion-bar]',
    [activeMetric, items.length, itemIdsKey],
    {
      y: 6,
      staggerMs: 40,
      disabled: items.length < 2,
    }
  );

  if (items.length < 2) {
    return null;
  }

  const maxMoic = Math.max(4, ...items.map((it) => it.expectedMoic * 1.15));

  const metricDefs: Array<{
    key: 'mandate' | 'moic' | 'evidence' | 'skepticism';
    label: string;
    subtitle: string;
    getVal: (it: CrossThesisMetricItem) => number | null;
    toPct: (val: number) => number;
    format: (val: number) => string;
  }> = [
    {
      key: 'mandate',
      label: 'Mandate Fit Score',
      subtitle: 'Fund DNA alignment (0–100 · higher is better)',
      getVal: (it) => it.mandateFitScore,
      toPct: (v) => clamp(v, 0, 100),
      format: (v) => `${Math.round(v)}/100`,
    },
    {
      key: 'moic',
      label: 'Expected Weighted MOIC',
      subtitle: `6-outcome return multiple (scale 0–${roundTo(maxMoic, 1)}x · higher is better)`,
      getVal: (it) => it.expectedMoic,
      toPct: (v) => clamp((v / maxMoic) * 100, 0, 100),
      format: (v) => `${v.toFixed(2)}x`,
    },
    {
      key: 'evidence',
      label: 'Evidence Coverage Score',
      subtitle: 'Verified/filing backing & primary depth (0–100 · higher is better)',
      getVal: (it) => it.evidenceCoverageScore,
      toPct: (v) => clamp(v, 0, 100),
      format: (v) => `${roundTo(v, 1)}/100`,
    },
    {
      key: 'skepticism',
      label: "Devil's Advocate Skepticism",
      subtitle: 'Adversarial bear-case intensity (0–100 · lower indicates fewer fatal risks)',
      getVal: (it) => it.skepticismScore,
      toPct: (v) => clamp(v, 0, 100),
      format: (v) => `${Math.round(v)}/100`,
    },
  ];

  const visibleMetrics =
    activeMetric === 'all'
      ? metricDefs
      : metricDefs.filter((m) => m.key === activeMetric);

  const svgW = 720;
  const labelW = 195;
  const valW = 78;
  const barMaxW = svgW - labelW - valW - 16;
  const barH = 16;
  const barGap = 5;
  const groupPad = 24;
  const groupH = items.length * (barH + barGap) + groupPad;
  const svgH = visibleMetrics.length * groupH + 12;

  return (
    <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-medium">
            Visual Cross-Thesis Benchmark · Zero Synthetic Placeholders
          </div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[#0F172A] mt-0.5">
            Mandate Fit, Expected MOIC, Evidence Coverage &amp; Devil&apos;s Advocate Skepticism
          </h3>
          {loadingV5 && (
            <div className="font-mono text-[10px] text-[#64748B] mt-0.5">
              Hydrating V5 Mandate Fit &amp; Devil&apos;s Advocate scores from thesis documents...
            </div>
          )}
        </div>

        {/* Metric Focus Filter */}
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'all', label: 'All 4' },
              { id: 'mandate', label: 'Mandate Fit' },
              { id: 'moic', label: 'MOIC' },
              { id: 'evidence', label: 'Evidence' },
              { id: 'skepticism', label: 'Skepticism' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={activeMetric === m.id}
              onClick={() => setActiveMetric(m.id)}
              className={`px-2.5 py-1 rounded-lg font-mono text-[10.5px] border interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                activeMetric === m.id
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] font-semibold shadow-sm'
                  : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#0F172A]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Thesis Legend */}
      <div className="flex flex-wrap items-center gap-3">
        {items.map((it, idx) => (
          <button
            key={it.thesisId}
            type="button"
            onClick={() => onOpenThesis?.(it.thesisId)}
            className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#1D4ED8]/40 hover:bg-white text-xs interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40"
          >
            <span
              className="h-2.5 w-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: THESIS_SERIES_COLORS[idx % THESIS_SERIES_COLORS.length] }}
            />
            <span className="font-semibold text-[#0F172A]">{it.label}</span>
            <span className="font-mono text-[10px] text-[#64748B]">{it.geography}</span>
          </button>
        ))}
      </div>

      {/* Grouped Horizontal SVG Bar Chart */}
      <div
        ref={comparisonBarsRef}
        className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 overflow-hidden"
      >
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label={`Grouped bar chart comparing ${items.length} theses across Mandate Fit, Expected MOIC, Evidence Coverage, and Devil's Advocate Skepticism`}
        >
          <title>Cross-Thesis Visual Comparison Bar Chart</title>
          {visibleMetrics.map((metric, mIdx) => {
            const topY = 8 + mIdx * groupH;
            return (
              <g key={metric.key}>
                {mIdx > 0 && (
                  <line
                    x1={8}
                    y1={topY - 8}
                    x2={svgW - 8}
                    y2={topY - 8}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                )}
                <text
                  x={10}
                  y={topY + 11}
                  className="font-sans font-bold fill-[#0F172A]"
                  fontSize={11.5}
                >
                  {metric.label}
                </text>
                <text
                  x={labelW}
                  y={topY + 11}
                  className="font-mono fill-[#64748B]"
                  fontSize={9}
                >
                  {metric.subtitle}
                </text>

                {items.map((it, iIdx) => {
                  const y = topY + 20 + iIdx * (barH + barGap);
                  const val = metric.getVal(it);
                  const color = THESIS_SERIES_COLORS[iIdx % THESIS_SERIES_COLORS.length];

                  return (
                    <g key={`${metric.key}-${it.thesisId}`} data-motion-bar>
                      <text
                        x={16}
                        y={y + 12}
                        className="font-sans fill-[#334155]"
                        fontSize={10}
                      >
                        {it.label.length > 24 ? `${it.label.slice(0, 23)}…` : it.label}
                      </text>

                      {/* Background track */}
                      <rect
                        x={labelW}
                        y={y + 1}
                        width={barMaxW}
                        height={barH - 2}
                        rx={3.5}
                        fill="#E2E8F0"
                        fillOpacity={0.65}
                      />

                      {val === null ? (
                        <>
                          <rect
                            x={labelW}
                            y={y + 1}
                            width={barMaxW}
                            height={barH - 2}
                            rx={3.5}
                            fill="#FFFFFF"
                            stroke="#CBD5E1"
                            strokeWidth={1}
                            strokeDasharray="3 3"
                          />
                          <text
                            x={labelW + 8}
                            y={y + 11.5}
                            className="font-mono fill-[#64748B]"
                            fontSize={9}
                          >
                            Not evaluated on this thesis
                          </text>
                          <text
                            x={svgW - 10}
                            y={y + 12}
                            textAnchor="end"
                            className="font-mono font-semibold fill-[#B45309]"
                            fontSize={10}
                          >
                            unknown
                          </text>
                        </>
                      ) : (
                        <>
                          <rect
                            x={labelW}
                            y={y + 1}
                            width={Math.max(4, (metric.toPct(val) / 100) * barMaxW)}
                            height={barH - 2}
                            rx={3.5}
                            fill={color}
                          >
                            <title>{`${it.label} — ${metric.label}: ${metric.format(val)}`}</title>
                          </rect>
                          <text
                            x={svgW - 10}
                            y={y + 12}
                            textAnchor="end"
                            className="font-mono font-bold fill-[#0F172A]"
                            fontSize={10.5}
                          >
                            {metric.format(val)}
                          </text>
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
