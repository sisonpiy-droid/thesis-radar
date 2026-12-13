'use client';

// Small chart pieces for the Sauce dashboards. Plain SVG/CSS: bars grow in on mount, and do not move if the user prefers reduced motion.
import React, { useEffect, useState } from 'react';
import { Calculator } from 'lucide-react';

export const PLUM = '#2B0D2C';
export const ORANGE = '#D93A0F';
export const GREEN = '#233E39';
export const SAND = '#ECEAE3';
export const GOLD = '#C9922A';

export function useGrow(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setOn(true); return; }
    const id = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return on;
}

export interface Where { page?: number; slide?: number; label?: string }

export function Tile({ title, claim, where, onMath, onPage, children, wide }: {
  title: string; claim: string; where?: Where; onMath?: () => void; onPage?: (page: number, mode: '22p' | '13s') => void; children: React.ReactNode; wide?: boolean;
}) {
  return (
    <section className={`rounded-2xl border border-[#E5E2DC] bg-white p-4 flex flex-col transition duration-200 motion-safe:hover:-translate-y-0.5 hover:border-[#C9C2B3] hover:shadow-[0_10px_24px_-14px_rgba(43,13,44,0.35)] ${wide ? 'lg:col-span-2' : ''}`}>
      <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">{title}</div>
      <h3 className="mt-1 font-display text-[15px] leading-snug font-semibold text-[#111318]">{claim}</h3>
      <div className="mt-3 flex-1">{children}</div>
      {(where || onMath) && (
        <div className="mt-3 pt-2.5 border-t border-[#EFECE6] flex flex-wrap items-center gap-1.5 text-[10.5px]">
          {where?.page && (
            <button type="button" onClick={() => onPage?.(where.page!, '22p')} className="rounded bg-[#233E39]/10 px-2 py-0.5 font-mono font-semibold text-[#233E39] hover:bg-[#233E39] hover:text-white transition">
              Thesis p.{where.page}
            </button>
          )}
          {where?.slide && (
            <button type="button" onClick={() => onPage?.(where.slide!, '13s')} className="rounded bg-[#5F1138]/10 px-2 py-0.5 font-mono font-semibold text-[#5F1138] hover:bg-[#5F1138] hover:text-white transition">
              Slide {where.slide}
            </button>
          )}
          {where?.label && <span className="text-[#52525B]">{where.label}</span>}
          {onMath && (
            <button type="button" onClick={onMath} className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[#111318] px-2.5 py-1 font-semibold text-white hover:bg-[#2B0D2C] transition">
              <Calculator className="h-3 w-3" /> Show the math
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export interface Datum { label: string; value: number; text?: string; tone?: string; sub?: string }

export function Columns({ data, height = 150, unit = '' }: { data: Datum[]; height?: number; unit?: string }) {
  const on = useGrow();
  const max = Math.max(...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2.5" style={{ height: height + 34 }}>
      {data.map((d, i) => (
        <div key={d.label} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full">
          <span className="font-mono text-[11px] font-semibold text-[#111318] tabular-nums mb-1">{d.text ?? `${d.value.toLocaleString('en-IN')}${unit}`}</span>
          <div
            className="w-full rounded-t-md motion-reduce:transition-none transition-[height] duration-700 ease-out"
            style={{ height: on ? Math.max(3, (d.value / max) * height) : 0, background: d.tone ?? PLUM, transitionDelay: `${i * 60}ms` }}
          />
          <span className="mt-1.5 text-[10.5px] leading-tight text-center text-[#3F3F46]">{d.label}{d.sub && <span className="block text-[#71717A]">{d.sub}</span>}</span>
        </div>
      ))}
    </div>
  );
}

export function HBars({ data, max, unit = '' }: { data: Datum[]; max?: number; unit?: string }) {
  const on = useGrow();
  const top = max ?? Math.max(...data.map((d) => d.value));
  return (
    <div className="space-y-2.5">
      {data.map((d, i) => (
        <div key={d.label} className="text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-[#111318] font-medium">{d.label}{d.sub && <span className="text-[#71717A] font-normal"> · {d.sub}</span>}</span>
            <span className="font-mono tabular-nums text-[#3F3F46]">{d.text ?? `${d.value.toLocaleString('en-IN')}${unit}`}</span>
          </div>
          <div className="h-2.5 rounded-full bg-[#ECEAE3] mt-1 overflow-hidden">
            <div
              className="h-2.5 rounded-full motion-reduce:transition-none transition-[width] duration-700 ease-out"
              style={{ width: on ? `${Math.max(1.5, (d.value / top) * 100)}%` : 0, background: d.tone ?? PLUM, transitionDelay: `${i * 70}ms` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Two bars per row, e.g. China landed vs India ex-factory. */
export function PairBars({ rows, aLabel, bLabel, aTone = '#A1A1AA', bTone = ORANGE }: { rows: Array<{ label: string; a: number; b: number; note: string }>; aLabel: string; bLabel: string; aTone?: string; bTone?: string }) {
  const on = useGrow();
  const max = Math.max(...rows.map((r) => Math.max(r.a, r.b)));
  return (
    <div>
      <div className="flex gap-4 text-[10.5px] text-[#52525B] mb-2">
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: aTone }} />{aLabel}</span>
        <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: bTone }} />{bLabel}</span>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[7.5rem_1fr_3.2rem] items-center gap-2 text-xs">
            <span className="text-[#111318] font-medium leading-tight">{r.label}</span>
            <div className="space-y-1">
              {[{ v: r.a, c: aTone }, { v: r.b, c: bTone }].map((x, i) => (
                <div key={i} className="h-2 rounded-full bg-[#F3F1EB] overflow-hidden">
                  <div className="h-2 rounded-full motion-reduce:transition-none transition-[width] duration-700 ease-out" style={{ width: on ? `${(x.v / max) * 100}%` : 0, background: x.c }} />
                </div>
              ))}
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#0E6B3A] text-right">{r.note}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Stacked({ parts }: { parts: Array<{ label: string; pct: number; tone: string; sub: string }> }) {
  const on = useGrow();
  return (
    <div>
      <div className="flex h-9 rounded-lg overflow-hidden">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center justify-center text-[11px] font-mono font-semibold text-white motion-reduce:transition-none transition-[width] duration-700 ease-out" style={{ width: on ? `${p.pct}%` : 0, background: p.tone }}>
            {p.pct}%
          </div>
        ))}
      </div>
      <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
        {parts.map((p) => (
          <div key={p.label} className="text-[11px] leading-tight">
            <span className="inline-block h-2 w-2 rounded-sm mr-1.5" style={{ background: p.tone }} />
            <strong className="text-[#111318]">{p.label}</strong> <span className="text-[#52525B]">{p.sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Heat({ cols, rows }: { cols: string[]; rows: Array<{ label: string; vals: number[] }> }) {
  const tone = (v: number) => (v < 1 ? '#F6D5CB' : v < 1.5 ? '#F7E7C6' : v < 2.5 ? '#D8EAD0' : '#9FCF9B');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-separate border-spacing-1">
        <thead><tr><th />{cols.map((c) => <th key={c} className="font-mono text-[10px] text-[#52525B] font-semibold">{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label}>
              <th className="text-left text-[10.5px] font-semibold text-[#111318] pr-1 whitespace-nowrap">{r.label}</th>
              {r.vals.map((v, i) => <td key={i} className="rounded-md text-center font-mono font-semibold py-2 text-[#111318]" style={{ background: tone(v) }}>{v.toFixed(2)}×</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1.5 text-[10.5px] text-[#52525B]">Red: loses money · Green: clears the 2.5× bar</p>
    </div>
  );
}

export function Funnel({ steps }: { steps: Array<{ label: string; n: number }> }) {
  const on = useGrow();
  const max = steps[0].n;
  return (
    <div className="space-y-1.5">
      {steps.map((s, i) => (
        <div key={s.label} className="flex items-center gap-2">
          <div className="h-8 rounded-md flex items-center px-2.5 font-mono text-sm font-bold text-white motion-reduce:transition-none transition-[width] duration-700 ease-out" style={{ width: on ? `${Math.max(14, (s.n / max) * 100)}%` : '14%', background: i === steps.length - 1 ? ORANGE : PLUM, opacity: 1 - i * 0.12 }}>{s.n}</div>
          <span className="text-[11px] text-[#3F3F46] leading-tight">{s.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Kpi({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-[#E5E2DC] bg-white px-3.5 py-3 transition duration-200 hover:border-[#C9C2B3]">
      <div className="font-mono text-[19px] leading-none font-bold text-[#111318] tabular-nums whitespace-nowrap">{value}</div>
      <div className="mt-1.5 text-[11.5px] font-medium text-[#3F3F46] leading-tight">{label}</div>
      {sub && <div className="text-[10.5px] text-[#71717A] mt-0.5">{sub}</div>}
    </div>
  );
}
