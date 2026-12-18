'use client';

// Demand Gaps: a research workspace for students and mentors. Explore ranked pockets of underserved demand,
// open a dossier with sourced evidence, ask a buddy that answers only from verified quotes, and keep a shortlist.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Download, ExternalLink, Loader2, Search, Send, Trash2 } from 'lucide-react';
import { DEMAND_BAR, SUPPLY_BAR, VERTICALS, pocketsFromBrief, rankPockets, type Pocket, type VerticalId } from '@/lib/radar/demandGaps';
import { loadAllSnapshots } from '@/lib/radar/demand/snapshots';
import { buildCorpus, retrieve } from '@/lib/radar/demand/ask';
import { marketRows, marketSeries, type MarketSeries } from '@/lib/radar/demand/forecast';
import type { SectorBrief } from '@/lib/radar/sectorBrief';
import type { SupplyMap } from '@/lib/radar/demand/supply';
import { srcLink } from '@/lib/radar/sauce/sportsCase';
import { Kpi } from './sauce/SauceDashKit';
import { CompareTable, MatchMe, STEPS, Tracker, emptyProgress, type Progress } from './DemandGapsTools';

type Tab = 'research' | 'explore' | 'match' | 'ask' | 'shortlist' | 'method';
interface MyRun { id: string; topic: string; vertical: string; geography: string; createdAt: string; brief: SectorBrief; supply: SupplyMap; warning?: string }
type Snap = Awaited<ReturnType<typeof loadAllSnapshots>>[number];
interface Src { n: number; pocket: string; stance: string | null; summary: string; quote: string; url: string; host: string; date: string }
interface Msg { role: 'user' | 'buddy'; text: string; sources?: Src[]; cited?: number[]; mode?: string }

const SAVED = 'demand-gaps:shortlist';
const RUNS = 'demand-gaps:runs';
const PROG = 'demand-gaps:progress';
const PLUM = '#2B0D2C';
const card = 'rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#233E39] hover:bg-[#F3F1EB] disabled:opacity-50';
const vname = (id: string) => (id === 'custom' ? 'My research' : VERTICALS.find((v) => v.id === id)?.name ?? id);

function Matrix({ pockets, selected, onSelect }: { pockets: Pocket[]; selected: string | null; onSelect: (id: string) => void }) {
  const W = 560, H = 280, L = 44, B = 34, T = 10, R = 12;
  const maxS = Math.max(8, ...pockets.map((p) => p.supply)) + 1;
  const x = (s: number) => L + (s / maxS) * (W - L - R);
  const y = (d: number) => T + (1 - d / 100) * (H - T - B);
  const jit = (id: string) => ((id.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % 7) - 3) * 2.2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Demand versus supply for each pocket" className="w-full h-auto">
      <rect x={L} y={T} width={x(SUPPLY_BAR + 0.5) - L} height={y(DEMAND_BAR) - T} fill="#E3F1E8" />
      <line x1={L} y1={y(DEMAND_BAR)} x2={W - R} y2={y(DEMAND_BAR)} stroke="#A1A1AA" strokeDasharray="4 3" />
      <line x1={x(SUPPLY_BAR + 0.5)} y1={T} x2={x(SUPPLY_BAR + 0.5)} y2={H - B} stroke="#A1A1AA" strokeDasharray="4 3" />
      <text x={L + 6} y={T + 14} fontSize="10" fill="#0E6B3A" fontWeight="600">Underserved zone</text>
      <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="#52525B" /><line x1={L} y1={T} x2={L} y2={H - B} stroke="#52525B" />
      {[0, 25, 50, 75, 100].map((d) => <text key={d} x={L - 6} y={y(d) + 3} fontSize="9" textAnchor="end" fill="#52525B">{d}</text>)}
      {Array.from({ length: maxS + 1 }, (_, s) => s).filter((s) => s % 2 === 0).map((s) => <text key={s} x={x(s)} y={H - B + 13} fontSize="9" textAnchor="middle" fill="#52525B">{s}</text>)}
      <text x={(L + W) / 2} y={H - 4} fontSize="10" textAnchor="middle" fill="#52525B">Companies already serving it (supply)</text>
      <text x={12} y={(T + H - B) / 2} fontSize="10" textAnchor="middle" fill="#52525B" transform={`rotate(-90 12 ${(T + H - B) / 2})`}>Demand score</text>
      {pockets.filter((p) => p.demand !== null).map((p) => (
        <circle key={p.id} cx={x(p.supply) + jit(p.id)} cy={y(p.demand as number)} r={selected === p.id ? 8 : 6} tabIndex={0} role="button" aria-label={p.title}
          fill={p.underserved ? '#233E39' : '#A1A1AA'} stroke={selected === p.id ? PLUM : '#fff'} strokeWidth={selected === p.id ? 2.5 : 1.5} className="cursor-pointer"
          onClick={() => onSelect(p.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect(p.id); }}><title>{p.title}</title></circle>
      ))}
    </svg>
  );
}

function briefMd(p: Pocket, plan?: string): string {
  const v = VERTICALS.find((x) => x.id === p.vertical) ?? null;
  const ev = p.hypothesis.evidence.filter((e) => e.stance === 'supports').slice(0, 5);
  return [`# Project brief: ${p.title}`, '', `Vertical: ${vname(p.vertical)} · Demand ${p.demand ?? 'n/a'} · ${p.supply} already serving · ${p.sources} sources · ${p.confidence} confidence`, '', p.statement, '', '## Evidence (verified quotes)',
    ...ev.map((e) => `- ${e.summary}\n  > "${e.quote}" (${srcLink(p.brief, e.sourceId)?.url ?? e.sourceId})`), '', p.supplyNames.length ? `## Already serving\n${p.supplyNames.join(', ')}` : '', '',
    ...(plan ? ['', '## Suggested plan (AI-written from the evidence above; check before relying on it)', plan] : []),
    ...(v ? ['## How a student team could start (guidance, not sourced)', `- Skills: ${v.build.skills}`, `- First version: ${v.build.firstVersion}`, `- First users: ${v.build.firstUsers}`] : [])].join('\n');
}

function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

function runReport(r: MyRun): string {
  const ps = rankPockets(pocketsFromBrief(r.brief, 'custom', r.topic, r.supply));
  const m = marketRows(r.brief);
  return [`# Demand Gaps report: ${r.topic}`, '', `Researched ${r.createdAt.slice(0, 10)} · ${r.brief.stats.queries} searches · ${r.brief.stats.sources} sources · ${r.brief.stats.verifiedFacts} verified facts (${r.brief.stats.rejectedFacts} rejected)`,
    'Every claim below has a quote checked against its source page. Scores are computed in code. A pocket is underserved when demand is at least 65, at most 3 products serve it, and confidence is not low.', '',
    r.warning ? `Note: ${r.warning}\n` : '', `## Summary\n${ps.filter((p) => p.underserved).length} underserved of ${ps.length} pockets.`, '',
    ...(m.length ? ['## Market size and forecast (sourced figures only)', ...m.map((x) => `- ${x.segment}: ${x.size} ${x.unit}${x.growthPct != null ? `, ${x.growthPct}% a year; compounded ${x.in3y} in 3 years, ${x.in5y} in 5 years` : ', no sourced growth rate so no forecast'}`), ''] : []),
    ...ps.map((p) => briefMd(p)), ''].join('\n');
}

/** Dated size figures, each a dot with its source. Sources define a market differently, so dots are never joined into one line. */
function TrendDots({ series, brief }: { series: MarketSeries; brief: SectorBrief }) {
  const W = 360, H = 96, L = 8, R = 8, T = 8, B = 20;
  const ys = series.points.map((p) => p.year); const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const vs = series.points.map((p) => Math.log10(Math.max(p.value, 0.01))); const v0 = Math.min(...vs), v1 = Math.max(...vs);
  const x = (y: number) => L + ((y - y0) / Math.max(1, y1 - y0)) * (W - L - R);
  const yy = (v: number) => T + (1 - (Math.log10(Math.max(v, 0.01)) - v0) / Math.max(0.3, v1 - v0)) * (H - T - B);
  return (
    <div className="rounded-lg border border-[#EFECE6] p-2">
      <div className="text-xs font-semibold text-[#111318]">{series.segment} <span className="font-normal text-[#52525B]">({series.unit}, log scale)</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full h-auto" role="img" aria-label={`Dated size figures for ${series.segment}`}>
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="#A1A1AA" />
        {[y0, y1].map((y) => <text key={y} x={x(y)} y={H - 6} fontSize="9" textAnchor={y === y0 ? 'start' : 'end'} fill="#52525B">{y}</text>)}
        {series.points.map((p) => <circle key={`${p.year}-${p.sourceId}`} cx={x(p.year)} cy={yy(p.value)} r={5} fill={p.kind === 'current' ? '#233E39' : '#fff'} stroke="#233E39" strokeWidth={2}><title>{`${p.year}: ${Math.round(p.value).toLocaleString('en-IN')} ${series.unit} (${p.kind}, ${brief.sources.find((s) => s.id === p.sourceId)?.host ?? p.sourceId})`}</title></circle>)}
      </svg>
    </div>
  );
}

const DIM_LABEL: Record<string, string> = { strength: 'Strength of need', size: 'Market size', durability: 'Durability', breadth: 'Breadth of evidence' };
function ScoreBars({ p }: { p: Pocket }) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {(['strength', 'size', 'durability', 'breadth'] as const).map((d) => {
        const sc = p.hypothesis.scores[d];
        return (
          <div key={d} className="rounded-lg border border-[#EFECE6] p-2">
            <div className="flex justify-between text-xs"><span className="font-semibold text-[#111318]">{DIM_LABEL[d]}</span><span className="font-mono text-[#52525B]">{sc.score ?? 'n/a'}</span></div>
            <div className="mt-1 h-1.5 rounded bg-[#ECEAE3]" role="img" aria-label={`${DIM_LABEL[d]} ${sc.score ?? 'no score'} out of 100`}><div className="h-1.5 rounded bg-[#233E39]" style={{ width: `${sc.score ?? 0}%` }} /></div>
            <div className="mt-1 font-mono text-[10px] text-[#71717A]">{sc.supports} for · {sc.contradicts} against</div>
          </div>
        );
      })}
    </div>
  );
}

function Dossier({ p, saved, onSave, onAsk }: { p: Pocket; saved: boolean; onSave: () => void; onAsk: () => void }) {
  const [all, setAll] = useState(false);
  const [plan, setPlan] = useState('');
  const [planBusy, setPlanBusy] = useState(false);
  const [planErr, setPlanErr] = useState('');
  const v = VERTICALS.find((x) => x.id === p.vertical) ?? null;
  const market = useMemo(() => marketRows(p.brief), [p.brief]);
  const series = useMemo(() => marketSeries(p.brief), [p.brief]);
  useEffect(() => { setPlan(''); setPlanErr(''); }, [p.id]);
  const makePlan = async () => {
    setPlanBusy(true); setPlanErr('');
    try {
      const res = await fetch('/api/demand-gaps/plan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: p.title, statement: p.statement, vertical: p.vertical, evidence: p.hypothesis.evidence.slice(0, 8), serving: p.supplyNames }) });
      const j = (await res.json().catch(() => ({}))) as { plan?: string; error?: string };
      if (!res.ok || !j.plan) throw new Error(j.error || `Failed (${res.status}).`);
      setPlan(j.plan);
    } catch (e) { setPlanErr(e instanceof Error ? e.message : 'Failed.'); } finally { setPlanBusy(false); }
  };
  const ev = [...p.hypothesis.evidence].sort((a, b) => Number(b.stance === 'supports') - Number(a.stance === 'supports'));
  const shown = all ? ev : ev.slice(0, 6);
  return (
    <div className={card}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">{p.underserved ? 'Underserved pocket' : 'Not flagged'} · {vname(p.vertical)} · {p.origin}</div>
          <h3 className="font-display text-lg font-semibold text-[#111318] leading-snug">{p.title}</h3>
        </div>
        <span className="rounded-lg bg-[#111318] px-2.5 py-1 font-mono text-xs font-semibold text-white">Demand {p.demand ?? 'n/a'}</span>
      </div>
      <p className="mt-2 text-sm text-[#3F3F46]">{p.statement}</p>
      <p className="mt-2 text-xs text-[#52525B]">{p.underserved ? `Flagged because demand ${p.demand} ≥ ${DEMAND_BAR}, only ${p.supply} products found serving it (limit ${SUPPLY_BAR}), and confidence is ${p.confidence}.` : `Not flagged: needs demand ≥ ${DEMAND_BAR}, ≤ ${SUPPLY_BAR} serving and medium or high confidence. This one has demand ${p.demand ?? 'n/a'}, ${p.supply} already serving, ${p.confidence} confidence.`}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn} onClick={onSave}>{saved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}{saved ? 'In shortlist' : 'Add to shortlist'}</button>
        <button type="button" className={btn} onClick={onAsk}>Ask the buddy about this</button>
        <button type="button" className={btn} disabled={planBusy} onClick={() => void makePlan()}>{planBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}Make a 6-week plan</button>
        <button type="button" className={btn} onClick={() => download(`project-brief-${p.hypothesis.id}.md`, briefMd(p, plan), 'text/markdown')}><Download className="h-3.5 w-3.5" />Project brief (.md)</button>
      </div>
      <div className="mt-3 grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Kpi value={String(p.supports)} label="evidence for" /><Kpi value={String(p.contradicts)} label="evidence against" />
        <Kpi value={String(p.sources)} label="distinct sources" sub={`${p.confidence} confidence`} /><Kpi value={String(p.supply)} label="already serving" />
      </div>
      <ScoreBars p={p} />
      <div className="mt-3">
        <div className="text-xs font-semibold text-[#111318]">Already serving this need ({p.supply}): <span className={p.crowding === 'open' ? 'text-[#0E6B3A]' : p.crowding === 'crowded' ? 'text-[#A32D12]' : 'text-[#8A5A00]'}>{p.crowding === 'open' ? 'open field' : p.crowding === 'crowded' ? 'crowded' : 'contested'}</span></div>
        {p.supplyItems.length > 0 ? (
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">{p.supplyItems.map((i) => (
            <li key={i.name} className="rounded-lg border border-[#E5E2DC] p-2 text-xs"><b className="text-[#111318]">{i.name}</b> <span className="text-[#52525B]">{i.makes}</span>
              <a href={i.url} target="_blank" rel="noreferrer noopener" title={i.quote} className="ml-1 inline-flex items-center gap-0.5 font-mono text-[10px] text-[#233E39] hover:underline">{i.host}<ExternalLink className="h-2.5 w-2.5" /></a></li>))}</ul>
        ) : p.supplyNames.length > 0 ? <p className="mt-1 text-xs text-[#52525B]">{p.supplyNames.join(', ')}</p> : <p className="mt-1 text-xs text-[#8A5A00]">No product found serving this in the sources searched. That can mean a real gap or a missed search, so look for competitors yourself before you trust it.</p>}
      </div>
      {planErr && <p role="alert" className="mt-3 text-xs text-[#A32D12]">{planErr}</p>}
      {plan && <div className="mt-3 rounded-lg border border-[#233E39] p-3"><div className="font-mono text-[10px] uppercase tracking-wider text-[#233E39] font-semibold">Suggested plan · written from the evidence below, check before relying on it</div><p className="mt-1.5 whitespace-pre-wrap text-sm text-[#14171A]">{plan.replace(/\*\*/g, '')}</p></div>}
      {v && <div className="mt-3 rounded-lg bg-[#F5F2EB] p-3 text-xs text-[#3F3F46]"><b>If you build here</b> (guidance, not sourced): skills {v.build.skills}. First version: {v.build.firstVersion}. First users: {v.build.firstUsers}.</div>}
      {market.length > 0 && (
        <div className="mt-3 rounded-lg border border-[#E5E2DC] p-3">
          <div className="text-xs font-semibold text-[#111318]">Market size and forecast (only figures a source states)</div>
          <div className="mt-1.5 overflow-x-auto"><table className="w-full text-left text-xs">
            <thead><tr className="font-mono text-[10px] uppercase text-[#71717A]"><th className="py-1 pr-3">Segment</th><th className="pr-3">Size now</th><th className="pr-3">Sourced growth</th><th className="pr-3">In 3 years</th><th>In 5 years</th></tr></thead>
            <tbody>{market.map((m) => (<tr key={m.segment} className="border-t border-[#EFECE6]"><td className="py-1.5 pr-3 font-semibold text-[#111318]">{m.segment}{m.disagree ? ' *' : ''}</td><td className="pr-3">{m.size.toLocaleString('en-IN')} {m.unit}</td><td className="pr-3">{m.growthPct != null ? `${m.growthPct}% a year (${m.growthN} source${m.growthN === 1 ? '' : 's'})` : 'none found'}</td><td className="pr-3">{m.in3y != null ? m.in3y.toLocaleString('en-IN') : 'no forecast'}</td><td>{m.in5y != null ? m.in5y.toLocaleString('en-IN') : 'no forecast'}</td></tr>))}</tbody>
          </table></div>
          {series.length > 0 && (
            <div className="mt-3">
              <div className="text-xs font-semibold text-[#111318]">Dated figures from sources (hover a dot for the source)</div>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2">{series.map((x) => <TrendDots key={x.segment} series={x} brief={p.brief} />)}</div>
              <p className="mt-1 text-[11px] text-[#52525B]">Solid dot: a figure for a year that has happened. Hollow dot: a source’s forecast. Sources define markets differently, so figures for the same year can disagree and are not joined into a line.</p>
            </div>
          )}
          <p className="mt-1.5 text-[11px] text-[#52525B]">Projection = sourced size compounded at the sourced growth rate, not a model. A segment with no sourced growth rate gets no forecast. * sources disagree on size. Size and growth are for the whole segment, not for this one pocket.</p>
        </div>
      )}
      <ul className="mt-3 space-y-2">
        {shown.map((e, i) => {
          const l = srcLink(p.brief, e.sourceId);
          return (
            <li key={i} className="rounded-lg border border-[#E5E2DC] p-3 text-xs">
              <span className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${e.stance === 'supports' ? 'bg-[#E3F1E8] text-[#0E6B3A]' : 'bg-[#F9DCD6] text-[#A32D12]'}`}>{e.stance}</span>
              <p className="mt-1.5 text-[#14171A]">{e.summary}</p>
              <blockquote className="mt-1.5 border-l-2 border-[#D8D3C8] pl-2.5 italic text-[#52525B]">“{e.quote.length > 260 ? `${e.quote.slice(0, 257)}…` : e.quote}”</blockquote>
              {l && <a href={l.url} target="_blank" rel="noreferrer noopener" className="mt-1.5 inline-flex items-center gap-0.5 font-mono text-[10.5px] text-[#233E39] hover:underline">{l.label}<ExternalLink className="h-2.5 w-2.5" /></a>}
            </li>
          );
        })}
      </ul>
      {ev.length > 6 && <button type="button" className={`${btn} mt-3`} onClick={() => setAll((x) => !x)}>{all ? 'Show fewer' : `Show all ${ev.length} pieces of evidence`}</button>}
    </div>
  );
}

function Ask({ seed, vertical, onSeedUsed, runs }: { seed: string; vertical: VerticalId | 'all'; onSeedUsed: () => void; runs: MyRun[] }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const extraFor = (question: string) => {
    if (!runs.length) return [];
    const hits = retrieve(buildCorpus(runs.map((r) => ({ vertical: 'custom', run: r.topic, brief: r.brief, supply: r.supply }))), question, null, 6);
    return hits.map((h) => ({ pocket: h.pocket, stance: h.stance, summary: h.summary, quote: h.quote, url: h.url, host: h.host, date: h.date }));
  };
  const ask = async (text: string) => {
    const question = text.trim(); if (!question || busy) return;
    const history = msgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: question }]); setQ(''); setBusy(true);
    try {
      const res = await fetch('/api/demand-gaps/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, vertical: vertical === 'all' ? undefined : vertical, history, extra: extraFor(question) }) });
      const j = (await res.json().catch(() => ({}))) as { answer?: string; error?: string; sources?: Src[]; cited?: number[]; mode?: string };
      setMsgs((m) => [...m, { role: 'buddy', text: j.answer || j.error || `Something went wrong (${res.status}).`, sources: j.sources, cited: j.cited, mode: j.mode }]);
    } catch { setMsgs((m) => [...m, { role: 'buddy', text: 'Could not reach the server. Try again.' }]); }
    finally { setBusy(false); }
  };
  useEffect(() => { if (seed) { onSeedUsed(); void ask(seed); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [seed]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [msgs, busy]);
  const chips = ['Which problems do students in India struggle to solve with existing apps?', 'What do customers complain about in baby and kids products?', 'Where are small businesses still doing work by hand?', 'What could a 4-person student team build in 6 weeks?'];
  return (
    <div className={card}>
      <h2 className="font-display text-lg font-semibold text-[#111318]">Ask the buddy</h2>
      <p className="mt-1 text-xs text-[#52525B]">Answers come only from verified, dated quotes in the research. Every sentence cites its source, and if the research has nothing on your question the buddy says so instead of guessing.</p>
      {msgs.length === 0 && <div className="mt-3 flex flex-wrap gap-2">{chips.map((c) => <button key={c} type="button" className={btn} onClick={() => void ask(c)}>{c}</button>)}</div>}
      <div className="mt-3 space-y-3">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'text-right' : ''}>
            <div className={`inline-block max-w-full rounded-xl px-3 py-2 text-sm text-left ${m.role === 'user' ? 'bg-[#2B0D2C] text-white' : 'bg-[#F5F2EB] text-[#14171A]'}`}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.mode && <p className="mt-1 font-mono text-[10px] text-[#71717A]">{m.mode === 'checked-citations' ? 'citations checked against the evidence' : 'showing evidence only'}</p>}
            </div>
            {m.sources && m.sources.length > 0 && (
              <ol className="mt-2 space-y-1.5 text-left">
                {m.sources.map((s) => (
                  <li key={s.n} className={`rounded-lg border p-2.5 text-xs ${m.cited?.includes(s.n) ? 'border-[#233E39]' : 'border-[#E5E2DC]'}`}>
                    <span className="font-mono text-[10.5px] font-semibold text-[#233E39]">[{s.n}]</span> <span className="text-[#14171A]">{s.summary}</span>
                    <blockquote className="mt-1 border-l-2 border-[#D8D3C8] pl-2 italic text-[#52525B]">“{s.quote.length > 220 ? `${s.quote.slice(0, 217)}…` : s.quote}”</blockquote>
                    <a href={s.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-flex items-center gap-0.5 font-mono text-[10.5px] text-[#233E39] hover:underline">{s.host} · {s.date}<ExternalLink className="h-2.5 w-2.5" /></a>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-xs text-[#3F4542]"><Loader2 className="h-4 w-4 animate-spin" /> Reading the evidence…</div>}
        <div ref={end} />
      </div>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Ask about a market, a user group or a problem…" aria-label="Your question" className="min-w-0 flex-1 rounded-lg border border-[#D8D3C8] bg-white px-3 py-2 text-sm" />
        <button type="submit" disabled={busy || q.trim().length < 4} className="inline-flex items-center gap-1.5 rounded-lg bg-[#233E39] px-4 py-2 text-sm font-semibold text-white hover:bg-[#192E2A] disabled:opacity-50"><Send className="h-4 w-4" />Ask</button>
      </form>
    </div>
  );
}

export function DemandGapsView() {
  const [tab, setTab] = useState<Tab>('research');
  const [runs, setRuns] = useState<MyRun[]>([]);
  const [topic, setTopic] = useState('');
  const [rvert, setRvert] = useState<VerticalId>('custom');
  const [rbusy, setRbusy] = useState(false);
  const [rerr, setRerr] = useState('');
  const [note, setNote] = useState('');
  const [secs, setSecs] = useState(0);
  const [snaps, setSnaps] = useState<Snap[] | null>(null);
  const [vf, setVf] = useState<VerticalId | 'all'>('all');
  const [only, setOnly] = useState(false);
  const [text, setText] = useState('');
  const [sort, setSort] = useState<'best' | 'demand' | 'supply' | 'evidence'>('best');
  const [sel, setSel] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [seed, setSeed] = useState('');
  const [cmp, setCmp] = useState<string[]>([]);
  const [prog, setProg] = useState<Record<string, Progress>>({});

  useEffect(() => {
    void loadAllSnapshots().then(setSnaps);
    try { setSaved(JSON.parse(window.localStorage.getItem(SAVED) || '[]') as string[]); } catch { /* ignore corrupt */ }
    try { setRuns(JSON.parse(window.localStorage.getItem(RUNS) || '[]') as MyRun[]); } catch { /* ignore corrupt */ }
    try { setProg(JSON.parse(window.localStorage.getItem(PROG) || '{}') as Record<string, Progress>); } catch { /* ignore corrupt */ }
  }, []);
  const saveRuns = (next: MyRun[]) => {
    let keep = next.slice(0, 8);
    for (;;) { try { window.localStorage.setItem(RUNS, JSON.stringify(keep)); break; } catch { if (keep.length <= 1) break; keep = keep.slice(0, -1); } }
    setRuns(keep);
  };
  useEffect(() => { if (!rbusy) return; setSecs(0); const t = window.setInterval(() => setSecs((x) => x + 1), 1000); return () => window.clearInterval(t); }, [rbusy]);
  const research = async (t: string, force = false) => {
    const q = t.trim(); if (q.length < 3 || rbusy) return;
    const have = runs.find((r) => r.topic.toLowerCase() === q.toLowerCase());
    if (have && !force) { setTopic(''); setVf('custom'); setSel(null); setNote(`You already researched “${have.topic}” on ${have.createdAt.slice(0, 10)}. Opening it. Use Run again to refresh it.`); setTab('explore'); return; }
    setRbusy(true); setRerr(''); setNote('');
    const ctl = new AbortController(); const timer = window.setTimeout(() => ctl.abort(), 290_000);
    try {
      const res = await fetch('/api/demand-gaps/research', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: q, vertical: rvert }), signal: ctl.signal });
      const j = (await res.json().catch(() => ({}))) as { brief?: SectorBrief; supply?: SupplyMap; topic?: string; vertical?: string; geography?: string; createdAt?: string; warning?: string; error?: string };
      if (res.status === 429) throw new Error('You have used the research limit for now. Wait a few minutes and try again.');
      if (res.status === 401 || res.status === 403) throw new Error('Your session expired. Reload the page and try again.');
      if (!res.ok || !j.brief) throw new Error(j.error || `The research failed (${res.status}). Please try again.`);
      const run: MyRun = { id: `run-${Date.now()}`, topic: j.topic || q, vertical: j.vertical || rvert, geography: j.geography || 'India', createdAt: j.createdAt || new Date().toISOString(), brief: j.brief, supply: j.supply ?? {}, warning: j.warning || undefined };
      saveRuns([run, ...runs.filter((r) => r.topic.toLowerCase() !== run.topic.toLowerCase())]);
      setTopic(''); setVf('custom'); setSel(null); setNote(j.warning || ''); setTab('explore');
    } catch (e) { setRerr(e instanceof DOMException && e.name === 'AbortError' ? 'This took too long and was stopped. Try a narrower topic.' : e instanceof TypeError ? 'Could not reach the server. Check your connection and try again.' : e instanceof Error ? e.message : 'The research failed.'); }
    finally { window.clearTimeout(timer); setRbusy(false); }
  };
  const setProgress = (id: string, p: Progress) => { const next = { ...prog, [id]: p }; setProg(next); try { window.localStorage.setItem(PROG, JSON.stringify(next)); } catch { /* storage full: keep in memory */ } };
  const persist = (ids: string[]) => { setSaved(ids); window.localStorage.setItem(SAVED, JSON.stringify(ids)); };

  const all = useMemo(() => rankPockets([...(snaps ?? []).flatMap((s) => pocketsFromBrief(s.brief, s.vertical as VerticalId, s.run, s.supply)), ...runs.flatMap((r) => pocketsFromBrief(r.brief, 'custom', r.topic, r.supply).map((p) => ({ ...p, id: `${r.id}:${p.id}` })))]), [snaps, runs]);
  const list = useMemo(() => {
    const t = text.trim().toLowerCase();
    const f = all.filter((p) => (vf === 'all' || p.vertical === vf) && (!only || p.underserved) && (!t || `${p.title} ${p.statement}`.toLowerCase().includes(t)));
    if (sort === 'demand') return [...f].sort((a, b) => (b.demand ?? -1) - (a.demand ?? -1));
    if (sort === 'supply') return [...f].sort((a, b) => a.supply - b.supply || (b.demand ?? -1) - (a.demand ?? -1));
    if (sort === 'evidence') return [...f].sort((a, b) => b.sources - a.sources);
    return f;
  }, [all, vf, only, text, sort]);
  const selected = all.find((p) => p.id === sel) ?? list[0] ?? null;
  const mine = all.filter((p) => saved.includes(p.id));
  const toggle = (id: string) => persist(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]);
  const tabs: Array<[Tab, string]> = [['research', 'Research a topic'], ['explore', 'Explore pockets'], ['match', 'Match me'], ['ask', 'Ask the buddy'], ['shortlist', `My shortlist (${saved.length})`], ['method', 'Method and sources']];

  return (
    <div className="space-y-5">
      <header className="max-w-3xl">
        <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#5F1138] font-semibold">Intelligence layer</div>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold leading-tight text-[#111318]">Demand Gaps: what to build next, backed by sources</h1>
        <p className="mt-2 text-sm text-[#3F3F46]">Pockets of underserved demand in consumer brands, consumer mobile and SMB AI in India. Each one shows real quotes with links and dates, how many companies already serve it, and a score you can recompute. Built for students picking a project and mentors guiding them.</p>
      </header>

      <div role="tablist" aria-label="Sections" className="flex flex-wrap gap-1.5">
        {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => setTab(id)} className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${tab === id ? 'bg-[#2B0D2C] text-white' : 'border border-[#E5E2DC] bg-white text-[#3F3F46] hover:bg-[#F5F2EB]'}`}>{label}</button>)}
      </div>

      {!snaps ? <div className="flex items-center gap-2 text-xs text-[#3F4542]"><Loader2 className="h-4 w-4 animate-spin" /> Loading the research…</div> : (
        <>
          {tab === 'research' && (
            <section className={card}>
              <h2 className="font-display text-lg font-semibold text-[#111318]">Research anything</h2>
              <p className="mt-1 text-sm text-[#3F3F46]">Type a product, an app, a market or an idea, like “Tinder”, “dating apps for tier-2 cities” or “AI tools for tutors”. The platform searches the web, keeps only claims it can quote from a source, finds where demand is unmet and who already serves it, and adds market size and forecast where sources give them. It takes about a minute.</p>
              <form className="mt-3 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void research(topic); }}>
                <input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} disabled={rbusy} placeholder="What do you want to research?" aria-label="Topic to research" className="min-w-0 flex-1 rounded-lg border border-[#D8D3C8] bg-white px-3 py-2.5 text-sm" />
                <select value={rvert} onChange={(e) => setRvert(e.target.value as VerticalId)} disabled={rbusy} aria-label="Area" className="rounded-lg border border-[#D8D3C8] bg-white px-3 py-2.5 text-sm">
                  <option value="custom">Any area</option>{VERTICALS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <button type="submit" disabled={rbusy || topic.trim().length < 3} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#233E39] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#192E2A] disabled:opacity-50">{rbusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}{rbusy ? 'Researching…' : 'Research'}</button>
              </form>
              <ol className="mt-3 grid gap-2 sm:grid-cols-3 text-xs text-[#3F3F46]">{[['1. Type a topic', 'A product, an app, a market or an idea.'], ['2. We check the web', 'Only quotes found on real pages are kept, with links and dates.'], ['3. You get a map', 'Where demand is strong, who already serves it, and a plan to start.']].map(([t, d]) => <li key={t} className="rounded-lg bg-[#F5F2EB] p-3"><b className="text-[#111318]">{t}</b><br />{d}</li>)}</ol>
              {rbusy && <p className="mt-2 text-xs text-[#52525B]" aria-live="polite">Searching, reading sources and checking quotes… {secs}s. Please keep this tab open.</p>}
              {rerr && <p role="alert" className="mt-2 rounded-lg border border-[#F0C2B8] bg-[#FBEAE5] p-2.5 text-sm text-[#7A2410]">{rerr}</p>}
              {!rbusy && <div className="mt-3 flex flex-wrap gap-2">{['Tinder and dating apps', 'Pickleball gear', 'Tools for private tutors', 'Meal prep for hostel students', 'AI for local clinics'].map((c) => <button key={c} type="button" className={btn} onClick={() => { setTopic(c); void research(c); }}>{c}</button>)}</div>}
              {runs.length > 0 && (
                <div className="mt-5">
                  <div className="text-xs font-semibold text-[#111318]">Your research (saved in this browser)</div>
                  <ul className="mt-2 space-y-2">{runs.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DC] p-3">
                      <div><div className="text-sm font-semibold text-[#111318]">{r.topic}</div><div className="font-mono text-[10.5px] text-[#52525B]">{r.createdAt.slice(0, 10)} · {r.brief.stats.sources} sources · {r.brief.hypotheses.length} pockets</div></div>
                      <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => { setVf('custom'); setSel(null); setTab('explore'); }}>Open</button><button type="button" className={btn} onClick={() => download(`demand-gaps-${r.topic.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`, runReport(r), 'text/markdown')}><Download className="h-3.5 w-3.5" />Report</button><button type="button" className={btn} disabled={rbusy} onClick={() => void research(r.topic, true)}>Run again</button><button type="button" className={btn} aria-label={`Delete ${r.topic}`} onClick={() => saveRuns(runs.filter((x) => x.id !== r.id))}><Trash2 className="h-3.5 w-3.5" /></button></div>
                    </li>))}</ul>
                </div>
              )}
              <p className="mt-4 text-xs text-[#52525B]">Or browse the {all.filter((p) => p.vertical !== 'custom').length} pockets already researched in Explore.</p>
            </section>
          )}

          {tab === 'explore' && (
            <>
              {note && <div role="status" className="rounded-xl border border-[#E8D9A8] bg-[#FBF5DF] p-3 text-sm text-[#5C4600]">{note}</div>}
              <div className="grid gap-3 sm:grid-cols-3">
                {VERTICALS.map((v) => { const ps = all.filter((p) => p.vertical === v.id); return (
                  <button key={v.id} type="button" onClick={() => { setVf(vf === v.id ? 'all' : v.id); setSel(null); }} aria-pressed={vf === v.id}
                    className={`rounded-2xl border p-4 text-left transition ${vf === v.id ? 'border-[#2B0D2C] bg-[#2B0D2C] text-white' : 'border-[#E5E2DC] bg-white hover:border-[#C9C2B3]'}`}>
                    <div className="font-display text-base font-semibold">{v.name}</div>
                    <div className={`mt-0.5 text-xs ${vf === v.id ? 'text-white/70' : 'text-[#52525B]'}`}>{v.who}</div>
                    <div className="mt-3 font-mono text-[11px] font-semibold">{ps.filter((p) => p.underserved).length} underserved of {ps.length} pockets</div>
                  </button>); })}
                {runs.length > 0 && (
                  <button type="button" onClick={() => { setVf(vf === 'custom' ? 'all' : 'custom'); setSel(null); }} aria-pressed={vf === 'custom'} className={`rounded-2xl border p-4 text-left transition sm:col-span-3 ${vf === 'custom' ? 'border-[#2B0D2C] bg-[#2B0D2C] text-white' : 'border-[#E5E2DC] bg-white hover:border-[#C9C2B3]'}`}>
                    <div className="font-display text-base font-semibold">My research</div>
                    <div className="mt-1 font-mono text-[11px] font-semibold">{all.filter((p) => p.vertical === 'custom' && p.underserved).length} underserved of {all.filter((p) => p.vertical === 'custom').length} pockets from {runs.length} topic{runs.length === 1 ? '' : 's'}</div>
                  </button>
                )}
              </div>
              <section className={card}>
                <div className="flex flex-wrap items-center gap-3">
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter pockets by keyword" aria-label="Filter pockets" className="min-w-[12rem] flex-1 rounded-lg border border-[#D8D3C8] bg-white px-3 py-2 text-sm" />
                  <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort pockets" className="rounded-lg border border-[#D8D3C8] bg-white px-2.5 py-2 text-sm"><option value="best">Best opportunity first</option><option value="demand">Highest demand</option><option value="supply">Fewest already serving</option><option value="evidence">Most sources</option></select>
                  <label className="flex items-center gap-2 text-sm text-[#3F3F46]"><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />Underserved only</label>
                  <span className="font-mono text-xs text-[#52525B]">{list.length} shown</span>
                </div>
                <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
                  <Matrix pockets={list} selected={selected?.id ?? null} onSelect={setSel} />
                  <ol className="max-h-[22rem] space-y-1.5 overflow-y-auto pr-1 text-sm">
                    {list.length === 0 && <li className="text-xs text-[#52525B]">No pockets match. Clear the filter.</li>}
                    {list.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => setSel(p.id)} className={`w-full rounded-lg border px-3 py-2 text-left transition ${selected?.id === p.id ? 'border-[#2B0D2C] bg-[#F5F2EB]' : 'border-[#EFECE6] hover:bg-[#FAF8F4]'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#111318] leading-snug">{p.title}</span>
                            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${p.underserved ? 'bg-[#E3F1E8] text-[#0E6B3A]' : 'bg-[#ECEAE3] text-[#52525B]'}`}>{p.underserved ? 'UNDERSERVED' : 'no'}</span>
                          </div>
                          <div className="mt-1 h-1 rounded bg-[#ECEAE3]"><div className="h-1 rounded" style={{ width: `${p.demand ?? 0}%`, background: p.underserved ? '#233E39' : '#A1A1AA' }} /></div>
                          <div className="mt-1 font-mono text-[10.5px] text-[#52525B]">{vname(p.vertical)} · demand {p.demand ?? 'n/a'} · {p.supply} serving · {p.sources} sources</div>
                        </button>
                        <label className="mt-1 flex items-center gap-1.5 px-1 text-[11px] text-[#52525B]"><input type="checkbox" checked={cmp.includes(p.id)} disabled={!cmp.includes(p.id) && cmp.length >= 3} onChange={(e) => setCmp((c) => (e.target.checked ? [...c, p.id] : c.filter((x) => x !== p.id)))} />Compare{cmp.length >= 3 && !cmp.includes(p.id) ? ' (max 3)' : ''}</label>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
              {cmp.length >= 2 && <CompareTable pockets={cmp.map((id) => all.find((p) => p.id === id)).filter((p): p is Pocket => !!p)} onRemove={(id) => setCmp((c) => c.filter((x) => x !== id))} />}
              {selected && <Dossier p={selected} saved={saved.includes(selected.id)} onSave={() => toggle(selected.id)} onAsk={() => { setSeed(`What does the evidence say about: ${selected.title}?`); setTab('ask'); }} />}
            </>
          )}

          {tab === 'match' && <MatchMe pockets={all} onOpen={(id) => { setVf('all'); setOnly(false); setText(''); setSel(id); setTab('explore'); }} />}

          {tab === 'ask' && <Ask seed={seed} vertical={vf} onSeedUsed={() => setSeed('')} runs={runs} />}

          {tab === 'shortlist' && (
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-[#111318]">My shortlist</h2>
                {mine.length > 0 && <button type="button" className={btn} onClick={() => download('demand-gaps-shortlist.md', mine.map((p) => { const g = prog[p.id]; return `${briefMd(p)}${g ? `\n\n## Validation progress\n${STEPS.map((s, i) => `- [${g.steps[i] ? 'x' : ' '}] ${s}`).join('\n')}\nDecision: ${g.decision || 'undecided'}${g.notes ? `\nNotes: ${g.notes}` : ''}` : ''}`; }).join('\n\n---\n\n'), 'text/markdown')}><Download className="h-3.5 w-3.5" />Download all briefs (.md)</button>}
              </div>
              <p className="mt-1 text-xs text-[#52525B]">Saved in this browser only. Nothing is sent anywhere.</p>
              {mine.length === 0 ? <p className="mt-3 text-sm text-[#3F3F46]">Nothing saved yet. Open a pocket in Explore and choose Add to shortlist.</p> : (
                <ul className="mt-3 space-y-2">{mine.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DC] p-3">
                    <div><div className="font-semibold text-sm text-[#111318]">{p.title}</div><div className="font-mono text-[10.5px] text-[#52525B]">{vname(p.vertical)} · demand {p.demand ?? 'n/a'} · {p.supply} serving{p.underserved ? ' · underserved' : ''}</div></div>
                    <div className="flex gap-2"><button type="button" className={btn} onClick={() => { setSel(p.id); setTab('explore'); }}>Open</button><button type="button" className={btn} onClick={() => toggle(p.id)}>Remove</button></div>
                    <div className="w-full"><Tracker value={prog[p.id] ?? emptyProgress()} onChange={(x) => setProgress(p.id, x)} /></div>
                  </li>))}</ul>
              )}
            </section>
          )}

          {tab === 'method' && (
            <div className="space-y-5">
              <section className={card}>
                <h2 className="font-display text-lg font-semibold text-[#111318]">How a pocket is flagged</h2>
                <ol className="mt-2 list-decimal pl-5 space-y-1.5 text-sm text-[#14171A]">
                  <li>Each pocket is a hypothesis. The research searches the web for evidence for and against it and keeps only facts whose quote appears word for word in the source page.</li>
                  <li><b>Demand</b> is a 0 to 100 score computed in code from verified evidence on strength, size, durability and breadth. {DEMAND_BAR} is the bar for “supported”.</li>
                  <li><b>Supply</b> is the number of distinct named products or companies found serving the pocket.</li>
                  <li>A pocket is <b>underserved</b> when demand ≥ {DEMAND_BAR}, supply ≤ {SUPPLY_BAR} and confidence is not low. The same rule applies to every vertical.</li>
                  <li>Supply comes from separate searches per pocket (worded around the user need), so apps and AI tools are counted too: a product counts only if a source names it as serving that need, with a quote checked against the page. Open field is 3 or fewer, contested 4 to 7, crowded 8 or more.</li>
                  <li>The buddy retrieves the most relevant verified quotes, may only rephrase them, and its answer is rejected unless every citation points at a quote it was given.</li>
                </ol>
                <p className="mt-3 text-xs text-[#52525B]">Limits: supply counts only companies the search surfaced, so it can undercount, mostly for software products. Evidence is public web content as of each run date, not surveys or interviews. The build guidance on each pocket is the team’s own suggestion, not sourced. Treat a flagged pocket as a strong lead to validate by talking to ten real users, not as proof.</p>
              </section>
              <section className={card}>
                <h2 className="font-display text-base font-semibold text-[#111318]">Research runs behind this page</h2>
                <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-xs">
                  <thead><tr className="font-mono text-[10px] uppercase text-[#71717A]"><th className="py-1 pr-3">Run</th><th className="pr-3">Vertical</th><th className="pr-3">Date</th><th className="pr-3">Searches</th><th className="pr-3">Sources</th><th className="pr-3">Verified</th><th>Rejected</th></tr></thead>
                  <tbody>{snaps.map((s) => (<tr key={`${s.vertical}:${s.run}`} className="border-t border-[#EFECE6]"><td className="py-1.5 pr-3 font-semibold text-[#111318]">{s.run}</td><td className="pr-3">{vname(s.vertical)}</td><td className="pr-3">{s.brief.generatedAt.slice(0, 10)}</td><td className="pr-3">{s.brief.stats.queries}</td><td className="pr-3">{s.brief.stats.sources}</td><td className="pr-3">{s.brief.stats.verifiedFacts}</td><td>{s.brief.stats.rejectedFacts}</td></tr>))}</tbody>
                </table></div>
                <p className="mt-3 text-xs text-[#52525B]">These are the ready-made runs. Anything you research yourself in Research a topic is saved in your browser and works the same way, with its own date and sources.</p>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
