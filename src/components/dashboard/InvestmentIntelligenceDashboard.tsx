'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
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
} from 'lucide-react';
import type {
  DashboardAttentionItem,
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
    label: 'Thesis Conviction',
    color: '#1D4ED8',
    fillOpacity: 0.18,
    strokeWidth: 2,
    formatValue: (v) => `${Math.round(v)} / 100`,
  },
  {
    key: 'evidence',
    label: 'Evidence Strength',
    color: '#0F766E',
    fillOpacity: 0.12,
    strokeWidth: 1.85,
    formatValue: (v) => `${Math.round(v)} / 100`,
  },
];

const HIGH_CONVICTION_REF_LINE = {
  value: 75,
  label: 'High Conviction (75)',
  color: '#0F766E',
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
      return '#0F766E';
    case 'attention':
      return '#B45309';
    case 'risk':
      return '#B91C1C';
    case 'neutral':
    case 'insufficient_data':
    default:
      return '#94A3B8';
  }
}

function kpiDeltaTone(kpi: DashboardKpiMetric): string {
  if (kpi.delta === null) return '';
  if (kpi.delta === 0) {
    return 'bg-[#F4F2EC] text-[#52525B] border-[#E6E4DE]';
  }
  if (kpi.key === 'thesis_changes') {
    return kpi.delta > 0
      ? 'bg-[#1D4ED8]/[0.07] text-[#1D4ED8] border-[#1D4ED8]/20'
      : 'bg-[#F4F2EC] text-[#52525B] border-[#E6E4DE]';
  }
  return kpi.delta > 0
    ? 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25'
    : 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25';
}

function markerColorForKind(
  kind: DashboardIntelligenceResponse['trends']['markers'][number]['kind']
): string {
  if (kind === 'supporting') return '#0F766E';
  if (kind === 'challenging') return '#B91C1C';
  return '#1D4ED8';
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
      return 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25';
    case 'slowing':
      return 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25';
    case 'mixed':
      return 'bg-[#B45309]/[0.08] text-[#B45309] border-[#B45309]/25';
    case 'stable':
      return 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/25';
    case 'insufficient_data':
    default:
      return 'bg-[#F4F2EC] text-[#52525B] border-[#E6E4DE]';
  }
}

function discoveryDirectionMeta(
  direction: DashboardIntelligenceResponse['trends']['startupDiscoveryMomentum']['direction']
): { label: string; cls: string } {
  switch (direction) {
    case 'expanding':
      return {
        label: 'Expanding',
        cls: 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25',
      };
    case 'contracting':
      return {
        label: 'Contracting',
        cls: 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25',
      };
    case 'steady':
      return {
        label: 'Steady',
        cls: 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/25',
      };
    case 'insufficient_data':
    default:
      return {
        label: 'Insufficient Data',
        cls: 'bg-[#F4F2EC] text-[#52525B] border-[#E6E4DE]',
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
        cls: 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25',
      };
    case 'weakening':
      return {
        label: 'Weakening',
        cls: 'bg-[#B91C1C]/[0.09] text-[#B91C1C] border-[#B91C1C]/30',
      };
    case 'balanced':
      return {
        label: 'Balanced',
        cls: 'bg-[#B45309]/[0.08] text-[#B45309] border-[#B45309]/25',
      };
    case 'insufficient_data':
    default:
      return {
        label: 'Insufficient Data',
        cls: 'bg-[#F4F2EC] text-[#52525B] border-[#E6E4DE]',
      };
  }
}

function severityBadgeMeta(severity: DashboardAttentionItem['severity']): {
  label: string;
  cls: string;
} {
  if (severity === 'critical') {
    return {
      label: 'CRITICAL',
      cls: 'bg-[#B91C1C]/[0.09] text-[#B91C1C] border-[#B91C1C]/30',
    };
  }
  if (severity === 'high') {
    return {
      label: 'HIGH',
      cls: 'bg-[#B45309]/[0.09] text-[#B45309] border-[#B45309]/30',
    };
  }
  return {
    label: 'ACTION',
    cls: 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/25',
  };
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
        cls: 'bg-[#0F766E]/[0.09] text-[#0F766E] border-[#0F766E]/25',
      };
    case 'primary_document':
      return {
        label: 'Primary Document',
        cls: 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/25',
      };
    case 'public_proxy':
      return {
        label: 'Public Proxy',
        cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
      };
    case 'unverified':
    default:
      return {
        label: 'Unverified',
        cls: 'bg-[#FAF9F6] text-[#71717A] border-[#E6E4DE]',
      };
  }
}

function directionBadgeStyle(direction: DashboardPortfolioRow['direction']): string {
  switch (direction) {
    case 'Strengthening':
      return 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25';
    case 'Weakening':
      return 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25';
    case 'Under Review':
      return 'bg-[#B45309]/[0.08] text-[#B45309] border-[#B45309]/25';
    case 'Stable':
    default:
      return 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]';
  }
}

function formatVerdictMeta(verdict: string): { label: string; cls: string } {
  const norm = (verdict || '').toLowerCase();
  if (norm.includes('not_investable') || norm.includes('do_not_invest')) {
    return {
      label: 'Do Not Invest',
      cls: 'text-[#B91C1C]',
    };
  }
  if (norm.includes('conditional') || norm.includes('selective')) {
    return {
      label: 'Conditional',
      cls: 'text-[#B45309]',
    };
  }
  if (norm.includes('investable') || norm.includes('high')) {
    return {
      label: 'Investable',
      cls: 'text-[#0F766E]',
    };
  }
  if (norm.includes('monitor')) {
    return {
      label: 'Monitor Only',
      cls: 'text-[#1D4ED8]',
    };
  }
  return {
    label: verdict ? verdict.replace(/_/g, ' ') : 'Evaluated',
    cls: 'text-[#52525B]',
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

function DashboardLoadingSkeleton() {
  return (
    <div
      className="space-y-5"
      aria-busy="true"
      aria-label="Loading investment intelligence dashboard"
    >
      {/* Command Bar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E6E4DE]">
        <div className="space-y-1.5">
          <SkeletonBlock className="h-3 w-44" />
          <SkeletonBlock className="h-6 w-56" />
        </div>
        <div className="flex items-center gap-2">
          <SkeletonBlock className="h-8 w-44" />
          <SkeletonBlock className="h-8 w-52" />
        </div>
      </div>

      {/* 5-Card KPI Strip Skeleton */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl bg-white border border-[#E6E4DE] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <SkeletonBlock className="h-3 w-24" />
              <SkeletonBlock className="h-3.5 w-3.5 rounded-full" />
            </div>
            <SkeletonBlock className="h-7 w-16" />
            <SkeletonBlock className="h-3 w-full" />
          </div>
        ))}
      </div>

      {/* Section 02 Trends Skeleton */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3 w-36" />
              <SkeletonBlock className="h-4 w-64" />
            </div>
            <SkeletonBlock className="h-6 w-40" />
          </div>
          <SkeletonBlock className="h-[220px] w-full rounded-xl" />
          <SkeletonBlock className="h-12 w-full rounded-xl" />
        </div>
        <div className="xl:col-span-4 flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-2.5 flex-1"
            >
              <div className="flex items-center justify-between">
                <SkeletonBlock className="h-3 w-32" />
                <SkeletonBlock className="h-5 w-20" />
              </div>
              <SkeletonBlock className="h-4 w-44" />
              <SkeletonBlock className="h-3 w-full" />
            </div>
          ))}
        </div>
      </div>

      {/* Section 03–05 Skeleton */}
      <div className="rounded-xl bg-white border border-[#E6E4DE] p-4 space-y-3">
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

  // Local UI state for Sections 03–05
  const [showAllAttention, setShowAllAttention] = useState<boolean>(false);
  const [signalTierFilter, setSignalTierFilter] = useState<SignalTierFilter>('all');
  const [showAllSignals, setShowAllSignals] = useState<boolean>(false);
  const [portfolioFilter, setPortfolioFilter] = useState<PortfolioFilter>('all');
  const [portfolioSort, setPortfolioSort] = useState<PortfolioSort>('pinned_first');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);

  const kpiGridRef = useRef<HTMLDivElement | null>(null);
  const trendsContainerRef = useRef<HTMLDivElement | null>(null);
  const hasLoadedOnceRef = useRef<boolean>(false);
  const effectiveOrgKey = orgId || data?.orgId || 'default';
  const effectiveOrgKeyRef = useRef<string>(effectiveOrgKey);
  effectiveOrgKeyRef.current = effectiveOrgKey;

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

  const togglePinThesis = useCallback(
    (id: string) => {
      setPinnedIds((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
        savePinnedIds(effectiveOrgKey, next);
        return next;
      });
    },
    [effectiveOrgKey]
  );

  // Re-fetch on auth / org switch events
  useEffect(() => {
    const onAuthChanged = () => setManualRefreshNonce((n) => n + 1);
    window.addEventListener('thesisradar-auth-changed', onAuthChanged);
    return () => window.removeEventListener('thesisradar-auth-changed', onAuthChanged);
  }, []);

  // Fetch authoritative Investment Intelligence payload
  useEffect(() => {
    if (filtersHydratedForKey === null) return;

    const controller = new AbortController();
    let cancelled = false;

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

  // Restrained Anime.js stagger reveal on KPI cards once data enters
  useAnimeStaggerReveal(kpiGridRef, '[data-motion-kpi]', [Boolean(data), data?.orgId], {
    y: 6,
    staggerMs: 40,
    disabled: !data,
  });

  // Subtle single-shot state confirm when filters refresh data
  const confirmKey = data ? `${data.range}:${data.selectedThesisId ?? 'fund'}:${data.generatedAt}` : null;
  useAnimeStateConfirm(trendsContainerRef, confirmKey);

  // Build BklitAreaChart data + markers strictly from real persisted trend points
  const chartPoints = useMemo<BklitChartPoint[]>(() => {
    if (!data?.trends.points) return [];
    return data.trends.points.map((pt) => ({
      label: pt.label,
      sublabel: pt.date,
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
        className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle className="h-4 w-4 text-[#B91C1C] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-semibold text-[#991B1B]">
              Failed to load Investment Intelligence Dashboard
            </div>
            <p className="text-xs text-[#7F1D1D]">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setManualRefreshNonce((n) => n + 1)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium shrink-0 interactive-press"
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
    : data.attentionQueue.slice(0, 6);
  const visibleSignals = showAllSignals
    ? filteredSignals
    : filteredSignals.slice(0, 8);

  const valSummary = data.trends.validationVsInvalidation;
  const valTotal =
    valSummary.supportingCount + valSummary.challengingCount + valSummary.inconclusiveCount;
  const valSupPct = valTotal > 0 ? (valSummary.supportingCount / valTotal) * 100 : 0;
  const valChalPct = valTotal > 0 ? (valSummary.challengingCount / valTotal) * 100 : 0;
  const valIncPct = valTotal > 0 ? (valSummary.inconclusiveCount / valTotal) * 100 : 0;
  const discoveryMeta = discoveryDirectionMeta(data.trends.startupDiscoveryMomentum.direction);
  const netValMeta = validationNetMeta(valSummary.netSignal);
  const defaultTrackerThesisId = selectedThesisId ?? data.availableTheses[0]?.id;

  return (
    <div className={`space-y-6 transition-opacity duration-150 ${isRefreshing ? 'opacity-85' : 'opacity-100'}`}>
      {/* Inline non-blocking error banner when refresh fails while stale data is visible */}
      {error && data && (
        <div
          role="alert"
          className="rounded-xl border border-[#B91C1C]/30 bg-[#FEF2F2] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
        >
          <span className="inline-flex items-center gap-2 text-[#991B1B] font-medium">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B91C1C]" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setManualRefreshNonce((n) => n + 1)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#B91C1C]/30 text-[#991B1B] font-medium hover:bg-[#FEE2E2] interactive-press"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* COMMAND BAR (Compact, single row on desktop) */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-3.5 border-b border-[#E6E4DE]">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#71717A]">
              INVESTMENT INTELLIGENCE OVERVIEW
            </span>
            {data.usingReferenceBenchmarkContext && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FAF9F6] border border-[#D6D3CC] text-[10.5px] font-medium text-[#3F3F46]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#B45309]" aria-hidden="true" />
                <span>Benchmark Preview · 0 private theses</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="editorial-heading text-[22px] sm:text-[26px] leading-tight text-[#111318] font-normal">
              Portfolio &amp; Thesis Command
            </h1>
            <div className="inline-flex items-center gap-2 text-[11px] font-mono text-[#71717A] tabular-nums">
              <span>Updated {formatUpdatedTimestamp(data.generatedAt)}</span>
              <button
                type="button"
                onClick={() => setManualRefreshNonce((n) => n + 1)}
                disabled={isRefreshing}
                aria-label="Refresh dashboard intelligence"
                title="Refresh live dashboard data"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-transparent hover:border-[#E2DFD7] hover:bg-white text-[#52525B] hover:text-[#111318] transition interactive-press disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isRefreshing ? 'animate-spin motion-reduce:animate-none text-[#1D4ED8]' : ''}`}
                />
                <span className="text-[10.5px] font-sans font-medium">Refresh</span>
              </button>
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
                  : 'bg-[#111318] hover:bg-[#1E3A8A]'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Start First Thesis</span>
            </button>
          )}

          {/* Fund-Level vs Individual Thesis Scope Selector */}
          <label className="inline-flex items-center h-8 rounded-lg bg-white border border-[#E2DFD7] hover:border-[#CFCBC0] px-2.5 transition">
            <span className="sr-only">Dashboard thesis scope</span>
            <select
              value={selectedThesisId ?? ''}
              onChange={(e) => handleThesisScopeChange(e.target.value || null)}
              aria-label="Dashboard scope selector"
              className="bg-transparent text-xs font-medium text-[#111318] focus:outline-none max-w-[205px] sm:max-w-[235px] truncate pr-1"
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
            className="inline-flex items-center h-8 p-0.5 rounded-lg bg-[#F1EFE9] border border-[#E6E4DE]"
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
                      ? 'bg-white text-[#111318] font-semibold shadow-sm'
                      : 'text-[#52525B] hover:text-[#111318]'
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
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3"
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
                className="group text-left rounded-xl bg-white border border-[#E6E4DE] hover:border-[#CFCBC0] hover:shadow-[0_10px_26px_-18px_rgba(17,19,24,0.18)] p-3.5 sm:p-4 flex flex-col justify-between gap-2.5 interactive-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40"
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: dotColor }}
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-medium text-[#52525B] leading-snug truncate">
                      {kpi.label}
                    </span>
                  </span>

                  <HoverTooltip label={kpi.formulaTooltip}>
                    <span
                      title={kpi.formulaTooltip}
                      aria-label={`Calculation formula: ${kpi.formulaTooltip}`}
                      className="inline-flex items-center justify-center p-0.5 rounded text-[#A1A1AA] hover:text-[#3F3F46] shrink-0"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </span>
                  </HoverTooltip>
                </div>

                <div className="flex items-baseline justify-between gap-2 w-full">
                  <span
                    className={`text-2xl sm:text-[28px] leading-none font-semibold font-mono tabular-nums tracking-tight ${
                      hasNumericValue ? 'text-[#111318]' : 'text-[#71717A]'
                    }`}
                  >
                    {hasNumericValue ? kpi.displayValue : 'N/A'}
                  </span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0"
                    aria-hidden="true"
                  />
                </div>

                <div className="space-y-1.5 w-full">
                  <div className="text-[11px] text-[#71717A] leading-snug line-clamp-2">
                    {kpi.sublabel}
                  </div>
                  {kpi.delta !== null && kpi.deltaLabel && (
                    <div>
                      <span
                        className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono text-[10px] font-medium tabular-nums ${kpiDeltaTone(kpi)}`}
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
      <section aria-labelledby="dash-sec-trends" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
            <h2
              id="dash-sec-trends"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#111318]"
            >
              02 · Thesis Trends
            </h2>
            <span className="text-xs text-[#71717A] truncate">{data.trends.scopeLabel}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
            }
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:text-[#1E3A8A] transition shrink-0"
          >
            <span>View in Thesis Tracker</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div
          ref={trendsContainerRef}
          className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch"
        >
          {/* Main Chart / Honest Insufficient History Panel (8 cols) */}
          <div className="xl:col-span-8 flex flex-col gap-3 min-w-0">
            {data.trends.hasSufficientHistory && chartPoints.length >= 2 ? (
              <BklitAreaChart
                eyebrow="CONVICTION & EVIDENCE TRAJECTORY"
                title={data.trends.scopeLabel}
                subtitle="Persisted conviction logs, version history, monitoring events & observed commercial checks (0–100 scale)"
                data={chartPoints}
                series={TREND_SERIES}
                markers={chartMarkers}
                referenceLine={HIGH_CONVICTION_REF_LINE}
                height={236}
                yAxisFormatter={(val) => (val > 100.5 ? '' : `${Math.round(val)}`)}
                valueFormatter={(val) => `${Math.round(val)}/100`}
                allowSeriesToggle={true}
                sourceNote="Computed strictly from persisted thesis versions, tracker conviction logs, and dated evidence — zero interpolated history."
                ariaLabel={`Thesis conviction and evidence strength trend for ${data.trends.scopeLabel}`}
              />
            ) : (
              <div className="rounded-2xl bg-white border border-[#E6E4DE] p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#71717A]">
                      CONVICTION &amp; EVIDENCE TRAJECTORY
                    </div>
                    <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[#111318] tracking-tight truncate">
                      {data.trends.scopeLabel}
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10px] font-medium text-[#52525B] shrink-0">
                    <Activity className="h-3 w-3 text-[#71717A]" />
                    <span>Insufficient History (&lt;2 Dated Points)</span>
                  </span>
                </div>

                {/* Real Latest Snapshot (Never Fabricates a Trend Line) */}
                {data.trends.latestSnapshot && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-[#FAF9F6] border border-[#EFECE6] p-3.5">
                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
                        Latest Snapshot
                      </div>
                      <div className="font-mono text-sm font-semibold text-[#111318] tabular-nums">
                        {data.trends.latestSnapshot.label}
                      </div>
                      <div className="font-mono text-[10px] text-[#71717A]">
                        {data.trends.latestSnapshot.date}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8]">
                        Thesis Conviction
                      </div>
                      <div className="font-mono text-lg font-semibold text-[#111318] tabular-nums">
                        {data.trends.latestSnapshot.convictionScore !== null
                          ? `${data.trends.latestSnapshot.convictionScore} / 100`
                          : 'N/A'}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#0F766E]">
                        Evidence Strength
                      </div>
                      <div className="font-mono text-lg font-semibold text-[#111318] tabular-nums">
                        {data.trends.latestSnapshot.evidenceStrengthScore !== null
                          ? `${data.trends.latestSnapshot.evidenceStrengthScore} / 100`
                          : 'N/A'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {data.trends.insufficientHistoryReason ||
                      'At least 2 dated persisted snapshots are required to plot a verified trajectory without interpolation.'}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#1E3A8A] text-white text-xs font-medium transition interactive-press"
                    >
                      <span>Log Conviction Review in Thesis Tracker</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    {range !== 'all' && (
                      <button
                        type="button"
                        onClick={() => handleRangeChange('all')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#3F3F46] hover:text-[#111318] transition interactive-press"
                      >
                        <span>Expand to All Time</span>
                      </button>
                    )}
                    {data.usingReferenceBenchmarkContext && (
                      <button
                        type="button"
                        disabled={isCloningRef}
                        onClick={onCloneReference}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E2DFD7] text-xs font-medium text-[#3F3F46] hover:text-[#111318] transition interactive-press disabled:opacity-60"
                      >
                        {isCloningRef ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#71717A]" />
                        )}
                        <span>{isCloningRef ? 'Cloning...' : 'Clone Benchmark'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#F4F2EC] text-[10.5px] text-[#71717A]">
                  Computed strictly from persisted thesis versions, tracker conviction logs, and dated evidence — zero interpolated history.
                </div>
              </div>
            )}

            {/* What Changed Summary Strip */}
            <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DE] px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#52525B]">
                  What changed?
                </span>
                <span className="font-mono text-[10px] text-[#71717A]">
                  {data.trends.marketMomentum.timeframeLabel}
                </span>
              </div>
              <ul className="space-y-1">
                {data.trends.whatChangedBullets.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-xs text-[#3F3F46] leading-relaxed"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#A1A1AA] mt-1.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Right 4 Cols — Three Compact Analytical Trend Indicators */}
          <div className="xl:col-span-4 flex flex-col gap-3 min-w-0">
            {/* A. Market Momentum */}
            <button
              type="button"
              onClick={() =>
                onDrilldown({
                  view: 'commercial-signals',
                  thesisId: selectedThesisId ?? undefined,
                })
              }
              className="group text-left rounded-xl bg-white border border-[#E6E4DE] hover:border-[#CFCBC0] p-4 flex-1 flex flex-col justify-between gap-2.5 transition interactive-press"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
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
                <div className="font-mono text-xs text-[#111318] tabular-nums">
                  <span className="font-semibold">
                    {data.trends.marketMomentum.sourceCoverageCount}
                  </span>{' '}
                  <span className="text-[#71717A]">
                    tracked source{data.trends.marketMomentum.sourceCoverageCount === 1 ? '' : 's'} ·{' '}
                    {data.trends.marketMomentum.timeframeLabel}
                  </span>
                </div>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>

              <p className="text-[11.5px] text-[#52525B] leading-relaxed">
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
              className="group text-left rounded-xl bg-white border border-[#E6E4DE] hover:border-[#CFCBC0] p-4 flex-1 flex flex-col justify-between gap-2.5 transition interactive-press"
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
                  B · Startup Discovery
                </span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium shrink-0 ${discoveryMeta.cls}`}
                >
                  {discoveryMeta.label}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg bg-[#FAF9F6] border border-[#EFECE6] px-2.5 py-2 w-full">
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#71717A]">Discovered</div>
                  <div className="font-mono text-sm font-semibold text-[#111318] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.discoveredTotal}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#71717A]">Qualified</div>
                  <div className="font-mono text-sm font-semibold text-[#0F766E] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.qualifiedTotal}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[9.5px] uppercase text-[#71717A]">Qual Rate</div>
                  <div className="font-mono text-sm font-semibold text-[#111318] tabular-nums">
                    {data.trends.startupDiscoveryMomentum.qualificationRatePct !== null
                      ? `${data.trends.startupDiscoveryMomentum.qualificationRatePct}%`
                      : 'N/A'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 w-full">
                <p className="text-[11.5px] text-[#52525B] leading-relaxed line-clamp-2">
                  +{data.trends.startupDiscoveryMomentum.newlyQualifiedInRange} qualified in window ·{' '}
                  {data.trends.startupDiscoveryMomentum.detail}
                </p>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </button>

            {/* C. Thesis Validation vs. Invalidation */}
            <button
              type="button"
              onClick={() =>
                onDrilldown({ view: 'tracker', thesisId: defaultTrackerThesisId })
              }
              className={`group text-left rounded-xl bg-white border p-4 flex-1 flex flex-col justify-between gap-2.5 transition interactive-press ${
                valSummary.netSignal === 'weakening'
                  ? 'border-[#B91C1C]/35 hover:border-[#B91C1C]/60'
                  : 'border-[#E6E4DE] hover:border-[#CFCBC0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[#71717A]">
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
                  className="h-2 w-full rounded-full bg-[#EFECE6] overflow-hidden flex"
                  role="img"
                  aria-label={`Supporting: ${valSummary.supportingCount}, Challenging: ${valSummary.challengingCount}, Inconclusive: ${valSummary.inconclusiveCount}`}
                >
                  {valTotal > 0 && (
                    <>
                      {valSummary.supportingCount > 0 && (
                        <div
                          style={{ width: `${valSupPct}%` }}
                          className="h-full bg-[#0F766E]"
                        />
                      )}
                      {valSummary.challengingCount > 0 && (
                        <div
                          style={{ width: `${valChalPct}%` }}
                          className="h-full bg-[#B91C1C]"
                        />
                      )}
                      {valSummary.inconclusiveCount > 0 && (
                        <div
                          style={{ width: `${valIncPct}%` }}
                          className="h-full bg-[#94A3B8]"
                        />
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums">
                  <span className="inline-flex items-center gap-1.5 text-[#0F766E] font-medium">
                    <span className="h-2 w-2 rounded-full bg-[#0F766E]" aria-hidden="true" />
                    <span>{valSummary.supportingCount} Supporting</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 font-semibold ${
                      valSummary.challengingCount > 0 ? 'text-[#B91C1C]' : 'text-[#71717A]'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full bg-[#B91C1C]" aria-hidden="true" />
                    <span>{valSummary.challengingCount} Challenging</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#71717A]">
                    <span className="h-2 w-2 rounded-full bg-[#94A3B8]" aria-hidden="true" />
                    <span>{valSummary.inconclusiveCount} Open</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 w-full">
                <p className="text-[11.5px] text-[#52525B] leading-relaxed line-clamp-2">
                  {valSummary.detail}
                </p>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 03 — NEEDS YOUR ATTENTION (Actionable Intelligence) */}
      <section aria-labelledby="dash-sec-attention" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="dash-sec-attention"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#111318]"
            >
              03 · Needs Your Attention
            </h2>
            <span className="text-xs text-[#71717A]">
              Prioritized by falsification severity, Deal Room contradictions &amp; diligence gaps
            </span>
          </div>
          <div className="flex items-center gap-2">
            {data.attentionQueue.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0F766E]/[0.08] border border-[#0F766E]/25 font-mono text-[10.5px] font-medium text-[#0F766E]">
                <CheckCircle2 className="h-3 w-3" />
                <span>All Clear</span>
              </span>
            ) : (
              <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                {data.attentionQueue.length} prioritized item
                {data.attentionQueue.length === 1 ? '' : 's'}
              </span>
            )}
          </div>
        </div>

        {data.attentionQueue.length === 0 ? (
          <div className="rounded-xl bg-white border border-[#E6E4DE] px-5 py-5 flex items-center gap-3.5">
            <div className="h-9 w-9 rounded-full bg-[#0F766E]/[0.08] border border-[#0F766E]/20 flex items-center justify-center text-[#0F766E] shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <div className="text-xs font-semibold text-[#111318]">
                No critical alerts, falsification triggers, or Deal Room contradictions
              </div>
              <p className="text-xs text-[#71717A]">
                All scoped theses and active diligence files are currently in good standing.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-[#E6E4DE] overflow-hidden">
            <div className="divide-y divide-[#EFECE6]">
              {visibleAttention.map((item) => {
                const sev = severityBadgeMeta(item.severity);
                return (
                  <div
                    key={item.id}
                    className="px-4 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-[#FAF9F6]/80 transition"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[10px] font-semibold tracking-wide ${sev.cls}`}
                        >
                          {item.severity === 'critical' && (
                            <ShieldAlert className="h-3 w-3 shrink-0" />
                          )}
                          <span>{sev.label}</span>
                        </span>
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F2EC] border border-[#E6E4DE] font-mono text-[10px] text-[#52525B]">
                          {entityTypeLabel(item.entityType)}
                        </span>
                        <span className="text-[11px] text-[#71717A] truncate">
                          {item.sourceSummary}
                        </span>
                        {item.observedAt && (
                          <span className="font-mono text-[10px] text-[#A1A1AA] tabular-nums">
                            · {formatShortDate(item.observedAt)}
                          </span>
                        )}
                      </div>

                      <div className="text-[13px] font-semibold text-[#111318] leading-snug">
                        {item.title}
                      </div>
                      <p className="text-xs text-[#52525B] leading-relaxed">
                        {item.whyItMatters}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDrilldown(item.drilldown)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#111318] border border-[#E2DFD7] hover:border-[#111318] text-xs font-medium text-[#111318] hover:text-white transition shrink-0 interactive-press"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {data.attentionQueue.length > 6 && (
              <div className="px-4 py-2.5 bg-[#FAF9F6] border-t border-[#EFECE6] flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllAttention((v) => !v)}
                  className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E3A8A] transition"
                >
                  {showAllAttention
                    ? 'Show top 6 alerts'
                    : `Show all ${data.attentionQueue.length} alerts`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 04 — RECENT MARKET & RESEARCH SIGNALS (Chronological Sourced Feed) */}
      <section aria-labelledby="dash-sec-signals" className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="dash-sec-signals"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#111318]"
            >
              04 · Recent Market &amp; Research Signals
            </h2>
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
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
                      ? 'bg-[#111318] text-white border-[#111318]'
                      : 'bg-white text-[#52525B] border-[#E6E4DE] hover:border-[#CFCBC0] hover:text-[#111318]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-white/75' : 'text-[#A1A1AA]'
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
          <div className="rounded-xl bg-white border border-dashed border-[#D6D3CC] px-5 py-7 text-center space-y-2">
            <div className="text-xs font-semibold text-[#111318]">
              {signalTierFilter === 'all'
                ? `No dated signals recorded in ${data.trends.marketMomentum.timeframeLabel.toLowerCase()}`
                : 'No signals match this verification filter'}
            </div>
            <p className="text-xs text-[#71717A] max-w-md mx-auto">
              {signalTierFilter === 'all'
                ? 'Log analyst checks in Commercial Signal Radar, upload Deal Room documents, or expand the time range.'
                : 'Public proxies, primary documents, and analyst-verified observations are kept strictly separate.'}
            </p>
            {signalTierFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setSignalTierFilter('all')}
                className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs font-medium text-[#111318] hover:bg-[#F4F2EC] interactive-press"
              >
                Show All Signals
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-xl bg-white border border-[#E6E4DE] overflow-hidden">
            <div className="divide-y divide-[#EFECE6]">
              {visibleSignals.map((sig) => {
                const tier = verificationTierMeta(sig.verificationTier);
                const safeExternalUrl =
                  sig.sourceUrl && isSafeHttpUrl(sig.sourceUrl) ? sig.sourceUrl : null;
                return (
                  <div
                    key={sig.id}
                    className="px-4 py-3 flex flex-col md:flex-row md:items-start justify-between gap-3 hover:bg-[#FAF9F6]/70 transition"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border font-mono text-[10px] font-medium ${tier.cls}`}
                        >
                          {tier.label}
                        </span>

                        {sig.impact && sig.impact !== 'neutral' && (
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium ${
                              sig.impact === 'supports' ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                sig.impact === 'supports' ? 'bg-[#0F766E]' : 'bg-[#B91C1C]'
                              }`}
                              aria-hidden="true"
                            />
                            <span>{sig.impact === 'supports' ? 'Supports' : 'Challenges'}</span>
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onDrilldown(sig.drilldown)}
                          className="text-xs font-semibold text-[#111318] hover:text-[#1D4ED8] transition text-left"
                        >
                          {sig.entityName}
                        </button>

                        {sig.sector && (
                          <span className="text-[11px] text-[#71717A]">· {sig.sector}</span>
                        )}

                        {sig.thesisId && sig.thesisTitle && (
                          <button
                            type="button"
                            onClick={() => onOpenThesis(sig.thesisId!)}
                            className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FAF9F6] hover:bg-[#F1EFE9] border border-[#E6E4DE] text-[10.5px] text-[#3F3F46] max-w-[200px] truncate transition"
                            title={`Open thesis: ${sig.thesisTitle}`}
                          >
                            {sig.thesisTitle}
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-[#3F3F46] leading-relaxed">{sig.description}</p>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#71717A]">
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <span className="truncate max-w-[320px]">{sig.sourceName}</span>
                          {safeExternalUrl && (
                            <a
                              href={safeExternalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Open external source for ${sig.entityName}`}
                              className="inline-flex items-center text-[#1D4ED8] hover:text-[#1E3A8A] shrink-0"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </span>
                        <span className="text-[#D6D3CC]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums">
                          {formatShortDate(sig.observedAt)}
                        </span>
                        <span className="text-[#D6D3CC]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-wider text-[#52525B]">
                          {sig.confidence} confidence
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onDrilldown(sig.drilldown)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#52525B] hover:text-[#111318] shrink-0 md:mt-0.5 transition interactive-press"
                    >
                      <span>Inspect</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {filteredSignals.length > 8 && (
              <div className="px-4 py-2.5 bg-[#FAF9F6] border-t border-[#EFECE6] flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAllSignals((v) => !v)}
                  className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E3A8A] transition"
                >
                  {showAllSignals
                    ? 'Show latest 8 signals'
                    : `Show all ${filteredSignals.length} signals`}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* SECTION 05 — ACTIVE THESIS PORTFOLIO (Compact Institutional Table) */}
      <section aria-labelledby="dash-sec-portfolio" className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2
              id="dash-sec-portfolio"
              className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#111318]"
            >
              05 · Active Thesis Portfolio
            </h2>
            <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
              {visiblePortfolio.length} of {data.portfolio.length}{' '}
              {data.portfolio.length === 1 ? 'thesis' : 'theses'}
            </span>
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
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-white text-[#52525B] border-[#E6E4DE] hover:border-[#CFCBC0] hover:text-[#111318]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        active ? 'text-white/75' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {opt.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sort Selector */}
            <label className="inline-flex items-center h-7 rounded-lg bg-white border border-[#E2DFD7] px-2 text-[11px] text-[#52525B]">
              <span className="mr-1 text-[#71717A]">Sort:</span>
              <select
                value={portfolioSort}
                onChange={(e) => setPortfolioSort(e.target.value as PortfolioSort)}
                aria-label="Sort thesis portfolio"
                className="bg-transparent font-medium text-[#111318] focus:outline-none"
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

        <div className="rounded-xl bg-white border border-[#E6E4DE] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DE] bg-[#FAF9F6] font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">
                  <th scope="col" className="w-10 py-2.5 pl-3 pr-1">
                    <span className="sr-only">Pin</span>
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Thesis
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Sector
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Conviction / Verdict
                  </th>
                  <th scope="col" className="py-2.5 px-3 text-right">
                    Qualified Pipeline
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Evidence Freshness
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Direction
                  </th>
                  <th scope="col" className="py-2.5 px-3">
                    Updated
                  </th>
                  <th scope="col" className="py-2.5 pl-2 pr-4 text-right">
                    Tracker
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6] text-xs">
                {visiblePortfolio.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-[#71717A]">
                      <div className="space-y-2">
                        <div className="text-xs font-medium text-[#3F3F46]">
                          {portfolioFilter === 'pinned'
                            ? 'No pinned theses yet — star any row to pin it to the top.'
                            : 'No theses match the selected portfolio filter.'}
                        </div>
                        {portfolioFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setPortfolioFilter('all')}
                            className="inline-flex items-center px-3 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs font-medium text-[#111318] hover:bg-[#F4F2EC] interactive-press"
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
                        className="hover:bg-[#FAF9F6]/80 transition-colors align-top"
                      >
                        <td className="py-3 pl-3 pr-1">
                          <button
                            type="button"
                            onClick={() => togglePinThesis(row.id)}
                            aria-label={
                              isPinned ? `Unpin ${row.title}` : `Pin ${row.title}`
                            }
                            aria-pressed={isPinned}
                            className="p-1 rounded-md hover:bg-[#F1EFE9] transition interactive-press"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${
                                isPinned
                                  ? 'fill-[#B45309] text-[#B45309]'
                                  : 'text-[#CBD5E1] hover:text-[#71717A]'
                              }`}
                            />
                          </button>
                        </td>

                        <td className="py-3 px-3 max-w-[270px]">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenThesis(row.id)}
                                className="font-medium text-[#111318] hover:text-[#1D4ED8] text-left leading-snug transition"
                              >
                                {row.title}
                              </button>
                              <span className="font-mono text-[10px] text-[#A1A1AA]">
                                v{row.version}
                              </span>
                              {row.isReferenceCase && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#F4F2EC] border border-[#E2DFD7] font-mono text-[9.5px] font-medium text-[#52525B]">
                                  Benchmark
                                </span>
                              )}
                            </div>
                            {row.needsAttention && row.attentionReason && (
                              <div className="text-[11px] text-[#B45309] leading-snug line-clamp-1">
                                {row.attentionReason}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="text-[#3F3F46] font-medium leading-snug">
                            {row.sector}
                          </div>
                          <div className="text-[11px] text-[#71717A]">{row.geography}</div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="font-mono text-xs font-semibold text-[#111318] tabular-nums">
                            {row.convictionScore !== null
                              ? `${row.convictionScore}/100`
                              : row.convictionLabel}
                          </div>
                          <div className={`text-[11px] font-medium ${verdict.cls}`}>
                            {verdict.label}
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-[#111318] tabular-nums">
                            {row.qualifiedCompaniesCount}
                          </span>
                          <span className="text-[11px] text-[#71717A] ml-1">qual.</span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                row.evidenceFreshnessPct === null
                                  ? 'text-[#71717A]'
                                  : row.evidenceFreshnessPct >= 70 && row.staleEvidenceCount === 0
                                    ? 'text-[#0F766E]'
                                    : row.evidenceFreshnessPct >= 45
                                      ? 'text-[#B45309]'
                                      : 'text-[#B91C1C]'
                              }`}
                            >
                              {row.evidenceFreshnessPct !== null
                                ? `${row.evidenceFreshnessPct}%`
                                : 'N/A'}
                            </span>
                            {row.staleEvidenceCount > 0 && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#B91C1C]/[0.08] border border-[#B91C1C]/25 font-mono text-[9.5px] font-medium text-[#B91C1C] tabular-nums">
                                {row.staleEvidenceCount} stale
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${directionBadgeStyle(
                              row.direction
                            )}`}
                          >
                            {row.direction}
                          </span>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap font-mono text-[11px] text-[#71717A] tabular-nums">
                          {formatShortDate(row.lastUpdated)}
                        </td>

                        <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              onDrilldown({ view: 'tracker', thesisId: row.id })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F6] hover:bg-[#111318] border border-[#E2DFD7] hover:border-[#111318] text-[11px] font-medium text-[#111318] hover:text-white transition interactive-press"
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
