'use client';

// Sauce x Sports and fitness thesis (Mesa case). Sourced evidence comes from the research snapshot; the "what to back"
// reading is the analyst's and is labelled as such. Dashboards read every number from the snapshot.
import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import type { EvidenceItem, HypothesisResult, SectorBrief } from '@/lib/radar/sectorBrief';
import { DIMS, SPORTS_DEEP, SPORTS_BACK, SPORTS_DONT, dimLabel, fmtSize, loadSportsBrief, ranked, srcLink } from '@/lib/radar/sauce/sportsCase';
import { card, h2, muted } from './SauceTools';
import { GOLD, GREEN, HBars, Kpi, ORANGE, PLUM, Tile } from './SauceDashKit';

const VERDICT: Record<HypothesisResult['verdict'], { label: string; cls: string; tone: string }> = {
  supported: { label: 'Supported', cls: 'bg-[#E3F1E8] text-[#0E6B3A]', tone: GREEN },
  mixed: { label: 'Mixed', cls: 'bg-[#FBF0D4] text-[#8A5A00]', tone: GOLD },
  contradicted: { label: 'Contradicted', cls: 'bg-[#F9DCD6] text-[#A32D12]', tone: ORANGE },
  insufficient: { label: 'Not enough evidence', cls: 'bg-[#ECEAE3] text-[#52525B]', tone: '#A1A1AA' },
};
const short = (t: string) => t.replace(/^(Emergence of|Expansion of|Digital-First|Participation Economy Driving|New-Age)\s*/i, '').slice(0, 46);
const n0 = (v: number) => Math.round(v).toLocaleString('en-IN');

function Src({ b, id }: { b: SectorBrief; id: string }) {
  const l = srcLink(b, id);
  return l ? <a href={l.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-0.5 text-[#233E39] hover:underline font-mono text-[10.5px]">{id} · {l.label}<ExternalLink className="h-2.5 w-2.5" /></a> : <span className="font-mono text-[10.5px]">{id}</span>;
}

function Quote({ b, e }: { b: SectorBrief; e: EvidenceItem }) {
  return (
    <li className="rounded-lg border border-[#E5E2DC] bg-white p-3 text-xs">
      <div className="flex items-center gap-2">
        <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${e.stance === 'supports' ? 'bg-[#E3F1E8] text-[#0E6B3A]' : 'bg-[#F9DCD6] text-[#A32D12]'}`}>{e.stance}</span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">{e.dimension.replace('_', ' ')}</span>
      </div>
      <p className="mt-1.5 text-[#14171A] leading-relaxed">{e.summary}</p>
      <blockquote className="mt-1.5 border-l-2 border-[#D8D3C8] pl-2.5 text-[#52525B] italic leading-relaxed">“{e.quote.length > 260 ? `${e.quote.slice(0, 257)}…` : e.quote}”</blockquote>
      <div className="mt-1.5"><Src b={b} id={e.sourceId} /></div>
    </li>
  );
}

function Verdict({ h }: { h: HypothesisResult }) {
  const v = VERDICT[h.verdict];
  return <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${v.cls}`}>{v.label}</span>;
}

function Overview({ b, onExplain, go }: { b: SectorBrief; onExplain: (id: string) => void; go: (tab: string) => void }) {
  const rk = ranked(b);
  const withSize = b.segments.filter((s) => s.sizeInrCr);
  const growth = b.segments.filter((s) => s.growthPct !== null && s.growthN >= 2);
  const motive = Object.entries(b.consumer.signals.reduce<Record<string, number>>((a, s) => ({ ...a, [s.motivation]: (a[s.motivation] ?? 0) + 1 }), {})).sort((a, c) => c[1] - a[1]);
  const cls = { early_brand: b.companies.filter((c) => c.class === 'early_brand').length, growth_brand: b.companies.filter((c) => c.class === 'growth_brand').length, incumbent: b.companies.filter((c) => c.class === 'incumbent').length };
  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[#2B0D2C] text-white p-5 sm:p-6">
        <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#E0A526]">Mesa Business Strategy Lab × Sauce VC · India sports and fitness · physical products only</div>
        <h2 className="mt-2 font-display text-2xl sm:text-[28px] leading-tight font-semibold max-w-3xl">
          The next tailwind is recovery and sleep, then gear born in the participation economy, then racket sports that make what they sell.
        </h2>
        <p className="mt-2 text-sm text-white/75 max-w-3xl">
          Six hypotheses were tested against {b.stats.verifiedFacts} verified facts from {b.stats.sources} sources. Digital-first buying is a channel, protein is crowded, and kids’ sport is mixed, so none of those is a thesis today.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => go('sp-back')} className="rounded-lg bg-[#E0A526] hover:bg-[#cf9620] text-[#14171A] px-3 py-1.5 text-xs font-semibold transition">What to back</button>
          <button type="button" onClick={() => go('sp-tailwinds')} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition">See the ranking</button>
          <button type="button" onClick={() => go('copilot')} className="rounded-lg bg-white/15 hover:bg-white/25 px-3 py-1.5 text-xs font-semibold transition">Ask a question</button>
        </div>
      </section>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
        <Kpi value={String(b.stats.sources)} label="sources read" sub={`${b.stats.queries} searches`} />
        <Kpi value={String(b.stats.verifiedFacts)} label="facts verified" sub={`${b.stats.rejectedFacts} claims rejected`} />
        <Kpi value={String(b.hypotheses.length)} label="hypotheses tested" sub={`${b.hypotheses.filter((h) => h.fromBrief).length} from the brief, ${b.hypotheses.filter((h) => !h.fromBrief).length} added`} />
        <Kpi value={String(b.companies.length)} label="companies scouted" sub={`${cls.early_brand} early-stage`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tile title="Tailwind ranking" claim={`${short(rk[0].title)} leads, with ${rk[1] ? short(rk[1].title) : ''} next`} onMath={() => onExplain('call')} where={{ label: 'Composite score out of 100' }}>
          <HBars max={100} data={rk.map((h) => ({ label: `#${h.rank} ${short(h.title)}`, sub: `${VERDICT[h.verdict].label}, ${h.confidence} confidence`, value: h.composite ?? 0, text: String(h.composite), tone: VERDICT[h.verdict].tone }))} />
        </Tile>
        <Tile title="Evidence by dimension" claim="Where each tailwind is strong, and where we have no score" onMath={() => onExplain(`h-${rk[0].id}`)} where={{ label: 'Score = (supports + 1) ÷ (items + 2)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-separate border-spacing-1">
              <thead><tr><th />{DIMS.map((d) => <th key={d} className="font-mono text-[10px] text-[#52525B] font-semibold capitalize">{d}</th>)}</tr></thead>
              <tbody>
                {rk.map((h) => (
                  <tr key={h.id}>
                    <th className="text-left text-[10.5px] font-semibold text-[#111318] pr-1">{short(h.title).slice(0, 26)}</th>
                    {DIMS.map((d) => {
                      const sc = h.scores[d].score;
                      return <td key={d} className="rounded-md text-center font-mono font-semibold py-1.5 text-[#111318]" style={{ background: sc === null ? '#F3F1EB' : sc >= 65 ? '#9FCF9B' : sc >= 45 ? '#F7E7C6' : '#F6D5CB' }} title={`${h.scores[d].supports} support, ${h.scores[d].contradicts} contradict`}>{sc ?? '·'}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-[10.5px] text-[#52525B]">“·” means fewer than two verified items, so no score. Hover a cell for counts.</p>
        </Tile>
        <Tile title="Landscape, ₹ Cr" claim="Activewear and kids’ gear are the biggest physical pools; gyms and clubs are outside the mandate" onMath={() => onExplain(`seg-${withSize[0]?.id ?? 's1'}`)} where={{ label: 'Median of India-scoped sourced figures' }}>
          <HBars data={withSize.sort((a, c) => (c.sizeInrCr ?? 0) - (a.sizeInrCr ?? 0)).map((s) => ({ label: s.name.split(',')[0].slice(0, 34), sub: s.physicalProducts ? undefined : 'outside mandate', value: s.sizeInrCr ?? 0, text: `₹${n0(s.sizeInrCr ?? 0)}`, tone: s.physicalProducts ? PLUM : '#A1A1AA' }))} />
          <p className="mt-2 text-[11px] text-[#52525B]">Sources define categories differently; ranges are on the Landscape tab. Recovery and sleep had no reliable India-scoped size in the sources read.</p>
        </Tile>
        <Tile title="Growth, % a year" claim="Wearables, nutrition and kids’ gear grow fastest in the sources read" onMath={() => onExplain(`seg-${growth[0]?.id ?? 's1'}`)} where={{ label: 'Median across 2+ sourced growth figures' }}>
          <HBars unit="%" data={growth.sort((a, c) => (c.growthPct ?? 0) - (a.growthPct ?? 0)).map((s) => ({ label: s.name.split(',')[0].slice(0, 34), sub: `${s.growthN} sources`, value: s.growthPct ?? 0, text: `${(s.growthPct ?? 0).toFixed(1)}%`, tone: s.physicalProducts ? GREEN : '#A1A1AA' }))} />
        </Tile>
        <Tile title="Why people spend" claim="Health dominates the public signals; community shows up but is small" onMath={() => onExplain('consumer-real')} where={{ label: `${b.consumer.signals.length} sourced quotes, not a survey` }}>
          <HBars data={motive.map(([k, v]) => ({ label: k, value: v, text: String(v), tone: k === 'health' ? GREEN : PLUM }))} />
        </Tile>
        <Tile title="Who is building" claim={`${cls.early_brand} early-stage, ${cls.growth_brand} growth-stage and ${cls.incumbent} incumbent companies found`} onMath={() => onExplain('companies')} where={{ label: 'Class is a model reading of a quote' }}>
          <HBars data={[{ label: 'Early-stage brands', value: cls.early_brand, tone: PLUM }, { label: 'Growth-stage brands', value: cls.growth_brand, tone: GREEN }, { label: 'Incumbents (benchmarks)', value: cls.incumbent, tone: '#A1A1AA' }]} />
        </Tile>
      </div>
    </div>
  );
}

function Tailwinds({ b }: { b: SectorBrief }) {
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className={h2}>Tailwind ranking: which shifts are real, and what each is worth</h2>
        <p className={`${muted} mt-1 max-w-3xl`}>Each hypothesis is scored on four dimensions from verified quotes only. A dimension with fewer than two items is shown as not scored instead of guessed.</p>
      </section>
      {ranked(b).map((h) => {
        const sup = h.evidence.filter((e) => e.stance === 'supports');
        const con = h.evidence.filter((e) => e.stance === 'contradicts');
        return (
          <section key={h.id} className="rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Rank {h.rank} · {h.fromBrief ? 'from the brief' : 'added by the research'} · {h.confidence} confidence</div>
                <h3 className="mt-1 font-display text-lg font-semibold text-[#111318] leading-snug">{h.title}</h3>
                <p className="mt-1 text-sm text-[#3F3F46] max-w-3xl">{h.statement}</p>
              </div>
              <div className="text-right"><div className="font-mono text-3xl font-bold text-[#111318] leading-none">{h.composite}</div><div className="mt-1"><Verdict h={h} /></div></div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {DIMS.map((d) => (
                <div key={d} className="rounded-lg bg-[#FAF8F4] border border-[#EFECE6] p-2.5">
                  <div className="text-[10.5px] text-[#52525B]">{dimLabel(d)}</div>
                  <div className="font-mono text-lg font-bold text-[#111318]">{h.scores[d].score ?? 'not scored'}</div>
                  <div className="text-[10.5px] text-[#71717A]">{h.scores[d].supports} support · {h.scores[d].contradicts} contradict</div>
                </div>
              ))}
            </div>
            {h.productFlow.length > 0 && (
              <div className="mt-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#0E6B3A] font-semibold">Where the money flows into physical products</div>
                <ul className="mt-1.5 grid gap-1.5 lg:grid-cols-2">
                  {h.productFlow.slice(0, 6).map((e, i) => <li key={`${i}${e.quote}`} className="text-xs text-[#14171A] rounded-lg bg-[#F1F7F3] px-2.5 py-1.5"><strong>{e.productCategory || 'product'}</strong>: {e.summary} <Src b={b} id={e.sourceId} /></li>)}
                </ul>
              </div>
            )}
            <details className="mt-3 group">
              <summary className="cursor-pointer text-xs font-semibold text-[#233E39] hover:underline">Evidence: {sup.length} supporting, {con.length} contradicting</summary>
              <ul className="mt-2 grid gap-2 lg:grid-cols-2">{[...con, ...sup].map((e, i) => <Quote key={`${i}${e.sourceId}${e.quote}`} b={b} e={e} />)}</ul>
            </details>
          </section>
        );
      })}
    </div>
  );
}

function Back({ b, go }: { b: SectorBrief; go: (t: string) => void }) {
  const byId = (id: string) => b.hypotheses.find((h) => h.id === id);
  return (
    <div className="space-y-5">
      <section className={card}>
        <h2 className={h2}>What to back: three tailwinds, the kind of company that wins, and who is already building</h2>
        <p className={`${muted} mt-1 max-w-3xl`}>Scores and company names are from the research. “Our read” is the analyst’s judgement and is labelled so. Every recommendation points to a physical product, as the mandate requires.</p>
      </section>
      {SPORTS_BACK.map((p, i) => {
        const h = byId(p.hypothesisId);
        return (
          <section key={p.hypothesisId} className="rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Back #{i + 1}</div>
              {h && <div className="flex items-center gap-2 text-xs"><span className="font-mono font-bold text-[#111318]">Composite {h.composite}</span><Verdict h={h} /><span className="text-[#71717A]">{h.confidence} confidence · {h.distinctSources} sources</span></div>}
            </div>
            <h3 className="mt-1 font-display text-lg font-semibold text-[#111318] leading-snug">{p.name}</h3>
            <p className="mt-1 text-sm text-[#14171A] max-w-3xl">{p.insight}</p>
            <div className="mt-3 grid gap-3 lg:grid-cols-3">
              <div className="rounded-xl bg-[#F1F7F3] p-3"><div className="font-mono text-[10px] uppercase tracking-wider text-[#0E6B3A] font-semibold">Products that benefit</div><ul className="mt-1.5 space-y-1 text-[13px] text-[#14171A] list-disc pl-4">{p.products.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div className="rounded-xl bg-[#FAF8F4] border border-[#EFECE6] p-3"><div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Our read: the company that wins</div><p className="mt-1.5 text-[13px] text-[#14171A]">{p.winner}</p><p className="mt-2 text-[12px] text-[#52525B]"><strong>Repeat:</strong> {p.repeat}</p></div>
              <div className="rounded-xl bg-[#FDF6E7] p-3"><div className="font-mono text-[10px] uppercase tracking-wider text-[#8A5A00] font-semibold">Watch</div><p className="mt-1.5 text-[13px] text-[#14171A]">{p.watch}</p></div>
            </div>
            {h && h.companies.length > 0 && <p className="mt-3 text-xs text-[#3F3F46]"><strong>Already building (from the research):</strong> {h.companies.join(', ')}. <button type="button" onClick={() => go('sp-companies')} className="underline text-[#233E39]">See the evidence</button></p>}
          </section>
        );
      })}
      <section className={card}>
        <h2 className={h2}>What we would not back today</h2>
        <ul className="mt-3 grid gap-3 md:grid-cols-3">
          {SPORTS_DONT.map((d) => { const h = byId(d.hypothesisId); return (
            <li key={d.hypothesisId} className="rounded-xl border border-[#E5E2DC] bg-[#FAF8F4] p-3.5">
              <div className="flex items-center justify-between gap-2"><strong className="text-sm text-[#111318]">{d.name}</strong>{h && <span className="font-mono text-xs font-bold">{h.composite}</span>}</div>
              <p className="mt-1.5 text-[13px] text-[#14171A] leading-relaxed">{d.reason}</p>
            </li>); })}
        </ul>
      </section>
    </div>
  );
}

function Landscape({ b }: { b: SectorBrief }) {
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className={h2}>Landscape: how India’s sports and fitness economy breaks down</h2>
        <p className={`${muted} mt-1 max-w-3xl`}>Sizes are the median of current, India-scoped figures found in sources, kept in their own currency. Where sources disagree the range is shown, because they define the category differently.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-xs">
            <thead><tr className="text-left text-[#3F4542] border-b border-[#E5E2DC]"><th className="py-2 pr-3 font-semibold">Segment</th><th className="py-2 pr-3 font-semibold">Mandate</th><th className="py-2 pr-3 font-semibold">Size (median)</th><th className="py-2 pr-3 font-semibold">Range across sources</th><th className="py-2 pr-3 font-semibold">Growth / yr</th></tr></thead>
            <tbody>
              {b.segments.map((s) => (
                <tr key={s.id} className="border-b border-[#F0EDE6] align-top">
                  <td className="py-2 pr-3"><strong className="text-[#111318]">{s.name}</strong><div className="text-[#71717A] mt-0.5 max-w-xs">{s.description}</div></td>
                  <td className="py-2 pr-3">{s.physicalProducts ? <span className="rounded bg-[#E3F1E8] text-[#0E6B3A] px-1.5 py-0.5 font-semibold">Physical</span> : <span className="rounded bg-[#ECEAE3] text-[#52525B] px-1.5 py-0.5 font-semibold">Demand driver only</span>}</td>
                  <td className="py-2 pr-3 font-mono font-semibold text-[#111318]">{fmtSize(s) ?? 'not established'}</td>
                  <td className="py-2 pr-3 font-mono text-[#3F3F46]">{s.spread.length ? s.spread.map((x) => `${x.currency === 'INR' ? '₹' : '$'}${n0(x.min)}–${n0(x.max)}${x.currency === 'INR' ? ' Cr' : 'M'} (${x.n})`).join(' · ') : 'none'}{s.sourcesDisagree && <span className="ml-1 text-[#8A5A00]">sources disagree</span>}</td>
                  <td className="py-2 pr-3 font-mono">{s.growthPct !== null ? `${s.growthPct.toFixed(1)}% (${s.growthN})` : 'not established'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className={card}>
        <h2 className={h2}>Sourced figures behind each size</h2>
        {b.segments.filter((s) => s.figures.length).map((s) => (
          <details key={s.id} className="mt-2 rounded-lg border border-[#E5E2DC] bg-white px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-[#233E39]">{s.name} · {s.figures.length} figures</summary>
            <ul className="mt-2 space-y-1.5">{s.figures.slice(0, 10).map((f, i) => <li key={`${i}${f.quote}`} className="text-xs text-[#14171A]"><blockquote className="border-l-2 border-[#D8D3C8] pl-2 italic text-[#52525B]">“{f.quote.slice(0, 220)}”</blockquote><Src b={b} id={f.sourceId} /></li>)}</ul>
          </details>
        ))}
      </section>
    </div>
  );
}

function Consumer({ b }: { b: SectorBrief }) {
  const by = b.consumer.signals.reduce<Record<string, typeof b.consumer.signals>>((a, s) => ({ ...a, [s.motivation]: [...(a[s.motivation] ?? []), s] }), {});
  const kit = b.consumer.kit;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-[#E9D9A8] bg-[#FDF6E7] p-4 text-sm text-[#14171A]">
        <strong>Read this first.</strong> These are public signals collected from web sources. No survey or interview has been run yet. The kit below is ready to field; until then the motivation findings are hypotheses with evidence, not primary results.
      </section>
      <section className={card}>
        <h2 className={h2}>Why people participate and spend (public signals)</h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          {Object.entries(by).sort((a, c) => c[1].length - a[1].length).map(([k, list]) => (
            <div key={k} className="rounded-xl border border-[#E5E2DC] bg-white p-3">
              <div className="flex items-center justify-between"><strong className="text-sm capitalize text-[#111318]">{k}</strong><span className="font-mono text-xs text-[#52525B]">{list.length} quotes</span></div>
              <ul className="mt-2 space-y-2">{list.slice(0, 3).map((s, i) => <li key={`${i}${s.quote}`} className="text-xs"><span className="text-[#14171A]">{s.summary}</span> <span className="text-[#71717A]">({s.group})</span><div><Src b={b} id={s.sourceId} /></div></li>)}</ul>
            </div>
          ))}
        </div>
      </section>
      <section className={card}>
        <h2 className={h2}>Fieldwork kit: ready to run</h2>
        <p className={`${muted} mt-1`}>Maps each question to a hypothesis, so results drop straight into the ranking.</p>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Screener</div>
            <ol className="mt-1.5 list-decimal pl-5 space-y-1 text-[13px] text-[#14171A]">{kit.screener.map((q) => <li key={q}>{q}</li>)}</ol>
            <div className="mt-4 font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Interviews ({kit.interviews.reduce((a, i) => a + i.count, 0)})</div>
            {kit.interviews.map((i) => <div key={i.group} className="mt-2 rounded-lg bg-[#FAF8F4] border border-[#EFECE6] p-2.5 text-xs"><strong>{i.group}</strong> <span className="text-[#71717A]">× {i.count}</span><ul className="mt-1 list-disc pl-4 text-[#3F3F46]">{i.questions.slice(0, 3).map((q) => <li key={q}>{q}</li>)}</ul></div>)}
          </div>
          <div>
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5F1138] font-semibold">Survey ({kit.survey.length} questions)</div>
            <ol className="mt-1.5 space-y-1.5 text-[13px] text-[#14171A]">{kit.survey.map((q) => <li key={q.id} className="flex gap-2"><span className="font-mono text-[10.5px] text-[#5F1138] shrink-0 mt-0.5">{q.id} · {q.hypothesisId}</span><span>{q.question}</span></li>)}</ol>
          </div>
        </div>
      </section>
    </div>
  );
}

function Companies({ b }: { b: SectorBrief }) {
  const [f, setF] = useState<'all' | 'early_brand' | 'growth_brand' | 'incumbent'>('all');
  const rows = b.companies.filter((c) => f === 'all' || c.class === f);
  const label = { early_brand: 'Early-stage', growth_brand: 'Growth-stage', incumbent: 'Incumbent', excluded: 'Excluded' } as const;
  return (
    <section className={card}>
      <h2 className={h2}>Companies already building, with the quote that puts them here</h2>
      <p className={`${muted} mt-1 max-w-3xl`}>Physical-product companies only. Stage is a model reading of the quote: confirm funding and traction at the linked source before using a name. Incumbents are benchmarks, not targets.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {(['all', 'early_brand', 'growth_brand', 'incumbent'] as const).map((k) => <button key={k} type="button" onClick={() => setF(k)} className={`rounded-full px-3 py-1 text-xs font-medium transition ${f === k ? 'bg-[#233E39] text-white' : 'border border-[#D8D3C8] bg-white text-[#233E39] hover:bg-[#F3F1EB]'}`}>{k === 'all' ? `All (${b.companies.length})` : label[k]}</button>)}
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs">
          <thead><tr className="text-left text-[#3F4542] border-b border-[#E5E2DC]"><th className="py-2 pr-3 font-semibold">Company</th><th className="py-2 pr-3 font-semibold">Class</th><th className="py-2 pr-3 font-semibold">Makes</th><th className="py-2 pr-3 font-semibold">Traction as reported</th><th className="py-2 pr-3 font-semibold">Evidence</th></tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.name} className="border-b border-[#F0EDE6] align-top">
                <td className="py-2 pr-3 font-semibold text-[#111318]">{c.name.replace(' Private Limited', '')}<div className="font-normal text-[#71717A]">{c.category}</div></td>
                <td className="py-2 pr-3"><span className={`rounded px-1.5 py-0.5 font-semibold ${c.class === 'incumbent' ? 'bg-[#ECEAE3] text-[#52525B]' : c.class === 'growth_brand' ? 'bg-[#E3F1E8] text-[#0E6B3A]' : 'bg-[#EFE3F0] text-[#5F1138]'}`}>{label[c.class]}</span></td>
                <td className="py-2 pr-3 text-[#14171A] max-w-[14rem]">{c.makes}</td>
                <td className="py-2 pr-3 text-[#3F3F46] max-w-[16rem]">{c.traction || c.stage || 'not stated'}</td>
                <td className="py-2 pr-3">{c.evidence.slice(0, 2).map((e) => <div key={e.sourceId}><Src b={b} id={e.sourceId} /></div>)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Method({ b }: { b: SectorBrief }) {
  const steps = [
    ['Plan', 'A model turns the case brief into segments, hypotheses (the four in the brief plus two it added), and search queries.'],
    ['Search', `${b.stats.queries} web searches, ${b.stats.sources} unique sources read.`],
    ['Extract', 'A model reads each source excerpt and proposes figures, evidence, companies and consumer signals, each with a verbatim quote.'],
    ['Verify in code', `A quote must appear in its source word for word, units and scale are checked, and implausible figures are dropped. ${b.stats.rejectedFacts} were rejected; ${b.stats.verifiedFacts} kept.`],
    ['Score in code', 'Each dimension = (supports + 1) ÷ (items + 2) when there are two or more items. Composite is the weighted mean of the dimensions scored.'],
    ['Rank and write', 'Hypotheses are ranked by composite. The analyst’s reading is added separately and labelled.'],
  ];
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className={h2}>How this thesis was built</h2>
        <ol className="mt-3 space-y-2">{steps.map(([t, d], i) => <li key={t} className="flex gap-3"><span className="font-mono text-xs font-bold text-[#5F1138] w-5">{i + 1}</span><div className="text-sm text-[#14171A]"><strong>{t}.</strong> {d}</div></li>)}</ol>
        <p className="mt-3 text-xs text-[#52525B]">Run on {new Date(b.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} in {Math.round(b.stats.elapsedMs / 1000)} seconds by this platform’s research engine.</p>
      </section>
      <section className={card}>
        <h2 className={h2}>Limits, stated plainly</h2>
        <ul className="mt-2 list-disc pl-5 space-y-1.5 text-sm text-[#14171A]">{b.limits.map((l) => <li key={l}>{l}</li>)}</ul>
      </section>
    </div>
  );
}

/** A full sub-sector research run, shown in depth: tailwinds with evidence, landscape, consumer signals, companies and every source. */
function DeepDive({ b, name }: { b: SectorBrief; name: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? b.sources : b.sources.slice(0, 25);
  return (
    <div className="space-y-5">
      <section className={card}>
        <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">Deep dive · its own research run</div>
        <h2 className={`${h2} mt-1`}>{name}</h2>
        <div className="mt-3 grid gap-3 grid-cols-2 md:grid-cols-4">
          <Kpi value={String(b.stats.queries)} label="web searches" />
          <Kpi value={String(b.stats.sources)} label="sources read" />
          <Kpi value={String(b.stats.verifiedFacts)} label="verified facts" sub={`${b.stats.rejectedFacts} rejected`} />
          <Kpi value={String(b.companies.filter((c) => c.class !== 'excluded').length)} label="companies found" />
        </div>
        <p className="mt-3 text-xs text-[#52525B]">Every figure and quote below was checked against its source in code. Run {new Date(b.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>
      </section>
      <Tailwinds b={b} />
      <Landscape b={b} />
      <Consumer b={b} />
      <Companies b={b} />
      <section className={card}>
        <h2 className={h2}>Every source read ({b.sources.length})</h2>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2 text-xs">{shown.map((s) => <li key={s.id} className="truncate"><a href={s.url} target="_blank" rel="noreferrer noopener" className="text-[#233E39] hover:underline"><span className="font-mono text-[10.5px] mr-1.5">{s.id}</span>{s.title || s.host}</a></li>)}</ul>
        {b.sources.length > 25 && <button type="button" onClick={() => setAll((v) => !v)} className="mt-3 rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#233E39] hover:bg-[#F3F1EB]">{all ? 'Show fewer' : `Show all ${b.sources.length}`}</button>}
      </section>
    </div>
  );
}

function DeepLoader({ id }: { id: string }) {
  const [b, setB] = useState<SectorBrief | null>(null);
  useEffect(() => { let live = true; setB(null); void SPORTS_DEEP[id]?.load().then((x) => { if (live) setB(x); }); return () => { live = false; }; }, [id]);
  if (!b) return <div className="flex items-center gap-2 text-xs text-[#3F4542]"><Loader2 className="h-4 w-4 animate-spin" /> Loading the research…</div>;
  return <DeepDive b={b} name={SPORTS_DEEP[id].name} />;
}

export function SauceSportsView({ tab, onExplain, go }: { tab: string; onExplain: (id: string) => void; go: (tab: string) => void }) {
  const [b, setB] = useState<SectorBrief | null>(null);
  useEffect(() => { let live = true; void loadSportsBrief().then((x) => { if (live) setB(x); }); return () => { live = false; }; }, []);
  const body = useMemo(() => {
    if (!b) return null;
    switch (tab) {
      case 'sp-overview': return <Overview b={b} onExplain={onExplain} go={go} />;
      case 'sp-tailwinds': return <Tailwinds b={b} />;
      case 'sp-back': return <Back b={b} go={go} />;
      case 'sp-landscape': return <Landscape b={b} />;
      case 'sp-consumer': return <Consumer b={b} />;
      case 'sp-companies': return <Companies b={b} />;
      case 'sp-method': return <Method b={b} />;
      default: return null;
    }
  }, [b, tab, onExplain, go]);
  if (tab.startsWith('sp-d-') && SPORTS_DEEP[tab.slice(5)]) return <DeepLoader id={tab.slice(5)} />;
  if (!b) return <div className="flex items-center gap-2 text-xs text-[#3F4542]"><Loader2 className="h-4 w-4 animate-spin" /> Loading the research…</div>;
  return body;
}
