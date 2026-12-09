'use client';

// Thesis Tracker & Feature #8 Live Catalyst Alert Monitor:
// Keeps a thesis falsifiable with live Exa + Tavily + SEC/RSS catalyst scans,
// crimson Falsification Alerts, emerald Safe-Bucket Bring-Back Triggers,
// 1-click Approve/Dismiss on Revision Proposals, catalyst calendar, and conviction log.
// Only thesis text, retrieved cited sources, logged monitoring events, and analyst entries are shown. Nothing is fabricated.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Calculator,
  Check,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  Radar,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  useAnimeStaggerReveal,
  useAnimeStateConfirm,
} from '@/lib/motion/animeMotion';
import {
  BklitAreaChart,
  type BklitChartMarker,
  type BklitChartPoint,
  type BklitChartSeries,
} from '@/components/charts/BklitAreaChart';
import type { CrossModuleLaunchContext } from '@/lib/modules/sharedIntelligence';
import type { EpistemicClassV4, RevisionProposal } from '@/lib/platform/evidenceGraph';
import { isSafeHttpUrl, sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import { getCachedSessionThesis } from '@/lib/navigation/sessionThesisCache';
import { evaluateResearchQualityGateV5 } from '@/lib/radar/researchQualityGateV5';
import type {
  InvestabilityVerdictV4,
  ResearchQualityAuditV5,
  ThesisEvolutionEventV4,
} from '@/lib/radar/v4Types';
import type { ThesisSummaryCard } from './HomeWorkspaceView';

type CondStatus = 'untested' | 'holding' | 'triggered';
interface Tracker {
  conditions: Record<string, { status: CondStatus; note?: string; updatedAt: string }>;
  catalysts: { id: string; date: string; event: string; expectedImpact: string; notes?: string }[];
  convictionLog: { id: string; date: string; conviction: string; note: string }[];
  lastReviewedAt?: string;
  updatedAt?: string;
}
interface Status { state: 'broken' | 'challenged' | 'stale' | 'holding'; headline: string; reasons: string[]; daysSinceActivity: number | null }
interface QualityAuditSummaryUi {
  overallQualityScore: number;
  readinessStatus: ResearchQualityAuditV5['readinessStatus'];
  reviewerSummary: string;
  flaggedWeaknessesCount: number;
  flaggedWeaknesses: string[];
  staleSourcesCount: number;
  suspectedEntityIssuesCount: number;
}
interface Payload {
  thesis: {
    id: string;
    title: string;
    version: number;
    preparedDate: string;
    readOnlyReference: boolean;
    convictionLevel?: string;
    investabilityVerdict?: InvestabilityVerdictV4;
    mandateFitScore?: number | null;
    skepticismScore?: number | null;
  };
  investabilityVerdict?: InvestabilityVerdictV4;
  qualityAuditSummary?: QualityAuditSummaryUi | null;
  mandateFitScore?: number | null;
  skepticismScore?: number | null;
  trackerVersion?: number;
  conditions: string[];
  record: Tracker;
  status: Status;
  events: { id?: string; createdAt: string; materiality: string; whatChanged?: string }[];
}

export type TrackerCrossModuleTarget =
  | 'commercial-signals'
  | 'deal-intelligence'
  | 'financial-modelling'
  | 'ic-pack'
  | 'reader'
  | 'tracker'
  | 'security';

export interface ThesisTrackerViewProps {
  theses: ThesisSummaryCard[];
  referenceCase?: ThesisSummaryCard;
  isCloningRef?: boolean;
  initialThesisId?: string | null;
  onOpenThesis: (id: string) => void;
  onCreateNew?: () => void;
  onCloneReference?: () => void;
  onOpenReference?: () => void;
  onNavigateModule?: (
    target: TrackerCrossModuleTarget,
    ctx: CrossModuleLaunchContext
  ) => void;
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

const VERDICT_BADGE: Record<
  InvestabilityVerdictV4,
  { label: string; cls: string }
> = {
  not_investable: {
    label: 'NOT INVESTABLE',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/40',
  },
  monitor_only: {
    label: 'MONITOR ONLY',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/40',
  },
  investable_conditional: {
    label: 'CONDITIONAL',
    cls: 'bg-[#1D4ED8]/10 text-[#1D4ED8] border-[#1D4ED8]/35',
  },
  investable_high_conviction: {
    label: 'HIGH CONVICTION',
    cls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/35',
  },
};

const QUALITY_GATE_BADGE: Record<
  ResearchQualityAuditV5['readinessStatus'],
  { label: string; cls: string }
> = {
  ic_ready: {
    label: 'Quality Gate: IC-Ready',
    cls: 'bg-[#0F766E]/10 text-[#0F766E] border-[#0F766E]/35',
  },
  needs_verification: {
    label: 'Quality Gate: Needs Verification',
    cls: 'bg-[#B45309]/10 text-[#B45309] border-[#B45309]/35',
  },
  weak_research_flagged: {
    label: 'Quality Gate: Weak Research Flagged',
    cls: 'bg-[#B91C1C]/10 text-[#B91C1C] border-[#B91C1C]/35',
  },
};

// Same hash as the server (sha1, 10 hex) is not needed: the server keys by text, so we look up by text via a map the API returns.
async function sha1Key(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text.trim()));
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `c_${hex.slice(0, 10)}`;
}

const CONVICTION_CHART_SERIES: BklitChartSeries[] = [
  {
    key: 'conviction',
    label: 'Conviction Level',
    color: '#1D4ED8',
    fillOpacity: 0.16,
    strokeWidth: 2,
    formatValue: (v) => scoreToConvictionLabel(v),
  },
];

function convictionToScore(conviction: string): number | null {
  const norm = conviction.trim().toLowerCase();
  if (norm.includes('high') || norm.includes('strong')) return 3;
  if (norm.includes('medium') || norm.includes('moderate') || norm.includes('conditional')) return 2;
  if (norm.includes('low') || norm.includes('weak') || norm.includes('broken')) return 1;
  return null;
}

function scoreToConvictionLabel(val: number): string {
  if (val >= 2.5) return 'High';
  if (val >= 1.5) return 'Medium';
  if (val >= 0.5) return 'Low';
  return '—';
}

function formatTrajectoryDate(isoDate: string, includeYear: boolean): string {
  const clean = isoDate.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  const year = parts[0];
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!Number.isFinite(monthIdx) || monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) {
    return clean;
  }
  return includeYear ? `${months[monthIdx]} ${day} '${year.slice(-2)}` : `${months[monthIdx]} ${day}`;
}

export function ThesisTrackerView({
  theses,
  referenceCase,
  isCloningRef = false,
  initialThesisId,
  onOpenThesis,
  onCreateNew,
  onCloneReference,
  onOpenReference,
  onNavigateModule,
}: ThesisTrackerViewProps) {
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
    (initialThesisId && selectableTheses.some((t) => t.id === initialThesisId)
      ? initialThesisId
      : initialThesisId && getCachedSessionThesis(initialThesisId)
        ? initialThesisId
        : null) ??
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
  // Non-blocking inline condition note editor (replaces window.prompt — Cancel never mutates state)
  const [editingCondition, setEditingCondition] = useState<{
    conditionText: string;
    status: CondStatus;
    note: string;
  } | null>(null);

  // Feature #8: Live Catalyst Monitor & Revision Proposals state
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LiveCatalystScanUi | null>(null);
  const [evolutionEvents, setEvolutionEvents] = useState<ThesisEvolutionEventV4[]>([]);
  const [pendingProposals, setPendingProposals] = useState<RevisionProposal[]>([]);
  const [reviewingProposalId, setReviewingProposalId] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    text: string;
    tone: 'ok' | 'err';
    showRefineLink?: boolean;
  } | null>(null);

  // Auto-select initialThesisId whenever caller passes or updates it
  useEffect(() => {
    const target = initialThesisId?.trim();
    if (!target) return;
    if (
      selectableTheses.some((t) => t.id === target) ||
      Boolean(getCachedSessionThesis(target))
    ) {
      setThesisId(target);
    }
  }, [initialThesisId, selectableTheses]);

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
          const cachedAudit = cached.v5QualityAudit ?? evaluateResearchQualityGateV5(cached);
          const cachedVerdict: InvestabilityVerdictV4 =
            cached.investabilityVerdict ??
            cached.v4Assassination?.investabilityVerdict ??
            'investable_conditional';
          const fallbackPayload: Payload = {
            thesis: {
              id: cached.id,
              title: cached.title,
              version: cached.version,
              preparedDate: cached.preparedDate,
              readOnlyReference: Boolean(cached.readOnlyReference),
              convictionLevel: cached.executiveSummary?.convictionLevel,
              investabilityVerdict: cachedVerdict,
              mandateFitScore: cached.v5MandateAlignment?.overallFitScore ?? null,
              skepticismScore: cached.v5DevilsAdvocate?.overallSkepticismScore ?? null,
            },
            investabilityVerdict: cachedVerdict,
            mandateFitScore: cached.v5MandateAlignment?.overallFitScore ?? null,
            skepticismScore: cached.v5DevilsAdvocate?.overallSkepticismScore ?? null,
            qualityAuditSummary: {
              overallQualityScore: cachedAudit.overallQualityScore,
              readinessStatus: cachedAudit.readinessStatus,
              reviewerSummary: cachedAudit.reviewerSummary,
              flaggedWeaknessesCount: cachedAudit.flaggedWeaknesses.length,
              flaggedWeaknesses: cachedAudit.flaggedWeaknesses.slice(0, 4),
              staleSourcesCount: cachedAudit.staleSourcesCount,
              suspectedEntityIssuesCount: cachedAudit.suspectedEntityIssuesCount,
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
      const payloadWithVersion =
        typeof data?.trackerVersion === 'number' && data.trackerVersion > 0
          ? { thesisId, expectedVersion: data.trackerVersion, ...body }
          : { thesisId, ...body };
      const res = await fetch('/api/thesis-tracker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadWithVersion),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setError(
          json.error ||
            'Version conflict (409): Tracker was modified in another session. Refreshing latest state.'
        );
        await load(thesisId, { preserveScan: true });
        return false;
      }
      if (!res.ok) {
        // Session-fallback mutation when serverless instance did not have the ephemeral thesis row
        if (data && getCachedSessionThesis(thesisId)) {
          const nextRec: Tracker = JSON.parse(JSON.stringify(data.record));
          const nowIso = new Date().toISOString();
          if (body.action === 'set_condition' && typeof body.conditionText === 'string') {
            const condKey = await sha1Key(body.conditionText);
            nextRec.conditions[condKey] = {
              status: (body.status as CondStatus) || 'untested',
              note: typeof body.note === 'string' && body.note.trim() ? body.note.trim() : undefined,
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
          } else if (body.action === 'log_conviction' && typeof body.note === 'string') {
            nextRec.convictionLog = [
              ...nextRec.convictionLog,
              {
                id: `conv_${Date.now()}`,
                date: nowIso.slice(0, 10),
                conviction: String(body.conviction || 'Medium'),
                note: body.note,
              },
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
      setData((d) =>
        d
          ? {
              ...d,
              record: json.record,
              status: json.status,
              trackerVersion:
                typeof json.trackerVersion === 'number'
                  ? json.trackerVersion
                  : (d.trackerVersion ?? 0) + 1,
            }
          : d
      );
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
            ? `Approved Revision Proposal ${proposalId} — queued for the next thesis version. Open the thesis Refine Drawer to apply & publish the new version.`
            : `Dismissed Revision Proposal ${proposalId} — audit trail preserved.`,
        tone: 'ok',
        showRefineLink: decision === 'accepted',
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
  const field =
    'w-full rounded-xl border border-[#E7E5E0] bg-white px-3 py-2 text-xs text-[#111318] placeholder:text-[#A1A1AA] focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/10 focus:outline-none transition';
  const btn =
    'inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border border-[#E7E5E0] bg-white text-[#111318] hover:border-[#111318] hover:bg-[#111318] hover:text-white transition interactive-press disabled:opacity-50';

  // Centralized Anime.js v4 motion hooks for Hero Thesis Tracker
  const trackerContainerRef = useRef<HTMLDivElement | null>(null);
  const heroStatusRef = useRef<HTMLElement | null>(null);

  const latestTrackerUpdatedAt = useMemo(() => {
    if (!data?.record) return '';
    const stamps: string[] = [];
    if (data.record.updatedAt) stamps.push(data.record.updatedAt);
    if (data.record.lastReviewedAt) stamps.push(data.record.lastReviewedAt);
    for (const cond of Object.values(data.record.conditions)) {
      if (cond?.updatedAt) stamps.push(cond.updatedAt);
    }
    stamps.sort();
    return stamps[stamps.length - 1] ?? '';
  }, [data]);

  const heroConfirmKey = data
    ? `${data.status.state}:${latestTrackerUpdatedAt || data.trackerVersion || ''}`
    : null;

  useAnimeStaggerReveal(
    trackerContainerRef,
    '[data-motion-tracker]',
    [data?.thesis.id ?? thesisId],
    {
      y: 6,
      duration: 300,
      staggerMs: 40,
      fromOpacity: 0.35,
      disabled: !data,
    }
  );

  useAnimeStateConfirm(heroStatusRef, heroConfirmKey);

  // Bklit-Inspired Conviction & Catalyst Trajectory (strictly from real persisted records; zero fabricated history)
  const trajectoryChart = useMemo(() => {
    if (!data?.record) return null;
    const rawConvictionLog = data.record.convictionLog ?? [];
    if (rawConvictionLog.length < 1) return null;

    const scoredConviction = rawConvictionLog
      .map((entry, idx) => ({
        id: entry.id,
        date: entry.date.slice(0, 10),
        score: convictionToScore(entry.conviction),
        rawConviction: entry.conviction,
        note: entry.note,
        originalIdx: idx,
      }))
      .filter(
        (
          e
        ): e is {
          id: string;
          date: string;
          score: number;
          rawConviction: string;
          note: string;
          originalIdx: number;
        } => e.score !== null && Boolean(e.date)
      )
      .sort((a, b) => a.date.localeCompare(b.date) || a.originalIdx - b.originalIdx);

    if (scoredConviction.length < 1) return null;

    const catalysts = (data.record.catalysts ?? []).filter((k) => Boolean(k.date));
    const normalizedEvents =
      evolutionEvents.length > 0
        ? evolutionEvents
            .filter((ev) => Boolean(ev.createdAt))
            .map((ev) => ({
              date: ev.createdAt.slice(0, 10),
              materiality: ev.materiality,
              sourceLabel: ev.sourceCategory.replace(/_/g, ' '),
              summary: ev.whatChanged || ev.whatWeLearned,
            }))
        : (data.events ?? [])
            .filter((ev) => Boolean(ev.createdAt))
            .map((ev) => ({
              date: ev.createdAt.slice(0, 10),
              materiality: ev.materiality,
              sourceLabel: 'monitoring',
              summary: ev.whatChanged || 'Monitoring event logged',
            }));

    const hasCatalystsOrEvents = catalysts.length > 0 || normalizedEvents.length > 0;
    if (scoredConviction.length < 2 && !hasCatalystsOrEvents) return null;

    const convictionDateSet = new Set(scoredConviction.map((c) => c.date));
    const eventOnlyDates = Array.from(
      new Set([
        ...catalysts.map((k) => k.date.slice(0, 10)),
        ...normalizedEvents.map((ev) => ev.date),
      ])
    )
      .filter((d) => d && !convictionDateSet.has(d))
      .sort((a, b) => a.localeCompare(b));

    type TimelineSlot =
      | {
          kind: 'conviction';
          date: string;
          score: number;
          rawConviction: string;
          note: string;
          order: number;
        }
      | {
          kind: 'event_only';
          date: string;
          order: number;
        };

    const slots: TimelineSlot[] = [
      ...scoredConviction.map((c, idx) => ({
        kind: 'conviction' as const,
        date: c.date,
        score: c.score,
        rawConviction: c.rawConviction,
        note: c.note,
        order: idx,
      })),
      ...eventOnlyDates.map((d, idx) => ({
        kind: 'event_only' as const,
        date: d,
        order: scoredConviction.length + idx,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);

    const spansMultipleYears = new Set(slots.map((s) => s.date.slice(0, 4))).size > 1;
    const sameDayTotals = new Map<string, number>();
    for (const s of slots) {
      if (s.kind === 'conviction') {
        sameDayTotals.set(s.date, (sameDayTotals.get(s.date) ?? 0) + 1);
      }
    }
    const sameDaySeen = new Map<string, number>();

    const points: BklitChartPoint[] = [];
    const dateToIndex = new Map<string, number>();

    slots.forEach((slot, idx) => {
      dateToIndex.set(slot.date, idx);
      const baseLabel = formatTrajectoryDate(slot.date, spansMultipleYears);
      if (slot.kind === 'conviction') {
        const countOnDate = sameDayTotals.get(slot.date) ?? 1;
        const seq = (sameDaySeen.get(slot.date) ?? 0) + 1;
        sameDaySeen.set(slot.date, seq);
        const label = countOnDate > 1 ? `${baseLabel} (#${seq})` : baseLabel;
        const trimmedNote = slot.note.trim();
        points.push({
          label,
          sublabel: trimmedNote
            ? `${slot.date} · ${trimmedNote.slice(0, 28)}${trimmedNote.length > 28 ? '…' : ''}`
            : slot.date,
          values: { conviction: slot.score },
        });
      } else {
        points.push({
          label: baseLabel,
          sublabel: slot.date,
          values: { conviction: null },
        });
      }
    });

    const markers: BklitChartMarker[] = [];
    const badgedIndices = new Set<number>();
    const totalEventAnnotations = catalysts.length + normalizedEvents.length;
    const showBadges = totalEventAnnotations <= 6;

    if (scoredConviction.length === 1) {
      const only = scoredConviction[0];
      const idx = dateToIndex.get(only.date);
      if (idx !== undefined) {
        markers.push({
          index: idx,
          title: `Conviction Logged: ${only.rawConviction}`,
          description: only.note || undefined,
          color: '#1D4ED8',
          badge: showBadges ? only.rawConviction : undefined,
        });
        badgedIndices.add(idx);
      }
    }

    for (const k of catalysts) {
      const idx = dateToIndex.get(k.date.slice(0, 10));
      if (idx === undefined) continue;
      const color =
        k.expectedImpact === 'supports'
          ? '#0F766E'
          : k.expectedImpact === 'challenges'
            ? '#B91C1C'
            : '#B45309';
      const badge = showBadges && !badgedIndices.has(idx) ? 'Catalyst' : undefined;
      if (badge) badgedIndices.add(idx);
      markers.push({
        index: idx,
        title: `Catalyst · ${k.event}`,
        description: `Expected impact: ${k.expectedImpact}${k.notes ? ` — ${k.notes}` : ''}`,
        color,
        badge,
      });
    }

    for (const ev of normalizedEvents) {
      const idx = dateToIndex.get(ev.date);
      if (idx === undefined) continue;
      const isHigh = ev.materiality === 'critical' || ev.materiality === 'high';
      const color = isHigh ? '#B91C1C' : ev.materiality === 'medium' ? '#1D4ED8' : '#52525B';
      const badge =
        showBadges && !badgedIndices.has(idx) ? (isHigh ? 'Alert' : 'Signal') : undefined;
      if (badge) badgedIndices.add(idx);
      markers.push({
        index: idx,
        title: `${ev.materiality.toUpperCase()} Signal · ${ev.sourceLabel}`,
        description: ev.summary,
        color,
        badge,
      });
    }

    return {
      points,
      markers,
      convictionCount: scoredConviction.length,
      eventCount: totalEventAnnotations,
    };
  }, [data, evolutionEvents]);

  const activeVerdict: InvestabilityVerdictV4 =
    data?.investabilityVerdict ??
    data?.thesis.investabilityVerdict ??
    'investable_conditional';
  const verdictBadge = VERDICT_BADGE[activeVerdict] ?? VERDICT_BADGE.investable_conditional;
  const qualitySummary = data?.qualityAuditSummary ?? null;
  const qualityBadge = qualitySummary
    ? QUALITY_GATE_BADGE[qualitySummary.readinessStatus]
    : null;
  const mandateFitScore = data?.mandateFitScore ?? data?.thesis.mandateFitScore ?? null;
  const skepticismScore = data?.skepticismScore ?? data?.thesis.skepticismScore ?? null;
  const isUninvestableOrWeak =
    activeVerdict === 'not_investable' || activeVerdict === 'monitor_only';
  const effectiveHeaderAccent =
    data?.status.state === 'broken' || activeVerdict === 'not_investable'
      ? 'border-t-[#B3261E]'
      : data?.status.state === 'challenged' || activeVerdict === 'monitor_only'
        ? 'border-t-[#B45309]'
        : data?.status.state === 'stale'
          ? 'border-t-[#475569]'
          : 'border-t-[#17694A]';
  const exportDownloadName = data
    ? `thesis-check-${sanitizeExportFilename(data.thesis.title || data.thesis.id, 'thesis')}.md`
    : 'thesis-check.md';

  const handleCrossModuleLaunch = (
    target: TrackerCrossModuleTarget,
    extra?: { companyName?: string }
  ) => {
    if (!onNavigateModule || !data) return;
    onNavigateModule(target, {
      thesisId: data.thesis.id,
      companyName: extra?.companyName,
    });
  };

  return (
    <div ref={trackerContainerRef} className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
        <div className="min-w-0">
          <h1 className="font-serif text-[26px] sm:text-[30px] font-medium tracking-[-0.02em] leading-[1.18] text-[#111318]">
            Thesis Tracker
          </h1>
          <p className="text-[13px] text-[#52525B] mt-1.5 max-w-[60ch] leading-relaxed">
            A thesis stays useful only while it can still be proven wrong. Mark each falsification condition as you test it, log catalysts, and record why conviction moved.
          </p>
        </div>
        {selectableTheses.length > 0 && (
          <label className="w-full sm:w-auto text-[11px] font-mono uppercase tracking-wider text-[#71717A]">
            Thesis
            <select
              className={`${field} mt-1.5 w-full sm:min-w-[18rem] sm:max-w-[26rem] font-sans`}
              value={thesisId}
              onChange={(e) => setThesisId(e.target.value)}
            >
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
        <div className="rounded-2xl bg-white border border-[#E7E5E0] p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto h-10 w-10 rounded-xl bg-[#F4F2EC] border border-[#E7E5E0] flex items-center justify-center text-[#52525B]">
            <Radar className="h-5 w-5" />
          </div>
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-serif text-lg font-medium text-[#111318]">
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition interactive-press disabled:opacity-60"
              >
                {isCloningRef ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                {isCloningRef ? 'Cloning Benchmark...' : 'Clone Reference Case to Track'}
              </button>
            )}
            {onCreateNew && (
              <button
                type="button"
                onClick={onCreateNew}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#FAF9F6] border border-[#E7E5E0] text-xs font-medium text-[#111318] transition interactive-press"
              >
                Create New Thesis
              </button>
            )}
            {onOpenReference && (
              <button
                type="button"
                onClick={onOpenReference}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-[#52525B] hover:text-[#111318] transition interactive-press"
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
                className="px-3 py-1.5 rounded-lg bg-[#111318] text-white text-[11px] font-medium hover:bg-[#27272A] transition interactive-press"
              >
                Track Toys Reference Benchmark
              </button>
            )}
            {onCloneReference && (
              <button
                type="button"
                disabled={isCloningRef}
                onClick={onCloneReference}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E5E0] text-[#111318] text-[11px] font-medium hover:bg-[#FAF9F6] transition interactive-press disabled:opacity-60"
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
          className={`rounded-xl px-3.5 py-2.5 text-xs border flex flex-wrap items-center justify-between gap-2 ${
            scanNotice.tone === 'ok'
              ? 'bg-[#0F766E]/10 border-[#0F766E]/35 text-[#111318]'
              : 'bg-[#B91C1C]/10 border-[#B91C1C]/35 text-[#111318]'
          }`}
        >
          <span>{scanNotice.text}</span>
          {scanNotice.showRefineLink && data && (
            <button
              type="button"
              onClick={() => onOpenThesis(data.thesis.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-[11px] font-semibold transition interactive-press shrink-0"
            >
              Open Thesis &amp; Refine Drawer
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
      {loading && !data && (
        <div className="rounded-2xl bg-white border border-[#E7E5E0] p-6 flex items-center gap-2 text-xs text-[#52525B]">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading tracker...
        </div>
      )}

      {data && (
        <>
          <div data-motion-tracker>
            <section
              ref={heroStatusRef}
              className={`rounded-2xl bg-white border border-[#E7E5E0] border-t-4 ${effectiveHeaderAccent} p-5 sm:p-6 shadow-[0_1px_2px_rgba(17,19,24,0.03)] space-y-4`}
              aria-live="polite"
            >
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-semibold uppercase tracking-wide ${
                      data.status.state === 'holding' && isUninvestableOrWeak
                        ? 'border-[#B45309]/40 bg-[#B45309]/10 text-[#B45309]'
                        : STATE_STYLE[data.status.state]
                    }`}
                  >
                    {STATE_LABEL[data.status.state]}
                    {data.status.state === 'holding' && activeVerdict === 'not_investable'
                      ? ' · Verdict Override'
                      : ''}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-bold uppercase ${verdictBadge.cls}`}
                  >
                    {activeVerdict === 'not_investable' ? (
                      <ShieldAlert className="h-3 w-3" />
                    ) : null}
                    Verdict: {verdictBadge.label}
                  </span>
                  {qualityBadge && qualitySummary && (
                    <span
                      title={qualitySummary.reviewerSummary}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold tabular-nums ${qualityBadge.cls}`}
                    >
                      {qualityBadge.label} ({qualitySummary.overallQualityScore}/100)
                    </span>
                  )}
                  {mandateFitScore !== null && (
                    <span className="px-2 py-0.5 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-[10px] text-[#3F3F46] tabular-nums">
                      Mandate Fit {mandateFitScore}/100
                    </span>
                  )}
                  {skepticismScore !== null && (
                    <span className="px-2 py-0.5 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-[10px] text-[#3F3F46] tabular-nums">
                      Skepticism {skepticismScore}/100
                    </span>
                  )}
                  {loading && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#1D4ED8]/25 bg-[#1D4ED8]/5 font-mono text-[10px] text-[#1D4ED8]">
                      <Loader2 className="h-3 w-3 animate-spin" /> Refreshing
                    </span>
                  )}
                </div>

                <div className="font-serif text-[20px] sm:text-[23px] font-medium tracking-[-0.015em] leading-snug text-[#111318]">
                  {data.status.headline}
                </div>

                {isUninvestableOrWeak && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2 ${
                      activeVerdict === 'not_investable'
                        ? 'border-[#B91C1C]/35 bg-[#B91C1C]/[0.05] text-[#991B1B]'
                        : 'border-[#B45309]/35 bg-[#B45309]/[0.06] text-[#92400E]'
                    }`}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <strong>
                        {activeVerdict === 'not_investable'
                          ? 'Investability Gate: NOT INVESTABLE.'
                          : 'Investability Gate: MONITOR ONLY.'}
                      </strong>{' '}
                      Falsification tracking status ({STATE_LABEL[data.status.state]}) reflects kill-condition monitoring only and does not override the investment verdict.
                    </div>
                  </div>
                )}

                {qualitySummary &&
                  (qualitySummary.readinessStatus === 'weak_research_flagged' ||
                    qualitySummary.readinessStatus === 'needs_verification' ||
                    qualitySummary.flaggedWeaknessesCount > 0) && (
                    <div className="rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E] space-y-1">
                      <div className="font-semibold flex items-center gap-1.5 tabular-nums">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        Research Quality Gate Warning ({qualitySummary.flaggedWeaknessesCount} flag
                        {qualitySummary.flaggedWeaknessesCount === 1 ? '' : 's'}
                        {qualitySummary.staleSourcesCount > 0
                          ? ` · ${qualitySummary.staleSourcesCount} stale source(s)`
                          : ''}
                        )
                      </div>
                      {qualitySummary.flaggedWeaknesses.length > 0 && (
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                          {qualitySummary.flaggedWeaknesses.slice(0, 2).map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                <ul className="space-y-1 text-xs text-[#52525B] list-disc pl-4 leading-relaxed">
                  {data.status.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
                <button
                  type="button"
                  disabled={scanning || busy}
                  onClick={() => void handleScanLiveCatalysts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#1D4ED8] hover:bg-[#1E40AF] text-white shadow-sm disabled:opacity-60 transition interactive-press"
                >
                  {scanning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Radar className="h-3.5 w-3.5" />
                  )}
                  {scanning ? 'Scanning Live Catalysts...' : 'Check for New Signals (Exa + Tavily)'}
                </button>
                <button
                  type="button"
                  className={btn}
                  disabled={busy || readOnly}
                  onClick={() => void act({ action: 'mark_reviewed' })}
                >
                  Mark reviewed
                </button>
                <button
                  type="button"
                  className={btn}
                  onClick={() => onOpenThesis(data.thesis.id)}
                >
                  Open thesis
                </button>
                <a
                  className={btn}
                  download={exportDownloadName}
                  href={`/api/thesis-tracker?thesisId=${encodeURIComponent(data.thesis.id)}&format=markdown`}
                >
                  <Download className="h-3.5 w-3.5" /> Export
                </a>
              </div>
            </div>

            {/* Contextual Cross-Module Handoffs across all connected ThesisRadar modules */}
            {onNavigateModule && (
              <div className="flex flex-wrap items-center gap-2 pt-3.5 border-t border-[#EEECE6]">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#71717A] mr-1">
                  Continue in Module:
                </span>
                <button
                  type="button"
                  onClick={() => handleCrossModuleLaunch('commercial-signals')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#0F766E] hover:text-[#0F766E] text-xs font-medium text-[#111318] transition interactive-press"
                >
                  <Radio className="h-3.5 w-3.5 text-[#0F766E]" />
                  Commercial Signals
                </button>
                <button
                  type="button"
                  onClick={() => handleCrossModuleLaunch('deal-intelligence')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#1D4ED8] hover:text-[#1D4ED8] text-xs font-medium text-[#111318] transition interactive-press"
                >
                  <Briefcase className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  Deal Room
                </button>
                <button
                  type="button"
                  onClick={() => handleCrossModuleLaunch('financial-modelling')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#111318] text-xs font-medium text-[#111318] transition interactive-press"
                >
                  <Calculator className="h-3.5 w-3.5 text-[#B45309]" />
                  Model Returns
                </button>
                <button
                  type="button"
                  onClick={() => handleCrossModuleLaunch('ic-pack')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-medium transition interactive-press"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  IC Pack
                </button>
              </div>
            )}

            <div className="text-[11px] font-mono text-[#71717A] tabular-nums">
              {data.status.daysSinceActivity !== null && (
                <>Last activity {data.status.daysSinceActivity} days ago. </>
              )}
              {data.record.lastReviewedAt && (
                <>Last reviewed {data.record.lastReviewedAt.slice(0, 10)}.</>
              )}
            </div>
            </section>
          </div>

          {/* Feature #8: Live Catalyst Scan Results — Crimson Falsification Alerts & Emerald Safe-Bucket Bring-Back Triggers */}
          {(scanning || scanResult) && (
            <section className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {scanning ? (
                    <Loader2 className="h-4 w-4 text-[#1D4ED8] animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
                  )}
                  <h2 className="font-serif text-[19px] font-medium text-[#111318] tabular-nums">
                    {scanning
                      ? 'Scanning Live Watchlist Catalysts (Exa + Tavily + SEC EDGAR + Public RSS)...'
                      : `Live Catalyst Scan Report · ${scanResult!.scannedAt.slice(0, 16).replace('T', ' ')} UTC`}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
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
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] font-medium tabular-nums ${SOURCE_PILL_STYLE[s.status]}`}
                            >
                              <span>{s.label}</span>
                              <span>
                                {s.status === 'ok' ? `✓ ${s.itemsCount}` : s.status.replace('_', ' ')}
                              </span>
                            </span>
                          ))}
                          <span className="px-2 py-0.5 rounded-full border border-[#E7E5E0] bg-[#FAF9F6] font-mono text-[10px] text-[#52525B]">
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
                      <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#B91C1C] flex items-center gap-1.5 tabular-nums">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Triggered Falsification Alerts ({scanResult.triggeredFalsifications.length})
                      </span>
                      <span className="font-mono text-[10px] text-[#B91C1C]">
                        Disconfirming Signals vs. Kill Criteria
                      </span>
                    </div>
                    {scanResult.triggeredFalsifications.length === 0 ? (
                      <p className="text-xs text-[#52525B]">
                        No retrieved external signals triggered a thesis falsification condition during this scan.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {scanResult.triggeredFalsifications.map((alert, idx) => (
                          <div
                            key={`${alert.sourceUrl}-${idx}`}
                            className="rounded-xl bg-white border border-[#B91C1C]/30 hover:border-[#B91C1C]/50 transition-colors p-3.5 space-y-1.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="font-semibold text-[#B91C1C]">{alert.signalTitle}</div>
                              <div className="flex items-center gap-1.5">
                                <span className="px-1.5 py-0.5 rounded border border-[#B91C1C]/35 bg-[#B91C1C]/10 font-mono text-[9px] uppercase font-semibold text-[#B91C1C]">
                                  {alert.materiality}
                                </span>
                                <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                                  {alert.sourceDate}
                                </span>
                              </div>
                            </div>
                            <div className="text-[11px] text-[#111318]">
                              <span className="font-mono uppercase text-[10px] text-[#B91C1C] font-semibold">
                                Matched Kill Condition:{' '}
                              </span>
                              {alert.condition}
                            </div>
                            <p className="text-[11px] text-[#3F3F46] leading-relaxed">
                              {alert.evidenceSummary}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              {isSafeHttpUrl(alert.sourceUrl) ? (
                                <a
                                  href={alert.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-[10px] text-[#B91C1C] hover:underline break-all"
                                >
                                  Verify Retrieved Source <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              ) : (
                                <span className="font-mono text-[10px] text-[#71717A]">
                                  Source URL unverified
                                </span>
                              )}
                              {!readOnly && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void act({
                                      action: 'set_condition',
                                      conditionText: alert.condition,
                                      status: 'triggered',
                                      note: `${alert.signalTitle}${isSafeHttpUrl(alert.sourceUrl) ? ` (${alert.sourceUrl})` : ''}`,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold text-[10px] disabled:opacity-50 transition interactive-press"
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
                      <span className="font-mono text-[10px] uppercase tracking-wider font-semibold text-[#0F766E] flex items-center gap-1.5 tabular-nums">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Safe-Bucket Bring-Back Triggers ({scanResult.triggeredSafeBucket.length})
                      </span>
                      <span className="font-mono text-[10px] text-[#0F766E]">
                        Re-Entry Watchlist Signals
                      </span>
                    </div>
                    {scanResult.triggeredSafeBucket.length === 0 ? (
                      <p className="text-xs text-[#52525B]">
                        No Safe-Bucket company matched a live bring-back trigger in this scan.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {scanResult.triggeredSafeBucket.map((sb, idx) => (
                          <div
                            key={`${sb.companyName}-${idx}`}
                            className="rounded-xl bg-white border border-[#0F766E]/30 hover:border-[#0F766E]/50 transition-colors p-3.5 space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#0F766E]">
                                {sb.companyName} — {sb.signalTitle}
                              </span>
                              <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                                {sb.sourceDate}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#111318]">
                              <span className="font-mono uppercase text-[10px] text-[#0F766E] font-semibold">
                                Bring-Back Trigger:{' '}
                              </span>
                              {sb.bringBackTrigger}
                            </div>
                            <p className="text-[11px] text-[#3F3F46] leading-relaxed">
                              {sb.evidenceSummary}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              {isSafeHttpUrl(sb.sourceUrl) ? (
                                <a
                                  href={sb.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-mono text-[10px] text-[#0F766E] hover:underline break-all"
                                >
                                  Inspect Retrieved Source <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                                </a>
                              ) : (
                                <span className="font-mono text-[10px] text-[#71717A]">
                                  Source URL unverified
                                </span>
                              )}
                              {onNavigateModule && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCrossModuleLaunch('commercial-signals', {
                                        companyName: sb.companyName,
                                      })
                                    }
                                    className="px-2 py-1 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#0F766E] text-[10px] font-medium text-[#0F766E] transition interactive-press"
                                  >
                                    Commercial Signals →
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCrossModuleLaunch('deal-intelligence', {
                                        companyName: sb.companyName,
                                      })
                                    }
                                    className="px-2 py-1 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#1D4ED8] text-[10px] font-medium text-[#1D4ED8] transition interactive-press"
                                  >
                                    Deal Room →
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCrossModuleLaunch('financial-modelling', {
                                        companyName: sb.companyName,
                                      })
                                    }
                                    className="px-2 py-1 rounded-md border border-[#E7E5E0] bg-[#FAF9F6] hover:border-[#111318] text-[10px] font-medium text-[#111318] transition interactive-press"
                                  >
                                    Model Returns →
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleCrossModuleLaunch('ic-pack', {
                                        companyName: sb.companyName,
                                      })
                                    }
                                    className="px-2 py-1 rounded-md bg-[#111318] hover:bg-[#27272A] text-[10px] font-medium text-white transition interactive-press"
                                  >
                                    IC Pack →
                                  </button>
                                </div>
                              )}
                            </div>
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
            <section className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6 space-y-3.5">
              <div>
                <h2 className="font-serif text-[19px] sm:text-[20px] font-medium tracking-[-0.015em] text-[#111318] tabular-nums">
                  Pending Revision Proposals ({pendingProposals.length})
                </h2>
                <p className="text-xs text-[#52525B] mt-0.5 leading-relaxed">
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
                      className="rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] hover:border-[#D6D3CC] transition-colors p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2.5">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-semibold ${matCls}`}
                            >
                              {prop.materiality}
                            </span>
                            <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                              {prop.id} · {prop.createdAt.slice(0, 10)}
                            </span>
                          </div>
                          <div className="font-medium text-[#111318] leading-snug">{prop.summary}</div>
                          {(prop.affectedHypotheses.length > 0 || prop.affectedModels.length > 0) && (
                            <div className="text-[11px] text-[#52525B] tabular-nums">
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D625B] text-white font-semibold text-xs disabled:opacity-50 transition interactive-press"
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#B91C1C]/35 font-semibold text-xs disabled:opacity-50 transition interactive-press"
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

          <section data-motion-tracker className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6">
            <h2 className="font-serif text-[19px] sm:text-[20px] font-medium tracking-[-0.015em] text-[#111318]">
              Falsification scorecard
            </h2>
            <p className="text-xs text-[#52525B] mt-1 leading-relaxed">
              These are the conditions the thesis itself says would prove it wrong.
            </p>
            {data.conditions.length === 0 ? (
              <p className="mt-3 text-xs text-[#52525B]">This thesis lists no falsification conditions.</p>
            ) : (
              <ul className="mt-3.5 divide-y divide-[#EEECE6]">
                {data.conditions.map((c) => {
                  const mark = data.record.conditions[keys[c]];
                  const status = mark?.status ?? 'untested';
                  const isEditingThis = editingCondition?.conditionText === c;
                  return (
                    <li
                      key={c}
                      className="py-3 px-2.5 -mx-2.5 rounded-xl hover:bg-[#FAF9F6] transition-colors space-y-2.5"
                    >
                      <div className="grid gap-2.5 md:grid-cols-[1fr_auto] items-start">
                        <div className="min-w-0">
                          <div className="text-sm text-[#111318] leading-snug">{c}</div>
                          {mark?.note && (
                            <div className="text-xs text-[#52525B] mt-1 leading-relaxed">{mark.note}</div>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Status of: ${c}`}>
                          {(['untested', 'holding', 'triggered'] as CondStatus[]).map((s) => (
                            <button
                              key={s}
                              type="button"
                              aria-pressed={status === s}
                              disabled={busy || readOnly}
                              onClick={() => {
                                if (s === 'untested') {
                                  setEditingCondition(null);
                                  void act({
                                    action: 'set_condition',
                                    conditionText: c,
                                    status: 'untested',
                                    note: '',
                                  });
                                } else {
                                  setEditingCondition({
                                    conditionText: c,
                                    status: s,
                                    note: mark?.note ?? '',
                                  });
                                }
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-xs border capitalize transition interactive-press ${
                                status === s
                                  ? 'bg-[#111318] text-white border-[#111318]'
                                  : isEditingThis && editingCondition.status === s
                                    ? 'bg-[#F4F2EC] text-[#111318] border-[#111318]'
                                    : 'bg-white border-[#E7E5E0] text-[#27272A] hover:border-[#111318]'
                              } disabled:opacity-50`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                      {isEditingThis && !readOnly && (
                        <form
                          key={`${editingCondition.conditionText}:${editingCondition.status}`}
                          className="rounded-xl border border-[#E7E5E0] bg-white p-3 flex flex-wrap items-center gap-2 tab-content-enter"
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const ok = await act({
                              action: 'set_condition',
                              conditionText: editingCondition.conditionText,
                              status: editingCondition.status,
                              note: editingCondition.note.trim(),
                            });
                            if (ok) setEditingCondition(null);
                          }}
                        >
                          <span className="font-mono text-[10px] uppercase font-semibold text-[#52525B]">
                            Mark as {editingCondition.status}:
                          </span>
                          <input
                            type="text"
                            aria-label="Evidence or note (optional)"
                            placeholder="Attach primary evidence or rationale (optional)"
                            value={editingCondition.note}
                            onChange={(e) =>
                              setEditingCondition({ ...editingCondition, note: e.target.value })
                            }
                            className="w-full sm:flex-1 sm:min-w-[14rem] rounded-lg border border-[#E7E5E0] bg-[#FAF9F6] focus:bg-white px-2.5 py-1.5 text-xs text-[#111318] focus:border-[#1D4ED8] focus:outline-none transition"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="px-3 py-1.5 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-semibold disabled:opacity-50 transition interactive-press"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setEditingCondition(null)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-[#E7E5E0] hover:border-[#111318] text-[#52525B] text-xs font-medium transition interactive-press"
                          >
                            Cancel
                          </button>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Bklit-Inspired Conviction & Catalyst Trajectory Chart (strictly real persisted records; omitted when convictionLog is empty) */}
          {trajectoryChart && (
            <div data-motion-tracker>
              <BklitAreaChart
                eyebrow="Conviction & Catalyst Trajectory"
                title="Logged Conviction Over Time"
                subtitle="Real dated conviction snapshots paired with persisted catalysts and monitoring signals."
                sourceNote={`Strictly plotted from ${trajectoryChart.convictionCount} conviction snapshot${trajectoryChart.convictionCount === 1 ? '' : 's'}${trajectoryChart.eventCount > 0 ? ` and ${trajectoryChart.eventCount} dated catalyst/signal event${trajectoryChart.eventCount === 1 ? '' : 's'}` : ''} — zero interpolated history.`}
                data={trajectoryChart.points}
                series={CONVICTION_CHART_SERIES}
                markers={trajectoryChart.markers}
                referenceLine={{
                  value: 3,
                  label: 'High Conviction',
                  color: '#0F766E',
                }}
                height={224}
                allowSeriesToggle={false}
                yAxisFormatter={(v) => {
                  if (v >= 3.0) return 'High';
                  if (v >= 2.2) return '';
                  if (v >= 1.3) return 'Medium';
                  if (v >= 0.5) return 'Low';
                  return '';
                }}
                valueFormatter={(v) => scoreToConvictionLabel(v)}
                ariaLabel={`Conviction and catalyst trajectory for ${data.thesis.title}`}
              />
            </div>
          )}

          <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
            <section data-motion-tracker className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6">
              <h2 className="font-serif text-[19px] sm:text-[20px] font-medium tracking-[-0.015em] text-[#111318]">
                Catalyst calendar
              </h2>
              {data.record.catalysts.length === 0 ? (
                <p className="mt-2 text-xs text-[#52525B] leading-relaxed">
                  No catalysts logged. Add the dated events that would confirm or challenge the thesis.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EEECE6]">
                  {data.record.catalysts.map((k) => (
                    <li
                      key={k.id}
                      className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#FAF9F6] transition-colors flex items-start justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 leading-relaxed">
                        <span className="font-mono tabular-nums text-[#52525B]">{k.date}</span>{' '}
                        <span className="text-[#111318] font-medium">{k.event}</span>
                        <span className="text-[#71717A]"> · {k.expectedImpact}</span>
                      </div>
                      {!readOnly && (
                        <button
                          type="button"
                          className="underline text-[#71717A] hover:text-[#111318] transition shrink-0"
                          disabled={busy}
                          onClick={() => void act({ action: 'remove_catalyst', id: k.id })}
                        >
                          Remove
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <form
                  className="mt-4 grid grid-cols-1 sm:grid-cols-[9rem_1fr_8rem_auto] gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await act({ action: 'add_catalyst', ...cat })) setCat({ date: '', event: '', expectedImpact: 'unknown' });
                  }}
                >
                  <input aria-label="Catalyst date" type="date" required className={`${field} font-mono tabular-nums`} value={cat.date} onChange={(e) => setCat({ ...cat, date: e.target.value })} />
                  <input aria-label="Catalyst event" required placeholder="What happens" className={field} value={cat.event} onChange={(e) => setCat({ ...cat, event: e.target.value })} />
                  <select aria-label="Expected impact" className={field} value={cat.expectedImpact} onChange={(e) => setCat({ ...cat, expectedImpact: e.target.value })}>
                    <option value="supports">Supports</option><option value="challenges">Challenges</option><option value="unknown">Unknown</option>
                  </select>
                  <button type="submit" className={btn} disabled={busy}>Add</button>
                </form>
              )}
            </section>

            <section data-motion-tracker className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6">
              <h2 className="font-serif text-[19px] sm:text-[20px] font-medium tracking-[-0.015em] text-[#111318]">
                Conviction log
              </h2>
              {data.record.convictionLog.length === 0 ? (
                <p className="mt-2 text-xs text-[#52525B] leading-relaxed">
                  No entries. The thesis was prepared with its own stated conviction; log a change here when evidence moves it.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[#EEECE6]">
                  {[...data.record.convictionLog].reverse().map((c) => (
                    <li
                      key={c.id}
                      className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#FAF9F6] transition-colors text-xs"
                    >
                      <span className="font-mono tabular-nums text-[#52525B]">{c.date}</span>{' '}
                      <strong className="text-[#111318]">{c.conviction}</strong>
                      <div className="text-[#52525B] mt-0.5 leading-relaxed">{c.note}</div>
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <form
                  className="mt-4 grid grid-cols-1 sm:grid-cols-[7rem_1fr_auto] gap-2"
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

          <section data-motion-tracker className="rounded-2xl bg-white border border-[#E7E5E0] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-[19px] sm:text-[20px] font-medium tracking-[-0.015em] text-[#111318] tabular-nums">
                Thesis Evolution &amp; Evidence Log ({evolutionEvents.length || data.events.length})
              </h2>
              <span className="font-mono text-[10px] text-[#71717A]">
                What We Believed → What We Learned → Decision Implication
              </span>
            </div>
            {evolutionEvents.length > 0 ? (
              <ul className="mt-3.5 divide-y divide-[#EEECE6]">
                {evolutionEvents.map((ev) => {
                  const matCls = MATERIALITY_BADGE[ev.materiality] ?? MATERIALITY_BADGE.medium;
                  return (
                    <li
                      key={ev.id}
                      className="py-3 px-2.5 -mx-2.5 rounded-xl hover:bg-[#FAF9F6] transition-colors space-y-1 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-1.5 py-0.5 rounded border font-mono text-[9px] uppercase font-semibold ${matCls}`}
                          >
                            {ev.materiality}
                          </span>
                          <span className="font-mono text-[10px] text-[#52525B] uppercase">
                            {ev.sourceCategory.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-[#71717A] tabular-nums">
                          {ev.createdAt.slice(0, 10)}
                        </span>
                      </div>
                      <div className="text-[#3F3F46]">
                        <strong className="text-[#111318]">Believed:</strong> {ev.whatWeBelieved}
                      </div>
                      <div className="text-[#111318]">
                        <strong>Learned:</strong> {ev.whatWeLearned}
                      </div>
                      <div className="text-[#52525B]">
                        <strong className="text-[#111318]">Changed:</strong> {ev.whatChanged}
                      </div>
                      <div className="text-[#1D4ED8] font-medium">
                        <strong>Implication:</strong> {ev.decisionImplication}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : data.events.length === 0 ? (
              <p className="mt-2.5 text-xs text-[#52525B] leading-relaxed">
                No monitoring updates yet. Click &ldquo;Check for New Signals (Exa + Tavily)&rdquo; above or log a signal from the thesis reader and it will appear here.
              </p>
            ) : (
              <ul className="mt-3.5 divide-y divide-[#EEECE6]">
                {data.events.map((e, i) => (
                  <li
                    key={e.id ?? i}
                    className="py-2.5 px-2 -mx-2 rounded-lg hover:bg-[#FAF9F6] transition-colors text-xs"
                  >
                    <span className="font-mono tabular-nums text-[#52525B]">{e.createdAt.slice(0, 10)}</span>{' '}
                    <strong className="text-[#111318]">{e.materiality}</strong>
                    <div className="text-[#52525B] mt-0.5 leading-relaxed">{e.whatChanged}</div>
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
