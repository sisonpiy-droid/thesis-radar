'use client';

// Thesis Tracker & Feature #8 Live Catalyst Alert Monitor:
// Keeps a thesis falsifiable with live Exa + Tavily + SEC/RSS catalyst scans,
// crimson Falsification Alerts, emerald Safe-Bucket Bring-Back Triggers,
// 1-click Approve/Dismiss on Revision Proposals, catalyst calendar, and conviction log.
// Only thesis text, retrieved cited sources, logged monitoring events, and analyst entries are shown. Nothing is fabricated.

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  ExternalLink,
  Loader2,
  Radar,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { EpistemicClassV4, RevisionProposal } from '@/lib/platform/evidenceGraph';
import { getCachedSessionThesis } from '@/lib/navigation/sessionThesisCache';
import type { ThesisEvolutionEventV4 } from '@/lib/radar/v4Types';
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

interface CatalystSourceStatusUi {
  source: 'exa' | 'tavily' | 'sec_edgar' | 'public_rss';
  label: string;
  status: 'ok' | 'unconnected' | 'degraded' | 'offline_disabled';
  itemsCount: number;
  note: string;
}

interface TriggeredFalsificationAlertUi {
  condition: string;
  signalTitle: string;
  evidenceSummary: string;
  sourceUrl: string;
  sourceDate: string;
  epistemicClass: EpistemicClassV4;
  materiality: ThesisEvolutionEventV4['materiality'];
  eventId?: string;
  proposalId?: string;
}

interface TriggeredSafeBucketAlertUi {
  companyName: string;
  bringBackTrigger: string;
  signalTitle: string;
  evidenceSummary: string;
  sourceUrl: string;
  sourceDate: string;
  epistemicClass: EpistemicClassV4;
  eventId?: string;
  proposalId?: string;
}

interface LiveCatalystScanUi {
  ok: true;
  thesisId: string;
  scannedAt: string;
  sourcesQueried: CatalystSourceStatusUi[];
  eventsCreated: ThesisEvolutionEventV4[];
  proposalsCreated: RevisionProposal[];
  triggeredFalsifications: TriggeredFalsificationAlertUi[];
  triggeredSafeBucket: TriggeredSafeBucketAlertUi[];
  summary: string;
  llmUsed: boolean;
  modelUsed: string;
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

const SOURCE_PILL_STYLE: Record<CatalystSourceStatusUi['status'], string> = {
  ok: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/35',
  unconnected: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]',
  degraded: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  offline_disabled: 'bg-[#F1F5F9] text-[#64748B] border-[#CBD5E1]',
};

const MATERIALITY_BADGE: Record<string, string> = {
  critical: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  high: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/35',
  medium: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/30',
  low: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
};

// Same hash as the server (sha1, 10 hex) is not needed: the server keys by text, so we look up by text via a map the API returns.
async function sha1Key(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text.trim()));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `c_${hex.slice(0, 10)}`;
}

export function ThesisTrackerView({
  theses,
  referenceCase,
  isCloningRef = false,
  onOpenThesis,
  onCreateNew,
  onCloneReference,
  onOpenReference,
}: {
  theses: ThesisSummaryCard[];
  referenceCase?: ThesisSummaryCard;
  isCloningRef?: boolean;
  onOpenThesis: (id: string) => void;
  onCreateNew?: () => void;
  onCloneReference?: () => void;
  onOpenReference?: () => void;
}) {
  const selectableTheses = React.useMemo(() => {
    const map = new Map<string, ThesisSummaryCard>();
    // Put session-cached theses first, then canonical reference benchmark, then server list
    const sessionBacked: ThesisSummaryCard[] = [];
    const serverOnly: ThesisSummaryCard[] = [];
    for (const t of theses) {
      if (getCachedSessionThesis(t.id)) sessionBacked.push(t);
      else serverOnly.push(t);
    }
    for (const t of sessionBacked) map.set(t.id, t);
    if (referenceCase) map.set(referenceCase.id, referenceCase);
    for (const t of serverOnly) {
      if (!map.has(t.id)) map.set(t.id, t);
    }
    return Array.from(map.values());
  }, [theses, referenceCase]);

  const preferredInitialId =
    selectableTheses.find((t) => Boolean(getCachedSessionThesis(t.id)))?.id ??
    referenceCase?.id ??
    selectableTheses[0]?.id ??
    '';
  const [thesisId, setThesisId] = useState<string>(preferredInitialId);
  const [data, setData] = useState<Payload | null>(null);
  const [keys, setKeys] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState({ date: '', event: '', expectedImpact: 'unknown' });
  const [conv, setConv] = useState({ conviction: 'Medium', note: '' });

  // Feature #8: Live Catalyst Monitor & Revision Proposals state
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LiveCatalystScanUi | null>(null);
  const [evolutionEvents, setEvolutionEvents] = useState<ThesisEvolutionEventV4[]>([]);
  const [pendingProposals, setPendingProposals] = useState<RevisionProposal[]>([]);
  const [reviewingProposalId, setReviewingProposalId] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const load = useCallback(async (id: string, opts?: { preserveScan?: boolean }) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    if (!opts?.preserveScan) {
      setScanResult(null);
      setScanNotice(null);
    }
    try {
      const [res, evoRes] = await Promise.all([
        fetch(`/api/thesis-tracker?thesisId=${encodeURIComponent(id)}`, { cache: 'no-store' }),
        fetch(`/api/monitoring/evolution?thesisId=${encodeURIComponent(id)}`, { cache: 'no-store' }).catch(
          () => null
        ),
      ]);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Ephemeral Lambda fallback: hydrate live tracker directly from session-cached thesis
        const cached = getCachedSessionThesis(id);
        if (cached) {
          const conditions = cached.centralThesis?.falsificationConditions ?? [];
          const storageKey = `thesisradar:sessionTracker:${id}`;
          let savedRecord: Tracker = { conditions: {}, catalysts: [], convictionLog: [] };
          try {
            const raw = window.sessionStorage.getItem(storageKey);
            if (raw) savedRecord = JSON.parse(raw) as Tracker;
          } catch {
            /* ignore */
          }
          const triggeredCount = Object.values(savedRecord.conditions).filter((c) => c.status === 'triggered').length;
          const untestedCount = Math.max(0, conditions.length - Object.keys(savedRecord.conditions).length);
          const fallbackPayload: Payload = {
            thesis: {
              id: cached.id,
              title: cached.title,
              version: cached.version,
              preparedDate: cached.preparedDate,
              readOnlyReference: Boolean(cached.readOnlyReference),
            },
            conditions,
            record: savedRecord,
            status: {
              state: triggeredCount > 0 ? 'broken' : 'holding',
              headline:
                triggeredCount > 0
                  ? `${triggeredCount} falsification condition(s) triggered`
                  : `Thesis holding (${untestedCount} condition${untestedCount === 1 ? '' : 's'} untested)`,
              reasons:
                triggeredCount > 0
                  ? ['At least one falsification condition has been marked triggered in this session.']
                  : ['Tracking active from current workspace session; mark each falsification condition as primary evidence arrives.'],
              daysSinceActivity: 0,
            },
            events: [],
          };
          setData(fallbackPayload);
          const entries = await Promise.all(conditions.map(async (c) => [c, await sha1Key(c)] as const));
          setKeys(Object.fromEntries(entries));
          setEvolutionEvents([]);
          setPendingProposals([]);
          return;
        }
        throw new Error(json.error || 'Could not load the tracker.');
      }
      setData(json);
      const entries = await Promise.all((json.conditions as string[]).map(async (c) => [c, await sha1Key(c)] as const));
      setKeys(Object.fromEntries(entries));

      if (evoRes && evoRes.ok) {
        const evoJson = (await evoRes.json()) as {
          events?: ThesisEvolutionEventV4[];
          pendingProposals?: RevisionProposal[];
        };
        setEvolutionEvents(Array.isArray(evoJson.events) ? evoJson.events : []);
        setPendingProposals(Array.isArray(evoJson.pendingProposals) ? evoJson.pendingProposals : []);
      } else {
        setEvolutionEvents([]);
        setPendingProposals([]);
      }
    } catch (e) {
      setData(null);
      setEvolutionEvents([]);
      setPendingProposals([]);
      setError(e instanceof Error ? e.message : 'Could not load the tracker.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectableTheses.length === 0) {
      if (thesisId) {
        setThesisId('');
        setData(null);
        setEvolutionEvents([]);
        setPendingProposals([]);
        setScanResult(null);
      }
      return;
    }
    if (!thesisId || !selectableTheses.some((t) => t.id === thesisId)) {
      const preferred =
        selectableTheses.find((t) => Boolean(getCachedSessionThesis(t.id)))?.id ??
        referenceCase?.id ??
        selectableTheses[0].id;
      setThesisId(preferred);
    }
  }, [selectableTheses, thesisId, referenceCase?.id]);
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        // Session-fallback mutation when serverless instance did not have the ephemeral thesis row
        if (data && getCachedSessionThesis(thesisId)) {
          const nextRec: Tracker = JSON.parse(JSON.stringify(data.record));
          const nowIso = new Date().toISOString();
          if (body.action === 'set_condition' && typeof body.key === 'string') {
            nextRec.conditions[body.key] = {
              status: (body.status as CondStatus) || 'untested',
              note: typeof body.note === 'string' ? body.note : undefined,
              updatedAt: nowIso,
            };
          } else if (body.action === 'add_catalyst' && typeof body.event === 'string') {
            nextRec.catalysts = [
              ...nextRec.catalysts,
              {
                id: `cat_${Date.now()}`,
                date: String(body.date || nowIso.slice(0, 10)),
                event: body.event,
                expectedImpact: String(body.expectedImpact || 'unknown'),
              },
            ].sort((a, b) => a.date.localeCompare(b.date));
          } else if (body.action === 'remove_catalyst' && typeof body.id === 'string') {
            nextRec.catalysts = nextRec.catalysts.filter((c) => c.id !== body.id);
          } else if (body.action === 'add_conviction' && typeof body.note === 'string') {
            nextRec.convictionLog = [
              {
                id: `conv_${Date.now()}`,
                date: nowIso.slice(0, 10),
                conviction: String(body.conviction || 'Medium'),
                note: body.note,
              },
              ...nextRec.convictionLog,
            ];
          } else if (body.action === 'mark_reviewed') {
            nextRec.lastReviewedAt = nowIso;
          }
          try {
            window.sessionStorage.setItem(`thesisradar:sessionTracker:${thesisId}`, JSON.stringify(nextRec));
          } catch {
            /* ignore */
          }
          const triggeredCount = Object.values(nextRec.conditions).filter((c) => c.status === 'triggered').length;
          const untestedCount = Math.max(0, data.conditions.length - Object.keys(nextRec.conditions).length);
          setData({
            ...data,
            record: nextRec,
            status: {
              state: triggeredCount > 0 ? 'broken' : 'holding',
              headline:
                triggeredCount > 0
                  ? `${triggeredCount} falsification condition(s) triggered`
                  : `Thesis holding (${untestedCount} condition${untestedCount === 1 ? '' : 's'} untested)`,
              reasons:
                triggeredCount > 0
                  ? ['At least one falsification condition has been marked triggered.']
                  : ['Updated cleanly in active session tracker.'],
              daysSinceActivity: 0,
            },
          });
          return true;
        }
        throw new Error(json.error || 'Update failed.');
      }
      setData((d) => (d ? { ...d, record: json.record, status: json.status } : d));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleScanLiveCatalysts() {
    if (!thesisId || scanning) return;
    setScanning(true);
    setError(null);
    setScanNotice(null);
    try {
      const res = await fetch('/api/monitoring/evolution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'scan_live_catalysts',
          thesisId,
        }),
      });
      const json = (await res.json()) as LiveCatalystScanUi & { error?: string };
      if (!res.ok) throw new Error(json.error || 'Live catalyst scan failed.');
      setScanResult(json);
      setScanNotice({ text: json.summary, tone: 'ok' });
      await load(thesisId, { preserveScan: true });
    } catch (e) {
      setScanNotice({
        text: e instanceof Error ? e.message : 'Live catalyst scan failed.',
        tone: 'err',
      });
    } finally {
      setScanning(false);
    }
  }

  async function handleReviewProposal(proposalId: string, decision: 'accepted' | 'rejected') {
    if (reviewingProposalId) return;
    setReviewingProposalId(proposalId);
    setScanNotice(null);
    try {
      const res = await fetch('/api/evidence-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'review_proposal',
          proposalId,
          decision,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Proposal review failed.');
      setPendingProposals((prev) => prev.filter((p) => p.id !== proposalId));
      setScanNotice({
        text:
          decision === 'accepted'
            ? `Approved Revision Proposal ${proposalId} — queued for next thesis version.`
            : `Dismissed Revision Proposal ${proposalId} — audit trail preserved.`,
        tone: 'ok',
      });
    } catch (e) {
      setScanNotice({
        text: e instanceof Error ? e.message : 'Proposal review failed.',
        tone: 'err',
      });
    } finally {
      setReviewingProposalId(null);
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
        {selectableTheses.length > 0 && (
          <label className="text-xs text-[#3F4542]">
            Thesis
            <select className={`${field} mt-1 min-w-[16rem]`} value={thesisId} onChange={(e) => setThesisId(e.target.value)}>
              {selectableTheses.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.isReferenceCase ? 'Reference Benchmark' : `v${t.version}`})
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {selectableTheses.length === 0 && (
        <div className="rounded-2xl bg-white border border-[#E6E4DE] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E6E4DE] flex items-center justify-center text-[#52525B]">
            <Radar className="h-5 w-5" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-base font-semibold text-[#111318]">
              No active workspace theses being tracked yet
            </h2>
            <p className="text-xs text-[#52525B] leading-relaxed">
              Clone the read-only Indian Kids&apos; Toys benchmark into your workspace to test live falsification monitoring immediately, or generate a new sector thesis.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {onCloneReference && (
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition disabled:opacity-60"
              >
                {isCloningRef ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {isCloningRef ? 'Cloning Benchmark...' : 'Clone Reference Case to Track'}
              </button>
            )}
            {onCreateNew && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white hover:bg-[#F4F2EC] border border-[#E2DFD7] text-xs font-medium text-[#111318] transition"
              >
                Create New Thesis
              </button>
            )}
            {onOpenReference && (
              <button
                type="button"
                onClick={onOpenReference}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#52525B] hover:text-[#111318] transition"
              >
                Inspect Toys Reference
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#B3261E]/35 bg-[#B3261E]/[0.04] text-[#B3261E] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3"
        >
          <span>{error}</span>
          <div className="flex flex-wrap items-center gap-2">
            {referenceCase && thesisId !== referenceCase.id && (
              <button
                type="button"
                onClick={() => setThesisId(referenceCase.id)}
                className="px-3 py-1.5 rounded-lg bg-[#111318] text-white text-[11px] font-medium hover:bg-[#27272A] transition"
              >
                Track Toys Reference Benchmark
              </button>
            )}
            {onCloneReference && (
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E2DFD7] text-[#111318] text-[11px] font-medium hover:bg-[#F4F2EC] transition disabled:opacity-60"
              >
                Clone Editable Copy
              </button>
            )}
          </div>
        </div>
      )}
      {scanNotice && (
        <div
          role="status"
          className={`rounded-xl px-3.5 py-2.5 text-xs border ${
            scanNotice.tone === 'ok'
              ? 'bg-[#0F766E]/10 border-[#0F766E]/35 text-[#0F172A]'
              : 'bg-[#B91C1C]/10 border-[#B91C1C]/35 text-[#0F172A]'
          }`}
        >
          {scanNotice.text}
        </div>
      )}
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
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={scanning || busy}
                  onClick={() => void handleScanLiveCatalysts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm disabled:opacity-60 transition"
                >
                  {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
                  {scanning ? 'Scanning Live Catalysts...' : 'Check for New Signals (Exa + Tavily)'}
                </button>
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

          {/* Feature #8: Live Catalyst Scan Results — Crimson Falsification Alerts & Emerald Safe-Bucket Bring-Back Triggers */}
          {(scanning || scanResult) && (
            <section className="espresso-card rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {scanning ? (
                    <Loader2 className="h-4 w-4 text-[#1D4ED8] animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  )}
                  <h2 className="font-display text-base font-bold text-[#0F172A]">
                    {scanning
                      ? 'Scanning Live Watchlist Catalysts (Exa + Tavily + SEC EDGAR + Public RSS)...'
                      : `Live Catalyst Scan Report · ${scanResult!.scannedAt.slice(0, 16).replace('T', ' ')} UTC`}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {scanning
                    ? ['Exa', 'Tavily', 'SEC EDGAR', 'Public RSS'].map((lbl) => (
                        <span
                          key={lbl}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-[#1D4ED8]/30 bg-[#1D4ED8]/5 font-mono text-[10px] text-[#1D4ED8] animate-pulse"
                        >
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          {lbl}
                        </span>
                      ))
                    : scanResult && (
                        <>
                          {scanResult.sourcesQueried.map((s) => (
                            <span
                              key={s.source}
                              title={s.note}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] font-medium ${SOURCE_PILL_STYLE[s.status]}`}
                            >
                              <span>{s.label}</span>
                              <span>
                                {s.status === 'ok' ? `✓ ${s.itemsCount}` : s.status.replace('_', ' ')}
                              </span>
                            </span>
                          ))}
                          <span className="px-2 py-0.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] font-mono text-[10px] text-[#334155]">
                            {scanResult.llmUsed ? `Gemini (${scanResult.modelUsed})` : 'Deterministic'}
                          </span>
                        </>
                      )}
                </div>
              </div>

              {!scanning && scanResult && (
                <div className="space-y-4">
                  {/* Triggered Falsification Alerts (Crimson) */}
                  <div className="rounded-xl border border-[#B91C1C]/35 bg-[#B91C1C]/[0.04] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#B91C1C] flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Triggered Falsification Alerts ({scanResult.triggeredFalsifications.length})
                      </span>
                      <span className="font-mono text-[10px] text-[#B91C1C]">
                        Disconfirming Signals vs. Kill Criteria
                      </span>
                    </div>
                    {scanResult.triggeredFalsifications.length === 0 ? (
                      <p className="text-xs text-[#475569]">
                        No retrieved external signals triggered a thesis falsification condition during this scan.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {scanResult.triggeredFalsifications.map((alert, idx) => (
                          <div
                            key={`${alert.sourceUrl}-${idx}`}
                            className="rounded-lg bg-white border border-[#B91C1C]/30 p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="font-semibold text-[#B91C1C]">{alert.signalTitle}</div>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded border border-[#B91C1C]/35 bg-[#B91C1C]/10 font-mono text-[9px] uppercase font-semibold text-[#B91C1C]">
                                  {alert.materiality}
                                </span>
                                <span className="font-mono text-[10px] text-[#64748B]">
                                  {alert.sourceDate}
                                </span>
                              </div>
                            </div>
                            <div className="text-[11px] text-[#0F172A]">
                              <span className="font-mono uppercase text-[10px] text-[#B91C1C] font-semibold">
                                Matched Kill Condition:{' '}
                              </span>
                              {alert.condition}
                            </div>
                            <p className="text-[11px] text-[#334155] leading-relaxed">
                              {alert.evidenceSummary}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <a
                                href={alert.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-mono text-[10px] text-[#B91C1C] hover:underline break-all"
                              >
                                Verify Retrieved Source <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              </a>
                              {!readOnly && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void act({
                                      action: 'set_condition',
                                      conditionText: alert.condition,
                                      status: 'triggered',
                                      note: `${alert.signalTitle} (${alert.sourceUrl})`,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold text-[10px] disabled:opacity-50 transition"
                                >
                                  Mark Condition Triggered
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Safe-Bucket Bring-Back Triggers (Emerald) */}
                  <div className="rounded-xl border border-[#0F766E]/35 bg-[#0F766E]/[0.04] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#0F766E] flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Safe-Bucket Bring-Back Triggers ({scanResult.triggeredSafeBucket.length})
                      </span>
                      <span className="font-mono text-[10px] text-[#0F766E]">
                        Re-Entry Watchlist Signals
                      </span>
                    </div>
                    {scanResult.triggeredSafeBucket.length === 0 ? (
                      <p className="text-xs text-[#475569]">
                        No Safe-Bucket company matched a live bring-back trigger in this scan.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {scanResult.triggeredSafeBucket.map((sb, idx) => (
                          <div
                            key={`${sb.companyName}-${idx}`}
                            className="rounded-lg bg-white border border-[#0F766E]/30 p-3 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#0F766E]">
                                {sb.companyName} — {sb.signalTitle}
                              </span>
                              <span className="font-mono text-[10px] text-[#64748B]">
                                {sb.sourceDate}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#0F172A]">
                              <span className="font-mono uppercase text-[10px] text-[#0F766E] font-semibold">
                                Bring-Back Trigger:{' '}
                              </span>
                              {sb.bringBackTrigger}
                            </div>
                            <p className="text-[11px] text-[#334155] leading-relaxed">
                              {sb.evidenceSummary}
                            </p>
                            <a
                              href={sb.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-mono text-[10px] text-[#0F766E] hover:underline break-all"
                            >
                              Inspect Retrieved Source <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Pending Revision Proposals — 1-Click Approve / Dismiss */}
          {pendingProposals.length > 0 && (
            <section className="espresso-card rounded-2xl p-5 space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#14171A]">
                  Pending Revision Proposals ({pendingProposals.length})
                </h2>
                <p className="text-xs text-[#3F4542] mt-0.5">
                  Version-preserving revision proposals generated by incremental evidence-graph propagation. Approve to adopt or dismiss while preserving audit history.
                </p>
              </div>
              <div className="space-y-2.5">
                {pendingProposals.map((prop) => {
                  const isReviewing = reviewingProposalId === prop.id;
                  const matCls = MATERIALITY_BADGE[prop.materiality] ?? MATERIALITY_BADGE.medium;
                  return (
                    <div
                      key={prop.id}
                      className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-semibold ${matCls}`}
                            >
                              {prop.materiality}
                            </span>
                            <span className="font-mono text-[10px] text-[#64748B]">
                              {prop.id} · {prop.createdAt.slice(0, 10)}
                            </span>
                          </div>
                          <div className="font-medium text-[#0F172A] leading-snug">{prop.summary}</div>
                          {(prop.affectedHypotheses.length > 0 || prop.affectedModels.length > 0) && (
                            <div className="text-[11px] text-[#475569]">
                              Impacts {prop.affectedHypotheses.length} hypothesis/recommendation node(s) ·{' '}
                              {prop.affectedModels.length} model input(s)
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={Boolean(reviewingProposalId)}
                            onClick={() => void handleReviewProposal(prop.id, 'accepted')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-semibold text-xs disabled:opacity-50 transition"
                          >
                            {isReviewing ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Check className="h-3 w-3" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(reviewingProposalId)}
                            onClick={() => void handleReviewProposal(prop.id, 'rejected')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#B91C1C]/35 font-semibold text-xs disabled:opacity-50 transition"
                          >
                            <X className="h-3 w-3" />
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#14171A]">
                Thesis Evolution &amp; Evidence Log ({evolutionEvents.length || data.events.length})
              </h2>
              <span className="font-mono text-[10px] text-[#64748B]">
                What We Believed → What We Learned → Decision Implication
              </span>
            </div>
            {evolutionEvents.length > 0 ? (
              <ul className="mt-3 divide-y divide-[#E2E8F0]">
                {evolutionEvents.map((ev) => {
                  const matCls = MATERIALITY_BADGE[ev.materiality] ?? MATERIALITY_BADGE.medium;
                  return (
                    <li key={ev.id} className="py-3 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-semibold ${matCls}`}
                          >
                            {ev.materiality}
                          </span>
                          <span className="font-mono text-[10px] text-[#475569] uppercase">
                            {ev.sourceCategory.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {ev.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <div className="text-[#334155]">
                        <strong className="text-[#0F172A]">Believed:</strong> {ev.whatWeBelieved}
                      </div>
                      <div className="text-[#0F172A]">
                        <strong>Learned:</strong> {ev.whatWeLearned}
                      </div>
                      <div className="text-[#475569]">
                        <strong className="text-[#0F172A]">Changed:</strong> {ev.whatChanged}
                      </div>
                      <div className="text-[#1D4ED8] font-medium">
                        <strong>Implication:</strong> {ev.decisionImplication}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : data.events.length === 0 ? (
              <p className="mt-2 text-xs text-[#3F4542]">
                No monitoring updates yet. Click &ldquo;Check for New Signals (Exa + Tavily)&rdquo; above or log a signal from the thesis reader and it will appear here.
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
