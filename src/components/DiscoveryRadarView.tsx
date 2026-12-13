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
      className: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/35',
    };
  }
  if (w === 'INFLECTION_POINT') {
    return {
      label: 'Inflection Point',
      className: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/35',
    };
  }
  return {
    label: 'Crowded Consensus',
    className: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/35',
  };
}

function formatTier(t: ConvictionTier): { label: string; className: string } {
  if (t === 'TIER_1_MEET_NOW') {
    return {
      label: 'Tier 1 · Meet Now',
      className: 'bg-[#D93A0F]/18 text-[#D93A0F] border-[#D93A0F]/45',
    };
  }
  if (t === 'TIER_2_WATCHLIST') {
    return {
      label: 'Tier 2 · Watchlist',
      className: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/35',
    };
  }
  return {
    label: 'Filtered Anti-Thesis',
    className: 'bg-[#B3122A]/15 text-[#B3122A] border-[#B3122A]/40',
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#626A66]">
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
              ? '#17694A'
              : span.status === 'retry'
                ? '#8A5A12'
                : '#D93A0F';

          return (
            <div
              key={span.spanId}
              className="rounded-xl bg-[#ECF1EE] border border-[#BECEC6] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedSpanId(expanded ? null : span.spanId)}
                className="w-full p-2.5 text-left hover:bg-[#E1E8E4] transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: barColor }}
                    />
                    <span className="font-mono font-semibold text-[#14171A] truncate">
                      {span.nodeName}
                    </span>
                    <span className="text-[10px] font-mono text-[#626A66] hidden sm:inline">
                      ({span.agent})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[#3F4542] shrink-0">
                    <span>{span.durationMs}ms</span>
                    <span className="text-[#626A66]">{span.tokensEstimate} tok</span>
                    <span className="text-[#8A5A12]">${span.costUsd.toFixed(4)}</span>
                    {expanded ? (
                      <ChevronUp className="h-3.5 w-3.5 text-[#626A66]" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-[#626A66]" />
                    )}
                  </div>
                </div>

                {/* Timeline Bar */}
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#DFE6E2] relative overflow-hidden">
                  <div
                    className="h-full rounded-full absolute top-0"
                    style={{
                      left: `${leftPct}%`,
                      width: `${widthPct}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>
                <div className="mt-1.5 text-[11px] text-[#626A66] line-clamp-1">
                  {span.summary}
                </div>
              </button>

              {expanded && (
                <div className="px-3 pb-3 pt-1 border-t border-[#DBE3DF] bg-[#0F0C0A]">
                  <div className="text-[10px] font-mono uppercase text-[#626A66] mb-1">
                    Span Payload Preview
                  </div>
                  <pre className="text-[10.5px] font-mono text-[#3F4542] overflow-x-auto max-h-40 leading-relaxed">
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
    className: 'bg-[#17694A]/15 text-[#17694A] border-[#17694A]/35',
  },
  meeting: {
    label: 'Meeting',
    className: 'bg-[#D93A0F]/15 text-[#D93A0F] border-[#D93A0F]/35',
  },
  diligence: {
    label: 'Diligence',
    className: 'bg-[#8A5A12]/15 text-[#8A5A12] border-[#8A5A12]/35',
  },
  'ic-prep': {
    label: 'IC Prep',
    className: 'bg-[#14171A]/12 text-[#14171A] border-[#14171A]/30',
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
    { label: 'Founder Pedigree', value: dossier.dimensions.founderPedigree, color: '#8A5A12' },
    { label: 'Product Velocity', value: dossier.dimensions.productVelocity, color: '#17694A' },
    { label: 'Market Pull', value: dossier.dimensions.marketPull, color: '#D93A0F' },
    { label: 'Thesis Alignment', value: dossier.dimensions.thesisAlignment, color: '#14171A' },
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
        className="w-full max-w-2xl h-full bg-[#EAEFEC] border-l border-[#B3C6BC] overflow-y-auto shadow-[0_0_60px_rgba(0,0,0,0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Drawer Header */}
        <div className="sticky top-0 z-10 bg-[#EAEFEC]/95 backdrop-blur-md border-b border-[#BECEC6] p-5">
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
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#B3122A]/20 text-[#B3122A] border border-[#B3122A]/40">
                    SKEPTIC RE-RANKED
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#14171A] truncate">
                {dossier.candidate.companyName}
              </h2>
              <p className="text-xs text-[#3F4542] mt-0.5">
                {dossier.candidate.sector} · {dossier.candidate.stage} · {dossier.candidate.geography} · Founded {dossier.candidate.foundedYear}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] text-[#3F4542] hover:text-[#14171A] shrink-0"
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#BECEC6] text-xs text-[#14171A]"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#D93A0F]" />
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#BECEC6] text-xs font-mono text-[#17694A]"
                >
                  <Github className="h-3.5 w-3.5" />
                  {dossier.candidate.githubRepo}
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-[#8A5A12]" />
                <select
                  value={ownerId ?? ''}
                  onChange={(e) => onAssignOwner(dossier.id, e.target.value)}
                  aria-label="Partner owner"
                  className="px-2.5 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#A5B9AF] text-xs text-[#14171A] focus:outline-none focus:border-[#8A5A12]"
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
                <span className="text-[11px] font-mono text-[#626A66]">STAGE:</span>
                <select
                  value={pipelineStatus}
                  onChange={(e) =>
                    onUpdateStatus(dossier.id, e.target.value as PipelineStatus)
                  }
                  aria-label="Pipeline status"
                  className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#D93A0F]/50 text-xs font-mono font-semibold text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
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
            <div className="mt-3 p-3 rounded-xl bg-gradient-to-r from-[#D93A0F]/18 via-[#8A5A12]/12 to-[#17694A]/12 border border-[#D93A0F]/45 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs">
                <div className="font-semibold text-[#14171A]">
                  Investment Committee Handoff Ready ({pipelineStatus.replaceAll('_', ' ')})
                </div>
                <div className="text-[11px] text-[#3F4542]">
                  Includes conviction scores, [S1..S5] signals, {notes.length} team note
                  {notes.length === 1 ? '' : 's'}
                  {assignedMember ? ` & owner ${assignedMember.name}` : ''}.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onExportIcHandoff(dossier)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition shadow-[0_4px_16px_rgba(224,122,95,0.3)]"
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
            <div className="p-3 rounded-xl bg-[#E3EAE6] border border-[#BECEC6]">
              <div className="text-[10px] font-mono text-[#626A66]">CONVICTION</div>
              <div className="text-2xl font-mono font-bold text-[#D93A0F] tabular-nums mt-0.5">
                {dossier.compositeConvictionScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#E3EAE6] border border-[#BECEC6]">
              <div className="text-[10px] font-mono text-[#626A66]">THESIS FIT</div>
              <div className="text-2xl font-mono font-bold text-[#14171A] tabular-nums mt-0.5">
                {dossier.thesisFitScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#E3EAE6] border border-[#BECEC6]">
              <div className="text-[10px] font-mono text-[#626A66]">VELOCITY</div>
              <div className="text-2xl font-mono font-bold text-[#17694A] tabular-nums mt-0.5">
                {dossier.momentumVelocityScore}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-[#E3EAE6] border border-[#BECEC6] flex flex-col justify-between">
              <div className="text-[10px] font-mono text-[#626A66]">6M TRAJECTORY</div>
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
          <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#BECEC6] space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#14171A]">
              4-Axis Conviction Breakdown
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {axes.map((ax) => (
                <div key={ax.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#3F4542]">{ax.label}</span>
                    <span className="font-mono font-semibold text-[#14171A] tabular-nums">
                      {ax.value}/100
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#D7E1DC] overflow-hidden">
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
          <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#BECEC6] space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#14171A]">
              Why Now &amp; Founder Pedigree
            </h3>
            <p className="text-xs sm:text-sm text-[#14171A]/90 leading-relaxed">
              {dossier.whyNowSummary}
            </p>
            <div className="text-xs text-[#3F4542] pt-2 border-t border-[#DBE3DF]">
              <strong className="text-[#8A5A12]">Founders: </strong>
              {dossier.candidate.founderSummary}
            </div>
            {dossier.candidate.priorCompanies.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {dossier.candidate.priorCompanies.map((org) => (
                  <span
                    key={org}
                    className="px-2 py-0.5 rounded-md bg-[#DFE6E2] border border-[#BECEC6] font-mono text-[10px] text-[#8A5A12]"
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
                ? 'bg-[#B3122A]/10 border-[#B3122A]/40'
                : 'bg-[#17694A]/8 border-[#17694A]/30'
            }`}
          >
            <div className="flex items-center gap-2">
              {hasFlags ? (
                <ShieldAlert className="h-4 w-4 text-[#B3122A]" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-[#17694A]" />
              )}
              <h3
                className={`font-display text-sm font-semibold ${
                  hasFlags ? 'text-[#B3122A]' : 'text-[#17694A]'
                }`}
              >
                {hasFlags
                  ? 'Adversarial Skeptic Hype-Filter & Anti-Thesis Flags'
                  : 'Passed Adversarial Skeptic Hype-Filter'}
              </h3>
            </div>
            {hasFlags ? (
              <ul className="space-y-1.5 text-xs text-[#14171A]/90 list-disc pl-5">
                {dossier.antiThesisHits.map((hit) => (
                  <li key={`anti-${hit}`}>
                    <strong className="text-[#B3122A]">Anti-Thesis Exclusion:</strong> {hit}
                  </li>
                ))}
                {dossier.hypeTrapFlags.map((flag) => (
                  <li key={`hype-${flag}`}>
                    <strong className="text-[#D93A0F]">Hype Trap Flag:</strong> {flag}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-[#3F4542]">
                Zero anti-thesis exclusions matched and zero vanity-hype / thin-wrapper patterns triggered.
              </p>
            )}
          </div>

          {/* Live Harvest Telemetry (when present) */}
          {dossier.liveHarvest && (
            <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#17694A]/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-display text-sm font-semibold text-[#17694A]">
                  <Globe className="h-4 w-4" />
                  Live GitHub &amp; Web Harvest Telemetry
                </span>
                <span className="font-mono text-[11px] text-[#626A66]">
                  {dossier.liveHarvest.latencyMs}ms
                </span>
              </div>
              <p className="text-xs text-[#3F4542]">{dossier.liveHarvest.note}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                {dossier.liveHarvest.githubFetched && (
                  <>
                    <div className="p-2 rounded-lg bg-[#ECF1EE] border border-[#BECEC6]">
                      <div className="text-[#626A66] text-[9px]">GH STARS</div>
                      <div className="text-[#14171A] font-semibold">
                        {dossier.liveHarvest.githubStars?.toLocaleString() ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#ECF1EE] border border-[#BECEC6]">
                      <div className="text-[#626A66] text-[9px]">FORKS</div>
                      <div className="text-[#14171A] font-semibold">
                        {dossier.liveHarvest.githubForks?.toLocaleString() ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#ECF1EE] border border-[#BECEC6]">
                      <div className="text-[#626A66] text-[9px]">LANGUAGE</div>
                      <div className="text-[#17694A] font-semibold">
                        {dossier.liveHarvest.githubLanguage ?? '—'}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#ECF1EE] border border-[#BECEC6]">
                      <div className="text-[#626A66] text-[9px]">OPEN ISSUES</div>
                      <div className="text-[#14171A] font-semibold">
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
                      className="px-2 py-0.5 rounded bg-[#17694A]/12 text-[#17694A] font-mono text-[10px]"
                    >
                      {sig}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Cited Signals [S1..S5] */}
          <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#BECEC6] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#14171A]">
                Cited Evidence Signals ({dossier.signals.length})
              </h3>
              <span className="font-mono text-[10px] text-[#626A66]">GROUNDED [S1..S5]</span>
            </div>
            <div className="space-y-2">
              {dossier.signals.map((sig) => (
                <div
                  key={sig.id}
                  className="p-3 rounded-xl bg-[#ECF1EE] border border-[#DBE3DF] flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-[#D93A0F]/18 text-[#D93A0F] font-mono text-[10px] font-bold">
                        [{sig.id}]
                      </span>
                      <span className="text-xs font-semibold text-[#14171A]">{sig.label}</span>
                      <span className="text-[10px] font-mono text-[#626A66] uppercase">
                        {sig.channel}
                      </span>
                    </div>
                    <p className="text-xs text-[#3F4542] leading-relaxed">{sig.evidence}</p>
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                      sig.weightDelta >= 0 ? 'text-[#17694A]' : 'text-[#B3122A]'
                    }`}
                  >
                    {sig.weightDelta >= 0 ? `+${sig.weightDelta}` : sig.weightDelta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Warm-Intro Path & Grounded Partner Cold Note */}
          <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#D93A0F]/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-[#14171A]">
                  Warm-Intro Path &amp; Grounded Partner Cold Note
                </h3>
                <p className="text-xs text-[#8A5A12] mt-0.5">
                  {dossier.warmIntro.bestPathType.replaceAll('_', ' ')} ·{' '}
                  {dossier.warmIntro.mutualBridgeHint}
                </p>
              </div>
              <button
                type="button"
                onClick={copyColdNote}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#D93A0F] hover:bg-[#BF2F08] text-[#E4EAE7] font-semibold text-xs transition"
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
                    ? 'bg-[#17694A]/15 text-[#17694A]'
                    : 'bg-[#B3122A]/15 text-[#B3122A]'
                }`}
              >
                {dossier.warmIntro.buzzwordCheckPassed
                  ? '✓ Zero-Buzzword Check Passed'
                  : '⚠ Buzzword Lint Warning'}
              </span>
              {dossier.warmIntro.citedSignalIds.map((sid) => (
                <span
                  key={sid}
                  className="px-1.5 py-0.5 rounded bg-[#DFE6E2] border border-[#BECEC6] font-mono text-[10px] text-[#D93A0F]"
                >
                  [{sid}]
                </span>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#EAEFEC] border border-[#BECEC6] space-y-2">
              <div className="text-xs font-mono text-[#8A5A12]">
                Subject: <span className="text-[#14171A]">{dossier.warmIntro.outreachSubject}</span>
              </div>
              <p className="text-xs text-[#14171A]/90 whitespace-pre-line leading-relaxed">
                {dossier.warmIntro.partnerColdNote}
              </p>
            </div>

            {dossier.diligenceHooks.length > 0 && (
              <div className="pt-2 border-t border-[#DBE3DF]">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#626A66] mb-1.5">
                  First-Meeting Diligence Hooks
                </div>
                <ul className="space-y-1 text-xs text-[#3F4542] list-disc pl-4">
                  {dossier.diligenceHooks.map((hook) => (
                    <li key={hook}>{hook}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

            {/* Collaborative Partner Owner & Timestamped Outreach / Meeting Notes Log */}
          <div className="p-4 rounded-2xl bg-[#EAEFEC] border border-[#B3C6BC] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-[#17694A]" />
                <h3 className="font-display text-sm font-semibold text-[#14171A]">
                  Partner Ownership &amp; Outreach / Meeting Log ({notes.length})
                </h3>
              </div>
              {assignedMember ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8A5A12]/15 border border-[#8A5A12]/35 text-[11px] text-[#8A5A12]">
                  <span className="font-mono font-bold">{assignedMember.initials}</span>
                  <span>{assignedMember.name}</span>
                  <span className="text-[10px] opacity-80">· {assignedMember.role}</span>
                </span>
              ) : (
                <span className="text-[11px] font-mono text-[#626A66]">No partner owner yet</span>
              )}
            </div>

            {/* Add Note Form */}
            <form onSubmit={handleNoteSubmit} className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={noteAuthorId || ownerId || teamRoster[0]?.id || ''}
                  onChange={(e) => setNoteAuthorId(e.target.value)}
                  aria-label="Note author"
                  className="px-2.5 py-1.5 rounded-lg bg-[#F6F4EE] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#17694A]"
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
                            : 'bg-[#F6F4EE] text-[#626A66] border-[#DBE3DF] hover:text-[#14171A]'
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
                  className="flex-1 px-3 py-2 rounded-xl bg-[#F6F4EE] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#17694A]"
                />
                <button
                  type="submit"
                  disabled={!noteText.trim()}
                  className="px-3.5 py-2 rounded-xl bg-[#17694A] hover:bg-[#125A3E] disabled:opacity-45 text-[#E4EAE7] font-semibold text-xs transition shrink-0"
                >
                  Log Note
                </button>
              </div>
            </form>

            {/* Notes Timeline */}
            {notes.length === 0 ? (
              <div className="p-3 rounded-xl bg-[#ECF1EE] border border-dashed border-[#BECEC6] text-xs text-[#626A66] text-center">
                No outreach or meeting notes logged for {dossier.candidate.companyName} yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {notes.map((n) => {
                  const meta = NOTE_KIND_META[n.kind] ?? NOTE_KIND_META.outreach;
                  return (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl bg-[#ECF1EE] border border-[#DBE3DF] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="h-6 w-6 rounded-lg bg-[#DFE6E2] border border-[#B3C6BC] flex items-center justify-center font-mono text-[10px] font-bold text-[#8A5A12] shrink-0">
                            {n.authorInitials}
                          </span>
                          <span className="text-xs font-semibold text-[#14171A] truncate">
                            {n.authorName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${meta.className}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-mono text-[#626A66]">
                            {formatNoteTimestamp(n.timestamp)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(dossier.id, n.id)}
                            title="Delete note"
                            className="text-[#626A66] hover:text-[#B3122A] transition"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-xs text-[#3F4542] leading-relaxed pl-8">{n.text}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* OpenTelemetry Trace Waterfall inside Dossier */}
          {runResult && runResult.spans.length > 0 && (
            <div className="rounded-2xl bg-[#EAEFEC] border border-[#BECEC6] overflow-hidden">
              <button
                type="button"
                onClick={() => setShowTrace((v) => !v)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#DFE6E2] transition"
              >
                <span className="inline-flex items-center gap-2 font-display text-sm font-semibold text-[#14171A]">
                  <Activity className="h-4 w-4 text-[#17694A]" />
                  OpenTelemetry 7-Node Run Trace ({runResult.totalLatencyMs}ms)
                </span>
                {showTrace ? (
                  <ChevronUp className="h-4 w-4 text-[#626A66]" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-[#626A66]" />
                )}
              </button>
              {showTrace && (
                <div className="p-4 pt-1 border-t border-[#DBE3DF]">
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
  onOpenReferenceBenchmark?: () => void;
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
  onOpenReferenceBenchmark,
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
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#14171A] tracking-tight">
              Discovery Radar
            </h2>
            {runResult && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E2DFD7] font-mono text-[10px] text-[#0F766E]">
                Live Signal Engine · {runResult.rankedDossiers.length} scored
              </span>
            )}
          </div>
          <p className="text-xs text-[#52525B] mt-0.5">
            <span className="text-[#111318] font-medium">{workspaceName}</span> · {mandate.mandateTitle} · Check {mandate.targetCheckRange}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void onRunScan(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] disabled:opacity-60 text-white font-medium text-xs transition"
          >
            {isScanning ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            Re-Scan Universe
          </button>

          {onOpenReferenceBenchmark && (!runResult || runResult.rankedDossiers.length === 0) && (
            <button
              type="button"
              onClick={onOpenReferenceBenchmark}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#111318] transition"
            >
              Inspect Toys Benchmark (32 core of 64 screened)
            </button>
          )}

          <button
            type="button"
            disabled={isScanning}
            onClick={() => void onRunScan(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#17694A]/40 text-xs font-medium text-[#17694A] disabled:opacity-60 transition"
            title="Fetch live GitHub and web signals for all candidates"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Live Re-Harvest
          </button>

          <button
            type="button"
            onClick={onDownloadDigest}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] disabled:opacity-40 transition"
          >
            <Download className="h-3.5 w-3.5 text-[#8A5A12]" />
            Partner Digest (HTML)
          </button>

          <button
            type="button"
            onClick={onExportCsv}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] disabled:opacity-40 transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#17694A]" />
            Affinity CSV
          </button>

          <button
            type="button"
            onClick={handleSlackCopy}
            disabled={!runResult}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] disabled:opacity-40 transition"
          >
            {copiedSlack ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#17694A]" />
                Slack Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#D93A0F]" />
                Copy Slack Alert
              </>
            )}
          </button>
        </div>
      </div>

      {/* 5-Card KPI Telemetry Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#626A66]">
            Startups Scanned
          </div>
          <div className="font-mono text-2xl font-bold text-[#14171A] tabular-nums mt-1">
            {runResult?.summary.totalScanned ?? 0}
          </div>
          <div className="text-[11px] text-[#626A66] mt-0.5">Active universe</div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#D93A0F]">
            Tier-1 Meet Now
          </div>
          <div className="font-mono text-2xl font-bold text-[#D93A0F] tabular-nums mt-1">
            {runResult?.summary.tier1Count ?? 0}
          </div>
          <div className="text-[11px] text-[#3F4542] mt-0.5">Partner priority</div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#B3122A]">
            Hype Traps Caught
          </div>
          <div className="font-mono text-2xl font-bold text-[#B3122A] tabular-nums mt-1">
            {runResult?.summary.hypeTrapsCaught ?? 0}
          </div>
          <div className="text-[11px] text-[#3F4542] mt-0.5">
            {runResult?.summary.filteredOutCount ?? 0} filtered anti-thesis
          </div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#8A5A12]">
            Avg Thesis Fit
          </div>
          <div className="font-mono text-2xl font-bold text-[#8A5A12] tabular-nums mt-1">
            {runResult?.summary.avgThesisFit ?? 0}
            <span className="text-xs text-[#626A66] font-normal">/100</span>
          </div>
          <div className="text-[11px] text-[#626A66] mt-0.5">
            Avg Velocity: {runResult?.summary.avgVelocity ?? 0}
          </div>
        </div>

        <div data-gsap-card className="espresso-card rounded-2xl p-4 col-span-2 md:col-span-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#626A66]">
            Skeptic Audit
          </div>
          <div className="mt-1.5">
            {runResult?.summary.skepticRerankTriggered ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#B3122A]/15 border border-[#B3122A]/40 text-xs font-mono font-semibold text-[#B3122A]">
                <ShieldAlert className="h-3.5 w-3.5" />
                Re-Ranked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#17694A]/15 border border-[#17694A]/35 text-xs font-mono font-semibold text-[#17694A]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Clean
              </span>
            )}
          </div>
          <div className="text-[11px] text-[#626A66] mt-1">Adversarial pass</div>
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
            <h3 className="font-display text-base sm:text-lg font-bold text-[#14171A]">
              Ranked Startup Dossiers ({filteredDossiers.length})
            </h3>
            <p className="text-xs text-[#626A66]">
              Click any startup row to open its full 4-axis dossier, [S1..S5] signals &amp; warm-intro note
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#626A66] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search company or sector..."
                className="pl-8 pr-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] placeholder:text-[#626A66] focus:outline-none focus:border-[#D93A0F]"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'conviction' | 'fit' | 'velocity')
              }
              aria-label="Sort startups"
              className="px-3 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-xs text-[#14171A] focus:outline-none focus:border-[#D93A0F]"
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
                    ? 'bg-[#D93A0F] text-[#E4EAE7] border-[#D93A0F] font-semibold'
                    : 'bg-[#ECF1EE] text-[#3F4542] border-[#BECEC6] hover:border-[#9EB2A8] hover:text-[#14171A]'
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
            <div className="py-12 text-center text-xs text-[#626A66] rounded-xl bg-[#ECF1EE] border border-[#BECEC6]">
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
                      ? 'bg-[#D7E1DC] border-[#D93A0F]'
                      : 'bg-[#ECF1EE] border-[#BECEC6] hover:border-[#9EB2A8] hover:bg-[#EAEFEC]'
                  }`}
                >
                  {/* Left: Rank + Identity */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="h-9 w-9 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] flex items-center justify-center font-mono text-xs font-bold text-[#8A5A12] shrink-0">
                      #{idx + 1}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm sm:text-base font-bold text-[#14171A]">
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
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#B3122A]/18 text-[#B3122A] border border-[#B3122A]/35">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Skeptic Re-Rank
                          </span>
                        )}
                        {isIcReady && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#D93A0F]/15 text-[#D93A0F] border border-[#D93A0F]/35">
                            <FileJson className="h-2.5 w-2.5" />
                            IC Handoff Ready
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#3F4542] line-clamp-1">
                        {d.whyNowSummary}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#626A66]">
                        <span>{d.candidate.sector}</span>
                        <span>·</span>
                        <span>{d.candidate.stage}</span>
                        <span>·</span>
                        <span>{d.candidate.geography}</span>
                        <span>·</span>
                        <span className="text-[#8A5A12]">{st.replaceAll('_', ' ')}</span>
                        {ownerMember && (
                          <>
                            <span>·</span>
                            <span className="text-[#17694A]">
                              Owner: {ownerMember.initials} ({ownerMember.name.split(' ')[0]})
                            </span>
                          </>
                        )}
                        {noteCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-[#3F4542]">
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
                      <div className="text-[9px] font-mono uppercase text-[#626A66] mb-0.5">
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
                        <div className="text-[9px] text-[#626A66]">FIT</div>
                        <div className="text-sm font-bold text-[#14171A]">{d.thesisFitScore}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[9px] text-[#626A66]">VEL</div>
                        <div className="text-sm font-bold text-[#17694A]">
                          {d.momentumVelocityScore}
                        </div>
                      </div>
                      <div className="px-2.5 py-1.5 rounded-xl bg-[#DFE6E2] border border-[#BECEC6] text-center min-w-[56px]">
                        <div className="text-[9px] text-[#626A66]">SCORE</div>
                        <div className="text-base font-bold text-[#D93A0F] leading-none mt-0.5">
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
            className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#DFE6E2] transition"
          >
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#17694A]" />
              <span className="font-display text-sm font-semibold text-[#14171A]">
                OpenTelemetry Execution Waterfall
              </span>
              <span className="px-2 py-0.5 rounded bg-[#DFE6E2] font-mono text-[10px] text-[#3F4542]">
                {runResult.spans.length} Spans · {runResult.totalLatencyMs}ms
              </span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#626A66]">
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
            <div className="px-5 pb-5 pt-2 border-t border-[#BECEC6]">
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
