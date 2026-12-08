// Thesis Tracker: keeps a thesis falsifiable after it is written.
// Everything shown is either read from the thesis itself (falsification conditions), from the existing
// thesis-evolution event log, or typed in by an analyst here. Nothing is estimated or invented.

import crypto from 'node:crypto';
import { getDomainRecord, upsertDomainRecord } from '../platform/store';
import type { RequestPrincipal } from '../platform/types';

export const TRACKER_RECORD_TYPE = 'thesis_tracker';
export const REVIEW_INTERVAL_DAYS = 90;

export type ConditionStatus = 'untested' | 'holding' | 'triggered';
export type CatalystImpact = 'supports' | 'challenges' | 'unknown';
export type Conviction = 'High' | 'Medium' | 'Low';

export interface ConditionMark {
  status: ConditionStatus;
  note?: string;
  updatedAt: string;
}
export interface Catalyst {
  id: string;
  date: string; // YYYY-MM-DD
  event: string;
  expectedImpact: CatalystImpact;
  notes?: string;
}
export interface ConvictionEntry {
  id: string;
  date: string; // YYYY-MM-DD
  conviction: Conviction;
  note: string;
}
export interface TrackerRecord {
  conditions: Record<string, ConditionMark>;
  catalysts: Catalyst[];
  convictionLog: ConvictionEntry[];
  lastReviewedAt?: string;
}

export interface TrackerEventLike {
  createdAt: string;
  materiality: 'low' | 'medium' | 'high' | 'critical';
  whatChanged?: string;
  impactType?: 'supports' | 'contradicts' | 'challenges' | 'supersedes';
  decisionImplication?: string;
  whatWeBelieved?: string;
  whyItChanged?: string;
}

function isSupportingOnlyEvent(e: TrackerEventLike): boolean {
  if (e.impactType === 'supports') return true;
  if (
    e.impactType === 'contradicts' ||
    e.impactType === 'challenges' ||
    e.impactType === 'supersedes'
  ) {
    return false;
  }
  // When impactType is omitted on persisted ThesisEvolutionEventV4 records,
  // supporting catalysts (e.g. Safe-Bucket re-entry signals) emit "EVIDENCE UPDATED"
  // rather than "CONVICTIONS CHALLENGED" or "RISK ELEVATED".
  if (
    typeof e.decisionImplication === 'string' &&
    /^EVIDENCE UPDATED\b/i.test(e.decisionImplication.trim()) &&
    !/\b(contradict|challenge|supersed|falsif)\b/i.test(
      `${e.whyItChanged || ''} ${e.whatChanged || ''}`
    )
  ) {
    return true;
  }
  return false;
}

export type ThesisState = 'broken' | 'challenged' | 'stale' | 'holding';
export interface ThesisStatus {
  state: ThesisState;
  headline: string;
  reasons: string[];
  daysSinceActivity: number | null;
}

export function emptyTracker(): TrackerRecord {
  return { conditions: {}, catalysts: [], convictionLog: [] };
}

export function conditionKey(text: string): string {
  return `c_${crypto.createHash('sha1').update(text.trim()).digest('hex').slice(0, 10)}`;
}

function isIsoDate(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

function daysBetween(fromIso: string, to: Date): number {
  return Math.floor((to.getTime() - new Date(fromIso).getTime()) / 86_400_000);
}

/** Status is derived only from marks and events a person or the monitoring engine actually logged. */
export function deriveThesisStatus(input: {
  conditions: string[];
  record: TrackerRecord;
  events: TrackerEventLike[];
  preparedDate: string;
  now?: Date;
}): ThesisStatus {
  const now = input.now ?? new Date();
  const triggered = input.conditions.filter((c) => input.record.conditions[conditionKey(c)]?.status === 'triggered');
  const recentHard = input.events.filter(
    (e) =>
      (e.materiality === 'high' || e.materiality === 'critical') &&
      daysBetween(e.createdAt, now) <= REVIEW_INTERVAL_DAYS &&
      !isSupportingOnlyEvent(e)
  );

  const stamps = [
    input.preparedDate,
    input.record.lastReviewedAt,
    ...input.events.map((e) => e.createdAt),
    ...input.record.convictionLog.map((c) => c.date),
    ...Object.values(input.record.conditions).map((c) => c.updatedAt),
  ].filter((s): s is string => typeof s === 'string' && !Number.isNaN(Date.parse(s)));
  const latest = stamps.length ? stamps.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b)) : null;
  const daysSinceActivity = latest ? daysBetween(latest, now) : null;

  const untested = input.conditions.filter(
    (c) => (input.record.conditions[conditionKey(c)]?.status ?? 'untested') === 'untested'
  ).length;

  if (triggered.length > 0) {
    return {
      state: 'broken',
      headline: 'A falsification condition has been triggered',
      reasons: triggered.map((c) => `Triggered: ${c}`),
      daysSinceActivity,
    };
  }
  if (recentHard.length > 0) {
    return {
      state: 'challenged',
      headline: 'High-materiality evidence logged in the last 90 days',
      reasons: recentHard.slice(0, 3).map((e) => e.whatChanged || 'High-materiality update logged'),
      daysSinceActivity,
    };
  }
  if (daysSinceActivity !== null && daysSinceActivity > REVIEW_INTERVAL_DAYS) {
    return {
      state: 'stale',
      headline: `No review or update for ${daysSinceActivity} days`,
      reasons: ['Theses should be reviewed at least quarterly, even when nothing has happened.'],
      daysSinceActivity,
    };
  }
  return {
    state: 'holding',
    headline: 'Nothing logged against the thesis',
    reasons: [
      input.conditions.length === 0
        ? 'This thesis lists no falsification conditions.'
        : `${untested} of ${input.conditions.length} falsification conditions have not been tested yet.`,
    ],
    daysSinceActivity,
  };
}

export async function getTrackerWithMeta(
  principal: RequestPrincipal,
  thesisId: string
): Promise<{ record: TrackerRecord; version: number; restrictedRoomId?: string }> {
  const row = await getDomainRecord<TrackerRecord>(principal, TRACKER_RECORD_TYPE, thesisId);
  const p = row?.payload;
  return {
    record: {
      conditions: p?.conditions ?? {},
      catalysts: Array.isArray(p?.catalysts) ? p.catalysts : [],
      convictionLog: Array.isArray(p?.convictionLog) ? p.convictionLog : [],
      lastReviewedAt: p?.lastReviewedAt,
    },
    version: row?.version ?? 0,
    restrictedRoomId: row?.restrictedRoomId,
  };
}

export async function getTracker(principal: RequestPrincipal, thesisId: string): Promise<TrackerRecord> {
  const { record } = await getTrackerWithMeta(principal, thesisId);
  return record;
}

export type TrackerAction =
  | { action: 'set_condition'; conditionText: string; status: ConditionStatus; note?: string }
  | { action: 'add_catalyst'; date: string; event: string; expectedImpact: CatalystImpact; notes?: string }
  | { action: 'remove_catalyst'; id: string }
  | { action: 'log_conviction'; conviction: Conviction; note: string; date?: string }
  | { action: 'mark_reviewed' };

export function applyAction(
  record: TrackerRecord,
  act: TrackerAction,
  validConditions: string[],
  now: Date = new Date()
): TrackerRecord {
  const next: TrackerRecord = JSON.parse(JSON.stringify(record));
  const stamp = now.toISOString();
  const today = stamp.slice(0, 10);

  switch (act.action) {
    case 'set_condition': {
      if (!validConditions.includes(act.conditionText)) throw new Error('Unknown falsification condition for this thesis.');
      if (!['untested', 'holding', 'triggered'].includes(act.status)) throw new Error('Invalid condition status.');
      next.conditions[conditionKey(act.conditionText)] = {
        status: act.status,
        note: act.note?.trim().slice(0, 500) || undefined,
        updatedAt: stamp,
      };
      return next;
    }
    case 'add_catalyst': {
      if (!isIsoDate(act.date)) throw new Error('Catalyst date must be YYYY-MM-DD.');
      const event = act.event?.trim();
      if (!event) throw new Error('Catalyst event is required.');
      if (!['supports', 'challenges', 'unknown'].includes(act.expectedImpact)) throw new Error('Invalid expected impact.');
      if (next.catalysts.length >= 100) throw new Error('Catalyst limit reached (100).');
      next.catalysts.push({
        id: `cat_${crypto.randomBytes(4).toString('hex')}`,
        date: act.date,
        event: event.slice(0, 300),
        expectedImpact: act.expectedImpact,
        notes: act.notes?.trim().slice(0, 500) || undefined,
      });
      next.catalysts.sort((a, b) => a.date.localeCompare(b.date));
      return next;
    }
    case 'remove_catalyst': {
      next.catalysts = next.catalysts.filter((c) => c.id !== act.id);
      return next;
    }
    case 'log_conviction': {
      if (!['High', 'Medium', 'Low'].includes(act.conviction)) throw new Error('Invalid conviction.');
      const note = act.note?.trim();
      if (!note) throw new Error('Say what drove the conviction change.');
      const date = act.date ?? today;
      if (!isIsoDate(date)) throw new Error('Conviction date must be YYYY-MM-DD.');
      if (next.convictionLog.length >= 200) throw new Error('Conviction log limit reached (200).');
      next.convictionLog.push({
        id: `cv_${crypto.randomBytes(4).toString('hex')}`,
        date,
        conviction: act.conviction,
        note: note.slice(0, 500),
      });
      next.convictionLog.sort((a, b) => a.date.localeCompare(b.date));
      return next;
    }
    case 'mark_reviewed': {
      next.lastReviewedAt = stamp;
      return next;
    }
    default:
      throw new Error('Unknown tracker action.');
  }
}

export async function saveTracker(
  principal: RequestPrincipal,
  thesisId: string,
  record: TrackerRecord,
  opts?: { expectedVersion?: number; restrictedRoomId?: string }
): Promise<TrackerRecord> {
  const row = await upsertDomainRecord<TrackerRecord>(
    principal,
    TRACKER_RECORD_TYPE,
    thesisId,
    record,
    opts?.restrictedRoomId,
    typeof opts?.expectedVersion === 'number' && Number.isFinite(opts.expectedVersion)
      ? { expectedVersion: opts.expectedVersion }
      : undefined
  );
  return row.payload;
}

export function buildTrackerMarkdown(input: {
  title: string;
  version: number;
  preparedDate: string;
  conditions: string[];
  record: TrackerRecord;
  status: ThesisStatus;
  events: TrackerEventLike[];
  now?: Date;
}): string {
  const now = input.now ?? new Date();
  const cell = (s: string) => s.replace(/\|/g, '/');
  const lines: string[] = [];
  lines.push(`# Thesis check: ${input.title} (v${input.version})`);
  lines.push(`Generated ${now.toISOString().slice(0, 10)}. Prepared ${input.preparedDate}.`);
  lines.push('');
  lines.push(`**Status:** ${input.status.headline}`);
  for (const r of input.status.reasons) lines.push(`- ${r}`);
  const latestConv = input.record.convictionLog[input.record.convictionLog.length - 1];
  lines.push('');
  lines.push(
    `**Current conviction:** ${
      latestConv ? `${latestConv.conviction} (${latestConv.date}): ${latestConv.note}` : 'No conviction entry logged yet.'
    }`
  );
  lines.push('');
  lines.push('## Falsification scorecard');
  lines.push('| Condition | Status | Note |');
  lines.push('|---|---|---|');
  if (input.conditions.length === 0) lines.push('| None listed in the thesis | - | - |');
  for (const c of input.conditions) {
    const m = input.record.conditions[conditionKey(c)];
    lines.push(`| ${cell(c)} | ${m?.status ?? 'untested'} | ${cell(m?.note ?? '-')} |`);
  }
  lines.push('');
  lines.push('## Catalyst calendar');
  lines.push('| Date | Event | Expected impact | Notes |');
  lines.push('|---|---|---|---|');
  if (input.record.catalysts.length === 0) lines.push('| - | No catalysts logged | - | - |');
  for (const c of input.record.catalysts) {
    lines.push(`| ${c.date} | ${cell(c.event)} | ${c.expectedImpact} | ${cell(c.notes ?? '-')} |`);
  }
  lines.push('');
  lines.push('## Recent updates');
  if (input.events.length === 0) lines.push('No updates logged.');
  for (const e of input.events.slice(0, 5)) {
    lines.push(`- ${e.createdAt.slice(0, 10)} [${e.materiality}] ${e.whatChanged ?? ''}`.trim());
  }
  return lines.join('\n');
}
