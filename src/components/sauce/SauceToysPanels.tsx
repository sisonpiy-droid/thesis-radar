'use client';

// The Sauce x Toys thesis, section by section, with the interactive parts live.
import React, { useEffect, useMemo, useState } from 'react';
import { SCREEN_CRITERIA, SAUCE_MANDATE, defaultWeights, weightedScore, type CriterionKey } from '@/lib/radar/sauce/lens';
import * as T from '@/lib/radar/sauce/toysCase';
import * as V from '@/lib/radar/sauce/toysV3';
import { card, h2, muted, Slider, Stat, TagPill } from './SauceTools';
import type { SauceWorkspace } from '@/lib/radar/sauce/workspace';

const th = 'py-1.5 pr-3 text-left font-semibold text-[#3F4542]';
const td = 'py-2 pr-3 align-top text-[#14171A]';

export function Overview({ go }: { go: (id: string) => void }) {
  const H = T.TOYS_HEADLINE;
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className="font-display text-xl font-bold text-[#14171A]">{H.title}</h2>
        <p className="mt-2 text-sm text-[#14171A] max-w-3xl"><strong>Thesis in one line.</strong> {H.oneLine}</p>
        <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {H.stats.map((s) => (
            <div key={s.label} className="border border-[#B8C2BD] bg-white/60 p-3">
              <dt className="font-mono text-lg font-bold text-[#14171A]">{s.value}</dt>
              <dd className="text-xs text-[#3F4542] mt-0.5">{s.label} <TagPill tag={s.tag} /></dd>
            </div>
          ))}
        </dl>
      </section>
      <section className={card}>
        <h2 className={h2}>What we recommend Sauce does</h2>
        <ol className="mt-3 divide-y divide-[#B8C2BD]">
          {H.recommend.map((r) => (
            <li key={r.step} className="py-3 grid gap-2 md:grid-cols-[6rem_1fr]"><strong className="text-[#14171A]">{r.step}</strong><span className="text-sm text-[#14171A]">{r.text}</span></li>
          ))}
        </ol>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <button className="underline" onClick={() => go('pipeline')}>See the 64-firm screen</button>
          <button className="underline" onClick={() => go('decide')}>Go to the first move</button>
          <button className="underline" onClick={() => go('market')}>Test the market headroom</button>
        </div>
      </section>
      <section className={card}>
        <h2 className={h2}>Ten priorities for a winning play (judgement)</h2>
        <ol className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-2 text-sm list-decimal pl-5 text-[#14171A]">
          {H.priorities.map((p) => <li key={p} className={p.includes('avoid') ? 'text-[#B3261E]' : ''}>{p}</li>)}
        </ol>
      </section>
    </div>
  );
}

export function Fit() {
  return (
    <section className={card}>
      <h2 className={h2}>Why this is a Sauce-shaped opportunity</h2>
      <p className={`${muted} mt-1`}>Toys are not yet a Sauce category: its public focus is food and beverage, personal care, apparel and lifestyle, and pet care. This is a white-space extension of a proven playbook. Source: Sauce website, f4.fund, Inc42 (May 2025), Entrepreneur India, partner posts.</p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-xs min-w-[44rem]">
          <thead><tr><th className={th}>What Sauce says it does</th><th className={th}>How kids' play fits</th><th className={th}>What must be true</th></tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">
            {T.FIT_ROWS.map((r) => <tr key={r.says}><td className={td}>{r.says}</td><td className={td}>{r.fit}</td><td className={td}>{r.must}</td></tr>)}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Market({ children }: { children: React.ReactNode }) {
  const maxUsd = Math.max(...T.MARKET.perChildUsd.map((p) => p.value));
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>A small base with large headroom</h2>
        <p className={`${muted} mt-1`}>{T.MARKET.note}</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs min-w-[34rem]">
            <thead><tr><th className={th}>Lens</th><th className={th}>Number</th><th className={th}>Reading for Sauce</th></tr></thead>
            <tbody className="divide-y divide-[#B8C2BD]">{T.MARKET.lenses.map((l) => <tr key={l.lens}><td className={td}><strong>{l.lens}</strong></td><td className={td}>{l.number}</td><td className={td}>{l.reading}</td></tr>)}</tbody>
          </table>
        </div>
        <h3 className="mt-5 text-sm font-semibold text-[#14171A]">Spend per child, US$ a year (KPMG 2019 basis)</h3>
        <div className="mt-2 space-y-1.5">
          {T.MARKET.perChildUsd.map((p) => (
            <div key={p.label} className="flex items-center gap-2 text-xs">
              <span className="w-40 text-[#3F4542]">{p.label}</span>
              <div className="h-3 flex-1 bg-[#E4EAE7]"><div className={`h-3 ${p.label.startsWith('India') ? 'bg-[#D93A0F]' : 'bg-[#14171A]'}`} style={{ width: `${(p.value / maxUsd) * 100}%` }} /></div>
              <span className="w-10 font-mono text-right">${p.value}</span>
            </div>
          ))}
        </div>
        <p className={`${muted} mt-2`}>Reaching the Asian average of $34 by 2034 needs about 21% a year, more than twice the forecast, so it is an upside scenario, not the base case.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Market size by publisher</h2>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[30rem]"><thead><tr><th className={th}>Source</th><th className={th}>Size</th><th className={th}>Growth</th></tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{T.MARKET.sizeEstimates.map((m) => <tr key={m.source}><td className={td}>{m.source}</td><td className={td}>{m.size}</td><td className={td}>{m.growth}</td></tr>)}</tbody></table></div>
      </section>
      {children}
    </div>
  );
}

export function Growth() {
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>Four structural tailwinds</h2>
        <ul className="mt-3 divide-y divide-[#B8C2BD]">
          {T.TAILWINDS.map((t) => <li key={t.title} className="py-3"><div className="text-sm font-semibold text-[#14171A]">{t.title} <TagPill tag={t.tag} /></div><p className="text-xs text-[#3F4542] mt-1">{t.body}</p></li>)}
        </ul>
        <p className="mt-2 text-sm text-[#14171A]">The growth is where learning meets play, the protection is on the supply side, and the open space is brand.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Insights by age band</h2>
        <p className={`${muted} mt-1`}>Hypotheses from desk research, to be tested in parent interviews.</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[40rem]"><thead><tr>{['Age', 'Who decides', 'Play life and learning', 'Repeat lever', 'Examples'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{T.AGE_BANDS.map((a) => <tr key={a.band}><td className={`${td} font-mono font-bold`}>{a.band}</td><td className={td}>{a.decides}</td><td className={td}>{a.play}</td><td className={td}>{a.lever}</td><td className={td}>{a.examples}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}

export function Hesitations() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className={card}>
      <h2 className={h2}>Sauce's hesitations, and how a winner answers them</h2>
      <p className={`${muted} mt-1`}>Sauce said conviction did not build on earlier toy brands. Each point, and what the evidence says a winning company does differently.</p>
      <ul className="mt-3 divide-y divide-[#B8C2BD]">
        {T.HESITATIONS.map((h, i) => (
          <li key={h.hesitation}>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="w-full text-left py-3 flex justify-between gap-3 text-sm font-semibold text-[#14171A]">
              <span>{h.hesitation}</span><span aria-hidden>{open === i ? '−' : '+'}</span>
            </button>
            {open === i && (
              <div className="pb-3 grid gap-3 md:grid-cols-2 text-xs">
                <div><div className="font-semibold text-[#3F4542]">What a winner does</div><p className="mt-1 text-[#14171A]">{h.winner}</p></div>
                <div><div className="font-semibold text-[#3F4542]">Evidence it can be done</div><p className="mt-1 text-[#14171A]">{h.evidence}</p></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Plays() {
  const [w, setW] = useState<Record<string, number>>(Object.fromEntries(T.PLAY_CRITERIA.map((c) => [c.key, 1])));
  const rows = T.PLAYS.map((p) => ({ ...p, total: T.PLAY_CRITERIA.reduce((a, c) => a + (p.scores as Record<string, number>)[c.key] * w[c.key], 0) }));
  const best = Math.max(...rows.map((r) => r.total));
  const maxTotal = 5 * Object.values(w).reduce((a, b) => a + b, 0);
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>Which play wins: brand, distribution or a learning product?</h2>
        <p className={`${muted} mt-1`}>Three plays scored 1-5 on the criteria Sauce uses (judgement, not data). Raise a weight to see whether the answer holds. At equal weights the totals are 19, 13 and 20.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {T.PLAY_CRITERIA.map((c) => <Slider key={c.key} label={c.label} value={w[c.key]} min={0} max={3} onChange={(v) => setW({ ...w, [c.key]: v })} suffix="x" />)}
        </div>
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.key} className={`border p-3 ${r.total === best ? 'border-[#17694A]' : 'border-[#B8C2BD]'}`}>
              <div className="flex justify-between text-sm"><strong className="text-[#14171A]">{r.key}. {r.name}</strong><span className="font-mono">{r.total}</span></div>
              <p className="text-xs text-[#3F4542]">{r.what}</p>
              <div className="mt-2 h-2 bg-[#E4EAE7]"><div className={`h-2 ${r.total === best ? 'bg-[#17694A]' : 'bg-[#14171A]'}`} style={{ width: `${maxTotal > 0 ? (r.total / maxTotal) * 100 : 0}%` }} /></div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-[#14171A]"><strong>Verdict.</strong> Play C wins on repeat and fit, and works best when it carries Play A's owned IP inside it. Play B is real but earns manufacturer margins (8-10%): context for Sauce, not a target.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>The benchmark Sauce asked about: LeapFrog</h2>
        <ul className="mt-3 divide-y divide-[#B8C2BD]">{T.LEAPFROG.map((l) => <li key={l.head} className="py-3"><div className="text-sm font-semibold text-[#14171A]">{l.head}</div><p className="text-xs text-[#3F4542] mt-1">{l.body}</p></li>)}</ul>
      </section>
    </div>
  );
}

export function Gtm() {
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>How winners market</h2>
        <ul className="mt-3 space-y-2 text-sm text-[#14171A] list-disc pl-5">{T.GTM.marketing.map((m) => <li key={m}>{m}</li>)}</ul>
      </section>
      <section className={card}>
        <h2 className={h2}>Distribution: sequence, not scale</h2>
        <ol className="mt-3 divide-y divide-[#B8C2BD]">{T.GTM.sequence.map((s) => <li key={s.stage} className="py-3 grid gap-2 md:grid-cols-[7rem_1fr]"><strong className="font-mono text-[#14171A]">{s.stage}</strong><div><div className="text-sm text-[#14171A]">{s.channel}</div><p className="text-xs text-[#3F4542] mt-1">{s.evidence}</p></div></li>)}</ol>
      </section>
      <section className={card}>
        <h2 className={h2}>Two things not to fight</h2>
        <ul className="mt-3 space-y-2 text-sm text-[#14171A] list-disc pl-5">{T.GTM.avoid.map((m) => <li key={m}>{m}</li>)}</ul>
      </section>
    </div>
  );
}

export function SixTests({ children }: { children: React.ReactNode }) {
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const n = Object.values(checked).filter(Boolean).length;
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>The investment thesis</h2>
        <p className="mt-2 text-sm text-[#14171A]">India's under-spent kids' category will reward a brand that turns learning into a repeat system. The winner is a learning-led play-systems brand for children under 12 that owns its design and cultural IP, launches on marketplaces and quick commerce, and reaches Rs 500 cr by building range depth and repeat rather than by adding distributors first.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>What a winner looks like: six tests</h2>
        <p className={`${muted} mt-1`}>Pass marks are the thesis's proposals for Sauce to adjust. Tick each as a company clears it.</p>
        <ul className="mt-3 divide-y divide-[#B8C2BD]">
          {T.SIX_TESTS.map((t, i) => (
            <li key={t.test} className="py-2.5">
              <label className="flex items-start gap-3 cursor-pointer">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-[#17694A]" checked={!!checked[i]} onChange={(e) => setChecked({ ...checked, [i]: e.target.checked })} />
                <span><span className="text-sm font-semibold text-[#14171A]">{i + 1}. {t.test}</span><span className="block text-xs text-[#3F4542]">{t.pass}</span></span>
              </label>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-[#14171A]" aria-live="polite"><strong>{n} of 6</strong> tests passed{n === 6 ? '.' : ' so far.'}</p>
      </section>
      {children}
    </div>
  );
}

export function Exit() {
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>Consolidation and exit: who buys a kids' brand</h2>
        <p className={`${muted} mt-1`}>About 134 makers (85 with under 50 employees), roughly 29,000 toy stores and wholesale hubs such as Sadar Bazar: many small pieces. Manu Chandra has said the real play is category-focused, multi-brand portfolios (Inc42, May 2025).</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[42rem]"><thead><tr>{['Path', 'What it looks like', 'Evidence', 'Read for Sauce'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{T.CONSOLIDATION.map((c) => <tr key={c.path}><td className={`${td} font-semibold`}>{c.path}</td><td className={td}>{c.what}</td><td className={td}>{c.evidence}</td><td className={td}>{c.read}</td></tr>)}</tbody></table></div>
      </section>
      <section className={card}>
        <h2 className={h2}>Deal value against annual sales</h2>
        <div className="mt-3 space-y-2">
          {T.DEALS.map((d) => (
            <div key={d.deal} className="text-xs">
              <div className="flex justify-between"><span className="text-[#14171A]">{d.deal} <span className="text-[#3F4542]">({d.note})</span></span><span className="font-mono">{d.multiple == null ? 'valuation undisclosed' : `${d.multiple}x sales`}</span></div>
              <div className="h-2.5 bg-[#E4EAE7] mt-1"><div className="h-2.5 bg-[#14171A]" style={{ width: `${((d.multiple ?? 0) / 2.5) * 100}%` }} /></div>
              <div className="text-[#3F4542]">{d.value}</div>
            </div>
          ))}
        </div>
        <p className={`${muted} mt-3`}>Early-childhood and learning brands do get bought at scale, but the return depends on reaching the Rs 500 cr bar. Buyers exist at every size: global strategics (Spin Master, VTech), Indian corporates (Pidilite Ventures, KV Toys India), retail and platform owners (Reliance, Brainbees) and, later, public markets. Valuation, dilution and multiples are assumptions, not forecasts.</p>
      </section>
    </div>
  );
}

/* ------------------------------ Pipeline ------------------------------ */
export function Pipeline({ workspace, saveWeights, canSave }: { workspace: SauceWorkspace; saveWeights: (w: Record<CriterionKey, number>) => void; canSave: boolean }) {
  const [weights, setWeights] = useState<Record<CriterionKey, number>>({ ...defaultWeights(), ...(workspace.weights as Record<CriterionKey, number> | undefined) });
  useEffect(() => {
    if (workspace.weights) {
      setWeights({ ...defaultWeights(), ...(workspace.weights as Record<CriterionKey, number>) });
    }
  }, [workspace.weights]);
  const [seg, setSeg] = useState<string>('All');
  const [capOnly, setCapOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [showRemoved, setShowRemoved] = useState(false);
  const rows = useMemo(
    () => T.TOY_STARTUPS
      .filter((s) => (seg === 'All' || s.segment === seg) && (!capOnly || s.underCap === 'yes-inferred' || s.underCap === 'confirmed'))
      .map((s) => ({ s, score: weightedScore(s.scores, weights) }))
      .sort((a, b) => b.score - a.score),
    [weights, seg, capOnly]
  );
  const changed = SCREEN_CRITERIA.some((c) => weights[c.key] !== c.weight);
  const capLabel = (u: T.ToyStartup['underCap']) => u === 'confirmed' ? 'Confirmed' : u === 'yes-inferred' ? 'Inferred under cap' : u === 'check' ? 'Verify first' : 'Unknown';
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>The 64-firm screen: 21 startups scored in detail</h2>
        <p className={`${muted} mt-1`}>Brief: consumer brands for ages 0-12, India-first, pre-seed to seed, below Rs {SAUCE_MANDATE.valuationCapCr} cr, sized for Rs 4-5 cr cheques. Each startup is scored 1-5 on six criteria (judgement). Change the weights to match what Sauce values most; rankings move live.</p>
        <p className="mt-3 text-xs text-[#14171A]"><strong>All 64 firms:</strong> 32 core brands, 25 unfunded sweep and 7 deep-screened challengers (thesis p.13). {V.FUNNEL.map((f) => `${f.stage.replace(/^\d · /, '')}: ${f.in} in`).join(' → ')}. The 21 below are the ones scored on the six criteria.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SCREEN_CRITERIA.map((c) => (
            <div key={c.key} title={`A 5 looks like: ${c.five}`}>
              <Slider label={`${c.key}. ${c.label}`} value={weights[c.key]} min={0} max={40} onChange={(v) => setWeights({ ...weights, [c.key]: v })} />
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
          <button className="border border-[#14171A] px-3 py-1.5 hover:bg-[#14171A] hover:text-white disabled:opacity-40" disabled={!changed} onClick={() => setWeights(defaultWeights())}>Reset to the document's weights</button>
          {canSave && <button className="border border-[#14171A] px-3 py-1.5 hover:bg-[#14171A] hover:text-white disabled:opacity-40" disabled={!changed} onClick={() => saveWeights(weights)}>Keep these weights</button>}
          <label className="flex items-center gap-2">Segment
            <select className="border border-[#B8C2BD] bg-white px-2 py-1.5" value={seg} onChange={(e) => setSeg(e.target.value)}>
              {['All', 'STEM / learning', 'Artisanal / heritage', 'Mass-market'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[#14171A]" checked={capOnly} onChange={(e) => setCapOnly(e.target.checked)} /> Only likely under Rs {SAUCE_MANDATE.valuationCapCr} cr</label>
        </div>
      </section>
      <section className={card}>
        <ol className="divide-y divide-[#B8C2BD]">
          {rows.map(({ s, score }, i) => (
            <li key={s.id}>
              <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)} className="w-full text-left py-3 grid grid-cols-[2rem_1fr_auto] md:grid-cols-[2rem_1fr_9rem_8rem_4rem] gap-3 items-center">
                <span className="font-mono text-xs text-[#3F4542]">{i + 1}</span>
                <span><span className="text-sm font-semibold text-[#14171A]">{s.name}</span><span className="block text-xs text-[#3F4542]">{s.segment}</span></span>
                <span className="hidden md:block text-xs text-[#3F4542]">{capLabel(s.underCap)}</span>
                <span className="hidden md:block text-xs text-[#3F4542]">Evidence: {s.evidence}</span>
                <span className="font-mono text-base font-bold text-[#14171A] text-right">{score}</span>
              </button>
              {open === s.id && (
                <div className="pb-4 pl-0 md:pl-11 grid gap-4 md:grid-cols-2 text-xs">
                  <div className="space-y-2">
                    <div><div className="font-semibold text-[#3F4542]">Why selected</div><p className="text-[#14171A] mt-0.5">{s.why}</p></div>
                    <div><div className="font-semibold text-[#B3261E]">Main concern</div><p className="text-[#14171A] mt-0.5">{s.concern}</p></div>
                    <div><div className="font-semibold text-[#3F4542]">Valuation basis</div><p className="text-[#14171A] mt-0.5">{s.valuation}</p></div>
                  </div>
                  <div className="space-y-1.5">
                    {SCREEN_CRITERIA.map((c) => (
                      <div key={c.key} className="flex items-center gap-2"><span className="w-40 text-[#3F4542]">{c.key}. {c.label}</span>
                        <span className="flex gap-0.5">{[1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-2.5 w-5 ${n <= s.scores[c.key] ? 'bg-[#14171A]' : 'bg-[#E4EAE7]'}`} />)}</span>
                        <span className="font-mono">{s.scores[c.key]}</span></div>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ol>
        {rows.length === 0 && <p className={muted}>No startups match these filters.</p>}
      </section>
      <section className={card}>
        <button type="button" className={`${h2} w-full text-left flex justify-between`} aria-expanded={showRemoved} onClick={() => setShowRemoved(!showRemoved)}>Companies removed, and why <span aria-hidden>{showRemoved ? '−' : '+'}</span></button>
        {showRemoved && <ul className="mt-3 divide-y divide-[#B8C2BD]">{T.REMOVED_COMPANIES.map((r) => <li key={r.name} className="py-2 text-xs"><strong className="text-[#14171A]">{r.name}</strong><span className="text-[#3F4542]"> · {r.reason}</span></li>)}</ul>}
      </section>
    </div>
  );
}

/* ------------------------------ Proof pack + right to win ------------------------------ */
export function Proof() {
  const [co, setCo] = useState(T.RIGHT_TO_WIN[1].company);
  const r = T.RIGHT_TO_WIN.find((x) => x.company === co)!;
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>Proof pack: three checks run {T.PROOF_PACK.ranOn}</h2>
        <p className={`${muted} mt-1`}>{T.PROOF_PACK.method}</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[48rem]"><thead><tr>{['Brand', 'Meta Ad Library', 'Google Trends', 'Blinkit shelf'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{T.PROOF_PACK.rows.map((p) => <tr key={p.brand}><td className={`${td} font-semibold`}>{p.brand}</td><td className={td}>{p.ads}</td><td className={td}>{p.trends}</td><td className={td}>{p.blinkit}</td></tr>)}</tbody></table></div>
      </section>
      <section className={card}>
        <h2 className={h2}>Right to win, domain by domain</h2>
        <p className={`${muted} mt-1`}>A right to win is something a rival cannot copy within a year. Moat scores count strong as 2, partial as 1 and weak as 0; they measure evidence found, not final moat strength. Only Smartivity has branded search: for the others, recall is the metric to move.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="tablist">
          {T.RIGHT_TO_WIN.map((x) => <button key={x.company} role="tab" aria-selected={co === x.company} onClick={() => setCo(x.company)} className={`px-3 py-1.5 text-xs border ${co === x.company ? 'bg-[#14171A] text-white border-[#14171A]' : 'border-[#B8C2BD]'}`}>{x.company}</button>)}
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-2 text-xs">
          <div className="space-y-2">
            <div><div className="font-semibold text-[#3F4542]">Domain</div><p className="text-[#14171A]">{r.domain}</p></div>
            <div><div className="font-semibold text-[#3F4542]">Who it must beat</div><p className="text-[#14171A]">{r.beat}</p></div>
            <div><div className="font-semibold text-[#17694A]">Right to win</div><p className="text-[#14171A]">{r.win}</p></div>
            <div><div className="font-semibold text-[#B3261E]">What would erode it</div><p className="text-[#14171A]">{r.erode}</p></div>
          </div>
          <div>
            <div className="font-semibold text-[#3F4542] mb-2">Moat evidence (0-2)</div>
            {Object.entries(r.moat).map(([k, v]) => (
              <div key={k} className="flex items-center gap-2 mb-1.5"><span className="w-20 text-[#3F4542]">{k}</span>
                <span className="flex gap-0.5">{[1, 2].map((n) => <span key={n} className={`h-3 w-8 ${n <= v ? 'bg-[#14171A]' : 'bg-[#E4EAE7]'}`} />)}</span><span className="font-mono">{v}</span></div>
            ))}
            <div className="mt-2 text-[#14171A]">Total: <strong className="font-mono">{Object.values(r.moat).reduce((a, b) => a + b, 0)}/12</strong></div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------ Risks ------------------------------ */
export function Risks() {
  const [open, setOpen] = useState<number | null>(null);
  const sev = (l: number, i: number) => l * i;
  const tone = (v: number) => (v >= 9 ? 'bg-[#B3261E] text-white' : v >= 6 ? 'bg-[#8A5A12] text-white' : 'bg-[#17694A] text-white');
  const sorted = [...T.RISKS].sort((a, b) => sev(b.likelihood, b.impact) - sev(a.likelihood, a.impact));
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>What could make us wrong</h2>
        <p className={`${muted} mt-1`}>Colour is likelihood x impact (1-3 each), our judgement. Open a row for the evidence and the fix.</p>
        <ul className="mt-3 divide-y divide-[#B8C2BD]">
          {sorted.map((r) => {
            const v = sev(r.likelihood, r.impact);
            return (
              <li key={r.id}>
                <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)} className="w-full text-left py-3 flex items-center gap-3">
                  <span className={`px-2 py-0.5 font-mono text-xs ${tone(v)}`}>{v}</span>
                  <span className="text-sm font-semibold text-[#14171A] flex-1">{r.risk}</span>
                  <span aria-hidden>{open === r.id ? '−' : '+'}</span>
                </button>
                {open === r.id && <div className="pb-3 pl-11 grid gap-3 md:grid-cols-2 text-xs"><div><div className="font-semibold text-[#3F4542]">Evidence</div><p className="text-[#14171A]">{r.evidence}</p></div><div><div className="font-semibold text-[#3F4542]">Fix</div><p className="text-[#14171A]">{r.fix}</p></div></div>}
              </li>
            );
          })}
        </ul>
      </section>
      <section className={card}>
        <h2 className={h2}>Limits of this analysis</h2>
        <ul className="mt-3 space-y-1.5 text-xs text-[#14171A] list-disc pl-5">{T.TOYS_LIMITS.map((l) => <li key={l}>{l}</li>)}</ul>
        <p className={`${muted} mt-3`}>{T.TOYS_SOURCES}</p>
      </section>
    </div>
  );
}

/* ------------------------------ First move ------------------------------ */
export function FirstMove() {
  const F = T.FIRST_MOVE;
  const [done, setDone] = useState<Record<number, boolean>>({});
  return (
    <section className={card}>
      <h2 className={h2}>The first move: {F.headline}</h2>
      <p className="mt-2 text-sm text-[#14171A]">{F.why}</p>
      <p className="mt-2 text-xs text-[#3F4542]">{F.terms}</p>
      <h3 className="mt-4 text-sm font-semibold text-[#14171A]">The data request for week 1</h3>
      <ul className="mt-2 space-y-1.5">
        {F.dataRequest.map((d, i) => (
          <li key={d}><label className="flex items-start gap-2 text-xs cursor-pointer"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#17694A]" checked={!!done[i]} onChange={(e) => setDone({ ...done, [i]: e.target.checked })} /><span className={done[i] ? 'line-through text-[#3F4542]' : 'text-[#14171A]'}>{i + 1}. {d}</span></label></li>
        ))}
      </ul>
      <p className={`${muted} mt-3`}>{F.note}</p>
    </section>
  );
}

/* ------------------------------ Investment Call & Gates ------------------------------ */
export function V3Update() {
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>Investment Committee Call &amp; 3+2 Shortlist</h2>
        <p className={`${muted} mt-1`}>{V.V3_NOTE}</p>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[36rem]"><thead><tr>{['Company', 'Centre', 'Range', 'Call', 'Why'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{V.V3_RANKING.map((r) => (
            <tr key={r.name}><td className={`${td} font-semibold`}>{r.name}</td><td className={`${td} font-mono`}>{r.centre}</td>
              <td className={td}><div className="relative h-2 w-28 bg-[#E4EAE7]"><div className="absolute h-2 bg-[#14171A]/40" style={{ left: `${r.low}%`, width: `${r.high - r.low}%` }} /><div className="absolute top-[-2px] h-3 w-0.5 bg-[#D93A0F]" style={{ left: `${r.centre}%` }} /></div><span className="font-mono text-[#3F4542]">{r.low}-{r.high}</span></td>
              <td className={td}>{r.call}</td><td className={td}>{r.why}</td></tr>))}</tbody></table></div>
        <p className={`${muted} mt-3`}>{V.V3_RANKING_NOTE} Weights: {V.V3_WEIGHTS.map((w) => `${w.label} ${w.w}`).join(', ')}.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Five 100-Day Pre-Cheque Pass Bars &amp; Kill Criteria</h2>
        <div className="mt-3 grid gap-5 md:grid-cols-2">
          <div><h3 className="text-sm font-semibold text-[#17694A]">Proceed only if</h3><ul className="mt-2 space-y-1.5 text-xs">{V.V3_GATES.proceed.map((g) => <li key={g}>+ {g}</li>)}</ul></div>
          <div><h3 className="text-sm font-semibold text-[#B3261E]">Kill / Re-Rank if</h3><ul className="mt-2 space-y-1.5 text-xs">{V.V3_GATES.kill.map((g) => <li key={g}>x {g}</li>)}</ul></div>
        </div>
        <p className={`${muted} mt-3`}>{V.V3_GATES.note}</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Key Analytical Reconciliations</h2>
        <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[34rem]"><thead><tr><th className={th}>Topic</th><th className={th}>Verified Finding</th></tr></thead>
          <tbody className="divide-y divide-[#B8C2BD]">{V.V3_CORRECTIONS.map((c) => <tr key={c.was}><td className={`${td} font-semibold text-[#3F4542]`}>{c.was}</td><td className={td}>{c.now}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}

export function V3Returns() {
  const exp = V.V3_SCENARIOS.reduce((a, r) => a + (r.chance / 100) * r.multiple, 0);
  const downsidePct = V.V3_SCENARIOS.filter((r) => r.multiple <= 1).reduce((a, r) => a + r.chance, 0);
  const upsidePct = V.V3_SCENARIOS.filter((r) => r.multiple >= 4).reduce((a, r) => a + r.chance, 0);
  return (
    <section className={card}>
      <h2 className={h2}>Returns: probability-weighted outcomes for a Rs 5 cr cheque at Rs 60 cr post</h2>
      <p className={`${muted} mt-1`}>Expected multiple <strong className="text-[#14171A]">{exp.toFixed(2)}x</strong>. Chance of 1.0x or less: {downsidePct}%. Chance of 4.5x or more: {upsidePct}%. Rs 1,000 cr breakout proceeds Rs 87.5 cr (17.5x).</p>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[34rem]"><thead><tr>{['Outcome', 'Chance', 'Exit equity', 'Proceeds, cr', 'Multiple', 'Why'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#B8C2BD]">{V.V3_SCENARIOS.map((r) => <tr key={r.outcome}><td className={`${td} font-semibold`}>{r.outcome}</td><td className={`${td} font-mono`}>{r.chance}%</td><td className={td}>{r.equity}</td><td className={`${td} font-mono`}>{r.proceeds}</td><td className={`${td} font-mono`}>{r.multiple.toFixed(2)}x</td><td className={td}>{r.why}</td></tr>)}</tbody></table></div>
      <h3 className="mt-4 text-sm font-semibold text-[#14171A]">Entry price sensitivity (expected multiple)</h3>
      <div className="mt-2 flex flex-wrap gap-2">{V.V3_ENTRY_SENSITIVITY.map((e) => <div key={e.postCr} className="border border-[#B8C2BD] bg-white/60 px-3 py-2 text-xs"><span className="font-mono font-bold text-[#14171A]">{e.multiple.toFixed(2)}x</span> at Rs {e.postCr} cr post</div>)}</div>
      <p className={`${muted} mt-3`}>{V.V3_RETURNS_NOTE}</p>
    </section>
  );
}

export function V3Market() {
  return (
    <section className={card}>
      <h2 className={h2}>Market bridge in three scenarios (2026 to 2034)</h2>
      <div className="mt-3 overflow-x-auto"><table className="w-full text-xs min-w-[30rem]"><thead><tr>{['Driver', 'Conservative', 'Base', 'Aggressive'].map((x) => <th key={x} className={th}>{x}</th>)}</tr></thead>
        <tbody className="divide-y divide-[#B8C2BD]">{V.V3_MARKET.rows.map((r) => <tr key={r.driver}><td className={td}>{r.driver}</td><td className={`${td} font-mono`}>{r.cons}</td><td className={`${td} font-mono`}>{r.base}</td><td className={`${td} font-mono`}>{r.aggr}</td></tr>)}</tbody></table></div>
      <p className={`${muted} mt-3`}>{V.V3_MARKET.note}</p>
    </section>
  );
}

/* ------------------------------ Method (reusable for any industry) ------------------------------ */
export function Method({ industry }: { industry?: string }) {
  const funnelMax = Math.max(V.FUNNEL[0]?.in ?? 64, 1);
  return (
    <div className="space-y-6">
      <section className={card}>
        <h2 className={h2}>How Sauce picks an industry thesis</h2>
        <p className={`${muted} mt-1`}>This is the method behind the toys thesis. {industry ? `The ${industry} thesis is generated with these rules.` : 'Any new industry thesis is generated with these rules.'}</p>
        <ol className="mt-3 space-y-2 text-xs text-[#14171A] list-decimal pl-5">{V.METHOD_RULES.map((r) => <li key={r}>{r}</li>)}</ol>
      </section>
      <section className={card}>
        <h2 className={h2}>The 64 → 5 screening funnel, as run on India toys</h2>
        <div className="mt-3 space-y-3">{V.FUNNEL.map((f) => (
          <div key={f.stage} className="text-xs"><div className="flex justify-between"><strong className="text-[#14171A]">{f.stage}</strong><span className="font-mono text-[#3F4542]">{f.in} in, {f.out} out</span></div>
            <div className="h-2.5 bg-[#E4EAE7] mt-1"><div className="h-2.5 bg-[#14171A]" style={{ width: `${Math.min(100, ((f.in - f.out) / funnelMax) * 100)}%` }} /></div>
            <div className="text-[#14171A] mt-1">{f.rule}</div><div className="text-[#3F4542]">Cut: {f.cut}</div></div>))}</div>
        <p className={`${muted} mt-3`}>Ranked Bench, Contrast &amp; Opportunities Watchlist: {V.SAFE_BUCKET.join(', ')}.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Evidence classes</h2>
        <div className="mt-3 flex flex-wrap gap-2">{V.EVIDENCE_CLASSES.map((e) => <div key={e.k} className="border border-[#B8C2BD] bg-white/60 px-3 py-1.5 text-xs"><span className="font-mono font-bold">{e.k}</span> {e.name}</div>)}</div>
        <h3 className="mt-4 text-sm font-semibold text-[#14171A]">PLAY gates</h3>
        <ul className="mt-2 space-y-1 text-xs">{V.V3_PLAY_GATES.map((g) => <li key={g.k}><strong className="font-mono">{g.k}</strong> {g.name}: {g.rule}</li>)}</ul>
      </section>
    </div>
  );
}

export { Stat };
