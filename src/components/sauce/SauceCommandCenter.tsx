'use client';

// Sauce VC: workspace boot sequence + Command Center (the first screen a partner sees).
// Every number is computed from the Sauce mandate, the 21-startup screen and the analyst's own weights.
// No invented figures: thresholds shown in the funnel are labelled as view filters.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Circle, Pencil, Printer, SlidersHorizontal, Star, X } from 'lucide-react';
import { animateNumberCounter, animateStaggerEntrance, prefersReducedMotion } from '@/lib/gsap';
import { SAUCE_MANDATE, SCREEN_CRITERIA, defaultWeights, weightedScore, type CriterionKey } from '@/lib/radar/sauce/lens';
import { TOY_STARTUPS, type Segment } from '@/lib/radar/sauce/toysCase';
import type { SauceWorkspace } from '@/lib/radar/sauce/workspace';
import { SauceBrandMark } from './SauceBrandMark';
import { card, h2, muted } from './SauceTools';

const THEMES = {
  plum: { label: 'Sauce plum', primary: '#2B0D2C', mid: '#5B2160', accent: '#D93A0F', seg: { 'STEM / learning': '#2B0D2C', 'Artisanal / heritage': '#D93A0F', 'Mass-market': '#A1A1AA' } },
  ember: { label: 'Ember', primary: '#7A1F0A', mid: '#B4381C', accent: '#F97316', seg: { 'STEM / learning': '#7A1F0A', 'Artisanal / heritage': '#F97316', 'Mass-market': '#A1A1AA' } },
  ink: { label: 'Ink', primary: '#14171A', mid: '#3F4547', accent: '#157363', seg: { 'STEM / learning': '#14171A', 'Artisanal / heritage': '#157363', 'Mass-market': '#A1A1AA' } },
} as const;
type ThemeKey = keyof typeof THEMES;
const WIDGETS = [['funnel', 'Deal funnel'], ['mix', 'Pipeline mix'], ['board', 'Leaderboard'], ['coverage', 'Sector coverage']] as const;
type WidgetKey = (typeof WIDGETS)[number][0];

interface Prefs { deskName: string; theme: ThemeKey; hidden: WidgetKey[]; topN: 5 | 8 | 12; watch: string[] }
const PREFS_KEY = 'sauce-vc-prefs-v1';
const DEFAULT_PREFS: Prefs = { deskName: 'Investment Desk', theme: 'plum', hidden: [], topN: 8, watch: [] };

/** Per-browser desk preferences (frontend only; nothing here leaves the device). */
function useSaucePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
    } catch { /* corrupt value: keep defaults */ }
  }, []);
  const update = (patch: Partial<Prefs>) =>
    setPrefs((cur) => {
      const next = { ...cur, ...patch };
      try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
      return next;
    });
  return { prefs, update };
}
const EVIDENCE_RANK = { High: 3, Medium: 2, Low: 1 } as const;
const SCORE_BAR = 70; // view filter for the funnel, not a Sauce rule

/** Grows its child from the left once mounted. Transform only; instant under reduced motion. */
function Grow({ children, delay = 0, className = '' }: { children: React.ReactNode; delay?: number; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      className={`origin-left motion-reduce:!transition-none ${className}`}
      style={{ transform: on ? 'scaleX(1)' : 'scaleX(0)', transition: `transform 900ms cubic-bezier(0.22,1,0.36,1) ${delay}ms` }}
    >
      {children}
    </div>
  );
}

function CountUp({ value, suffix = '', decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => animateNumberCounter(ref.current, value, (v) => `${v.toFixed(decimals)}${suffix}`, 0.9), [value, suffix, decimals]);
  return <span ref={ref}>{value.toFixed(decimals)}{suffix}</span>;
}

/* ------------------------------ Boot sequence ------------------------------ */

const BOOT_KEY = 'sauce-vc-boot-v1';

/** Full-screen branded load shown once per browser session when the Sauce workspace opens. */
export function SauceBootSequence() {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);
  const [leaving, setLeaving] = useState(false);

  const steps = useMemo(
    () => [
      `Mandate loaded: ₹${SAUCE_MANDATE.firstChequeCr[0]}–${SAUCE_MANDATE.firstChequeCr[1]} cr cheques, under ₹${SAUCE_MANDATE.valuationCapCr} cr`,
      `PLAY rubric synced: 6 tests, hard gates armed`,
      `Screen indexed: ${TOY_STARTUPS.length} startups, ${SCREEN_CRITERIA.length} weighted criteria`,
      'Workspace ready',
    ],
    []
  );

  useEffect(() => {
    if (prefersReducedMotion() || window.sessionStorage.getItem(BOOT_KEY)) return;
    window.sessionStorage.setItem(BOOT_KEY, '1');
    setShow(true);
    const timers = [
      ...steps.map((_, i) => window.setTimeout(() => setStep(i + 1), 450 + i * 520)),
      window.setTimeout(() => setLeaving(true), 450 + steps.length * 520 + 350),
      window.setTimeout(() => setShow(false), 450 + steps.length * 520 + 350 + 520),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [steps]);

  if (!show) return null;
  const pct = Math.round((step / steps.length) * 100);
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Sauce VC workspace"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#140715] text-white"
      style={{ opacity: leaving ? 0 : 1, transform: leaving ? 'scale(1.015)' : 'none', transition: 'opacity 520ms ease, transform 520ms ease', pointerEvents: leaving ? 'none' : 'auto' }}
    >
      <div aria-hidden="true" className="absolute inset-0 opacity-[0.16]" style={{ backgroundImage: 'radial-gradient(circle at 50% 38%, #D93A0F 0, transparent 46%)' }} />
      <div className="relative w-full max-w-md px-8">
        <div className="sauce-card-enter"><SauceBrandMark tone="light" height={30} /></div>
        <div className="mt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">Investment Desk · Fund Workspace</div>

        <ul className="mt-9 space-y-3.5">
          {steps.map((s, i) => {
            const done = step > i;
            const active = step === i;
            return (
              <li key={s} className="flex items-start gap-3 text-[13px]" style={{ opacity: done || active ? 1 : 0.28, transition: 'opacity 300ms' }}>
                {done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" /> : <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${active ? 'text-[#F97316] animate-pulse' : 'text-white/40'}`} />}
                <span className={done ? 'text-white' : 'text-white/70'}>{s}</span>
              </li>
            );
          })}
        </ul>

        <div className="mt-9 h-[3px] w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-[#F97316]" style={{ width: `${pct}%`, transition: 'width 520ms cubic-bezier(0.22,1,0.36,1)' }} />
        </div>
        <div className="mt-2 flex justify-between font-mono text-[10px] text-white/45 tabular-nums">
          <span>Sauce.vc</span>
          <span>{pct}%</span>
        </div>
      </div>
    </div>
  );
}

/** Animated 0-100 gauge; the arc draws in once on mount. */
function ScoreRing({ value, color, size = 58 }: { value: number; color: string; size?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const c = 2 * Math.PI * 26;
  const v = Math.max(0, Math.min(100, value));
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`${Math.round(v)} out of 100`} className="shrink-0">
      <circle cx="32" cy="32" r="26" fill="none" stroke="#ECEAE3" strokeWidth="6" />
      <circle cx="32" cy="32" r="26" fill="none" stroke={color} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={on ? c * (1 - v / 100) : c} transform="rotate(-90 32 32)" style={{ transition: 'stroke-dashoffset 1200ms cubic-bezier(0.22,1,0.36,1)' }} />
    </svg>
  );
}

type RankRow = { s: { id: string; name: string; segment: string; evidence: 'High' | 'Medium' | 'Low'; underCap: string }; score: number; status?: string };
export interface GenericSector {
  industry: string;
  companies: Array<{ id: string; name: string; score: number; confidence: number; status: string; stage: string }>;
  fit?: { score: number; verdict: string; dims: Array<{ label: string; score: number }> };
  quality?: number;
}

/* ----------------------------- Command Center ------------------------------ */

export function SauceCommandCenter({
  workspace,
  go,
  sectors,
  openSector,
  generic,
}: {
  workspace: SauceWorkspace;
  go: (tab: string) => void;
  sectors: Array<{ name: string; status: string; curated: boolean }>;
  openSector: (name: string) => void;
  /** Set for non-toys sectors: the same dashboard, built from the generated thesis. */
  generic?: GenericSector;
}) {
  const { prefs, update } = useSaucePrefs();
  const T = THEMES[prefs.theme] ?? THEMES.plum;
  const [panel, setPanel] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const show = (k: WidgetKey) => !prefs.hidden.includes(k);
  const toggleWatch = (id: string) => update({ watch: prefs.watch.includes(id) ? prefs.watch.filter((x) => x !== id) : [...prefs.watch, id] });
  const weights = (workspace.weights as Record<CriterionKey, number> | undefined) ?? defaultWeights();

  const segTone = (seg: string) => T.seg[seg as Segment] ?? T.mid;
  const scope = generic ? generic.industry : 'Kids’ play and toys';

  const ranked = useMemo<RankRow[]>(() => {
    if (generic) {
      return generic.companies
        .map((c) => ({ s: { id: c.id, name: c.name, segment: c.stage || 'Company', evidence: (c.confidence >= 70 ? 'High' : c.confidence >= 40 ? 'Medium' : 'Low') as 'High' | 'Medium' | 'Low', underCap: 'unknown' }, score: c.score, status: c.status }))
        .sort((a, b) => b.score - a.score);
    }
    return TOY_STARTUPS.map((s) => ({ s, score: weightedScore(s.scores, weights) })).sort((a, b) => b.score - a.score);
  }, [weights, generic]);

  const funnel = useMemo(() => {
    const all = ranked.length;
    if (generic) {
      const passed = ranked.filter((r) => !/^eliminated|insufficient/.test(r.status ?? ''));
      const short = passed.filter((r) => r.status === 'shortlist' || r.status === 'diligence_priority');
      const dil = passed.filter((r) => r.status === 'diligence_priority');
      return [
        { label: 'Discovered', value: all, note: `${generic.industry}, found by the research engine` },
        { label: 'Passed hard gates', value: passed.length, note: 'not eliminated on scope or Sauce filters' },
        { label: 'Shortlisted', value: short.length, note: 'shortlist or better' },
        { label: 'Diligence priority', value: dil.length, note: 'top of the funnel' },
      ];
    }
    const underCap = ranked.filter((r) => r.s.underCap === 'confirmed' || r.s.underCap === 'yes-inferred');
    const proven = underCap.filter((r) => EVIDENCE_RANK[r.s.evidence] >= 2);
    const strong = proven.filter((r) => r.score >= SCORE_BAR);
    return [
      { label: 'Screened', value: all, note: 'Kids’ play and toys, India' },
      { label: 'Under ₹100 cr cap', value: underCap.length, note: 'confirmed or inferred from filings' },
      { label: 'Medium+ evidence', value: proven.length, note: 'beyond a funding announcement' },
      { label: `Screen score ≥ ${SCORE_BAR}`, value: strong.length, note: 'view filter on your weights' },
    ];
  }, [ranked, generic]);

  const segments = useMemo(() => {
    const m = new Map<string, number>();
    ranked.forEach((r) => m.set(r.s.segment, (m.get(r.s.segment) ?? 0) + 1));
    return [...m.entries()];
  }, [ranked]);

  const played = Object.keys(workspace.play ?? {}).length;
  const top = ranked[0] ?? { s: { id: '', name: 'n/a', segment: '', evidence: 'Low' as const, underCap: '' }, score: 0 };
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => animateStaggerEntrance(root.current, ':scope > *', { y: 14, stagger: 0.07 }), []);

  if (generic && ranked.length === 0) {
    return (
      <section className={`${card} text-center py-12`}>
        <div className="mx-auto mb-4 w-fit"><ScoreRing value={0} color={T.accent} size={64} /></div>
        <h2 className="font-display text-xl font-semibold" style={{ color: T.primary }}>{generic.industry} is not researched yet</h2>
        <p className={`${muted} mt-2 max-w-md mx-auto`}>Run the research engine with Sauce’s filters. This dashboard fills with the funnel, leaderboard and mandate fit once the thesis exists.</p>
        <button type="button" onClick={() => go('gen')} className="mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold text-white" style={{ background: T.primary }}>
          Generate the {generic.industry} thesis <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </section>
    );
  }

  return (
    <div ref={root} className="space-y-6">
      <div className="hidden print:block border-b-2 pb-3" style={{ borderColor: T.primary }}>
        <div className="font-display text-xl font-semibold" style={{ color: T.primary }}>Sauce.vc · {prefs.deskName}</div>
        <div className="text-xs text-[#52525B]">{scope} · partner brief · {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>
      {/* Desk header: name, theme and widgets are the partner's own */}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div suppressHydrationWarning className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#71717A]">Sauce.vc · {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
          {editingName ? (
            <input
              autoFocus
              maxLength={40}
              defaultValue={prefs.deskName}
              aria-label="Desk name"
              onBlur={(e) => { update({ deskName: e.target.value.trim() || DEFAULT_PREFS.deskName }); setEditingName(false); }}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditingName(false); }}
              className="mt-1 font-display text-2xl font-semibold bg-transparent border-b-2 focus:outline-none w-full max-w-sm"
              style={{ borderColor: T.accent, color: T.primary }}
            />
          ) : (
            <button type="button" onClick={() => setEditingName(true)} className="group mt-1 inline-flex items-center gap-2 text-left" title="Rename your desk">
              <span className="font-display text-2xl font-semibold truncate" style={{ color: T.primary }}>{prefs.deskName}</span>
              <Pencil className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
        </div>
        <div className="no-print flex items-center gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold text-white transition hover:opacity-90"
          style={{ background: T.primary, borderColor: T.primary }}
        >
          <Printer className="h-3.5 w-3.5" /> Export brief
        </button>
        <button
          type="button"
          onClick={() => setPanel((v) => !v)}
          aria-expanded={panel}
          className="inline-flex items-center gap-2 rounded-lg border border-[#E2DFD7] bg-white px-3 py-2 text-xs font-semibold text-[#111318] hover:border-[#CFCBC0] transition"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" /> Customize
        </button>
        </div>

        {panel && (
          <div role="dialog" aria-label="Customize desk" className="no-print sauce-card-enter absolute right-0 top-full z-20 mt-2 w-[min(22rem,92vw)] rounded-xl border border-[#E6E4DE] bg-white p-4 shadow-[0_18px_48px_-18px_rgba(20,23,26,0.35)] space-y-4">
            <div className="flex items-center justify-between">
              <span className={h2}>Customize your desk</span>
              <button type="button" onClick={() => setPanel(false)} aria-label="Close" className="text-[#71717A] hover:text-[#111318]"><X className="h-4 w-4" /></button>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">Colour</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
                  <button key={k} type="button" onClick={() => update({ theme: k })} aria-pressed={prefs.theme === k}
                    className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${prefs.theme === k ? 'border-[#111318]' : 'border-[#E6E4DE] hover:border-[#CFCBC0]'}`}>
                    <span className="mx-auto mb-1.5 flex h-3 w-10 overflow-hidden rounded-full"><span className="flex-1" style={{ background: THEMES[k].primary }} /><span className="flex-1" style={{ background: THEMES[k].accent }} /></span>
                    {THEMES[k].label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">Show on this page</div>
              <div className="mt-2 space-y-1.5">
                {WIDGETS.map(([k, label]) => (
                  <label key={k} className="flex items-center justify-between text-xs text-[#111318] cursor-pointer">
                    {label}
                    <input type="checkbox" checked={show(k)} onChange={() => update({ hidden: show(k) ? [...prefs.hidden, k] : prefs.hidden.filter((x) => x !== k) })} className="h-4 w-4 accent-[#2B0D2C]" />
                  </label>
                ))}
              </div>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">Leaderboard length</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([5, 8, 12] as const).map((n) => (
                  <button key={n} type="button" onClick={() => update({ topN: n })} aria-pressed={prefs.topN === n}
                    className={`rounded-lg border py-1.5 text-xs font-mono transition ${prefs.topN === n ? 'border-[#111318] font-semibold' : 'border-[#E6E4DE] hover:border-[#CFCBC0]'}`}>Top {n}</button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[#EFECE4] pt-3 text-[11px] text-[#71717A]">
              <span>Saved on this device</span>
              <button type="button" onClick={() => update({ ...DEFAULT_PREFS })} className="font-semibold text-[#111318] hover:underline">Reset</button>
            </div>
          </div>
        )}
      </div>

      {prefs.watch.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Watchlist">
          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]"><Star className="h-3 w-3 fill-current" style={{ color: T.accent }} /> Watching</span>
          {ranked.filter((r) => prefs.watch.includes(r.s.id)).map((r) => (
            <button key={r.s.id} type="button" onClick={() => go('pipeline')} className="inline-flex items-center gap-2 rounded-full border border-[#E6E4DE] bg-white px-3 py-1 text-xs hover:border-[#CFCBC0] transition">
              <span className="font-semibold text-[#111318]">{r.s.name}</span>
              <span className="font-mono tabular-nums" style={{ color: T.primary }}>{r.score.toFixed(1)}</span>
            </button>
          ))}
        </div>
      )}
      {/* KPI strip */}
      <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3">
        {[
          generic
            ? { label: 'Companies found', node: <CountUp value={ranked.length} />, sub: `${segments.length} stages`, ring: undefined as number | undefined }
            : { label: 'Startups screened', node: <CountUp value={TOY_STARTUPS.length} />, sub: `${segments.length} segments`, ring: undefined as number | undefined },
          generic
            ? { label: 'Passed hard gates', node: <CountUp value={funnel[1].value} />, sub: `of ${funnel[0].value} discovered`, ring: undefined }
            : { label: 'Under valuation cap', node: <CountUp value={funnel[1].value} />, sub: `of ${funnel[0].value}, cap ₹${SAUCE_MANDATE.valuationCapCr} cr`, ring: undefined },
          { label: 'Top screen score', node: <CountUp value={top.score} decimals={1} />, sub: top.s.name, ring: top.score },
          generic
            ? { label: 'Sauce mandate fit', node: <CountUp value={generic.fit?.score ?? 0} />, sub: generic.fit ? generic.fit.verdict.replace(/_/g, ' ') : 'not scored', ring: generic.fit?.score }
            : { label: 'PLAY scorecards filed', node: <CountUp value={played} />, sub: played ? 'saved in this workspace' : 'none yet: start from the leaderboard', ring: undefined },
        ].map((k) => (
          <div key={k.label} className={`${card} !p-4 card-lift`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">{k.label}</div>
                <div className="mt-2 font-display text-[34px] leading-none font-semibold tabular-nums" style={{ color: T.primary }}>{k.node}</div>
              </div>
              {k.ring !== undefined && <ScoreRing value={k.ring} color={T.accent} />}
            </div>
            <div className="mt-2 text-[11px] text-[#52525B] line-clamp-2">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Funnel */}
        {show('funnel') && (
        <section className={card}>
          <h2 className={h2}>Deal funnel</h2>
          <p className={`${muted} mt-1`}>How the screen narrows under the Sauce mandate. Counts are computed from the {generic ? 'generated thesis' : '21-startup screen'}.</p>
          <div className="mt-5 space-y-4">
            {funnel.map((f, i) => (
              <div key={f.label}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#111318]">{f.label}</span>
                  <span className="font-mono tabular-nums text-[#3F3F46]">{f.value}</span>
                </div>
                <div className="mt-1.5 h-7 rounded-md bg-[#F1EFE9] overflow-hidden">
                  <Grow delay={i * 110} className="h-full">
                    <div className="h-full rounded-md" style={{ width: `${(f.value / funnel[0].value) * 100}%`, background: `linear-gradient(90deg, ${T.primary}, ${i === funnel.length - 1 ? T.accent : T.mid})`, opacity: 1 - i * 0.12 }} />
                  </Grow>
                </div>
                <div className="mt-1 text-[10.5px] text-[#71717A]">{f.note}</div>
              </div>
            ))}
          </div>
        </section>
        )}

        {/* Segment + evidence */}
        {show('mix') && (
        <section className={card}>
          <h2 className={h2}>Where the pipeline sits</h2>
          <p className={`${muted} mt-1`}>{generic ? 'Stage mix and evidence confidence (share of rubric weight with known scores: 70+ high, 40+ medium).' : 'Segment mix and evidence quality across the screen.'}</p>
          <div className="mt-5">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE3]" role="img" aria-label={segments.map(([n, c]) => `${n}: ${c}`).join(', ')}>
              <Grow className="flex h-full w-full">
                {segments.map(([n, c]) => (<div key={n} className="h-full" style={{ width: `${(c / Math.max(1, ranked.length)) * 100}%`, background: segTone(n) }} />))}
              </Grow>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs">
              {segments.map(([n, c]) => (
                <li key={n} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#111318]"><span className="h-2 w-2 rounded-full" style={{ background: segTone(n) }} />{n}</span>
                  <span className="font-mono tabular-nums text-[#3F3F46]">{c}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">Evidence quality</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['High', 'Medium', 'Low'] as const).map((e) => {
                const n = ranked.filter((r) => r.s.evidence === e).length;
                return (
                  <div key={e} className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] px-3 py-2">
                    <div className="font-display text-xl font-semibold tabular-nums" style={{ color: T.primary }}><CountUp value={n} /></div>
                    <div className="text-[10.5px] text-[#71717A]">{e}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
        )}
      </div>

      {generic?.fit && generic.fit.dims.length > 0 && (
        <section className={card}>
          <h2 className={h2}>Fit with the Sauce mandate</h2>
          <p className={`${muted} mt-1`}>How {generic.industry} scores against each Sauce dimension{generic.quality !== undefined ? `. Research quality ${generic.quality}/100.` : '.'}</p>
          <div className="mt-4 grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
            {generic.fit.dims.map((d, i) => (
              <div key={d.label}>
                <div className="flex justify-between text-xs"><span className="font-medium text-[#111318] truncate pr-2">{d.label}</span><span className="font-mono tabular-nums text-[#3F3F46]">{d.score}</span></div>
                <div className="mt-1.5 h-2 rounded-full bg-[#ECEAE3] overflow-hidden"><Grow delay={i * 60} className="h-full"><div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(100, d.score))}%`, background: d.score >= 60 ? T.primary : T.accent }} /></Grow></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Leaderboard */}
      {show('board') && (
        <section className={card}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={h2}>Screen leaderboard</h2>
            <p className={`${muted} mt-1`}>{generic ? 'Centre score from the research engine (known criteria only).' : 'Weighted score on your criteria weights. Re-weight in the 21-startup screen and this re-ranks.'}</p>
          </div>
          <button type="button" onClick={() => go(generic ? 'gen-companies' : 'pipeline')} className="no-print inline-flex items-center gap-1 text-xs font-semibold" style={{ color: T.primary }}>
            Open full screen <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <ol className="mt-4 divide-y divide-[#EFECE4]">
          {ranked.slice(0, prefs.topN).map((r, i) => (
            <li key={r.s.id} className="relative">
              <button type="button" onClick={() => go(generic ? 'gen-companies' : 'pipeline')} className="group w-full grid pr-9 grid-cols-[1.5rem_minmax(0,9rem)_1fr_3.5rem] sm:grid-cols-[1.5rem_minmax(0,11rem)_1fr_6rem_3.5rem] items-center gap-3 py-2.5 text-left hover:bg-[#FAF9F6] transition rounded-md px-1">
                <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">{i + 1}</span>
                <span className="truncate text-[13px] font-semibold text-[#111318]">{r.s.name}</span>
                <span className="h-2 rounded-full bg-[#ECEAE3] overflow-hidden">
                  <Grow delay={i * 70} className="h-full">
                    <span className="block h-full rounded-full" style={{ width: `${r.score}%`, background: segTone(r.s.segment) }} />
                  </Grow>
                </span>
                <span className="hidden sm:block text-[10.5px] font-mono text-[#71717A] truncate">{r.s.evidence} evidence</span>
                <span className="text-right font-mono text-[13px] font-semibold tabular-nums" style={{ color: T.primary }}>{r.score.toFixed(1)}</span>
              </button>
              <button type="button" onClick={() => toggleWatch(r.s.id)} aria-pressed={prefs.watch.includes(r.s.id)} aria-label={`${prefs.watch.includes(r.s.id) ? 'Stop watching' : 'Watch'} ${r.s.name}`} className="no-print absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-[#A1A1AA] hover:text-[#111318] transition">
                <Star className={`h-4 w-4 ${prefs.watch.includes(r.s.id) ? 'fill-current' : ''}`} style={prefs.watch.includes(r.s.id) ? { color: T.accent } : undefined} />
              </button>
            </li>
          ))}
        </ol>
      </section>
        )}

      {/* Sector coverage */}
      {show('coverage') && (
        <section className={card}>
        <h2 className={h2}>Sector coverage</h2>
        <p className={`${muted} mt-1`}>Toys is the full researched thesis. Every other sector runs the research engine with Sauce’s filters and lands on this same dashboard.</p>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {sectors.map((s) => (
            <button key={s.name} type="button" onClick={() => openSector(s.name)} className="group text-left rounded-xl border border-[#E6E4DE] bg-white p-3.5 hover:border-[#CFCBC0] hover:bg-[#FAF9F6] transition">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#111318]">{s.name}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#A1A1AA] opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10.5px] text-[#52525B]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.curated || s.status === 'Thesis generated' ? '#157363' : '#B4AEA3' }} />
                {s.status}
              </div>
            </button>
          ))}
        </div>
      </section>
        )}
    </div>
  );
}
