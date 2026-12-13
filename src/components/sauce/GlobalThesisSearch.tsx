'use client';

// Floating thesis search, available on every screen. Same deterministic answer index as the Sauce desk.
import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquareText, X } from 'lucide-react';
import { SauceAnswerSearch } from './SauceAnswerSearch';
import { TOPICS, TOYS_ANSWERS } from '@/lib/radar/sauce/toysAnswers';
import { SPORTS, SPORTS_TOPICS, buildSportsAnswers, loadSportsBrief } from '@/lib/radar/sauce/sportsCase';
import type { SectorBrief } from '@/lib/radar/sectorBrief';

const TOYS = "Kids' play and toys";
const PDF = { '22p': '/docs/Sauce_VC_India_Toys_Investment_Thesis_22p.pdf', '13s': '/docs/Sauce_VC_Toy_Brief_Final_13Slide.pdf' } as const;
const TOYS_STARTERS = ['Why didn’t we pick Smartivity?', 'How do you get 10–20× returns?', 'How big is the market?', 'Why is Kalakaram #1?'];
const SPORTS_STARTERS = ['Which tailwind should Sauce back first?', 'Why not back digital-first equipment?', 'Is the consumer research real?', 'Is protein the next big spread?'];

export function GlobalThesisSearch({ onOpenDesk }: { onOpenDesk: (industry: string, tab: string) => void }) {
  const [open, setOpen] = useState(false);
  const [industry, setIndustry] = useState<string>(TOYS);
  useEffect(() => {
    // Follow the page you are on; otherwise remember the last thesis you asked about.
    const fromUrl = new URLSearchParams(window.location.search).get('industry');
    const saved = localStorage.getItem('sauce-ask-industry');
    const pick = fromUrl === SPORTS || fromUrl === TOYS ? fromUrl : saved === SPORTS ? SPORTS : TOYS;
    setIndustry(pick);
  }, [open]);
  useEffect(() => { if (open) localStorage.setItem('sauce-ask-industry', industry); }, [open, industry]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      // "/" opens the panel, unless you are typing or the page already has its own search box.
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !document.querySelector('input[aria-label="Search the thesis"]')) { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const [brief, setBrief] = useState<SectorBrief | null>(null);
  useEffect(() => { if (open && industry === SPORTS && !brief) void loadSportsBrief().then(setBrief); }, [open, industry, brief]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open]);
  const sports = useMemo(() => (brief ? buildSportsAnswers(brief) : []), [brief]);
  const isToys = industry === TOYS;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-16 right-5 z-40 inline-flex items-center gap-1.5 rounded-full bg-[#2B0D2C] px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:bg-[#3d1a3e] transition"
      >
        <MessageSquareText className="h-3.5 w-3.5 text-[#E0A526]" /> Ask the thesis <kbd className="ml-0.5 rounded bg-white/15 px-1 font-mono text-[10px]">/</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setOpen(false)}>
          <aside
            role="dialog"
            aria-label="Ask the thesis"
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-[520px] overflow-y-auto bg-[#FAF8F4] p-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[#D8D3C8] bg-white p-0.5 text-xs font-semibold">
                {[TOYS, SPORTS].map((n) => (
                  <button key={n} type="button" onClick={() => setIndustry(n)} className={`rounded-md px-3 py-1.5 transition ${industry === n ? 'bg-[#2B0D2C] text-white' : 'text-[#233E39] hover:bg-[#F3F1EB]'}`}>{n === TOYS ? 'Toys' : 'Sports and fitness'}</button>
                ))}
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-md p-1.5 text-[#52525B] hover:bg-[#EFECE4]"><X className="h-4 w-4" /></button>
            </div>
            <div className="mt-3">
              {isToys || brief ? (
                <SauceAnswerSearch
                  key={industry}
                  entries={isToys ? TOYS_ANSWERS : sports}
                  topics={isToys ? TOPICS : SPORTS_TOPICS}
                  autoFocus
                  title="Ask the thesis"
                  blurb="Type the question you were just asked. You get the answer, the math, the research behind it, and where to find it."
                  starters={isToys ? TOYS_STARTERS : SPORTS_STARTERS}
                  onOpenPage={(page, mode) => window.open(`${PDF[mode]}#page=${page}&view=FitH`, '_blank', 'noopener')}
                  onJump={(tab) => { setOpen(false); onOpenDesk(industry, tab); }}
                />
              ) : (
                <p className="text-xs text-[#3F4542]">Loading the research…</p>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
