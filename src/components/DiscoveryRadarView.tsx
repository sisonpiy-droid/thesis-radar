'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Download,
  FileSpreadsheet,
  Copy,
  Check,
  ShieldAlert,
  ShieldCheck,
  Search,
  ExternalLink,
  Github,
  X,
  Activity,
  ChevronDown,
  ChevronUp,
  Loader2,
  Sparkles,
  Clock,
  AlertTriangle,
  Globe,
  UserCheck,
  MessageSquarePlus,
  FileJson,
  Trash2,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import {
  ConvictionFunnelChart,
  MomentumSparkline,
  SourceMixDonutChart,
  ThesisVelocityMatrixChart,
} from './RadarCharts';
import type {
  ConvictionTier,
  DiscoveryRunResult,
  OutreachNote,
  OutreachNoteKind,
  PipelineStatus,
  RankedStartupDossier,
  SourcingMandate,
  TeamMember,
  TimingWindow,
  TraceSpan,
} from '@/lib/radar/types';

/* -------------------------------------------------------------------------- */
/* Shared Formatting Helpers                                                  */
/* -------------------------------------------------------------------------- */

const PIPELINE_OPTIONS: PipelineStatus[] = [
  'DISCOVERED',
  'CONTACTED',
  'INTRO_REQUESTED',
  'PARTNER_MEETING',
  'SENT_TO_IC',
  'PASSED',
];

function formatTiming(w: TimingWindow): { label: string; className: string } {
  if (w === 'PRE_CONSENSUS_STEALTH') {
    return {
      label: 'Pre-Consensus Stealth',
      className: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35',
    };
  }
  if (w === 'INFLECTION_POINT') {
    return {
      label: 'Inflection Point',
      className: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35',
    };
  }
  return {
    label: 'Crowded Consensus',
    className: 'bg-[#E63946]/15 text-[#E63946] border-[#E63946]/35',
  };
}

function formatTier(t: ConvictionTier): { label: string; className: string } {
  if (t === 'TIER_1_MEET_NOW') {
    return {
      label: 'Tier 1 · Meet Now',
      className: 'bg-[#E07A5F]/18 text-[#E07A5F] border-[#E07A5F]/45',
    };
  }
  if (t === 'TIER_2_WATCHLIST') {
    return {
      label: 'Tier 2 · Watchlist',
      className: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35',
    };
  }
  return {
    label: 'Filtered Anti-Thesis',
    className: 'bg-[#E63946]/15 text-[#E63946] border-[#E63946]/40',
  };
}

/* -------------------------------------------------------------------------- */
/* Reusable OpenTelemetry Trace Waterfall                                     */
/* -------------------------------------------------------------------------- */

function TraceWaterfall({
  spans,
  totalLatencyMs,
  traceId,
}: {
  spans: TraceSpan[];
  totalLatencyMs: number;
  traceId: string;
}) {
  const [expandedSpanId, setExpandedSpanId] = useState<string | null>(null);
  const safeTotal = Math.max(1, totalLatencyMs);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#857A6D]">
        <span>TRACE ID: {traceId}</span>
        <span>TOTAL SPAN: {totalLatencyMs} ms · {spans.length} NODES</span>
      </div>

      <div className="space-y-1.5">
        {spans.map((span) => {
          const leftPct = Math.min(92, (span.startOffsetMs / safeTotal) * 100);
          const widthPct = Math.max(4, Math.min(100 - leftPct, (span.durationMs / safeTotal) * 100));
          const expanded = expandedSpanId === span.spanId;
          const barColor =
            span.status === 'ok'
              ? '#2EC4B6'
              : span.status === 'retry'
                ? '#D4A373'
                : '#E07A5F';

          return (
            <div
              key={span.spanId}
              className="rounded-xl bg-[#13100E] border border-[#2A241E] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedSpanId(expanded ? null : span.spanId)}
                className="w-full p-2.5 text-left hover:bg-[#1C1814] transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: barColor }}
                    />
                    <span className="font-mono font-semibold text-[#F5EFE6] truncate">
                      {span.nodeName}
                    </span>
                    <span className="text-[10px] font-mono text-[#857A6D] hidden sm:inline">
                      ({span.agent})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[#B8ADA0] shrink-0">
                    <span>{span.durationMs}ms</span>
                    <span className="text-[#857A6D]">{span.tokensEstimate} tok</span>
                    <span className="text-[#D4A373]">${span.costUsd.toFixed(4)}</span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[#857A6D]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[#857A6D]" />
                    )}
                  </div>
                </div>

                {/* Timeline Bar */}
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#241F1A] relative overflow-hidden">
                  <div
                    className="h-full rounded-full absolute top-0"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-[#857A6D] line-clamp-1">
                  {span.summary}
                </div>
              </button>

              {expanded && (
                <div className="px-3 pb-3 pt-1 border-t border-[#241E19] bg-[#0F0C0A]">
                  <div className="text-[10px] font-mono uppercase text-[#857A6D] mb-1">
                    Span Payload Preview
                  </div>
                  <pre className="text-[10.5px] font-mono text-[#B8ADA0] overflow-x-auto max-h-40 leading-relaxed">
                    {JSON.stringify(span.payloadPreview, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Exported Full Dossier Slide-Over Panel                                     */
/* -------------------------------------------------------------------------- */

const NOTE_KIND_META: Record<OutreachNoteKind, { label: string; className: string }> = {
  outreach: {
    label: 'Outreach',
    className: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35',
  },
  meeting: {
    label: 'Meeting',
    className: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/35',
  },
  diligence: {
    label: 'Diligence',
    className: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/35',
  },
  'ic-prep': {
    label: 'IC Prep',
    className: 'bg-[#F5EFE6]/12 text-[#F5EFE6] border-[#F5EFE6]/30',
  },
};

function formatNoteTimestamp(iso: string): string {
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

interface DossierSlideOverProps {
  dossier: RankedStartupDossier | null;
  pipelineStatus: PipelineStatus;
  ownerId?: string;
  notes: OutreachNote[];
  teamRoster: TeamMember[];
  runResult: DiscoveryRunResult | null;
  onClose: () => void;
  onUpdateStatus: (dossierId: string, status: PipelineStatus) => void;
  onAssignOwner: (dossierId: string, memberId: string) => void;
  onAddNote: (
    dossierId: string,
    payload: { authorId: string; kind: OutreachNoteKind; text: string }
  ) => void;
  onDeleteNote: (dossierId: string, noteId: string) => void;
  onExportIcHandoff: (dossier: RankedStartupDossier) => void;
}

export function DossierSlideOver({
  dossier,
  pipelineStatus,
  ownerId,
  notes,
  teamRoster,
  runResult,
  onClose,
  onUpdateStatus,
  onAssignOwner,
  onAddNote,
  onDeleteNote,
  onExportIcHandoff,
}: DossierSlideOverProps) {
  const [copiedNote, setCopiedNote] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [noteKind, setNoteKind] = useState<OutreachNoteKind>('outreach');
  const [noteAuthorId, setNoteAuthorId] = useState<string>('');

  useEffect(() => {
    if (!dossier) return;
    setNoteAuthorId(ownerId || teamRoster[0]?.id || '');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dossier, ownerId, teamRoster, onClose]);

  if (!dossier) return null;

  const tier = formatTier(dossier.convictionTier);
  const timing = formatTiming(dossier.timingWindow);
  const isIcEligible =
    pipelineStatus === 'PARTNER_MEETING' || pipelineStatus === 'SENT_TO_IC';
  const assignedMember = teamRoster.find((m) => m.id === ownerId) ?? null;

  function handleNoteSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dossier || !noteText.trim()) return;
    const effectiveAuthorId = noteAuthorId || ownerId || teamRoster[0]?.id || 'tm-default';
    onAddNote(dossier.id, {
      authorId: effectiveAuthorId,
      kind: noteKind,
      text: noteText.trim(),
    });
    setNoteText('');
  }

  function copyColdNote() {
    if (!dossier) return;
    const fullText = `Subject: ${dossier.warmIntro.outreachSubject}\n\n${dossier.warmIntro.partnerColdNote}`;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(fullText);
      setCopiedNote(true);
      setTimeout(() => setCopiedNote(false), 1800);
    }
  }

  const axes = [
    { label: 'Founder Pedigree', value: dossier.dimensions.founderPedigree, color: '#D4A373' },
    { label: 'Product Velocity', value: dossier.dimensions.productVelocity, color: '#2EC4B6' },
    { label: 'Market Pull', value: dossier.dimensions.marketPull, color: '#E07A5F' },
    { label: 'Thesis Alignment', value: dossier.dimensions.thesisAlignment, color: '#F5EFE6' },
  ];

  const hasFlags = dossier.hypeTrapFlags.length > 0 || dossier.antiThesisHits.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${dossier.candidate.companyName} Ranked Dossier`}
    >
      <div
        className="w-full max-w-2xl h-full bg-[#14110E] border-l border-[#332B23] overflow-y-auto shadow-[0_0_60px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-10 bg-[#14110E]/95 backdrop-blur-md border-b border-[#2A241E] p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${tier.className}`}>
                  {tier.label}
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono border ${timing.className}`}>
                  {timing.label}
                </span>
                {dossier.reRankedBySkeptic && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#E63946]/20 text-[#E63946] border border-[#E63946]/40">
                    SKEPTIC RE-RANKED
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#F5EFE6] truncate">
                {dossier.candidate.companyName}
              </h2>
              <p className="text-xs text-[#B8ADA0] mt-0.5">
                {dossier.candidate.sector} · {dossier.candidate.stage} · {dossier.candidate.geography} · Founded {dossier.candidate.foundedYear}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] text-[#B8ADA0] hover:text-[#F5EFE6] shrink-0"
              aria-label="Close dossier"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Links & Pipeline Status Selector */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {dossier.candidate.websiteUrl && (
                <a
                  href={dossier.candidate.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#F5EFE6]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#E07A5F]" />
                  Website
                </a>
              )}
              {dossier.candidate.githubRepo && (
                <a
                  href={
                    dossier.candidate.githubRepo.startsWith('http')
                      ? dossier.candidate.githubRepo
                      : `https://github.com/${dossier.candidate.githubRepo}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs font-mono text-[#2EC4B6]"
                >
                  <Github className="h-3.5 w-3.5" />
                  {dossier.candidate.githubRepo}
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-[#D4A373]" />
                <select
                  value={ownerId ?? ''}
                  onChange={(e) => onAssignOwner(dossier.id, e.target.value)}
                  aria-label="Partner owner"
                  className="px-2.5 py-1.5 rounded-xl bg-[#211C17] border border-[#3A3128] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#D4A373]"
                >
                  <option value="">Unassigned Owner</option>
                  {teamRoster.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.initials} · {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-[#857A6D]">STAGE:</span>
                <select
                  value={pipelineStatus}
                  onChange={(e) =>
                    onUpdateStatus(dossier.id, e.target.value as PipelineStatus)
                  }
                  aria-label="Pipeline status"
                  className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#E07A5F]/50 text-xs font-mono font-semibold text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
                >
                  {PIPELINE_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 1-Click MeridianVC IC Handoff Banner when Partner Meeting / Sent to IC */}
          {isIcEligible && (
            <div className="mt-3 p-3 rounded-xl bg-gradient-to-r from-[#E07A5F]/18 via-[#D4A373]/12 to-[#2EC4B6]/12 border border-[#E07A5F]/45 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs">
                <div className="font-semibold text-[#F5EFE6]">
                  Investment Committee Handoff Ready ({pipelineStatus.replaceAll('_', ' ')})
                </div>
                <div className="text-[11px] text-[#B8ADA0]">
                  Includes conviction scores, [S1..S5] signals, {notes.length} team note
                  {notes.length === 1 ? '' : 's'}
                  {assignedMember ? ` & owner ${assignedMember.name}` : ''}.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onExportIcHandoff(dossier)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs transition shadow-[0_4px_16px_rgba(224,122,95,0.3)]"
              >
                <FileJson className="h-3.5 w-3.5" />
                Export IC Handoff Packet (MeridianVC JSON)
              </button>
            </div>
          )}
        </div>

        {/* Drawer Body */}
        <div className="p-5 space-y-5">
          {/* Score Cards + 6m Momentum Sparkline */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-[#1B1713] border border-[#2A241E]">
              <div className="text-[10px] font-mono text-[#857A6D]">CONVICTION</div>
              <div className="text-2xl font-mono font-bold text-[#E07A5F] tabular-nums mt-0.5">
                {dossier.compositeConvictionScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#1B1713] border border-[#2A241E]">
              <div className="text-[10px] font-mono text-[#857A6D]">THESIS FIT</div>
              <div className="text-2xl font-mono font-bold text-[#F5EFE6] tabular-nums mt-0.5">
                {dossier.thesisFitScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#1B1713] border border-[#2A241E]">
              <div className="text-[10px] font-mono text-[#857A6D]">VELOCITY</div>
              <div className="text-2xl font-mono font-bold text-[#2EC4B6] tabular-nums mt-0.5">
                {dossier.momentumVelocityScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#1B1713] border border-[#2A241E] flex flex-col justify-between">
              <div className="text-[10px] font-mono text-[#857A6D]">6M TRAJECTORY</div>
              <div className="mt-1">
                <MomentumSparkline
                  values={dossier.sparkline6m}
                  tier={dossier.convictionTier}
                  width={92}
                  height={28}
                />
              </div>
            </div>
          </div>

          {/* 4-Axis Signal Bars */}
          <div className="p-4 rounded-2xl bg-[#191512] border border-[#2A241E] space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
              4-Axis Conviction Breakdown
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {axes.map((ax) => (
                <div key={ax.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#B8ADA0]">{ax.label}</span>
                    <span className="font-mono font-semibold text-[#F5EFE6] tabular-nums">
                      {ax.value}/100
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#26201B] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${ax.value}%`, backgroundColor: ax.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Why Now & Founder Context */}
          <div className="p-4 rounded-2xl bg-[#191512] border border-[#2A241E] space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
              Why Now &amp; Founder Pedigree
            </h3>
            <p className="text-xs sm:text-sm text-[#F5EFE6]/90 leading-relaxed">
              {dossier.whyNowSummary}
            </p>
            <div className="text-xs text-[#B8ADA0] pt-2 border-t border-[#241E19]">
              <strong className="text-[#D4A373]">Founders: </strong>
              {dossier.candidate.founderSummary}
            </div>
            {dossier.candidate.priorCompanies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {dossier.candidate.priorCompanies.map((org) => (
                  <span
                    key={org}
                    className="px-2 py-0.5 rounded-md bg-[#211C17] border border-[#2A241E] font-mono text-[10px] text-[#D4A373]"
                  >
                    {org}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Skeptic Hype-Filter & Anti-Thesis Audit */}
          <div
            className={`p-4 rounded-2xl border space-y-2 ${
              hasFlags
                ? 'bg-[#E63946]/10 border-[#E63946]/40'
                : 'bg-[#2EC4B6]/8 border-[#2EC4B6]/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {hasFlags ? (
                <ShieldAlert className="h-4 w-4 text-[#E63946]" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-[#2EC4B6]" />
              )}
              <h3
                className={`font-display text-sm font-semibold ${
                  hasFlags ? 'text-[#E63946]' : 'text-[#2EC4B6]'
                }`}
              >
                {hasFlags
                  ? 'Adversarial Skeptic Hype-Filter & Anti-Thesis Flags'
                  : 'Passed Adversarial Skeptic Hype-Filter'}
              </h3>
            </div>
            {hasFlags ? (
              <ul className="space-y-1.5 text-xs text-[#F5EFE6]/90 list-disc pl-5">
                {dossier.antiThesisHits.map((hit) => (
                  <li key={`anti-${hit}`}>
                    <strong className="text-[#E63946]">Anti-Thesis Exclusion:</strong> {hit}
                  </li>
                ))}
                {dossier.hypeTrapFlags.map((flag) => (
                  <li key={`hype-${flag}`}>
                    <strong className="text-[#E07A5F]">Hype Trap Flag:</strong> {flag}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#B8ADA0]">
                Zero anti-thesis exclusions matched and zero vanity-hype / thin-wrapper patterns triggered.
              </p>
            )}
          </div>

          {/* Live Harvest Telemetry (when present) */}
          {dossier.liveHarvest && (
            <div className="p-4 rounded-2xl bg-[#191512] border border-[#2EC4B6]/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#2EC4B6]">
                  <Globe className="h-4 w-4" />
                  Live GitHub &amp; Web Harvest Telemetry
                </span>
                <span className="font-mono text-[11px] text-[#857A6D]">
                  {dossier.liveHarvest.latencyMs}ms
                </span>
              </div>
              <p className="text-xs text-[#B8ADA0]">{dossier.liveHarvest.note}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                {dossier.liveHarvest.githubFetched && (
                  <>
                    <div className="p-2 rounded-lg bg-[#13100E] border border-[#2A241E]">
                      <div className="text-[#857A6D] text-[9px]">GH STARS</div>
                      <div className="text-[#F5EFE6] font-semibold">
                        {dossier.liveHarvest.githubStars?.toLocaleString() ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#13100E] border border-[#2A241E]">
                      <div className="text-[#857A6D] text-[9px]">FORKS</div>
                      <div className="text-[#F5EFE6] font-semibold">
                        {dossier.liveHarvest.githubForks?.toLocaleString() ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#13100E] border border-[#2A241E]">
                      <div className="text-[#857A6D] text-[9px]">LANGUAGE</div>
                      <div className="text-[#2EC4B6] font-semibold">
                        {dossier.liveHarvest.githubLanguage ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#13100E] border border-[#2A241E]">
                      <div className="text-[#857A6D] text-[9px]">OPEN ISSUES</div>
                      <div className="text-[#F5EFE6] font-semibold">
                        {dossier.liveHarvest.githubOpenIssues ?? '—'}
                      </div>
                    </div>
                  </>
                )}
              </div>
              {dossier.liveHarvest.websiteSignals.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {dossier.liveHarvest.websiteSignals.map((sig) => (
                    <span
                      key={sig}
                      className="px-2 py-0.5 rounded bg-[#2EC4B6]/12 text-[#2EC4B6] font-mono text-[10px]"
                    >
                      {sig}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Cited Signals [S1..S5] */}
          <div className="p-4 rounded-2xl bg-[#191512] border border-[#2A241E] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
                Cited Evidence Signals ({dossier.signals.length})
              </h3>
              <span className="font-mono text-[10px] text-[#857A6D]">GROUNDED [S1..S5]</span>
            </div>
            <div className="space-y-2">
              {dossier.signals.map((sig) => (
                <div
                  key={sig.id}
                  className="p-3 rounded-xl bg-[#13100E] border border-[#241E19] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[#E07A5F]/18 text-[#E07A5F] font-mono text-[10px] font-bold">
                        [{sig.id}]
                      </span>
                      <span className="text-xs font-semibold text-[#F5EFE6]">{sig.label}</span>
                      <span className="text-[10px] font-mono text-[#857A6D] uppercase">
                        {sig.channel}
                      </span>
                    </div>
                    <p className="text-xs text-[#B8ADA0] leading-relaxed">{sig.evidence}</p>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      sig.weightDelta >= 0 ? 'text-[#2EC4B6]' : 'text-[#E63946]'
                    }`}
                  >
                    {sig.weightDelta >= 0 ? `+${sig.weightDelta}` : sig.weightDelta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Warm-Intro Path & Grounded Partner Cold Note */}
          <div className="p-4 rounded-2xl bg-[#191512] border border-[#E07A5F]/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
                  Warm-Intro Path &amp; Grounded Partner Cold Note
                </h3>
                <p className="text-xs text-[#D4A373] mt-0.5">
                  {dossier.warmIntro.bestPathType.replaceAll('_', ' ')} ·{' '}
                  {dossier.warmIntro.mutualBridgeHint}
                </p>
              </div>
              <button
                type="button"
                onClick={copyColdNote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-xs transition"
              >
                {copiedNote ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Partner Note
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded font-mono text-[10px] ${
                  dossier.warmIntro.buzzwordCheckPassed
                    ? 'bg-[#2EC4B6]/15 text-[#2EC4B6]'
                    : 'bg-[#E63946]/15 text-[#E63946]'
                }`}
              >
                {dossier.warmIntro.buzzwordCheckPassed
                  ? '✓ Zero-Buzzword Check Passed'
                  : '⚠ Buzzword Lint Warning'}
              </span>
              {dossier.warmIntro.citedSignalIds.map((sid) => (
                <span
                  key={sid}
                  className="px-1.5 py-0.5 rounded bg-[#211C17] border border-[#2A241E] font-mono text-[10px] text-[#E07A5F]"
                >
                  [{sid}]
                </span>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#110E0C] border border-[#2A241E] space-y-2">
              <div className="text-xs font-mono text-[#D4A373]">
                Subject: <span className="text-[#F5EFE6]">{dossier.warmIntro.outreachSubject}</span>
              </div>
              <p className="text-xs text-[#F5EFE6]/90 whitespace-pre-line leading-relaxed">
                {dossier.warmIntro.partnerColdNote}
              </p>
            </div>

            {dossier.diligenceHooks.length > 0 && (
              <div className="pt-2 border-t border-[#241E19]">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D] mb-1.5">
                  First-Meeting Diligence Hooks
                </div>
                <ul className="space-y-1 text-xs text-[#B8ADA0] list-disc pl-4">
                  {dossier.diligenceHooks.map((hook) => (
                    <li key={hook}>{hook}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

            {/* Collaborative Partner Owner & Timestamped Outreach / Meeting Notes Log */}
          <div className="p-4 rounded-2xl bg-[#191512] border border-[#332B23] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-[#2EC4B6]" />
                <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">
                  Partner Ownership &amp; Outreach / Meeting Log ({notes.length})
                </h3>
              </div>
              {assignedMember ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#D4A373]/15 border border-[#D4A373]/35 text-[11px] text-[#D4A373]">
                  <span className="font-mono font-bold">{assignedMember.initials}</span>
                  <span>{assignedMember.name}</span>
                  <span className="text-[10px] opacity-80">· {assignedMember.role}</span>
                </span>
              ) : (
                <span className="text-[11px] font-mono text-[#857A6D]">No partner owner yet</span>
              )}
            </div>

            {/* Add Note Form */}
            <form onSubmit={handleNoteSubmit} className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={noteAuthorId || ownerId || teamRoster[0]?.id || ''}
                  onChange={(e) => setNoteAuthorId(e.target.value)}
                  aria-label="Note author"
                  className="px-2.5 py-1.5 rounded-lg bg-[#120F0D] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#2EC4B6]"
                >
                  {teamRoster.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.initials} · {m.name}
                    </option>
                  ))}
                </select>

                <div className="flex flex-wrap items-center gap-1">
                  {(['outreach', 'meeting', 'diligence', 'ic-prep'] as OutreachNoteKind[]).map(
                    (k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setNoteKind(k)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-mono border transition ${
                          noteKind === k
                            ? NOTE_KIND_META[k].className
                            : 'bg-[#120F0D] text-[#857A6D] border-[#241E19] hover:text-[#F5EFE6]'
                        }`}
                      >
                        {NOTE_KIND_META[k].label}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Log outreach reply, founder call takeaway, reference check, or IC question..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#120F0D] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                />
                <button
                  type="submit"
                  disabled={!noteText.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] disabled:opacity-45 text-[#0E0C0A] font-semibold text-xs transition shrink-0"
                >
                  Log Note
                </button>
              </div>
            </form>

            {/* Notes Timeline */}
            {notes.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#13100E] border border-dashed border-[#2A241E] text-xs text-[#857A6D] text-center">
                No outreach or meeting notes logged for {dossier.candidate.companyName} yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {notes.map((n) => {
                  const meta = NOTE_KIND_META[n.kind] ?? NOTE_KIND_META.outreach;
                  return (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl bg-[#13100E] border border-[#241E19] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-6 w-6 rounded-lg bg-[#211C17] border border-[#332B23] flex items-center justify-center font-mono text-[10px] font-bold text-[#D4A373] shrink-0">
                            {n.authorInitials}
                          </span>
                          <span className="text-xs font-semibold text-[#F5EFE6] truncate">
                            {n.authorName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-[#857A6D]">
                            {formatNoteTimestamp(n.timestamp)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(dossier.id, n.id)}
                            title="Delete note"
                            className="text-[#857A6D] hover:text-[#E63946] transition"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#B8ADA0] leading-relaxed pl-8">{n.text}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* OpenTelemetry Trace Waterfall inside Dossier */}
          {runResult && runResult.spans.length > 0 && (
            <div className="rounded-2xl bg-[#191512] border border-[#2A241E] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTrace((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#211C17] transition"
              >
                <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[#F5EFE6]">
                  <Activity className="h-4 w-4 text-[#2EC4B6]" />
                  OpenTelemetry 7-Node Run Trace ({runResult.totalLatencyMs}ms)
                </span>
                {showTrace ? (
                  <ChevronUp className="h-4 w-4 text-[#857A6D]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#857A6D]" />
                )}
              </button>
              {showTrace && (
                <div className="p-4 pt-1 border-t border-[#241E19]">
                  <TraceWaterfall
                    spans={runResult.spans}
                    totalLatencyMs={runResult.totalLatencyMs}
                    traceId={runResult.traceId}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* DiscoveryRadarView                                                         */
/* -------------------------------------------------------------------------- */

interface DiscoveryRadarViewProps {
  runResult: DiscoveryRunResult | null;
  mandate: SourcingMandate;
  workspaceName: string;
  pipelineStatuses: Record<string, PipelineStatus>;
  dealOwners: Record<string, string>;
  dealNotes: Record<string, OutreachNote[]>;
  teamRoster: TeamMember[];
  selectedDossierId: string | null;
  isScanning: boolean;
  onRunScan: (enableLiveHarvest?: boolean) => Promise<void>;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
  onDownloadDigest: () => void;
  onExportCsv: () => void;
  onCopySlackAlert: () => void;
}

export function DiscoveryRadarView({
  runResult,
  mandate,
  workspaceName,
  pipelineStatuses,
  dealOwners,
  dealNotes,
  teamRoster,
  selectedDossierId,
  isScanning,
  onRunScan,
  onSelectDossier,
  onDownloadDigest,
  onExportCsv,
  onCopySlackAlert,
}: DiscoveryRadarViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tierFilter, setTierFilter] = useState<'ALL' | ConvictionTier>('ALL');
  const [sortBy, setSortBy] = useState<'conviction' | 'fit' | 'velocity'>('conviction');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedSlack, setCopiedSlack] = useState(false);
  const [showWaterfall, setShowWaterfall] = useState(false);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const dossiers = runResult?.rankedDossiers ?? [];

  const filteredDossiers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...dossiers]
      .filter((d) => {
        if (tierFilter !== 'ALL' && d.convictionTier !== tierFilter) return false;
        if (
          q &&
          !d.candidate.companyName.toLowerCase().includes(q) &&
          !d.candidate.sector.toLowerCase().includes(q) &&
          !d.candidate.geography.toLowerCase().includes(q) &&
          !d.candidate.pitchDescription.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'fit') return b.thesisFitScore - a.thesisFitScore;
        if (sortBy === 'velocity') return b.momentumVelocityScore - a.momentumVelocityScore;
        return b.compositeConvictionScore - a.compositeConvictionScore;
      });
  }, [dossiers, tierFilter, sortBy, searchQuery]);

  function handleSlackCopy() {
    onCopySlackAlert();
    setCopiedSlack(true);
    setTimeout(() => setCopiedSlack(false), 1800);
  }

  return (
    <div ref={containerRef} className="space-y-5">
      {/* Action & Export Command Bar */}
      <div
        data-gsap-card
        className="espresso-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3"
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5EFE6] tracking-tight">
              Discovery Radar
            </h2>
            {runResult && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#211C17] border border-[#2A241E] font-mono text-[10px] text-[#2EC4B6]">
                {runResult.providerUsed} · {runResult.totalLatencyMs}ms · $
                {runResult.totalCostUsd.toFixed(4)}
              </span>
            )}
          </div>
          <p className="text-xs text-[#857A6D] mt-0.5">
            <span className="text-[#D4A373] font-medium">{workspaceName}</span> · {mandate.mandateTitle} · Check {mandate.targetCheckRange}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void onRunScan(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] disabled:opacity-60 text-[#0E0C0A] font-semibold text-xs transition"
          >
            {isScanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            Re-Scan Universe
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => void onRunScan(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2EC4B6]/40 text-xs font-medium text-[#2EC4B6] disabled:opacity-60 transition"
            title="Fetch live GitHub and web signals for all candidates"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Live Re-Harvest
          </button>

          <button
            type="button"
            onClick={onDownloadDigest}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] disabled:opacity-40 transition"
          >
            <Download className="h-3.5 w-3.5 text-[#D4A373]" />
            Partner Digest (HTML)
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] disabled:opacity-40 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#2EC4B6]" />
            Affinity CSV
          </button>

          <button
            type="button"
            onClick={handleSlackCopy}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] disabled:opacity-40 transition"
          >
            {copiedSlack ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2EC4B6]" />
                Slack Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#E07A5F]" />
                Copy Slack Alert
              </>
            )}
          </button>
        </div>
      </div>

      {/* 5-Card KPI Telemetry Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
            Startups Scanned
          </div>
          <div className="font-mono text-2xl font-bold text-[#F5EFE6] tabular-nums mt-1">
            {runResult?.summary.totalScanned ?? 0}
          </div>
          <div className="text-[11px] text-[#857A6D] mt-0.5">Active universe</div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#E07A5F]">
            Tier-1 Meet Now
          </div>
          <div className="font-mono text-2xl font-bold text-[#E07A5F] tabular-nums mt-1">
            {runResult?.summary.tier1Count ?? 0}
          </div>
          <div className="text-[11px] text-[#B8ADA0] mt-0.5">Partner priority</div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#E63946]">
            Hype Traps Caught
          </div>
          <div className="font-mono text-2xl font-bold text-[#E63946] tabular-nums mt-1">
            {runResult?.summary.hypeTrapsCaught ?? 0}
          </div>
          <div className="text-[11px] text-[#B8ADA0] mt-0.5">
            {runResult?.summary.filteredOutCount ?? 0} filtered anti-thesis
          </div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#D4A373]">
            Avg Thesis Fit
          </div>
          <div className="font-mono text-2xl font-bold text-[#D4A373] tabular-nums mt-1">
            {runResult?.summary.avgThesisFit ?? 0}
            <span className="text-xs text-[#857A6D] font-normal">/100</span>
          </div>
          <div className="text-[11px] text-[#857A6D] mt-0.5">
            Avg Velocity: {runResult?.summary.avgVelocity ?? 0}
          </div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4 col-span-2 md:col-span-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
            Skeptic Audit
          </div>
          <div className="mt-1.5">
            {runResult?.summary.skepticRerankTriggered ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E63946]/15 border border-[#E63946]/40 text-xs font-mono font-semibold text-[#E63946]">
                <ShieldAlert className="h-3.5 w-3.5" />
                Re-Ranked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2EC4B6]/15 border border-[#2EC4B6]/35 text-xs font-mono font-semibold text-[#2EC4B6]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Clean
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#857A6D] mt-1">Adversarial pass</div>
        </div>
      </div>

      {/* 3 Main GSAP Sourcing Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8">
          <ThesisVelocityMatrixChart
            dossiers={dossiers}
            mandate={mandate}
            selectedId={selectedDossierId}
            onSelectDossier={onSelectDossier}
          />
        </div>
        <div className="lg:col-span-4 space-y-5">
          <SourceMixDonutChart
            sourceMix={runResult?.summary.sourceMix ?? []}
            totalScanned={runResult?.summary.totalScanned ?? dossiers.length}
          />
          <ConvictionFunnelChart
            totalScanned={runResult?.summary.totalScanned ?? dossiers.length}
            dossiers={dossiers}
            pipelineStatuses={pipelineStatuses}
          />
        </div>
      </div>

      {/* Filterable Ranked Startup Dossier List */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#F5EFE6]">
              Ranked Startup Dossiers ({filteredDossiers.length})
            </h3>
            <p className="text-xs text-[#857A6D]">
              Click any startup row to open its full 4-axis dossier, [S1..S5] signals &amp; warm-intro note
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#857A6D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search company or sector..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'conviction' | 'fit' | 'velocity')
              }
              aria-label="Sort startups"
              className="px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-xs text-[#F5EFE6] focus:outline-none focus:border-[#E07A5F]"
            >
              <option value="conviction">Sort: Composite Conviction</option>
              <option value="fit">Sort: Thesis Fit</option>
              <option value="velocity">Sort: Momentum Velocity</option>
            </select>
          </div>
        </div>

        {/* Tier Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {[
            { id: 'ALL' as const, label: `All (${dossiers.length})` },
            {
              id: 'TIER_1_MEET_NOW' as const,
              label: `Tier 1 Meet Now (${runResult?.summary.tier1Count ?? 0})`,
            },
            {
              id: 'TIER_2_WATCHLIST' as const,
              label: `Tier 2 Watchlist (${runResult?.summary.tier2Count ?? 0})`,
            },
            {
              id: 'FILTERED_ANTI_THESIS' as const,
              label: `Filtered Anti-Thesis (${runResult?.summary.filteredOutCount ?? 0})`,
            },
          ].map((tab) => {
            const active = tierFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTierFilter(tab.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                  active
                    ? 'bg-[#E07A5F] text-[#0E0C0A] border-[#E07A5F] font-semibold'
                    : 'bg-[#13100E] text-[#B8ADA0] border-[#2A241E] hover:border-[#3D342B] hover:text-[#F5EFE6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Ranked Cards */}
        <div className="space-y-2.5">
          {filteredDossiers.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#857A6D] rounded-xl bg-[#13100E] border border-[#2A241E]">
              {isScanning
                ? 'Running 7-node sourcing scan...'
                : 'No startups match this filter. Try switching filter pills or scouting a live URL.'}
            </div>
          ) : (
            filteredDossiers.map((d, idx) => {
              const tier = formatTier(d.convictionTier);
              const timing = formatTiming(d.timingWindow);
              const st = pipelineStatuses[d.id] ?? d.pipelineStatus;
              const isSelected = selectedDossierId === d.id;
              const ownerMember = teamRoster.find((m) => m.id === dealOwners[d.id]) ?? null;
              const noteCount = (dealNotes[d.id] ?? []).length;
              const isIcReady = st === 'PARTNER_MEETING' || st === 'SENT_TO_IC';

              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDossier(d)}
                  className={`w-full text-left p-4 rounded-xl border transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isSelected
                      ? 'bg-[#231D18] border-[#E07A5F]'
                      : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B] hover:bg-[#191512]'
                  }`}
                >
                  {/* Left: Rank + Identity */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="h-9 w-9 rounded-xl bg-[#211C17] border border-[#2A241E] flex items-center justify-center font-mono text-xs font-bold text-[#D4A373] shrink-0">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm sm:text-base font-bold text-[#F5EFE6]">
                          {d.candidate.companyName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${tier.className}`}
                        >
                          {tier.label}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono border ${timing.className}`}
                        >
                          {timing.label}
                        </span>
                        {d.reRankedBySkeptic && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#E63946]/18 text-[#E63946] border border-[#E63946]/35">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Skeptic Re-Rank
                          </span>
                        )}
                        {isIcReady && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#E07A5F]/15 text-[#E07A5F] border border-[#E07A5F]/35">
                            <FileJson className="h-2.5 w-2.5" />
                            IC Handoff Ready
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#B8ADA0] line-clamp-1">
                        {d.whyNowSummary}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#857A6D]">
                        <span>{d.candidate.sector}</span>
                        <span>·</span>
                        <span>{d.candidate.stage}</span>
                        <span>·</span>
                        <span>{d.candidate.geography}</span>
                        <span>·</span>
                        <span className="text-[#D4A373]">{st.replaceAll('_', ' ')}</span>
                        {ownerMember && (
                          <>
                            <span>·</span>
                            <span className="text-[#2EC4B6]">
                              Owner: {ownerMember.initials} ({ownerMember.name.split(' ')[0]})
                            </span>
                          </>
                        )}
                        {noteCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#B8ADA0]">
                              {noteCount} note{noteCount === 1 ? '' : 's'}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Sparkline + Scores */}
                  <div className="flex flex-wrap items-center gap-4 lg:gap-5 shrink-0 pl-12 lg:pl-0">
                    <div>
                      <div className="text-[9px] font-mono uppercase text-[#857A6D] mb-0.5">
                        6M Velocity
                      </div>
                      <MomentumSparkline
                        values={d.sparkline6m}
                        tier={d.convictionTier}
                        width={80}
                        height={24}
                      />
                    </div>

                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <div className="text-right">
                        <div className="text-[9px] text-[#857A6D]">FIT</div>
                        <div className="text-sm font-bold text-[#F5EFE6]">{d.thesisFitScore}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] text-[#857A6D]">VEL</div>
                        <div className="text-sm font-bold text-[#2EC4B6]">
                          {d.momentumVelocityScore}
                        </div>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-xl bg-[#211C17] border border-[#2A241E] text-center min-w-[56px]">
                        <div className="text-[9px] text-[#857A6D]">SCORE</div>
                        <div className="text-base font-bold text-[#E07A5F] leading-none mt-0.5">
                          {d.compositeConvictionScore}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Collapsible OpenTelemetry Trace Waterfall Section */}
      {runResult && runResult.spans.length > 0 && (
        <div data-gsap-card className="espresso-card rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setShowWaterfall((v) => !v)}
            className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#1D1814] transition"
          >
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#2EC4B6]" />
              <span className="font-display text-sm font-semibold text-[#F5EFE6]">
                OpenTelemetry Execution Waterfall
              </span>
              <span className="px-2 py-0.5 rounded bg-[#211C17] font-mono text-[10px] text-[#B8ADA0]">
                {runResult.spans.length} Spans · {runResult.totalLatencyMs}ms
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#857A6D]">
              <Clock className="h-3.5 w-3.5" />
              {showWaterfall ? 'Hide Spans' : 'Inspect Spans'}
              {showWaterfall ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>
          {showWaterfall && (
            <div className="px-5 pb-5 pt-2 border-t border-[#2A241E]">
              <TraceWaterfall
                spans={runResult.spans}
                totalLatencyMs={runResult.totalLatencyMs}
                traceId={runResult.traceId}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
