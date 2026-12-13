'use client';

// "Find it in the thesis" search: type the question you were just asked and get the answer, the math, the research
// behind it, why we took that view, and exactly where it lives (PDF page, deck slide, desk tab, source links).
// Deterministic: matching is in code (answerSearch.ts); nothing here calls a model.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Calculator, ExternalLink, FlaskConical, Lightbulb, Presentation, Search, Sparkles } from 'lucide-react';
import { searchAnswers } from '@/lib/radar/sauce/answerSearch';
import { card, h2, muted } from './SauceTools';

export interface AnswerCard {
  id: string;
  topic: string;
  q: string;
  tags: string[];
  answer: string;
  math?: string[];
  research: string;
  why: string;
  pages?: number[];
  slides?: number[];
  sources?: Array<{ label: string; url: string }>;
  jumps?: Array<{ label: string; tab: string }>;
}

interface Props {
  entries: AnswerCard[];
  topics: string[];
  title: string;
  blurb: string;
  starters: string[];
  openId?: string | null;
  onOpenPage?: (page: number, mode: '22p' | '13s') => void;
  onJump?: (tab: string) => void;
  onAskLive?: (q: string) => void;
  autoFocus?: boolean;
}

function Block({ icon, title, children, tone }: { icon: React.ReactNode; title: string; children: React.ReactNode; tone: string }) {
  return (
    <div className="rounded-xl border border-[#E5E2DC] bg-white p-3.5">
      <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider font-semibold" style={{ color: tone }}>{icon}{title}</div>
      <div className="mt-1.5 text-[13px] leading-relaxed text-[#14171A]">{children}</div>
    </div>
  );
}

function Answer({ e, onOpenPage, onJump }: { e: AnswerCard; onOpenPage?: Props['onOpenPage']; onJump?: Props['onJump'] }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const text = [e.q, '', e.answer, e.math?.length ? `\nMath:\n${e.math.join('\n')}` : '', `\nResearch: ${e.research}`, `\nWhy: ${e.why}`, e.pages?.length ? `\nThesis p.${e.pages.join(', ')}` : '', e.slides?.length ? `Deck slide ${e.slides.join(', ')}` : ''].filter((x) => x !== '').join('\n');
    void navigator.clipboard?.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  return (
    <article className="rounded-2xl border border-[#D8D3C8] bg-[#FAF8F4] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">{e.topic}</div>
        <button type="button" onClick={copy} className="rounded-md border border-[#D8D3C8] bg-white px-2 py-1 text-[11px] font-medium text-[#233E39] hover:bg-[#F3F1EB] transition">{copied ? 'Copied' : 'Copy answer'}</button>
      </div>
      <h3 className="mt-1 font-display text-lg leading-snug font-semibold text-[#111318]">{e.q}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-[#14171A]">{e.answer}</p>
      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <Block icon={<Calculator className="h-3 w-3" />} title="The math" tone="#0E6B3A">
          {e.math?.length ? <ul className="space-y-1 font-mono text-[12px] leading-snug">{e.math.map((m) => <li key={m}>{m}</li>)}</ul> : <span className="text-[#52525B]">No calculation: this is a sourced fact or a design rule.</span>}
        </Block>
        <Block icon={<FlaskConical className="h-3 w-3" />} title="The research behind it" tone="#5F1138">{e.research}</Block>
        <Block icon={<Lightbulb className="h-3 w-3" />} title="Why we took it this way" tone="#9A5B00">{e.why}</Block>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#52525B] font-semibold">Find it in</span>
        {e.pages?.map((p) => (
          <button key={`p${p}`} type="button" onClick={() => onOpenPage?.(p, '22p')} className="inline-flex items-center gap-1 rounded-lg bg-[#233E39] px-2.5 py-1.5 font-semibold text-white hover:bg-[#192E2A] transition">
            <BookOpen className="h-3 w-3" /> Thesis page {p}
          </button>
        ))}
        {e.slides?.map((s) => (
          <button key={`s${s}`} type="button" onClick={() => onOpenPage?.(s, '13s')} className="inline-flex items-center gap-1 rounded-lg bg-[#5F1138] px-2.5 py-1.5 font-semibold text-white hover:bg-[#470C29] transition">
            <Presentation className="h-3 w-3" /> Deck slide {s}
          </button>
        ))}
        {e.jumps?.map((j) => (
          <button key={j.tab} type="button" onClick={() => onJump?.(j.tab)} className="inline-flex items-center gap-1 rounded-lg bg-[#233E39] px-2.5 py-1.5 font-semibold text-white hover:bg-[#192E2A] transition">
            <BookOpen className="h-3 w-3" /> {j.label}
          </button>
        ))}
        {e.sources?.map((s) => (
          <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 rounded-lg border border-[#D8D3C8] bg-white px-2.5 py-1.5 font-semibold text-[#233E39] hover:bg-[#F3F1EB] transition">
            <ExternalLink className="h-3 w-3" /> {s.label}
          </a>
        ))}
      </div>
    </article>
  );
}

export function SauceAnswerSearch({ entries, topics, title, blurb, starters, openId, onOpenPage, onJump, onAskLive, autoFocus }: Props) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(openId ?? null);
  const [topic, setTopic] = useState<string>('All');
  const inputRef = useRef<HTMLInputElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { try { setRecent(JSON.parse(localStorage.getItem('sauce-recent-q') || '[]')); } catch { /* private mode */ } }, []);
  useEffect(() => { if (autoFocus) inputRef.current?.focus(); }, [autoFocus]);
  const remember = (q: string) => {
    const t = q.trim();
    if (!t) return;
    const next = [t, ...recent.filter((r) => r !== t)].slice(0, 5);
    setRecent(next);
    try { localStorage.setItem('sauce-recent-q', JSON.stringify(next)); } catch { /* private mode */ }
  };

  useEffect(() => { if (openId) { setPicked(openId); setQuery(''); cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }, [openId]);
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (ev.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') { ev.preventDefault(); inputRef.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const results = useMemo(() => (query.trim() ? searchAnswers(entries, query, 4) : []), [entries, query]);
  const byId = useMemo(() => new Map(entries.map((e) => [e.id, e])), [entries]);
  const shown = query.trim() ? results[0]?.entry : picked ? byId.get(picked) : undefined;
  const others = query.trim() ? results.slice(1).map((r) => r.entry) : [];
  const browse = entries.filter((e) => topic === 'All' || e.topic === topic);

  return (
    <section className={card}>
      <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider font-semibold text-[#5F1138]">
        <Sparkles className="h-3.5 w-3.5" /> Find it fast · {entries.length} answers indexed
      </div>
      <h2 className={`${h2} mt-1`}>{title}</h2>
      <p className={`${muted} mt-1 max-w-3xl`}>{blurb}</p>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#D8D3C8] bg-white px-3.5 focus-within:border-[#233E39]">
        <Search className="h-4 w-4 text-[#71717A]" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setPicked(null); }}
          onKeyDown={(e) => { if (e.key === 'Enter') remember(query); if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery(''); } }}
          placeholder="Type the question you were just asked…  (press / to focus)"
          className="flex-1 bg-transparent py-3 text-sm text-[#14171A] placeholder:text-[#71717A] focus:outline-none"
          aria-label="Search the thesis"
        />
        {query && <button type="button" onClick={() => setQuery('')} className="text-xs text-[#52525B] hover:text-[#111318]">Clear</button>}
      </div>

      {!query && !shown && (
        <div className="mt-3 flex flex-wrap gap-2">
          {recent.slice(0, 3).map((s) => (
            <button key={`r${s}`} type="button" onClick={() => setQuery(s)} className="rounded-full border border-dashed border-[#B8B2A5] bg-white px-3 py-1.5 text-xs text-[#52525B] hover:bg-[#233E39] hover:text-white transition" title="Asked recently">↺ {s}</button>
          ))}
          {starters.map((s) => (
            <button key={s} type="button" onClick={() => { setQuery(s); remember(s); }} className="rounded-full border border-[#D8D3C8] bg-[#F8F5EF] px-3 py-1.5 text-xs text-[#233E39] font-medium hover:bg-[#233E39] hover:text-white hover:border-[#233E39] transition">{s}</button>
          ))}
        </div>
      )}

      <div ref={cardRef} className="mt-4 space-y-3" aria-live="polite">
        {shown && <Answer e={shown} onOpenPage={onOpenPage} onJump={onJump} />}
        {others.length > 0 && (
          <div className="text-xs">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#52525B] font-semibold">Also relevant</span>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {others.map((o) => <button key={o.id} type="button" onClick={() => { setQuery(''); setPicked(o.id); }} className="rounded-lg border border-[#D8D3C8] bg-white px-2.5 py-1.5 text-left text-[#233E39] font-medium hover:bg-[#F3F1EB] transition">{o.q}</button>)}
            </div>
          </div>
        )}
        {query.trim() && !shown && (
          <div className="rounded-xl border border-dashed border-[#D8D3C8] bg-[#FAF8F4] p-4 text-sm text-[#14171A]">
            Nothing in the thesis index matches that question. Try fewer words (a brand name, “returns”, “BIS”), browse the list below, or ask the live assistant, which reasons from the Sauce mandate and labels anything outside the thesis.
            {onAskLive && <button type="button" onClick={() => onAskLive(query)} className="mt-2 block rounded-lg bg-[#233E39] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#192E2A] transition">Ask the live assistant</button>}
          </div>
        )}
      </div>

      <div className="mt-5 pt-4 border-t border-[#EFECE6]">
        <div className="font-mono text-[10px] uppercase tracking-wider text-[#52525B] font-semibold">Or browse by topic</div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['All', ...topics].map((t) => (
            <button key={t} type="button" onClick={() => setTopic(t)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${topic === t ? 'bg-[#233E39] text-white' : 'border border-[#D8D3C8] bg-white text-[#233E39] hover:bg-[#F3F1EB]'}`}>{t}</button>
          ))}
        </div>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {browse.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => { setQuery(''); setPicked(e.id); cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }} className={`w-full rounded-lg border px-3 py-2 text-left text-[13px] leading-snug transition ${picked === e.id ? 'border-[#233E39] bg-[#233E39]/5' : 'border-[#E5E2DC] bg-white hover:bg-[#F8F5EF]'}`}>
                <span className="font-medium text-[#111318]">{e.q}</span>
                <span className="ml-1.5 font-mono text-[10px] text-[#71717A]">{e.pages?.length ? `p.${e.pages.join(', ')}` : e.topic}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
