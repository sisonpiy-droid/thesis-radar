'use client';

// Planning tools for Demand Gaps: match pockets to a team, compare pockets side by side, track validation steps.
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { type Pocket } from '@/lib/radar/demandGaps';
import { SKILLS, matchPockets, type Profile, type Skill } from '@/lib/radar/demand/match';

const card = 'rounded-2xl border border-[#E5E2DC] bg-white p-4 sm:p-5';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-[#D8D3C8] bg-white px-3 py-1.5 text-xs font-semibold text-[#233E39] hover:bg-[#F3F1EB] disabled:opacity-50';

export function MatchMe({ pockets, onOpen }: { pockets: Pocket[]; onOpen: (id: string) => void }) {
  const [prof, setProf] = useState<Profile>({ skills: [], weeks: 8, teamSize: 2 });
  const toggle = (s: Skill) => setProf((p) => ({ ...p, skills: p.skills.includes(s) ? p.skills.filter((x) => x !== s) : [...p.skills, s] }));
  const ranked = prof.skills.length ? matchPockets(pockets, prof).slice(0, 10) : [];
  return (
    <section className={card}>
      <h2 className="font-display text-lg font-semibold text-[#111318]">Match me to an opportunity</h2>
      <p className="mt-1 text-sm text-[#3F3F46]">Tell us what your team can do and how long you have. We rank the pockets by how big the opportunity is and how well your team could build it.</p>
      <div className="mt-3 text-xs font-semibold text-[#111318]">Your team’s skills</div>
      <div className="mt-1.5 flex flex-wrap gap-2">{SKILLS.map((s) => <button key={s} type="button" aria-pressed={prof.skills.includes(s)} onClick={() => toggle(s)} className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${prof.skills.includes(s) ? 'border-[#233E39] bg-[#233E39] text-white' : 'border-[#D8D3C8] bg-white text-[#3F3F46] hover:bg-[#F3F1EB]'}`}>{s}</button>)}</div>
      <div className="mt-3 flex flex-wrap gap-4 text-sm text-[#3F3F46]">
        <label className="flex items-center gap-2">Weeks to a first version
          <select value={prof.weeks} onChange={(e) => setProf((p) => ({ ...p, weeks: Number(e.target.value) }))} className="rounded-lg border border-[#D8D3C8] bg-white px-2 py-1.5">{[4, 6, 8, 10, 12, 16].map((w) => <option key={w} value={w}>{w}</option>)}</select></label>
        <label className="flex items-center gap-2">Team size
          <select value={prof.teamSize} onChange={(e) => setProf((p) => ({ ...p, teamSize: Number(e.target.value) }))} className="rounded-lg border border-[#D8D3C8] bg-white px-2 py-1.5">{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      </div>
      {prof.skills.length === 0 ? <p className="mt-4 text-sm text-[#52525B]">Pick at least one skill to see your matches.</p> : (
        <ol className="mt-4 space-y-2">
          {ranked.map(({ p, o, f, total }, i) => (
            <li key={p.id} className="rounded-lg border border-[#E5E2DC] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0"><div className="text-sm font-semibold text-[#111318]"><span className="mr-1.5 font-mono text-[#71717A]">{i + 1}.</span>{p.title}</div>
                  <div className="mt-0.5 text-xs text-[#52525B]">Builds as {f.label}. {f.hit.length ? `You cover: ${f.hit.join(', ')}.` : 'You cover none of the usual skills.'} {f.miss.length ? `Missing: ${f.miss.join(', ')}.` : ''}</div></div>
                <span className="rounded-lg bg-[#111318] px-2.5 py-1 font-mono text-xs font-semibold text-white">Match {total}</span>
              </div>
              <div className="mt-1.5 font-mono text-[10.5px] text-[#52525B]">opportunity {Math.round(o.score * 100)} (demand {Math.round(o.demand * 100)} × crowding {o.supplyFactor} × confidence {o.confFactor}) · fit {Math.round(f.score * 100)} (skills + time: {f.timeFit >= 1 ? 'enough weeks' : `${f.needWeeks} weeks usually needed`})</div>
              <button type="button" className={`${btn} mt-2`} onClick={() => onOpen(p.id)}>Open this pocket</button>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-xs text-[#52525B]">How this works: opportunity = demand score × a crowding factor (open 1, contested 0.6, crowded 0.25) × a confidence factor (high 1, medium 0.8, low 0.5), all from the sourced research. Fit = 70% share of the usual skills you cover + 30% whether your weeks are enough (more people stretch the weeks a little). The usual skills and weeks for each kind of product are our guidance, not sourced. Match = opportunity × fit.</p>
    </section>
  );
}

export function CompareTable({ pockets, onRemove }: { pockets: Pocket[]; onRemove: (id: string) => void }) {
  const dims = ['strength', 'size', 'durability', 'breadth'] as const;
  const rows: Array<[string, (p: Pocket) => React.ReactNode]> = [
    ['Demand score', (p) => p.demand ?? 'n/a'],
    ['Flagged', (p) => (p.underserved ? 'Underserved' : 'No')],
    ['Already serving', (p) => `${p.supply} (${p.crowding})`],
    ...dims.map((d): [string, (p: Pocket) => React.ReactNode] => [`${d[0].toUpperCase()}${d.slice(1)}`, (p) => p.hypothesis.scores[d].score ?? 'n/a']),
    ['Evidence for / against', (p) => `${p.supports} / ${p.contradicts}`],
    ['Distinct sources', (p) => p.sources],
    ['Confidence', (p) => p.confidence],
    ['Main players', (p) => (p.supplyNames.slice(0, 4).join(', ') || 'none found')],
  ];
  return (
    <section className={card}>
      <h2 className="font-display text-lg font-semibold text-[#111318]">Compare</h2>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-left text-xs">
          <thead><tr><th className="py-1.5 pr-3 font-mono text-[10px] uppercase text-[#71717A]">&nbsp;</th>{pockets.map((p) => (
            <th key={p.id} className="pr-3 align-top"><div className="flex items-start justify-between gap-1"><span className="text-sm font-semibold text-[#111318] leading-snug">{p.title}</span><button type="button" aria-label={`Remove ${p.title} from comparison`} onClick={() => onRemove(p.id)} className="text-[#71717A] hover:text-[#111318]"><X className="h-3.5 w-3.5" /></button></div></th>))}</tr></thead>
          <tbody>{rows.map(([label, f]) => (
            <tr key={label} className="border-t border-[#EFECE6]"><td className="py-1.5 pr-3 font-semibold text-[#3F3F46]">{label}</td>{pockets.map((p) => <td key={p.id} className="pr-3 text-[#14171A]">{f(p)}</td>)}</tr>))}</tbody>
        </table>
      </div>
    </section>
  );
}

export const STEPS = ['Talked to 5 people who would use it', '10 people confirmed the problem is real', 'Looked at 3 competitors in detail', 'Built a clickable mock-up or landing page', 'Got 10 sign-ups or pre-orders'];
export interface Progress { steps: boolean[]; decision: '' | 'build' | 'pivot' | 'drop'; notes: string }
export const emptyProgress = (): Progress => ({ steps: STEPS.map(() => false), decision: '', notes: '' });

export function Tracker({ value, onChange }: { value: Progress; onChange: (p: Progress) => void }) {
  const done = value.steps.filter(Boolean).length;
  return (
    <div className="mt-3 rounded-lg bg-[#F5F2EB] p-3">
      <div className="flex items-center justify-between text-xs"><span className="font-semibold text-[#111318]">Validation: {done} of {STEPS.length} steps</span>
        <select value={value.decision} onChange={(e) => onChange({ ...value, decision: e.target.value as Progress['decision'] })} aria-label="Decision" className="rounded border border-[#D8D3C8] bg-white px-2 py-1 text-xs"><option value="">Undecided</option><option value="build">Build it</option><option value="pivot">Pivot</option><option value="drop">Drop it</option></select></div>
      <div className="mt-1.5 h-1.5 rounded bg-[#E5E2DC]" role="img" aria-label={`${done} of ${STEPS.length} steps done`}><div className="h-1.5 rounded bg-[#233E39]" style={{ width: `${(done / STEPS.length) * 100}%` }} /></div>
      <ul className="mt-2 space-y-1">{STEPS.map((s, i) => <li key={s}><label className="flex items-center gap-2 text-xs text-[#14171A]"><input type="checkbox" checked={value.steps[i]} onChange={(e) => onChange({ ...value, steps: value.steps.map((x, j) => (j === i ? e.target.checked : x)) })} />{s}</label></li>)}</ul>
      <textarea value={value.notes} onChange={(e) => onChange({ ...value, notes: e.target.value.slice(0, 600) })} placeholder="Notes: what users said, what surprised you" aria-label="Notes" rows={2} className="mt-2 w-full rounded border border-[#D8D3C8] bg-white p-2 text-xs" />
    </div>
  );
}
