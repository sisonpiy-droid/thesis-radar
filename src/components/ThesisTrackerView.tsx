'use client';

// Thesis Tracker: is the thesis still true? Falsification scorecard, catalyst calendar, conviction log.
// Only thesis text, logged monitoring events and analyst entries are shown. Nothing is estimated.

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import type { ThesisSummaryCard } from './HomeWorkspaceView';

type CondStatus = 'untested' | 'holding' | 'triggered';
interface Tracker {
  conditions: Record<string, { status: CondStatus; note?: string; updatedAt: string }>;
  catalysts: { id: string; date: string; event: string; expectedImpact: string; notes?: string }[];
  convictionLog: { id: string; date: string; conviction: string; note: string }[];
  lastReviewedAt?: string;
}
interface Status { state: 'broken' | 'challenged' | 'stale' | 'holding'; headline: string; reasons: string[]; daysSinceActivity: number | null }
interface Payload {
  thesis: { id: string; title: string; version: number; preparedDate: string; readOnlyReference: boolean };
  conditions: string[];
  record: Tracker;
  status: Status;
  events: { id?: string; createdAt: string; materiality: string; whatChanged?: string }[];
}

const STATE_STYLE: Record<Status['state'], string> = {
  broken: 'border-[#B3261E] text-[#B3261E]',
  challenged: 'border-[#8A5A12] text-[#8A5A12]',
  stale: 'border-[#3F4542] text-[#3F4542]',
  holding: 'border-[#17694A] text-[#17694A]',
};
const STATE_LABEL: Record<Status['state'], string> = {
  broken: 'Broken', challenged: 'Challenged', stale: 'Stale', holding: 'Holding',
};

// Same hash as the server (sha1, 10 hex) is not needed: the server keys by text, so we look up by text via a map the API returns.
async function sha1Key(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text.trim()));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `c_${hex.slice(0, 10)}`;
}

export function ThesisTrackerView({
  theses,
  onOpenThesis,
}: {
  theses: ThesisSummaryCard[];
  onOpenThesis: (id: string) => void;
}) {
  const [thesisId, setThesisId] = useState<string>(theses[0]?.id ?? '');
  const [data, setData] = useState<Payload | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState({ date: '', event: '', expectedImpact: 'unknown' });
  const [conv, setConv] = useState({ conviction: 'Medium', note: '' });

  const load = useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/thesis-tracker?thesisId=${encodeURIComponent(id)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not load the tracker.');
      setData(json);
      const entries = await Promise.all((json.conditions as string[]).map(async (c) => [c, await sha1Key(c)] as const));
      setKeys(Object.fromEntries(entries));
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : 'Could not load the tracker.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (theses.length === 0) {
      if (thesisId) {
        setThesisId('');
        setData(null);
      }
      return;
    }
    if (!thesisId || !theses.some((t) => t.id === thesisId)) {
      setThesisId(theses[0].id);
    }
  }, [theses, thesisId]);
  useEffect(() => { void load(thesisId); }, [thesisId, load]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/thesis-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thesisId, ...body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Update failed.');
      setData((d) => (d ? { ...d, record: json.record, status: json.status } : d));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const readOnly = data?.thesis.readOnlyReference ?? false;
  const field = 'w-full border border-[#B8C2BD] bg-white px-2.5 py-2 text-xs text-[#14171A]';
  const btn = 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#14171A] text-[#14171A] hover:bg-[#14171A] hover:text-white disabled:opacity-50';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#14171A]">Thesis Tracker</h1>
          <p className="text-xs text-[#3F4542] mt-1 max-w-xl">
            A thesis stays useful only while it can still be proven wrong. Mark each falsification condition as you test it, log catalysts, and record why conviction moved.
          </p>
        </div>
        {theses.length > 0 && (
          <label className="text-xs text-[#3F4542]">
            Thesis
            <select className={`${field} mt-1 min-w-[16rem]`} value={thesisId} onChange={(e) => setThesisId(e.target.value)}>
              {theses.map((t) => (
                <option key={t.id} value={t.id}>{t.title} (v{t.version})</option>
              ))}
            </select>
          </label>
        )}
      </div>

      {theses.length === 0 && (
        <div className="espresso-card p-8 text-sm text-[#3F4542]">
          No theses in this workspace yet. Create one from New Thesis, then track it here. The reference case is read-only and cannot be tracked.
        </div>
      )}
      {error && <div role="alert" className="border border-[#B3261E] text-[#B3261E] px-3 py-2 text-xs">{error}</div>}
      {loading && <div className="flex items-center gap-2 text-xs text-[#3F4542]"><Loader2 className="h-4 w-4 animate-spin" /> Loading tracker...</div>}

      {data && !loading && (
        <>
          <section className={`espresso-card border-l-0 p-5 border-t-2 ${STATE_STYLE[data.status.state]}`} aria-live="polite">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide">{STATE_LABEL[data.status.state]}</div>
                <div className="font-display text-lg font-bold text-[#14171A] mt-1">{data.status.headline}</div>
                <ul className="mt-2 space-y-1 text-xs text-[#3F4542] list-disc pl-4">
                  {data.status.reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btn} disabled={busy || readOnly} onClick={() => void act({ action: 'mark_reviewed' })}>Mark reviewed</button>
                <button type="button" className={btn} onClick={() => onOpenThesis(data.thesis.id)}>Open thesis</button>
                <a className={btn} href={`/api/thesis-tracker?thesisId=${encodeURIComponent(data.thesis.id)}&format=markdown`}>
                  <Download className="h-3.5 w-3.5" /> Export
                </a>
              </div>
            </div>
            <div className="mt-3 text-[11px] text-[#3F4542]">
              {data.status.daysSinceActivity !== null && <>Last activity {data.status.daysSinceActivity} days ago. </>}
              {data.record.lastReviewedAt && <>Last reviewed {data.record.lastReviewedAt.slice(0, 10)}.</>}
            </div>
          </section>

          <section className="espresso-card p-5">
            <h2 className="font-display text-base font-bold text-[#14171A]">Falsification scorecard</h2>
            <p className="text-xs text-[#3F4542] mt-1">These are the conditions the thesis itself says would prove it wrong.</p>
            {data.conditions.length === 0 ? (
              <p className="mt-3 text-xs text-[#3F4542]">This thesis lists no falsification conditions.</p>
            ) : (
              <ul className="mt-3 divide-y divide-[#B8C2BD]">
                {data.conditions.map((c) => {
                  const mark = data.record.conditions[keys[c]];
                  const status = mark?.status ?? 'untested';
                  return (
                    <li key={c} className="py-3 grid gap-2 md:grid-cols-[1fr_auto] items-start">
                      <div>
                        <div className="text-sm text-[#14171A]">{c}</div>
                        {mark?.note && <div className="text-xs text-[#3F4542] mt-1">{mark.note}</div>}
                      </div>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Status of: ${c}`}>
                        {(['untested', 'holding', 'triggered'] as CondStatus[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            aria-pressed={status === s}
                            disabled={busy || readOnly}
                            onClick={() => {
                              const note = s === 'untested' ? '' : window.prompt('Evidence or note (optional)', mark?.note ?? '') ?? mark?.note ?? '';
                              void act({ action: 'set_condition', conditionText: c, status: s, note });
                            }}
                            className={`px-2.5 py-1.5 text-xs border capitalize ${status === s ? 'bg-[#14171A] text-white border-[#14171A]' : 'border-[#B8C2BD] text-[#14171A] hover:border-[#14171A]'} disabled:opacity-50`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="espresso-card p-5">
              <h2 className="font-display text-base font-bold text-[#14171A]">Catalyst calendar</h2>
              {data.record.catalysts.length === 0 ? (
                <p className="mt-2 text-xs text-[#3F4542]">No catalysts logged. Add the dated events that would confirm or challenge the thesis.</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#B8C2BD]">
                  {data.record.catalysts.map((k) => (
                    <li key={k.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono">{k.date}</span> <span className="text-[#14171A]">{k.event}</span>
                        <span className="text-[#3F4542]"> · {k.expectedImpact}</span>
                      </div>
                      {!readOnly && (
                        <button type="button" className="underline text-[#3F4542]" disabled={busy} onClick={() => void act({ action: 'remove_catalyst', id: k.id })}>Remove</button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <form
                  className="mt-4 grid gap-2 sm:grid-cols-[9rem_1fr_8rem_auto]"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await act({ action: 'add_catalyst', ...cat })) setCat({ date: '', event: '', expectedImpact: 'unknown' });
                  }}
                >
                  <input aria-label="Catalyst date" type="date" required className={field} value={cat.date} onChange={(e) => setCat({ ...cat, date: e.target.value })} />
                  <input aria-label="Catalyst event" required placeholder="What happens" className={field} value={cat.event} onChange={(e) => setCat({ ...cat, event: e.target.value })} />
                  <select aria-label="Expected impact" className={field} value={cat.expectedImpact} onChange={(e) => setCat({ ...cat, expectedImpact: e.target.value })}>
                    <option value="supports">Supports</option><option value="challenges">Challenges</option><option value="unknown">Unknown</option>
                  </select>
                  <button type="submit" className={btn} disabled={busy}>Add</button>
                </form>
              )}
            </section>

            <section className="espresso-card p-5">
              <h2 className="font-display text-base font-bold text-[#14171A]">Conviction log</h2>
              {data.record.convictionLog.length === 0 ? (
                <p className="mt-2 text-xs text-[#3F4542]">
                  No entries. The thesis was prepared with its own stated conviction; log a change here when evidence moves it.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#B8C2BD]">
                  {[...data.record.convictionLog].reverse().map((c) => (
                    <li key={c.id} className="py-2 text-xs">
                      <span className="font-mono">{c.date}</span> <strong className="text-[#14171A]">{c.conviction}</strong>
                      <div className="text-[#3F4542] mt-0.5">{c.note}</div>
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <form
                  className="mt-4 grid gap-2 sm:grid-cols-[7rem_1fr_auto]"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await act({ action: 'log_conviction', ...conv })) setConv({ conviction: conv.conviction, note: '' });
                  }}
                >
                  <select aria-label="Conviction" className={field} value={conv.conviction} onChange={(e) => setConv({ ...conv, conviction: e.target.value })}>
                    <option>High</option><option>Medium</option><option>Low</option>
                  </select>
                  <input aria-label="What drove the change" required placeholder="What drove it" className={field} value={conv.note} onChange={(e) => setConv({ ...conv, note: e.target.value })} />
                  <button type="submit" className={btn} disabled={busy}>Log</button>
                </form>
              )}
            </section>
          </div>

          <section className="espresso-card p-5">
            <h2 className="font-display text-base font-bold text-[#14171A]">Evidence log</h2>
            {data.events.length === 0 ? (
              <p className="mt-2 text-xs text-[#3F4542]">
                No monitoring updates yet. Log a signal from the thesis reader and it will appear here.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#B8C2BD]">
                {data.events.map((e, i) => (
                  <li key={e.id ?? i} className="py-2 text-xs">
                    <span className="font-mono">{e.createdAt.slice(0, 10)}</span> <strong className="text-[#14171A]">{e.materiality}</strong>
                    <div className="text-[#3F4542] mt-0.5">{e.whatChanged}</div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
