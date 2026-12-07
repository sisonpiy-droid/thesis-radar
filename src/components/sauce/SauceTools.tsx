'use client';

// Interactive Sauce tools that work for any industry: headroom, path to Rs 500 cr, repeat economics,
// returns, PLAY scorecard and kill criteria. Inputs are the analyst's own; defaults are the thesis's labelled illustrations.

import React, { useRef, useState } from 'react';
import {
  PLAY_TESTS, SAUCE_MANDATE, killFlags, ltvToCac, playResult, projectMarketCr, requiredCagrPct, returnsModel, shareNeededPct,
  type KillInputs, type PlayGates, type PlayKey, type PlayScores,
} from '@/lib/radar/sauce/lens';
import { MARKET } from '@/lib/radar/sauce/toysCase';
import type { SauceWorkspace } from '@/lib/radar/sauce/workspace';

export const card =
  'bg-white border border-[#E6E4DE] rounded-xl p-5 sm:p-6 shadow-[0_1px_2px_rgba(17,19,24,0.03)]';
export const h2 = 'font-display text-[15px] font-semibold tracking-tight text-[#111318]';
export const muted = 'text-xs text-[#52525B] leading-relaxed';
const field =
  'w-full rounded-lg border border-[#E2DFD7] bg-white px-2.5 py-2 text-xs text-[#111318] focus:outline-none focus:border-[#2B0D2C] transition';

export function Num({ label, value, onChange, step = 1, min, max, suffix }: {
  label: string; value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; suffix?: string;
}) {
  return (
    <label className="block text-xs text-[#52525B]">
      {label}
      <div className="mt-1 flex items-center gap-1.5">
        <input type="number" className={field} value={Number.isFinite(value) ? value : ''} step={step} min={min} max={max}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
        {suffix && <span className="shrink-0 font-mono text-[11px] text-[#71717A]">{suffix}</span>}
      </div>
    </label>
  );
}
export function Slider({ label, value, onChange, min, max, step = 1, suffix = '' }: {
  label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number; suffix?: string;
}) {
  return (
    <label className="block text-xs text-[#52525B]">
      <span className="flex justify-between gap-2">
        <span>{label}</span>
        <strong className="text-[#111318] font-mono tabular-nums">{value}{suffix}</strong>
      </span>
      <input type="range" className="w-full mt-1.5 accent-[#2B0D2C] cursor-pointer" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-[#E6E4DE] bg-[#FAF9F6] p-3.5">
      <div className="font-mono text-lg font-semibold text-[#111318] tabular-nums">{value}</div>
      <div className="text-xs text-[#52525B] mt-0.5">{label}</div>
      {sub && <div className="text-[11px] text-[#71717A] mt-0.5">{sub}</div>}
    </div>
  );
}
export function TagPill({ tag }: { tag: string }) {
  const c =
    tag === 'official'
      ? 'border-[#0F766E]/30 bg-[#0F766E]/[0.08] text-[#0F766E]'
      : tag === 'reported'
        ? 'border-[#E2DFD7] bg-[#F4F2EC] text-[#3F3F46]'
        : 'border-[#B45309]/30 bg-[#B45309]/[0.08] text-[#B45309]';
  return <span className={`inline-block rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wide ${c}`}>{tag}</span>;
}

/* ------------------------------ Headroom ------------------------------ */
export function HeadroomPanel() {
  const [base, setBase] = useState<number>(MARKET.baseCr);
  const [g, setG] = useState<number>(MARKET.growthPct);
  const [yrs, setYrs] = useState<number>(MARKET.endYear - MARKET.baseYear);
  const [target, setTarget] = useState<number>(SAUCE_MANDATE.revenueBarCr);
  const end = projectMarketCr(base, g, yrs);
  const share = shareNeededPct(target, end);
  const adj = shareNeededPct(target, end * 0.5);
  return (
    <section className={card}>
      <h2 className={h2}>Headroom calculator</h2>
      <p className={`${muted} mt-1`}>Move the growth rate and horizon. A brand needs a low-single-digit share; Sauce reports no brand holds more than about 5% today.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Num label="Market today (Rs cr)" value={base} onChange={setBase} step={500} min={1} />
        <Num label="Revenue target (Rs cr)" value={target} onChange={setTarget} step={50} min={1} />
        <Slider label="Market growth a year" value={g} onChange={setG} min={0} max={25} step={0.5} suffix="%" />
        <Slider label="Years" value={yrs} onChange={setYrs} min={1} max={12} />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat label={`Market in ${yrs} years`} value={`Rs ${end.toLocaleString('en-IN')} cr`} />
        <Stat label="Share needed" value={`${share}%`} sub={share <= 5 ? 'Under the 5% ceiling' : 'Above the 5% ceiling'} />
        <Stat label="Share if the retailer keeps half" value={`${adj}%`} sub="Adjusted for retailer margin" />
      </div>
    </section>
  );
}

/* --------------------------- Path + repeat + returns --------------------------- */
export function ReturnsPanel() {
  const [cheque, setCheque] = useState(5);
  const [post, setPost] = useState(60);
  const [dil, setDil] = useState(40);
  const [exitRev, setExitRev] = useState(500);
  const [mult, setMult] = useState(1.5);
  const [cur, setCur] = useState(52.7);
  const [yrs, setYrs] = useState(8);
  const [aov, setAov] = useState(900);
  const [contrib, setContrib] = useState(40);
  const [cac, setCac] = useState(500);
  const [orders, setOrders] = useState(3);
  const r = returnsModel({ chequeCr: cheque, postMoneyCr: post, dilutionPct: dil, exitRevenueCr: exitRev, exitMultiple: mult });
  const cagr = requiredCagrPct(cur, SAUCE_MANDATE.revenueBarCr, yrs);
  const ltv = ltvToCac(aov, contrib, orders, cac);
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>What a cheque returns</h2>
        <p className={`${muted} mt-1`}>Illustrative, not a forecast. Defaults are the thesis's own: Rs 5 cr at Rs 60 cr post-money, diluted 40% before exit, exit at 1.4-1.9x sales.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Num label="Cheque (Rs cr)" value={cheque} onChange={setCheque} step={0.5} min={0} />
          <Num label="Post-money (Rs cr)" value={post} onChange={setPost} step={5} min={1} />
          <Slider label="Dilution before exit" value={dil} onChange={setDil} min={0} max={80} suffix="%" />
          <Num label="Revenue at exit (Rs cr)" value={exitRev} onChange={setExitRev} step={50} min={0} />
          <Slider label="Exit multiple (EV / sales)" value={mult} onChange={setMult} min={0.5} max={4} step={0.1} suffix="x" />
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat label="Entry stake" value={`${r.entryPct}%`} />
          <Stat label="Stake at exit" value={`${r.exitPct}%`} />
          <Stat label="Exit value" value={`Rs ${r.exitValueCr.toLocaleString('en-IN')} cr`} />
          <Stat label="Proceeds" value={`Rs ${r.proceedsCr.toLocaleString('en-IN')} cr`} />
          <Stat label="Multiple on cheque" value={`${r.moic}x`} />
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-[#3F4542]"><th className="py-1">Revenue at exit</th>{[1.4, 1.5, 1.9].map((m) => <th key={m}>{m}x sales</th>)}</tr></thead>
            <tbody>
              {[250, 500, 1000].map((rev) => (
                <tr key={rev} className="border-t border-[#B8C2BD]">
                  <td className="py-1.5 font-mono">Rs {rev} cr</td>
                  {[1.4, 1.5, 1.9].map((m) => <td key={m} className="font-mono">{returnsModel({ chequeCr: cheque, postMoneyCr: post, dilutionPct: dil, exitRevenueCr: rev, exitMultiple: m }).moic}x</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={card}>
        <h2 className={h2}>Growth needed to reach Rs 500 cr</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Num label="Revenue today (Rs cr)" value={cur} onChange={setCur} step={1} min={0.1} />
          <Slider label="Years to get there" value={yrs} onChange={setYrs} min={4} max={10} />
          <Stat label="Growth needed a year" value={`${cagr}%`} sub={cagr > 80 ? 'Beyond what Sauce has seen' : cagr > 50 ? 'Demanding; needs fast repeat' : 'Within Sauce portfolio range'} />
        </div>
        <p className={`${muted} mt-2`}>Reference points in the thesis: Smartivity at Rs 52.7 cr needs about 33% a year for 8 years; smaller brands need 50-80%.</p>
      </section>

      <section className={card}>
        <h2 className={h2}>Why repeat is the lever</h2>
        <p className={`${muted} mt-1`}>LTV:CAC = order value x contribution margin x orders per customer / acquisition cost. Illustrative model, not data.</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Num label="Order value (Rs)" value={aov} onChange={setAov} step={50} min={1} />
          <Slider label="Contribution margin" value={contrib} onChange={setContrib} min={5} max={70} suffix="%" />
          <Num label="Acquisition cost (Rs)" value={cac} onChange={setCac} step={50} min={1} />
          <Slider label="Orders per customer" value={orders} onChange={setOrders} min={1} max={6} />
        </div>
        <div className="mt-4 space-y-1.5" aria-label="LTV to CAC by orders per customer">
          {[1, 2, 3, 4, 5].map((o) => {
            const v = ltvToCac(aov, contrib, o, cac);
            return (
              <div key={o} className="flex items-center gap-2 text-xs">
                <span className="w-24 text-[#3F4542]">{o} order{o > 1 ? 's' : ''}</span>
                <div className="h-3 flex-1 bg-[#E4EAE7]"><div className={`h-3 ${v >= 3 ? 'bg-[#17694A]' : v >= 1 ? 'bg-[#8A5A12]' : 'bg-[#B3261E]'}`} style={{ width: `${Math.min(100, (v / 4) * 100)}%` }} /></div>
                <span className="w-12 font-mono text-right">{v}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-[#14171A]">At {orders} order{orders > 1 ? 's' : ''}, LTV:CAC is <strong>{ltv}</strong>. A common bar is 3.</p>
      </section>
    </div>
  );
}

/* ------------------------------ Shared selector ------------------------------ */
function CompanyPicker({ companies, value, onChange }: { companies: string[]; value: string; onChange: (s: string) => void }) {
  const [draft, setDraft] = useState('');
  const list = value && !companies.includes(value) ? [value, ...companies] : companies;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-xs text-[#3F4542]">Company
        <select className={`${field} mt-1 min-w-[14rem]`} value={value} onChange={(e) => onChange(e.target.value)}>
          {list.map((c) => <option key={c}>{c}</option>)}
        </select>
      </label>
      <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); const d = draft.trim(); if (d && /^[A-Za-z0-9 _.:'&-]{1,80}$/.test(d)) { onChange(d); setDraft(''); } }}>
        <label className="text-xs text-[#3F4542]">Add another<input className={`${field} mt-1`} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Company name" /></label>
        <button className="border border-[#14171A] px-3 py-2 text-xs font-semibold hover:bg-[#14171A] hover:text-white" type="submit">Add</button>
      </form>
    </div>
  );
}

type SaveFn = (body: Record<string, unknown>) => Promise<boolean>;

/* ------------------------------ PLAY scorecard ------------------------------ */
export function PlayPanel({ companies, workspace, save, canSave }: { companies: string[]; workspace: SauceWorkspace; save: SaveFn; canSave: boolean }) {
  const [company, setCompany] = useState(companies[0] ?? '');
  const [local, setLocal] = useState<Record<string, { scores: PlayScores; gates: PlayGates }>>({});
  const latest = useRef(local);
  const entry = local[company] ?? workspace.play[company] ?? { scores: {}, gates: {} };
  const res = playResult(entry.scores, entry.gates);
  // Build on the newest entry, not the last render, so two quick answers never overwrite each other.
  const commit = (change: (e: { scores: PlayScores; gates: PlayGates }) => { scores: PlayScores; gates: PlayGates }) => {
    const base = latest.current[company] ?? workspace.play[company] ?? { scores: {}, gates: {} };
    const next = change(base);
    latest.current = { ...latest.current, [company]: next };
    setLocal(latest.current);
    if (canSave) void save({ action: 'set_play', company, scores: next.scores, gates: next.gates });
  };
  const tone = res.verdict === 'advance' ? 'border-[#17694A] text-[#17694A]' : res.verdict === 'diligence' ? 'border-[#8A5A12] text-[#8A5A12]' : res.verdict === 'watchlist' ? 'border-[#B3261E] text-[#B3261E]' : 'border-[#3F4542] text-[#3F4542]';
  return (
    <section className={card}>
      <h2 className={h2}>PLAY scorecard</h2>
      <p className={`${muted} mt-1`}>Six questions, scored 0 to 2 on evidence you have found. 9-12 advances to term-sheet diligence, 6-8 is diligence with a verification plan, under 6 is watchlist. Two gates must also pass. Nothing is pre-scored: scores are yours.</p>
      <div className="mt-4"><CompanyPicker companies={companies} value={company} onChange={setCompany} /></div>
      <div className="mt-4 divide-y divide-[#B8C2BD]">
        {PLAY_TESTS.map((t) => (
          <fieldset key={t.key} className="py-3 grid gap-2 md:grid-cols-[1fr_auto] items-start">
            <legend className="sr-only">{t.label}</legend>
            <div><div className="text-sm text-[#14171A] font-semibold">{t.label}</div><div className="text-xs text-[#3F4542]">{t.question} Evidence: {t.evidence}.</div></div>
            <div className="flex flex-wrap gap-1.5">
              {([0, 1, 2] as const).map((n) => (
                <button key={n} type="button" aria-pressed={entry.scores[t.key as PlayKey] === n}
                  title={n === 0 ? t.zero : n === 1 ? t.one : t.two}
                  onClick={() => commit((e) => ({ scores: { ...e.scores, [t.key]: n }, gates: e.gates }))}
                  className={`px-2.5 py-1.5 text-xs border ${entry.scores[t.key as PlayKey] === n ? 'bg-[#14171A] text-white border-[#14171A]' : 'border-[#B8C2BD] hover:border-[#14171A]'}`}>
                  {n} · {n === 0 ? t.zero : n === 1 ? t.one : t.two}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-6 text-xs">
        {([['marginAndPayback', 'Gross margin above 50% and payback inside 12 months'], ['mostlyIndia', 'Most revenue from India']] as const).map(([k, label]) => (
          <div key={k} className="flex items-center gap-2"><span>{label}:</span>
            {[['Yes', true], ['No', false]].map(([txt, v]) => (
              <button key={String(txt)} type="button" aria-pressed={entry.gates[k] === v} onClick={() => commit((e) => ({ scores: e.scores, gates: { ...e.gates, [k]: v as boolean } }))}
                className={`px-2.5 py-1 border ${entry.gates[k] === v ? 'bg-[#14171A] text-white border-[#14171A]' : 'border-[#B8C2BD]'}`}>{txt}</button>
            ))}
          </div>
        ))}
      </div>
      <div className={`mt-4 border-t-2 p-3 ${tone}`} aria-live="polite">
        <div className="text-xs font-semibold uppercase tracking-wide">{res.verdict}</div>
        <div className="text-sm text-[#14171A] mt-0.5"><span className="font-mono font-bold">{res.total}/12</span> · {res.note}</div>
      </div>
      {!canSave && <p className={`${muted} mt-2`}>Sign in as an analyst to keep these scores.</p>}
    </section>
  );
}

/* ------------------------------ Kill criteria ------------------------------ */
export function KillPanel({ companies, workspace, save, canSave }: { companies: string[]; workspace: SauceWorkspace; save: SaveFn; canSave: boolean }) {
  const [company, setCompany] = useState(companies[0] ?? '');
  const [local, setLocal] = useState<Record<string, KillInputs>>({});
  const latest = useRef(local);
  const inp = local[company] ?? workspace.kill[company] ?? {};
  const flags = killFlags(inp);
  const commit = (patch: Partial<KillInputs>) => {
    const next = { ...(latest.current[company] ?? workspace.kill[company] ?? {}), ...patch };
    latest.current = { ...latest.current, [company]: next };
    setLocal(latest.current);
    if (canSave) void save({ action: 'set_kill', company, inputs: next });
  };
  const n = (k: keyof KillInputs, label: string, step = 1) => (
    <Num label={label} value={(inp[k] as number | undefined) ?? NaN} step={step}
      onChange={(v) => commit({ [k]: Number.isNaN(v) ? undefined : v })} />
  );
  const yn = (k: 'mostlyTrading' | 'repeatProven', label: string) => (
    <div className="text-xs text-[#3F4542]">{label}
      <div className="mt-1 flex gap-1.5">{[['Yes', true], ['No', false]].map(([t, v]) => (
        <button key={String(t)} type="button" aria-pressed={inp[k] === v} onClick={() => commit({ [k]: v as boolean })}
          className={`px-2.5 py-1.5 border ${inp[k] === v ? 'bg-[#14171A] text-white border-[#14171A]' : 'border-[#B8C2BD]'}`}>{t}</button>))}
      </div>
    </div>
  );
  const tripped = flags.filter((f) => f.state === 'tripped').length;
  const unknown = flags.filter((f) => f.state === 'unknown').length;
  return (
    <section className={card}>
      <h2 className={h2}>Kill criteria</h2>
      <p className={`${muted} mt-1`}>Any one of these, after about 100 customer conversations and a diligence data pull, means do not invest yet. Thresholds are the thesis's proposals for Sauce to adjust.</p>
      <div className="mt-4"><CompanyPicker companies={companies} value={company} onChange={setCompany} /></div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {n('recallPct', 'Unprompted recall, repeat buyers (%)')}
        {n('ordersPerCustomer12m', 'Orders per customer, 12 months', 0.1)}
        {n('paybackMonths', 'Contribution payback (months)')}
        {n('grossMarginPct', 'Gross margin (%)')}
        {n('valuationCr', 'Valuation (Rs cr)', 5)}
        {yn('repeatProven', 'Repeat proven in cohorts?')}
        {yn('mostlyTrading', 'Revenue mostly trading?')}
      </div>
      <ul className="mt-4 divide-y divide-[#B8C2BD]">
        {flags.map((f) => (
          <li key={f.id} className="py-2 flex items-start gap-3 text-xs">
            <span className={`mt-0.5 shrink-0 border px-1.5 py-0.5 uppercase ${f.state === 'tripped' ? 'border-[#B3261E] text-[#B3261E]' : f.state === 'clear' ? 'border-[#17694A] text-[#17694A]' : 'border-[#3F4542] text-[#3F4542]'}`}>{f.state}</span>
            <span><span className="text-[#14171A]">{f.label}</span><span className="text-[#3F4542]"> · {f.detail}</span></span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-[#14171A]" aria-live="polite">{tripped > 0 ? `${tripped} criterion tripped: do not invest yet.` : unknown > 0 ? `No criterion tripped, but ${unknown} still need data.` : 'No kill criterion tripped.'}</p>
    </section>
  );
}
