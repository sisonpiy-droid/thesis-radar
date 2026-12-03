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
  UserCheck,
  MessageSquare,
  MessageSquarePlus,
  FileJson,
  Trash2,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type {
  ConvictionTier,
  OutreachNote,
  OutreachNoteKind,
  PipelineStatus,
  RankedStartupDossier,
  TeamMember,
} from '@/lib/radar/types';

interface PipelineCrmViewProps {
  dossiers: RankedStartupDossier[];
  pipelineStatuses: Record<string, PipelineStatus>;
  dealOwners: Record<string, string>;
  dealNotes: Record<string, OutreachNote[]>;
  teamRoster: TeamMember[];
  onUpdateStatus: (dossierId: string, status: PipelineStatus) => void;
  onAssignOwner: (dossierId: string, memberId: string) => void;
  onAddNote: (
    dossierId: string,
    payload: { authorId: string; kind: OutreachNoteKind; text: string }
  ) => void;
  onDeleteNote: (dossierId: string, noteId: string) => void;
  onExportIcHandoff: (dossier: RankedStartupDossier) => void;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
  onExportCsv: () => void;
}

const ACTIVE_COLUMNS: Array<{
  status: PipelineStatus;
  label: string;
  accent: string;
  next?: PipelineStatus;
}> = [
  { status: 'DISCOVERED', label: 'Discovered', accent: '#3F4542', next: 'CONTACTED' },
  { status: 'CONTACTED', label: 'Contacted', accent: '#8A5A12', next: 'INTRO_REQUESTED' },
  {
    status: 'INTRO_REQUESTED',
    label: 'Intro Requested',
    accent: '#17694A',
    next: 'PARTNER_MEETING',
  },
  {
    status: 'PARTNER_MEETING',
    label: 'Partner Meeting',
    accent: '#D93A0F',
    next: 'SENT_TO_IC',
  },
  { status: 'SENT_TO_IC', label: 'Sent to IC', accent: '#14171A' },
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
      className: 'bg-[#D93A0F]/15 text-[#D93A0F] border-[#D93A0F]/35',
    };
  }
  if (tier === 'TIER_2_WATCHLIST') {
    return {
      text: 'Tier 2',
      className: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/35',
    };
  }
  return {
    text: 'Anti-Thesis',
    className: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/35',
  };
}

const NOTE_KIND_LABELS: Record<OutreachNoteKind, string> = {
  outreach: 'Outreach',
  meeting: 'Meeting',
  diligence: 'Diligence',
  'ic-prep': 'IC Prep',
};

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function PipelineCrmView({
  dossiers,
  pipelineStatuses,
  dealOwners,
  dealNotes,
  teamRoster,
  onUpdateStatus,
  onAssignOwner,
  onAddNote,
  onDeleteNote,
  onExportIcHandoff,
  onSelectDossier,
  onExportCsv,
}: PipelineCrmViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tierFilter, setTierFilter] = useState<'ALL' | ConvictionTier>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [ownerFilter, setOwnerFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showPassed, setShowPassed] = useState(false);
  const [expandedNotesCardId, setExpandedNotesCardId] = useState<string | null>(null);
  const [noteDraftByDeal, setNoteDraftByDeal] = useState<Record<string, string>>({});
  const [noteKindByDeal, setNoteKindByDeal] = useState<Record<string, OutreachNoteKind>>({});

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const memberById = useMemo(() => {
    const map = new Map<string, TeamMember>();
    teamRoster.forEach((m) => map.set(m.id, m));
    return map;
  }, [teamRoster]);

  const enriched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dossiers
      .map((d) => ({
        ...d,
        effectiveStatus: pipelineStatuses[d.id] ?? d.pipelineStatus ?? 'DISCOVERED',
        ownerId: dealOwners[d.id] ?? '',
        notes: dealNotes[d.id] ?? [],
      }))
      .filter((d) => {
        if (tierFilter !== 'ALL' && d.convictionTier !== tierFilter) return false;
        if (channelFilter !== 'ALL' && d.candidate.sourceChannel !== channelFilter) return false;
        if (ownerFilter === 'UNASSIGNED' && d.ownerId) return false;
        if (ownerFilter !== 'ALL' && ownerFilter !== 'UNASSIGNED' && d.ownerId !== ownerFilter) {
          return false;
        }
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
  }, [dossiers, pipelineStatuses, dealOwners, dealNotes, tierFilter, channelFilter, ownerFilter, query]);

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

  function submitCardNote(dealId: string, ownerId: string) {
    const text = (noteDraftByDeal[dealId] ?? '').trim();
    if (!text) return;
    const authorId = ownerId || teamRoster[0]?.id || 'tm-default';
    const kind = noteKindByDeal[dealId] ?? 'outreach';
    onAddNote(dealId, { authorId, kind, text });
    setNoteDraftByDeal((prev) => ({ ...prev, [dealId]: '' }));
  }

  return (
    <div ref={containerRef} className="space-y-5">
      {/* Header & Controls */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono uppercase tracking-wider bg-[#D93A0F]/15 text-[#D93A0F] border border-[#D93A0F]/30">
              <Kanban className="h-3.5 w-3.5" />
              VC Deal Sourcing CRM
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14171A] mt-2 tracking-tight">
              Partner Sourcing Pipeline
            </h2>
            <p className="text-xs sm:text-sm text-[#3F4542] mt-1">
              Advance high-conviction startups with 1 click, copy cited warm-intro notes, or export straight into Affinity.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPassed((p) => !p)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition ${
                showPassed
                  ? 'bg-[#B3122A]/15 border-[#B3122A]/40 text-[#B3122A]'
                  : 'bg-[#DFE6E2] border-[#BECEC6] text-[#3F4542] hover:text-[#14171A]'
              }`}
            >
              <Archive className="h-3.5 w-3.5" />
              Passed ({passedItems.length})
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export Affinity CSV
            </button>
          </div>
        </div>

        {/* Filters Row */}
        <div className="mt-4 pt-4 border-t border-[#BECEC6] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#626A66] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter startup or bridge..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#D93A0F]"
              />
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value as 'ALL' | ConvictionTier)}
              className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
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
              className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
              aria-label="Filter by source channel"
            >
              <option value="ALL">All Channels</option>
              <option value="github">GitHub Velocity</option>
              <option value="live-web">Live Web</option>
              <option value="stealth-departure">Stealth Departure</option>
              <option value="hiring-spike">Hiring Spike</option>
              <option value="csv-import">CSV Import</option>
            </select>

            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#8A5A12]"
              aria-label="Filter by partner owner"
            >
              <option value="ALL">All Owners</option>
              <option value="UNASSIGNED">Unassigned</option>
              {teamRoster.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.initials} · {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[#626A66]">
            <span>
              ACTIVE:{' '}
              <strong className="text-[#14171A]">
                {enriched.length - passedItems.length}
              </strong>
            </span>
            <span>
              IN PARTNER MTG / IC:{' '}
              <strong className="text-[#D93A0F]">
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
              className="rounded-2xl bg-[#ECF1EE] border border-[#BECEC6] flex flex-col min-h-[340px]"
            >
              <div className="px-3.5 py-3 border-b border-[#DBE3DF] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: col.accent }}
                  />
                  <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[#14171A]">
                    {col.label}
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#DFE6E2] font-mono text-[11px] tabular-nums text-[#3F4542]">
                  {cards.length}
                </span>
              </div>

              <div className="p-2.5 space-y-2.5 flex-1">
                {cards.length === 0 ? (
                  <div className="h-28 rounded-xl border border-dashed border-[#BECEC6] flex items-center justify-center text-[11px] text-[#626A66] px-3 text-center">
                    No startups in {col.label}
                  </div>
                ) : (
                  cards.map((d) => {
                    const badge = tierBadgeStyle(d.convictionTier);
                    const isCopied = copiedId === d.id;
                    const owner = d.ownerId ? memberById.get(d.ownerId) ?? null : null;
                    const notesOpen = expandedNotesCardId === d.id;
                    const latestNote = d.notes[0] ?? null;
                    const isIcReady =
                      d.effectiveStatus === 'PARTNER_MEETING' ||
                      d.effectiveStatus === 'SENT_TO_IC';

                    return (
                      <div
                        key={d.id}
                        className="rounded-xl bg-[#EAEFEC] border border-[#BECEC6] hover:border-[#9EB2A8] p-3 space-y-2.5 transition"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectDossier(d)}
                            className="text-left font-display text-sm font-semibold text-[#14171A] hover:text-[#D93A0F] transition leading-snug"
                          >
                            {d.candidate.companyName}
                          </button>
                          <span className="font-mono text-xs font-bold text-[#D93A0F] tabular-nums shrink-0">
                            {d.compositeConvictionScore}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${badge.className}`}
                          >
                            {badge.text}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#DFE6E2] text-[#3F4542] font-mono text-[10px]">
                            F:{d.thesisFitScore} · V:{d.momentumVelocityScore}
                          </span>
                        </div>

                        {/* Partner Owner Assignment Selector */}
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-6 w-6 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold shrink-0 border ${
                              owner
                                ? 'bg-[#8A5A12]/18 text-[#8A5A12] border-[#8A5A12]/40'
                                : 'bg-[#F6F4EE] text-[#626A66] border-[#DBE3DF]'
                            }`}
                            title={owner ? `${owner.name} (${owner.role})` : 'Unassigned'}
                          >
                            {owner ? owner.initials : <UserCheck className="h-3 w-3" />}
                          </span>
                          <select
                            value={d.ownerId}
                            onChange={(e) => onAssignOwner(d.id, e.target.value)}
                            aria-label={`Assign partner owner for ${d.candidate.companyName}`}
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#F6F4EE] border border-[#DBE3DF] text-[10.5px] text-[#14171A] focus:outline-none focus:border-[#8A5A12]"
                          >
                            <option value="">Assign Partner Owner...</option>
                            {teamRoster.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.initials} · {m.name} ({m.role})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="text-[11px] text-[#626A66] line-clamp-2 leading-relaxed">
                          <Sparkles className="h-3 w-3 text-[#8A5A12] inline mr-1 -mt-0.5" />
                          {d.warmIntro.mutualBridgeHint}
                        </div>

                        {/* Latest Outreach / Meeting Note Preview + Inline Expandable Log */}
                        <div className="rounded-lg bg-[#F6F4EE] border border-[#DBE3DF] p-2 space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedNotesCardId(notesOpen ? null : d.id)
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-[#17694A] hover:text-[#14171A] transition"
                            >
                              <MessageSquare className="h-3 w-3" />
                              {d.notes.length} Note{d.notes.length === 1 ? '' : 's'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedNotesCardId(notesOpen ? null : d.id)
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-mono text-[#8A5A12] hover:text-[#14171A]"
                            >
                              <MessageSquarePlus className="h-3 w-3" />
                              {notesOpen ? 'Hide' : 'Log Note'}
                            </button>
                          </div>

                          {!notesOpen && latestNote && (
                            <div className="text-[10.5px] text-[#3F4542] line-clamp-2 leading-snug">
                              <span className="font-mono text-[#8A5A12] mr-1">
                                {latestNote.authorInitials}:
                              </span>
                              {latestNote.text}
                              <span className="block text-[9.5px] font-mono text-[#626A66] mt-0.5">
                                {NOTE_KIND_LABELS[latestNote.kind]} · {formatShortTime(latestNote.timestamp)}
                              </span>
                            </div>
                          )}

                          {notesOpen && (
                            <div className="pt-1 border-t border-[#DBE3DF] space-y-2">
                              {d.notes.length > 0 && (
                                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-0.5">
                                  {d.notes.map((n) => (
                                    <div
                                      key={n.id}
                                      className="p-1.5 rounded bg-[#111714] border border-[#DBE3DF] text-[10.5px] space-y-0.5"
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="font-mono text-[9.5px] text-[#8A5A12] font-semibold">
                                          {n.authorInitials} · {NOTE_KIND_LABELS[n.kind]}
                                        </span>
                                        <div className="flex items-center gap-1">
                                          <span className="font-mono text-[9px] text-[#626A66]">
                                            {formatShortTime(n.timestamp)}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() => onDeleteNote(d.id, n.id)}
                                            aria-label="Delete note"
                                            className="text-[#626A66] hover:text-[#B3122A]"
                                          >
                                            <Trash2 className="h-2.5 w-2.5" />
                                          </button>
                                        </div>
                                      </div>
                                      <p className="text-[#3F4542] leading-snug">{n.text}</p>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="flex items-center gap-1">
                                <select
                                  value={noteKindByDeal[d.id] ?? 'outreach'}
                                  onChange={(e) =>
                                    setNoteKindByDeal((prev) => ({
                                      ...prev,
                                      [d.id]: e.target.value as OutreachNoteKind,
                                    }))
                                  }
                                  aria-label="Note type"
                                  className="px-1.5 py-1 rounded bg-[#EAEFEC] border border-[#BECEC6] text-[10px] font-mono text-[#8A5A12]"
                                >
                                  <option value="outreach">Outreach</option>
                                  <option value="meeting">Meeting</option>
                                  <option value="diligence">Diligence</option>
                                  <option value="ic-prep">IC Prep</option>
                                </select>
                                <input
                                  type="text"
                                  value={noteDraftByDeal[d.id] ?? ''}
                                  onChange={(e) =>
                                    setNoteDraftByDeal((prev) => ({
                                      ...prev,
                                      [d.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      submitCardNote(d.id, d.ownerId);
                                    }
                                  }}
                                  placeholder="Add outreach/call note..."
                                  className="flex-1 min-w-0 px-2 py-1 rounded bg-[#EAEFEC] border border-[#BECEC6] text-[10.5px] text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#17694A]"
                                />
                                <button
                                  type="button"
                                  onClick={() => submitCardNote(d.id, d.ownerId)}
                                  className="px-2 py-1 rounded bg-[#17694A] text-[#E4EAE7] font-semibold text-[10px] shrink-0"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Prominent 1-Click MeridianVC IC Handoff Export on PARTNER_MEETING / SENT_TO_IC */}
                        {isIcReady && (
                          <button
                            type="button"
                            onClick={() => onExportIcHandoff(d)}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-gradient-to-r from-[#D93A0F] to-[#8A5A12] hover:brightness-110 text-[#E4EAE7] font-semibold text-[11px] transition shadow-[0_4px_14px_rgba(224,122,95,0.25)]"
                          >
                            <FileJson className="h-3.5 w-3.5 shrink-0" />
                            <span>Export IC Handoff Packet (MeridianVC JSON)</span>
                          </button>
                        )}

                        {/* Actions */}
                        <div className="pt-2 border-t border-[#DBE3DF] flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyNote(d.id, d.warmIntro.partnerColdNote)}
                              title="Copy Partner Cold Note"
                              className="p-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] text-[#3F4542] hover:text-[#14171A] transition"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-[#17694A]" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectDossier(d)}
                              title="Inspect Dossier"
                              className="p-1.5 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] text-[#3F4542] hover:text-[#14171A] transition"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {col.next ? (
                            <button
                              type="button"
                              onClick={() => onUpdateStatus(d.id, col.next!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D93A0F]/15 hover:bg-[#D93A0F] text-[#D93A0F] hover:text-[#E4EAE7] font-medium text-[11px] transition"
                            >
                              Advance
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          ) : (
                            <span className="text-[10px] font-mono text-[#17694A] font-semibold">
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
                          className="w-full px-2 py-1 rounded-lg bg-[#F6F4EE] border border-[#DBE3DF] text-[10px] font-mono text-[#626A66] focus:outline-none focus:border-[#D93A0F]"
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
            <h3 className="font-display text-sm font-semibold text-[#14171A]">
              Passed / Archived Deals ({passedItems.length})
            </h3>
            <span className="text-[11px] font-mono text-[#626A66]">
              Restore any deal to Discovered anytime
            </span>
          </div>
          {passedItems.length === 0 ? (
            <p className="text-xs text-[#626A66]">No startups marked as Passed yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {passedItems.map((d) => (
                <div
                  key={d.id}
                  className="p-3 rounded-xl bg-[#ECF1EE] border border-[#BECEC6] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#14171A] truncate">
                      {d.candidate.companyName}
                    </div>
                    <div className="text-[11px] text-[#626A66] font-mono">
                      Fit {d.thesisFitScore} · Vel {d.momentumVelocityScore}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(d.id, 'DISCOVERED')}
                    className="px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] text-[11px] text-[#8A5A12] shrink-0"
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
