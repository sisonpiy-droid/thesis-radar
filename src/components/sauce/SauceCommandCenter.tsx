'use client';

// Sauce VC: workspace boot sequence + Command Center (the first screen a partner sees).
// Every number is computed from the Sauce mandate, the 21-startup screen and the analyst's own weights.
// No invented figures: thresholds shown in the funnel are labelled as view filters.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Circle } from 'lucide-react';
import { animateNumberCounter, prefersReducedMotion } from '@/lib/gsap';
import { SAUCE_MANDATE, SCREEN_CRITERIA, defaultWeights, weightedScore, type CriterionKey } from '@/lib/radar/sauce/lens';
import { TOY_STARTUPS, type Segment } from '@/lib/radar/sauce/toysCase';
import type { SauceWorkspace } from '@/lib/radar/sauce/workspace';
import { SauceBrandMark } from './SauceBrandMark';
import { card, h2, muted } from './SauceTools';

const PLUM = '#2B0D2C';
const ORANGE = '#D93A0F';
const SEG_TONE: Record<Segment, string> = {
  'STEM / learning': '#2B0D2C',
  'Artisanal / heritage': '#D93A0F',
  'Mass-market': '#A1A1AA',
};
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

/* ----------------------------- Command Center ------------------------------ */

export function SauceCommandCenter({
  workspace,
  go,
  sectors,
  openSector,
}: {
  workspace: SauceWorkspace;
  go: (tab: string) => void;
  sectors: Array<{ name: string; status: string; curated: boolean }>;
  openSector: (name: string) => void;
}) {
  const weights = (workspace.weights as Record<CriterionKey, number> | undefined) ?? defaultWeights();

  const ranked = useMemo(
    () => TOY_STARTUPS.map((s) => ({ s, score: weightedScore(s.scores, weights) })).sort((a, b) => b.score - a.score),
    [weights]
  );

  const funnel = useMemo(() => {
    const all = TOY_STARTUPS.length;
    const underCap = ranked.filter((r) => r.s.underCap === 'confirmed' || r.s.underCap === 'yes-inferred');
    const proven = underCap.filter((r) => EVIDENCE_RANK[r.s.evidence] >= 2);
    const strong = proven.filter((r) => r.score >= SCORE_BAR);
    return [
      { label: 'Screened', value: all, note: 'Kids’ play and toys, India' },
      { label: 'Under ₹100 cr cap', value: underCap.length, note: 'confirmed or inferred from filings' },
      { label: 'Medium+ evidence', value: proven.length, note: 'beyond a funding announcement' },
      { label: `Screen score ≥ ${SCORE_BAR}`, value: strong.length, note: 'view filter on your weights' },
    ];
  }, [ranked]);

  const segments = useMemo(() => {
    const m = new Map<Segment, number>();
    TOY_STARTUPS.forEach((s) => m.set(s.segment, (m.get(s.segment) ?? 0) + 1));
    return [...m.entries()];
  }, []);

  const played = Object.keys(workspace.play ?? {}).length;
  const top = ranked[0];
  const root = useRef<HTMLDivElement | null>(null);

  return (
    <div ref={root} className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3">
        {[
          { label: 'Startups screened', node: <CountUp value={TOY_STARTUPS.length} />, sub: `${segments.length} segments` },
          { label: 'Under valuation cap', node: <CountUp value={funnel[1].value} />, sub: `of ${funnel[0].value}, cap ₹${SAUCE_MANDATE.valuationCapCr} cr` },
          { label: 'Top screen score', node: <CountUp value={top.score} decimals={1} />, sub: top.s.name },
          { label: 'PLAY scorecards filed', node: <CountUp value={played} />, sub: played ? 'saved in this workspace' : 'none yet: start from the leaderboard' },
        ].map((k) => (
          <div key={k.label} className={`${card} !p-4`}>
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">{k.label}</div>
            <div className="mt-2 font-display text-[34px] leading-none font-semibold tabular-nums" style={{ color: PLUM }}>{k.node}</div>
            <div className="mt-2 text-[11px] text-[#52525B] line-clamp-2">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_1fr]">
        {/* Funnel */}
        <section className={card}>
          <h2 className={h2}>Deal funnel</h2>
          <p className={`${muted} mt-1`}>How the screen narrows under the Sauce mandate. Counts are computed from the 21-startup screen.</p>
          <div className="mt-5 space-y-4">
            {funnel.map((f, i) => (
              <div key={f.label}>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#111318]">{f.label}</span>
                  <span className="font-mono tabular-nums text-[#3F3F46]">{f.value}</span>
                </div>
                <div className="mt-1.5 h-7 rounded-md bg-[#F1EFE9] overflow-hidden">
                  <Grow delay={i * 110} className="h-full">
                    <div className="h-full rounded-md" style={{ width: `${(f.value / funnel[0].value) * 100}%`, background: `linear-gradient(90deg, ${PLUM}, ${i === funnel.length - 1 ? ORANGE : '#5B2160'})`, opacity: 1 - i * 0.12 }} />
                  </Grow>
                </div>
                <div className="mt-1 text-[10.5px] text-[#71717A]">{f.note}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Segment + evidence */}
        <section className={card}>
          <h2 className={h2}>Where the pipeline sits</h2>
          <p className={`${muted} mt-1`}>Segment mix and evidence quality across the screen.</p>
          <div className="mt-5">
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#ECEAE3]" role="img" aria-label={segments.map(([n, c]) => `${n}: ${c}`).join(', ')}>
              <Grow className="flex h-full w-full">
                {segments.map(([n, c]) => (<div key={n} className="h-full" style={{ width: `${(c / TOY_STARTUPS.length) * 100}%`, background: SEG_TONE[n] }} />))}
              </Grow>
            </div>
            <ul className="mt-3 space-y-1.5 text-xs">
              {segments.map(([n, c]) => (
                <li key={n} className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#111318]"><span className="h-2 w-2 rounded-full" style={{ background: SEG_TONE[n] }} />{n}</span>
                  <span className="font-mono tabular-nums text-[#3F3F46]">{c}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-6">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">Evidence quality</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(['High', 'Medium', 'Low'] as const).map((e) => {
                const n = TOY_STARTUPS.filter((s) => s.evidence === e).length;
                return (
                  <div key={e} className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] px-3 py-2">
                    <div className="font-display text-xl font-semibold tabular-nums" style={{ color: PLUM }}><CountUp value={n} /></div>
                    <div className="text-[10.5px] text-[#71717A]">{e}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Leaderboard */}
      <section className={card}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className={h2}>Screen leaderboard</h2>
            <p className={`${muted} mt-1`}>Weighted score on your criteria weights. Re-weight in the 21-startup screen and this re-ranks.</p>
          </div>
          <button type="button" onClick={() => go('pipeline')} className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: PLUM }}>
            Open full screen <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <ol className="mt-4 divide-y divide-[#EFECE4]">
          {ranked.slice(0, 8).map((r, i) => (
            <li key={r.s.id}>
              <button type="button" onClick={() => go('pipeline')} className="group w-full grid grid-cols-[1.5rem_minmax(0,9rem)_1fr_3.5rem] sm:grid-cols-[1.5rem_minmax(0,11rem)_1fr_6rem_3.5rem] items-center gap-3 py-2.5 text-left hover:bg-[#FAF9F6] transition rounded-md px-1">
                <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums">{i + 1}</span>
                <span className="truncate text-[13px] font-semibold text-[#111318]">{r.s.name}</span>
                <span className="h-2 rounded-full bg-[#ECEAE3] overflow-hidden">
                  <Grow delay={i * 70} className="h-full">
                    <span className="block h-full rounded-full" style={{ width: `${r.score}%`, background: SEG_TONE[r.s.segment] }} />
                  </Grow>
                </span>
                <span className="hidden sm:block text-[10.5px] font-mono text-[#71717A] truncate">{r.s.evidence} evidence</span>
                <span className="text-right font-mono text-[13px] font-semibold tabular-nums" style={{ color: PLUM }}>{r.score.toFixed(1)}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>

      {/* Sector coverage */}
      <section className={card}>
        <h2 className={h2}>Sector coverage</h2>
        <p className={`${muted} mt-1`}>Toys is the full researched thesis. The other focus areas run the research engine with Sauce’s filters.</p>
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
    </div>
  );
}
