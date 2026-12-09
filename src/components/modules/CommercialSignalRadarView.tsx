'use client';

// Module 2 — Commercial Signal Radar (Independent Product Module)
// India consumer brand commercial traction monitoring across Marketplace, Q-Commerce,
// Brand Activity, Distribution & Regulatory/Corporate registries.
// Every observation shows source, observation date, confidence & explicit limitations.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  ExternalLink,
  FileOutput,
  Link2,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Search,
  AlertCircle,
  Clock,
  Layers,
  X,
} from 'lucide-react';
import type {
  CommercialChannelKey,
  CommercialChannelSpec,
  CommercialSignalObservation,
  CommercialSignalProfile,
  SignalCategory,
  SignalFreshness,
  SignalNature,
  SignalObservationStatus,
} from '@/lib/modules/commercialSignals';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import type { CompanyIntelligenceProfileV4 } from '@/lib/radar/v4Types';
import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';
import {
  BklitAreaChart,
  type BklitChartMarker,
  type BklitChartPoint,
  type BklitChartSeries,
} from '@/components/charts/BklitAreaChart';
import { useAnimeStaggerReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';

function formatShortObsDate(isoDate: string): string {
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return isoDate.slice(0, 10);
  return new Date(parsed).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function shortChannelTag(label: string): string {
  if (label.length <= 12) return label;
  const first = label.split(/[\s/]/)[0];
  return first.length >= 3 ? first : label.slice(0, 11);
}

interface CommercialSignalRadarViewProps {
  launchContext?: CrossModuleLaunchContext;
  orgTheses: ThesisSummaryCard[];
  onNavigateModule: (
    target: 'deal-intelligence' | 'financial-modelling' | 'ic-pack' | 'reader' | 'tracker',
    ctx: CrossModuleLaunchContext
  ) => void;
}

const BENCHMARK_THESIS_ID = 'ref_indian_kids_toys_2026_12_02';
const BENCHMARK_THESIS_TITLE = "Indian Kids' Toys (Benchmark)";

const CATEGORY_LABELS: Record<SignalCategory, string> = {
  marketplace: 'Marketplaces',
  qcommerce: 'Quick-Commerce',
  brand_activity: 'Brand & Ad Activity',
  consumer_response: 'Consumer Response',
  distribution: 'Distribution',
  regulatory_corporate: 'Regulatory & Corporate',
};

const STATUS_STYLES: Record<SignalObservationStatus, { label: string; cls: string }> = {
  observed: {
    label: 'Observed',
    cls: 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]',
  },
  not_found_publicly: {
    label: 'Not Found Publicly',
    cls: 'bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]',
  },
  unavailable_needs_access: {
    label: 'Needs API / Manual Check',
    cls: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
};

const FRESHNESS_STYLES: Record<SignalFreshness, { label: string; cls: string }> = {
  fresh: {
    label: 'Fresh',
    cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  aging: {
    label: 'Aging',
    cls: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  stale: {
    label: 'Stale',
    cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

const SIGNAL_NATURE_META: Record<SignalNature, { label: string; cls: string }> = {
  organic_demand: {
    label: 'Organic Demand',
    cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  statutory_registry: {
    label: 'Statutory Registry',
    cls: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
  },
  catalog_presence: {
    label: 'Catalog Presence',
    cls: 'bg-[#F4F2EC] text-[#3F3F46] border-[#E2DFD7]',
  },
  paid_acquisition: {
    label: 'Paid Ads (Non-Organic)',
    cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  pr_self_reported: {
    label: 'PR / Weak Proxy',
    cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

function computeClientObservationFreshness(
  obs: Pick<CommercialSignalObservation, 'observedAt' | 'category' | 'channel'>
): SignalFreshness {
  const ts = Date.parse(obs.observedAt);
  if (Number.isNaN(ts)) return 'stale';
  const ageDays = Math.max(0, (Date.now() - ts) / 86_400_000);
  let freshMax = 45;
  let agingMax = 90;
  if (
    obs.category === 'qcommerce' ||
    obs.category === 'brand_activity' ||
    obs.channel === 'meta_ad_library'
  ) {
    freshMax = 30;
    agingMax = 60;
  } else if (obs.category === 'regulatory_corporate') {
    freshMax = 180;
    agingMax = 365;
  }
  if (ageDays <= freshMax) return 'fresh';
  if (ageDays <= agingMax) return 'aging';
  return 'stale';
}

function inferClientSignalNature(obs: CommercialSignalObservation): SignalNature {
  if (obs.signalNature) return obs.signalNature;
  if (obs.channel === 'meta_ad_library') return 'paid_acquisition';
  if (obs.category === 'regulatory_corporate') return 'statutory_registry';
  if (obs.category === 'consumer_response') return 'organic_demand';
  if (obs.origin === 'analyst_verified_manual') {
    const combined = `${obs.evidenceMetric || ''} ${obs.summary}`.toLowerCase();
    if (
      /\b(rating|review|reviews|repeat|bestseller|best[- ]seller|rank|velocity|orders?|stockout|out of stock)\b|★/.test(
        combined
      )
    ) {
      return 'organic_demand';
    }
    return 'catalog_presence';
  }
  return obs.confidence === 'low' ? 'pr_self_reported' : 'catalog_presence';
}

/**
 * Mirrors selectAuthoritativeChannelObservation from @/lib/modules/commercialSignals
 * (kept pure here so this 'use client' component never imports server-only DB modules).
 * Used uniformly across sidebar counts, side-by-side comparison, summary strip & cards.
 */
function selectAuthoritativeChannelObservation(
  observations: CommercialSignalObservation[],
  channel: CommercialChannelKey
): CommercialSignalObservation | undefined {
  const channelObs = observations
    .filter((o) => o.channel === channel)
    .sort((a, b) => (Date.parse(b.observedAt) || 0) - (Date.parse(a.observedAt) || 0));

  if (channelObs.length === 0) return undefined;

  const latestManual = channelObs.find((o) => o.origin === 'analyst_verified_manual');
  const latestAuto = channelObs.find((o) => o.origin !== 'analyst_verified_manual');

  let chosen: CommercialSignalObservation;
  if (latestManual && computeClientObservationFreshness(latestManual) !== 'stale') {
    if (!latestAuto) {
      chosen = latestManual;
    } else if (
      latestAuto.status === 'not_found_publicly' ||
      latestAuto.status === 'unavailable_needs_access'
    ) {
      chosen = latestManual;
    } else if (latestManual.status === 'observed') {
      chosen = latestManual;
    } else {
      chosen =
        (Date.parse(latestAuto.observedAt) || 0) > (Date.parse(latestManual.observedAt) || 0)
          ? latestAuto
          : latestManual;
    }
  } else {
    const newest = channelObs[0];
    if (newest.status === 'unavailable_needs_access') {
      const priorObserved = channelObs.find(
        (o) => o.status === 'observed' && computeClientObservationFreshness(o) !== 'stale'
      );
      chosen = priorObserved ?? newest;
    } else {
      chosen = newest;
    }
  }

  return {
    ...chosen,
    signalNature: inferClientSignalNature(chosen),
    freshness: chosen.freshness ?? computeClientObservationFreshness(chosen),
  };
}

function resolveThesisTitle(thesisId: string, orgTheses: ThesisSummaryCard[]): string {
  if (thesisId === BENCHMARK_THESIS_ID) return BENCHMARK_THESIS_TITLE;
  const match = orgTheses.find((t) => t.id === thesisId);
  return match?.title || thesisId;
}

export function CommercialSignalRadarView({
  launchContext,
  orgTheses,
  onNavigateModule,
}: CommercialSignalRadarViewProps) {
  const [profiles, setProfiles] = useState<CommercialSignalProfile[]>([]);
  const [channels, setChannels] = useState<CommercialChannelSpec[]>([]);
  const [orgCompanies, setOrgCompanies] = useState<CompanyIntelligenceProfileV4[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    launchContext?.companyId ?? null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SignalCategory>('all');
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Scan form
  const [scanName, setScanName] = useState(launchContext?.companyName ?? '');
  const [scanSector, setScanSector] = useState('Indian Consumer Brands');
  const [scanWebsite, setScanWebsite] = useState('');
  const [scanning, setScanning] = useState(false);

  // Manual observation drawer
  const [showManualForm, setShowManualForm] = useState(false);
  const [obsChannel, setObsChannel] = useState<CommercialChannelKey>('blinkit');
  const [obsStatus, setObsStatus] = useState<SignalObservationStatus>('observed');
  const [obsSignalNature, setObsSignalNature] = useState<SignalNature>('organic_demand');
  const [obsMetric, setObsMetric] = useState('');
  const [obsSummary, setObsSummary] = useState('');
  const [obsSourceName, setObsSourceName] = useState('');
  const [obsSourceUrl, setObsSourceUrl] = useState('');
  const [obsConfidence, setObsConfidence] = useState<'high' | 'medium' | 'low'>('high');
  const [savingObs, setSavingObs] = useState(false);

  const [linkThesisId, setLinkThesisId] = useState(launchContext?.thesisId ?? '');
  const [linkingThesis, setLinkingThesis] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [confirmTick, setConfirmTick] = useState(0);

  const channelGridRef = useRef<HTMLElement | null>(null);
  const signalConfirmRef = useRef<HTMLSpanElement | null>(null);
  const noticeRef = useRef<HTMLDivElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sigRes, compRes] = await Promise.all([
        fetch('/api/commercial-signals', { cache: 'no-store' }),
        fetch('/api/companies/profiles', { cache: 'no-store' }),
      ]);
      if (!sigRes.ok) {
        const errJson = await sigRes.json().catch(() => ({}));
        setNotice({
          tone: 'err',
          text: errJson.error || `Failed to load commercial signal profiles (HTTP ${sigRes.status}).`,
        });
      } else {
        const data = await sigRes.json();
        const list = Array.isArray(data.profiles) ? (data.profiles as CommercialSignalProfile[]) : [];
        setProfiles(list);
        if (Array.isArray(data.channels)) setChannels(data.channels as CommercialChannelSpec[]);
        setSelectedCompanyId((prev) => {
          if (launchContext?.companyId && list.some((p) => p.companyId === launchContext.companyId)) {
            return launchContext.companyId;
          }
          if (prev && list.some((p) => p.companyId === prev)) return prev;
          return list[0]?.companyId ?? null;
        });
      }
      if (compRes.ok) {
        const cData = await compRes.json();
        if (Array.isArray(cData.profiles)) {
          setOrgCompanies(cData.profiles as CompanyIntelligenceProfileV4[]);
        }
      }
    } catch {
      setNotice({ tone: 'err', text: 'Failed to load commercial signal profiles.' });
    } finally {
      setLoading(false);
    }
  }, [launchContext?.companyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (launchContext?.companyName) setScanName(launchContext.companyName);
    if (launchContext?.companyId) setSelectedCompanyId(launchContext.companyId);
    if (launchContext?.thesisId) setLinkThesisId(launchContext.thesisId);
  }, [launchContext?.companyId, launchContext?.companyName, launchContext?.thesisId]);

  // Keep sensible default signalNature when switching manual channel
  useEffect(() => {
    if (obsChannel === 'meta_ad_library') {
      setObsSignalNature('paid_acquisition');
    } else if (['mca_roc', 'fssai', 'bis', 'ip_india'].includes(obsChannel)) {
      setObsSignalNature('statutory_registry');
    } else {
      setObsSignalNature('organic_demand');
    }
  }, [obsChannel]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.companyName.toLowerCase().includes(q) ||
        p.sector.toLowerCase().includes(q) ||
        p.geography.toLowerCase().includes(q)
    );
  }, [profiles, searchQuery]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.companyId === selectedCompanyId) ?? filteredProfiles[0] ?? null,
    [profiles, selectedCompanyId, filteredProfiles]
  );

  const authoritativeByChannel = useMemo(() => {
    const map = new Map<CommercialChannelKey, CommercialSignalObservation>();
    if (!selectedProfile) return map;
    for (const ch of channels) {
      const auth = selectAuthoritativeChannelObservation(selectedProfile.observations, ch.key);
      if (auth) map.set(ch.key, auth);
    }
    return map;
  }, [selectedProfile, channels]);

  const selectedStats = useMemo(() => {
    const authoritative = Array.from(authoritativeByChannel.values());
    const observed = authoritative.filter((o) => o.status === 'observed');
    const verifiedManualCount = observed.filter(
      (o) => o.origin === 'analyst_verified_manual'
    ).length;
    const organicObservedCount = observed.filter(
      (o) => inferClientSignalNature(o) === 'organic_demand'
    ).length;
    const statutoryObservedCount = observed.filter(
      (o) => inferClientSignalNature(o) === 'statutory_registry'
    ).length;
    const publicProxyCount = observed.filter((o) => {
      const nature = inferClientSignalNature(o);
      return (
        nature === 'paid_acquisition' ||
        nature === 'pr_self_reported' ||
        (o.origin === 'live_public_scan' && nature === 'catalog_presence')
      );
    }).length;
    return {
      observedCount: observed.length,
      verifiedManualCount,
      organicObservedCount,
      statutoryObservedCount,
      publicProxyCount,
    };
  }, [authoritativeByChannel]);

  const filteredChannels = useMemo(
    () => (categoryFilter === 'all' ? channels : channels.filter((c) => c.category === categoryFilter)),
    [channels, categoryFilter]
  );

  useAnimeStaggerReveal(
    channelGridRef,
    '[data-motion-channel]',
    [selectedProfile?.companyId ?? '', categoryFilter],
    { y: 7, duration: 320, staggerMs: 38 }
  );

  useAnimeStateConfirm(signalConfirmRef, confirmTick > 0 ? confirmTick : null);
  useAnimeStateConfirm(noticeRef, notice ? `${notice.tone}:${notice.text}` : null);

  const evidenceTimeline = useMemo<{
    data: BklitChartPoint[];
    series: BklitChartSeries[];
    markers: BklitChartMarker[];
    subtitle: string;
    sourceNote: string;
  } | null>(() => {
    const obsList = selectedProfile?.observations ?? [];
    if (obsList.length < 2) return null;

    const sorted = [...obsList].sort((a, b) => (Date.parse(a.observedAt) || 0) - (Date.parse(b.observedAt) || 0));

    const dateBuckets = new Map<
      string,
      {
        dateKey: string;
        verifiedObserved: number;
        proxyObserved: number;
        verifiedLogged: number;
        totalLogged: number;
        channels: string[];
      }
    >();

    for (const obs of sorted) {
      const dateKey = (obs.observedAt || '').slice(0, 10) || 'Unknown';
      const existing = dateBuckets.get(dateKey) ?? {
        dateKey,
        verifiedObserved: 0,
        proxyObserved: 0,
        verifiedLogged: 0,
        totalLogged: 0,
        channels: [],
      };
      existing.totalLogged += 1;
      if (!existing.channels.includes(obs.channelLabel)) {
        existing.channels.push(obs.channelLabel);
      }
      if (obs.origin === 'analyst_verified_manual') {
        existing.verifiedLogged += 1;
        if (obs.status === 'observed') existing.verifiedObserved += 1;
      } else if (obs.status === 'observed') {
        existing.proxyObserved += 1;
      }
      dateBuckets.set(dateKey, existing);
    }

    const series: BklitChartSeries[] = [
      {
        key: 'analystVerified',
        label: 'Analyst Verified',
        color: '#0F766E',
        fillOpacity: 0.2,
        strokeWidth: 2.1,
      },
      {
        key: 'publicProxy',
        label: 'Public Index Proxy',
        color: '#64748B',
        fillOpacity: 0.13,
        strokeWidth: 1.85,
      },
    ];

    const buckets = Array.from(dateBuckets.values());

    if (buckets.length >= 2) {
      let cumVerified = 0;
      let cumProxy = 0;
      const data: BklitChartPoint[] = [];
      const candidateMarkers: Array<{ idx: number; priority: number; marker: BklitChartMarker }> = [];

      buckets.forEach((b, idx) => {
        cumVerified += b.verifiedObserved;
        cumProxy += b.proxyObserved;
        const shortDate = formatShortObsDate(b.dateKey);
        data.push({
          label: shortDate,
          sublabel: `${b.dateKey} · ${b.totalLogged} log${b.totalLogged === 1 ? '' : 's'}`,
          values: {
            analystVerified: cumVerified,
            publicProxy: cumProxy,
          },
        });

        const chPreview = b.channels.slice(0, 3).join(', ') + (b.channels.length > 3 ? ` +${b.channels.length - 3}` : '');
        const hasVerified = b.verifiedLogged > 0;
        const badge =
          b.channels.length === 1
            ? shortChannelTag(b.channels[0])
            : hasVerified
              ? `+${b.verifiedLogged} Ver.`
              : `${b.channels.length} ch`;
        candidateMarkers.push({
          idx,
          priority: (hasVerified ? 10 : 0) + (idx === buckets.length - 1 ? 5 : 0) + b.verifiedObserved + b.proxyObserved,
          marker: {
            index: idx,
            badge,
            title: `${shortDate} · ${chPreview}`,
            description: `${b.verifiedObserved} analyst verified, ${b.proxyObserved} public proxy observed (${b.totalLogged} check${b.totalLogged === 1 ? '' : 's'})`,
            color: hasVerified ? '#0F766E' : '#64748B',
          },
        });
      });

      const markers =
        candidateMarkers.length <= 4
          ? candidateMarkers.map((c) => c.marker)
          : candidateMarkers
              .sort((a, b) => b.priority - a.priority)
              .slice(0, 4)
              .sort((a, b) => a.idx - b.idx)
              .map((c) => c.marker);

      return {
        data,
        series,
        markers,
        subtitle: `Cumulative observed signals across ${buckets.length} observation dates (${sorted.length} persisted logs)`,
        sourceNote: 'Derived strictly from persisted observation dates — Analyst Verified checks remain separated from Public Index Proxies.',
      };
    }

    // All persisted observations fall on a single calendar day: render exact chronological check sequence without fabricating dates
    const singleDate = buckets[0]?.dateKey ?? '';
    let cumVerified = 0;
    let cumProxy = 0;
    const data: BklitChartPoint[] = [];
    const observedMarkers: Array<{ idx: number; priority: number; marker: BklitChartMarker }> = [];

    sorted.forEach((obs, idx) => {
      const isManual = obs.origin === 'analyst_verified_manual';
      if (obs.status === 'observed') {
        if (isManual) cumVerified += 1;
        else cumProxy += 1;
      }
      const timeTag = obs.observedAt.length >= 16 ? `${obs.observedAt.slice(11, 16)} UTC` : singleDate;
      data.push({
        label: sorted.length <= 6 ? shortChannelTag(obs.channelLabel) : `#${idx + 1}`,
        sublabel: `${obs.channelLabel} · ${timeTag}`,
        values: {
          analystVerified: cumVerified,
          publicProxy: cumProxy,
        },
      });
      if (obs.status === 'observed' || isManual) {
        observedMarkers.push({
          idx,
          priority: isManual ? 10 : 2,
          marker: {
            index: idx,
            badge: shortChannelTag(obs.channelLabel),
            title: `${obs.channelLabel} · ${isManual ? 'Analyst Verified' : 'Public Index Proxy'}`,
            description: obs.evidenceMetric || obs.summary.slice(0, 76),
            color: isManual ? '#0F766E' : '#64748B',
          },
        });
      }
    });

    const markers =
      observedMarkers.length <= 4
        ? observedMarkers.map((m) => m.marker)
        : observedMarkers
            .filter((_, i, arr) => i === 0 || i === arr.length - 1 || i === Math.floor(arr.length / 2) || arr[i].priority >= 10)
            .slice(0, 4)
            .map((m) => m.marker);

    return {
      data,
      series,
      markers,
      subtitle: `Single-day check sequence (${formatShortObsDate(singleDate)}) — cumulative observed signals across ${sorted.length} persisted logs`,
      sourceNote: 'All logs occurred on the same date; plotted in exact chronological log order with zero synthetic dates.',
    };
  }, [selectedProfile]);

  async function handleRunScan(target?: {
    companyId?: string;
    companyName: string;
    sector?: string;
    websiteUrl?: string;
    channels?: CommercialChannelKey[];
    expectedVersion?: number;
  }) {
    const name = (target?.companyName ?? scanName).trim();
    if (!name) {
      setNotice({ tone: 'warn', text: 'Enter a consumer brand or startup name to scan.' });
      return;
    }
    const candidateWebsite = (target?.websiteUrl ?? scanWebsite).trim();
    if (candidateWebsite && !isSafeHttpUrl(candidateWebsite)) {
      setNotice({
        tone: 'err',
        text: 'Website URL must be a valid http:// or https:// address.',
      });
      return;
    }
    setScanning(true);
    setNotice(null);
    try {
      const res = await fetch('/api/commercial-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'scan',
          companyId:
            target?.companyId ??
            (name === launchContext?.companyName ? launchContext.companyId : undefined),
          companyName: name,
          sector: target?.sector ?? scanSector,
          websiteUrl: candidateWebsite || undefined,
          thesisId: linkThesisId || undefined,
          channels: target?.channels,
          expectedVersion: target?.expectedVersion,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || `Commercial scan failed (HTTP ${res.status}).` });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => [prof, ...prev.filter((p) => p.companyId !== prof.companyId)]);
      setSelectedCompanyId(prof.companyId);
      const scannedCount =
        typeof json.scannedChannelsCount === 'number'
          ? json.scannedChannelsCount
          : target?.channels?.length ?? channels.length ?? 11;
      const observedInScan =
        typeof json.observedInScanCount === 'number'
          ? json.observedInScanCount
          : prof.observations.slice(0, scannedCount).filter((o) => o.status === 'observed').length;
      setConfirmTick((t) => t + 1);
      setNotice({
        tone: 'ok',
        text: `Scanned ${prof.companyName} across ${scannedCount} channel(s) (${observedInScan} brand-verified public match(es) · Tavily: ${json.providerStatus?.tavily ?? 'checked'}, Exa: ${json.providerStatus?.exa ?? 'checked'}).`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error running commercial signal scan.' });
    } finally {
      setScanning(false);
    }
  }

  async function handleLogManualObservation(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProfile && !scanName.trim()) {
      setNotice({ tone: 'warn', text: 'Select or enter a company first.' });
      return;
    }
    const cleanSourceUrl = obsSourceUrl.trim();
    if (cleanSourceUrl && !isSafeHttpUrl(cleanSourceUrl)) {
      setNotice({
        tone: 'err',
        text: 'Source URL must be a valid http:// or https:// link.',
      });
      return;
    }
    setSavingObs(true);
    setNotice(null);
    try {
      const res = await fetch('/api/commercial-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_observation',
          companyId: selectedProfile?.companyId,
          companyName: selectedProfile?.companyName || scanName.trim(),
          channel: obsChannel,
          status: obsStatus,
          signalNature: obsSignalNature,
          summary: obsSummary.trim(),
          evidenceMetric: obsMetric.trim() || undefined,
          sourceName: obsSourceName.trim() || 'Primary Analyst Check',
          sourceUrl: cleanSourceUrl || undefined,
          confidence: obsConfidence,
          thesisId: linkThesisId || undefined,
          expectedVersion: selectedProfile?.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          tone: 'err',
          text: json.error || `Could not log observation (HTTP ${res.status}).`,
        });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => [prof, ...prev.filter((p) => p.companyId !== prof.companyId)]);
      setSelectedCompanyId(prof.companyId);
      setObsMetric('');
      setObsSummary('');
      setObsSourceUrl('');
      setShowManualForm(false);
      setConfirmTick((t) => t + 1);
      setNotice({ tone: 'ok', text: `Logged verified commercial observation for ${prof.companyName}.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving observation.' });
    } finally {
      setSavingObs(false);
    }
  }

  async function handleLinkThesis() {
    if (!selectedProfile || !linkThesisId) return;
    setLinkingThesis(true);
    setNotice(null);
    try {
      const res = await fetch('/api/commercial-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'link_thesis',
          companyId: selectedProfile.companyId,
          thesisId: linkThesisId,
          expectedVersion: selectedProfile.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        setNotice({ tone: 'err', text: json.error || `Failed to link thesis (HTTP ${res.status}).` });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => prev.map((p) => (p.companyId === prof.companyId ? prof : p)));
      setConfirmTick((t) => t + 1);
      setNotice({
        tone: 'ok',
        text: `Linked ${prof.companyName} to "${resolveThesisTitle(linkThesisId, orgTheses)}".`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error linking thesis.' });
    } finally {
      setLinkingThesis(false);
    }
  }

  async function handleUnlinkThesis(thesisId: string) {
    if (!selectedProfile) return;
    setLinkingThesis(true);
    setNotice(null);
    try {
      const res = await fetch('/api/commercial-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'unlink_thesis',
          companyId: selectedProfile.companyId,
          thesisId,
          expectedVersion: selectedProfile.version,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        setNotice({
          tone: 'err',
          text: json.error || `Failed to unlink thesis (HTTP ${res.status}).`,
        });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => prev.map((p) => (p.companyId === prof.companyId ? prof : p)));
      setNotice({
        tone: 'ok',
        text: `Unlinked "${resolveThesisTitle(thesisId, orgTheses)}" from ${prof.companyName}.`,
      });
    } catch {
      setNotice({ tone: 'err', text: 'Network error unlinking thesis.' });
    } finally {
      setLinkingThesis(false);
    }
  }

  function toggleCompare(companyId: string) {
    setCompareIds((prev) => {
      if (prev.includes(companyId)) return prev.filter((x) => x !== companyId);
      if (prev.length >= 4) {
        setNotice({ tone: 'warn', text: 'Side-by-side comparison supports up to 4 brands at once.' });
        return prev;
      }
      return [...prev, companyId];
    });
  }

  const comparedProfiles = useMemo(
    () =>
      compareIds
        .map((id) => profiles.find((p) => p.companyId === id))
        .filter((p): p is CommercialSignalProfile => Boolean(p)),
    [compareIds, profiles]
  );

  return (
    <div className="space-y-6">
      {/* Module Identity Header */}
      <header className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[#0F766E] font-semibold">
              <Radio className="h-3.5 w-3.5 shrink-0" />
              <span>02 · Commercial Signal Radar</span>
            </div>
            <h1 className="font-serif text-2xl sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.15] text-[#111318]">
              Commercial Signal Radar
            </h1>
            <p className="max-w-[66ch] text-[13.5px] text-[#52525B] leading-relaxed">
              Verify Indian consumer brand traction across marketplace, quick-commerce, ad and statutory channels with strict organic vs. proxy separation.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[11px] tabular-nums text-[#3F3F46]">
              11 India Channels
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E7E5E0] font-mono text-[11px] tabular-nums text-[#3F3F46]">
              {profiles.length} Tracked Brand{profiles.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {/* Scan New / Existing Brand Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-3 border-t border-[#EEECE6]">
          <div className="lg:col-span-4">
            <label htmlFor="csr-scan-name" className="sr-only">
              Brand or startup name
            </label>
            <input
              id="csr-scan-name"
              type="text"
              value={scanName}
              onChange={(e) => setScanName(e.target.value)}
              placeholder="Brand or startup name (e.g. Skillmatics, Smartivity, Whole Truth)..."
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="csr-scan-sector" className="sr-only">
              Category or sector
            </label>
            <input
              id="csr-scan-sector"
              type="text"
              value={scanSector}
              onChange={(e) => setScanSector(e.target.value)}
              placeholder="Category / sector"
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <div className="lg:col-span-3">
            <label htmlFor="csr-scan-website" className="sr-only">
              Website URL (optional)
            </label>
            <input
              id="csr-scan-website"
              type="url"
              value={scanWebsite}
              onChange={(e) => setScanWebsite(e.target.value)}
              placeholder="Website URL (https://..., optional)"
              className="w-full px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>
          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleRunScan()}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium interactive-press disabled:opacity-60"
          >
            {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radio className="h-3.5 w-3.5" />}
            <span>{scanning ? 'Scanning...' : 'Scan Signals'}</span>
          </button>
        </div>

        {/* Quick pick from Shared Canonical Companies */}
        {orgCompanies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A] mr-1">
              Workspace Companies:
            </span>
            {orgCompanies.slice(0, 8).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setScanName(c.companyName);
                  setScanSector(c.sector);
                  if (profiles.some((p) => p.companyId === c.id)) {
                    setSelectedCompanyId(c.id);
                  } else {
                    void handleRunScan({
                      companyId: c.id,
                      companyName: c.companyName,
                      sector: c.sector,
                      websiteUrl: c.websiteUrl,
                    });
                  }
                }}
                className="px-2.5 py-1 rounded-md bg-[#FAF9F6] hover:bg-[#111318] text-[#3F3F46] hover:text-white border border-[#E7E5E0] interactive-press"
              >
                {c.companyName}
              </button>
            ))}
          </div>
        )}
      </header>

      {notice && (
        <div
          ref={noticeRef}
          role="status"
          className={`rounded-xl px-4 py-2.5 text-xs border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
            notice.tone === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : notice.tone === 'warn'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="self-end sm:self-auto font-mono text-[10px] underline interactive-press"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Pending Comparison Tray (1 brand selected) */}
      {comparedProfiles.length === 1 && (
        <section className="rounded-2xl bg-[#FAF9F6] border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#111318]">
            <span className="font-mono text-[10px] uppercase font-semibold tabular-nums px-2 py-0.5 rounded bg-[#111318] text-white">
              Compare Tray (1/4)
            </span>
            <span>
              <strong>{comparedProfiles[0].companyName}</strong> queued — click <strong>Compare</strong> on 1 to 3 more brands to inspect side-by-side signals.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="self-start sm:self-auto text-xs text-[#71717A] hover:text-[#111318] underline interactive-press"
          >
            Clear Tray
          </button>
        </section>
      )}

      {/* Side-by-Side Commercial Comparison Table (2-4 brands) */}
      {comparedProfiles.length >= 2 && (
        <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3.5 tab-content-enter">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-[#EEECE6]">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318]">
              Commercial Signal Comparison ({comparedProfiles.length}/4 Brands) —{' '}
              {comparedProfiles.map((p) => p.companyName).join(' vs ')}
            </div>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="self-start sm:self-auto text-xs text-[#71717A] hover:text-[#111318] interactive-press"
            >
              Clear All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EEECE6] font-mono text-[10px] uppercase tracking-[0.08em] text-[#71717A]">
                  <th className="py-2.5 pr-3 min-w-[140px]">Channel</th>
                  {comparedProfiles.map((brand) => (
                    <th key={brand.companyId} className="py-2.5 px-3 min-w-[200px]">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[#111318] font-semibold truncate">{brand.companyName}</span>
                        <button
                          type="button"
                          onClick={() => toggleCompare(brand.companyId)}
                          aria-label={`Remove ${brand.companyName} from comparison`}
                          className="p-0.5 rounded hover:bg-[#F4F2EC] text-[#71717A] hover:text-[#111318] interactive-press"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEECE6]">
                {channels.map((ch) => (
                  <tr key={ch.key} className="align-top transition-colors duration-[140ms] hover:bg-[#FAF9F5]">
                    <td className="py-3 pr-3">
                      <div className="font-medium text-[#111318]">{ch.label}</div>
                      <div className="font-mono text-[9.5px] uppercase text-[#71717A] mt-0.5">
                        {CATEGORY_LABELS[ch.category]}
                      </div>
                    </td>
                    {comparedProfiles.map((brand) => {
                      const obs = selectAuthoritativeChannelObservation(brand.observations, ch.key);
                      if (!obs) {
                        return (
                          <td key={brand.companyId} className="py-3 px-3 text-[#71717A]">
                            Not scanned
                          </td>
                        );
                      }
                      const st = STATUS_STYLES[obs.status];
                      const fr = FRESHNESS_STYLES[obs.freshness ?? computeClientObservationFreshness(obs)];
                      const nature = SIGNAL_NATURE_META[inferClientSignalNature(obs)];
                      const safeHref = obs.sourceUrl && isSafeHttpUrl(obs.sourceUrl) ? obs.sourceUrl : null;
                      return (
                        <td key={brand.companyId} className="py-3 px-3 space-y-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-semibold ${st.cls}`}>
                              {st.label}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${fr.cls}`}>
                              {fr.label}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1 font-mono text-[9.5px] text-[#52525B]">
                            <span>{obs.origin === 'analyst_verified_manual' ? 'Analyst Verified' : 'Public Scan'}</span>
                            <span>·</span>
                            <span>Conf: {obs.confidence.toUpperCase()}</span>
                          </div>
                          {obs.status === 'observed' && (
                            <span className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[9px] ${nature.cls}`}>
                              {nature.label}
                            </span>
                          )}
                          {obs.evidenceMetric && (
                            <div className="font-mono text-[10.5px] font-semibold tabular-nums text-[#0F766E]">
                              {obs.evidenceMetric}
                            </div>
                          )}
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="inline-flex items-center gap-0.5 text-[10.5px] text-[#1D4ED8] hover:underline"
                            >
                              Source <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Main Split: Tracked Brands Directory + Commercial Signal Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Directory */}
        <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-4 sm:p-5 space-y-3">
          <div className="relative">
            <label htmlFor="csr-filter-brands" className="sr-only">
              Filter scanned brands
            </label>
            <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              id="csr-filter-brands"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter scanned brands..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] transition-colors focus:outline-none focus:border-[#111318]"
            />
          </div>

          {loading ? (
            <div className="py-10 px-6 text-center text-xs text-[#71717A]">Loading signal profiles...</div>
          ) : filteredProfiles.length === 0 ? (
            <div className="py-10 px-6 text-center space-y-2.5">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <Radio className="h-4 w-4" />
              </div>
              <div className="text-xs font-semibold text-[#111318]">No brands scanned yet</div>
              <p className="text-[11.5px] text-[#71717A] leading-relaxed">
                Enter any Indian consumer brand above to scan public marketplace, Q-commerce &amp; statutory signals.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
              {filteredProfiles.map((prof) => {
                const isSelected = prof.companyId === selectedProfile?.companyId;
                const authoritativeList = channels
                  .map((ch) => selectAuthoritativeChannelObservation(prof.observations, ch.key))
                  .filter((o): o is CommercialSignalObservation => Boolean(o));
                const obsCnt = authoritativeList.filter((o) => o.status === 'observed').length;
                const verifiedCnt = authoritativeList.filter(
                  (o) => o.status === 'observed' && o.origin === 'analyst_verified_manual'
                ).length;
                const comparing = compareIds.includes(prof.companyId);
                return (
                  <div
                    key={prof.companyId}
                    className={`rounded-xl border p-3 transition-colors duration-[140ms] ${
                      isSelected
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-[#FAF9F6] hover:bg-[#FAF9F5] hover:border-[#D6D3CC] text-[#111318] border-[#E7E5E0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedCompanyId(prof.companyId)}
                        className="min-w-0 flex-1 text-left focus:outline-none focus-visible:underline interactive-press"
                      >
                        <div className="text-xs font-semibold truncate">{prof.companyName}</div>
                        <div
                          className={`text-[10.5px] truncate mt-0.5 ${
                            isSelected ? 'text-white/70' : 'text-[#71717A]'
                          }`}
                        >
                          {prof.sector} · {prof.geography}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCompare(prof.companyId)}
                        aria-pressed={comparing}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border shrink-0 interactive-press ${
                          comparing
                            ? 'bg-[#0F766E] text-white border-[#0F766E]'
                            : isSelected
                              ? 'border-white/25 text-white/80 hover:text-white'
                              : 'border-[#D6D3CC] text-[#52525B] hover:border-[#111318]'
                        }`}
                      >
                        {comparing ? 'Comparing' : 'Compare'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-current/10 font-mono text-[10px] tabular-nums">
                      <span>
                        {obsCnt}/{channels.length || 11} observed
                        {verifiedCnt > 0 ? ` · ${verifiedCnt} verified` : ''}
                      </span>
                      <span>{prof.observations.length} logs</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Commercial Signal Card & Observation Timeline */}
        <div className="lg:col-span-8 space-y-5 min-w-0">
          {!selectedProfile ? (
            <div className="rounded-2xl bg-white border border-dashed border-[#D6D3CC] shadow-[0_1px_2px_rgba(17,19,24,0.03)] py-10 px-6 text-center space-y-3">
              <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
                <Radio className="h-4 w-4" />
              </div>
              <div className="text-sm font-semibold text-[#111318]">
                Commercial Signal Card Workspace
              </div>
              <p className="text-xs text-[#71717A] max-w-md mx-auto leading-relaxed">
                Scan a brand independently above or send any startup from Thesis Tracker to monitor Amazon India, Flipkart, Nykaa, Blinkit, Zepto, Instamart, Meta Ad Library, MCA, FSSAI, BIS &amp; IP India observations.
              </p>
            </div>
          ) : (
            <div key={selectedProfile.companyId} className="space-y-5 tab-content-enter">
              {/* Signal Card Header + Cross-Module Actions */}
              <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-serif text-xl sm:text-2xl font-medium tracking-[-0.015em] text-[#111318]">
                        {selectedProfile.companyName}
                      </h2>
                      <span
                        ref={signalConfirmRef}
                        className="px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[10.5px] font-semibold tabular-nums text-[#0F766E]"
                      >
                        {selectedStats.observedCount}/{channels.length || 11} Channels Observed
                      </span>
                      <span className="font-mono text-[10.5px] tabular-nums text-[#71717A]">
                        v{selectedProfile.version}
                      </span>
                    </div>
                    <p className="text-xs text-[#52525B] mt-1 tabular-nums">
                      {selectedProfile.sector} · {selectedProfile.geography}
                      {selectedProfile.lastScannedAt &&
                        ` · Last scanned ${selectedProfile.lastScannedAt.slice(0, 16).replace('T', ' ')} UTC`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {categoryFilter !== 'all' && filteredChannels.length > 0 && (
                      <button
                        type="button"
                        disabled={scanning}
                        onClick={() =>
                          void handleRunScan({
                            companyId: selectedProfile.companyId,
                            companyName: selectedProfile.companyName,
                            sector: selectedProfile.sector,
                            websiteUrl: selectedProfile.websiteUrl,
                            channels: filteredChannels.map((c) => c.key),
                            expectedVersion: selectedProfile.version,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[11px] font-medium tabular-nums text-[#1D4ED8] interactive-press"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                        Scan {CATEGORY_LABELS[categoryFilter]} ({filteredChannels.length})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() =>
                        void handleRunScan({
                          companyId: selectedProfile.companyId,
                          companyName: selectedProfile.companyName,
                          sector: selectedProfile.sector,
                          websiteUrl: selectedProfile.websiteUrl,
                          expectedVersion: selectedProfile.version,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                      Re-Scan All
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualForm((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium interactive-press"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log Verified Check
                    </button>
                  </div>
                </div>

                {/* Epistemic Separation Strip: Verified Manual / Organic vs Weak Proxies */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-[0.08em] text-[#71717A]">Analyst Verified</div>
                    <div className="text-sm font-semibold text-[#065F46] mt-0.5">{selectedStats.verifiedManualCount}</div>
                  </div>
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-[0.08em] text-[#71717A]">Organic Demand</div>
                    <div className="text-sm font-semibold text-[#0F766E] mt-0.5">{selectedStats.organicObservedCount}</div>
                  </div>
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-[0.08em] text-[#71717A]">Statutory</div>
                    <div className="text-sm font-semibold text-[#1E40AF] mt-0.5">{selectedStats.statutoryObservedCount}</div>
                  </div>
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] px-3 py-2">
                    <div className="text-[9.5px] uppercase tracking-[0.08em] text-[#71717A]">Public / Paid Proxies</div>
                    <div className="text-sm font-semibold text-[#92400E] mt-0.5">{selectedStats.publicProxyCount}</div>
                  </div>
                </div>

                {/* Cross-Module Handoff Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-3 border-t border-[#EEECE6]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('deal-intelligence', {
                          companyId: selectedProfile.companyId,
                          companyName: selectedProfile.companyName,
                          thesisId: selectedProfile.linkedThesisIds[0] ?? linkThesisId ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <Briefcase className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      Open Deal Room
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('financial-modelling', {
                          companyId: selectedProfile.companyId,
                          companyName: selectedProfile.companyName,
                          thesisId: selectedProfile.linkedThesisIds[0] ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <Calculator className="h-3.5 w-3.5 text-[#0F766E]" />
                      Model Investment
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigateModule('ic-pack', {
                          companyId: selectedProfile.companyId,
                          companyName: selectedProfile.companyName,
                          thesisId: selectedProfile.linkedThesisIds[0] ?? null,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F5] border border-[#E2DFD7] text-[11px] font-medium text-[#111318] interactive-press"
                    >
                      <FileOutput className="h-3.5 w-3.5 text-[#1D4ED8]" />
                      Create IC Pack
                    </button>
                    {selectedProfile.linkedThesisIds.map((tid) => {
                      const title = resolveThesisTitle(tid, orgTheses);
                      return (
                        <span
                          key={tid}
                          className="inline-flex items-center rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-medium text-[#1D4ED8] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() => onNavigateModule('reader', { thesisId: tid })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 hover:bg-[#DBEAFE] max-w-[200px] interactive-press"
                            title={title}
                          >
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{title}</span>
                          </button>
                          <button
                            type="button"
                            disabled={linkingThesis}
                            onClick={() => void handleUnlinkThesis(tid)}
                            aria-label={`Unlink thesis ${title}`}
                            className="px-1.5 py-1.5 border-l border-[#BFDBFE] hover:bg-[#DBEAFE] text-[#1D4ED8] disabled:opacity-50 interactive-press"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>

                  {/* Link to Thesis selector */}
                  <div className="flex items-center gap-1.5 w-full sm:w-auto">
                    <label htmlFor="csr-link-thesis" className="sr-only">
                      Select thesis to link
                    </label>
                    <select
                      id="csr-link-thesis"
                      value={linkThesisId}
                      onChange={(e) => setLinkThesisId(e.target.value)}
                      className="flex-1 sm:flex-none px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] text-[#111318] sm:max-w-[180px]"
                    >
                      <option value="">Link to thesis...</option>
                      <option value={BENCHMARK_THESIS_ID}>{BENCHMARK_THESIS_TITLE}</option>
                      {orgTheses.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title.slice(0, 42)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!linkThesisId || linkingThesis}
                      onClick={() => void handleLinkThesis()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F4F2EC] hover:bg-[#111318] text-[#111318] hover:text-white text-[11px] font-medium disabled:opacity-40 interactive-press shrink-0"
                    >
                      <Link2 className="h-3 w-3" />
                      Link
                    </button>
                  </div>
                </div>

                {/* Manual Verified Observation Form */}
                {showManualForm && (
                  <form
                    onSubmit={(e) => void handleLogManualObservation(e)}
                    className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] p-4 space-y-3 tab-content-enter"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] font-semibold text-[#111318]">
                      Log Primary Analyst Commercial Observation (Protected From Automated Overwrites)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label htmlFor="csr-obs-channel" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Channel
                        </label>
                        <select
                          id="csr-obs-channel"
                          value={obsChannel}
                          onChange={(e) => setObsChannel(e.target.value as CommercialChannelKey)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        >
                          {channels.map((ch) => (
                            <option key={ch.key} value={ch.key}>
                              {ch.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="csr-obs-status" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Status
                        </label>
                        <select
                          id="csr-obs-status"
                          value={obsStatus}
                          onChange={(e) => setObsStatus(e.target.value as SignalObservationStatus)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        >
                          <option value="observed">Observed</option>
                          <option value="not_found_publicly">Not Found</option>
                          <option value="unavailable_needs_access">Unavailable / Gated</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="csr-obs-nature" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Signal Nature
                        </label>
                        <select
                          id="csr-obs-nature"
                          value={obsSignalNature}
                          onChange={(e) => setObsSignalNature(e.target.value as SignalNature)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        >
                          <option value="organic_demand">Organic Demand</option>
                          <option value="catalog_presence">Catalog Presence</option>
                          <option value="statutory_registry">Statutory Registry</option>
                          <option value="paid_acquisition">Paid Acquisition (Ads)</option>
                          <option value="pr_self_reported">PR / Self-Reported</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="csr-obs-confidence" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Confidence
                        </label>
                        <select
                          id="csr-obs-confidence"
                          value={obsConfidence}
                          onChange={(e) => setObsConfidence(e.target.value as 'high' | 'medium' | 'low')}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        >
                          <option value="high">High Confidence</option>
                          <option value="medium">Medium Confidence</option>
                          <option value="low">Low Confidence</option>
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label htmlFor="csr-obs-source" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Source Provenance
                        </label>
                        <input
                          id="csr-obs-source"
                          type="text"
                          required
                          value={obsSourceName}
                          onChange={(e) => setObsSourceName(e.target.value)}
                          placeholder="e.g. Blinkit Koramangala app check"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="csr-obs-metric" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Observed Figure
                        </label>
                        <input
                          id="csr-obs-metric"
                          type="text"
                          value={obsMetric}
                          onChange={(e) => setObsMetric(e.target.value)}
                          placeholder="e.g. 14 SKUs live, 4.4★ (1,200 reviews)"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="csr-obs-url" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                          Source URL (http/https)
                        </label>
                        <input
                          id="csr-obs-url"
                          type="url"
                          value={obsSourceUrl}
                          onChange={(e) => setObsSourceUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="csr-obs-summary" className="block text-[10px] font-mono uppercase text-[#52525B] mb-1">
                        Observation Summary
                      </label>
                      <textarea
                        id="csr-obs-summary"
                        required
                        rows={2}
                        value={obsSummary}
                        onChange={(e) => setObsSummary(e.target.value)}
                        placeholder="Exact observation summary, SKU/pricing note, or regulatory license number verified..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-[#52525B] hover:text-[#111318] interactive-press"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingObs}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white text-xs font-medium disabled:opacity-50 interactive-press"
                      >
                        {savingObs ? 'Saving...' : 'Save Observation'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Chronological Signal-Evidence Accumulation Chart (rendered strictly when >= 2 persisted observations exist) */}
              {evidenceTimeline && (
                <BklitAreaChart
                  eyebrow="Observation Freshness & Evidence Accumulation"
                  title={`${selectedProfile.companyName} — Verified vs. Public Proxy Evidence`}
                  subtitle={evidenceTimeline.subtitle}
                  data={evidenceTimeline.data}
                  series={evidenceTimeline.series}
                  markers={evidenceTimeline.markers}
                  height={190}
                  yAxisFormatter={(v) => String(Math.round(v))}
                  valueFormatter={(v) => {
                    const n = Math.round(v);
                    return `${n} signal${n === 1 ? '' : 's'}`;
                  }}
                  sourceNote={evidenceTimeline.sourceNote}
                  ariaLabel={`Chronological commercial signal evidence accumulation for ${selectedProfile.companyName} separating Analyst Verified from Public Index Proxy observations`}
                />
              )}

              {/* Channel Filter Strip */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'marketplace', 'qcommerce', 'brand_activity', 'regulatory_corporate'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border interactive-press ${
                        categoryFilter === cat
                          ? 'bg-[#111318] text-white border-[#111318]'
                          : 'bg-white text-[#52525B] border-[#E7E5E0] hover:border-[#C8C4BA] hover:bg-[#FAF9F5]'
                      }`}
                    >
                      {cat === 'all' ? 'All 11 Channels' : CATEGORY_LABELS[cat]}
                    </button>
                  )
                )}
              </div>

              {/* Channel-by-Channel Commercial Signal Cards */}
              <section ref={channelGridRef} className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredChannels.map((ch) => {
                  const obs = authoritativeByChannel.get(ch.key);
                  const st = obs ? STATUS_STYLES[obs.status] : STATUS_STYLES.unavailable_needs_access;
                  const freshness = obs
                    ? obs.freshness ?? computeClientObservationFreshness(obs)
                    : null;
                  const natureMeta = obs ? SIGNAL_NATURE_META[inferClientSignalNature(obs)] : null;
                  const safeHref = obs?.sourceUrl && isSafeHttpUrl(obs.sourceUrl) ? obs.sourceUrl : null;
                  return (
                    <article
                      key={ch.key}
                      data-motion-channel
                      className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] hover:border-[#D6D3CC] transition-colors duration-[140ms] p-4 flex flex-col justify-between gap-3 min-w-0"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#111318]">{ch.label}</div>
                            <div className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-[#71717A] mt-0.5">
                              {CATEGORY_LABELS[ch.category]}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                            <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${st.cls}`}>
                              {st.label}
                            </span>
                            {freshness && (
                              <span
                                className={`px-1.5 py-0.5 rounded-md border font-mono text-[9.5px] font-medium ${FRESHNESS_STYLES[freshness].cls}`}
                              >
                                {FRESHNESS_STYLES[freshness].label}
                              </span>
                            )}
                          </div>
                        </div>
                        {obs && obs.status === 'observed' && natureMeta && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${natureMeta.cls}`}>
                              {natureMeta.label}
                            </span>
                            {obs.origin === 'analyst_verified_manual' && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#0F766E] font-medium">
                                <CheckCircle2 className="h-3 w-3" /> Analyst Verified
                              </span>
                            )}
                          </div>
                        )}
                        {obs?.evidenceMetric && (
                          <div className="font-mono text-xs font-semibold tabular-nums text-[#0F766E] bg-[#ECFDF5]/60 border border-[#A7F3D0]/70 rounded-lg px-2.5 py-1.5">
                            {obs.evidenceMetric}
                          </div>
                        )}
                        <p className="text-xs text-[#3F3F46] leading-relaxed">
                          {obs ? obs.summary : `No scan recorded for ${ch.label} yet.`}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-[#EEECE6] space-y-1 text-[10.5px] text-[#71717A]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span>
                            Source: <strong className="text-[#3F3F46]">{obs?.sourceName || 'Pending'}</strong>
                            {obs && ` · Conf: ${obs.confidence.toUpperCase()}`}
                          </span>
                          {safeHref && (
                            <a
                              href={safeHref}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="inline-flex items-center gap-0.5 text-[#1D4ED8] hover:underline"
                            >
                              Verify <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                        {obs && (
                          <div className="flex items-center gap-1 text-[10px] font-mono tabular-nums">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>
                              Observed {obs.observedAt.slice(0, 10)}
                              {obs.sourcePublishedAt ? ` · Source dated ${obs.sourcePublishedAt}` : ''}
                              {' · '}
                              {obs.origin === 'analyst_verified_manual' ? 'Analyst Verified' : 'Public Scan'}
                            </span>
                          </div>
                        )}
                        <div className="flex items-start gap-1 text-[10px] text-[#71717A]">
                          <AlertCircle className="h-3 w-3 shrink-0 mt-0.5 text-[#A1A1AA]" />
                          <span>Limitation: {obs?.limitations || ch.limitationNote}</span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>

              {/* Historical Commercial Observations Log */}
              <section className="rounded-2xl bg-white border border-[#E7E5E0] shadow-[0_1px_2px_rgba(17,19,24,0.03)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold tabular-nums text-[#111318] flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    Historical Observations Timeline ({selectedProfile.observations.length})
                  </div>
                </div>
                <div className="divide-y divide-[#EEECE6] max-h-64 overflow-y-auto">
                  {selectedProfile.observations.slice(0, 25).map((obs) => {
                    const fr = FRESHNESS_STYLES[obs.freshness ?? computeClientObservationFreshness(obs)];
                    const nature = SIGNAL_NATURE_META[inferClientSignalNature(obs)];
                    const safeHref = obs.sourceUrl && isSafeHttpUrl(obs.sourceUrl) ? obs.sourceUrl : null;
                    return (
                      <div
                        key={obs.id}
                        className="py-2.5 px-2 -mx-2 rounded-lg transition-colors duration-[140ms] hover:bg-[#FAF9F5] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#111318]">{obs.channelLabel}</span>
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${STATUS_STYLES[obs.status].cls}`}>
                              {STATUS_STYLES[obs.status].label}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${fr.cls}`}>
                              {fr.label}
                            </span>
                            {obs.status === 'observed' && (
                              <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${nature.cls}`}>
                                {nature.label}
                              </span>
                            )}
                            {obs.origin === 'analyst_verified_manual' && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-[#0F766E] font-medium">
                                <CheckCircle2 className="h-3 w-3" /> Verified
                              </span>
                            )}
                          </div>
                          <p className="text-[#3F3F46] line-clamp-2">{obs.summary}</p>
                          <div className="text-[10.5px] text-[#71717A] tabular-nums">
                            {obs.sourceName} · Recorded by {obs.recordedBy} · {obs.observedAt.slice(0, 16).replace('T', ' ')} UTC
                            {obs.sourcePublishedAt ? ` · Published ${obs.sourcePublishedAt}` : ''}
                          </div>
                        </div>
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="shrink-0 text-[11px] text-[#1D4ED8] hover:underline"
                          >
                            Source ↗
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
