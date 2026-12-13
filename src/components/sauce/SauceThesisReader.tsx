'use client';

import React, { useEffect, useState } from 'react';
import { BookOpen, Download, ExternalLink, FileText, Presentation } from 'lucide-react';
import { card, h2, muted } from './SauceTools';

const PDF_22P_URL = '/docs/Sauce_VC_India_Toys_Investment_Thesis_22p.pdf';
const DECK_13S_URL = '/docs/Sauce_VC_Toy_Brief_Final_13Slide.pdf';

const SECTIONS = [
  { page: 1,  tag: 'Cover',   title: 'Executive Verdict & 3+2 First-Call Slate',   note: 'Conditional YES · 10–20× / 4.79× MOIC' },
  { page: 2,  tag: 'Mandate', title: 'Sauce Mandate Fit & Four Hesitations',      note: '<₹100 Cr cap · ₹4–5 Cr cheque · ≤₹2.5 Cr raised' },
  { page: 3,  tag: 'Sec I',   title: 'Market Size & 2034 Scenarios',              note: '₹18,900 Cr → ₹39,150 Cr (9.53% CAGR)' },
  { page: 4,  tag: 'Sec I',   title: 'Bottom-Up Urban India-1 SAM',               note: '30M urban HHs (49.5%) · ₹5,074 Cr 2034 SAM' },
  { page: 5,  tag: 'Sec II',  title: 'BIS QCO, Trade Flip & China Parts Choke',   note: '+$152.4M surplus · 1,800+ plants vs 0 · $35.3M parts' },
  { page: 6,  tag: 'Sec III', title: 'India vs. China Landed Cost (6 of 6 Wins)', note: '−23.4% to −67.6% domestic savings @ ₹92.55' },
  { page: 7,  tag: 'Sec III', title: 'Format BOMs, 5% vs 18% GST & 4 Clusters',   note: '58–75% GM non-electric · rent BIS capacity' },
  { page: 8,  tag: 'Sec IV',  title: 'Age Cohorts, Repeat & Live Zepto (n=268)',  note: 'Ages 2–8 = 58% · 93.3% Q-comm ≤₹1K · −45% disc' },
  { page: 9,  tag: 'Sec IV',  title: 'FirstCry 58% PL, 41-SKU OEM Trace & P&L',   note: 'D2C Repeat ₹368 (44× Paid #1 ₹8.4)' },
  { page: 10, tag: 'Sec V',   title: '74,009 Ratings Audit & n=38 Parent Survey', note: '61% boredom · 26% Clapstore cliff vs 3–4% screen-free' },
  { page: 11, tag: 'Sec VI',  title: '8-Peer Audited RoC P&Ls (₹100 Cr Wall)',    note: 'Skillmatics, Smartivity, Shumee, Flintobox, Urban Tots' },
  { page: 12, tag: 'Sec VI',  title: 'Global Proofs: LeapFrog vs. KiwiCo',        note: 'Copy KiwiCo ($1B on $10M); avoid LeapFrog hardware' },
  { page: 13, tag: 'Sec VII', title: '64 → 5 Screening Funnel & 6 Forensic Cuts', note: 'Mirada, Zephyr, Curious Cub, Playbox disqualified' },
  { page: 14, tag: 'Sec VII', title: 'Master Live Diligence Scorecard',           note: 'Meta Ads, Full-MRP discipline & PLAY (/20)' },
  { page: 15, tag: 'Lead #1', title: 'Kalakaram Deep-Dive (PLAY 15/20)',          note: '₹60L · ₹5 Cr+ profitable · 80% offline · 0 ads' },
  { page: 16, tag: 'Lead #2', title: 'FundooLabs Deep-Dive (PLAY 14/20)',         note: '₹66L · #29 Amz 1L glue refill · 78% full MRP' },
  { page: 17, tag: 'Unf #3–4',title: 'STEMPlay Labs (13*) & CocoMoco Kids (12*)', note: 'Owned IP · Funskool deal · 600+/mo Amazon' },
  { page: 18, tag: 'Prov #5', title: 'Nesta Toys (9/20 Swap) & Funded Bench',     note: 'Gubbachhi (13) & Clapstore (11)' },
  { page: 19, tag: 'Contrast',title: "Panda's Box Contrast Case (12/20)",         note: '₹8.77 Cr · 12–15% repeat · live Amazon clones' },
  { page: 20, tag: 'Sec VIII',title: 'PLAY Rubric, LTV:CAC & Exit Comps',         note: '2.52× LTV:CAC · M&D 1.94× · FirstCry 0.88×' },
  { page: 21, tag: 'Sec VIII',title: 'Returns (10–20× / 4.79×) & Festive NWC',    note: 'IC Deck Bridge · KiwiCo ≤₹100 Cr cap · 1.45% TReDS' },
  { page: 22, tag: 'Sec IX',  title: 'Five 100-Day Gates & 220+ Source Index',    note: 'Pass bars, fallbacks & data-room protocol' },
];

const SLIDES = [
  'Cover: is there room for a scaled toy brand?', 'Market opportunity: ₹18,900 → ₹39,150 Cr', 'Market transformation: trade flip, BIS, landed cost', 'Consumer research: age bands and who buys',
  'Research deep dive: 10 streams, 74,009 ratings', 'Quick commerce and unit economics', 'Business model defensibility', 'Brand screening: 64 firms, 5 out',
  'The slightly funded leads', 'Unfunded options #3–#5', 'Bench, contrast case and risks', 'Decision, returns and 100-day gates', 'Thank you',
];

export function SauceThesisReader({ onAskCopilot, page, mode }: { onAskCopilot?: () => void; page?: number; mode?: '22p' | '13s' }) {
  const [activePage, setActivePage] = useState(page ?? 1);
  const [docMode, setDocMode] = useState<'22p' | '13s'>(mode ?? '22p');
  useEffect(() => { if (page) setActivePage(page); if (mode) setDocMode(mode); }, [page, mode]);

  const activeUrl = docMode === '22p' ? `${PDF_22P_URL}#page=${activePage}&view=FitH` : `${DECK_13S_URL}#page=${activePage}&view=FitH`;

  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">
              <BookOpen className="h-3.5 w-3.5" />
              Updated December 2026 Research Pack · 1-to-1 Synced
            </div>
            <h2 className={`${h2} mt-1`}>22-Page India Physical Toys Investment Thesis</h2>
            <p className={`${muted} mt-1 max-w-2xl`}>
              Click any section on the left to jump directly to that page during IC presentation, or switch to the 13-slide IC Deck.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#D8D3C8] bg-[#F7F5F0] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setDocMode('22p')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  docMode === '22p' ? 'bg-[#233E39] text-white' : 'text-[#3F4542] hover:text-[#111318]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" /> 22-Page Thesis
              </button>
              <button
                type="button"
                onClick={() => { setDocMode('13s'); setActivePage((p) => Math.min(p, 13)); }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                  docMode === '13s' ? 'bg-[#233E39] text-white' : 'text-[#3F4542] hover:text-[#111318]'
                }`}
              >
                <Presentation className="h-3.5 w-3.5" /> 13-Slide IC Deck
              </button>
            </div>
            <a
              href={docMode === '22p' ? PDF_22P_URL : DECK_13S_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3C8] bg-white px-3 py-2 text-xs font-semibold text-[#14171A] hover:bg-[#F4F2EC] transition"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open Fullscreen
            </a>
            <a
              href={docMode === '22p' ? PDF_22P_URL : DECK_13S_URL}
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#5F1138] px-3 py-2 text-xs font-semibold text-white hover:bg-[#4B0D2C] transition"
            >
              <Download className="h-3.5 w-3.5" /> Download PDF
            </a>
            {onAskCopilot && (
              <button
                type="button"
                onClick={onAskCopilot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#233E39] bg-[#233E39]/10 px-3 py-2 text-xs font-semibold text-[#233E39] hover:bg-[#233E39] hover:text-white transition"
              >
                Ask Research Copilot
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
        {/* Interactive Section Jump Index */}
        <aside className="rounded-2xl border border-[#E5E2DC] bg-white p-3.5 max-h-[780px] overflow-y-auto">
          <div className="px-2 pb-2 mb-2 border-b border-[#ECE9E2] flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-[#71717A]">
              {docMode === '22p' ? 'Jump to Page (22p)' : 'Jump to Slide (13)'}
            </span>
            <span className="font-mono text-[10px] text-[#5F1138] font-semibold">p.{String(activePage).padStart(2, '0')}</span>
          </div>
          <div className="space-y-1">
            {docMode === '13s' && SLIDES.map((t, i) => (
              <button key={t} type="button" onClick={() => setActivePage(i + 1)} className={`w-full text-left rounded-lg px-2.5 py-2 text-xs transition border ${activePage === i + 1 ? 'bg-[#5F1138] text-white border-[#5F1138]' : 'bg-transparent border-transparent hover:bg-[#F5F2EB] text-[#14171A]'}`}>
                <span className="font-mono text-[10px] font-semibold mr-1.5 opacity-80">{String(i + 1).padStart(2, '0')}</span><span className="font-semibold">{t}</span>
              </button>
            ))}
            {docMode === '22p' && SECTIONS.map((s) => {
              const active = docMode === '22p' && activePage === s.page;
              return (
                <button
                  key={s.page}
                  type="button"
                  onClick={() => {
                    setDocMode('22p');
                    setActivePage(s.page);
                  }}
                  className={`w-full text-left rounded-lg px-2.5 py-2 transition border ${
                    active
                      ? 'bg-[#233E39] text-white border-[#233E39]'
                      : 'bg-transparent border-transparent hover:bg-[#F5F2EB] text-[#14171A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-mono text-[10px] font-semibold ${active ? 'text-[#E0A526]' : 'text-[#5F1138]'}`}>
                      p.{String(s.page).padStart(2, '0')} · {s.tag}
                    </span>
                  </div>
                  <div className={`text-xs font-semibold mt-0.5 leading-snug ${active ? 'text-white' : 'text-[#14171A]'}`}>
                    {s.title}
                  </div>
                  <div className={`text-[10.5px] mt-0.5 leading-snug ${active ? 'text-white/75' : 'text-[#646C7A]'}`}>
                    {s.note}
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Live Embedded PDF Viewer */}
        <div className="rounded-2xl border border-[#E5E2DC] bg-[#231B20] overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#1B1519] text-white/80 text-xs font-mono border-b border-white/10">
            <span>
              {docMode === '22p'
                ? `Sauce_VC_India_Toys_Investment_Thesis_22p.pdf — Page ${activePage} of 22`
                : `Sauce_VC_Toy_Brief_Final_13Slide.pdf — Slide ${activePage} of 13`}
            </span>
            <a
              href={docMode === '22p' ? PDF_22P_URL : DECK_13S_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#E0A526] hover:underline"
            >
              Open in new tab ↗
            </a>
          </div>
          <iframe
            key={activeUrl}
            src={activeUrl}
            title={docMode === '22p' ? '22-Page India Toys Investment Thesis' : '13-Slide IC Presentation'}
            className="w-full h-[740px] bg-white"
          />
        </div>
      </div>
    </div>
  );
}
