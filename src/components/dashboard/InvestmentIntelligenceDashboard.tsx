'use client';

import { animateNumberCounter } from '@/lib/gsap';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  DashboardAttentionItem,
  DashboardConvictionTimelineEntry,
  DashboardDrilldownTarget,
  DashboardIntelligenceResponse,
  DashboardKpiMetric,
  DashboardPortfolioRow,
  DashboardSignalItem,
  DashboardTimeRange,
} from '@/lib/modules/dashboardIntelligence';
import {
  BklitAreaChart,
  type BklitChartMarker,
  type BklitChartPoint,
  type BklitChartSeries,
} from '@/components/charts/BklitAreaChart';
import { useAnimeStaggerReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';
import { HoverTooltip, SkeletonBlock } from '@/components/ui/DesignPrimitives';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';

export interface InvestmentIntelligenceDashboardProps {
  orgId?: string;
  isSauceActive?: boolean;
  refreshSignal?: number;
  onDrilldown: (target: DashboardDrilldownTarget) => void;
  onStartNewThesis: () => void;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  isCloningRef?: boolean;
}

const TIME_RANGES: Array<{ value: DashboardTimeRange; label: string }> = [
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: '6m', label: '6M' },
  { value: '1y', label: '1Y' },
  { value: 'all', label: 'All' },
];

const VALID_TIME_RANGE_SET = new Set<DashboardTimeRange>(['30d', '90d', '6m', '1y', 'all']);

type SignalTierFilter = 'all' | 'analyst_verified' | 'primary_document' | 'public_proxy';
type PortfolioFilter = 'all' | 'pinned' | 'attention' | 'strengthening' | 'weakening';
type PortfolioSort =
  | 'pinned_first'
  | 'attention'
  | 'conviction'
  | 'pipeline'
  | 'freshness'
  | 'updated';

const TREND_SERIES: BklitChartSeries[] = [
  {
    key: 'conviction',
    label: 'Measured Thesis Score',
    color: '#254EDB',
    fillOpacity: 0.22,
    strokeWidth: 2.25,
    formatValue: (v) => `${Math.round(v)} / 100`,
  },
  {
    key: 'evidence',
    label: 'Evidence Quality',
    color: '#157363',
    fillOpacity: 0.14,
    strokeWidth: 2,
    formatValue: (v) => `${Math.round(v)} / 100`,
  },
];

const SCORE_BENCHMARK_REF_LINE = {
  value: 75,
  label: 'Target Score Bar (75)',
  color: '#157363',
};

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = isoMatch[1];
    const month = MONTH_SHORT[Math.max(0, Math.min(11, Number(isoMatch[2]) - 1))];
    const day = Number(isoMatch[3]);
    return `${day} ${month} ${year}`;
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return trimmed;
  const d = new Date(ms);
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

function formatUpdatedTimestamp(raw?: string | null): string {
  if (!raw) return 'Just now';
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) return raw;
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(ms));
  } catch {
    return formatShortDate(raw);
  }
}

function kpiStatusDotColor(status: DashboardKpiMetric['status']): string {
  switch (status) {
    case 'healthy':
      return '#157363';
    case 'attention':
      return '#A15C07';
    case 'risk':
      return '#BE123C';
    case 'neutral':
    case 'insufficient_data':
    default:
      return '#A6A096';
  }
}

/** Counts a KPI up to its value once (respects reduced motion via the shared helper). */
function KpiCountUp({ display }: { display: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const m = display.match(/^(\D*)(\d+(?:\.\d+)?)(.*)$/);
    if (!m || !ref.current) return;
    const decimals = (m[2].split('.')[1] ?? '').length;
    return animateNumberCounter(
      ref.current,
      Number(m[2]),
      (v) => `${m[1]}${decimals ? v.toFixed(decimals) : Math.round(v)}${m[3]}`,
      0.8
    );
  }, [display]);
  return <span ref={ref}>{display}</span>;
}

const SEGMENT_COLORS: Record<string, string> = { fresh: '#157363', aging: '#B7791F', stale: '#BE123C' };

/** Real-count segmented bar that grows in from the left on mount. */
function KpiSegmentBar({ segments }: { segments: NonNullable<DashboardKpiMetric['segments']> }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const total = segments.reduce((a, x) => a + x.value, 0);
  if (total <= 0) return null;
  return (
    <div
      className="h-1.5 w-full shrink-0 rounded-full bg-[#EFECE4] overflow-hidden flex"
      role="img"
      aria-label={segments.map((x) => `${x.label}: ${x.value}`).join(', ')}
    >
      {segments
        .filter((x) => x.value > 0)
        .map((x, i) => (
          <div
            key={x.key}
            className="h-full origin-left motion-reduce:transition-none"
            style={{
              width: `${(x.value / total) * 100}%`,
              backgroundColor: SEGMENT_COLORS[x.key],
              transform: on ? 'scaleX(1)' : 'scaleX(0)',
              transition: `transform 700ms cubic-bezier(0.22,1,0.36,1) ${i * 90}ms`,
            }}
          />
        ))}
    </div>
  );
}

/** Grows its children in from the left once on mount (transform only; instant under reduced motion). */
function GrowX({ children, delayMs = 0 }: { children: React.ReactNode; delayMs?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      className="flex h-full w-full origin-left motion-reduce:!transition-none"
      style={{
        transform: on ? 'scaleX(1)' : 'scaleX(0)',
        transition: `transform 800ms cubic-bezier(0.22,1,0.36,1) ${delayMs}ms`,
      }}
    >
      {children}
    </div>
  );
}

function kpiDeltaTone(kpi: DashboardKpiMetric): string {
  if (kpi.delta === null) return '';
  if (kpi.delta === 0) {
    return 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]';
  }
  if (kpi.key === 'thesis_changes') {
    return kpi.delta > 0
      ? 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]'
      : 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]';
  }
  return kpi.delta > 0
    ? 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]'
    : 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]';
}

function markerColorForKind(
  kind: DashboardIntelligenceResponse['trends']['markers'][number]['kind']
): string {
  if (kind === 'supporting') return '#157363';
  if (kind === 'challenging') return '#BE123C';
  return '#254EDB';
}

function markerBadgeForKind(
  kind: DashboardIntelligenceResponse['trends']['markers'][number]['kind']
): string {
  if (kind === 'supporting') return 'SUP';
  if (kind === 'challenging') return 'RISK';
  if (kind === 'catalyst') return 'CAT';
  return 'REV';
}

function momentumBadgeStyle(
  state: DashboardIntelligenceResponse['trends']['marketMomentum']['state']
): string {
  switch (state) {
    case 'accelerating':
      return 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]';
    case 'slowing':
      return 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]';
    case 'mixed':
      return 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]';
    case 'stable':
      return 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]';
    case 'insufficient_data':
    default:
      return 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]';
  }
}

function discoveryDirectionMeta(
  direction: DashboardIntelligenceResponse['trends']['startupDiscoveryMomentum']['direction']
): { label: string; cls: string } {
  switch (direction) {
    case 'expanding':
      return {
        label: 'Expanding',
        cls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]',
      };
    case 'contracting':
      return {
        label: 'Contracting',
        cls: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]',
      };
    case 'steady':
      return {
        label: 'Steady',
        cls: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
      };
    case 'insufficient_data':
    default:
      return {
        label: 'Insufficient Data',
        cls: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]',
      };
  }
}

function validationNetMeta(
  net: DashboardIntelligenceResponse['trends']['validationVsInvalidation']['netSignal']
): { label: string; cls: string } {
  switch (net) {
    case 'strengthening':
      return {
        label: 'Strengthening',
        cls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]',
      };
    case 'weakening':
      return {
        label: 'Weakening',
        cls: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]',
      };
    case 'balanced':
      return {
        label: 'Balanced',
        cls: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]',
      };
    case 'insufficient_data':
    default:
      return {
        label: 'Insufficient Data',
        cls: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]',
      };
  }
}

function severityBadgeMeta(severity: DashboardAttentionItem['severity']): {
  label: string;
  cls: string;
  borderCls: string;
} {
  if (severity === 'critical') {
    return {
      label: 'CRITICAL',
      cls: 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]',
      borderCls: 'border-l-2 border-l-[#BE123C]/75',
    };
  }
  if (severity === 'high') {
    return {
      label: 'HIGH',
      cls: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]',
      borderCls: 'border-l-2 border-l-[#C97B18]/75',
    };
  }
  return {
    label: 'ACTION',
    cls: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
    borderCls: 'border-l-2 border-l-[#254EDB]/75',
  };
}

function convictionTierBadgeMeta(tier: DashboardConvictionTimelineEntry['conviction']): {
  pillCls: string;
  dotCls: string;
} {
  if (tier === 'High') {
    return {
      pillCls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]',
      dotCls: 'bg-[#157363]',
    };
  }
  if (tier === 'Medium') {
    return {
      pillCls: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
      dotCls: 'bg-[#254EDB]',
    };
  }
  return {
    pillCls: 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]',
    dotCls: 'bg-[#A15C07]',
  };
}

function signalRailDotClass(tier: DashboardSignalItem['verificationTier']): string {
  switch (tier) {
    case 'analyst_verified':
      return 'bg-[#157363] ring-[#157363]/20';
    case 'primary_document':
      return 'bg-[#254EDB] ring-[#254EDB]/20';
    case 'public_proxy':
      return 'bg-[#8A847A] ring-[#8A847A]/20';
    case 'unverified':
    default:
      return 'bg-[#CBC5B9] ring-[#CBC5B9]/30';
  }
}

function entityTypeLabel(t: DashboardAttentionItem['entityType']): string {
  if (t === 'thesis') return 'Thesis';
  if (t === 'deal') return 'Deal';
  return 'Company';
}

function verificationTierMeta(tier: DashboardSignalItem['verificationTier']): {
  label: string;
  cls: string;
} {
  switch (tier) {
    case 'analyst_verified':
      return {
        label: 'Analyst Verified',
        cls: 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]',
      };
    case 'primary_document':
      return {
        label: 'Primary Document',
        cls: 'bg-[#EEF2FF] text-[#254EDB] border-[#D6E0FF]',
      };
    case 'public_proxy':
      return {
        label: 'Public Proxy',
        cls: 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]',
      };
    case 'unverified':
    default:
      return {
        label: 'Unverified',
        cls: 'bg-[#FAF8F3] text-[#7D786F] border-[#E6E1D6]',
      };
  }
}

function directionBadgeStyle(direction: DashboardPortfolioRow['direction']): string {
  switch (direction) {
    case 'Strengthening':
      return 'bg-[#EDF7F4] text-[#157363] border-[#CBE8DF]';
    case 'Weakening':
      return 'bg-[#FDF2F4] text-[#BE123C] border-[#F8CFD7]';
    case 'Under Review':
      return 'bg-[#FEF6E7] text-[#A15C07] border-[#F6DFB1]';
    case 'Stable':
    default:
      return 'bg-[#F4F1EA] text-[#5F5B53] border-[#E6E1D6]';
  }
}

function formatVerdictMeta(verdict: string): { label: string; cls: string } {
  const norm = (verdict || '').toLowerCase();
  if (norm.includes('not_investable') || norm.includes('do_not_invest')) {
    return {
      label: 'Do Not Invest',
      cls: 'text-[#BE123C]',
    };
  }
  if (norm.includes('conditional') || norm.includes('selective')) {
    return {
      label: 'Conditional',
      cls: 'text-[#A15C07]',
    };
  }
  if (norm.includes('investable') || norm.includes('high')) {
    return {
      label: 'Investable',
      cls: 'text-[#157363]',
    };
  }
  if (norm.includes('monitor')) {
    return {
      label: 'Monitor Only',
      cls: 'text-[#254EDB]',
    };
  }
  return {
    label: verdict ? verdict.replace(/_/g, ' ') : 'Evaluated',
    cls: 'text-[#66625A]',
  };
}

function loadSessionFilters(orgKey: string): {
  range: DashboardTimeRange;
  thesisId: string | null;
} {
  if (typeof window === 'undefined') {
    return { range: '90d', thesisId: null };
  }
  try {
    const raw = window.sessionStorage.getItem(`thesisradar:dash-filters:${orgKey}`);
    if (!raw) return { range: '90d', thesisId: null };
    const parsed = JSON.parse(raw) as { range?: string; thesisId?: string | null };
    const parsedRange =
      typeof parsed.range === 'string' &&
      VALID_TIME_RANGE_SET.has(parsed.range as DashboardTimeRange)
        ? (parsed.range as DashboardTimeRange)
        : '90d';
    const parsedThesisId =
      typeof parsed.thesisId === 'string' && parsed.thesisId.trim().length > 0
        ? parsed.thesisId.trim()
        : null;
    return { range: parsedRange, thesisId: parsedThesisId };
  } catch {
    return { range: '90d', thesisId: null };
  }
}

function saveSessionFilters(
  orgKey: string,
  range: DashboardTimeRange,
  thesisId: string | null
) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `thesisradar:dash-filters:${orgKey}`,
      JSON.stringify({ range, thesisId })
    );
  } catch {
    // sessionStorage unavailable
  }
}

function loadPinnedIds(orgKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`thesisradar:pinned:${orgKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
  } catch {
    return [];
  }
}

function savePinnedIds(orgKey: string, ids: string[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`thesisradar:pinned:${orgKey}`, JSON.stringify(ids));
  } catch {
    // localStorage unavailable
  }
}

function ConvictionTimelineStrip({
  entries,
  showThesisTitle,
  compact = false,
  onLogReview,
  onOpenThesis,
}: {
  entries: DashboardConvictionTimelineEntry[];
  showThesisTitle: boolean;
  compact?: boolean;
  onLogReview: () => void;
  onOpenThesis: (thesisId: string) => void;
}) {
  if (entries.length === 0) return null;

  return (
    <div
      className={`rounded-2xl border border-[#E6E1D6]/90 ${
        compact ? 'espresso-card px-4 sm:px-5 py-3.5' : 'bg-[#FAF8F3] px-4 py-3.5'
      } space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#66625A]">
            Logged Conviction Reviews (Categorical)
          </span>
          <span className="font-mono text-[10px] text-[#7D786F] tabular-nums">
            {entries.length} review{entries.length === 1 ? '' : 's'}
          </span>
        </div>
        <button
          type="button"
          onClick={onLogReview}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#254EDB] hover:text-[#1D40B8] transition shrink-0"
        >
          <span>Log Review in Thesis Tracker</span>
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>

      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
        {entries.map((entry, idx) => {
          const tierStyle = convictionTierBadgeMeta(entry.conviction);
          return (
            <div
              key={`${entry.date}-${entry.thesisId}-${idx}`}
              title={entry.note ? `${entry.thesisTitle}: ${entry.note}` : entry.thesisTitle}
              className="shrink-0 min-w-[210px] max-w-[270px] rounded-xl bg-white border border-[#E6E1D6]/90 hover:border-[#D5CEC0] px-3 py-2.5 transition-colors flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[#7D786F] tabular-nums">
                  {formatShortDate(entry.date)}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold shrink-0 ${tierStyle.pillCls}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${tierStyle.dotCls}`}
                    aria-hidden="true"
                  />
                  <span>{entry.conviction}</span>
                </span>
              </div>

              {showThesisTitle && (
                <button
                  type="button"
                  onClick={() => onOpenThesis(entry.thesisId)}
                  className="text-left text-[11px] font-semibold text-[#1C1B18] hover:text-[#254EDB] truncate transition"
                >
                  {entry.thesisTitle}
                </button>
              )}

              {entry.note && (
                <p className="text-[11px] text-[#4F4C45] leading-snug line-clamp-2">
                  {entry.note}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DashboardLoadingSkeleton() {
  return (
    <div
      className="space-y-7"
      aria-busy="true"
      aria-label="Loading investment intelligence dashboard"
    >
      {/* Command Bar Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-[#E6E1D6]/90">
        <div className="space-y-1.5">
          <SkeletonBlock className="h-3 w-48" />
          <SkeletonBlock className="h-7 w-64" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SkeletonBlock className="h-8 w-44" />
          <SkeletonBlock className="h-8 w-52" />
        </div>
      </div>

      {/* 5-Card KPI Strip Skeleton (Reserved min-h-[124px] for zero CLS) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="min-h-[124px] espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-3.5 w-3.5 rounded-full" />
            </div>
            <SkeletonBlock className="h-8 w-16" />
            <SkeletonBlock className="h-3 w-full" />
          </div>
        ))}
      </div>

      {/* Section 02 Trends Skeleton — Genuine Chart-Shaped Loading Skeleton + Reserved Indicator Cards */}
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <SkeletonBlock className="h-3.5 w-48" />
          <SkeletonBlock className="h-3.5 w-32" />
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-8 flex flex-col gap-3.5 min-w-0">
            <BklitAreaChart
              eyebrow="MEASURED SCORE & EVIDENCE TRAJECTORY"
              title="Loading verified thesis trajectory..."
              subtitle="Persisted mandate/quality composite scores & evidence quality (0–100 scale)"
              status="loading"
              loadingLabel="Loading verified thesis intelligence..."
              data={[]}
              series={TREND_SERIES}
              height={240}
              allowSeriesToggle={false}
              sourceNote="Aggregating persisted thesis versions, conviction reviews, and dated evidence..."
            />
            <div className="min-h-[82px] rounded-2xl bg-[#FAF8F3] border border-[#E6E1D6]/90 px-4 py-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-3 w-28" />
                <SkeletonBlock className="h-3 w-20" />
              </div>
              <SkeletonBlock className="h-3.5 w-11/12" />
              <SkeletonBlock className="h-3.5 w-3/4" />
            </div>
          </div>
          <div className="xl:col-span-4 flex flex-col gap-3.5 min-w-0">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="min-h-[126px] espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 flex-1 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <SkeletonBlock className="h-3 w-36" />
                  <SkeletonBlock className="h-5 w-20" />
                </div>
                <SkeletonBlock className="h-6 w-full" />
                <SkeletonBlock className="h-3 w-5/6" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 03–05 Reserved-Height Skeleton */}
      <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 space-y-3 min-h-[140px]">
        <SkeletonBlock className="h-4 w-44" />
        <SkeletonBlock className="h-12 w-full" />
        <SkeletonBlock className="h-12 w-full" />
      </div>
    </div>
  );
}

export function InvestmentIntelligenceDashboard({
  orgId,
  isSauceActive = false,
  refreshSignal = 0,
  onDrilldown,
  onStartNewThesis,
  onOpenThesis,
  onCloneReference,
  isCloningRef = false,
}: InvestmentIntelligenceDashboardProps) {
  const initialOrgKey = orgId || 'default';
  const [range, setRange] = useState<DashboardTimeRange>('90d');
  const [selectedThesisId, setSelectedThesisId] = useState<string | null>(null);
  const [filtersHydratedForKey, setFiltersHydratedForKey] = useState<string | null>(null);

  const [data, setData] = useState<DashboardIntelligenceResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState<number>(0);

  // Explicit single-shot confirmation feedback states (Refresh + Pin/Star)
  const [refreshConfirmNonce, setRefreshConfirmNonce] = useState<number>(0);
  const [showRefreshConfirm, setShowRefreshConfirm] = useState<boolean>(false);
  const [pinFeedback, setPinFeedback] = useState<{
    action: 'pinned' | 'unpinned';
    label: string;
    nonce: number;
  } | null>(null);

  // Local UI state for Sections 03–05
  const [showAllAttention, setShowAllAttention] = useState<boolean>(false);
  const [signalTierFilter, setSignalTierFilter] = useState<SignalTierFilter>('all');
  const [showAllSignals, setShowAllSignals] = useState<boolean>(false);
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>('all');
  const [portfolioSort, setPortfolioSort] = useState<PortfolioSort>('pinned_first');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const kpiGridRef = useRef<HTMLDivElement | null>(null);
  const refreshConfirmRef = useRef<HTMLSpanElement | null>(null);
  const pinConfirmRef = useRef<HTMLSpanElement | null>(null);
  const hasLoadedOnceRef = useRef<boolean>(false);
  const forceNextRefreshRef = useRef<boolean>(false);
  const manualRefreshRequestedRef = useRef<boolean>(false);
  const refreshConfirmTimerRef = useRef<number | null>(null);
  const pinConfirmTimerRef = useRef<number | null>(null);
  const effectiveOrgKey = orgId || data?.orgId || 'default';
  const effectiveOrgKeyRef = useRef<string>(effectiveOrgKey);
  effectiveOrgKeyRef.current = effectiveOrgKey;

  const isUpdating = isRefreshing || (loading && Boolean(data));

  // Clear confirmation timers cleanly on unmount
  useEffect(() => {
    return () => {
      if (refreshConfirmTimerRef.current !== null) {
        window.clearTimeout(refreshConfirmTimerRef.current);
      }
      if (pinConfirmTimerRef.current !== null) {
        window.clearTimeout(pinConfirmTimerRef.current);
      }
    };
  }, []);

  // Hydrate sessionStorage filters once per org key
  useEffect(() => {
    const key = initialOrgKey;
    if (filtersHydratedForKey === key) return;
    const saved = loadSessionFilters(key);
    setRange(saved.range);
    setSelectedThesisId(saved.thesisId);
    setFiltersHydratedForKey(key);
  }, [filtersHydratedForKey, initialOrgKey]);

  // Hydrate pinned thesis IDs from localStorage keyed by tenant orgId
  useEffect(() => {
    setPinnedIds(loadPinnedIds(effectiveOrgKey));
  }, [effectiveOrgKey]);

  const handleRangeChange = useCallback(
    (nextRange: DashboardTimeRange) => {
      setRange(nextRange);
      saveSessionFilters(effectiveOrgKey, nextRange, selectedThesisId);
    },
    [effectiveOrgKey, selectedThesisId]
  );

  const handleThesisScopeChange = useCallback(
    (nextThesisId: string | null) => {
      setSelectedThesisId(nextThesisId);
      saveSessionFilters(effectiveOrgKey, range, nextThesisId);
    },
    [effectiveOrgKey, range]
  );

  // Explicit Refresh button handler (bypasses server TTL cache via ?refresh=1, anti-double-click)
  const handleManualRefresh = useCallback(() => {
    if (isRefreshing || (loading && Boolean(data))) return;
    forceNextRefreshRef.current = true;
    manualRefreshRequestedRef.current = true;
    setShowRefreshConfirm(false);
    if (refreshConfirmTimerRef.current !== null) {
      window.clearTimeout(refreshConfirmTimerRef.current);
      refreshConfirmTimerRef.current = null;
    }
    setManualRefreshNonce((n) => n + 1);
  }, [data, isRefreshing, loading]);

  const togglePinThesis = useCallback(
    (id: string) => {
      const exists = pinnedIds.includes(id);
      const next = exists ? pinnedIds.filter((x) => x !== id) : [id, ...pinnedIds];
      setPinnedIds(next);
      savePinnedIds(effectiveOrgKey, next);

      if (pinConfirmTimerRef.current !== null) {
        window.clearTimeout(pinConfirmTimerRef.current);
      }
      setPinFeedback((prev) => ({
        action: exists ? 'unpinned' : 'pinned',
        label: exists ? 'Unpinned' : 'Pinned',
        nonce: (prev?.nonce ?? 0) + 1,
      }));
      pinConfirmTimerRef.current = window.setTimeout(() => {
        setPinFeedback(null);
        pinConfirmTimerRef.current = null;
      }, 2400);
    },
    [effectiveOrgKey, pinnedIds]
  );

  // Re-fetch on auth / org switch events
  useEffect(() => {
    const onAuthChanged = () => {
      forceNextRefreshRef.current = true;
      setManualRefreshNonce((n) => n + 1);
    };
    window.addEventListener('thesisradar-auth-changed', onAuthChanged);
    return () => window.removeEventListener('thesisradar-auth-changed', onAuthChanged);
  }, []);

  // Fetch authoritative Investment Intelligence payload
  useEffect(() => {
    if (filtersHydratedForKey === null) return;

    const controller = new AbortController();
    let cancelled = false;
    const shouldBypassCache = forceNextRefreshRef.current;
    const wasManualRefresh = manualRefreshRequestedRef.current;
    forceNextRefreshRef.current = false;
    manualRefreshRequestedRef.current = false;

    async function fetchIntelligence() {
      if (hasLoadedOnceRef.current) {
        setIsRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({ range });
        if (selectedThesisId) {
          params.set('thesisId', selectedThesisId);
        }
        if (shouldBypassCache) {
          params.set('refresh', '1');
        }
        const res = await fetch(`/api/dashboard/intelligence?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!res.ok) {
          let message = `Unable to load investment intelligence (HTTP ${res.status}).`;
          try {
            const errJson = (await res.json()) as { error?: string };
            if (errJson?.error) message = errJson.error;
          } catch {
            // Non-JSON response
          }
          if (!cancelled) setError(message);
          return;
        }
        const payload = (await res.json()) as DashboardIntelligenceResponse;
        if (cancelled) return;

        hasLoadedOnceRef.current = true;
        setData(payload);

        if (wasManualRefresh) {
          setShowRefreshConfirm(true);
          setRefreshConfirmNonce((n) => n + 1);
          if (refreshConfirmTimerRef.current !== null) {
            window.clearTimeout(refreshConfirmTimerRef.current);
          }
          refreshConfirmTimerRef.current = window.setTimeout(() => {
            setShowRefreshConfirm(false);
            refreshConfirmTimerRef.current = null;
          }, 2600);
        }

        // Clear stale selectedThesisId if it no longer exists in availableTheses
        if (
          selectedThesisId &&
          !payload.availableTheses.some((t) => t.id === selectedThesisId)
        ) {
          setSelectedThesisId(null);
          saveSessionFilters(payload.orgId || effectiveOrgKeyRef.current, range, null);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Network error loading investment intelligence.'
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    void fetchIntelligence();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    filtersHydratedForKey,
    manualRefreshNonce,
    range,
    refreshSignal,
    selectedThesisId,
  ]);

  // Restrained Anime.js stagger reveal on KPI cards ONCE on initial load (never re-bouncing on filter changes)
  useAnimeStaggerReveal(kpiGridRef, '[data-motion-kpi]', [Boolean(data), data?.orgId], {
    y: 6,
    staggerMs: 40,
    disabled: !data,
  });

  // Single-shot crisp confirmation pills via Anime.js (Refresh + Pin/Unpin)
  useAnimeStateConfirm(refreshConfirmRef, refreshConfirmNonce > 0 ? refreshConfirmNonce : null);
  useAnimeStateConfirm(pinConfirmRef, pinFeedback?.nonce ?? null);

  // Build BklitAreaChart data + markers strictly from real persisted trend points
  // Pass categorical conviction tiers via sublabel so they appear honestly in tooltips, never as fake numeric curves
  const chartPoints = useMemo<BklitChartPoint[]>(() => {
    if (!data?.trends.points) return [];
    return data.trends.points.map((pt) => ({
      label: pt.label,
      sublabel: pt.convictionTier ? `Conviction: ${pt.convictionTier}` : undefined,
      values: {
        conviction: pt.convictionScore,
        evidence: pt.evidenceStrengthScore,
      },
    }));
  }, [data?.trends.points]);

  const chartMarkers = useMemo<BklitChartMarker[]>(() => {
    const raw = data?.trends.markers ?? [];
    if (raw.length === 0) return [];
    const seenIndexForBadge = new Set<number>();
    const showBadges = raw.length <= 4;
    return raw.map((m) => {
      const assignBadge = showBadges && !seenIndexForBadge.has(m.index);
      if (assignBadge) seenIndexForBadge.add(m.index);
      return {
        index: m.index,
        title: m.title,
        description: m.description,
        color: markerColorForKind(m.kind),
        badge: assignBadge ? markerBadgeForKind(m.kind) : undefined,
      };
    });
  }, [data?.trends.markers]);

  // Signal counts & filtered list
  const signalCounts = useMemo(() => {
    const all = data?.recentSignals ?? [];
    return {
      all: all.length,
      analyst_verified: all.filter((s) => s.verificationTier === 'analyst_verified').length,
      primary_document: all.filter((s) => s.verificationTier === 'primary_document').length,
      public_proxy: all.filter((s) => s.verificationTier === 'public_proxy').length,
    };
  }, [data?.recentSignals]);

  const filteredSignals = useMemo(() => {
    const all = data?.recentSignals ?? [];
    if (signalTierFilter === 'all') return all;
    return all.filter((s) => s.verificationTier === signalTierFilter);
  }, [data?.recentSignals, signalTierFilter]);

  // Portfolio filtering & deterministic sorting (pinned rows float to top)
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const portfolioCounts = useMemo(() => {
    const rows = data?.portfolio ?? [];
    return {
      all: rows.length,
      pinned: rows.filter((r) => pinnedSet.has(r.id)).length,
      attention: rows.filter((r) => r.needsAttention).length,
      strengthening: rows.filter((r) => r.direction === 'Strengthening').length,
      weakening: rows.filter((r) => r.direction === 'Weakening').length,
    };
  }, [data?.portfolio, pinnedSet]);

  const visiblePortfolio = useMemo(() => {
    const rows = [...(data?.portfolio ?? [])];
    const filtered = rows.filter((row) => {
      if (portfolioFilter === 'pinned') return pinnedSet.has(row.id);
      if (portfolioFilter === 'attention') return row.needsAttention;
      if (portfolioFilter === 'strengthening') return row.direction === 'Strengthening';
      if (portfolioFilter === 'weakening') return row.direction === 'Weakening';
      return true;
    });

    const tsOf = (raw: string) => {
      const ms = Date.parse(raw);
      return Number.isFinite(ms) ? ms : 0;
    };

    filtered.sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) ? 1 : 0;

      if (portfolioSort === 'pinned_first') {
        return (
          bPinned - aPinned ||
          Number(b.needsAttention) - Number(a.needsAttention) ||
          Number(a.isReferenceCase) - Number(b.isReferenceCase) ||
          tsOf(b.lastUpdated) - tsOf(a.lastUpdated)
        );
      }
      if (portfolioSort === 'attention') {
        return (
          Number(b.needsAttention) - Number(a.needsAttention) ||
          bPinned - aPinned ||
          (b.direction === 'Weakening' ? 1 : 0) - (a.direction === 'Weakening' ? 1 : 0) ||
          tsOf(b.lastUpdated) - tsOf(a.lastUpdated)
        );
      }
      if (portfolioSort === 'conviction') {
        return (
          (b.convictionScore ?? -1) - (a.convictionScore ?? -1) ||
          bPinned - aPinned ||
          tsOf(b.lastUpdated) - tsOf(a.lastUpdated)
        );
      }
      if (portfolioSort === 'pipeline') {
        return (
          b.qualifiedCompaniesCount - a.qualifiedCompaniesCount ||
          bPinned - aPinned ||
          tsOf(b.lastUpdated) - tsOf(a.lastUpdated)
        );
      }
      if (portfolioSort === 'freshness') {
        return (
          (b.evidenceFreshnessPct ?? -1) - (a.evidenceFreshnessPct ?? -1) ||
          a.staleEvidenceCount - b.staleEvidenceCount ||
          bPinned - aPinned
        );
      }
      // 'updated'
      return tsOf(b.lastUpdated) - tsOf(a.lastUpdated) || bPinned - aPinned;
    });

    return filtered;
  }, [data?.portfolio, pinnedSet, portfolioFilter, portfolioSort]);

  if (loading && !data) {
    return <DashboardLoadingSkeleton />;
  }

  if (error && !data) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-[#F8CFD7] bg-[#FDF2F4] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle className="h-4 w-4 text-[#BE123C] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-semibold text-[#9F1239]">
              Failed to load Investment Intelligence Dashboard
            </div>
            <p className="text-xs text-[#881337]">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={isUpdating}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-medium shrink-0 interactive-press disabled:opacity-60"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const visibleAttention = showAllAttention
    ? data.attentionQueue
    : data.attentionQueue.slice(0, 5);
  const visibleSignals = showAllSignals
    ? filteredSignals
    : filteredSignals.slice(0, 6);

  const valSummary = data.trends.validationVsInvalidation;
  const valTotal =
    valSummary.supportingCount + valSummary.challengingCount + valSummary.inconclusiveCount;
  const valSupPct = valTotal > 0 ? (valSummary.supportingCount / valTotal) * 100 : 0;
  const valChalPct = valTotal > 0 ? (valSummary.challengingCount / valTotal) * 100 : 0;
  const valIncPct = valTotal > 0 ? (valSummary.inconclusiveCount / valTotal) * 100 : 0;
  const discoveryMeta = discoveryDirectionMeta(data.trends.startupDiscoveryMomentum.direction);
  const netValMeta = validationNetMeta(valSummary.netSignal);
  const defaultTrackerThesisId = selectedThesisId ?? data.availableTheses[0]?.id;
  const convictionTimeline = data.trends.convictionTimeline ?? [];
  const hasNumericSeries = data.trends.hasNumericTrendSeries && chartPoints.length >= 2;

  return (
    <div className="space-y-7">
      {/* Inline non-blocking dismissible error banner when refresh fails while existing data remains visible */}
      {error && data && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F8CFD7] bg-[#FDF2F4] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="inline-flex items-center gap-2 text-[#9F1239] font-medium min-w-0">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#BE123C]" />
            <span className="truncate">{error}</span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isUpdating}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#F8CFD7] text-[#9F1239] font-medium hover:bg-[#FCE4E8] interactive-press disabled:opacity-60"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Dismiss error alert"
              className="inline-flex items-center justify-center p-1 rounded-md text-[#9F1239]/80 hover:text-[#9F1239] hover:bg-[#FCE4E8] transition"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* COMMAND BAR (Compact, single row on desktop) */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-[#E6E1D6]/90">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7D786F]">
              INVESTMENT INTELLIGENCE OVERVIEW
            </span>
            {data.usingReferenceBenchmarkContext && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF6E7] border border-[#F6DFB1] text-[10.5px] font-medium text-[#A15C07]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#A15C07]" aria-hidden="true" />
                <span>Benchmark Preview · 0 private theses</span>
              </span>
            )}
            {isUpdating && (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EEF2FF] border border-[#D6E0FF] font-mono text-[10px] font-medium text-[#254EDB]"
              >
                <Loader2
                  className="h-2.5 w-2.5 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
                <span>Updating view...</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-serif editorial-heading text-[24px] sm:text-[28px] leading-tight text-[#1C1B18] font-medium">
              Portfolio &amp; Thesis Command
            </h1>
            <div className="inline-flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#7D786F] tabular-nums">
              <span>Updated {formatUpdatedTimestamp(data.generatedAt)}</span>
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isUpdating}
                aria-label="Refresh dashboard intelligence"
                title="Bypass cache and refresh live dashboard data"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#E6E1D6] hover:bg-white text-[#66625A] hover:text-[#1C1B18] transition interactive-press disabled:opacity-55 disabled:pointer-events-none"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isUpdating ? 'animate-spin motion-reduce:animate-none text-[#254EDB]' : ''}`}
                />
                <span className="text-[10.5px] font-sans font-medium">
                  {isUpdating ? 'Refreshing' : 'Refresh'}
                </span>
              </button>
              {showRefreshConfirm && !isUpdating && (
                <span
                  ref={refreshConfirmRef}
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EDF7F4] border border-[#CBE8DF] font-sans text-[10.5px] font-medium text-[#157363]"
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>Refreshed</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right Controls: Scope Selector + Timeframe Group (+ Benchmark 1-click CTA when 0 private theses) */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data.usingReferenceBenchmarkContext && (
            <button
              type="button"
              onClick={onStartNewThesis}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-white transition interactive-press ${
                isSauceActive
                  ? 'bg-[#2B0D2C] hover:bg-[#3F1441]'
                  : 'bg-[#1F1E1B] hover:bg-[#2F2D28] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Start First Thesis</span>
            </button>
          )}

          {/* Fund-Level vs Individual Thesis Scope Selector */}
          <label className="inline-flex items-center h-8 rounded-lg bg-white border border-[#E6E1D6] hover:border-[#D5CEC0] px-2.5 transition">
            <span className="sr-only">Dashboard thesis scope</span>
            <select
              value={selectedThesisId ?? ''}
              onChange={(e) => handleThesisScopeChange(e.target.value || null)}
              aria-label="Dashboard scope selector"
              className="bg-transparent text-xs font-medium text-[#1C1B18] focus:outline-none max-w-[205px] sm:max-w-[235px] truncate pr-1"
            >
              <option value="">All Theses (Fund View)</option>
              {data.availableTheses.map((th) => (
                <option key={th.id} value={th.id}>
                  {th.title}
                  {th.isReferenceCase ? ' (Benchmark)' : ''}
                </option>
              ))}
            </select>
          </label>

          {/* Time Range Selector */}
          <div
            role="group"
            aria-label="Dashboard timeframe"
            className="inline-flex items-center h-8 p-0.5 rounded-lg bg-[#F2EFE8] border border-[#E6E1D6]"
          >
            {TIME_RANGES.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleRangeChange(opt.value)}
                  aria-pressed={active}
                  className={`h-7 px-2.5 rounded-md font-mono text-[11px] transition interactive-press ${
                    active
                      ? 'bg-white text-[#1C1B18] font-semibold shadow-[0_1px_2px_rgba(28,27,24,0.08)]'
                      : 'text-[#66625A] hover:text-[#1C1B18]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* SECTION 01 — TOP 5 INVESTMENT INTELLIGENCE KPI STRIP */}
      <section aria-label="Investment intelligence key metrics">
        <div
          ref={kpiGridRef}
          className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3.5"
        >
          {data.kpis.map((kpi) => {
            const dotColor = kpiStatusDotColor(kpi.status);
            const hasNumericValue = kpi.value !== null;
            return (
              <button
                key={kpi.key}
                type="button"
                data-motion-kpi
                onClick={() => onDrilldown(kpi.drilldown)}
                className="group min-h-[124px] text-left espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 card-lift flex flex-col justify-between gap-3 active:scale-[0.985] motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                      aria-hidden="true"
                    />
                    <span className="text-[12px] font-medium text-[#66625A] leading-snug truncate">
                      {kpi.label}
                    </span>
                  </span>

                  <HoverTooltip label={kpi.formulaTooltip}>
                    <span
                      title={kpi.formulaTooltip}
                      aria-label={`Calculation formula: ${kpi.formulaTooltip}`}
                      className="inline-flex items-center justify-center p-0.5 rounded text-[#9A948A] hover:text-[#4F4C45] shrink-0"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </span>
                  </HoverTooltip>
                </div>

                <div className="flex items-baseline justify-between gap-2 w-full">
                  <span
                    className={`font-serif text-[32px] sm:text-[34px] leading-none font-medium tabular-nums tracking-tight ${
                      hasNumericValue ? 'text-[#1C1B18]' : 'text-[#7D786F]'
                    }`}
                  >
                    {hasNumericValue ? <KpiCountUp display={kpi.displayValue} /> : 'N/A'}
                  </span>
                  <ArrowRight
                    className="h-3.5 w-3.5 text-[#8A847A] opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 group-focus-visible:opacity-100 transition shrink-0"
                    aria-hidden="true"
                  />
                </div>

                <div className="space-y-1.5 w-full">
                  {kpi.segments && <KpiSegmentBar segments={kpi.segments} />}
                  <div className="text-[11px] text-[#7D786F] leading-relaxed line-clamp-2">
                    {kpi.sublabel}
                  </div>
                  {kpi.delta !== null && kpi.deltaLabel && (
                    <div>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium tabular-nums ${kpiDeltaTone(kpi)}`}
                      >
                        {kpi.deltaLabel}
                      </span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* SECTION 02 — THESIS TRENDS (Main Visual Feature) */}
      <section aria-labelledby="dash-sec-trends" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
            <h2
              id="dash-sec-trends"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1C1B18]"
            >
              02 · Thesis Trends
            </h2>
            <span className="text-xs text-[#7D786F] truncate">{data.trends.scopeLabel}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#254EDB] hover:text-[#1D40B8] transition shrink-0"
          >
            <span>View in Thesis Tracker</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* Main Chart / Honest No Multi-Point Numeric Series Panel (8 cols) */}
          <div className="xl:col-span-8 flex flex-col gap-3.5 min-w-0">
            {hasNumericSeries ? (
              <>
                <BklitAreaChart
                  eyebrow="MEASURED SCORE & EVIDENCE TRAJECTORY"
                  title={data.trends.scopeLabel}
                  subtitle="Persisted mandate/quality composite scores & evidence quality (0–100 scale); categorical reviews shown in tooltips only"
                  data={chartPoints}
                  series={TREND_SERIES}
                  markers={chartMarkers}
                  referenceLine={SCORE_BENCHMARK_REF_LINE}
                  isUpdating={isUpdating}
                  height={240}
                  yAxisFormatter={(val) => (val > 100.5 ? '' : `${Math.round(val)}`)}
                  valueFormatter={(val) => `${Math.round(val)}/100`}
                  allowSeriesToggle={true}
                  sourceNote="Computed strictly from measured thesis scores & quality audits — categorical conviction tiers are never mapped to synthetic numbers."
                  ariaLabel={`Measured thesis score and evidence quality trend for ${data.trends.scopeLabel}`}
                />
                {convictionTimeline.length > 0 && (
                  <ConvictionTimelineStrip
                    entries={convictionTimeline}
                    showThesisTitle={!selectedThesisId}
                    compact={true}
                    onLogReview={() =>
                      onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
                    }
                    onOpenThesis={onOpenThesis}
                  />
                )}
              </>
            ) : (
              <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#7D786F]">
                        MEASURED SCORE &amp; EVIDENCE TRAJECTORY
                      </span>
                      {isUpdating && (
                        <span
                          role="status"
                          aria-live="polite"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#EEF2FF] border border-[#D6E0FF] font-mono text-[9.5px] font-medium text-[#254EDB]"
                        >
                          <Loader2
                            className="h-2.5 w-2.5 animate-spin motion-reduce:animate-none"
                            aria-hidden="true"
                          />
                          <span>Updating...</span>
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[#1C1B18] tracking-tight truncate">
                      {data.trends.scopeLabel}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F4F1EA] border border-[#E6E1D6] font-mono text-[10px] font-medium text-[#66625A] shrink-0">
                    <Activity className="h-3 w-3 text-[#7D786F]" />
                    <span>No Multi-Point Numeric Series Yet</span>
                  </span>
                </div>

                {/* Real Latest Measured Snapshot (Never Fabricates a Numeric Curve) */}
                {data.trends.latestSnapshot && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-[#FAF8F3] border border-[#EFECE4] p-4">
                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#7D786F]">
                        Latest Snapshot
                      </div>
                      <div className="font-mono text-sm font-semibold text-[#1C1B18] tabular-nums">
                        {data.trends.latestSnapshot.label}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] text-[#7D786F]">
                          {data.trends.latestSnapshot.date}
                        </span>
                        {data.trends.latestSnapshot.convictionTier && (
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[9px] font-semibold ${
                              convictionTierBadgeMeta(data.trends.latestSnapshot.convictionTier)
                                .pillCls
                            }`}
                          >
                            {data.trends.latestSnapshot.convictionTier} conviction
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#254EDB]">
                        Measured Thesis Score
                      </div>
                      <div className="font-serif text-[22px] leading-tight font-medium text-[#1C1B18] tabular-nums">
                        {data.trends.latestSnapshot.convictionScore !== null
                          ? `${data.trends.latestSnapshot.convictionScore} / 100`
                          : 'N/A'}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#157363]">
                        Evidence Quality
                      </div>
                      <div className="font-serif text-[22px] leading-tight font-medium text-[#1C1B18] tabular-nums">
                        {data.trends.latestSnapshot.evidenceStrengthScore !== null
                          ? `${data.trends.latestSnapshot.evidenceStrengthScore} / 100`
                          : 'N/A'}
                      </div>
                    </div>
                  </div>
                )}

                {/* Logged Categorical Conviction Reviews Timeline (Honestly separated from numeric curves) */}
                {convictionTimeline.length > 0 && (
                  <ConvictionTimelineStrip
                    entries={convictionTimeline}
                    showThesisTitle={!selectedThesisId}
                    onLogReview={() =>
                      onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
                    }
                    onOpenThesis={onOpenThesis}
                  />
                )}

                <div className="space-y-3">
                  <p className="text-xs text-[#4F4C45] leading-relaxed">
                    {data.trends.insufficientHistoryReason ||
                      'No multi-point numeric score series exists in this window yet. Categorical conviction reviews and monitoring events are kept strictly separate from 0–100 measured scores; at least 2 dated thesis versions or scorecard snapshots are required to plot a numeric curve.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1F1E1B] hover:bg-[#2F2D28] text-white text-xs font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition interactive-press"
                    >
                      <span>Log Review in Thesis Tracker</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    {range !== 'all' && (
                      <button
                        type="button"
                        onClick={() => handleRangeChange('all')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-xs font-medium text-[#4F4C45] hover:text-[#1C1B18] transition interactive-press"
                      >
                        <span>Expand to All Time</span>
                      </button>
                    )}
                    {data.usingReferenceBenchmarkContext && (
                      <button
                        type="button"
                        disabled={isCloningRef}
                        onClick={onCloneReference}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#FAF8F3] border border-[#E6E1D6] text-xs font-medium text-[#4F4C45] hover:text-[#1C1B18] transition interactive-press disabled:opacity-60"
                      >
                        {isCloningRef ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#7D786F]" />
                        )}
                        <span>{isCloningRef ? 'Cloning...' : 'Clone Benchmark'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#EFECE4] text-[10.5px] text-[#7D786F]">
                  Computed strictly from measured thesis scores &amp; quality audits — categorical conviction tiers are never converted into synthetic numbers.
                </div>
              </div>
            )}

            {/* What Changed Summary Strip */}
            <div className="rounded-2xl bg-[#FAF8F3] border border-[#E6E1D6]/90 px-4 sm:px-5 py-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#66625A]">
                  What changed?
                </span>
                <span className="font-mono text-[10px] text-[#7D786F]">
                  {data.trends.marketMomentum.timeframeLabel}
                </span>
              </div>
              <ul className="space-y-1.5">
                {data.trends.whatChangedBullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-[#4F4C45] leading-relaxed"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#B4AEA3] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right 4 Cols — Three Compact Analytical Trend Indicators */}
          <div className="xl:col-span-4 flex flex-col gap-3.5 min-w-0">
            {/* A. Market Momentum */}
            <button
              type="button"
              onClick={() =>
                onDrilldown({
                  view: 'commercial-signals',
                  thesisId: selectedThesisId ?? undefined,
                })
              }
              className="group min-h-[126px] text-left espresso-card rounded-2xl border-[#E6E1D6]/90 card-lift p-4 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7D786F]">
                  A · Market Momentum
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium shrink-0 ${momentumBadgeStyle(
                    data.trends.marketMomentum.state
                  )}`}
                >
                  {data.trends.marketMomentum.state === 'accelerating' && (
                    <TrendingUp className="h-3 w-3" />
                  )}
                  {data.trends.marketMomentum.state === 'slowing' && (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {(data.trends.marketMomentum.state === 'stable' ||
                    data.trends.marketMomentum.state === 'mixed') && (
                    <Minus className="h-3 w-3" />
                  )}
                  <span>{data.trends.marketMomentum.label}</span>
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 w-full">
                <div className="font-mono text-xs text-[#1C1B18] tabular-nums">
                  <span className="font-semibold">
                    {data.trends.marketMomentum.sourceCoverageCount}
                  </span>{' '}
                  <span className="text-[#7D786F]">
                    tracked source{data.trends.marketMomentum.sourceCoverageCount === 1 ? '' : 's'} ·{' '}
                    {data.trends.marketMomentum.timeframeLabel}
                  </span>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#8A847A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>

              <p className="text-[11.5px] text-[#4F4C45] leading-relaxed">
                {data.trends.marketMomentum.detail}
              </p>
            </button>

            {/* B. Startup Discovery Momentum */}
            <button
              type="button"
              onClick={() =>
                onDrilldown({
                  view: 'company-profiles',
                  thesisId: selectedThesisId ?? undefined,
                })
              }
              className="group min-h-[126px] text-left espresso-card rounded-2xl border-[#E6E1D6]/90 card-lift p-4 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7D786F]">
                  B · Startup Discovery
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium shrink-0 ${discoveryMeta.cls}`}
                >
                  {discoveryMeta.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl bg-[#FAF8F3] border border-[#EFECE4] px-3 py-2.5 w-full">
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#7D786F]">Discovered</div>
                  <div className="font-mono text-sm font-semibold text-[#1C1B18] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.discoveredTotal}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#7D786F]">Qualified</div>
                  <div className="font-mono text-sm font-semibold text-[#157363] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.qualifiedTotal}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#7D786F]">Qual Rate</div>
                  <div className="font-mono text-sm font-semibold text-[#1C1B18] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.qualificationRatePct !== null
                      ? `${data.trends.startupDiscoveryMomentum.qualificationRatePct}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>

              {data.trends.startupDiscoveryMomentum.discoveredTotal > 0 && (
                <div
                  className="h-2 w-full shrink-0 rounded-full bg-[#E4DFD3] overflow-hidden"
                  role="img"
                  aria-label={`${data.trends.startupDiscoveryMomentum.qualifiedTotal} of ${data.trends.startupDiscoveryMomentum.discoveredTotal} discovered companies qualified`}
                >
                  <GrowX delayMs={120}>
                    <div
                      className="h-full rounded-full bg-[#157363]"
                      style={{
                        width: `${Math.min(100, (data.trends.startupDiscoveryMomentum.qualifiedTotal / data.trends.startupDiscoveryMomentum.discoveredTotal) * 100)}%`,
                      }}
                    />
                  </GrowX>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 w-full">
                <p className="text-[11.5px] text-[#4F4C45] leading-relaxed line-clamp-2">
                  +{data.trends.startupDiscoveryMomentum.newlyQualifiedInRange} qualified in window ·{' '}
                  {data.trends.startupDiscoveryMomentum.detail}
                </p>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#8A847A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </button>

            {/* C. Thesis Validation vs. Invalidation */}
            <button
              type="button"
              onClick={() =>
                onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
              }
              className={`group min-h-[126px] text-left espresso-card rounded-2xl card-lift p-4 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB] ${
                valSummary.netSignal === 'weakening'
                  ? 'border-[#F8CFD7] hover:border-[#F0B2C0]'
                  : 'border-[#E6E1D6]/90'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#7D786F]">
                  C · Validation vs. Invalidation
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium shrink-0 ${netValMeta.cls}`}
                >
                  {netValMeta.label}
                </span>
              </div>

              {/* Explicit Split Bar */}
              <div className="space-y-2 w-full">
                <div
                  className="h-2 w-full rounded-full bg-[#EFECE4] overflow-hidden flex"
                  role="img"
                  aria-label={`Supporting: ${valSummary.supportingCount}, Challenging: ${valSummary.challengingCount}, Inconclusive: ${valSummary.inconclusiveCount}`}
                >
                  {valTotal > 0 && (
                    <GrowX>
                      {valSummary.supportingCount > 0 && (
                        <div
                          style={{ width: `${valSupPct}%` }}
                          className="h-full bg-[#157363]"
                        />
                      )}
                      {valSummary.challengingCount > 0 && (
                        <div
                          style={{ width: `${valChalPct}%` }}
                          className="h-full bg-[#BE123C]"
                        />
                      )}
                      {valSummary.inconclusiveCount > 0 && (
                        <div
                          style={{ width: `${valIncPct}%` }}
                          className="h-full bg-[#B4AEA3]"
                        />
                      )}
                    </GrowX>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-[#157363] font-medium">
                    <span className="h-2 w-2 rounded-full bg-[#157363]" aria-hidden="true" />
                    <span>{valSummary.supportingCount} Supporting</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      valSummary.challengingCount > 0 ? 'text-[#BE123C]' : 'text-[#7D786F]'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#BE123C]" aria-hidden="true" />
                    <span>{valSummary.challengingCount} Challenging</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#7D786F]">
                    <span className="h-2 w-2 rounded-full bg-[#B4AEA3]" aria-hidden="true" />
                    <span>{valSummary.inconclusiveCount} Open</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 w-full">
                <p className="text-[11.5px] text-[#4F4C45] leading-relaxed line-clamp-2">
                  {valSummary.detail}
                </p>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#8A847A] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 03 — NEEDS YOUR ATTENTION (Actionable Intelligence) */}
      <section aria-labelledby="dash-sec-attention" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="dash-sec-attention"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1C1B18]"
            >
              03 · Needs Your Attention
            </h2>
            <span className="text-xs text-[#7D786F]">
              Prioritized by falsification severity, Deal Room contradictions &amp; diligence gaps
            </span>
          </div>
          <div className="flex items-center gap-2">
            {data.attentionQueue.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EDF7F4] border border-[#CBE8DF] font-mono text-[10.5px] font-medium text-[#157363]">
                <CheckCircle2 className="h-3 w-3" />
                <span>All Clear</span>
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#66625A] tabular-nums">
                {data.attentionQueue.length} prioritized item
                {data.attentionQueue.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        {data.attentionQueue.length === 0 ? (
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 px-5 py-5 flex items-center gap-3.5">
            <div className="h-9 w-9 rounded-full bg-[#EDF7F4] border border-[#CBE8DF] flex items-center justify-center text-[#157363] shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#1C1B18]">
                No critical alerts, falsification triggers, or Deal Room contradictions
              </div>
              <p className="text-xs text-[#7D786F]">
                All scoped theses and active diligence files are currently in good standing.
              </p>
            </div>
          </div>
        ) : (
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 overflow-hidden">
            <div className="divide-y divide-[#EFECE4]">
              {visibleAttention.map((item) => {
                const sev = severityBadgeMeta(item.severity);
                return (
                  <div
                    key={item.id}
                    className={`px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#FAF8F3] transition-colors ${sev.borderCls}`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold tracking-wide ${sev.cls}`}
                        >
                          {item.severity === 'critical' && (
                            <ShieldAlert className="h-3 w-3 shrink-0" />
                          )}
                          <span>{sev.label}</span>
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F1EA] border border-[#E6E1D6] font-mono text-[10px] text-[#5F5B53]">
                          {entityTypeLabel(item.entityType)}
                        </span>
                        <span className="text-[11px] text-[#7D786F] truncate">
                          {item.sourceSummary}
                        </span>
                        {item.observedAt && (
                          <span className="font-mono text-[10px] text-[#8A847A] tabular-nums">
                            · {formatShortDate(item.observedAt)}
                          </span>
                        )}
                      </div>

                      <div className="text-[13px] font-semibold text-[#1C1B18] leading-snug">
                        {item.title}
                      </div>
                      <p className="text-xs text-[#4F4C45] leading-relaxed">
                        {item.whyItMatters}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDrilldown(item.drilldown)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF8F3] hover:bg-[#1F1E1B] border border-[#E6E1D6] hover:border-[#1F1E1B] text-xs font-medium text-[#1C1B18] hover:text-white transition shrink-0 interactive-press"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {data.attentionQueue.length > 5 && (
              <div className="px-4 py-2.5 bg-[#FAF8F3] border-t border-[#EFECE4] flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllAttention((v) => !v)}
                  className="text-xs font-medium text-[#254EDB] hover:text-[#1D40B8] transition"
                >
                  {showAllAttention
                    ? 'Show top 5 items'
                    : `Show all ${data.attentionQueue.length} items`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 04 — RECENT MARKET & RESEARCH SIGNALS (Chronological Sourced Feed) */}
      <section aria-labelledby="dash-sec-signals" className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="dash-sec-signals"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1C1B18]"
            >
              04 · Recent Market &amp; Research Signals
            </h2>
            <span className="font-mono text-[11px] text-[#7D786F] tabular-nums">
              {filteredSignals.length} sourced item{filteredSignals.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* Epistemic Verification Filter Pills */}
          <div
            role="group"
            aria-label="Filter signals by verification tier"
            className="flex flex-wrap items-center gap-1.5"
          >
            {(
              [
                { key: 'all', label: 'All', count: signalCounts.all },
                {
                  key: 'analyst_verified',
                  label: 'Analyst Verified',
                  count: signalCounts.analyst_verified,
                },
                {
                  key: 'primary_document',
                  label: 'Primary Doc',
                  count: signalCounts.primary_document,
                },
                {
                  key: 'public_proxy',
                  label: 'Public Proxy',
                  count: signalCounts.public_proxy,
                },
              ] as Array<{ key: SignalTierFilter; label: string; count: number }>
            ).map((opt) => {
              const active = signalTierFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSignalTierFilter(opt.key);
                    setShowAllSignals(false);
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition interactive-press ${
                    active
                      ? 'bg-[#1F1E1B] text-white border-[#1F1E1B]'
                      : 'bg-white text-[#66625A] border-[#E6E1D6] hover:border-[#D5CEC0] hover:text-[#1C1B18]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-white/75' : 'text-[#8A847A]'
                    }`}
                  >
                    {opt.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {filteredSignals.length === 0 ? (
          <div className="espresso-card rounded-2xl border-dashed border-[#D5CEC0] px-5 py-7 text-center space-y-2">
            <div className="text-xs font-semibold text-[#1C1B18]">
              {signalTierFilter === 'all'
                ? `No dated signals recorded in ${data.trends.marketMomentum.timeframeLabel.toLowerCase()}`
                : 'No signals match this verification filter'}
            </div>
            <p className="text-xs text-[#7D786F] max-w-md mx-auto">
              {signalTierFilter === 'all'
                ? 'Log analyst checks in Commercial Signal Radar, upload Deal Room documents, or expand the time range.'
                : 'Public proxies, primary documents, and analyst-verified observations are kept strictly separate.'}
            </p>
            {signalTierFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSignalTierFilter('all')}
                className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-xs font-medium text-[#1C1B18] hover:bg-[#F2EFE8] interactive-press"
              >
                Show All Signals
              </button>
            )}
          </div>
        ) : (
          <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 overflow-hidden">
            <div className="relative divide-y divide-[#EFECE4]">
              {/* Subtle vertical timeline hairline rail */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-[23px] top-4 bottom-4 w-px bg-[#EFECE4]"
              />
              {visibleSignals.map((sig) => {
                const tier = verificationTierMeta(sig.verificationTier);
                const railDotCls = signalRailDotClass(sig.verificationTier);
                const safeExternalUrl =
                  sig.sourceUrl && isSafeHttpUrl(sig.sourceUrl) ? sig.sourceUrl : null;
                return (
                  <div
                    key={sig.id}
                    className="relative pl-11 pr-5 py-3.5 flex flex-col md:flex-row md:items-start justify-between gap-3 hover:bg-[#FAF8F3] transition-colors duration-150"
                  >
                    {/* Chronological Verification-Tier Timeline Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute left-[19px] top-[20px] h-[9px] w-[9px] rounded-full ring-[3px] ring-offset-1 ring-offset-white ${railDotCls}`}
                    />

                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${tier.cls}`}
                        >
                          {tier.label}
                        </span>

                        {sig.impact && sig.impact !== 'neutral' && (
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium ${
                              sig.impact === 'supports' ? 'text-[#157363]' : 'text-[#BE123C]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                sig.impact === 'supports' ? 'bg-[#157363]' : 'bg-[#BE123C]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{sig.impact === 'supports' ? 'Supports' : 'Challenges'}</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDrilldown(sig.drilldown)}
                          className="text-xs font-semibold text-[#1C1B18] hover:text-[#254EDB] transition text-left"
                        >
                          {sig.entityName}
                        </button>

                        {sig.sector && (
                          <span className="text-[11px] text-[#7D786F]">· {sig.sector}</span>
                        )}

                        {sig.thesisId && sig.thesisTitle && (
                          <button
                            type="button"
                            onClick={() => onOpenThesis(sig.thesisId!)}
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF8F3] hover:bg-[#F2EFE8] border border-[#E6E1D6] text-[10.5px] text-[#4F4C45] max-w-[200px] truncate transition"
                            title={`Open thesis: ${sig.thesisTitle}`}
                          >
                            {sig.thesisTitle}
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-[#4F4C45] leading-relaxed">{sig.description}</p>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#7D786F]">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <span className="truncate max-w-[320px]">{sig.sourceName}</span>
                          {safeExternalUrl && (
                            <a
                              href={safeExternalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open external source for ${sig.entityName}`}
                              className="inline-flex items-center text-[#254EDB] hover:text-[#1D40B8] shrink-0"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </span>
                        <span className="text-[#D5CEC0]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums">
                          {formatShortDate(sig.observedAt)}
                        </span>
                        <span className="text-[#D5CEC0]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#66625A]">
                          {sig.confidence} confidence
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDrilldown(sig.drilldown)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#66625A] hover:text-[#1C1B18] shrink-0 md:mt-0.5 transition interactive-press"
                    >
                      <span>Inspect</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {filteredSignals.length > 6 && (
              <div className="px-4 py-2.5 bg-[#FAF8F3] border-t border-[#EFECE4] flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllSignals((v) => !v)}
                  className="text-xs font-medium text-[#254EDB] hover:text-[#1D40B8] transition"
                >
                  {showAllSignals
                    ? 'Show latest 6 signals'
                    : `Show all ${filteredSignals.length} signals`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 05 — ACTIVE THESIS PORTFOLIO (Compact Institutional Table) */}
      <section aria-labelledby="dash-sec-portfolio" className="space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="dash-sec-portfolio"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1C1B18]"
            >
              05 · Active Thesis Portfolio
            </h2>
            <span className="font-mono text-[11px] text-[#7D786F] tabular-nums">
              {visiblePortfolio.length} of {data.portfolio.length}{' '}
              {data.portfolio.length === 1 ? 'thesis' : 'theses'}
            </span>
            {pinFeedback && (
              <span
                ref={pinConfirmRef}
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-medium ${
                  pinFeedback.action === 'pinned'
                    ? 'bg-[#FEF6E7] border-[#F6DFB1] text-[#A15C07]'
                    : 'bg-[#F4F1EA] border-[#E6E1D6] text-[#66625A]'
                }`}
              >
                <Star
                  className={`h-2.5 w-2.5 ${
                    pinFeedback.action === 'pinned'
                      ? 'fill-[#A15C07] text-[#A15C07]'
                      : 'text-[#7D786F]'
                  }`}
                  aria-hidden="true"
                />
                <span>{pinFeedback.label}</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Portfolio Filter Pills */}
            <div
              role="group"
              aria-label="Filter active thesis portfolio"
              className="flex flex-wrap items-center gap-1"
            >
              {(
                [
                  { key: 'all', label: 'All', count: portfolioCounts.all },
                  { key: 'pinned', label: 'Pinned', count: portfolioCounts.pinned },
                  {
                    key: 'attention',
                    label: 'Needs Attention',
                    count: portfolioCounts.attention,
                  },
                  {
                    key: 'strengthening',
                    label: 'Strengthening',
                    count: portfolioCounts.strengthening,
                  },
                  {
                    key: 'weakening',
                    label: 'Weakening',
                    count: portfolioCounts.weakening,
                  },
                ] as Array<{ key: PortfolioFilter; label: string; count: number }>
              ).map((opt) => {
                const active = portfolioFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPortfolioFilter(opt.key)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition interactive-press ${
                      active
                        ? 'bg-[#1F1E1B] text-white border-[#1F1E1B]'
                        : 'bg-white text-[#66625A] border-[#E6E1D6] hover:border-[#D5CEC0] hover:text-[#1C1B18]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-white/75' : 'text-[#8A847A]'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sort Selector */}
            <label className="inline-flex items-center h-7 rounded-lg bg-white border border-[#E6E1D6] px-2 text-[11px] text-[#66625A]">
              <span className="mr-1 text-[#7D786F]">Sort:</span>
              <select
                value={portfolioSort}
                onChange={(e) => setPortfolioSort(e.target.value as PortfolioSort)}
                aria-label="Sort thesis portfolio"
                className="bg-transparent font-medium text-[#1C1B18] focus:outline-none"
              >
                <option value="pinned_first">Pinned First</option>
                <option value="attention">Attention Priority</option>
                <option value="conviction">Conviction</option>
                <option value="pipeline">Pipeline</option>
                <option value="freshness">Freshness</option>
                <option value="updated">Last Updated</option>
              </select>
            </label>
          </div>
        </div>

        <div className="espresso-card rounded-2xl border-[#E6E1D6]/90 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFECE4] bg-[#FAF8F3] font-mono text-[10px] uppercase tracking-[0.1em] text-[#7D786F]">
                  <th scope="col" className="w-10 py-3 pl-3.5 pr-1">
                    <span className="sr-only">Pin</span>
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Thesis
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Sector
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Conviction / Verdict
                  </th>
                  <th scope="col" className="py-3 px-3 text-right">
                    Qualified Pipeline
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Evidence Freshness
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Direction
                  </th>
                  <th scope="col" className="py-3 px-3">
                    Updated
                  </th>
                  <th scope="col" className="py-3 pl-2 pr-4 text-right">
                    Tracker
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE4] text-xs">
                {visiblePortfolio.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#7D786F]">
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[#4F4C45]">
                          {portfolioFilter === 'pinned'
                            ? 'No pinned theses yet — star any row to pin it to the top.'
                            : 'No theses match the selected portfolio filter.'}
                        </div>
                        {portfolioFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setPortfolioFilter('all')}
                            className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FAF8F3] border border-[#E6E1D6] text-xs font-medium text-[#1C1B18] hover:bg-[#F2EFE8] interactive-press"
                          >
                            Reset Filter
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  visiblePortfolio.map((row) => {
                    const isPinned = pinnedSet.has(row.id);
                    const verdict = formatVerdictMeta(row.investabilityVerdict);
                    return (
                      <tr
                        key={row.id}
                        className="group hover:bg-[#FAF8F3] transition-colors duration-150 align-top"
                      >
                        <td className="py-3.5 pl-3.5 pr-1">
                          <button
                            type="button"
                            onClick={() => togglePinThesis(row.id)}
                            aria-label={
                              isPinned ? `Unpin ${row.title}` : `Pin ${row.title}`
                            }
                            aria-pressed={isPinned}
                            className="p-1 rounded-md hover:bg-[#F2EFE8] transition interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]"
                          >
                            <Star
                              className={`h-3.5 w-3.5 transition-colors ${
                                isPinned
                                  ? 'fill-[#A15C07] text-[#A15C07]'
                                  : 'text-[#CBC5B9] hover:text-[#7D786F]'
                              }`}
                            />
                          </button>
                        </td>

                        <td className="py-3.5 px-3 max-w-[270px]">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenThesis(row.id)}
                                className="font-medium text-[#1C1B18] hover:text-[#254EDB] text-left leading-snug transition focus-visible:outline-none focus-visible:underline"
                              >
                                {row.title}
                              </button>
                              <span className="font-mono text-[10px] text-[#8A847A]">
                                v{row.version}
                              </span>
                              {row.isReferenceCase && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F1EA] border border-[#E6E1D6] font-mono text-[9.5px] font-medium text-[#5F5B53]">
                                  Benchmark
                                </span>
                              )}
                            </div>
                            {row.needsAttention && row.attentionReason && (
                              <div className="text-[11px] text-[#A15C07] leading-snug line-clamp-1">
                                {row.attentionReason}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="text-[#4F4C45] font-medium leading-snug">
                            {row.sector}
                          </div>
                          <div className="text-[11px] text-[#7D786F]">{row.geography}</div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="text-xs leading-snug flex items-center gap-1">
                            {row.convictionScore !== null ? (
                              <>
                                <span className="font-mono font-semibold text-[#1C1B18] tabular-nums">
                                  {row.convictionScore}
                                </span>
                                <span className="text-[#8A847A]" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-medium text-[#4F4C45]">
                                  {row.convictionLabel}
                                </span>
                              </>
                            ) : (
                              <span className="font-medium text-[#4F4C45]">
                                {row.convictionLabel}
                              </span>
                            )}
                          </div>
                          <div className={`text-[11px] font-medium ${verdict.cls}`}>
                            {verdict.label}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#1C1B18] tabular-nums">
                            {row.qualifiedCompaniesCount}
                          </span>
                          <span className="text-[11px] text-[#7D786F] ml-1">qual.</span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                row.evidenceFreshnessPct === null
                                  ? 'text-[#7D786F]'
                                  : row.evidenceFreshnessPct >= 70 && row.staleEvidenceCount === 0
                                    ? 'text-[#157363]'
                                    : row.evidenceFreshnessPct >= 45
                                      ? 'text-[#A15C07]'
                                      : 'text-[#BE123C]'
                              }`}
                            >
                              {row.evidenceFreshnessPct !== null
                                ? `${row.evidenceFreshnessPct}%`
                                : 'N/A'}
                            </span>
                            {row.staleEvidenceCount > 0 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#FDF2F4] border border-[#F8CFD7] font-mono text-[9.5px] font-medium text-[#BE123C] tabular-nums">
                                {row.staleEvidenceCount} stale
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${directionBadgeStyle(
                              row.direction
                            )}`}
                          >
                            {row.direction === 'Strengthening' && (
                              <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            {row.direction === 'Weakening' && (
                              <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            {row.direction === 'Stable' && (
                              <Minus className="h-3 w-3 shrink-0" aria-hidden="true" />
                            )}
                            {row.direction === 'Under Review' && (
                              <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{row.direction}</span>
                          </span>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap font-mono text-[11px] text-[#7D786F] tabular-nums">
                          {formatShortDate(row.lastUpdated)}
                        </td>

                        <td className="py-3.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              onDrilldown({ view: 'tracker', thesisId: row.id })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] hover:bg-[#1F1E1B] border border-[#E6E1D6] hover:border-[#1F1E1B] text-[11px] font-medium text-[#1C1B18] hover:text-white transition interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#254EDB]"
                          >
                            <Compass className="h-3 w-3" />
                            <span>Tracker</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
