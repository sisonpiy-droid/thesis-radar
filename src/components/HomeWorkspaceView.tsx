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


/** Strip-chart of an empty workspace: noise floor, and the threshold a thesis will set. Deterministic, not data. */
function SignalTrace() {
  const W = 1200, H = 200, base = 140, thr = 60;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
  const pts: string[] = [];
  for (let x = 0; x <= W; x += 4) {
    const wob = Math.sin(x / 90) * 5 + rnd() * 11 + (x > 800 && x < 830 ? rnd() * 20 : 0);
    pts.push(`${x},${(base + wob).toFixed(1)}`);
  }
  return (
    <figure className="relative m-0" aria-label="Illustrative strip chart: signal sits at the noise floor, below the threshold your thesis will set">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[140px] sm:h-[200px] block" aria-hidden="true">
        <line x1="0" x2={W} y1={thr} y2={thr} stroke="#D93A0F" strokeWidth="1.5" strokeDasharray="10 6" vectorEffect="non-scaling-stroke" />
        <polyline points={pts.join(' ')} fill="none" stroke="#14171A" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute left-0 font-mono text-[11px] text-[#D93A0F] bg-[#E4EAE7] pr-2" style={{ top: `${(thr / H) * 100 - 14}%` }}>
        THRESHOLD · set by your thesis
      </span>
      <figcaption className="absolute right-0 bottom-0 font-mono text-[11px] text-[#4A5A52] bg-[#E4EAE7] pl-2">
        NOISE FLOOR · illustrative until your first scan
      </figcaption>
    </figure>
  );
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
      {/* Hero: one statement, one action, one ledger. */}
      <section className="border-y-2 border-[#14171A] py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          <div className="lg:col-span-8 min-w-0">
            <h1 className="text-balance font-display text-[clamp(2.4rem,5vw,4.5rem)] font-semibold leading-[1] tracking-[-0.035em] text-[#14171A] max-w-[18ch] break-words">
              Find the company before the consensus does.
            </h1>
            <p className="mt-6 max-w-[58ch] text-[15px] leading-relaxed text-[#3F4542]">
              Write a fund thesis. ThesisRadar sizes the market without double counting, screens the live signal (GitHub, Show HN, company sites), throws out the hype, and hands you a short list with the evidence attached and the unknowns left visible.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="button"
                onClick={onStartNewThesis}
                className="inline-flex items-center gap-2 px-5 py-3 bg-[#D93A0F] hover:bg-[#BF2F08] text-white font-semibold text-sm transition"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" />
                New thesis
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenThesis(referenceCase.id)}
                className="text-sm font-medium text-[#14171A] underline underline-offset-4 decoration-[#14171A]/30 hover:decoration-[#D93A0F] transition"
              >
                Read the toys reference case
              </button>
            </div>
          </div>

          <aside className="lg:col-span-4 min-w-0 lg:border-l lg:border-[#BECEC6] lg:pl-8">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#626A66]">Your workspace</h2>
              <span className="font-mono text-[11px] text-[#14171A]">
                {orgTheses.length === 0 ? 'empty' : `${orgTheses.length} thesis${orgTheses.length === 1 ? '' : 'es'}`}
              </span>
            </div>

            {orgTheses.length === 0 ? (
              <p className="mt-4 text-sm leading-relaxed text-[#3F4542]">
                Nothing here yet, and nothing invented to fill it. Start a thesis, upload your mandate, or clone the reference case below.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#BECEC6] border-y border-[#BECEC6]">
                {orgTheses.slice(0, 4).map((th) => (
                  <li key={th.id}>
                    <button
                      type="button"
                      onClick={() => onOpenThesis(th.id)}
                      className="w-full py-3 text-left flex items-center justify-between gap-3 group"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-[#14171A] truncate">{th.title}</span>
                        <span className="block font-mono text-[11px] text-[#626A66] mt-0.5">
                          v{th.version} · SOM {th.currencySymbol}{th.somBaseRevenue}{th.unitLabel} · {th.expectedMoic.toFixed(2)}x
                        </span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-[#D93A0F] shrink-0 transition group-hover:translate-x-0.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-6 flex flex-col gap-2 text-sm">
              <button type="button" onClick={() => onNavigateView('fund-dna')} className="flex items-center gap-2 text-[#14171A] hover:text-[#D93A0F] transition text-left">
                <Dna className="h-4 w-4" /> Fund DNA, 23 parameters
              </button>
              <button type="button" onClick={() => onNavigateView('backtest')} className="flex items-center gap-2 text-[#14171A] hover:text-[#D93A0F] transition text-left">
                <History className="h-4 w-4" /> Backtesting lab
              </button>
            </div>
          </aside>
        </div>
        <div className="mt-10 -mx-1"><SignalTrace /></div>
      </section>

      {/* Isolated Reference Case Banner (Strictly Separated From Customer Workspaces) */}
      <section className="espresso-card rounded-2xl p-5 sm:p-6 border-[#8A5A12]/35">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#8A5A12]/15 border border-[#8A5A12]/40 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A5A12]">
                {referenceCase.provenance} · Read-Only Reference
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#DFE6E2] border border-[#B3C6BC] font-mono text-[10px] text-[#3F4542]">
                Isolated From Live Workspaces · v{referenceCase.version}
              </span>
            </div>

            <h2 className="font-display text-xl font-bold text-[#14171A]">
              {referenceCase.title}
            </h2>
            <p className="text-xs text-[#3F4542] leading-relaxed">
              {referenceCase.subtitle} — Complete 32-company uncertainty-bounded universe (32→21→8→5), Smartivity &amp; Panda&apos;s Box diligence memos, Skillmatics benchmark, bottom-up TAM/SAM/SOM (₹264 cr base SOM), zero-double-count unit economics, 6-outcome venture return model (1.66x @ ₹60 cr post; 3.3x @ ₹30 cr), 24 red-team IC questions, and v1→v2 revision log.
            </p>
            <p className="text-[11px] text-[#626A66] italic">
              {referenceCase.provenanceDisclaimer}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenThesis(referenceCase.id)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#17694A] hover:bg-[#125A3E] text-[#E4EAE7] font-semibold text-xs transition"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open Full 25-Section Reader
            </button>
            <button
              type="button"
              disabled={isCloningRef}
              onClick={onCloneReference}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#DFE6E2] hover:bg-[#BECEC6] border border-[#A5B9AF] text-xs font-medium text-[#14171A] transition disabled:opacity-60"
            >
              <Copy className="h-3.5 w-3.5 text-[#8A5A12]" />
              {isCloningRef ? 'Cloning...' : 'Clone Into My Workspace'}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[#BECEC6] grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
          <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
            <div className="text-[10px] uppercase text-[#626A66]">Screened Universe</div>
            <div className="text-base font-bold text-[#14171A] mt-0.5">{referenceCase.companiesCount} companies</div>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
            <div className="text-[10px] uppercase text-[#626A66]">2034 Base Leader SOM</div>
            <div className="text-base font-bold text-[#17694A] mt-0.5">
              {referenceCase.currencySymbol}{referenceCase.somBaseRevenue} {referenceCase.unitLabel}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
            <div className="text-[10px] uppercase text-[#626A66]">Weighted MOIC (@ ₹60 cr)</div>
            <div className="text-base font-bold text-[#D93A0F] mt-0.5">
              {referenceCase.expectedMoic.toFixed(2)}x (3.3x @ ₹30 cr)
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F4EE] border border-[#D7E1DC]">
            <div className="text-[10px] uppercase text-[#626A66]">Exports &amp; Handoff</div>
            <div className="text-xs font-semibold text-[#8A5A12] mt-1">PDF · DOCX · PPTX · XLSX · CSV</div>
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
            accent: '#17694A',
          },
          {
            icon: Building2,
            title: 'Startup Discovery 2.0',
            desc: 'Living company intelligence profiles, 5-axis scoring, side-by-side matrix with honest Unknowns & reconsideration watchlist.',
            view: 'company-profiles',
            accent: '#D93A0F',
          },
          {
            icon: Dna,
            title: '23-Parameter Fund DNA',
            desc: 'Configure fund economics, mandatory gates, confirmation-gated PDF mandate extraction & non-mutating visual ranking sandbox.',
            view: 'fund-dna',
            accent: '#8A5A12',
          },
          {
            icon: ServerCog,
            title: 'Provider & Source Center',
            desc: 'Section 32 AI, Research & VC provider readiness matrix with honest unconnected states and live connection tests.',
            view: 'providers',
            accent: '#17694A',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigateView(card.view)}
              className="espresso-card rounded-2xl p-4 text-left hover:border-[#9EB2A8] transition group"
            >
              <div className="flex items-center justify-between mb-2.5">
                <div
                  className="flex items-center justify-center"
                  style={{ color: card.accent }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <Layers className="h-3.5 w-3.5 text-[#626A66] group-hover:text-[#14171A] transition" />
              </div>
              <h3 className="font-display text-sm font-semibold text-[#14171A]">{card.title}</h3>
              <p className="text-xs text-[#3F4542] mt-1.5 leading-relaxed">{card.desc}</p>
            </button>
          );
        })}
      </section>

      {/* Honest Measured Impact Ledger */}
      <BusinessImpactCard />
    </div>
  );
}
