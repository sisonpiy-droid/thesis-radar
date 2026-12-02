'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Kanban,
  ArrowRight,
  Copy,
  Check,
  FileSpreadsheet,
  Search,
  Eye,
  Archive,
  Sparkles,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type {
  ConvictionTier,
  PipelineStatus,
  RankedStartupDossier,
} from '@/lib/radar/types';

interface PipelineCrmViewProps {
  dossiers: RankedStartupDossier[];
  pipelineStatuses: Record<string, PipelineStatus>;
  onUpdateStatus: (dossierId: string, status: PipelineStatus) => void;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
  onExportCsv: () => void;
}

const ACTIVE_COLUMNS: Array<{
  status: PipelineStatus;
  label: string;
  accent: string;
  next?: PipelineStatus;
}> = [
  { status: 'DISCOVERED', label: 'Discovered', accent: '#B8ADA0', next: 'CONTACTED' },
  { status: 'CONTACTED', label: 'Contacted', accent: '#D4A373', next: 'INTRO_REQUESTED' },
  {
    status: 'INTRO_REQUESTED',
    label: 'Intro Requested',
    accent: '#2EC4B6',
    next: 'PARTNER_MEETING',
  },
  {
    status: 'PARTNER_MEETING',
    label: 'Partner Meeting',
    accent: '#E07A5F',
    next: 'SENT_TO_IC',
  },
  { status: 'SENT_TO_IC', label: 'Sent to IC', accent: '#F5EFE6' },
];

const ALL_STATUSES: PipelineStatus[] = [
  'DISCOVERED',
  'CONTACTED',
  'INTRO_REQUESTED',
  'PARTNER_MEETING',
  'SENT_TO_IC',
  'PASSED',
];

function tierBadgeStyle(tier: ConvictionTier) {
  if (tier === 'TIER_1_MEET_NOW') {
    return {
      text: 'Tier 1',
      className: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/35',
    };
  }
  if (tier === 'TIER_2_WATCHLIST') {
    return {
      text: 'Tier 2',
      className: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35',
    };
  }
  return {
    text: 'Anti-Thesis',
    className: 'bg-[#E63946]/15 text-[#E63946] border-[#E63946]/35',
  };
}

export function PipelineCrmView({
  dossiers,
  pipelineStatuses,
  onUpdateStatus,
  onSelectDossier,
  onExportCsv,
}: PipelineCrmViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tierFilter, setTierFilter] = useState<'ALL' | ConvictionTier>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPassed, setShowPassed] = useState(false);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const enriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dossiers
      .map((d) => ({
        ...d,
        effectiveStatus: pipelineStatuses[d.id] ?? d.pipelineStatus ?? 'DISCOVERED',
      }))
      .filter((d) => {
        if (tierFilter !== 'ALL' && d.convictionTier !== tierFilter) return false;
        if (channelFilter !== 'ALL' && d.candidate.sourceChannel !== channelFilter) return false;
        if (
          q &&
          !d.candidate.companyName.toLowerCase().includes(q) &&
          !d.candidate.sector.toLowerCase().includes(q) &&
          !d.warmIntro.mutualBridgeHint.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [dossiers, pipelineStatuses, tierFilter, channelFilter, query]);

  const passedItems = useMemo(
    () => enriched.filter((d) => d.effectiveStatus === 'PASSED'),
    [enriched]
  );

  function handleCopyNote(id: string, note: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(note);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  }

  return (
    <div ref={containerRef} className="space-y-5">
      {/* Header & Controls */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#E07A5F]/15 text-[#E07A5F] border border-[#E07A5F]/30">
              <Kanban className="h-3.5 w-3.5" />
              VC Deal Sourcing CRM
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] mt-2 tracking-tight">
              Partner Sourcing Pipeline
            </h2>
            <p className="text-xs sm:text-sm text-[#B8ADA0] mt-1">
              Advance high-conviction startups with 1 click, copy cited warm-intro notes, or export straight into Affinity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPassed((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition ${
                showPassed
                  ? 'bg-[#E63946]/15 border-[#E63946]/40 text-[#E63946]'
                  : 'bg-[#211C17] border-[#2A241E] text-[#B8ADA0] hover:text-[#F5EFE6]'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              Passed ({passedItems.length})
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs transition"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Affinity CSV
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="mt-4 pt-4 border-t border-[#2A241E] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#857A6D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter startup or bridge..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
              />
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'ALL' | ConvictionTier)}
              className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
              aria-label="Filter by conviction tier"
            >
              <option value="ALL">All Tiers</option>
              <option value="TIER_1_MEET_NOW">Tier 1 · Meet Now</option>
              <option value="TIER_2_WATCHLIST">Tier 2 · Watchlist</option>
              <option value="FILTERED_ANTI_THESIS">Filtered Anti-Thesis</option>
            </select>

            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
              aria-label="Filter by source channel"
            >
              <option value="ALL">All Channels</option>
              <option value="github">GitHub Velocity</option>
              <option value="live-web">Live Web</option>
              <option value="stealth-departure">Stealth Departure</option>
              <option value="hiring-spike">Hiring Spike</option>
              <option value="csv-import">CSV Import</option>
            </select>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#857A6D]">
            <span>
              ACTIVE:{' '}
              <strong className="text-[#F5EFE6]">
                {enriched.length - passedItems.length}
              </strong>
            </span>
            <span>
              IN PARTNER MTG / IC:{' '}
              <strong className="text-[#E07A5F]">
                {
                  enriched.filter(
                    (d) =>
                      d.effectiveStatus === 'PARTNER_MEETING' ||
                      d.effectiveStatus === 'SENT_TO_IC'
                  ).length
                }
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* 5-Column Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3.5">
        {ACTIVE_COLUMNS.map((col) => {
          const cards = enriched.filter((d) => d.effectiveStatus === col.status);
          return (
            <div
              key={col.status}
              data-gsap-card
              className="rounded-2xl bg-[#13100E] border border-[#2A241E] flex flex-col min-h-[340px]"
            >
              <div className="px-3.5 py-3 border-b border-[#241E19] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: col.accent }}
                  />
                  <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#F5EFE6]">
                    {col.label}
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#211C17] font-mono text-[11px] tabular-nums text-[#B8ADA0]">
                  {cards.length}
                </span>
              </div>

              <div className="p-2.5 space-y-2.5 flex-1">
                {cards.length === 0 ? (
                  <div className="h-28 rounded-xl border border-dashed border-[#2A241E] flex items-center justify-center text-[11px] text-[#857A6D] px-3 text-center">
                    No startups in {col.label}
                  </div>
                ) : (
                  cards.map((d) => {
                    const badge = tierBadgeStyle(d.convictionTier);
                    const isCopied = copiedId === d.id;
                    return (
                      <div
                        key={d.id}
                        className="rounded-xl bg-[#191512] border border-[#2A241E] hover:border-[#3D342B] p-3 space-y-2.5 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectDossier(d)}
                            className="text-left font-display text-sm font-semibold text-[#F5EFE6] hover:text-[#E07A5F] transition leading-snug"
                          >
                            {d.candidate.companyName}
                          </button>
                          <span className="font-mono text-xs font-bold text-[#E07A5F] tabular-nums shrink-0">
                            {d.compositeConvictionScore}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${badge.className}`}
                          >
                            {badge.text}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#211C17] text-[#B8ADA0] font-mono text-[10px]">
                            F:{d.thesisFitScore} · V:{d.momentumVelocityScore}
                          </span>
                        </div>

                        <div className="text-[11px] text-[#857A6D] line-clamp-2 leading-relaxed">
                          <Sparkles className="h-3 w-3 text-[#D4A373] inline mr-1 -mt-0.5" />
                          {d.warmIntro.mutualBridgeHint}
                        </div>

                        {/* Actions */}
                        <div className="pt-2 border-t border-[#241E19] flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyNote(d.id, d.warmIntro.partnerColdNote)}
                              title="Copy Partner Cold Note"
                              className="p-1.5 rounded-lg bg-[#211C17] hover:bg-[#2A241E] text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-[#2EC4B6]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectDossier(d)}
                              title="Inspect Dossier"
                              className="p-1.5 rounded-lg bg-[#211C17] hover:bg-[#2A241E] text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {col.next ? (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(d.id, col.next!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E07A5F]/15 hover:bg-[#E07A5F] text-[#E07A5F] hover:text-[#0E0C0A] font-medium text-[11px] transition"
                            >
                              Advance
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <span className="text-[10px] font-mono text-[#2EC4B6] font-semibold">
                              IC READY
                            </span>
                          )}
                        </div>

                        <select
                          value={d.effectiveStatus}
                          onChange={(e) =>
                            onUpdateStatus(d.id, e.target.value as PipelineStatus)
                          }
                          aria-label={`Change pipeline stage for ${d.candidate.companyName}`}
                          className="w-full px-2 py-1 rounded-lg bg-[#120F0D] border border-[#241E19] text-[10px] font-mono text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
                        >
                          {ALL_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              Move to: {st.replaceAll('_', ' ')}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Collapsible Passed Tray */}
      {showPassed && (
        <div className="espresso-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
              Passed / Archived Deals ({passedItems.length})
            </h3>
            <span className="text-[11px] font-mono text-[#857A6D]">
              Restore any deal to Discovered anytime
            </span>
          </div>
          {passedItems.length === 0 ? (
            <p className="text-xs text-[#857A6D]">No startups marked as Passed yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {passedItems.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-[#13100E] border border-[#2A241E] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F5EFE6] truncate">
                      {d.candidate.companyName}
                    </div>
                    <div className="text-[11px] text-[#857A6D] font-mono">
                      Fit {d.thesisFitScore} · Vel {d.momentumVelocityScore}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(d.id, 'DISCOVERED')}
                    className="px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] text-[11px] text-[#D4A373] shrink-0"
                  >
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
