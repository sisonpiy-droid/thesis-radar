'use client';

import React from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building2,
  Copy,
  Dna,
  History,
  Layers,
  Plus,
  Radar,
  ServerCog,
} from 'lucide-react';
import { BusinessImpactCard } from './BusinessImpactCard';

export interface ThesisSummaryCard {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  preparedDate: string;
  version: number;
  provenance: string;
  provenanceDisclaimer?: string;
  isReferenceCase: boolean;
  readOnlyReference: boolean;
  industry: string;
  geography: string;
  researchMode?: string;
  investabilityVerdict?: string;
  convictionLevel: string;
  companiesCount: number;
  somBaseRevenue: number;
  expectedMoic: number;
  currencySymbol: string;
  unitLabel: string;
}

interface HomeWorkspaceViewProps {
  orgTheses: ThesisSummaryCard[];
  referenceCase: ThesisSummaryCard;
  isCloningRef: boolean;
  onStartNewThesis: () => void;
  onOpenThesis: (id: string) => void;
  onCloneReference: () => void;
  onNavigateView: (view: string) => void;
}

export function HomeWorkspaceView({
  orgTheses,
  referenceCase,
  isCloningRef,
  onStartNewThesis,
  onOpenThesis,
  onCloneReference,
  onNavigateView,
}: HomeWorkspaceViewProps) {
  return (
    <div className="space-y-6">
      {/* Institutional Editorial Hero */}
      <section className="espresso-card rounded-2xl p-4 sm:p-8 relative overflow-hidden">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#E07A5F]/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 -bottom-24 h-64 w-64 rounded-full bg-[#2EC4B6]/8 blur-3xl pointer-events-none" />

        <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E07A5F]/15 border border-[#E07A5F]/35 text-[#E07A5F] text-[10px] sm:text-[11px] font-mono uppercase tracking-wider max-w-full flex-wrap">
              <Radar className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">Autonomous Investment Thesis &amp; Startup Sourcing Platform</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#F5EFE6] leading-[1.14] tracking-tight break-words">
              Underwrite Any Sector With{' '}
              <span className="text-[#E07A5F]">Deterministic Math &amp; Audited Evidence.</span>
            </h1>

            <p className="text-sm sm:text-[15px] text-[#B8ADA0] leading-relaxed max-w-2xl">
              Generate full 25-section institutional investment theses for any industry, run zero-double-count market sizing, unit economics, 6-outcome venture returns, seeded Monte Carlo robustness checks, 24-question IC red-teaming, and export real PDF, DOCX, PPTX, XLSX, and MeridianVC diligence packages.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onStartNewThesis}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#E07A5F] hover:bg-[#EA8A70] text-[#0E0C0A] font-semibold text-sm transition shadow-[0_8px_24px_rgba(224,122,95,0.28)]"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                Create New Investment Thesis
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-sm font-medium text-[#F5EFE6] transition"
              >
                <BookOpen className="h-4 w-4 text-[#2EC4B6]" />
                Inspect Toys Reference Case (v2)
              </button>
            </div>
          </div>

          {/* Right: Clean Empty-Workspace Status Panel */}
          <div className="lg:col-span-5 rounded-2xl bg-[#120F0D] border border-[#2F2821] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#857A6D]">
                Your Private Workspace State
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[#2EC4B6]/15 border border-[#2EC4B6]/35 font-mono text-[10px] text-[#2EC4B6]">
                {orgTheses.length === 0 ? 'GENUINELY EMPTY' : `${orgTheses.length} ACTIVE THESES`}
              </span>
            </div>

            {orgTheses.length === 0 ? (
              <div className="space-y-2.5">
                <div className="font-display text-base font-semibold text-[#F5EFE6]">
                  Zero Fabricated Startups or Fake Metrics
                </div>
                <p className="text-xs text-[#B8ADA0] leading-relaxed">
                  New customer workspaces start strictly empty. Launch the 5-step wizard to generate an autonomous thesis for any industry (e.g., Pet Nutrition, Healthy Snacks, Functional Beverages, B2B Software), upload your own mandate rubric, or inspect the isolated Reference Case below.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {orgTheses.slice(0, 3).map((th) => (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onOpenThesis(th.id)}
                    className="w-full p-3 rounded-xl bg-[#191512] hover:bg-[#231D18] border border-[#2A241E] text-left transition flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F5EFE6] truncate">{th.title}</div>
                      <div className="text-[10px] font-mono text-[#857A6D] mt-0.5">
                        v{th.version} · Base SOM {th.currencySymbol}{th.somBaseRevenue}{th.unitLabel} · {th.expectedMoic.toFixed(2)}x MOIC
                      </div>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[#E07A5F] shrink-0" />
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onNavigateView('fund-dna')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1A1612] hover:bg-[#241E19] border border-[#2A241E] text-xs text-[#F5EFE6] transition"
              >
                <Dna className="h-3.5 w-3.5 text-[#E07A5F]" />
                23-Param Fund DNA
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('backtest')}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#1A1612] hover:bg-[#241E19] border border-[#2A241E] text-xs text-[#F5EFE6] transition"
              >
                <History className="h-3.5 w-3.5 text-[#2EC4B6]" />
                Backtesting Lab
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Isolated Reference Case Banner (Strictly Separated From Customer Workspaces) */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 border-[#D4A373]/35">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#D4A373]/15 border border-[#D4A373]/40 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D4A373]">
                {referenceCase.provenance} · Read-Only Reference
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#211C17] border border-[#332B23] font-mono text-[10px] text-[#B8ADA0]">
                Isolated From Live Workspaces · v{referenceCase.version}
              </span>
            </div>

            <h2 className="font-display text-xl font-bold text-[#F5EFE6]">
              {referenceCase.title}
            </h2>
            <p className="text-xs text-[#B8ADA0] leading-relaxed">
              {referenceCase.subtitle} — Complete 32-company uncertainty-bounded universe (32→21→8→5), Smartivity &amp; Panda&apos;s Box diligence memos, Skillmatics benchmark, bottom-up TAM/SAM/SOM (₹264 cr base SOM), zero-double-count unit economics, 6-outcome venture return model (1.66x @ ₹60 cr post; 3.3x @ ₹30 cr), 24 red-team IC questions, and v1→v2 revision log.
            </p>
            <p className="text-[11px] text-[#857A6D] italic">
              {referenceCase.provenanceDisclaimer}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenThesis(referenceCase.id)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2EC4B6] hover:bg-[#3BD2C4] text-[#0E0C0A] font-semibold text-xs transition"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open Full 25-Section Reader
            </button>
            <button
              type="button"
              disabled={isCloningRef}
              onClick={onCloneReference}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#211C17] hover:bg-[#2A241E] border border-[#3A3128] text-xs font-medium text-[#F5EFE6] transition disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5 text-[#D4A373]" />
              {isCloningRef ? 'Cloning...' : 'Clone Into My Workspace'}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#2A241E] grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
            <div className="text-[10px] uppercase text-[#857A6D]">Screened Universe</div>
            <div className="text-base font-bold text-[#F5EFE6] mt-0.5">{referenceCase.companiesCount} companies</div>
          </div>
          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
            <div className="text-[10px] uppercase text-[#857A6D]">2034 Base Leader SOM</div>
            <div className="text-base font-bold text-[#2EC4B6] mt-0.5">
              {referenceCase.currencySymbol}{referenceCase.somBaseRevenue} {referenceCase.unitLabel}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
            <div className="text-[10px] uppercase text-[#857A6D]">Weighted MOIC (@ ₹60 cr)</div>
            <div className="text-base font-bold text-[#E07A5F] mt-0.5">
              {referenceCase.expectedMoic.toFixed(2)}x (3.3x @ ₹30 cr)
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#120F0D] border border-[#26201B]">
            <div className="text-[10px] uppercase text-[#857A6D]">Exports &amp; Handoff</div>
            <div className="text-xs font-semibold text-[#D4A373] mt-1">PDF · DOCX · PPTX · XLSX · CSV</div>
          </div>
        </div>
      </section>

      {/* V4 Institutional Workspace Entry Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            icon: Activity,
            title: 'Live Research Workspace',
            desc: 'Build dynamic vertical plans, inspect real control-plane runs, retrieved sources & 9-tier evidence graph nodes.',
            view: 'research-workspace',
            accent: '#2EC4B6',
          },
          {
            icon: Building2,
            title: 'Startup Discovery 2.0',
            desc: 'Living company intelligence profiles, 5-axis scoring, side-by-side matrix with honest Unknowns & reconsideration watchlist.',
            view: 'company-profiles',
            accent: '#E07A5F',
          },
          {
            icon: Dna,
            title: '23-Parameter Fund DNA',
            desc: 'Configure fund economics, mandatory gates, confirmation-gated PDF mandate extraction & non-mutating visual ranking sandbox.',
            view: 'fund-dna',
            accent: '#D4A373',
          },
          {
            icon: ServerCog,
            title: 'Provider & Source Center',
            desc: 'Section 32 AI, Research & VC provider readiness matrix with honest unconnected states and live connection tests.',
            view: 'providers',
            accent: '#2EC4B6',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigateView(card.view)}
              className="espresso-card rounded-2xl p-4 text-left hover:border-[#3D342B] transition group"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div
                  className="h-9 w-9 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${card.accent}1C`, color: card.accent }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <Layers className="h-3.5 w-3.5 text-[#857A6D] group-hover:text-[#F5EFE6] transition" />
              </div>
              <h3 className="font-display text-sm font-semibold text-[#F5EFE6]">{card.title}</h3>
              <p className="text-xs text-[#B8ADA0] mt-1.5 leading-relaxed">{card.desc}</p>
            </button>
          );
        })}
      </section>

      {/* Honest Measured Impact Ledger */}
      <BusinessImpactCard />
    </div>
  );
}
