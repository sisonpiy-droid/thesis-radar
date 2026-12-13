'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Building2,
  CheckCircle2,
  Columns,
  Compass,
  ExternalLink,
  History,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import type { EpistemicClassV4 } from '@/lib/platform/evidenceGraph';
import type { CriterionScoreValue, RubricCriterionKey } from '@/lib/radar/v3Types';
import type {
  CompanyComparisonMatrixV4,
  CompanyDecisionRationaleV5,
  CompanyIntelligenceProfileV4,
  CompanyWatchlistStatusV4,
  ReconsiderationTriggerV4,
} from '@/lib/radar/v4Types';

type ProfilesTab = 'profiles' | 'compare' | 'watchlist' | 'discover';
type DispositionFilter = 'all' | CompanyDecisionRationaleV5['disposition'];

interface DeepDiveAdapterStatusUi {
  adapter: 'firecrawl' | 'ssrf_html' | 'exa' | 'tavily' | 'gemini';
  label: string;
  status: 'ok' | 'fallback' | 'unconnected' | 'degraded' | 'blocked_ssrf' | 'offline_disabled' | 'skipped';
  itemsCount: number;
  latencyMs: number;
  note: string;
  modelUsed?: string;
}

interface CompanyDeepDiveResultUi {
  ok: true;
  profile: CompanyIntelligenceProfileV4;
  deepDiveAt: string;
  adapterStatuses: DeepDiveAdapterStatusUi[];
  sourcesRetrievedCount: number;
  newEvidenceSourcesAdded: number;
  signalsDelta: {
    verifiedBefore: number;
    verifiedAfter: number;
    newVerified: number;
    unverifiedBefore: number;
    unverifiedAfter: number;
    newUnverified: number;
  };
  scoreDelta: {
    opportunityQualityBefore: number | null;
    opportunityQualityAfter: number | null;
    evidenceConfidenceBefore: number;
    evidenceConfidenceAfter: number;
    bandBefore: [number, number] | null;
    bandAfter: [number, number];
    bandWidthDelta: number | null;
    bandNarrowed: boolean;
  };
  llmUsed: boolean;
  modelUsed: string;
  summary: string;
}

const ADAPTER_PILL_STYLE: Record<DeepDiveAdapterStatusUi['status'], string> = {
  ok: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/35',
  fallback: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/35',
  unconnected: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]',
  degraded: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  blocked_ssrf: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  offline_disabled: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]',
  skipped: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]',
};

const DISPOSITION_META: Record<
  CompanyDecisionRationaleV5['disposition'],
  { label: string; badge: string; activePill: string }
> = {
  shortlisted: {
    label: 'Shortlisted',
    badge: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
    activePill: 'bg-[#0F766E] text-white border-[#0F766E]',
  },
  diligence_flag: {
    label: 'Diligence Flag',
    badge: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
    activePill: 'bg-[#1D4ED8] text-white border-[#1D4ED8]',
  },
  safe_bucket: {
    label: 'Safe Bucket',
    badge: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
    activePill: 'bg-[#B45309] text-white border-[#B45309]',
  },
  rejected: {
    label: 'Rejected',
    badge: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30',
    activePill: 'bg-[#B91C1C] text-white border-[#B91C1C]',
  },
};

const SIGNAL_CATEGORY_LABELS: Record<string, string> = {
  funding: 'Funding',
  hiring: 'Hiring',
  product: 'Product',
  distribution: 'Distribution',
  founder: 'Founder',
  regulatory: 'Regulatory',
  market_chatter: 'Market Chatter',
};

const WATCHLIST_LABELS: Record<CompanyWatchlistStatusV4, { label: string; badge: string }> = {
  active: { label: 'Active', badge: 'bg-[#F1F5F9] text-[#334155] border-[#CBD5E1]' },
  diligence_priority: { label: 'Diligence Priority', badge: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30' },
  reconsideration_watchlist: { label: 'Reconsideration Watchlist', badge: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30' },
  passed: { label: 'Passed', badge: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30' },
  benchmark_only: { label: 'Quality Benchmark', badge: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30' },
};

const EPISTEMIC_SHORT: Record<EpistemicClassV4, string> = {
  independently_verified_fact: 'IVF',
  primary_source_statement: 'PSS',
  company_reported_information: 'CRI',
  founder_reported_information: 'FRI',
  secondary_estimate: 'SEC',
  analytical_inference: 'INF',
  user_provided_assumption: 'UPA',
  hypothetical_scenario: 'HYP',
  unknown_information: 'UNK',
};

const CRITERIA_KEYS: RubricCriterionKey[] = ['RQ', 'MO', 'UE', 'CA', 'FM', 'DA', 'VF'];

import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';

export function CompanyProfilesV4View({
  onOpenReferenceBenchmark,
  onOpenCrossModule,
}: {
  onOpenReferenceBenchmark?: () => void;
  onOpenCrossModule?: (
    target: 'commercial-signals' | 'deal-intelligence' | 'financial-modelling' | 'ic-pack',
    ctx: CrossModuleLaunchContext
  ) => void;
} = {}) {
  const [activeTab, setActiveTab] = useState<ProfilesTab>('profiles');
  const [profiles, setProfiles] = useState<CompanyIntelligenceProfileV4[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CompanyWatchlistStatusV4>('all');
  const [dispositionFilter, setDispositionFilter] = useState<DispositionFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<CompanyComparisonMatrixV4 | null>(null);
  const [comparing, setComparing] = useState(false);

  // Override & Watchlist state
  const [overrideCriterion, setOverrideCriterion] = useState<RubricCriterionKey>('UE');
  const [overrideScore, setOverrideScore] = useState<CriterionScoreValue>(4);
  const [overrideRationale, setOverrideRationale] = useState('');
  const [overrideValidationErr, setOverrideValidationErr] = useState<string | null>(null);
  const [savingOverride, setSavingOverride] = useState(false);

  const [wlStatus, setWlStatus] = useState<CompanyWatchlistStatusV4>('reconsideration_watchlist');
  const [triggerMetric, setTriggerMetric] = useState('');
  const [triggerThreshold, setTriggerThreshold] = useState('');
  const [triggerRationale, setTriggerRationale] = useState('');
  const [savingWatchlist, setSavingWatchlist] = useState(false);

  // Discovery 2.0 & Manual Upsert state
  const [discIndustry, setDiscIndustry] = useState('Indian Pet Nutrition');
  const [discGeo, setDiscGeo] = useState('India');
  const [discSeedCsv, setDiscSeedCsv] = useState('');
  const [discUrls, setDiscUrls] = useState('');
  const [discLivePublic, setDiscLivePublic] = useState(true);
  const [discovering, setDiscovering] = useState(false);

  const [newName, setNewName] = useState('');
  const [newWebsite, setNewWebsite] = useState('');
  const [newSector, setNewSector] = useState('');
  const [newGeo, setNewGeo] = useState('India');
  const [newStage, setNewStage] = useState('Seed');
  const [newSummary, setNewSummary] = useState('');
  const [addingManual, setAddingManual] = useState(false);

  // Feature #1: 1-Click Live Startup Deep-Dive state
  const [deepDivingId, setDeepDivingId] = useState<string | null>(null);
  const [deepDiveById, setDeepDiveById] = useState<Record<string, CompanyDeepDiveResultUi>>({});

  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/companies/profiles', { cache: 'no-store' });
      if (!res.ok) {
        setNotice({ text: 'Could not load company profiles.', tone: 'err' });
        return;
      }
      const data = await res.json();
      const list = Array.isArray(data.profiles) ? (data.profiles as CompanyIntelligenceProfileV4[]) : [];
      setProfiles(list);
      setSelectedId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0]?.id ?? null));
    } catch {
      setNotice({ text: 'Network error loading company profiles.', tone: 'err' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const dispositionCounts = useMemo(() => {
    const counts: Record<DispositionFilter, number> = {
      all: profiles.length,
      shortlisted: 0,
      diligence_flag: 0,
      safe_bucket: 0,
      rejected: 0,
    };
    for (const p of profiles) {
      const disp = p.latestScoreV4?.decisionRationaleV5?.disposition;
      if (disp && disp in counts) {
        counts[disp] += 1;
      }
    }
    return counts;
  }, [profiles]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (statusFilter !== 'all' && p.watchlistStatus !== statusFilter) return false;
      if (dispositionFilter !== 'all') {
        const disp = p.latestScoreV4?.decisionRationaleV5?.disposition;
        if (disp !== dispositionFilter) return false;
      }
      if (!q) return true;
      return (
        p.companyName.toLowerCase().includes(q) ||
        p.sector.toLowerCase().includes(q) ||
        p.geography.toLowerCase().includes(q) ||
        p.businessSummary.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchQuery, statusFilter, dispositionFilter]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? filteredProfiles[0] ?? null,
    [profiles, selectedId, filteredProfiles]
  );

  useEffect(() => {
    if (selectedProfile) {
      setWlStatus(selectedProfile.watchlistStatus);
      setTriggerMetric('');
      setTriggerThreshold('');
      setTriggerRationale('');
    }
  }, [selectedProfile]);

  const selectedCriterionCurrentScore = useMemo(() => {
    const evalItem = selectedProfile?.latestScoreV4?.criterionEvaluations.find(
      (c) => c.criterionKey === overrideCriterion
    );
    return evalItem?.score ?? 'U';
  }, [selectedProfile, overrideCriterion]);

  const watchlistProfiles = useMemo(
    () =>
      profiles.filter(
        (p) =>
          p.watchlistStatus === 'reconsideration_watchlist' ||
          p.watchlistStatus === 'passed' ||
          p.latestScoreV4?.decisionRationaleV5?.disposition === 'safe_bucket'
      ),
    [profiles]
  );

  function toggleCompareId(id: string) {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(0, 6)));
  }

  async function handleBuildComparison() {
    setComparing(true);
    setNotice(null);
    try {
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'compare',
          companyIds: compareIds.length > 0 ? compareIds : profiles.slice(0, 6).map((p) => p.id),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Comparison failed.');
      setMatrix(data.comparisonMatrix as CompanyComparisonMatrixV4);
      setActiveTab('compare');
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Comparison error.', tone: 'err' });
    } finally {
      setComparing(false);
    }
  }

  async function handleRecordOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProfile) return;
    const trimmedRationale = overrideRationale.trim();
    if (trimmedRationale.length < 6) {
      setOverrideValidationErr(
        'Mandatory partner rationale required (at least 6 characters explaining the evidence behind this score override).'
      );
      return;
    }
    setOverrideValidationErr(null);
    setSavingOverride(true);
    setNotice(null);
    try {
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'override',
          companyId: selectedProfile.id,
          criterionKey: overrideCriterion,
          overriddenScore: overrideScore,
          rationale: trimmedRationale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Override failed.');
      setOverrideRationale('');
      setNotice({
        text: `Recorded partner override on ${selectedProfile.companyName}: ${overrideCriterion} ${selectedCriterionCurrentScore} → ${overrideScore} (audit trail updated).`,
        tone: 'ok',
      });
      await loadProfiles();
      setSelectedId(selectedProfile.id);
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Override failed.', tone: 'err' });
    } finally {
      setSavingOverride(false);
    }
  }

  async function handleUpdateWatchlist(companyId: string, status: CompanyWatchlistStatusV4, addTrigger?: ReconsiderationTriggerV4) {
    setSavingWatchlist(true);
    setNotice(null);
    try {
      const target = profiles.find((p) => p.id === companyId);
      const triggers = addTrigger
        ? [...(target?.reconsiderationTriggers ?? []), addTrigger]
        : target?.reconsiderationTriggers;
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'watchlist',
          companyId,
          watchlistStatus: status,
          reconsiderationTriggers: triggers,
          reason: addTrigger?.rationale || `Updated watchlist status to ${status}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Watchlist update failed.');
      setNotice({ text: `Updated ${target?.companyName ?? 'company'} → ${WATCHLIST_LABELS[status].label}.`, tone: 'ok' });
      await loadProfiles();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Watchlist update error.', tone: 'err' });
    } finally {
      setSavingWatchlist(false);
    }
  }

  async function handleRunDiscovery(e: React.FormEvent) {
    e.preventDefault();
    if (!discIndustry.trim()) return;
    setDiscovering(true);
    setNotice(null);
    try {
      const targetCompanyUrls = discUrls
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'discover',
          industry: discIndustry.trim(),
          geography: discGeo.trim() || 'India',
          seedCompaniesCsv: discSeedCsv.trim() || undefined,
          targetCompanyUrls: targetCompanyUrls.length > 0 ? targetCompanyUrls : undefined,
          enableLivePublicDiscovery: discLivePublic,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Discovery run failed.');
      setNotice({
        text: `Discovery 2.0 completed: ${data.profiles?.length ?? 0} canonical profile(s) upserted & scored across 5 V4 dimensions.`,
        tone: 'ok',
      });
      await loadProfiles();
      setActiveTab('profiles');
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Discovery failed.', tone: 'err' });
    } finally {
      setDiscovering(false);
    }
  }

  async function handleAddSingleCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setAddingManual(true);
    setNotice(null);
    try {
      const res = await fetch('/api/companies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert',
          companyName: newName.trim(),
          websiteUrl: newWebsite.trim() || undefined,
          sector: newSector.trim() || 'Venture',
          geography: newGeo.trim() || 'India',
          stage: newStage.trim() || 'Unknown',
          businessSummary: newSummary.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add company.');
      setNewName('');
      setNewWebsite('');
      setNewSummary('');
      setNotice({ text: `Created living intelligence profile for ${data.profile.companyName}.`, tone: 'ok' });
      await loadProfiles();
      setSelectedId(data.profile.id);
      setActiveTab('profiles');
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Add failed.', tone: 'err' });
    } finally {
      setAddingManual(false);
    }
  }

  async function handleDeepDiveCompany(profile: CompanyIntelligenceProfileV4) {
    if (deepDivingId) return;
    setDeepDivingId(profile.id);
    setSelectedId(profile.id);
    setNotice(null);
    try {
      const res = await fetch('/api/companies/profiles/deep-dive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profileId: profile.id,
          companyName: profile.companyName,
          websiteUrl: profile.websiteUrl,
          sector: profile.sector,
          geography: profile.geography,
        }),
      });
      const data = (await res.json()) as CompanyDeepDiveResultUi & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Company deep-dive failed.');

      setDeepDiveById((prev) => ({ ...prev, [data.profile.id]: data }));
      setProfiles((prev) =>
        prev.map((p) => (p.id === data.profile.id ? data.profile : p))
      );

      const sigMsg = `+${data.signalsDelta.newVerified} verified, +${data.signalsDelta.newUnverified} unverified signal(s) merged`;
      const bandMsg = data.scoreDelta.bandNarrowed
        ? `uncertainty band narrowed by ${Math.abs(data.scoreDelta.bandWidthDelta ?? 0)} pts → [${data.scoreDelta.bandAfter[0]}–${data.scoreDelta.bandAfter[1]}]`
        : `band [${data.scoreDelta.bandAfter[0]}–${data.scoreDelta.bandAfter[1]}] · Confidence ${data.scoreDelta.evidenceConfidenceBefore}% → ${data.scoreDelta.evidenceConfidenceAfter}%`;

      setNotice({
        text: `Deep-Dive complete for ${data.profile.companyName}: ${sigMsg} (${data.sourcesRetrievedCount} live source(s)); ${bandMsg}.`,
        tone: 'ok',
      });
      await loadProfiles();
      setSelectedId(data.profile.id);
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Company deep-dive failed.',
        tone: 'err',
      });
    } finally {
      setDeepDivingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] font-medium">
              Company Intelligence &amp; Investment Scoring
            </span>
            <h1 className="editorial-heading text-[26px] font-normal text-[#111318] mt-0.5 leading-tight">
              Company Profiles &amp; Scoring Matrix
            </h1>
            <p className="text-xs text-[#52525B] mt-1 max-w-3xl">
              Evaluate target companies across five independent axes (Opportunity Quality, Evidence Confidence, Fund Fit, Research Completeness, Investment Actionability) with audited partner overrides.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadProfiles()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs text-[#111318] transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={comparing || profiles.length === 0}
              onClick={() => void handleBuildComparison()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-medium text-xs disabled:opacity-45 transition"
            >
              {comparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Columns className="h-3.5 w-3.5" />}
              Compare Selected ({compareIds.length || Math.min(profiles.length, 6)})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#E6E4DE]">
          {(
            [
              { id: 'profiles', label: `Living Profiles (${profiles.length})`, icon: Building2 },
              { id: 'compare', label: 'Side-by-Side Comparison Matrix', icon: Columns },
              { id: 'watchlist', label: `Reconsideration & Safe Bucket (${watchlistProfiles.length})`, icon: Bookmark },
              { id: 'discover', label: 'Discover / Add Companies', icon: Compass },
            ] as Array<{ id: ProfilesTab; label: string; icon: React.ComponentType<{ className?: string }> }>
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  activeTab === t.id
                    ? 'bg-[#111318] text-white font-semibold'
                    : 'bg-[#F4F2EC] text-[#52525B] hover:text-[#111318]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            className={`rounded-xl px-3.5 py-2 text-xs border ${
              notice.tone === 'ok'
                ? 'bg-[#0F766E]/10 border-[#0F766E]/35 text-[#0F172A]'
                : 'bg-[#B91C1C]/10 border-[#B91C1C]/35 text-[#0F172A]'
            }`}
          >
            {notice.text}
          </div>
        )}
      </section>

      {/* TAB 1: LIVING PROFILES */}
      {activeTab === 'profiles' && (
        <div className="space-y-4">
          {/* Disposition Filter Pills + Search + Watchlist Filter */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter companies by disposition">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'shortlisted', label: 'Shortlisted' },
                  { id: 'diligence_flag', label: 'Diligence Flag' },
                  { id: 'safe_bucket', label: 'Safe Bucket' },
                  { id: 'rejected', label: 'Rejected' },
                ] as Array<{ id: DispositionFilter; label: string }>
              ).map((pill) => {
                const active = dispositionFilter === pill.id;
                const activeCls =
                  pill.id === 'all'
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : DISPOSITION_META[pill.id].activePill;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDispositionFilter(pill.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition ${
                      active
                        ? `${activeCls} font-semibold`
                        : 'bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC] hover:border-[#CBD5E1]'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums px-1.5 py-0.2 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      {dispositionCounts[pill.id]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="h-3.5 w-3.5 text-[#64748B] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter profiles by company, sector, or geography..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | CompanyWatchlistStatusV4)}
                className="px-3 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="all">All Watchlist Statuses</option>
                <option value="diligence_priority">Diligence Priority</option>
                <option value="active">Active</option>
                <option value="reconsideration_watchlist">Reconsideration Watchlist</option>
                <option value="benchmark_only">Quality Benchmark</option>
                <option value="passed">Passed</option>
              </select>
            </div>
          </div>

          {filteredProfiles.length === 0 ? (
            <div className="espresso-card rounded-2xl p-8 text-center space-y-2">
              <div className="font-display text-sm font-semibold text-[#0F172A]">
                {profiles.length === 0
                  ? 'No living company intelligence profiles in this workspace yet'
                  : 'No companies match the current disposition or search filter'}
              </div>
              <p className="text-xs text-[#64748B] max-w-lg mx-auto">
                {profiles.length === 0
                  ? 'Add target startups or run sector discovery to build private company dossiers — or inspect the 32 core companies profiled in the Indian Kids’ Toys reference benchmark (part of the 64-firm screen: 32 core + 25 unfunded sweep + 7 deep-screened challengers).'
                  : 'Reset the disposition filter pills or search query to inspect the full screened universe.'}
              </p>
              {profiles.length === 0 ? (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('discover')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-medium text-xs transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Discover or Add Companies
                  </button>
                  {onOpenReferenceBenchmark && (
                    <button
                      type="button"
                      onClick={onOpenReferenceBenchmark}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[#111318] font-medium text-xs transition"
                    >
                      Inspect Toys Benchmark (32 core of 64 screened)
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDispositionFilter('all');
                    setStatusFilter('all');
                    setSearchQuery('');
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] font-semibold text-xs transition"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Left Dense Table */}
              <div className="xl:col-span-6 espresso-card rounded-2xl p-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#64748B] font-mono text-[10px] uppercase border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-2 py-2">Cmp</th>
                      <th className="px-2 py-2">Company</th>
                      <th className="px-2 py-2">Disposition</th>
                      <th className="px-2 py-2 text-right">Qual.</th>
                      <th className="px-2 py-2 text-right">Conf.</th>
                      <th className="px-2 py-2 text-right">Fit</th>
                      <th className="px-2 py-2 text-right">Unk.</th>
                      <th className="px-2 py-2 text-right">Deep-Dive</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredProfiles.map((p) => {
                      const dims = p.latestScoreV4?.dimensions;
                      const disp = p.latestScoreV4?.decisionRationaleV5?.disposition;
                      const dispMeta = disp ? DISPOSITION_META[disp] : null;
                      const wl = WATCHLIST_LABELS[p.watchlistStatus] ?? WATCHLIST_LABELS.active;
                      const isSel = selectedProfile?.id === p.id;
                      const overrideCount = p.latestScoreV4?.overrides?.length ?? 0;
                      const isRowDiving = deepDivingId === p.id;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedId(p.id)}
                          className={`cursor-pointer transition ${isSel ? 'bg-[#1D4ED8]/[0.06]' : 'hover:bg-[#F8FAFC]'}`}
                        >
                          <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={compareIds.includes(p.id)}
                              onChange={() => toggleCompareId(p.id)}
                              aria-label={`Select ${p.companyName} for comparison`}
                              className="accent-[#1D4ED8]"
                            />
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="font-semibold text-[#0F172A] flex items-center gap-1.5 flex-wrap">
                              <span>{p.companyName}</span>
                              {overrideCount > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-[#1D4ED8]/10 text-[#1D4ED8] font-mono text-[9px]">
                                  {overrideCount} OVR
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#64748B]">
                              {p.sector} · {p.stage} · {p.geography}
                            </div>
                          </td>
                          <td className="px-2 py-2.5">
                            {dispMeta ? (
                              <span className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-semibold whitespace-nowrap ${dispMeta.badge}`}>
                                {dispMeta.label}
                              </span>
                            ) : (
                              <span className={`inline-block px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase whitespace-nowrap ${wl.badge}`}>
                                {wl.label}
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums font-bold text-[#0F766E]">
                            {dims?.opportunityQuality !== null && dims?.opportunityQuality !== undefined
                              ? dims.opportunityQuality
                              : 'UNK'}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#B45309]">
                            {dims ? `${dims.evidenceConfidence}%` : 'n/a'}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#1D4ED8]">
                            {dims ? dims.fundFit : 'n/a'}
                          </td>
                          <td className="px-2 py-2.5 text-right font-mono tabular-nums text-[#B91C1C]">
                            {p.knownUnknowns.length}
                          </td>
                          <td className="px-2 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              disabled={Boolean(deepDivingId)}
                              onClick={() => void handleDeepDiveCompany(p)}
                              title={`Run 1-Click Live Deep-Dive on ${p.companyName} (Firecrawl + Exa + Gemini)`}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1D4ED8]/10 hover:bg-[#1D4ED8] text-[#1D4ED8] hover:text-white border border-[#1D4ED8]/30 font-mono text-[10px] font-semibold disabled:opacity-50 transition whitespace-nowrap"
                            >
                              {isRowDiving ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              {isRowDiving ? 'Diving...' : 'Dive'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Right Living Profile Inspector */}
              {selectedProfile && (
                <div className="xl:col-span-6 espresso-card rounded-2xl p-5 space-y-4">
                  {/* Profile Title & Disposition Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E2E8F0] pb-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg font-bold text-[#0F172A]">
                          {selectedProfile.companyName}
                        </h2>
                        {selectedProfile.latestScoreV4?.decisionRationaleV5 && (
                          <span
                            className={`px-2 py-0.5 rounded-full border font-mono text-[10px] uppercase font-semibold ${
                              DISPOSITION_META[selectedProfile.latestScoreV4.decisionRationaleV5.disposition].badge
                            }`}
                          >
                            {DISPOSITION_META[selectedProfile.latestScoreV4.decisionRationaleV5.disposition].label}
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-[#64748B] mt-0.5">
                        {selectedProfile.sector} · {selectedProfile.stage} · {selectedProfile.geography}
                      </div>
                      {selectedProfile.websiteUrl && (
                        <a
                          href={selectedProfile.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-[#1D4ED8] mt-1 hover:underline break-all"
                        >
                          {selectedProfile.websiteUrl} <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      )}
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <button
                        type="button"
                        disabled={Boolean(deepDivingId)}
                        onClick={() => void handleDeepDiveCompany(selectedProfile)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs shadow-sm disabled:opacity-60 transition"
                      >
                        {deepDivingId === selectedProfile.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {deepDivingId === selectedProfile.id
                          ? 'Running Live Deep-Dive...'
                          : 'Deep-Dive Company (Firecrawl + Exa + Gemini)'}
                      </button>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {selectedProfile.latestScoreV4?.stealthProtected && (
                          <span className="px-2 py-0.5 rounded bg-[#0F766E]/10 border border-[#0F766E]/30 font-mono text-[9px] font-semibold text-[#0F766E]">
                            STEALTH PROTECTED
                          </span>
                        )}
                        {selectedProfile.latestScoreV4 && (
                          <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] tabular-nums text-[#334155]">
                            Band [{selectedProfile.latestScoreV4.scoreBandLow}–{selectedProfile.latestScoreV4.scoreBandHigh}] ·{' '}
                            {selectedProfile.latestScoreV4.knownWeightPct}% known
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Feature #1: Live Deep-Dive Source Status Pills & Delta Telemetry */}
                  {(deepDivingId === selectedProfile.id || deepDiveById[selectedProfile.id]) && (() => {
                    const isRunning = deepDivingId === selectedProfile.id;
                    const lastDive = deepDiveById[selectedProfile.id];
                    return (
                      <div className="rounded-xl border border-[#1D4ED8]/25 bg-[#1D4ED8]/[0.04] p-3 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#1D4ED8] flex items-center gap-1.5">
                            {isRunning ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            {isRunning
                              ? 'Querying Firecrawl, Exa & Gemini in parallel (SSRF-guarded)...'
                              : `Latest Live Deep-Dive · ${lastDive.deepDiveAt.slice(0, 16).replace('T', ' ')} UTC`}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isRunning
                              ? ['Firecrawl', 'Exa', 'Gemini'].map((lbl) => (
                                  <span
                                    key={lbl}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#1D4ED8]/30 bg-white font-mono text-[10px] text-[#1D4ED8] animate-pulse"
                                  >
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                    {lbl}
                                  </span>
                                ))
                              : lastDive.adapterStatuses
                                  .filter((s) => ['firecrawl', 'exa', 'tavily', 'gemini'].includes(s.adapter))
                                  .map((st) => (
                                    <span
                                      key={st.adapter}
                                      title={st.note}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] font-medium ${ADAPTER_PILL_STYLE[st.status]}`}
                                    >
                                      <span>{st.label}</span>
                                      <span className="opacity-80">
                                        {st.status === 'ok'
                                          ? `✓ ${st.itemsCount}`
                                          : st.status === 'fallback'
                                            ? `fallback (${st.itemsCount})`
                                            : st.status.replace('_', ' ')}
                                      </span>
                                    </span>
                                  ))}
                          </div>
                        </div>
                        {!isRunning && lastDive && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#334155] pt-1 border-t border-[#1D4ED8]/15">
                            <span>{lastDive.summary}</span>
                            <span className="font-mono text-[10px] tabular-nums text-[#0F766E] font-semibold">
                              +{lastDive.signalsDelta.newVerified} verified · +{lastDive.signalsDelta.newUnverified} unverified
                              {lastDive.scoreDelta.bandNarrowed
                                ? ` · Band narrowed ${Math.abs(lastDive.scoreDelta.bandWidthDelta ?? 0)} pts`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* 5 Strictly Separate V4 Dimensions */}
                  {selectedProfile.latestScoreV4 && (
                    <div className="grid grid-cols-5 gap-1.5 font-mono text-center tabular-nums">
                      {[
                        { label: 'Quality', val: selectedProfile.latestScoreV4.dimensions.opportunityQuality ?? 'UNK', color: 'text-[#0F766E]' },
                        { label: 'Confid.', val: `${selectedProfile.latestScoreV4.dimensions.evidenceConfidence}%`, color: 'text-[#B45309]' },
                        { label: 'Fund Fit', val: selectedProfile.latestScoreV4.dimensions.fundFit, color: 'text-[#1D4ED8]' },
                        { label: 'Complete', val: `${selectedProfile.latestScoreV4.dimensions.researchCompleteness}%`, color: 'text-[#0F172A]' },
                        { label: 'Action.', val: selectedProfile.latestScoreV4.dimensions.investmentActionability, color: 'text-[#0F766E]' },
                      ].map((d) => (
                        <div key={d.label} className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                          <div className="text-[9px] text-[#64748B] uppercase">{d.label}</div>
                          <div className={`text-sm font-bold ${d.color}`}>{d.val}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Cross-Module Contextual Handoffs (Canonical Company Identity) */}
                  {onOpenCrossModule && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#E2E8F0]/80 text-[11px]">
                      <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#64748B] mr-1">
                        Open in Module:
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCrossModule('commercial-signals', {
                            companyId: selectedProfile.id,
                            companyName: selectedProfile.companyName,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F766E] font-medium transition"
                      >
                        Commercial Signals →
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCrossModule('deal-intelligence', {
                            companyId: selectedProfile.id,
                            companyName: selectedProfile.companyName,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] hover:border-[#1D4ED8] text-[#1D4ED8] font-medium transition"
                      >
                        Deal Room →
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCrossModule('financial-modelling', {
                            companyId: selectedProfile.id,
                            companyName: selectedProfile.companyName,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] hover:border-[#111318] text-[#111318] font-medium transition"
                      >
                        Model Investment →
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCrossModule('ic-pack', {
                            companyId: selectedProfile.id,
                            companyName: selectedProfile.companyName,
                          })
                        }
                        className="px-2.5 py-1 rounded-md bg-[#111318] hover:bg-[#27272A] text-white font-medium transition"
                      >
                        Create IC Pack →
                      </button>
                    </div>
                  )}

                  {/* Agent 8: Explainable Partner Decision Rationale (decisionRationaleV5) */}
                  {selectedProfile.latestScoreV4?.decisionRationaleV5 && (() => {
                    const rat = selectedProfile.latestScoreV4.decisionRationaleV5;
                    const dMeta = DISPOSITION_META[rat.disposition];
                    return (
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#0F172A]">
                            Explainable Investment Decision Rationale (V5)
                          </span>
                          <span className={`px-2 py-0.5 rounded border font-mono text-[10px] uppercase font-semibold ${dMeta.badge}`}>
                            {dMeta.label}
                          </span>
                        </div>

                        {/* 1-Sentence Partner Headline */}
                        <p className="text-xs font-medium text-[#0F172A] leading-relaxed bg-white border border-[#E2E8F0] rounded-lg px-3 py-2">
                          {rat.headlineReason}
                        </p>

                        {/* Attractiveness vs Data Confidence Separation Callout */}
                        <div className="rounded-lg bg-[#1D4ED8]/[0.05] border border-[#1D4ED8]/25 p-3 space-y-1">
                          <div className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-semibold flex items-center gap-1.5">
                            <Info className="h-3.5 w-3.5 shrink-0" />
                            Attractiveness vs. Data Confidence Separation
                          </div>
                          <p className="text-[11px] text-[#334155] leading-relaxed">
                            {rat.attractivenessVsConfidenceNote}
                          </p>
                        </div>

                        {/* Strength Factors & Risk/Gap Factors */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="rounded-lg bg-white border border-[#0F766E]/25 p-2.5 space-y-1">
                            <div className="font-mono text-[10px] uppercase text-[#0F766E] font-semibold">
                              Strength Factors ({rat.strengthFactors.length})
                            </div>
                            {rat.strengthFactors.length === 0 ? (
                              <div className="text-[11px] text-[#64748B]">No high-conviction strengths verified yet.</div>
                            ) : (
                              rat.strengthFactors.map((s, idx) => (
                                <div key={idx} className="text-[11px] text-[#334155] leading-snug">
                                  • {s}
                                </div>
                              ))
                            )}
                          </div>
                          <div className="rounded-lg bg-white border border-[#B91C1C]/25 p-2.5 space-y-1">
                            <div className="font-mono text-[10px] uppercase text-[#B91C1C] font-semibold">
                              Risks &amp; Data Gaps ({rat.riskOrGapFactors.length})
                            </div>
                            {rat.riskOrGapFactors.length === 0 ? (
                              <div className="text-[11px] text-[#64748B]">No material risks or gaps logged.</div>
                            ) : (
                              rat.riskOrGapFactors.map((r, idx) => (
                                <div key={idx} className="text-[11px] text-[#334155] leading-snug">
                                  • {r}
                                </div>
                              ))
                            )}
                          </div>
                        </div>

                        {/* Next Diligence Actions */}
                        {rat.nextDiligenceActions.length > 0 && (
                          <div className="rounded-lg bg-white border border-[#E2E8F0] p-2.5 space-y-1">
                            <div className="font-mono text-[10px] uppercase text-[#1D4ED8] font-semibold">
                              Next Diligence Actions ({rat.nextDiligenceActions.length})
                            </div>
                            {rat.nextDiligenceActions.map((act, idx) => (
                              <div key={idx} className="text-[11px] text-[#334155] leading-snug">
                                <span className="font-mono text-[#1D4ED8] font-semibold mr-1">{idx + 1}.</span>
                                {act}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Safe-Bucket Bring-Back Trigger */}
                        {rat.bringBackTrigger && (
                          <div className="rounded-lg bg-[#B45309]/[0.08] border border-[#B45309]/35 p-2.5 space-y-0.5">
                            <div className="font-mono text-[10px] uppercase text-[#B45309] font-semibold flex items-center gap-1.5">
                              <Bookmark className="h-3 w-3 shrink-0" />
                              Safe-Bucket Bring-Back Trigger
                            </div>
                            <p className="text-[11px] text-[#0F172A] leading-snug">{rat.bringBackTrigger}</p>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <p className="text-xs text-[#334155] leading-relaxed">
                    {selectedProfile.businessSummary || 'Business summary not yet documented (Unknown).'}
                  </p>

                  {/* Agent 7: Strictly Separated Verified vs Unverified Signals Breakdown */}
                  {(() => {
                    const verifiedSignals = selectedProfile.signalsBreakdown?.verifiedSignals ?? [];
                    const unverifiedSignals = selectedProfile.signalsBreakdown?.unverifiedSignals ?? [];
                    return (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] uppercase tracking-wider text-[#475569] font-semibold">
                            Verifiable Signal Separation (Filings vs. Market Chatter)
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
                            {verifiedSignals.length} verified · {unverifiedSignals.length} unverified
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {/* Verified Signals Panel (Emerald) */}
                          <div className="rounded-xl bg-[#0F766E]/[0.04] border border-[#0F766E]/30 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[10px] uppercase font-semibold text-[#0F766E] flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                Verified Signals ({verifiedSignals.length})
                              </span>
                              <span className="font-mono text-[9px] text-[#0F766E]">
                                Filings · Patents · Primary
                              </span>
                            </div>
                            {verifiedSignals.length === 0 ? (
                              <div className="text-[11px] text-[#64748B] leading-snug">
                                No independently verified regulatory filings, patents, or primary statutory records ingested yet.
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {verifiedSignals.map((sig, idx) => (
                                  <div
                                    key={`${sig.category}-${idx}`}
                                    className="rounded-lg bg-white border border-[#0F766E]/20 p-2 space-y-1 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] font-mono text-[9px] uppercase font-semibold">
                                        {SIGNAL_CATEGORY_LABELS[sig.category] ?? sig.category}
                                      </span>
                                      <span className="font-mono text-[9px] text-[#0F766E]">
                                        [{EPISTEMIC_SHORT[sig.epistemicClass] ?? 'IVF'}]
                                      </span>
                                    </div>
                                    <div className="text-[#0F172A] leading-snug">{sig.summary}</div>
                                    {sig.sourceUrl && (
                                      <a
                                        href={sig.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#0F766E] hover:underline truncate max-w-full"
                                      >
                                        Primary Source <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Unverified Signals Panel (Slate / Amber) */}
                          <div className="rounded-xl bg-[#B45309]/[0.04] border border-[#B45309]/30 p-3 space-y-2">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="font-mono text-[10px] uppercase font-semibold text-[#B45309] flex items-center gap-1">
                                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                                Unverified Signals ({unverifiedSignals.length})
                              </span>
                              <span className="font-mono text-[9px] text-[#64748B]">
                                Press · Hiring · Product · Bio
                              </span>
                            </div>
                            {unverifiedSignals.length === 0 ? (
                              <div className="text-[11px] text-[#64748B] leading-snug">
                                No unverified secondary press, hiring, product launch, or marketplace signals observed.
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {unverifiedSignals.map((sig, idx) => (
                                  <div
                                    key={`${sig.category}-${idx}`}
                                    className="rounded-lg bg-white border border-[#CBD5E1] p-2 space-y-1 text-[11px]"
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1] font-mono text-[9px] uppercase font-semibold">
                                        {SIGNAL_CATEGORY_LABELS[sig.category] ?? sig.category}
                                      </span>
                                      <span className="font-mono text-[9px] text-[#B45309]">
                                        [{EPISTEMIC_SHORT[sig.epistemicClass] ?? 'SEC'}]
                                      </span>
                                    </div>
                                    <div className="text-[#334155] leading-snug">{sig.summary}</div>
                                    {sig.sourceUrl && (
                                      <a
                                        href={sig.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#475569] hover:text-[#0F172A] hover:underline truncate max-w-full"
                                      >
                                        Source Link <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                      </a>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Known Unknowns (Honest Missing Data) */}
                  <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#B91C1C]/25 space-y-1 text-xs">
                    <div className="font-mono text-[10px] uppercase font-semibold text-[#B91C1C]">
                      Explicit Known Unknowns ({selectedProfile.knownUnknowns.length})
                    </div>
                    {selectedProfile.knownUnknowns.length === 0 ? (
                      <div className="text-[11px] text-[#64748B]">No unresolved unknowns recorded.</div>
                    ) : (
                      selectedProfile.knownUnknowns.map((u, i) => (
                        <div key={i} className="text-[11px] text-[#334155]">• {u}</div>
                      ))
                    )}
                  </div>

                  {/* Evidence Sources */}
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-[#64748B] font-semibold">
                      Linked Evidence Sources ({selectedProfile.evidenceSources.length})
                    </div>
                    {selectedProfile.evidenceSources.slice(0, 4).map((s) => (
                      <div key={s.sourceId} className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] flex items-center justify-between gap-2">
                        <span className="text-[#0F172A] truncate">{s.title}</span>
                        <span className="font-mono text-[9px] text-[#0F766E] shrink-0">
                          [{EPISTEMIC_SHORT[s.epistemicClass] ?? 'UNK'}]
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Inline Partner Score Override Form + Audited Original vs Overridden Trail */}
                  <form
                    onSubmit={(e) => void handleRecordOverride(e)}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#1D4ED8] flex items-center gap-1.5">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Partner Score Override (Mandatory Rationale)
                      </div>
                      <span className="font-mono text-[10px] text-[#475569] tabular-nums">
                        Current {overrideCriterion}:{' '}
                        <strong className="text-[#0F172A]">
                          {selectedCriterionCurrentScore === 'U'
                            ? 'U (Unknown)'
                            : `${selectedCriterionCurrentScore}/5`}
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={overrideCriterion}
                        onChange={(e) => setOverrideCriterion(e.target.value as RubricCriterionKey)}
                        aria-label="Override criterion"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] font-mono text-[#0F172A]"
                      >
                        {CRITERIA_KEYS.map((k) => {
                          const cur =
                            selectedProfile.latestScoreV4?.criterionEvaluations.find(
                              (c) => c.criterionKey === k
                            )?.score ?? 'U';
                          return (
                            <option key={k} value={k}>
                              {k} (Current: {cur === 'U' ? 'U' : `${cur}/5`})
                            </option>
                          );
                        })}
                      </select>
                      <select
                        value={String(overrideScore)}
                        onChange={(e) => {
                          const v = e.target.value;
                          setOverrideScore(v === 'U' ? 'U' : (Number(v) as CriterionScoreValue));
                        }}
                        aria-label="Overridden score value"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] font-mono text-[#0F172A]"
                      >
                        <option value="5">5 (Strong)</option>
                        <option value="4">4 (Above Avg)</option>
                        <option value="3">3 (Mixed)</option>
                        <option value="2">2 (Weak)</option>
                        <option value="1">1 (Critical Gap)</option>
                        <option value="U">U (Unknown)</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <textarea
                        rows={2}
                        required
                        value={overrideRationale}
                        onChange={(e) => {
                          setOverrideRationale(e.target.value);
                          if (overrideValidationErr) setOverrideValidationErr(null);
                        }}
                        placeholder="Mandatory recorded rationale: cite primary diligence proof, channel interview, or filing justifying this override..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
                      />
                      {overrideValidationErr && (
                        <div className="text-[11px] text-[#B91C1C] font-medium">
                          {overrideValidationErr}
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={savingOverride || overrideRationale.trim().length < 6}
                      className="w-full py-2 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs disabled:opacity-50 transition"
                    >
                      {savingOverride
                        ? 'Saving Audited Override...'
                        : `Record Override (${overrideCriterion}: ${selectedCriterionCurrentScore} → ${overrideScore}) & Recompute`}
                    </button>

                    {/* Visible Original vs Overridden Score Audit Trail */}
                    {selectedProfile.latestScoreV4 &&
                      selectedProfile.latestScoreV4.overrides.length > 0 && (
                        <div className="pt-2.5 border-t border-[#E2E8F0] space-y-2">
                          <div className="font-mono text-[10px] uppercase font-semibold text-[#334155] flex items-center gap-1.5">
                            <History className="h-3 w-3 text-[#1D4ED8]" />
                            Audited Partner Override Trail ({selectedProfile.latestScoreV4.overrides.length})
                          </div>
                          <div className="space-y-1.5">
                            {[...selectedProfile.latestScoreV4.overrides].reverse().map((ov) => (
                              <div
                                key={ov.id}
                                className="rounded-lg bg-white border border-[#E2E8F0] p-2.5 space-y-1 text-[11px]"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono text-[10px]">
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-[#1D4ED8]/10 text-[#1D4ED8] font-semibold">
                                      {ov.criterionKey}
                                    </span>
                                    <span className="text-[#64748B] line-through tabular-nums">
                                      {ov.originalScore === 'U' ? 'U' : `${ov.originalScore}/5`}
                                    </span>
                                    <span className="text-[#0F172A] font-bold tabular-nums">
                                      → {ov.overriddenScore === 'U' ? 'U' : `${ov.overriddenScore}/5`}
                                    </span>
                                    {ov.disagreementFlag && (
                                      <span className="px-1.5 py-0.5 rounded bg-[#B91C1C]/10 border border-[#B91C1C]/30 text-[#B91C1C] text-[9px] font-semibold">
                                        DISAGREEMENT
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[#64748B]">
                                    {ov.reviewerEmail} ({ov.reviewerRole}) · {ov.createdAt.slice(0, 10)}
                                  </span>
                                </div>
                                <div className="text-[#334155] leading-snug">{ov.rationale}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {/* Team Disagreement Callout if spread >= 1.5 */}
                    {selectedProfile.latestScoreV4 &&
                      selectedProfile.latestScoreV4.teamDisagreements.length > 0 && (
                        <div className="rounded-lg bg-[#B91C1C]/[0.06] border border-[#B91C1C]/30 p-2.5 space-y-1 text-[11px]">
                          <div className="font-mono text-[10px] uppercase font-semibold text-[#B91C1C]">
                            IC Partner Disagreement Flags ({selectedProfile.latestScoreV4.teamDisagreements.length})
                          </div>
                          {selectedProfile.latestScoreV4.teamDisagreements.map((dis, idx) => (
                            <div key={idx} className="text-[#334155]">
                              • <strong className="font-mono">{dis.criterionKey}</strong> (spread {dis.spread}): {dis.note}
                            </div>
                          ))}
                        </div>
                      )}
                  </form>

                  {/* Watchlist & Reconsideration Trigger */}
                  <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 text-xs">
                    <div className="font-mono text-[10px] uppercase font-semibold text-[#B45309]">
                      Update Watchlist &amp; Reconsideration Trigger
                    </div>
                    <select
                      value={wlStatus}
                      onChange={(e) => setWlStatus(e.target.value as CompanyWatchlistStatusV4)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-[#0F172A]"
                    >
                      <option value="diligence_priority">Diligence Priority</option>
                      <option value="active">Active</option>
                      <option value="reconsideration_watchlist">Reconsideration Watchlist</option>
                      <option value="benchmark_only">Quality Benchmark</option>
                      <option value="passed">Passed</option>
                    </select>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={triggerMetric}
                        onChange={(e) => setTriggerMetric(e.target.value)}
                        placeholder="Metric"
                        className="px-2 py-1.5 rounded-lg bg-white border border-[#CBD5E1] font-mono text-[11px] text-[#0F172A]"
                      />
                      <input
                        type="text"
                        value={triggerThreshold}
                        onChange={(e) => setTriggerThreshold(e.target.value)}
                        placeholder="Threshold"
                        className="px-2 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-[11px] text-[#0F172A]"
                      />
                    </div>
                    <input
                      type="text"
                      value={triggerRationale}
                      onChange={(e) => setTriggerRationale(e.target.value)}
                      placeholder="Reconsideration rationale..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-[11px] text-[#0F172A]"
                    />
                    <button
                      type="button"
                      disabled={savingWatchlist}
                      onClick={() => {
                        const includeTrigger =
                          wlStatus === 'reconsideration_watchlist' &&
                          triggerMetric.trim().length > 0 &&
                          triggerThreshold.trim().length > 0;
                        void handleUpdateWatchlist(
                          selectedProfile.id,
                          wlStatus,
                          includeTrigger
                            ? {
                                id: `trig_${Date.now().toString(36)}`,
                                metric: triggerMetric.trim(),
                                threshold: triggerThreshold.trim(),
                                rationale: triggerRationale.trim() || 'Reconsider when milestone is verified',
                                status: 'watching',
                              }
                            : undefined
                        );
                      }}
                      className="w-full py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white font-semibold text-xs disabled:opacity-60 transition"
                    >
                      Save Watchlist Stage{wlStatus === 'reconsideration_watchlist' ? ' & Trigger' : ''}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SIDE-BY-SIDE COMPARISON MATRIX */}
      {activeTab === 'compare' && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">
                Side-by-Side Comparison Matrix (Unknowns Displayed Honestly)
              </h2>
              <p className="text-xs text-[#64748B]">
                Missing criteria remain explicitly <code className="font-mono text-[#B91C1C]">U (Unknown)</code> and widen score bands instead of being imputed.
              </p>
            </div>
            <button
              type="button"
              disabled={comparing || profiles.length === 0}
              onClick={() => void handleBuildComparison()}
              className="px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold text-xs disabled:opacity-50 transition"
            >
              {comparing ? 'Computing...' : 'Recompute Matrix'}
            </button>
          </div>

          {!matrix || matrix.companies.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-xs text-[#64748B]">
              Select companies in Living Profiles and click &ldquo;Compare Selected&rdquo; to generate the side-by-side matrix.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-left text-xs font-mono tabular-nums">
                  <thead className="bg-[#F8FAFC] text-[#64748B] text-[10px] uppercase border-b border-[#E2E8F0]">
                    <tr>
                      <th className="px-3 py-2">Dimension / Criterion</th>
                      {matrix.companies.map((c) => (
                        <th key={c.id} className="px-3 py-2 text-[#0F172A] font-sans font-bold">
                          {c.companyName}
                          <div className="font-mono text-[9px] text-[#64748B] font-normal">
                            {c.stage} · {c.geography}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    <tr>
                      <td className="px-3 py-2 text-[#64748B]">Opportunity Quality</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 font-bold text-[#0F766E]">
                          {c.dimensions?.opportunityQuality ?? 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#64748B]">Evidence Confidence</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#B45309]">
                          {c.dimensions ? `${c.dimensions.evidenceConfidence}%` : 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#64748B]">Fund Fit / Actionability</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#1D4ED8]">
                          {c.dimensions ? `${c.dimensions.fundFit} / ${c.dimensions.investmentActionability}` : 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#64748B]">Score Band [Low–High]</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#334155]">
                          {c.scoreBand ? `[${c.scoreBand[0]} – ${c.scoreBand[1]}]` : 'Unknown'} ({c.knownWeightPct}% known)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#64748B]">Known Unknowns</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 font-sans text-[11px] text-[#B91C1C]">
                          {c.knownUnknownsCount} unknown(s)
                          {c.topUnknowns[0] && (
                            <div className="text-[10px] text-[#64748B] truncate max-w-[180px]">{c.topUnknowns[0]}</div>
                          )}
                        </td>
                      ))}
                    </tr>
                    {matrix.criterionMatrix.map((row) => (
                      <tr key={row.criterionKey}>
                        <td className="px-3 py-2 text-[#0F172A]">
                          <span className="text-[#1D4ED8] font-semibold mr-1">{row.criterionKey}</span>
                          <span className="font-sans text-[11px] text-[#334155]">{row.criterionLabel}</span>
                        </td>
                        {matrix.companies.map((c) => {
                          const cell = row.byCompany[c.id];
                          const isUnknown = !cell || cell.score === 'U';
                          return (
                            <td
                              key={c.id}
                              className={`px-3 py-2 ${isUnknown ? 'text-[#B91C1C]' : 'text-[#0F172A]'}`}
                            >
                              {isUnknown ? 'U (Unknown)' : `${cell.score}/5 [${cell.range[0]}–${cell.range[1]}]`}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {matrix.overlapWarnings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#B45309]/[0.06] border border-[#B45309]/35 space-y-1 text-xs">
                  <div className="font-mono text-[10px] uppercase font-semibold text-[#B45309] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Uncertainty Overlap Guard Warnings ({matrix.overlapWarnings.length})
                  </div>
                  {matrix.overlapWarnings.map((w, i) => (
                    <div key={i} className="text-[11px] text-[#334155]">• {w.explanation}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: RECONSIDERATION & SAFE BUCKET LEDGER */}
      {activeTab === 'watchlist' && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0F172A]">
              Reconsideration Watchlist &amp; Safe-Bucket Bring-Back Ledger ({watchlistProfiles.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Companies parked due to unproven repeat cohorts, entry valuation mismatch, or borderline rubric score — paired with explicit bring-back triggers.
            </p>
          </div>
          {watchlistProfiles.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-center text-xs text-[#64748B]">
              No companies currently in Safe Bucket, Reconsideration Watchlist, or Passed status.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {watchlistProfiles.map((p) => {
                const bringBack = p.latestScoreV4?.decisionRationaleV5?.bringBackTrigger;
                return (
                  <div key={p.id} className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-[#0F172A]">{p.companyName}</div>
                        <div className="font-mono text-[10px] text-[#64748B]">
                          {p.sector} · {p.stage} · {p.geography}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleUpdateWatchlist(p.id, 'diligence_priority')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0F766E]/10 hover:bg-[#0F766E]/20 border border-[#0F766E]/30 text-[10px] font-mono text-[#0F766E] transition"
                      >
                        <ShieldCheck className="h-3 w-3" /> Promote to Diligence
                      </button>
                    </div>
                    {bringBack && (
                      <div className="p-2.5 rounded-lg bg-[#B45309]/[0.08] border border-[#B45309]/30 text-[11px] text-[#0F172A]">
                        <span className="font-mono text-[9.5px] uppercase font-semibold text-[#B45309] block mb-0.5">
                          Safe-Bucket Bring-Back Trigger
                        </span>
                        {bringBack}
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] uppercase font-semibold text-[#B45309]">
                        Reconsideration Triggers ({p.reconsiderationTriggers.length})
                      </div>
                      {p.reconsiderationTriggers.length === 0 ? (
                        <div className="text-[11px] text-[#64748B]">No custom watchlist triggers attached yet.</div>
                      ) : (
                        p.reconsiderationTriggers.map((t) => (
                          <div key={t.id} className="p-2 rounded-lg bg-white border border-[#E2E8F0] text-[11px]">
                            <span className="font-mono text-[#0F766E]">{t.metric}</span>: <strong>{t.threshold}</strong> —{' '}
                            <span className="text-[#334155]">{t.rationale}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: DISCOVER / ADD COMPANIES */}
      {activeTab === 'discover' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={(e) => void handleRunDiscovery(e)} className="espresso-card rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#1D4ED8]" />
              Run Startup Discovery 2.0
            </h2>
            <p className="text-[#64748B]">
              Discovers canonical startups across vertical-appropriate sources (strictly excluding GitHub/HN on non-tech consumer sectors), separates Verified vs. Unverified signals, and computes explainable V5 decision rationales.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={discIndustry}
                onChange={(e) => setDiscIndustry(e.target.value)}
                placeholder="Industry *"
                className="px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
              <input
                type="text"
                value={discGeo}
                onChange={(e) => setDiscGeo(e.target.value)}
                placeholder="Geography"
                className="px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <textarea
              rows={2}
              value={discUrls}
              onChange={(e) => setDiscUrls(e.target.value)}
              placeholder="Optional target company URLs (one per line)..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] font-mono text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            />
            <textarea
              rows={3}
              value={discSeedCsv}
              onChange={(e) => setDiscSeedCsv(e.target.value)}
              placeholder={'Optional seed CSV:\ncompanyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote'}
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] font-mono text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            />
            <label className="flex items-center gap-2 text-[#334155]">
              <input
                type="checkbox"
                checked={discLivePublic}
                onChange={(e) => setDiscLivePublic(e.target.checked)}
                className="accent-[#1D4ED8]"
              />
              Enable live public discovery adapters
            </label>
            <button
              type="submit"
              disabled={discovering}
              className="w-full py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-semibold disabled:opacity-60 transition"
            >
              {discovering ? 'Running Startup Discovery 2.0...' : 'Execute Discovery & Score Universe'}
            </button>
          </form>

          <form onSubmit={(e) => void handleAddSingleCompany(e)} className="espresso-card rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-[#0F172A] flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#0F766E]" />
              Add Single Living Company Profile
            </h2>
            <p className="text-[#64748B]">
              Creates a normalized company profile in your tenant database with unknown metrics honestly preserved until verified.
            </p>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Company Name *"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            />
            <input
              type="url"
              value={newWebsite}
              onChange={(e) => setNewWebsite(e.target.value)}
              placeholder="Website URL (https://...)"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] font-mono text-[#0F172A] focus:outline-none focus:border-[#1D4ED8]"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newSector}
                onChange={(e) => setNewSector(e.target.value)}
                placeholder="Sector"
                className="px-2.5 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A]"
              />
              <input
                type="text"
                value={newStage}
                onChange={(e) => setNewStage(e.target.value)}
                placeholder="Stage"
                className="px-2.5 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A]"
              />
              <input
                type="text"
                value={newGeo}
                onChange={(e) => setNewGeo(e.target.value)}
                placeholder="Geography"
                className="px-2.5 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A]"
              />
            </div>
            <textarea
              rows={3}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Verified business summary & product notes..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#CBD5E1] text-[#0F172A]"
            />
            <button
              type="submit"
              disabled={addingManual}
              className="w-full py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#0D625B] text-white font-semibold disabled:opacity-60 transition"
            >
              {addingManual ? 'Saving Profile...' : 'Create Living Profile'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
