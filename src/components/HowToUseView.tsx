'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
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
  Compass,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type { LlmConfig, SourcingMandate } from '@/lib/radar/types';
import type { ActiveView } from './CommandPalette';

interface HowToUseViewProps {
  mandate: SourcingMandate;
  llmConfig: LlmConfig;
  candidateCount: number;
  tier1Count: number;
  isScanning: boolean;
  isScouting: boolean;
  onQuickScout: (params: {
    target: string;
    companyName?: string;
  }) => Promise<void>;
  onRunFullScan: () => Promise<void>;
  onNavigate: (view: ActiveView) => void;
  onOpenPalette: () => void;
}

const QUICK_EXAMPLES = [
  { label: 'vercel/ai (GitHub)', target: 'vercel/ai', companyName: 'Vercel AI SDK' },
  { label: 'linear.app (Live Web)', target: 'linear.app', companyName: 'Linear' },
  { label: 'supabase/supabase (GitHub)', target: 'supabase/supabase', companyName: 'Supabase' },
];

export function HowToUseView({
  mandate,
  llmConfig,
  candidateCount,
  tier1Count,
  isScanning,
  isScouting,
  onQuickScout,
  onRunFullScan,
  onNavigate,
  onOpenPalette,
}: HowToUseViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [targetInput, setTargetInput] = useState('');
  const [companyInput, setCompanyInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => animateStaggerEntrance(containerRef.current), []);

  async function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = targetInput.trim();
    if (!cleaned) {
      setErrorMsg('Enter a website URL (e.g. linear.app) or GitHub repo (e.g. vercel/ai).');
      return;
    }
    setErrorMsg(null);
    await onQuickScout({
      target: cleaned,
      companyName: companyInput.trim() || undefined,
    });
  }

  const workflowSteps: Array<{
    step: string;
    title: string;
    desc: string;
    cta: string;
    view: ActiveView;
    accent: string;
  }> = [
    {
      step: '01',
      title: 'Lock Your Fund Mandate & Anti-Thesis',
      desc: 'Select a starter VC mandate or tune your own stage, geography, positive signal keywords, and hard anti-thesis exclusions.',
      cta: 'Customize Mandate',
      view: 'settings',
      accent: '#D4A373',
    },
    {
      step: '02',
      title: 'Harvest Live GitHub, Web & CSV Signals',
      desc: 'Scout any live startup domain or open-source repo on demand, or batch-import your associate sourcing CSV in seconds.',
      cta: 'Open Live Scout & CSV',
      view: 'scout',
      accent: '#2EC4B6',
    },
    {
      step: '03',
      title: 'Run 7-Node Fit Scoring & Skeptic Hype-Filter',
      desc: 'Score every startup across Founder Pedigree, Product Velocity, Market Pull, and Thesis Fit while automatically demoting hype traps.',
      cta: 'Open Discovery Radar',
      view: 'radar',
      accent: '#E07A5F',
    },
    {
      step: '04',
      title: 'Inspect Cited Dossiers & Warm-Intro Notes',
      desc: 'Click any bubble on the Thesis × Velocity Matrix to audit [S1..S5] evidence citations, 6m sparklines, and zero-buzzword partner cold notes.',
      cta: 'Inspect Ranked Dossiers',
      view: 'radar',
      accent: '#E07A5F',
    },
    {
      step: '05',
      title: 'Advance in Pipeline CRM & Push to Slack/Affinity',
      desc: 'Move Tier-1 gems from Discovered to Partner Meeting & IC, export Affinity CSV, print the Monday Digest, or fire SSRF-safe webhooks.',
      cta: 'Open Pipeline CRM',
      view: 'pipeline',
      accent: '#2EC4B6',
    },
  ];

  const capabilities = [
    {
      icon: Globe,
      title: 'Live GitHub + Web Harvester',
      desc: 'Real-time GitHub REST telemetry (stars, forks, language, commit recency) + SSRF-safe public HTML signal extraction.',
      color: '#2EC4B6',
    },
    {
      icon: ShieldAlert,
      title: 'Adversarial Skeptic Hype-Filter',
      desc: 'Detects thin chatbot wrappers, waitlist-only vanity spikes, and explicit anti-thesis matches—automatically re-ranking noise out of Tier 1.',
      color: '#E63946',
    },
    {
      icon: Radar,
      title: '4-Quadrant Conviction Matrix',
      desc: 'Plots Momentum Velocity against Thesis Fit using your mandate thresholds to spotlight Pre-Consensus Gems and Breakout Meet-Nows.',
      color: '#E07A5F',
    },
    {
      icon: GitBranch,
      title: 'Warm-Intro Pathing & Cold Notes',
      desc: 'Maps operator alumni bridges and writes crisp, zero-buzzword partner notes grounded directly in [S1..S5] citations.',
      color: '#D4A373',
    },
    {
      icon: FileSpreadsheet,
      title: 'Partner Digest & Affinity CRM',
      desc: '1-click printable Weekly Partner Meeting HTML briefing, Affinity CRM CSV export, Kanban deal flow, and Slack deal alerts.',
      color: '#E07A5F',
    },
    {
      icon: KeyRound,
      title: 'Local Engine + Session BYOK',
      desc: 'Runs deterministically at $0 out of the box, or unlocks Gemini, OpenAI, or Anthropic enrichment with session-only API keys.',
      color: '#2EC4B6',
    },
  ];

  return (
    <div ref={containerRef} className="space-y-6">
      {/* Executive Espresso-Copper Hero + Inline Live Quick-Launcher */}
      <div
        data-gsap-card
        className="espresso-card rounded-2xl p-5 sm:p-7 relative overflow-hidden"
      >
        <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#E07A5F]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-20 -bottom-24 h-56 w-56 rounded-full bg-[#2EC4B6]/8 blur-3xl pointer-events-none" />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Narrative */}
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 text-[#E07A5F] text-[11px] font-mono uppercase tracking-wider">
              <Compass className="h-3.5 w-3.5" />
              Autonomous VC Sourcing Terminal
            </div>

            <h1 className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold text-[#F5EFE6] leading-[1.15] tracking-tight">
              Turn Your Sector Thesis &amp; Live Signals Into{' '}
              <span className="text-[#E07A5F]">Tier-1 Partner Meetings.</span>
            </h1>

            <p className="text-sm sm:text-[15px] text-[#B8ADA0] leading-relaxed">
              ThesisRadar continuously harvests live GitHub velocity, website signals, founder
              pedigree, and hiring momentum—then runs an adversarial{' '}
              <strong className="text-[#F5EFE6] font-medium">Skeptic Hype-Filter</strong> to strip
              out wrappers and anti-thesis noise before Monday partner review.
            </p>

            {/* Active Mandate Snapshot + Primary Full Scan CTA */}
            <div className="p-3.5 rounded-xl bg-[#13100E] border border-[#2A241E] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs">
                  <span className="text-[#857A6D] font-mono uppercase text-[10px]">
                    ACTIVE MANDATE ·{' '}
                  </span>
                  <span className="text-[#F5EFE6] font-semibold">{mandate.fundName}</span>
                </div>
                <span className="px-2 py-0.5 rounded-md bg-[#D4A373]/15 text-[#D4A373] font-mono text-[10px]">
                  {mandate.stageFocus} · {mandate.geographyFocus}
                </span>
              </div>
              <div className="text-xs text-[#B8ADA0] line-clamp-2">{mandate.mandateTitle}</div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void onRunFullScan()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] disabled:opacity-60 text-[#0E0C0A] font-semibold text-xs sm:text-sm transition shadow-[0_6px_22px_rgba(224,122,95,0.28)]"
                >
                  {isScanning ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  Run Full Sourcing Scan on Current Mandate
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('settings')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] transition"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-[#D4A373]" />
                  Customize Mandate
                </button>
              </div>
            </div>
          </div>

          {/* Right: Inline Live Startup / GitHub Quick-Launcher */}
          <div className="lg:col-span-6 rounded-2xl bg-[#120F0D] border border-[#322A23] p-5 shadow-inner">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-[#2EC4B6] animate-pulse" />
                <h2 className="font-display text-sm sm:text-base font-semibold text-[#F5EFE6]">
                  Scout Any Live Startup URL or GitHub Repo Right Now
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#2EC4B6]/15 text-[#2EC4B6] font-mono text-[10px]">
                POST /api/scout
              </span>
            </div>

            <p className="text-xs text-[#B8ADA0] mb-4 leading-relaxed">
              Enter any startup domain (e.g. <code className="font-mono text-[#F5EFE6]">linear.app</code>)
              or open-source repo (<code className="font-mono text-[#2EC4B6]">vercel/ai</code>).
              ThesisRadar fetches live public telemetry, scores Thesis Fit, drafts a cited
              partner note, and opens its ranked dossier.
            </p>

            <form onSubmit={handleQuickSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Startup URL or GitHub Repo (owner/repo) *
                </label>
                <input
                  type="text"
                  value={targetInput}
                  onChange={(e) => {
                    setTargetInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="e.g. vercel/ai  or  https://linear.app"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1B1713] border border-[#2F2821] text-sm font-mono text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#2EC4B6]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#857A6D] mb-1">
                  Company Name (Optional — auto-inferred if blank)
                </label>
                <input
                  type="text"
                  value={companyInput}
                  onChange={(e) => setCompanyInput(e.target.value)}
                  placeholder="e.g. Linear, Vercel AI, Supabase"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#1B1713] border border-[#2F2821] text-sm text-[#F5EFE6] placeholder:text-[#857A6D] focus:outline-none focus:border-[#E07A5F]"
                />
              </div>

              {errorMsg && (
                <p className="text-xs text-[#E63946] font-medium">{errorMsg}</p>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="text-[11px] text-[#857A6D] mr-1">Try live:</span>
                {QUICK_EXAMPLES.map((ex) => (
                  <button
                    key={ex.target}
                    type="button"
                    onClick={() => {
                      setTargetInput(ex.target);
                      setCompanyInput(ex.companyName);
                      setErrorMsg(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-[11px] font-mono text-[#B8ADA0] hover:text-[#F5EFE6] transition"
                  >
                    {ex.label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={isScouting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] disabled:opacity-60 text-[#0E0C0A] font-semibold text-sm transition"
              >
                {isScouting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Harvesting Live Telemetry &amp; Ranking Dossier...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Scout Live Target &amp; Open Ranked Dossier
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-3 pt-3 border-t border-[#241E19] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#857A6D]">
              <span>Workspace Pool: {candidateCount} startups</span>
              <span className="text-[#E07A5F]">Tier-1 Gems Ready: {tier1Count}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5-Step Interactive Sourcing Workflow Walkthrough */}
      <div data-gsap-card className="espresso-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F5EFE6]">
              5-Step VC Sourcing Workflow
            </h2>
            <p className="text-xs text-[#857A6D] mt-0.5">
              Jump directly into any stage of the Monday partner deal-flow loop
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#D4A373]">
            END-TO-END SOURCING PLAYBOOK
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {workflowSteps.map((s) => (
            <div
              key={s.step}
              className="flex flex-col justify-between p-4 rounded-xl bg-[#13100E] border border-[#2A241E] hover:border-[#3D342B] transition"
            >
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span
                    className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold"
                    style={{ backgroundColor: `${s.accent}1F`, color: s.accent }}
                  >
                    STEP {s.step}
                  </span>
                </div>
                <h3 className="font-display text-sm font-semibold text-[#F5EFE6] leading-snug">
                  {s.title}
                </h3>
                <p className="text-xs text-[#B8ADA0] mt-1.5 leading-relaxed">{s.desc}</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(s.view)}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#E07A5F] hover:text-[#F5EFE6] transition group"
              >
                {s.cta}
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 6-Card Capability Matrix */}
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

      {/* Quick Reference Strip */}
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
            <CheckCircle2 className="h-3.5 w-3.5 text-[#D4A373]" />
            <span>
              Mandate: <strong className="text-[#F5EFE6]">{mandate.targetCheckRange}</strong> ·
              Fit ≥ {mandate.minThesisFitScore}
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
            Webhooks
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pipeline')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#2A241E] text-xs text-[#B8ADA0] hover:text-[#F5EFE6] transition"
          >
            <Kanban className="h-3.5 w-3.5 text-[#2EC4B6]" />
            Pipeline CRM
          </button>
        </div>
      </div>
    </div>
  );
}
