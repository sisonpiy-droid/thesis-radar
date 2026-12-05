'use client';

import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Info,
  Layers,
  LayoutGrid,
  Shield,
  X,
} from 'lucide-react';
import {
  EVIDENCE_TAG_LABELS,
  type EvidenceTag,
  type ScoredCompanyRecord,
} from '@/lib/radar/v3Types';
import type {
  CompanyEvidenceScoreV4,
  UniverseScoringReportV4,
} from '@/lib/radar/v4Types';
import {
  DISPOSITION_META,
  matchCompanyV4Score,
  resolveCompanyDisposition,
  type CompanyDispositionV5,
} from './ThesisVisualizationsV5';

export interface MarketMapV5Props {
  companies: ScoredCompanyRecord[];
  v4Scoring?: UniverseScoringReportV4;
  industry: string;
  selectedCompanyId?: string | null;
  onSelectCompany?: (companyId: string) => void;
}

type GroupingAxis = 'segment' | 'disposition' | 'stage';

interface EnrichedMapCompany {
  company: ScoredCompanyRecord;
  v4Score?: CompanyEvidenceScoreV4;
  disposition: CompanyDispositionV5;
  stealthProtected: boolean;
  minScore: number;
  maxScore: number;
  centreScore: number;
  knownWeightPct: number;
  rawSegment: string;
  stageTier: string;
}

interface MarketSegmentTile {
  key: string;
  title: string;
  subtitle?: string;
  accentColor: string;
  badgeCls?: string;
  items: EnrichedMapCompany[];
  avgScore: number | null;
}

const EVIDENCE_TAG_BADGE: Record<EvidenceTag, string> = {
  V: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/30',
  F: 'bg-[#475569]/10 text-[#334155] border-[#475569]/25',
  S: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  I: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/25',
  A: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/30',
  H: 'bg-[#64748B]/10 text-[#475569] border-[#64748B]/25',
  U: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/30',
};

const DISPOSITION_ORDER: Array<{
  key: CompanyDispositionV5;
  title: string;
  subtitle: string;
}> = [
  {
    key: 'shortlisted',
    title: 'Shortlisted',
    subtitle: 'High-conviction candidates meeting mandate & evidence thresholds',
  },
  {
    key: 'diligence_flag',
    title: 'Diligence Flag (Stealth-Protected)',
    subtitle: 'Sparse public filings protected from premature elimination',
  },
  {
    key: 'safe_bucket',
    title: 'Safe Bucket',
    subtitle: 'Tracked with explicit bring-back triggers or benchmark-only status',
  },
  {
    key: 'rejected',
    title: 'Excluded / Passed',
    subtitle: 'Screened out on mandate, stage, or structural filters',
  },
];

const STAGE_ORDER = [
  'Pre-Seed / Seed',
  'Early Stage / Emerging',
  'Series A',
  'Series B+ / Growth & Late Stage',
  'Stage Unconfirmed / Other',
] as const;

function isSafeHttpUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getRawCategory(company: ScoredCompanyRecord): string {
  const extended = company as ScoredCompanyRecord & { category?: string };
  const raw = (company.subCategory || extended.category || company.sector || '').trim();
  return raw || 'Uncategorized Segment';
}

function stripParenthetical(raw: string): string {
  return raw.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
}

function deriveSegmentCluster(rawCategory: string, useNormalizedClusters: boolean): string {
  const cleaned = stripParenthetical(rawCategory) || rawCategory || 'Uncategorized Segment';
  if (!useNormalizedClusters) {
    return cleaned;
  }

  const lower = rawCategory.toLowerCase();

  // Consumer / Toys / Hardware / EdTech patterns strictly matched against company.subCategory
  if (/(robot|ai companion|phygital|\bar\b|electronic|rc |hardware|iot|device)/.test(lower)) {
    return 'Robotics, Phygital & Hardware';
  }
  if (/(cultural|mantra|plush|audio|musical|book|story)/.test(lower)) {
    return 'Cultural, Plush & Audio Books';
  }
  if (/(wooden|montessori|channapatna|heritage|board game|puzzle|traditional)/.test(lower)) {
    return 'Wooden, Montessori & Heritage Games';
  }
  if (/(stem|activity kit|craft|learning|educational|diy kit|edtech|preschool|institutional)/.test(lower)) {
    return 'STEM, Learning & Activity Kits';
  }
  if (/(rental|subscription box|subscription)/.test(lower)) {
    return 'Rental & Subscription Models';
  }
  if (/(marketplace|trader|importer|discovery|collectible|kidult|retail)/.test(lower)) {
    return 'Marketplaces, Retail & Collectibles';
  }
  if (/(manufactur|oem|b2b|contract|ride-on|promotional|plastic)/.test(lower)) {
    return 'Manufacturing, B2B & OEM';
  }

  // Cross-sector software / fintech / health / climate clustering when subCategory strings are verbose
  if (/(infra|devtools|developer|platform|api|cloud|data)/.test(lower)) {
    return 'Infrastructure & Developer Platforms';
  }
  if (/(saas|workflow|enterprise|copilot|agent|automation|crm|erp)/.test(lower)) {
    return 'Enterprise Software & Workflow AI';
  }
  if (/(fintech|payment|lending|wealth|insur|credit|banking)/.test(lower)) {
    return 'Fintech & Financial Infrastructure';
  }
  if (/(bio|health|clinic|medtech|pharma|diagnostic|therap)/.test(lower)) {
    return 'Healthcare, Bio & Diagnostics';
  }
  if (/(climate|energy|solar|battery|grid|carbon|ev\b|mobility)/.test(lower)) {
    return 'Climate, Energy & Industrial';
  }
  if (/(pet|food|nutrition|beverage|beauty|wellness|apparel|d2c|consumer)/.test(lower)) {
    return 'Consumer Brands & CPG';
  }

  return cleaned;
}

function deriveStageTier(company: ScoredCompanyRecord): string {
  const stage = (company.stage || '').toLowerCase();
  const rev = (company.revenueSummary || '').toLowerCase();

  if (/(series b|series c|series d|growth|late|pre-ipo|ipo|public|scaled|mature)/.test(stage)) {
    return 'Series B+ / Growth & Late Stage';
  }
  if (/(series a)/.test(stage)) {
    return 'Series A';
  }
  if (/(pre-seed|seed|angel)/.test(stage)) {
    return 'Pre-Seed / Seed';
  }
  if (/(early|bootstrapped|stealth|mvp|launch)/.test(stage)) {
    return 'Early Stage / Emerging';
  }
  if (/(unconfirmed|unknown|n\/a)/.test(stage) || !stage.trim()) {
    // Secondary hint from explicit revenue tier only if stage is unconfirmed
    if (/(₹[1-9]\d{2,}|\$[5-9]\d|scaled)/.test(rev)) {
      return 'Series B+ / Growth & Late Stage';
    }
    return 'Stage Unconfirmed / Other';
  }
  return 'Stage Unconfirmed / Other';
}

function dominantAccentForItems(items: EnrichedMapCompany[]): string {
  if (items.length === 0) return '#CBD5E1';
  const counts: Record<CompanyDispositionV5, number> = {
    shortlisted: 0,
    diligence_flag: 0,
    safe_bucket: 0,
    rejected: 0,
  };
  for (const item of items) counts[item.disposition] += 1;
  if (counts.shortlisted > 0 && counts.shortlisted >= counts.diligence_flag && counts.shortlisted >= counts.rejected) {
    return '#0F766E';
  }
  if (counts.diligence_flag > 0 && counts.diligence_flag >= counts.rejected) {
    return '#1D4ED8';
  }
  if (counts.safe_bucket >= counts.rejected && counts.safe_bucket > 0) {
    return '#B45309';
  }
  return '#B91C1C';
}

export function MarketMapV5({
  companies,
  v4Scoring,
  industry,
  selectedCompanyId,
  onSelectCompany,
}: MarketMapV5Props) {
  const [groupingAxis, setGroupingAxis] = useState<GroupingAxis>('segment');
  const [dispositionFilter, setDispositionFilter] = useState<'ALL' | CompanyDispositionV5>('ALL');
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);

  const isControlled = selectedCompanyId !== undefined;
  const activeSelectedId = isControlled ? selectedCompanyId : localSelectedId;

  const handleSelectChip = (companyId: string) => {
    if (!isControlled) {
      setLocalSelectedId((prev) => (prev === companyId ? null : companyId));
    }
    onSelectCompany?.(companyId);
  };

  const handleClearSelection = () => {
    if (!isControlled) {
      setLocalSelectedId(null);
    } else if (activeSelectedId && onSelectCompany) {
      // Re-invoking with the currently selected id toggles it off when parent supports toggle
      onSelectCompany(activeSelectedId);
    }
  };

  const enriched = useMemo<EnrichedMapCompany[]>(() => {
    return companies.map((company) => {
      const v4Score = matchCompanyV4Score(company, v4Scoring);
      const disposition = resolveCompanyDisposition(company, v4Score);
      const stealthProtected = Boolean(
        company.sparseDataProtected || v4Score?.stealthProtected
      );
      const centreScore = Math.round(
        v4Score?.dimensions.opportunityQuality ?? company.centreScore
      );
      const minScore = Math.round(v4Score?.scoreBandLow ?? company.minScore);
      const maxScore = Math.round(v4Score?.scoreBandHigh ?? company.maxScore);
      const knownWeightPct = Math.round(
        v4Score?.knownWeightPct ?? company.knownWeightPct
      );
      return {
        company,
        v4Score,
        disposition,
        stealthProtected,
        minScore,
        maxScore,
        centreScore,
        knownWeightPct,
        rawSegment: getRawCategory(company),
        stageTier: deriveStageTier(company),
      };
    });
  }, [companies, v4Scoring]);

  const dispositionCounts = useMemo(() => {
    const counts: Record<CompanyDispositionV5, number> = {
      shortlisted: 0,
      diligence_flag: 0,
      safe_bucket: 0,
      rejected: 0,
    };
    for (const item of enriched) {
      counts[item.disposition] += 1;
    }
    return counts;
  }, [enriched]);

  const filtered = useMemo(() => {
    if (dispositionFilter === 'ALL') return enriched;
    return enriched.filter((item) => item.disposition === dispositionFilter);
  }, [enriched, dispositionFilter]);

  const tiles = useMemo<MarketSegmentTile[]>(() => {
    if (groupingAxis === 'disposition') {
      return DISPOSITION_ORDER.map((meta) => {
        const items = filtered
          .filter((item) => item.disposition === meta.key)
          .sort((a, b) => b.centreScore - a.centreScore);
        const avgScore =
          items.length > 0
            ? Math.round(items.reduce((acc, i) => acc + i.centreScore, 0) / items.length)
            : null;
        return {
          key: meta.key,
          title: meta.title,
          subtitle: meta.subtitle,
          accentColor: DISPOSITION_META[meta.key].color,
          badgeCls: DISPOSITION_META[meta.key].badgeCls,
          items,
          avgScore,
        };
      });
    }

    if (groupingAxis === 'stage') {
      const grouped = new Map<string, EnrichedMapCompany[]>();
      for (const label of STAGE_ORDER) grouped.set(label, []);
      for (const item of filtered) {
        const bucket = grouped.get(item.stageTier) ?? [];
        bucket.push(item);
        grouped.set(item.stageTier, bucket);
      }
      return Array.from(grouped.entries())
        .filter(([, items]) => items.length > 0)
        .map(([title, items]) => {
          const sorted = [...items].sort((a, b) => b.centreScore - a.centreScore);
          const avgScore = Math.round(
            sorted.reduce((acc, i) => acc + i.centreScore, 0) / sorted.length
          );
          return {
            key: title,
            title,
            accentColor: dominantAccentForItems(sorted),
            items: sorted,
            avgScore,
          };
        });
    }

    // Default: By Sub-Category / Segment
    const uniqueRaw = new Set(filtered.map((item) => stripParenthetical(item.rawSegment).toLowerCase()));
    const useNormalizedClusters = uniqueRaw.size > 8;
    const grouped = new Map<string, EnrichedMapCompany[]>();

    for (const item of filtered) {
      const cluster = deriveSegmentCluster(item.rawSegment, useNormalizedClusters);
      const list = grouped.get(cluster) ?? [];
      list.push(item);
      grouped.set(cluster, list);
    }

    return Array.from(grouped.entries())
      .map(([title, items]) => {
        const sorted = [...items].sort((a, b) => b.centreScore - a.centreScore);
        const avgScore = Math.round(
          sorted.reduce((acc, i) => acc + i.centreScore, 0) / sorted.length
        );
        return {
          key: title,
          title,
          accentColor: dominantAccentForItems(sorted),
          items: sorted,
          avgScore,
        };
      })
      .sort((a, b) => b.items.length - a.items.length || (b.avgScore ?? 0) - (a.avgScore ?? 0));
  }, [filtered, groupingAxis]);

  const selectedItem = useMemo(() => {
    if (!activeSelectedId) return null;
    return enriched.find((item) => item.company.id === activeSelectedId) ?? null;
  }, [activeSelectedId, enriched]);

  const stealthTotal = useMemo(
    () => enriched.filter((item) => item.stealthProtected).length,
    [enriched]
  );

  // Honest Empty State — zero fabricated placeholder logos or companies
  if (companies.length === 0) {
    return (
      <section className="espresso-card rounded-2xl p-6 space-y-3 bg-white border border-[#E2E8F0]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
              Visual Market Landscape · Feature Map
            </span>
            <h3 className="font-display text-lg font-bold text-[#0F172A] mt-0.5">
              {industry} · Market Map
            </h3>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#64748B] tabular-nums">
            0 Indexed Companies
          </span>
        </div>
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-2">
          <LayoutGrid className="h-6 w-6 text-[#64748B] mx-auto" />
          <div className="text-sm font-semibold text-[#0F172A]">
            No discovered startups indexed for this thesis yet
          </div>
          <p className="text-xs text-[#64748B] max-w-md mx-auto leading-relaxed">
            Run live startup discovery or ingest primary research companies to populate the segmented visual market map. Zero placeholder logos or synthetic companies are fabricated.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="espresso-card rounded-2xl p-5 sm:p-6 space-y-4 bg-white border border-[#E2E8F0]">
      {/* Header & Grouping Axis Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#E2E8F0]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
              <LayoutGrid className="h-3.5 w-3.5" />
              Interactive Visual Market Map
            </span>
            <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#334155] tabular-nums">
              {filtered.length} of {companies.length} companies · {tiles.filter((t) => t.items.length > 0).length} segments
            </span>
            {stealthTotal > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 font-mono text-[10px] text-[#1D4ED8] tabular-nums">
                <Shield className="h-3 w-3" />
                {stealthTotal} Stealth-Protected
              </span>
            )}
          </div>
          <h3 className="font-display text-lg sm:text-xl font-bold text-[#0F172A]">
            {industry} · Institutional Market Landscape
          </h3>
          <p className="text-xs text-[#64748B]">
            Click any company chip to inspect rationale, known unknowns, and revenue evidence — selection stays synchronized with the Quadrant and Decision Inspector.
          </p>
        </div>

        {/* Grouping Axis Segmented Control */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
          {(
            [
              { id: 'segment', label: 'By Sub-Category' },
              { id: 'disposition', label: 'By Disposition' },
              { id: 'stage', label: 'By Stage / Tier' },
            ] as Array<{ id: GroupingAxis; label: string }>
          ).map((axis) => (
            <button
              key={axis.id}
              type="button"
              onClick={() => setGroupingAxis(axis.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                groupingAxis === axis.id
                  ? 'bg-white text-[#1D4ED8] font-semibold border border-[#E2E8F0] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {axis.label}
            </button>
          ))}
        </div>
      </div>

      {/* Disposition Legend & Quick Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDispositionFilter('ALL')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[10.5px] tabular-nums transition ${
              dispositionFilter === 'ALL'
                ? 'bg-[#0F172A] text-white border-[#0F172A] font-semibold'
                : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:text-[#0F172A]'
            }`}
          >
            All ({companies.length})
          </button>
          {DISPOSITION_ORDER.map((meta) => {
            const count = dispositionCounts[meta.key];
            const active = dispositionFilter === meta.key;
            const color = DISPOSITION_META[meta.key].color;
            return (
              <button
                key={meta.key}
                type="button"
                onClick={() => setDispositionFilter(active ? 'ALL' : meta.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[10.5px] tabular-nums transition ${
                  active
                    ? 'bg-white text-[#0F172A] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/30 font-semibold'
                    : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:bg-white'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span>{DISPOSITION_META[meta.key].shortLabel}</span>
                <span className="text-[#64748B]">({count})</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[10px] text-[#64748B] inline-flex items-center gap-1">
          <Layers className="h-3 w-3" />
          Chips show centre score &amp; [min–max] uncertainty band
        </span>
      </div>

      {/* Inline Preview Bar for Selected Company */}
      {selectedItem && (
        <div className="rounded-xl border border-[#1D4ED8]/40 bg-[#F8FAFC] p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: DISPOSITION_META[selectedItem.disposition].color }}
                />
                <span className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                  {selectedItem.company.companyName}
                </span>
                <span
                  className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                    DISPOSITION_META[selectedItem.disposition].badgeCls
                  }`}
                >
                  {DISPOSITION_META[selectedItem.disposition].label}
                </span>
                {selectedItem.stealthProtected && (
                  <span className="px-2 py-0.5 rounded bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 font-mono text-[10px] font-semibold text-[#1D4ED8]">
                    Stealth
                  </span>
                )}
                {isSafeHttpUrl(selectedItem.company.websiteUrl) && (
                  <a
                    href={selectedItem.company.websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[10px] text-[#1D4ED8] hover:underline"
                  >
                    Website <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#475569]">
                <span>{selectedItem.rawSegment}</span>
                <span>·</span>
                <span className="font-medium text-[#0F172A]">{selectedItem.company.stage}</span>
                <span>·</span>
                <span>{selectedItem.company.geography}</span>
                <span>·</span>
                <span className="font-mono tabular-nums text-[#0F766E] font-semibold">
                  Score {selectedItem.centreScore}{' '}
                  <span className="text-[#64748B] font-normal">
                    [{selectedItem.minScore}–{selectedItem.maxScore}] · {selectedItem.knownWeightPct}% known
                  </span>
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearSelection}
              className="p-1.5 rounded-lg bg-white border border-[#E2E8F0] text-[#64748B] hover:text-[#0F172A]"
              aria-label="Clear selected company preview"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
            {/* Headline Rationale */}
            <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-1.5">
              <div className="font-mono text-[9.5px] uppercase tracking-wider text-[#1D4ED8] font-semibold">
                Headline Rationale
              </div>
              <p className="text-[#0F172A] leading-relaxed">
                {selectedItem.v4Score?.decisionRationaleV5?.headlineReason ||
                  selectedItem.company.eliminationReason ||
                  selectedItem.company.version1RankNote ||
                  `Classified as ${DISPOSITION_META[selectedItem.disposition].label} (${selectedItem.company.funnelStatus.replace(/_/g, ' ')}) at ${selectedItem.knownWeightPct}% evidence coverage.`}
              </p>
              {selectedItem.v4Score?.decisionRationaleV5?.attractivenessVsConfidenceNote && (
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  {selectedItem.v4Score.decisionRationaleV5.attractivenessVsConfidenceNote}
                </p>
              )}
              {(selectedItem.v4Score?.decisionRationaleV5?.bringBackTrigger ||
                selectedItem.company.bringBackTrigger) && (
                <div className="text-[11px] text-[#B45309] pt-1 border-t border-[#E2E8F0]">
                  <strong>Bring-Back Trigger:</strong>{' '}
                  {selectedItem.v4Score?.decisionRationaleV5?.bringBackTrigger ||
                    selectedItem.company.bringBackTrigger}
                </div>
              )}
            </div>

            {/* Revenue & Stage Evidence */}
            <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#0F766E] font-semibold">
                  Revenue &amp; Stage Evidence
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(selectedItem.company.evidenceTags.length > 0
                    ? selectedItem.company.evidenceTags
                    : (['U'] as EvidenceTag[])
                  ).map((tag) => (
                    <span
                      key={tag}
                      title={EVIDENCE_TAG_LABELS[tag]}
                      className={`px-1.5 py-0.5 rounded border font-mono text-[9px] font-semibold ${EVIDENCE_TAG_BADGE[tag]}`}
                    >
                      [{tag}]
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-[#0F172A] leading-relaxed">
                {selectedItem.company.revenueSummary || 'No verified public revenue reported.'}
              </p>
              {selectedItem.company.fundingSummary && (
                <p className="text-[11px] text-[#475569] leading-relaxed">
                  <strong className="text-[#334155]">Funding / Stage:</strong>{' '}
                  {selectedItem.company.fundingSummary}
                </p>
              )}
            </div>

            {/* Known Unknowns */}
            <div className="rounded-lg bg-white border border-[#E2E8F0] p-3 space-y-1.5">
              <div className="font-mono text-[9.5px] uppercase tracking-wider text-[#B45309] font-semibold">
                Known Unknowns ({selectedItem.company.knownUnknowns.length})
              </div>
              {selectedItem.company.knownUnknowns.length === 0 ? (
                <p className="text-[11px] text-[#64748B]">
                  No open diligence unknowns logged for this entity.
                </p>
              ) : (
                <ul className="space-y-1 text-[11px] text-[#334155]">
                  {selectedItem.company.knownUnknowns.slice(0, 4).map((unknown, idx) => (
                    <li key={idx} className="leading-snug">
                      • {unknown}
                    </li>
                  ))}
                  {selectedItem.company.knownUnknowns.length > 4 && (
                    <li className="font-mono text-[10px] text-[#64748B]">
                      +{selectedItem.company.knownUnknowns.length - 4} more in Decision Inspector below
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PitchBook / CB Insights Style Visual Segment Tiles Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B] flex flex-col items-center gap-1.5">
          <Info className="h-4 w-4 text-[#64748B]" />
          <span>No companies match the active disposition filter.</span>
        </div>
      ) : (
        <div
          className={`grid gap-3.5 ${
            groupingAxis === 'disposition'
              ? 'grid-cols-1 lg:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          }`}
        >
          {tiles.map((tile) => (
            <div
              key={tile.key}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] flex flex-col overflow-hidden"
              style={{ borderTopWidth: '3px', borderTopColor: tile.accentColor }}
            >
              {/* Segment Tile Header */}
              <div className="px-3.5 py-2.5 bg-white border-b border-[#E2E8F0] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0F172A] leading-snug">
                    {tile.title}
                  </div>
                  {tile.subtitle && (
                    <div className="text-[10.5px] text-[#64748B] leading-snug mt-0.5">
                      {tile.subtitle}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0 font-mono tabular-nums">
                  {tile.avgScore !== null && (
                    <span
                      title="Average centre score in segment"
                      className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] text-[#475569]"
                    >
                      Avg {tile.avgScore}
                    </span>
                  )}
                  <span className="px-1.5 py-0.5 rounded bg-[#0F172A] text-white text-[10px] font-semibold">
                    {tile.items.length}
                  </span>
                </div>
              </div>

              {/* Company Chips Inside Segment Tile */}
              <div className="p-3 flex-1">
                {tile.items.length === 0 ? (
                  <div className="py-4 text-center font-mono text-[10.5px] text-[#64748B]">
                    0 companies in this category
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {tile.items.map((item) => {
                      const isSelected = activeSelectedId === item.company.id;
                      const dotColor = DISPOSITION_META[item.disposition].color;
                      return (
                        <button
                          key={item.company.id}
                          type="button"
                          onClick={() => handleSelectChip(item.company.id)}
                          aria-pressed={isSelected}
                          title={`${item.company.companyName} · ${item.rawSegment} · ${item.company.stage} · Score ${item.centreScore} [${item.minScore}–${item.maxScore}]`}
                          className={`group inline-flex flex-col items-start gap-1 px-2.5 py-2 rounded-lg border text-left transition max-w-full ${
                            isSelected
                              ? 'bg-[#1D4ED8]/[0.06] border-[#1D4ED8] ring-1 ring-[#1D4ED8]/35 shadow-sm'
                              : 'bg-white border-[#E2E8F0] hover:border-[#1D4ED8]/55 hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 max-w-full">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span className="text-xs font-semibold text-[#0F172A] truncate">
                              {item.company.companyName}
                            </span>
                            {item.stealthProtected && (
                              <span className="px-1 py-[1px] rounded bg-[#1D4ED8]/10 border border-[#1D4ED8]/25 font-mono text-[9px] font-semibold uppercase text-[#1D4ED8] shrink-0">
                                Stealth
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 pl-3.5 font-mono text-[10px] tabular-nums">
                            <span
                              className="font-bold"
                              style={{ color: dotColor }}
                            >
                              {item.centreScore}
                            </span>
                            <span className="text-[#64748B]">
                              [{item.minScore}–{item.maxScore}]
                            </span>
                            {groupingAxis !== 'stage' && (
                              <span className="text-[#64748B] font-sans text-[9.5px] truncate max-w-[115px]">
                                · {item.company.stage}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
