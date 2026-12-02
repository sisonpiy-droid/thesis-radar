'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BusinessImpactCard } from './BusinessImpactCard';
import {
  BookOpen,
  Radar,
  Globe,
  Sparkles,
  ShieldAlert,
  ArrowRight,
  Kanban,
  SlidersHorizontal,
  Webhook,
  Play,
  Loader2,
  Terminal,
  GitBranch,
  FileSpreadsheet,
  KeyRound,
  CheckCircle2,
  Circle,
  Github,
  Search,
  CalendarClock,
  Users,
  Briefcase,
  Plus,
  Building2,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { parseUniversalInput } from '@/lib/radar/smartInput';
import type {
  FirmBranding,
  FundWorkspace,
  LaunchChecklistProgress,
  LlmConfig,
  WeeklyDigestSchedule,
} from '@/lib/radar/types';
import type { ActiveView } from './CommandPalette';

interface HowToUseViewProps {
  workspace: FundWorkspace;
  workspacesCount: number;
  firmBranding: FirmBranding;
  teamCount: number;
  digestSchedule: WeeklyDigestSchedule;
  checklist: LaunchChecklistProgress;
  llmConfig: LlmConfig;
  candidateCount: number;
  tier1Count: number;
  isScanning: boolean;
  isScouting: boolean;
  onUniversalSmartSubmit: (input: string) => Promise<void>;
  onRunFullScan: () => Promise<void>;
  onOpenNewWorkspaceModal: () => void;
  onNavigate: (view: ActiveView) => void;
  onOpenPalette: () => void;
}

const SMART_EXAMPLES: Array<{ label: string; value: string; kind: 'github' | 'url' | 'thesis' }> = [
  { label: 'vercel/ai', value: 'vercel/ai', kind: 'github' },
  { label: 'linear.app', value: 'linear.app', kind: 'url' },
  {
    label: 'Voice AI for regulated healthcare claims',
    value: 'deterministic enterprise voice agent for regulated healthcare claims and ehr workflows',
    kind: 'thesis',
  },
  {
    label: 'India quick-commerce repeat consumables',
    value: 'clean-label repeat nutrition consumables on blinkit and zepto in india',
    kind: 'thesis',
  },
];

export function HowToUseView({
  workspace,
  workspacesCount,
  firmBranding,
  teamCount,
  digestSchedule,
  checklist,
  llmConfig,
  candidateCount,
  tier1Count,
  isScanning,
  isScouting,
  onUniversalSmartSubmit,
  onRunFullScan,
  onOpenNewWorkspaceModal,
  onNavigate,
  onOpenPalette,
}: HowToUseViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [smartQuery, setSmartQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mandate = workspace.mandate;

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  const parsedInput = useMemo(() => parseUniversalInput(smartQuery), [smartQuery]);

  const step1Done = checklist.configuredMandate;
  const step2Done = checklist.scoutedOrScanned;
  const step3Done = checklist.assignedOwner && checklist.movedDeal;
  const completedSteps = [step1Done, step2Done, step3Done].filter(Boolean).length;

  async function handleSmartBarSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = smartQuery.trim();
    if (!cleaned) {
      setErrorMsg(
        'Enter a startup URL (linear.app), GitHub repo (vercel/ai), or a natural-language thesis query.'
      );
      return;
    }
    setErrorMsg(null);
    await onUniversalSmartSubmit(cleaned);
  }

  const mondayPlaybook: Array<{
    time: string;
    phase: string;
    ownerRole: string;
    desc: string;
    cta: string;
    view: ActiveView;
    accent: string;
  }> = [
    {
      time: '07:30 AM',
      phase: '1. Automated Watchlist Harvest',
      ownerRole: 'Automated + Associate',
      desc: 'Harvest fresh GitHub star velocity, website pricing/hiring diffs, and associate CSV deal sheets inside each isolated Fund Workspace.',
      cta: 'Open Live Scout & CSV',
      view: 'scout',
      accent: '#2EC4B6',
    },
    {
      time: '08:00 AM',
      phase: '2. Adversarial Hype Filtering',
      ownerRole: 'Skeptic Engine',
      desc: 'Node 4 automatically catches generic chatbot wrappers, waitlist-only vanity spikes, and explicit anti-thesis matches before partners review.',
      cta: 'Open Discovery Radar',
      view: 'radar',
      accent: '#E63946',
    },
    {
      time: '08:30 AM',
      phase: '3. Warm-Intro Assignment',
      ownerRole: 'Principal & Partners',
      desc: 'Claim Tier-1 Pre-Consensus Gems by assigning a Partner Owner, copying zero-buzzword [S1..S5] partner notes, and logging outreach calls.',
      cta: 'Open Pipeline CRM',
      view: 'pipeline',
      accent: '#D4A373',
    },
    {
      time: '09:30 AM',
      phase: '4. Investment Committee Handoff',
      ownerRole: 'Managing Partner',
      desc: 'Any deal in Partner Meeting or Sent to IC exports a 1-click MeridianVC IC Handoff Packet (JSON) with scores, citations & partner notes.',
      cta: 'Review IC-Ready Deals',
      view: 'pipeline',
      accent: '#E07A5F',
    },
  ];

  const capabilities = [
    {
      icon: Building2,
      title: 'Isolated Multi-Fund Workspaces',
      desc: 'Operate separate theses (e.g. Seed AI vs. ₹300 Cr India Consumer) with isolated deal pools, Kanban pipelines, partner notes & Slack alerts.',
      color: '#E07A5F',
    },
    {
      icon: Globe,
      title: 'Live GitHub + Web Signal Harvester',
      desc: 'Real-time GitHub REST telemetry (stars, forks, language, recency) paired with SSRF-safe public HTML pricing & hiring extraction.',
      color: '#2EC4B6',
    },
    {
      icon: ShieldAlert,
      title: 'Adversarial Skeptic Hype-Filter',
      desc: 'Detects thin wrappers, vanity waitlists, and anti-thesis hits—automatically demoting noise out of Tier-1 partner review.',
      color: '#E63946',
    },
    {
      icon: GitBranch,
      title: 'Zero-Buzzword Warm-Intro Pathing',
      desc: 'Maps operator alumni bridges and writes crisp partner cold notes strictly grounded in [S1..S5] verified evidence citations.',
      color: '#D4A373',
    },
    {
      icon: Briefcase,
      title: 'Collaborative CRM + MeridianVC JSON',
      desc: 'Assign Partner Owners, maintain timestamped call logs, and export structured IC Handoff Packets directly into MeridianVC.',
      color: '#E07A5F',
    },
    {
      icon: KeyRound,
      title: 'Deterministic Engine + Session BYOK',
      desc: 'Runs at $0 deterministically out of the box, or enriches summaries with session-only Gemini, OpenAI, or Claude API keys.',
      color: '#2EC4B6',
    },
  ];

  const modeBadge = useMemo(() => {
    if (!smartQuery.trim()) {
      return {
        icon: Sparkles,
        text: 'AUTO-DETECT: URL · GITHUB · THESIS',
        className: 'bg-[#211C17] text-[#B8ADA0] border-[#332B23]',
        buttonLabel: 'Launch Smart Sourcing',
      };
    }
    if (parsedInput.sourcingMode === 'github') {
      return {
        icon: Github,
        text: `GITHUB REPO · ${parsedInput.githubRepo}`,
        className: 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/40',
        buttonLabel: `Harvest ${parsedInput.githubRepo} & Rank`,
      };
    }
    if (parsedInput.sourcingMode === 'url') {
      return {
        icon: Globe,
        text: `LIVE URL · ${parsedInput.websiteUrl?.replace(/^https?:\/\//i, '')}`,
        className: 'bg-[#E07A5F]/15 text-[#E07A5F] border-[#E07A5F]/40',
        buttonLabel: `Scout ${parsedInput.companyName} & Rank`,
      };
    }
    return {
      icon: Search,
      text: `THESIS QUERY · ${Math.max(1, parsedInput.extractedKeywords.length)} VECTORS`,
      className: 'bg-[#D4A373]/15 text-[#D4A373] border-[#D4A373]/40',
      buttonLabel: 'Run Thesis Query on Radar',
    };
  }, [smartQuery, parsedInput]);

  const ModeIcon = modeBadge.icon;
  const isBusy = isScouting || isScanning;

  return (
    <div ref={containerRef} className="space-y-6">
      {/* 2. Executive Espresso-Copper Hero + Universal Smart Sourcing Bar */}
      <div
        data-gsap-card
        className="espresso-card rounded-2xl p-5 sm:p-7 relative overflow-hidden"
      >
        <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#E07A5F]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 h-56 w-56 rounded-full bg-[#2EC4B6]/8 blur-3xl pointer-events-none" />

        <div className="relative space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 text-[#E07A5F] text-[11px] font-mono uppercase tracking-wider">
                <Radar className="h-3.5 w-3.5" />
                {firmBranding.tagline} · {workspace.name}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold text-[#F5EFE6] leading-[1.14] tracking-tight">
                One Sourcing Operating System for{' '}
                <span className="text-[#E07A5F]">Every Fund Mandate &amp; Partner Desk.</span>
              </h1>

              <p className="text-sm sm:text-[15px] text-[#B8ADA0] leading-relaxed max-w-2xl">
                ThesisRadar harvests live GitHub velocity, website pricing/hiring diffs, and
                founder pedigree across isolated fund workspaces—running an adversarial{' '}
                <strong className="text-[#F5EFE6] font-medium">Skeptic Hype-Filter</strong> so
                your partnership spends Monday mornings on pre-consensus gems, not wrappers.
              </p>
            </div>

            {/* Active Workspace Quick Snapshot Card */}
            <div className="lg:col-span-5 p-4 rounded-2xl bg-[#120F0D] border border-[#2F2821] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
                  Active Fund Workspace
                </span>
                <span className="px-2 py-0.5 rounded-md bg-[#D4A373]/15 text-[#D4A373] font-mono text-[10px]">
                  {workspace.badge}
                </span>
              </div>
              <div>
                <div className="font-display text-base font-bold text-[#F5EFE6]">
                  {workspace.name}
                </div>
                <div className="text-xs text-[#B8ADA0] mt-0.5 line-clamp-2">
                  {mandate.mandateTitle} · Check {mandate.targetCheckRange}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
                <div className="p-2 rounded-xl bg-[#191512] border border-[#241E19]">
                  <div className="text-sm font-bold text-[#F5EFE6] tabular-nums">{candidateCount}</div>
                  <div className="text-[9px] text-[#857A6D] uppercase">Pool</div>
                </div>
                <div className="p-2 rounded-xl bg-[#191512] border border-[#241E19]">
                  <div className="text-sm font-bold text-[#E07A5F] tabular-nums">{tier1Count}</div>
                  <div className="text-[9px] text-[#857A6D] uppercase">Tier-1 Gems</div>
                </div>
                <div className="p-2 rounded-xl bg-[#191512] border border-[#241E19]">
                  <div className="text-sm font-bold text-[#2EC4B6] tabular-nums">{teamCount}</div>
                  <div className="text-[9px] text-[#857A6D] uppercase">VC Team</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void onRunFullScan()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] disabled:opacity-60 text-[#0E0C0A] font-semibold text-xs transition"
                >
                  {isScanning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" />
                  )}
                  Run Full Radar Scan
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] transition"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#D4A373]" />
                  Tune Mandate
                </button>
              </div>
            </div>
          </div>

          {/* Universal Smart Sourcing Bar */}
          <div className="rounded-2xl bg-[#120F0D] border border-[#362D25] p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6] animate-pulse" />
                <h2 className="font-display text-sm sm:text-base font-semibold text-[#F5EFE6]">
                  Universal Smart Sourcing Bar
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-semibold ${modeBadge.className}`}
              >
                <ModeIcon className="h-3 w-3" />
                {modeBadge.text}
              </span>
            </div>

            <form onSubmit={handleSmartBarSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#857A6D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={inputRef}
                  type="text"
                  value={smartQuery}
                  onChange={(e) => {
                    setSmartQuery(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Type any startup URL (linear.app), GitHub repo (vercel/ai), or thesis query (e.g. voice agents for Indian insurance)..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#1B1713] border border-[#2F2821] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6] transition"
                />
              </div>
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] disabled:opacity-60 text-[#0E0C0A] font-semibold text-sm transition shrink-0 shadow-[0_6px_22px_rgba(46,196,182,0.22)]"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Running...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {modeBadge.buttonLabel}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            {errorMsg && <p className="text-xs text-[#E63946] font-medium">{errorMsg}</p>}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-[#857A6D] mr-1">1-click examples:</span>
              {SMART_EXAMPLES.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setSmartQuery(ex.value);
                    setErrorMsg(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1C1814] hover:bg-[#26201A] border border-[#2A241E] text-[11px] text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      ex.kind === 'github'
                        ? 'bg-[#2EC4B6]'
                        : ex.kind === 'url'
                          ? 'bg-[#E07A5F]'
                          : 'bg-[#D4A373]'
                    }`}
                  />
                  <span className={ex.kind !== 'thesis' ? 'font-mono' : ''}>{ex.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 1. Interactive 3-Step Firm Launch Checklist (Top Onboarding Bar) */}
      <div
        data-gsap-card
        className="espresso-card rounded-2xl p-4 sm:p-5 border-[#3A3128]/90 relative overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 text-[#E07A5F] font-mono text-[10px] uppercase tracking-wider font-semibold">
              <BookOpen className="h-3 w-3" />
              3-Step Firm Launch Checklist
            </span>
            <span className="text-xs text-[#B8ADA0]">
              Active Firm: <strong className="text-[#F5EFE6]">{firmBranding.firmDisplayName}</strong> ·{' '}
              <span className="text-[#D4A373] font-mono text-[11px]">{workspacesCount} Fund Workspaces</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-24 h-2 rounded-full bg-[#241E19] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#E07A5F] to-[#2EC4B6] transition-all duration-500"
                  style={{ width: `${Math.round((completedSteps / 3) * 100)}%` }}
                />
              </div>
              <span className="font-mono text-xs font-semibold tabular-nums text-[#F5EFE6]">
                {completedSteps}/3
              </span>
            </div>
            {completedSteps === 3 && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#2EC4B6]/15 border border-[#2EC4B6]/40 font-mono text-[10px] text-[#2EC4B6] font-semibold">
                FIRM LIVE
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Step 1 */}
          <div
            className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
              step1Done
                ? 'bg-[#2EC4B6]/8 border-[#2EC4B6]/40'
                : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {step1Done ? (
                <CheckCircle2 className="h-4 w-4 text-[#2EC4B6] shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-4 w-4 text-[#857A6D] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5EFE6]">
                  1. Set Up Your Firm &amp; First Thesis Mandate
                </div>
                <p className="text-[11px] text-[#857A6D] mt-0.5 leading-relaxed">
                  Tune check size, keywords, anti-thesis guards, or spin up a dedicated fund workspace.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pl-6">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E07A5F] hover:text-[#F5EFE6] transition"
              >
                Firm &amp; Mandate Settings
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onOpenNewWorkspaceModal}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#211C17] hover:bg-[#2A241E] border border-[#332B23] text-[10px] font-mono text-[#D4A373]"
              >
                <Plus className="h-2.5 w-2.5" />
                New Fund
              </button>
            </div>
          </div>

          {/* Step 2 */}
          <div
            className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
              step2Done
                ? 'bg-[#2EC4B6]/8 border-[#2EC4B6]/40'
                : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {step2Done ? (
                <CheckCircle2 className="h-4 w-4 text-[#2EC4B6] shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-4 w-4 text-[#857A6D] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5EFE6]">
                  2. Scout a Live GitHub Repo / Startup URL or Run Radar
                </div>
                <p className="text-[11px] text-[#857A6D] mt-0.5 leading-relaxed">
                  Use the Universal Smart Sourcing Bar below or run a full 7-node universe scan.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pl-6">
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2EC4B6] hover:text-[#F5EFE6] transition"
              >
                Try Smart Bar
                <ArrowRight className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => void onRunFullScan()}
                disabled={isScanning}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E07A5F]/15 hover:bg-[#E07A5F] text-[#E07A5F] hover:text-[#0E0C0A] text-[10px] font-mono font-semibold transition"
              >
                <Play className="h-2.5 w-2.5 fill-current" />
                Run Radar
              </button>
            </div>
          </div>

          {/* Step 3 */}
          <div
            className={`p-3.5 rounded-xl border transition flex flex-col justify-between gap-2.5 ${
              step3Done
                ? 'bg-[#2EC4B6]/8 border-[#2EC4B6]/40'
                : 'bg-[#13100E] border-[#2A241E] hover:border-[#3D342B]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {step3Done ? (
                <CheckCircle2 className="h-4 w-4 text-[#2EC4B6] shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-4 w-4 text-[#857A6D] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5EFE6]">
                  3. Assign a Partner Owner &amp; Move a Deal in CRM
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                      checklist.assignedOwner
                        ? 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35'
                        : 'bg-[#1B1713] text-[#857A6D] border-[#2A241E]'
                    }`}
                  >
                    {checklist.assignedOwner ? '✓' : '○'} Owner Assigned
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                      checklist.movedDeal
                        ? 'bg-[#2EC4B6]/15 text-[#2EC4B6] border-[#2EC4B6]/35'
                        : 'bg-[#1B1713] text-[#857A6D] border-[#2A241E]'
                    }`}
                  >
                    {checklist.movedDeal ? '✓' : '○'} Stage Moved
                  </span>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pl-6">
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#E07A5F] hover:text-[#F5EFE6] transition"
              >
                Open Pipeline CRM
                <ArrowRight className="h-3 w-3" />
              </button>
              <span className="text-[10px] font-mono text-[#857A6D]">
                {teamCount} team members
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Weekly VC Sourcing Playbook (Monday Morning Operating Cadence) */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#D4A373]">
              <CalendarClock className="h-3.5 w-3.5" />
              Monday Morning Operating Cadence
            </div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#F5EFE6] mt-0.5">
              Weekly VC Sourcing Playbook
            </h2>
            <p className="text-xs text-[#B8ADA0] mt-0.5">
              How Associates, Principals, and Managing Partners run ThesisRadar before the Monday 10:00 AM Partner Meeting
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-[#13100E] border border-[#2A241E] text-[11px] font-mono text-[#B8ADA0]">
            Digest Schedule:{' '}
            <span className="text-[#2EC4B6] font-semibold">
              {digestSchedule.enabled
                ? `${digestSchedule.dayOfWeek}s ${digestSchedule.timeLocal}`
                : 'Paused'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {mondayPlaybook.map((step) => (
            <div
              key={step.phase}
              className="flex flex-col justify-between p-4 rounded-xl bg-[#13100E] border border-[#2A241E] hover:border-[#3D342B] transition"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold"
                    style={{ backgroundColor: `${step.accent}1F`, color: step.accent }}
                  >
                    MON · {step.time}
                  </span>
                  <span className="text-[10px] font-mono text-[#857A6D] truncate">
                    {step.ownerRole}
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold text-[#F5EFE6] leading-snug">
                  {step.phase}
                </h3>
                <p className="text-xs text-[#B8ADA0] mt-1.5 leading-relaxed">{step.desc}</p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(step.view)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#E07A5F] hover:text-[#F5EFE6] transition group"
              >
                {step.cta}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 4. 6-Card B2B SaaS Capability Matrix */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {capabilities.map((cap) => {
          const Icon = cap.icon;
          return (
            <div key={cap.title} data-gsap-card className="espresso-card rounded-2xl p-4 sm:p-5">
              <div className="flex items-center gap-3 mb-2.5">
                <div
                  className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${cap.color}1C`, color: cap.color }}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </div>
                <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">{cap.title}</h3>
              </div>
              <p className="text-xs text-[#B8ADA0] leading-relaxed">{cap.desc}</p>
            </div>
          );
        })}
      </div>

      {/* 5. Quick Reference Strip */}
      <div
        data-gsap-card
        className="espresso-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={onOpenPalette}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#211C17] border border-[#3A3128] text-[#F5EFE6] hover:border-[#E07A5F] transition"
          >
            <Terminal className="h-3.5 w-3.5 text-[#E07A5F]" />
            <span>Command Palette</span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#120F0D] border border-[#2A241E] font-mono text-[10px] text-[#D4A373]">
              ⌘K / Ctrl+K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <Users className="h-3.5 w-3.5 text-[#D4A373]" />
            <span>
              Roster: <strong className="text-[#F5EFE6]">{teamCount} Members</strong> · Fit ≥{' '}
              {mandate.minThesisFitScore}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-2 text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#2EC4B6]" />
            <span>
              Engine:{' '}
              <strong className="text-[#2EC4B6]">
                {llmConfig.provider === 'local'
                  ? 'Local Signal Engine ($0)'
                  : `BYOK · ${llmConfig.provider.toUpperCase()}`}
              </strong>
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('integrations')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <Webhook className="h-3.5 w-3.5 text-[#E07A5F]" />
            Integrations
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <Kanban className="h-3.5 w-3.5 text-[#2EC4B6]" />
            Pipeline CRM
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scout')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#D4A373]" />
            CSV Import
          </button>
        </div>
      </div>

      <BusinessImpactCard />
    </div>
  );
}
