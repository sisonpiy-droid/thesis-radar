'use client';

// Sauce deep research: runs the sector research engine (optionally driven by a pasted brief) and shows
// segment map, tested hypotheses ranked as tailwinds, product flow, verified companies and the consumer
// section. Every claim links to a quote and a source; anything the engine could not verify says so.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Loader2, Printer, Search } from 'lucide-react';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import type { HypothesisResult, SectorBrief } from '@/lib/radar/sectorBrief';
import { card, h2, muted } from './SauceTools';

const PLUM = '#2B0D2C';
const ORANGE = '#D93A0F';
const MANDATE = 'Sauce invests only in physical products and goods for India-first consumer brands. Services, venues, clubs, coaching and events are outside the mandate but can be studied as demand drivers.';
const n0 = (v: number) => Math.round(v).toLocaleString('en-IN');

const VERDICT: Record<HypothesisResult['verdict'], { label: string; cls: string }> = {
  supported: { label: 'Supported', cls: 'bg-[#E3F1EC] text-[#157363]' },
  mixed: { label: 'Mixed evidence', cls: 'bg-[#FBF0DC] text-[#8A5A00]' },
  contradicted: { label: 'Contradicted', cls: 'bg-[#FBE3DC] text-[#B42318]' },
  insufficient: { label: 'Not enough evidence', cls: 'bg-[#ECEAE3] text-[#52525B]' },
};

function SectionHead({ k, title, note }: { k: string; title: string; note?: string }) {
  return (
    <div className="mb-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D93A0F]">{k}</div>
      <h2 className="font-display text-xl font-semibold tracking-tight text-[#111318]">{title}</h2>
      {note && <p className={`${muted} mt-1 max-w-3xl`}>{note}</p>}
    </div>
  );
}

function Bar({ label, score, sub }: { label: string; score: number | null; sub: string }) {
  return (
    <div>
      <div className="flex justify-between text-[11px]"><span className="text-[#52525B]">{label}</span><span className="font-mono tabular-nums text-[#111318]">{score === null ? 'n/a' : score}</span></div>
      <div className="mt-1 h-2 rounded-full bg-[#ECEAE3] overflow-hidden">{score !== null && <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${score}%`, background: PLUM }} />}</div>
      <div className="mt-0.5 text-[10px] text-[#71717A]">{score === null ? 'Fewer than 2 verified items' : sub}</div>
    </div>
  );
}

function Src({ b, id }: { b: SectorBrief; id: string }) {
  const s = b.sources.find((x) => x.id === id);
  if (!s) return null;
  return <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[10.5px] text-[#2B0D2C] underline underline-offset-2">{s.host}<ExternalLink className="h-2.5 w-2.5" /></a>;
}

export function SauceResearchView({ doc, industry, onChanged }: { doc: ThesisDocument | null; industry: string; onChanged: () => void }) {
  const b = doc?.sectorBrief ?? null;
  const [brief, setBrief] = useState('');
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(0);
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => { if (b?.briefText) setBrief((cur) => cur || b.briefText); }, [b?.briefText]);
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  async function run() {
    if (!doc) return;
    setBusy(true); setError(''); setSecs(0);
    timer.current = setInterval(() => setSecs((s) => s + 1), 1000);
    try {
      const r = await fetch(`/api/theses/${encodeURIComponent(doc.id)}/research-brief`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brief, mandate: MANDATE }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Research failed.');
      onChanged();
    } catch (e) { setError(e instanceof Error ? e.message : 'Research failed.'); }
    finally { if (timer.current) clearInterval(timer.current); setBusy(false); }
  }

  const phase = secs < 8 ? 'Planning segments, hypotheses and searches' : secs < 28 ? 'Running 40+ web searches' : secs < 50 ? 'Reading sources and verifying every quote' : 'Scoring tailwinds and classifying companies';

  const flow = useMemo(() => {
    if (!b) return [] as Array<{ category: string; n: number; hyps: string[] }>;
    const m = new Map<string, { n: number; hyps: Set<string> }>();
    for (const h of b.hypotheses) for (const f of h.productFlow) {
      const k = (f.productCategory || '').trim();
      if (!k) continue;
      const cur = m.get(k.toLowerCase()) ?? { n: 0, hyps: new Set<string>() };
      cur.n++; cur.hyps.add(h.title); m.set(k.toLowerCase(), cur);
    }
    return [...m.entries()].map(([category, v]) => ({ category, n: v.n, hyps: [...v.hyps] })).sort((a, c) => c.n - a.n).slice(0, 14);
  }, [b]);

  if (!doc) return <div className={card}><p className={muted}>Generate the {industry} thesis first. Deep research attaches to it.</p></div>;

  const ranked = b ? [...b.hypotheses].sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99)) : [];
  const segs = b ? [...b.segments].sort((x, y) => (y.growthPct ?? -1) - (x.growthPct ?? -1)) : [];
  const maxGrowth = Math.max(1, ...segs.map((s) => s.growthPct ?? 0));
  const byMot = new Map<string, NonNullable<typeof b>['consumer']['signals']>();
  for (const s of b?.consumer.signals ?? []) byMot.set(s.motivation, [...(byMot.get(s.motivation) ?? []), s]);

  return (
    <div className="space-y-8">
      <section className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#D93A0F]">Deep research · {industry}</div>
            <h2 className={`${h2} mt-1`}>Research brief</h2>
            <p className={`${muted} mt-1 max-w-2xl`}>Paste the problem statement, hypotheses or questions you want tested. Leave it empty and the engine proposes the hypotheses itself. It reads the open web only, and every figure, company and claim below is tied to a quote you can open.</p>
          </div>
          {b && <button type="button" onClick={() => window.print()} className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#D6D3CC] bg-white px-3 py-1.5 text-xs font-semibold text-[#111318] hover:bg-[#F4F2EC]"><Printer className="h-3.5 w-3.5" />Export</button>}
        </div>
        <textarea value={brief} onChange={(e) => setBrief(e.target.value.slice(0, 9000))} rows={6} placeholder="e.g. What is the next consumption tailwind in India's sports and fitness economy? Hypotheses: run clubs and community, new-age parents, recovery and sleep, digital-first buying..." className="mt-3 w-full rounded-lg border border-[#D6D3CC] bg-[#FAF9F6] p-3 text-sm text-[#111318] outline-none focus:border-[#2B0D2C]" />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={run} className="inline-flex items-center gap-2 rounded-lg bg-[#2B0D2C] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}{busy ? 'Researching' : b ? 'Re-run deep research' : 'Run deep research'}
          </button>
          {busy && <span role="status" className="text-xs text-[#52525B]">{phase} · {secs}s (usually about 60 seconds)</span>}
          {error && <span role="alert" className="text-xs font-medium text-[#B42318]">{error}</span>}
        </div>
      </section>

      {!b ? (
        <div className={card}><p className={muted}>No deep research yet for {industry}. Run it to get the segment map, ranked tailwinds, product flow, company scouting and a consumer research kit.</p></div>
      ) : (
        <>
          {b.mandateNote && <div role="alert" className="rounded-xl border border-[#E7C27A] bg-[#FBF0DC] p-4 text-xs font-medium text-[#8A5A00]">{b.mandateNote}</div>}
          <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[['Searches run', b.stats.queries], ['Sources read', b.stats.sources], ['Facts verified', b.stats.verifiedFacts], ['Claims rejected', b.stats.rejectedFacts]].map(([k, v]) => (
              <div key={k as string} className={`${card} !p-4`}><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">{k}</div><div className="mt-1 font-display text-2xl font-semibold text-[#111318] tabular-nums">{n0(v as number)}</div></div>
            ))}
          </section>

          <section className={card}>
            <SectionHead k="Tailwind assessment" title="Hypotheses tested and ranked" note="Each score is computed in code from verified evidence: strength (real behaviour), size, durability (lasting versus a fad) and breadth (how widely it spreads). A dimension needs at least two verified items to be scored." />
            <div className="space-y-4">
              {ranked.map((h) => (
                <article key={h.id} className="rounded-xl border border-[#E6E4DE] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-[#71717A]">{h.rank ? `#${h.rank}` : 'Unranked'}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${VERDICT[h.verdict].cls}`}>{VERDICT[h.verdict].label}</span>
                        <span className="text-[10.5px] text-[#71717A]">{h.fromBrief ? 'From your brief' : 'Added by the engine'} · confidence {h.confidence} · {h.evidenceCount} items from {h.distinctSources} sources</span>
                      </div>
                      <h3 className="mt-1 font-display text-[15px] font-semibold text-[#111318]">{h.title}</h3>
                      <p className={`${muted} mt-0.5`}>{h.statement}</p>
                    </div>
                    <div className="text-right"><div className="font-display text-3xl font-semibold tabular-nums text-[#111318]">{h.composite ?? 'n/a'}</div><div className="text-[10px] uppercase tracking-wider text-[#71717A]">composite</div></div>
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Bar label="Strength" score={h.scores.strength.score} sub={`${h.scores.strength.supports} for, ${h.scores.strength.contradicts} against`} />
                    <Bar label="Size" score={h.scores.size.score} sub={h.sizeBasis} />
                    <Bar label="Durability" score={h.scores.durability.score} sub={`${h.scores.durability.supports} for, ${h.scores.durability.contradicts} against`} />
                    <Bar label="Breadth" score={h.scores.breadth.score} sub={`${h.scores.breadth.supports} for, ${h.scores.breadth.contradicts} against`} />
                  </div>
                  {h.productFlow.length > 0 && (
                    <div className="mt-3"><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Where it turns into physical products</div>
                      <ul className="mt-1 space-y-1 text-xs text-[#3F3F46]">{h.productFlow.slice(0, 4).map((f, i) => <li key={i}><span className="font-semibold text-[#111318]">{f.productCategory || 'Product'}:</span> {f.summary} <Src b={b} id={f.sourceId} /></li>)}</ul>
                    </div>
                  )}
                  {h.companies.length > 0 && <p className="mt-2 text-xs text-[#3F3F46]"><span className="font-semibold text-[#111318]">Brands building here:</span> {h.companies.join(', ')}</p>}
                  <details className="mt-3 group">
                    <summary className="cursor-pointer text-xs font-semibold text-[#2B0D2C]">Evidence and quotes ({h.evidence.length})</summary>
                    <ul className="mt-2 space-y-2">
                      {h.evidence.map((e, i) => (
                        <li key={i} className="rounded-lg bg-[#FAF9F6] p-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2"><span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${e.stance === 'supports' ? 'bg-[#E3F1EC] text-[#157363]' : 'bg-[#FBE3DC] text-[#B42318]'}`}>{e.stance}</span><span className="font-mono text-[10px] uppercase text-[#71717A]">{e.dimension}</span><Src b={b} id={e.sourceId} /></div>
                          <div className="mt-1 text-[#111318]">{e.summary}</div>
                          <blockquote className="mt-1 border-l-2 border-[#D6D3CC] pl-2 text-[#52525B]">{e.quote}</blockquote>
                        </li>
                      ))}
                      {h.evidence.length === 0 && <li className={muted}>No verified evidence found for this hypothesis.</li>}
                    </ul>
                  </details>
                </article>
              ))}
            </div>
            <p className={`${muted} mt-3`}>Where no contradicting evidence is listed, none was found in the sources read; that is not proof it does not exist.</p>
          </section>

          <section className={card}>
            <SectionHead k="Landscape" title="Segment map" note="Size is the median of current India figures found; where sources disagree the range is shown, because they define the category differently. Growth is the median of stated growth rates." />
            <div className="overflow-x-auto"><table className="w-full min-w-[40rem] text-xs">
              <thead><tr>{['Segment', 'Size (median, range)', 'Growth', 'Figures', 'Type'].map((h) => <th key={h} className="border-b border-[#E6E4DE] py-2 pr-4 text-left font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {segs.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4 align-top"><div className="font-semibold text-[#111318]">{s.name}</div><div className="text-[10.5px] text-[#71717A]">{s.description}</div></td>
                    <td className="py-2.5 pr-4 align-top tabular-nums text-[#3F3F46]">
                      {s.spread.length === 0 ? 'Not established' : s.spread.map((x) => <div key={x.currency}>{x.currency === 'INR' ? `₹${n0(x.median)} cr` : `$${n0(x.median)}M`}{x.n > 1 && <span className="text-[#71717A]"> ({x.currency === 'INR' ? `₹${n0(x.min)}–${n0(x.max)} cr` : `$${n0(x.min)}–${n0(x.max)}M`}, {x.n} sources)</span>}{x.n === 1 && <span className="text-[#71717A]"> (1 source)</span>}</div>)}
                      {s.sourcesDisagree && <div className="mt-0.5 text-[10px] font-semibold text-[#B45309]">Sources disagree</div>}
                    </td>
                    <td className="py-2.5 pr-4 align-top">{s.growthPct === null ? <span className="text-[#71717A]">Not established</span> : <div className="w-28"><div className="font-mono tabular-nums text-[#111318]">{s.growthPct.toFixed(1)}% <span className="text-[#71717A]">({s.growthN})</span></div><div className="mt-1 h-1.5 rounded-full bg-[#ECEAE3]"><div className="h-full rounded-full" style={{ width: `${(s.growthPct / maxGrowth) * 100}%`, background: PLUM }} /></div></div>}</td>
                    <td className="py-2.5 pr-4 align-top tabular-nums text-[#3F3F46]">{s.figures.length}</td>
                    <td className="py-2.5 align-top text-[#3F3F46]">{s.physicalProducts ? 'Physical products' : <span className="text-[#B45309]">Demand driver (outside mandate)</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </section>

          {flow.length > 0 && (
            <section className={card}>
              <SectionHead k="From insight to consumption" title="Where the money turns into physical products" note="Product categories named in verified evidence across all hypotheses, by number of mentions." />
              <div className="flex flex-wrap gap-2">{flow.map((f) => <span key={f.category} className="rounded-full border border-[#E6E4DE] bg-[#FAF9F6] px-3 py-1 text-xs text-[#111318]" title={f.hyps.join(' · ')}>{f.category} <span className="font-mono text-[#71717A]">×{f.n}</span></span>)}</div>
            </section>
          )}

          <section className={card}>
            <SectionHead k="Company scouting" title="Brands found in the sources" note="Each company is named in a verified quote, sells physical products, and was classified from that evidence. Incumbents are listed as benchmarks, not targets. Confirm funding and traction against the sources." />
            <div className="overflow-x-auto"><table className="w-full min-w-[44rem] text-xs">
              <thead><tr>{['Company', 'Makes', 'Traction (as stated)', 'Class', 'Thesis', 'Source'].map((h) => <th key={h} className="border-b border-[#E6E4DE] py-2 pr-4 text-left font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[#EFECE4]">
                {[...b.companies].sort((x, y) => Number(x.class === 'incumbent') - Number(y.class === 'incumbent') || y.mentions - x.mentions).map((c) => (
                  <tr key={c.name}>
                    <td className="py-2.5 pr-4 align-top font-semibold text-[#111318]">{c.name}<div className="text-[10px] font-normal text-[#71717A]">{c.mentions} source{c.mentions > 1 ? 's' : ''}</div></td>
                    <td className="py-2.5 pr-4 align-top text-[#3F3F46]">{c.makes || '—'}</td>
                    <td className="py-2.5 pr-4 align-top text-[#3F3F46]">{c.traction || '—'}</td>
                    <td className="py-2.5 pr-4 align-top text-[#3F3F46]">{c.class === 'early_brand' ? 'Early brand' : c.class === 'growth_brand' ? 'Growth brand' : 'Incumbent (benchmark)'}<div className="text-[10px] text-[#71717A]">{c.classReason}</div></td>
                    <td className="py-2.5 pr-4 align-top text-[#3F3F46]">{c.hypothesisIds.map((id) => b.hypotheses.find((h) => h.id === id)?.title.split(' ').slice(0, 3).join(' ')).filter(Boolean).join(', ') || 'Unmapped'}</td>
                    <td className="py-2.5 align-top"><div className="space-y-0.5">{c.evidence.slice(0, 2).map((e) => <div key={e.sourceId}><Src b={b} id={e.sourceId} /></div>)}</div></td>
                  </tr>
                ))}
                {b.companies.length === 0 && <tr><td colSpan={6} className={`${muted} py-3`}>No qualifying companies were found in the sources.</td></tr>}
              </tbody>
            </table></div>
          </section>

          <section className={card}>
            <SectionHead k="Consumer insight" title="Why people participate and spend" note="Public signals only. No survey or interview has been run: the kit below is ready to field, and its findings do not exist yet." />
            <div className="grid gap-4 md:grid-cols-2">
              {[...byMot.entries()].map(([m, list]) => (
                <div key={m} className="rounded-xl border border-[#E6E4DE] p-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#D93A0F]">{m} · {list.length}</div>
                  <ul className="mt-1.5 space-y-2 text-xs">{list.slice(0, 3).map((s, i) => <li key={i}><div className="text-[#111318]">{s.summary}{s.group && <span className="text-[#71717A]"> ({s.group})</span>}</div><blockquote className="mt-0.5 border-l-2 border-[#D6D3CC] pl-2 text-[#52525B]">{s.quote}</blockquote><Src b={b} id={s.sourceId} /></li>)}</ul>
                </div>
              ))}
              {byMot.size === 0 && <p className={muted}>No consumer motivation signals were verified.</p>}
            </div>
            <details className="mt-5">
              <summary className="cursor-pointer text-xs font-semibold text-[#2B0D2C]">Fieldwork kit: screener, survey ({b.consumer.kit.survey.length} questions) and {b.consumer.kit.interviews.reduce((a, g) => a + g.count, 0)} interviews</summary>
              <div className="mt-3 grid gap-5 lg:grid-cols-2">
                <div><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Screener</div><ol className="mt-1 list-decimal space-y-1 pl-4 text-xs text-[#3F3F46]">{b.consumer.kit.screener.map((q, i) => <li key={i}>{q}</li>)}</ol>
                  <div className="mt-4 font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Survey</div><ol className="mt-1 space-y-1.5 text-xs text-[#3F3F46]">{b.consumer.kit.survey.map((q) => <li key={q.id}><span className="font-mono text-[10px] text-[#71717A]">{q.id} · {q.hypothesisId} · {q.answerType}</span><div>{q.question}</div></li>)}</ol></div>
                <div><div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#71717A]">Interview guide</div>
                  {b.consumer.kit.interviews.map((g) => <div key={g.group} className="mt-2 rounded-lg bg-[#FAF9F6] p-3 text-xs"><div className="font-semibold text-[#111318]">{g.group} · {g.count} interviews</div><ul className="mt-1 list-disc space-y-1 pl-4 text-[#3F3F46]">{g.questions.map((q, i) => <li key={i}>{q}</li>)}</ul></div>)}</div>
              </div>
            </details>
          </section>

          <section className={card}>
            <SectionHead k="Method" title="Limits and sources" />
            <ul className="list-disc space-y-1 pl-5 text-xs text-[#3F3F46]">{b.limits.map((l, i) => <li key={i}>{l}</li>)}</ul>
            <details className="mt-3"><summary className="cursor-pointer text-xs font-semibold text-[#2B0D2C]">All {b.sources.length} sources</summary>
              <ol className="mt-2 columns-1 gap-6 text-[11px] text-[#3F3F46] lg:columns-2">{b.sources.map((s) => <li key={s.id} className="mb-1 break-inside-avoid"><span className="font-mono text-[#71717A]">{s.id}</span> <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{s.title}</a> <span className="text-[#71717A]">({s.host})</span></li>)}</ol></details>
            <p className="mt-3 text-[10.5px] text-[#71717A]">Run {new Date(b.generatedAt).toLocaleString('en-IN')} · {(b.stats.elapsedMs / 1000).toFixed(0)}s</p>
          </section>
        </>
      )}
    </div>
  );
}
