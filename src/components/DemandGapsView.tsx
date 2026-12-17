'use client';

// Demand Gaps: a research workspace for students and mentors. Explore ranked pockets of underserved demand,
// open a dossier with sourced evidence, ask a buddy that answers only from verified quotes, and keep a shortlist.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, BookmarkCheck, Download, ExternalLink, Loader2, Send } from 'lucide-react';
import { DEMAND_BAR, SUPPLY_BAR, VERTICALS, pocketsFromBrief, rankPockets, type Pocket, type VerticalId } from '@/lib/radar/demandGaps';
import { loadAllSnapshots } from '@/lib/radar/demand/snapshots';
import { srcLink } from '@/lib/radar/sauce/sportsCase';
import { Kpi } from './sauce/SauceDashKit';

type Tab = 'explore' | 'ask' | 'shortlist' | 'method';
type Snap = Awaited<ReturnType<typeof loadAllSnapshots>>[number];
interface Src { n: number; pocket: string; stance: string | null; summary: string; quote: string; url: string; host: string; date: string }
interface Msg { role: 'user' | 'buddy'; text: string; sources?: Src[]; cited?: number[]; mode?: string }

const SAVED = 'demand-gaps:shortlist';
const PLUM = '#2B0D2C';
const card = 'rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#233E39] hover:bg-[#F3F1EB] disabled:opacity-50';
const vname = (id: string) => VERTICALS.find((v) => v.id === id)?.name ?? id;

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

function briefMd(p: Pocket): string {
  const v = VERTICALS.find((x) => x.id === p.vertical)!;
  const ev = p.hypothesis.evidence.filter((e) => e.stance === 'supports').slice(0, 5);
  return [`# Project brief: ${p.title}`, '', `Vertical: ${v.name} · Demand ${p.demand ?? 'n/a'} · ${p.supply} already serving · ${p.sources} sources · ${p.confidence} confidence`, '', p.statement, '', '## Evidence (verified quotes)',
    ...ev.map((e) => `- ${e.summary}\n  > "${e.quote}" (${srcLink(p.brief, e.sourceId)?.url ?? e.sourceId})`), '', p.supplyNames.length ? `## Already serving\n${p.supplyNames.join(', ')}` : '', '',
    '## How a student team could start (guidance, not sourced)', `- Skills: ${v.build.skills}`, `- First version: ${v.build.firstVersion}`, `- First users: ${v.build.firstUsers}`].join('\n');
}

function download(name: string, text: string, type: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

function Dossier({ p, saved, onSave, onAsk }: { p: Pocket; saved: boolean; onSave: () => void; onAsk: () => void }) {
  const [all, setAll] = useState(false);
  const v = VERTICALS.find((x) => x.id === p.vertical)!;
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
        <button type="button" className={btn} onClick={() => download(`project-brief-${p.hypothesis.id}.md`, briefMd(p), 'text/markdown')}><Download className="h-3.5 w-3.5" />Project brief (.md)</button>
      </div>
      <div className="mt-3 grid gap-3 grid-cols-2 sm:grid-cols-4">
        <Kpi value={String(p.supports)} label="evidence for" /><Kpi value={String(p.contradicts)} label="evidence against" />
        <Kpi value={String(p.sources)} label="distinct sources" sub={`${p.confidence} confidence`} /><Kpi value={String(p.supply)} label="already serving" />
      </div>
      <div className="mt-3">
        <div className="text-xs font-semibold text-[#111318]">Already serving this need ({p.supply}): <span className={p.crowding === 'open' ? 'text-[#0E6B3A]' : p.crowding === 'crowded' ? 'text-[#A32D12]' : 'text-[#8A5A00]'}>{p.crowding === 'open' ? 'open field' : p.crowding === 'crowded' ? 'crowded' : 'contested'}</span></div>
        {p.supplyItems.length > 0 ? (
          <ul className="mt-1.5 grid gap-1.5 sm:grid-cols-2">{p.supplyItems.map((i) => (
            <li key={i.name} className="rounded-lg border border-[#E5E2DC] p-2 text-xs"><b className="text-[#111318]">{i.name}</b> <span className="text-[#52525B]">{i.makes}</span>
              <a href={i.url} target="_blank" rel="noreferrer noopener" title={i.quote} className="ml-1 inline-flex items-center gap-0.5 font-mono text-[10px] text-[#233E39] hover:underline">{i.host}<ExternalLink className="h-2.5 w-2.5" /></a></li>))}</ul>
        ) : p.supplyNames.length > 0 ? <p className="mt-1 text-xs text-[#52525B]">{p.supplyNames.join(', ')}</p> : <p className="mt-1 text-xs text-[#52525B]">No product found serving this in the sources searched.</p>}
      </div>
      <div className="mt-3 rounded-lg bg-[#F5F2EB] p-3 text-xs text-[#3F3F46]">
        <b>If you build here</b> (guidance, not sourced): skills {v.build.skills}. First version: {v.build.firstVersion}. First users: {v.build.firstUsers}.
      </div>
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

function Ask({ seed, vertical, onSeedUsed }: { seed: string; vertical: VerticalId | 'all'; onSeedUsed: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const ask = async (text: string) => {
    const question = text.trim(); if (!question || busy) return;
    const history = msgs.map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }));
    setMsgs((m) => [...m, { role: 'user', text: question }]); setQ(''); setBusy(true);
    try {
      const res = await fetch('/api/demand-gaps/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question, vertical: vertical === 'all' ? undefined : vertical, history }) });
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
  const [tab, setTab] = useState<Tab>('explore');
  const [snaps, setSnaps] = useState<Snap[] | null>(null);
  const [vf, setVf] = useState<VerticalId | 'all'>('all');
  const [only, setOnly] = useState(false);
  const [text, setText] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [saved, setSaved] = useState<string[]>([]);
  const [seed, setSeed] = useState('');

  useEffect(() => {
    void loadAllSnapshots().then(setSnaps);
    try { setSaved(JSON.parse(window.localStorage.getItem(SAVED) || '[]') as string[]); } catch { /* ignore corrupt */ }
  }, []);
  const persist = (ids: string[]) => { setSaved(ids); window.localStorage.setItem(SAVED, JSON.stringify(ids)); };

  const all = useMemo(() => rankPockets((snaps ?? []).flatMap((s) => pocketsFromBrief(s.brief, s.vertical as VerticalId, s.run, s.supply))), [snaps]);
  const list = useMemo(() => {
    const t = text.trim().toLowerCase();
    return all.filter((p) => (vf === 'all' || p.vertical === vf) && (!only || p.underserved) && (!t || `${p.title} ${p.statement}`.toLowerCase().includes(t)));
  }, [all, vf, only, text]);
  const selected = all.find((p) => p.id === sel) ?? list[0] ?? null;
  const mine = all.filter((p) => saved.includes(p.id));
  const toggle = (id: string) => persist(saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]);
  const tabs: Array<[Tab, string]> = [['explore', 'Explore pockets'], ['ask', 'Ask the buddy'], ['shortlist', `My shortlist (${saved.length})`], ['method', 'Method and sources']];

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
          {tab === 'explore' && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {VERTICALS.map((v) => { const ps = all.filter((p) => p.vertical === v.id); return (
                  <button key={v.id} type="button" onClick={() => { setVf(vf === v.id ? 'all' : v.id); setSel(null); }} aria-pressed={vf === v.id}
                    className={`rounded-2xl border p-4 text-left transition ${vf === v.id ? 'border-[#2B0D2C] bg-[#2B0D2C] text-white' : 'border-[#E5E2DC] bg-white hover:border-[#C9C2B3]'}`}>
                    <div className="font-display text-base font-semibold">{v.name}</div>
                    <div className={`mt-0.5 text-xs ${vf === v.id ? 'text-white/70' : 'text-[#52525B]'}`}>{v.who}</div>
                    <div className="mt-3 font-mono text-[11px] font-semibold">{ps.filter((p) => p.underserved).length} underserved of {ps.length} pockets</div>
                  </button>); })}
              </div>
              <section className={card}>
                <div className="flex flex-wrap items-center gap-3">
                  <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Filter pockets by keyword" aria-label="Filter pockets" className="min-w-[12rem] flex-1 rounded-lg border border-[#D8D3C8] bg-white px-3 py-2 text-sm" />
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
                          <div className="mt-0.5 font-mono text-[10.5px] text-[#52525B]">{vname(p.vertical)} · demand {p.demand ?? 'n/a'} · {p.supply} serving · {p.sources} sources</div>
                        </button>
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
              {selected && <Dossier p={selected} saved={saved.includes(selected.id)} onSave={() => toggle(selected.id)} onAsk={() => { setSeed(`What does the evidence say about: ${selected.title}?`); setTab('ask'); }} />}
            </>
          )}

          {tab === 'ask' && <Ask seed={seed} vertical={vf} onSeedUsed={() => setSeed('')} />}

          {tab === 'shortlist' && (
            <section className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-[#111318]">My shortlist</h2>
                {mine.length > 0 && <button type="button" className={btn} onClick={() => download('demand-gaps-shortlist.md', mine.map(briefMd).join('\n\n---\n\n'), 'text/markdown')}><Download className="h-3.5 w-3.5" />Download all briefs (.md)</button>}
              </div>
              <p className="mt-1 text-xs text-[#52525B]">Saved in this browser only. Nothing is sent anywhere.</p>
              {mine.length === 0 ? <p className="mt-3 text-sm text-[#3F3F46]">Nothing saved yet. Open a pocket in Explore and choose Add to shortlist.</p> : (
                <ul className="mt-3 space-y-2">{mine.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E5E2DC] p-3">
                    <div><div className="font-semibold text-sm text-[#111318]">{p.title}</div><div className="font-mono text-[10.5px] text-[#52525B]">{vname(p.vertical)} · demand {p.demand ?? 'n/a'} · {p.supply} serving{p.underserved ? ' · underserved' : ''}</div></div>
                    <div className="flex gap-2"><button type="button" className={btn} onClick={() => { setSel(p.id); setTab('explore'); }}>Open</button><button type="button" className={btn} onClick={() => toggle(p.id)}>Remove</button></div>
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
                  <li>Supply comes from a separate search per pocket, so apps and AI tools are counted too: a product counts only if a source names it as serving that need, with a quote checked against the page. Open field is 3 or fewer, contested 4 to 7, crowded 8 or more.</li>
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
                <p className="mt-3 text-xs text-[#52525B]">A new run is started by the platform team with the research script, which keeps results the same for every student until the next dated refresh.</p>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
