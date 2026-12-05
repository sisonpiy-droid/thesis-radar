'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Building2,
  Columns,
  Compass,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { EpistemicClassV4 } from '@/lib/platform/evidenceGraph';
import type { CriterionScoreValue, RubricCriterionKey } from '@/lib/radar/v3Types';
import type {
  CompanyComparisonMatrixV4,
  CompanyIntelligenceProfileV4,
  CompanyWatchlistStatusV4,
  ReconsiderationTriggerV4,
} from '@/lib/radar/v4Types';

type ProfilesTab = 'profiles' | 'compare' | 'watchlist' | 'discover';

const WATCHLIST_LABELS: Record<CompanyWatchlistStatusV4, { label: string; badge: string }> = {
  active: { label: 'Active', badge: 'bg-[#DFE6E2] text-[#14171A] border-[#B3C6BC]' },
  diligence_priority: { label: 'Diligence Priority', badge: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/40' },
  reconsideration_watchlist: { label: 'Reconsideration Watchlist', badge: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/40' },
  passed: { label: 'Passed', badge: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/40' },
  benchmark_only: { label: 'Quality Benchmark', badge: 'bg-[#D93A0F]/15 text-[#D93A0F] border-[#D93A0F]/40' },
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

export function CompanyProfilesV4View() {
  const [activeTab, setActiveTab] = useState<ProfilesTab>('profiles');
  const [profiles, setProfiles] = useState<CompanyIntelligenceProfileV4[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CompanyWatchlistStatusV4>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [matrix, setMatrix] = useState<CompanyComparisonMatrixV4 | null>(null);
  const [comparing, setComparing] = useState(false);

  // Override & Watchlist state
  const [overrideCriterion, setOverrideCriterion] = useState<RubricCriterionKey>('UE');
  const [overrideScore, setOverrideScore] = useState<CriterionScoreValue>(4);
  const [overrideRationale, setOverrideRationale] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  const [wlStatus, setWlStatus] = useState<CompanyWatchlistStatusV4>('reconsideration_watchlist');
  const [triggerMetric, setTriggerMetric] = useState('orders_per_customer_12m');
  const [triggerThreshold, setTriggerThreshold] = useState('>= 2.5x verified repeat');
  const [triggerRationale, setTriggerRationale] = useState('Reconsider when full-price repeat cohort is verified');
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

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (statusFilter !== 'all' && p.watchlistStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.companyName.toLowerCase().includes(q) ||
        p.sector.toLowerCase().includes(q) ||
        p.geography.toLowerCase().includes(q) ||
        p.businessSummary.toLowerCase().includes(q)
      );
    });
  }, [profiles, searchQuery, statusFilter]);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? filteredProfiles[0] ?? null,
    [profiles, selectedId, filteredProfiles]
  );

  const watchlistProfiles = useMemo(
    () =>
      profiles.filter(
        (p) => p.watchlistStatus === 'reconsideration_watchlist' || p.watchlistStatus === 'passed'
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
    if (!selectedProfile || !overrideRationale.trim()) return;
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
          rationale: overrideRationale.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Override failed.');
      setOverrideRationale('');
      setNotice({ text: `Recorded team override on ${selectedProfile.companyName} (${overrideCriterion} → ${overrideScore}).`, tone: 'ok' });
      await loadProfiles();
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#D93A0F]">
              Startup Discovery 2.0 · Living Company Intelligence Profiles
            </span>
            <h1 className="font-display text-2xl font-bold text-[#14171A] mt-0.5">
              Canonical Profiles, Side-by-Side Matrix &amp; Reconsideration Watchlist
            </h1>
            <p className="text-xs text-[#3F4542] mt-1 max-w-3xl">
              Evaluated across 5 strictly separate dimensions (Opportunity Quality, Evidence Confidence, Fund Fit, Research Completeness, Investment Actionability) with stealth-company protection and explicit Unknown reporting.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadProfiles()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#B3C6BC] text-xs text-[#14171A]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={comparing || profiles.length === 0}
              onClick={() => void handleBuildComparison()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-50"
            >
              {comparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Columns className="h-3.5 w-3.5" />}
              Compare Selected ({compareIds.length || Math.min(profiles.length, 6)})
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#BECEC6]">
          {(
            [
              { id: 'profiles', label: `Living Profiles (${profiles.length})`, icon: Building2 },
              { id: 'compare', label: 'Side-by-Side Comparison Matrix', icon: Columns },
              { id: 'watchlist', label: `Reconsideration Watchlist (${watchlistProfiles.length})`, icon: Bookmark },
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
                    ? 'bg-[#D93A0F] text-[#E4EAE7] font-semibold'
                    : 'bg-[#DFE6E2] text-[#3F4542] hover:text-[#14171A]'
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
                ? 'bg-[#17694A]/10 border-[#17694A]/40 text-[#14171A]'
                : 'bg-[#B3122A]/15 border-[#B3122A]/40 text-[#14171A]'
            }`}
          >
            {notice.text}
          </div>
        )}
      </section>

      {/* TAB 1: LIVING PROFILES */}
      {activeTab === 'profiles' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="h-3.5 w-3.5 text-[#626A66] absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter profiles by company, sector, or geography..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#EAEFEC] border border-[#C6D4CD] text-xs text-[#14171A]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | CompanyWatchlistStatusV4)}
              className="px-3 py-2 rounded-xl bg-[#EAEFEC] border border-[#C6D4CD] text-xs text-[#14171A]"
            >
              <option value="all">All Statuses</option>
              <option value="diligence_priority">Diligence Priority</option>
              <option value="active">Active</option>
              <option value="reconsideration_watchlist">Reconsideration Watchlist</option>
              <option value="benchmark_only">Quality Benchmark</option>
              <option value="passed">Passed</option>
            </select>
          </div>

          {filteredProfiles.length === 0 ? (
            <div className="espresso-card rounded-2xl p-8 text-center space-y-2">
              <div className="font-display text-sm font-semibold text-[#14171A]">
                No living company intelligence profiles in this workspace yet
              </div>
              <p className="text-xs text-[#626A66] max-w-lg mx-auto">
                Workspaces start strictly empty with zero fabricated startups. Run Startup Discovery 2.0 or add a real target company under &ldquo;Discover / Add Companies&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('discover')}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D93A0F] text-[#E4EAE7] font-semibold text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Discover or Add Companies
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Left Dense Table */}
              <div className="xl:col-span-7 espresso-card rounded-2xl p-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#E3EAE6] text-[#626A66] font-mono text-[10px] uppercase">
                    <tr>
                      <th className="px-2.5 py-2">Cmp</th>
                      <th className="px-2.5 py-2">Company</th>
                      <th className="px-2.5 py-2">Status</th>
                      <th className="px-2.5 py-2">Quality</th>
                      <th className="px-2.5 py-2">Conf.</th>
                      <th className="px-2.5 py-2">Fit</th>
                      <th className="px-2.5 py-2">Unknowns</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BECEC6]">
                    {filteredProfiles.map((p) => {
                      const dims = p.latestScoreV4?.dimensions;
                      const wl = WATCHLIST_LABELS[p.watchlistStatus] ?? WATCHLIST_LABELS.active;
                      const isSel = selectedProfile?.id === p.id;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedId(p.id)}
                          className={`cursor-pointer transition ${isSel ? 'bg-[#D7E1DC]' : 'hover:bg-[#DFE6E2]'}`}
                        >
                          <td className="px-2.5 py-2" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={compareIds.includes(p.id)}
                              onChange={() => toggleCompareId(p.id)}
                              className="accent-[#17694A]"
                            />
                          </td>
                          <td className="px-2.5 py-2">
                            <div className="font-semibold text-[#14171A]">{p.companyName}</div>
                            <div className="text-[10px] text-[#626A66]">
                              {p.sector} · {p.stage} · {p.geography}
                            </div>
                          </td>
                          <td className="px-2.5 py-2">
                            <span className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase ${wl.badge}`}>
                              {wl.label}
                            </span>
                          </td>
                          <td className="px-2.5 py-2 font-mono font-bold text-[#17694A]">
                            {dims?.opportunityQuality !== null && dims?.opportunityQuality !== undefined
                              ? dims.opportunityQuality
                              : 'Unknown'}
                          </td>
                          <td className="px-2.5 py-2 font-mono text-[#8A5A12]">
                            {dims ? `${dims.evidenceConfidence}%` : 'n/a'}
                          </td>
                          <td className="px-2.5 py-2 font-mono text-[#D93A0F]">
                            {dims ? dims.fundFit : 'n/a'}
                          </td>
                          <td className="px-2.5 py-2 font-mono text-[#B3122A]">
                            {p.knownUnknowns.length}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Right Living Profile Inspector */}
              {selectedProfile && (
                <div className="xl:col-span-5 espresso-card rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2 border-b border-[#BECEC6] pb-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#14171A]">
                        {selectedProfile.companyName}
                      </h2>
                      <div className="font-mono text-[10px] text-[#626A66]">
                        {selectedProfile.sector} · {selectedProfile.stage} · {selectedProfile.geography}
                      </div>
                      {selectedProfile.websiteUrl && (
                        <a
                          href={selectedProfile.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[10px] text-[#17694A] mt-1 hover:underline"
                        >
                          {selectedProfile.websiteUrl} <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      )}
                    </div>
                    {selectedProfile.latestScoreV4?.stealthProtected && (
                      <span className="px-2 py-0.5 rounded bg-[#17694A]/15 border border-[#17694A]/35 font-mono text-[9px] text-[#17694A]">
                        STEALTH PROTECTED
                      </span>
                    )}
                  </div>

                  {/* 5 Strictly Separate V4 Dimensions */}
                  {selectedProfile.latestScoreV4 && (
                    <div className="grid grid-cols-5 gap-1.5 font-mono text-center">
                      {[
                        { label: 'Quality', val: selectedProfile.latestScoreV4.dimensions.opportunityQuality ?? 'UNK', color: 'text-[#17694A]' },
                        { label: 'Confid.', val: selectedProfile.latestScoreV4.dimensions.evidenceConfidence, color: 'text-[#8A5A12]' },
                        { label: 'Fund Fit', val: selectedProfile.latestScoreV4.dimensions.fundFit, color: 'text-[#D93A0F]' },
                        { label: 'Complete', val: selectedProfile.latestScoreV4.dimensions.researchCompleteness, color: 'text-[#14171A]' },
                        { label: 'Action.', val: selectedProfile.latestScoreV4.dimensions.investmentActionability, color: 'text-[#17694A]' },
                      ].map((d) => (
                        <div key={d.label} className="p-2 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC]">
                          <div className="text-[9px] text-[#626A66] uppercase">{d.label}</div>
                          <div className={`text-sm font-bold ${d.color}`}>{d.val}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs text-[#353A38] leading-relaxed">
                    {selectedProfile.businessSummary || 'Business summary not yet documented (Unknown).'}
                  </p>

                  {/* Known Unknowns (Honest Missing Data) */}
                  <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#B3122A]/30 space-y-1 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#B3122A]">
                      Explicit Known Unknowns ({selectedProfile.knownUnknowns.length})
                    </div>
                    {selectedProfile.knownUnknowns.length === 0 ? (
                      <div className="text-[11px] text-[#626A66]">No unresolved unknowns recorded.</div>
                    ) : (
                      selectedProfile.knownUnknowns.map((u, i) => (
                        <div key={i} className="text-[11px] text-[#3F4542]">• {u}</div>
                      ))
                    )}
                  </div>

                  {/* Evidence Sources */}
                  <div className="space-y-1.5">
                    <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                      Linked Evidence Sources ({selectedProfile.evidenceSources.length})
                    </div>
                    {selectedProfile.evidenceSources.slice(0, 4).map((s) => (
                      <div key={s.sourceId} className="p-2.5 rounded-lg bg-[#F6F4EE] border border-[#D7E1DC] text-[11px] flex items-center justify-between gap-2">
                        <span className="text-[#14171A] truncate">{s.title}</span>
                        <span className="font-mono text-[9px] text-[#17694A] shrink-0">
                          [{EPISTEMIC_SHORT[s.epistemicClass] ?? 'UNK'}]
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Team Score Override Form */}
                  <form onSubmit={(e) => void handleRecordOverride(e)} className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#D93A0F] flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3 w-3" />
                      Record Team Judgment Override
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={overrideCriterion}
                        onChange={(e) => setOverrideCriterion(e.target.value as RubricCriterionKey)}
                        className="px-2 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] font-mono text-[#14171A]"
                      >
                        {CRITERIA_KEYS.map((k) => (
                          <option key={k} value={k}>{k}</option>
                        ))}
                      </select>
                      <select
                        value={String(overrideScore)}
                        onChange={(e) => {
                          const v = e.target.value;
                          setOverrideScore(v === 'U' ? 'U' : (Number(v) as CriterionScoreValue));
                        }}
                        className="px-2 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] font-mono text-[#14171A]"
                      >
                        <option value="5">5 (Strong)</option>
                        <option value="4">4 (Above Avg)</option>
                        <option value="3">3 (Mixed)</option>
                        <option value="2">2 (Weak)</option>
                        <option value="1">1 (Critical Gap)</option>
                        <option value="U">U (Unknown)</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      value={overrideRationale}
                      onChange={(e) => setOverrideRationale(e.target.value)}
                      placeholder="Explicit evidence-backed rationale for team override..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[#14171A]"
                    />
                    <button
                      type="submit"
                      disabled={savingOverride}
                      className="w-full py-1.5 rounded-lg bg-[#D93A0F] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
                    >
                      {savingOverride ? 'Saving Override...' : 'Apply Override & Recompute'}
                    </button>
                  </form>

                  {/* Watchlist & Reconsideration Trigger */}
                  <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2 text-xs">
                    <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                      Update Watchlist &amp; Reconsideration Trigger
                    </div>
                    <select
                      value={wlStatus}
                      onChange={(e) => setWlStatus(e.target.value as CompanyWatchlistStatusV4)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[#14171A]"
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
                        className="px-2 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] font-mono text-[11px] text-[#14171A]"
                      />
                      <input
                        type="text"
                        value={triggerThreshold}
                        onChange={(e) => setTriggerThreshold(e.target.value)}
                        placeholder="Threshold"
                        className="px-2 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[11px] text-[#14171A]"
                      />
                    </div>
                    <input
                      type="text"
                      value={triggerRationale}
                      onChange={(e) => setTriggerRationale(e.target.value)}
                      placeholder="Reconsideration rationale..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[#EAEFEC] border border-[#B3C6BC] text-[11px] text-[#14171A]"
                    />
                    <button
                      type="button"
                      disabled={savingWatchlist}
                      onClick={() =>
                        void handleUpdateWatchlist(selectedProfile.id, wlStatus, {
                          id: `trig_${Date.now().toString(36)}`,
                          metric: triggerMetric,
                          threshold: triggerThreshold,
                          rationale: triggerRationale,
                          status: 'watching',
                        })
                      }
                      className="w-full py-1.5 rounded-lg bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-60"
                    >
                      Save Watchlist Status &amp; Trigger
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
              <h2 className="font-display text-lg font-bold text-[#14171A]">
                Side-by-Side Comparison Matrix (Unknowns Displayed Honestly)
              </h2>
              <p className="text-xs text-[#626A66]">
                Missing criteria remain explicitly <code className="font-mono text-[#B3122A]">U (Unknown)</code> and widen score bands instead of being imputed.
              </p>
            </div>
            <button
              type="button"
              disabled={comparing || profiles.length === 0}
              onClick={() => void handleBuildComparison()}
              className="px-3.5 py-2 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold text-xs disabled:opacity-50"
            >
              {comparing ? 'Computing...' : 'Recompute Matrix'}
            </button>
          </div>

          {!matrix || matrix.companies.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F6F4EE] border border-dashed border-[#B3C6BC] text-center text-xs text-[#626A66]">
              Select companies in Living Profiles and click &ldquo;Compare Selected&rdquo; to generate the side-by-side matrix.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto border border-[#BECEC6] rounded-xl">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#E3EAE6] text-[#626A66] text-[10px] uppercase">
                    <tr>
                      <th className="px-3 py-2">Dimension / Criterion</th>
                      {matrix.companies.map((c) => (
                        <th key={c.id} className="px-3 py-2 text-[#14171A] font-sans font-bold">
                          {c.companyName}
                          <div className="font-mono text-[9px] text-[#626A66] font-normal">
                            {c.stage} · {c.geography}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BECEC6]">
                    <tr>
                      <td className="px-3 py-2 text-[#626A66]">Opportunity Quality</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 font-bold text-[#17694A]">
                          {c.dimensions?.opportunityQuality ?? 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#626A66]">Evidence Confidence</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#8A5A12]">
                          {c.dimensions ? `${c.dimensions.evidenceConfidence}%` : 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#626A66]">Fund Fit / Actionability</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#D93A0F]">
                          {c.dimensions ? `${c.dimensions.fundFit} / ${c.dimensions.investmentActionability}` : 'Unknown'}
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#626A66]">Score Band [Low–High]</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-[#3F4542]">
                          {c.scoreBand ? `[${c.scoreBand[0]} – ${c.scoreBand[1]}]` : 'Unknown'} ({c.knownWeightPct}% known)
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="px-3 py-2 text-[#626A66]">Known Unknowns</td>
                      {matrix.companies.map((c) => (
                        <td key={c.id} className="px-3 py-2 font-sans text-[11px] text-[#B3122A]">
                          {c.knownUnknownsCount} unknown(s)
                          {c.topUnknowns[0] && (
                            <div className="text-[10px] text-[#626A66] truncate max-w-[180px]">{c.topUnknowns[0]}</div>
                          )}
                        </td>
                      ))}
                    </tr>
                    {matrix.criterionMatrix.map((row) => (
                      <tr key={row.criterionKey}>
                        <td className="px-3 py-2 text-[#14171A]">
                          <span className="text-[#D93A0F] mr-1">{row.criterionKey}</span>
                          <span className="font-sans text-[11px] text-[#3F4542]">{row.criterionLabel}</span>
                        </td>
                        {matrix.companies.map((c) => {
                          const cell = row.byCompany[c.id];
                          const isUnknown = !cell || cell.score === 'U';
                          return (
                            <td
                              key={c.id}
                              className={`px-3 py-2 ${isUnknown ? 'text-[#B3122A]' : 'text-[#14171A]'}`}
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
                <div className="p-3.5 rounded-xl bg-[#F6F4EE] border border-[#8A5A12]/40 space-y-1 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#8A5A12] flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Uncertainty Overlap Guard Warnings ({matrix.overlapWarnings.length})
                  </div>
                  {matrix.overlapWarnings.map((w, i) => (
                    <div key={i} className="text-[11px] text-[#3F4542]">• {w.explanation}</div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: RECONSIDERATION WATCHLIST */}
      {activeTab === 'watchlist' && (
        <section className="espresso-card rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#14171A]">
              Reconsideration Watchlist &amp; Pass-With-Trigger Ledger ({watchlistProfiles.length})
            </h2>
            <p className="text-xs text-[#626A66]">
              Companies parked due to unproven repeat cohorts, entry valuation mismatch, or incomplete filings — paired with explicit re-entry triggers.
            </p>
          </div>
          {watchlistProfiles.length === 0 ? (
            <div className="p-6 rounded-xl bg-[#F6F4EE] border border-dashed border-[#B3C6BC] text-center text-xs text-[#626A66]">
              No companies currently in Reconsideration Watchlist or Passed status.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {watchlistProfiles.map((p) => (
                <div key={p.id} className="p-4 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC] space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#14171A]">{p.companyName}</div>
                      <div className="font-mono text-[10px] text-[#626A66]">
                        {p.sector} · {p.stage} · {p.geography}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleUpdateWatchlist(p.id, 'diligence_priority')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#17694A]/15 border border-[#17694A]/40 text-[10px] font-mono text-[#17694A]"
                    >
                      <ShieldCheck className="h-3 w-3" /> Promote to Diligence
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="font-mono text-[10px] uppercase text-[#8A5A12]">
                      Reconsideration Triggers ({p.reconsiderationTriggers.length})
                    </div>
                    {p.reconsiderationTriggers.length === 0 ? (
                      <div className="text-[11px] text-[#626A66]">No explicit numeric triggers attached yet.</div>
                    ) : (
                      p.reconsiderationTriggers.map((t) => (
                        <div key={t.id} className="p-2 rounded bg-[#EAEFEC] text-[11px]">
                          <span className="font-mono text-[#17694A]">{t.metric}</span>: <strong>{t.threshold}</strong> —{' '}
                          <span className="text-[#3F4542]">{t.rationale}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: DISCOVER / ADD COMPANIES */}
      {activeTab === 'discover' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form onSubmit={(e) => void handleRunDiscovery(e)} className="espresso-card rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
              <Compass className="h-4 w-4 text-[#17694A]" />
              Run Startup Discovery 2.0
            </h2>
            <p className="text-[#626A66]">
              Discovers canonical startups across vertical-appropriate sources (strictly excluding GitHub/HN on non-tech consumer sectors) and scores them across all 5 V4 dimensions.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                value={discIndustry}
                onChange={(e) => setDiscIndustry(e.target.value)}
                placeholder="Industry *"
                className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
              <input
                type="text"
                value={discGeo}
                onChange={(e) => setDiscGeo(e.target.value)}
                placeholder="Geography"
                className="px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
            </div>
            <textarea
              rows={2}
              value={discUrls}
              onChange={(e) => setDiscUrls(e.target.value)}
              placeholder="Optional target company URLs (one per line)..."
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
            />
            <textarea
              rows={3}
              value={discSeedCsv}
              onChange={(e) => setDiscSeedCsv(e.target.value)}
              placeholder={'Optional seed CSV:\ncompanyName,websiteUrl,sector,stage,geography,pitchDescription,tractionNote'}
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
            />
            <label className="flex items-center gap-2 text-[#3F4542]">
              <input
                type="checkbox"
                checked={discLivePublic}
                onChange={(e) => setDiscLivePublic(e.target.checked)}
                className="accent-[#17694A]"
              />
              Enable live public discovery adapters
            </label>
            <button
              type="submit"
              disabled={discovering}
              className="w-full py-2.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold disabled:opacity-60"
            >
              {discovering ? 'Running Startup Discovery 2.0...' : 'Execute Discovery & Score Universe'}
            </button>
          </form>

          <form onSubmit={(e) => void handleAddSingleCompany(e)} className="espresso-card rounded-2xl p-5 space-y-3 text-xs">
            <h2 className="font-display text-base font-bold text-[#14171A] flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#8A5A12]" />
              Add Single Living Company Profile
            </h2>
            <p className="text-[#626A66]">
              Creates a normalized company profile in your tenant database with unknown metrics honestly preserved until verified.
            </p>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Company Name *"
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
            />
            <input
              type="url"
              value={newWebsite}
              onChange={(e) => setNewWebsite(e.target.value)}
              placeholder="Website URL (https://...)"
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] font-mono text-[#14171A]"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newSector}
                onChange={(e) => setNewSector(e.target.value)}
                placeholder="Sector"
                className="px-2.5 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
              <input
                type="text"
                value={newStage}
                onChange={(e) => setNewStage(e.target.value)}
                placeholder="Stage"
                className="px-2.5 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
              <input
                type="text"
                value={newGeo}
                onChange={(e) => setNewGeo(e.target.value)}
                placeholder="Geography"
                className="px-2.5 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
              />
            </div>
            <textarea
              rows={3}
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Verified business summary & product notes..."
              className="w-full px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#C6D4CD] text-[#14171A]"
            />
            <button
              type="submit"
              disabled={addingManual}
              className="w-full py-2.5 rounded-xl bg-[#17694A] text-[#E4EAE7] font-semibold disabled:opacity-60"
            >
              {addingManual ? 'Saving Profile...' : 'Create Living Profile'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
