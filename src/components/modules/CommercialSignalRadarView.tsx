'use client';

// Module 2 — Commercial Signal Radar (Independent Product Module)
// India consumer brand commercial traction monitoring across Marketplace, Q-Commerce,
// Brand Activity, Distribution & Regulatory/Corporate registries.
// Every observation shows source, observation date, confidence & explicit limitations.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
} from 'lucide-react';
import type {
  CommercialChannelKey,
  CommercialChannelSpec,
  CommercialSignalProfile,
  SignalCategory,
  SignalObservationStatus,
} from '@/lib/modules/commercialSignals';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { CompanyIntelligenceProfileV4 } from '@/lib/radar/v4Types';
import type { ThesisSummaryCard } from '@/components/HomeWorkspaceView';

interface CommercialSignalRadarViewProps {
  launchContext?: CrossModuleLaunchContext;
  orgTheses: ThesisSummaryCard[];
  onNavigateModule: (
    target: 'deal-intelligence' | 'financial-modelling' | 'ic-pack' | 'reader' | 'tracker',
    ctx: CrossModuleLaunchContext
  ) => void;
}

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
  const [obsMetric, setObsMetric] = useState('');
  const [obsSummary, setObsSummary] = useState('');
  const [obsSourceName, setObsSourceName] = useState('');
  const [obsSourceUrl, setObsSourceUrl] = useState('');
  const [obsConfidence, setObsConfidence] = useState<'high' | 'medium' | 'low'>('high');
  const [savingObs, setSavingObs] = useState(false);

  const [linkThesisId, setLinkThesisId] = useState(launchContext?.thesisId ?? '');
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sigRes, compRes] = await Promise.all([
        fetch('/api/commercial-signals', { cache: 'no-store' }),
        fetch('/api/companies/profiles', { cache: 'no-store' }),
      ]);
      if (sigRes.ok) {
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

  const latestByChannel = useMemo(() => {
    const map = new Map<CommercialChannelKey, CommercialSignalProfile['observations'][number]>();
    for (const obs of selectedProfile?.observations ?? []) {
      const prev = map.get(obs.channel);
      if (!prev || obs.observedAt >= prev.observedAt) map.set(obs.channel, obs);
    }
    return map;
  }, [selectedProfile]);

  const filteredChannels = useMemo(
    () => (categoryFilter === 'all' ? channels : channels.filter((c) => c.category === categoryFilter)),
    [channels, categoryFilter]
  );

  async function handleRunScan(target?: { companyId?: string; companyName: string; sector?: string; websiteUrl?: string }) {
    const name = (target?.companyName ?? scanName).trim();
    if (!name) {
      setNotice({ tone: 'warn', text: 'Enter a consumer brand or startup name to scan.' });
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
          companyId: target?.companyId ?? (name === launchContext?.companyName ? launchContext.companyId : undefined),
          companyName: name,
          sector: target?.sector ?? scanSector,
          websiteUrl: target?.websiteUrl ?? (scanWebsite.trim() || undefined),
          thesisId: linkThesisId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Commercial scan failed.' });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => [prof, ...prev.filter((p) => p.companyId !== prof.companyId)]);
      setSelectedCompanyId(prof.companyId);
      const observedCnt = prof.observations
        .slice(0, 11)
        .filter((o) => o.status === 'observed').length;
      setNotice({
        tone: 'ok',
        text: `Scanned ${prof.companyName} across 11 India consumer channels (${observedCnt} public observations indexed · Tavily: ${json.providerStatus?.tavily ?? 'checked'}, Exa: ${json.providerStatus?.exa ?? 'checked'}).`,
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
          summary: obsSummary.trim(),
          evidenceMetric: obsMetric.trim() || undefined,
          sourceName: obsSourceName.trim() || 'Primary Analyst Check',
          sourceUrl: obsSourceUrl.trim() || undefined,
          confidence: obsConfidence,
          thesisId: linkThesisId || undefined,
          expectedVersion: selectedProfile?.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ tone: 'err', text: json.error || 'Could not log observation.' });
        return;
      }
      const prof = json.profile as CommercialSignalProfile;
      setProfiles((prev) => [prof, ...prev.filter((p) => p.companyId !== prof.companyId)]);
      setSelectedCompanyId(prof.companyId);
      setObsMetric('');
      setObsSummary('');
      setObsSourceUrl('');
      setShowManualForm(false);
      setNotice({ tone: 'ok', text: `Logged verified commercial observation for ${prof.companyName}.` });
    } catch {
      setNotice({ tone: 'err', text: 'Network error saving observation.' });
    } finally {
      setSavingObs(false);
    }
  }

  async function handleLinkThesis() {
    if (!selectedProfile || !linkThesisId) return;
    try {
      const res = await fetch('/api/commercial-signals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'link_thesis',
          companyId: selectedProfile.companyId,
          thesisId: linkThesisId,
        }),
      });
      const json = await res.json();
      if (res.ok && json.profile) {
        const prof = json.profile as CommercialSignalProfile;
        setProfiles((prev) => prev.map((p) => (p.companyId === prof.companyId ? prof : p)));
        setNotice({ tone: 'ok', text: `Linked ${prof.companyName} to thesis ${linkThesisId}.` });
      }
    } catch {
      setNotice({ tone: 'err', text: 'Failed to link thesis.' });
    }
  }

  function toggleCompare(companyId: string) {
    setCompareIds((prev) => {
      if (prev.includes(companyId)) return prev.filter((x) => x !== companyId);
      if (prev.length >= 2) return [prev[1], companyId];
      return [...prev, companyId];
    });
  }

  const observedCountForSelected = useMemo(
    () => Array.from(latestByChannel.values()).filter((o) => o.status === 'observed').length,
    [latestByChannel]
  );

  return (
    <div className="space-y-6">
      {/* Module Identity Header */}
      <header className="rounded-2xl bg-white border border-[#E6E4DE] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[#0F766E] font-semibold">
              <Radio className="h-3.5 w-3.5" />
              <span>Module 2 · Independent Product</span>
            </div>
            <h1 className="editorial-heading text-[28px] leading-tight text-[#111318] font-normal">
              Commercial Signal Radar
            </h1>
            <p className="text-xs text-[#52525B] max-w-2xl leading-relaxed">
              Verify whether an Indian consumer brand shows genuine shelf, quick-commerce, ad and statutory traction — with exact source provenance, observation timestamps, confidence and explicit limitations. Zero fabricated marketplace metrics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] font-mono text-[11px] text-[#3F3F46]">
              11 India Consumer Channels
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E6E4DE] font-mono text-[11px] text-[#3F3F46]">
              {profiles.length} Tracked Brands
            </span>
          </div>
        </div>

        {/* Scan New / Existing Brand Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pt-2 border-t border-[#F0EEE8]">
          <input
            type="text"
            value={scanName}
            onChange={(e) => setScanName(e.target.value)}
            placeholder="Brand or startup name (e.g. Skillmatics, Smartivity, Whole Truth)..."
            className="lg:col-span-4 px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] focus:outline-none focus:border-[#111318]"
          />
          <input
            type="text"
            value={scanSector}
            onChange={(e) => setScanSector(e.target.value)}
            placeholder="Category / sector"
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] focus:outline-none focus:border-[#111318]"
          />
          <input
            type="url"
            value={scanWebsite}
            onChange={(e) => setScanWebsite(e.target.value)}
            placeholder="Website URL (optional)"
            className="lg:col-span-3 px-3 py-2 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] focus:outline-none focus:border-[#111318]"
          />
          <button
            type="button"
            disabled={scanning}
            onClick={() => void handleRunScan()}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition disabled:opacity-60"
          >
            {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radio className="h-3.5 w-3.5" />}
            <span>{scanning ? 'Scanning...' : 'Scan Signals'}</span>
          </button>
        </div>

        {/* Quick pick from Shared Canonical Companies */}
        {orgCompanies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
            <span className="font-mono text-[10px] uppercase text-[#71717A] mr-1">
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
                className="px-2 py-0.5 rounded-md bg-[#FAF9F6] hover:bg-[#111318] text-[#3F3F46] hover:text-white border border-[#E6E4DE] transition"
              >
                {c.companyName}
              </button>
            ))}
          </div>
        )}
      </header>

      {notice && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs border flex items-center justify-between gap-2 ${
            notice.tone === 'ok'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : notice.tone === 'warn'
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} className="font-mono text-[10px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Side-by-Side Commercial Comparison Bar when 2 brands selected */}
      {compareIds.length === 2 && (() => {
        const pair = compareIds
          .map((id) => profiles.find((p) => p.companyId === id))
          .filter((p): p is CommercialSignalProfile => Boolean(p));
        if (pair.length !== 2) return null;
        return (
          <section className="rounded-2xl bg-white border border-[#111318]/25 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318]">
                Commercial Signal Comparison — {pair[0].companyName} vs {pair[1].companyName}
              </div>
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="text-xs text-[#71717A] hover:text-[#111318]"
              >
                Clear
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DE] font-mono text-[10px] uppercase text-[#71717A]">
                    <th className="py-2 pr-3">Channel</th>
                    <th className="py-2 px-3">{pair[0].companyName}</th>
                    <th className="py-2 pl-3">{pair[1].companyName}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EEE8]">
                  {channels.map((ch) => {
                    const o0 = pair[0].observations.find((o) => o.channel === ch.key);
                    const o1 = pair[1].observations.find((o) => o.channel === ch.key);
                    return (
                      <tr key={ch.key}>
                        <td className="py-2 pr-3 font-medium text-[#111318]">{ch.label}</td>
                        <td className="py-2 px-3 text-[#3F3F46]">
                          {o0 ? `${STATUS_STYLES[o0.status].label}${o0.evidenceMetric ? ` · ${o0.evidenceMetric}` : ''}` : 'Not scanned'}
                        </td>
                        <td className="py-2 pl-3 text-[#3F3F46]">
                          {o1 ? `${STATUS_STYLES[o1.status].label}${o1.evidenceMetric ? ` · ${o1.evidenceMetric}` : ''}` : 'Not scanned'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}

      {/* Main Split: Tracked Brands Directory + Commercial Signal Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Directory */}
        <aside className="lg:col-span-4 rounded-2xl bg-white border border-[#E6E4DE] p-4 space-y-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter scanned brands..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-xs text-[#111318] focus:outline-none focus:border-[#111318]"
            />
          </div>

          {loading ? (
            <div className="py-8 text-center text-xs text-[#71717A]">Loading signal profiles...</div>
          ) : filteredProfiles.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Radio className="h-6 w-6 text-[#A1A1AA] mx-auto" />
              <div className="text-xs font-medium text-[#111318]">No brands scanned yet</div>
              <p className="text-[11px] text-[#71717A]">
                Enter any Indian consumer brand above to scan public marketplace, Q-commerce &amp; statutory signals.
              </p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[640px] overflow-y-auto pr-0.5">
              {filteredProfiles.map((prof) => {
                const isSelected = prof.companyId === selectedProfile?.companyId;
                const obsLatest = new Map<string, SignalObservationStatus>();
                for (const o of prof.observations) {
                  if (!obsLatest.has(o.channel)) obsLatest.set(o.channel, o.status);
                }
                const obsCnt = Array.from(obsLatest.values()).filter((s) => s === 'observed').length;
                const comparing = compareIds.includes(prof.companyId);
                return (
                  <div
                    key={prof.companyId}
                    onClick={() => setSelectedCompanyId(prof.companyId)}
                    className={`rounded-xl border p-3 cursor-pointer transition ${
                      isSelected
                        ? 'bg-[#111318] text-white border-[#111318]'
                        : 'bg-[#FAF9F6] hover:bg-white text-[#111318] border-[#E6E4DE]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{prof.companyName}</div>
                        <div
                          className={`text-[10.5px] truncate mt-0.5 ${
                            isSelected ? 'text-white/70' : 'text-[#71717A]'
                          }`}
                        >
                          {prof.sector} · {prof.geography}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCompare(prof.companyId);
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border shrink-0 ${
                          comparing
                            ? 'bg-[#0F766E] text-white border-[#0F766E]'
                            : isSelected
                              ? 'border-white/25 text-white/80 hover:text-white'
                              : 'border-[#D4D4D8] text-[#52525B] hover:border-[#111318]'
                        }`}
                      >
                        {comparing ? 'Comparing' : 'Compare'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-current/10 font-mono text-[10px]">
                      <span>{obsCnt}/11 channels observed</span>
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
            <div className="rounded-2xl bg-white border border-dashed border-[#D6D3CC] p-10 text-center space-y-3">
              <Radio className="h-8 w-8 text-[#71717A] mx-auto" />
              <div className="text-sm font-medium text-[#111318]">
                Commercial Signal Card Workspace
              </div>
              <p className="text-xs text-[#71717A] max-w-md mx-auto">
                Scan a brand independently above or send any startup from Thesis Tracker to monitor Amazon India, Flipkart, Nykaa, Blinkit, Zepto, Instamart, Meta Ad Library, MCA, FSSAI, BIS &amp; IP India observations.
              </p>
            </div>
          ) : (
            <>
              {/* Signal Card Header + Cross-Module Actions */}
              <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-xl font-semibold text-[#111318]">
                        {selectedProfile.companyName}
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] font-mono text-[10.5px] font-semibold text-[#0F766E]">
                        {observedCountForSelected}/11 Channels Observed
                      </span>
                      <span className="font-mono text-[10px] text-[#71717A]">
                        v{selectedProfile.version}
                      </span>
                    </div>
                    <p className="text-xs text-[#52525B] mt-1">
                      {selectedProfile.sector} · {selectedProfile.geography}
                      {selectedProfile.lastScannedAt &&
                        ` · Last scanned ${selectedProfile.lastScannedAt.slice(0, 16).replace('T', ' ')} UTC`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() =>
                        void handleRunScan({
                          companyId: selectedProfile.companyId,
                          companyName: selectedProfile.companyName,
                          sector: selectedProfile.sector,
                          websiteUrl: selectedProfile.websiteUrl,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] hover:bg-[#F4F2EC] border border-[#E2DFD7] text-[11px] font-medium text-[#111318]"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                      Re-Scan
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowManualForm((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-medium"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Log Verified Check
                    </button>
                  </div>
                </div>

                {/* Cross-Module Handoff Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F0EEE8]">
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] font-medium text-[#111318]"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] font-medium text-[#111318]"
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
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] font-medium text-[#111318]"
                    >
                      <FileOutput className="h-3.5 w-3.5 text-[#7C3AED]" />
                      Create IC Pack
                    </button>
                    {selectedProfile.linkedThesisIds.map((tid) => (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => onNavigateModule('reader', { thesisId: tid })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-medium text-[#1D4ED8]"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Linked Thesis
                      </button>
                    ))}
                  </div>

                  {/* Link to Thesis selector */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={linkThesisId}
                      onChange={(e) => setLinkThesisId(e.target.value)}
                      className="px-2 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2DFD7] text-[11px] text-[#111318] max-w-[180px]"
                    >
                      <option value="">Link to thesis...</option>
                      <option value="ref_indian_kids_toys_2026_12_02">Indian Kids&apos; Toys (Benchmark)</option>
                      {orgTheses.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title.slice(0, 42)}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!linkThesisId}
                      onClick={() => void handleLinkThesis()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4F2EC] hover:bg-[#111318] text-[#111318] hover:text-white text-[11px] font-medium disabled:opacity-40 transition"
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
                    className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-4 space-y-3"
                  >
                    <div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#111318]">
                      Log Primary Analyst Commercial Observation (With Provenance)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={obsChannel}
                        onChange={(e) => setObsChannel(e.target.value as CommercialChannelKey)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      >
                        {channels.map((ch) => (
                          <option key={ch.key} value={ch.key}>
                            {ch.label}
                          </option>
                        ))}
                      </select>
                      <select
                        value={obsStatus}
                        onChange={(e) => setObsStatus(e.target.value as SignalObservationStatus)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      >
                        <option value="observed">Observed</option>
                        <option value="not_found_publicly">Not Found</option>
                        <option value="unavailable_needs_access">Unavailable / Gated</option>
                      </select>
                      <select
                        value={obsConfidence}
                        onChange={(e) => setObsConfidence(e.target.value as 'high' | 'medium' | 'low')}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      >
                        <option value="high">High Confidence</option>
                        <option value="medium">Medium Confidence</option>
                        <option value="low">Low Confidence</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        required
                        value={obsSourceName}
                        onChange={(e) => setObsSourceName(e.target.value)}
                        placeholder="Source (e.g. Blinkit Koramangala app check)"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      />
                      <input
                        type="text"
                        value={obsMetric}
                        onChange={(e) => setObsMetric(e.target.value)}
                        placeholder="Observed figure (e.g. 14 SKUs live, 4.4★)"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      />
                      <input
                        type="url"
                        value={obsSourceUrl}
                        onChange={(e) => setObsSourceUrl(e.target.value)}
                        placeholder="Source URL (optional)"
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                      />
                    </div>
                    <textarea
                      required
                      rows={2}
                      value={obsSummary}
                      onChange={(e) => setObsSummary(e.target.value)}
                      placeholder="Exact observation summary, SKU/pricing note, or regulatory license number verified..."
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowManualForm(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-[#52525B]"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingObs}
                        className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-medium disabled:opacity-50"
                      >
                        {savingObs ? 'Saving...' : 'Save Observation'}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Channel Filter Strip */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'marketplace', 'qcommerce', 'brand_activity', 'regulatory_corporate'] as const).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                        categoryFilter === cat
                          ? 'bg-[#111318] text-white border-[#111318]'
                          : 'bg-white text-[#52525B] border-[#E6E4DE] hover:border-[#111318]'
                      }`}
                    >
                      {cat === 'all' ? 'All 11 Channels' : CATEGORY_LABELS[cat]}
                    </button>
                  )
                )}
              </div>

              {/* Channel-by-Channel Commercial Signal Cards */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredChannels.map((ch) => {
                  const obs = latestByChannel.get(ch.key);
                  const st = obs ? STATUS_STYLES[obs.status] : STATUS_STYLES.unavailable_needs_access;
                  return (
                    <article
                      key={ch.key}
                      className="rounded-xl bg-white border border-[#E6E4DE] p-4 flex flex-col justify-between gap-2.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-[#111318]">{ch.label}</div>
                            <div className="font-mono text-[9.5px] uppercase text-[#71717A]">
                              {CATEGORY_LABELS[ch.category]}
                            </div>
                          </div>
                          <span className={`px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                        {obs?.evidenceMetric && (
                          <div className="font-mono text-xs font-semibold text-[#0F766E] bg-[#ECFDF5]/60 border border-[#A7F3D0]/70 rounded-md px-2 py-1">
                            {obs.evidenceMetric}
                          </div>
                        )}
                        <p className="text-xs text-[#3F3F46] leading-relaxed">
                          {obs ? obs.summary : `No scan recorded for ${ch.label} yet.`}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#F0EEE8] space-y-1 text-[10.5px] text-[#71717A]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span>
                            Source: <strong className="text-[#3F3F46]">{obs?.sourceName || 'Pending'}</strong>
                            {obs && ` · Conf: ${obs.confidence.toUpperCase()}`}
                          </span>
                          {obs?.sourceUrl && (
                            <a
                              href={obs.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 text-[#1D4ED8] hover:underline"
                            >
                              Verify <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
                        {obs && (
                          <div className="flex items-center gap-1 text-[10px]">
                            <Clock className="h-3 w-3 shrink-0" />
                            <span>
                              {obs.observedAt.slice(0, 10)} · {obs.origin === 'analyst_verified_manual' ? 'Analyst Verified' : 'Public Scan'}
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
              <section className="rounded-2xl bg-white border border-[#E6E4DE] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#111318] flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5" />
                    Historical Observations Timeline ({selectedProfile.observations.length})
                  </div>
                </div>
                <div className="divide-y divide-[#F0EEE8] max-h-64 overflow-y-auto">
                  {selectedProfile.observations.slice(0, 20).map((obs) => (
                    <div key={obs.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#111318]">{obs.channelLabel}</span>
                          <span className={`px-1.5 py-0.5 rounded border font-mono text-[9.5px] ${STATUS_STYLES[obs.status].cls}`}>
                            {STATUS_STYLES[obs.status].label}
                          </span>
                          {obs.origin === 'analyst_verified_manual' && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[#0F766E] font-medium">
                              <CheckCircle2 className="h-3 w-3" /> Verified
                            </span>
                          )}
                        </div>
                        <p className="text-[#3F3F46] line-clamp-2">{obs.summary}</p>
                        <div className="text-[10.5px] text-[#71717A]">
                          {obs.sourceName} · Recorded by {obs.recordedBy} · {obs.observedAt.slice(0, 16).replace('T', ' ')} UTC
                        </div>
                      </div>
                      {obs.sourceUrl && (
                        <a
                          href={obs.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 text-[11px] text-[#1D4ED8] hover:underline"
                        >
                          Source ↗
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
