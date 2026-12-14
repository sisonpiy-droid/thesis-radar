'use client';

// Thesis Library report for the Toys reference thesis, current as of the December 2026 22-page thesis and 13-slide deck.
// Replaces the 2 December model as the detailed report; that model stays one click away, marked as superseded.
import React, { useState } from 'react';
import { ArrowLeft, BookOpen, ExternalLink, Presentation } from 'lucide-react';
import { SauceToysOverview } from './SauceToysOverview';
import { ToysDeckExplained, ToysStartups } from './ToysStartups';
import { TOPICS, TOYS_ANSWERS } from '@/lib/radar/sauce/toysAnswers';

const PDF = { '22p': '/docs/Sauce_VC_India_Toys_Investment_Thesis_22p.pdf', '13s': '/docs/Sauce_VC_Toy_Brief_Final_13Slide.pdf' } as const;
const TOYS = "Kids' play and toys";
export const REPORT_DATE = '14 December 2026';

export function ToysDecemberReport({ onBack, onShowEarlier, onOpenDesk }: { onBack: () => void; onShowEarlier: () => void; onOpenDesk: (tab: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const openPage = (page: number, mode: '22p' | '13s') => window.open(`${PDF[mode]}#page=${page}`, '_blank', 'noopener');
  const explain = (id: string) => {
    setOpen(id);
    setTimeout(() => document.getElementById(`ans-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3F4542] hover:text-[#111318]"><ArrowLeft className="h-3.5 w-3.5" /> Thesis Library</button>
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => openPage(1, '22p')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#233E39] px-3 py-1.5 font-semibold text-white hover:bg-[#192E2A]"><BookOpen className="h-3.5 w-3.5" /> 22-page thesis</button>
          <button type="button" onClick={() => openPage(1, '13s')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#5F1138] px-3 py-1.5 font-semibold text-white hover:bg-[#470C29]"><Presentation className="h-3.5 w-3.5" /> 13-slide deck</button>
          <button type="button" onClick={() => onOpenDesk('copilot')} className="rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 font-semibold text-[#233E39] hover:bg-[#F3F1EB]">Ask a question</button>
        </div>
      </div>

      <header>
        <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">Investment thesis report · Sauce.vc · Prepared {REPORT_DATE} · Version 3</div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#111318] leading-tight">India physical toys: back a learning-led, India-made brand under ₹80 Cr</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#3F3F46]">This is the current report, built from the December 2026 22-page thesis and 13-slide deck. It replaces the 2 December model, which ranked Smartivity first and used a 32-company universe. The 64-firm screen, the Kalakaram and FundooLabs leads and the 4.79× expected return below are the current position.</p>
      </header>

      <SauceToysOverview onOpenPage={openPage} onExplain={explain} onGo={onOpenDesk} />

      <ToysStartups onOpenPage={openPage} />

      <ToysDeckExplained onOpenPage={openPage} />

      <section aria-label="Full report">
        <h2 className="font-display text-xl font-semibold text-[#111318]">The full report, question by question</h2>
        <p className="mt-1 text-sm text-[#52525B]">Each item gives the answer, the calculation, the research behind it, why we took that view, and the page or slide to open.</p>
        {TOPICS.map((topic) => (
          <div key={topic} className="mt-5">
            <h3 className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#5F1138]">{topic}</h3>
            <div className="mt-2 space-y-2">
              {TOYS_ANSWERS.filter((a) => a.topic === topic).map((a) => (
                <details key={a.id} id={`ans-${a.id}`} open={open === a.id} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpen(a.id); }} className="rounded-xl border border-[#E5E2DC] bg-white px-4 py-3 scroll-mt-20">
                  <summary className="cursor-pointer text-sm font-semibold text-[#111318]">{a.q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-[#14171A]">{a.answer}</p>
                  <div className="mt-3 grid gap-3 lg:grid-cols-3 text-[13px]">
                    <div className="rounded-lg bg-[#F1F7F3] p-3"><div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#0E6B3A]">The math</div>{a.math?.length ? <ul className="mt-1 space-y-1 font-mono text-[12px]">{a.math.map((m) => <li key={m}>{m}</li>)}</ul> : <p className="mt-1 text-[#52525B]">Sourced fact or design rule; no calculation.</p>}</div>
                    <div className="rounded-lg bg-[#FAF8F4] border border-[#EFECE6] p-3"><div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#5F1138]">Research</div><p className="mt-1">{a.research}</p></div>
                    <div className="rounded-lg bg-[#FDF6E7] p-3"><div className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#8A5A00]">Why we took it</div><p className="mt-1">{a.why}</p></div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    {a.pages.map((p) => <button key={`p${p}`} type="button" onClick={() => openPage(p, '22p')} className="inline-flex items-center gap-1 rounded-lg bg-[#233E39] px-2.5 py-1.5 font-semibold text-white hover:bg-[#192E2A]"><BookOpen className="h-3 w-3" /> Thesis page {p}</button>)}
                    {a.slides.map((s) => <button key={`s${s}`} type="button" onClick={() => openPage(s, '13s')} className="inline-flex items-center gap-1 rounded-lg bg-[#5F1138] px-2.5 py-1.5 font-semibold text-white hover:bg-[#470C29]"><Presentation className="h-3 w-3" /> Deck slide {s}</button>)}
                  </div>
                </details>
              ))}
            </div>
          </div>
        ))}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC] pt-4 text-xs text-[#52525B]">
        <span>Source: Sauce VC India Toys Investment Thesis (22 pages) and IC deck (13 slides), December 2026. Figures are copied from those documents; the calculations shown are re-derivable.</span>
        <button type="button" onClick={onShowEarlier} className="inline-flex items-center gap-1 font-medium text-[#233E39] hover:underline"><ExternalLink className="h-3 w-3" /> Show the superseded 2 December model</button>
      </footer>
    </div>
  );
}

export { TOYS };
