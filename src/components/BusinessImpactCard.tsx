'use client';

import { useState } from 'react';
import { Calculator, Clock, Flame, ShieldCheck } from 'lucide-react';

export function BusinessImpactCard() {
  const [startupsPerQtr, setStartupsPerQtr] = useState(320);
  const [teamSize, setTeamSize] = useState(5);

  const hypeMeetingsAvoidedYr = Math.round(startupsPerQtr * 4 * 0.14);
  const hoursReclaimedYr = Math.round(hypeMeetingsAvoidedYr * 1.25 + startupsPerQtr * 4 * 0.25);
  const preConsensusLeadsQtr = Math.max(4, Math.round(startupsPerQtr * 0.055));

  return (
    <section
      data-gsap-card
      className="espresso-card rounded-2xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2A241E] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E07A5F]/30 bg-[#E07A5F]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E07A5F]">
            <Calculator className="h-3 w-3" />
            Partner Sourcing Leverage Model
          </span>
          <h2 className="mt-2 font-display text-xl font-semibold text-[#F5EFE6]">
            Quantify Pre-Consensus Coverage &amp; Partner Time Reclaimed
          </h2>
          <p className="mt-1 text-xs text-[#B8ADA0]">
            Estimate how live GitHub/web signal harvesting + Skeptic Hype Filtering multiplies your sourcing team&apos;s coverage without hiring more associates.
          </p>
        </div>
        <div className="rounded-lg border border-[#2A241E] bg-[#0E0C0A] px-3 py-2 text-right font-mono">
          <div className="text-[10px] uppercase text-[#857A6D]">24-Case Sourcing Eval</div>
          <div className="text-sm font-semibold text-[#2EC4B6] tabular-nums">
            100% P@5 · 100% Hype Filter
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#F5EFE6]">Startups Tracked / Quarter</span>
              <span className="font-mono font-semibold text-[#E07A5F] tabular-nums">
                {startupsPerQtr} companies
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={1000}
              step={25}
              value={startupsPerQtr}
              onChange={(e) => setStartupsPerQtr(Number(e.target.value))}
              className="mt-2 w-full accent-[#E07A5F]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#F5EFE6]">Investment Team Size (Partners + Associates)</span>
              <span className="font-mono font-semibold text-[#2EC4B6] tabular-nums">
                {teamSize} seats
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={20}
              step={1}
              value={teamSize}
              onChange={(e) => setTeamSize(Number(e.target.value))}
              className="mt-2 w-full accent-[#2EC4B6]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
          <div className="rounded-xl border border-[#2A241E] bg-[#0E0C0A] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#857A6D]">
              <Flame className="h-3.5 w-3.5 text-[#E07A5F]" />
              Pre-Consensus Gems
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#E07A5F] tabular-nums">
              {preConsensusLeadsQtr}/qtr
            </div>
            <p className="mt-1 text-[11px] text-[#B8ADA0]">
              High-velocity technical founders surfaced before Series A consensus.
            </p>
          </div>

          <div className="rounded-xl border border-[#2A241E] bg-[#0E0C0A] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#857A6D]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#2EC4B6]" />
              Hype Calls Avoided
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#2EC4B6] tabular-nums">
              {hypeMeetingsAvoidedYr}/yr
            </div>
            <p className="mt-1 text-[11px] text-[#B8ADA0]">
              Thin wrappers &amp; anti-thesis startups filtered before partner calendars.
            </p>
          </div>

          <div className="rounded-xl border border-[#2A241E] bg-[#0E0C0A] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#857A6D]">
              <Clock className="h-3.5 w-3.5 text-[#D4A373]" />
              Team Leverage
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#D4A373] tabular-nums">
              {Math.round(hoursReclaimedYr / Math.max(1, teamSize))} hrs/seat
            </div>
            <p className="mt-1 text-[11px] text-[#B8ADA0]">
              {hoursReclaimedYr.toLocaleString()} total firm hours/yr moved from cold scraping to founder closes.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
