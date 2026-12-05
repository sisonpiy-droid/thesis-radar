// Thesis Tracker API: scorecard, catalyst calendar, conviction log and derived status for one thesis.
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { listDomainRecords } from '@/lib/platform/store';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import { listThesisEvolutionEvents } from '@/lib/radar/thesisEvolutionV4';
import {
  applyAction,
  buildTrackerMarkdown,
  deriveThesisStatus,
  getTracker,
  saveTracker,
  TRACKER_RECORD_TYPE,
  type TrackerAction,
  type TrackerRecord,
} from '@/lib/radar/thesisTracker';

export const runtime = 'nodejs';

async function snapshot(principal: Awaited<ReturnType<typeof resolvePrincipal>>, thesisId: string) {
  const thesis = await getOrgThesis(principal, thesisId);
  if (!thesis) return null;
  const [record, evolution] = await Promise.all([
    getTracker(principal, thesisId),
    listThesisEvolutionEvents(principal, thesisId).catch(() => ({ events: [], pendingProposals: [] })),
  ]);
  const conditions = thesis.centralThesis.falsificationConditions ?? [];
  const events = evolution.events;
  const status = deriveThesisStatus({ conditions, record, events, preparedDate: thesis.preparedDate });
  return { thesis, record, events, conditions, status };
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const thesisId = (url.searchParams.get('thesisId') || '').trim();
  if (!thesisId) {
    const rows = await listDomainRecords<TrackerRecord>(principal, TRACKER_RECORD_TYPE);
    const tracked = rows.map((r) => ({
      thesisId: r.entityKey,
      updatedAt: r.updatedAt,
      record: r.payload,
    }));
    return NextResponse.json({ tracked, records: tracked }, { status: 200 });
  }

  const snap = await snapshot(principal, thesisId);
  if (!snap) return NextResponse.json({ error: 'Thesis not found.' }, { status: 404 });

  if (url.searchParams.get('format') === 'markdown') {
    const md = buildTrackerMarkdown({
      title: snap.thesis.title,
      version: snap.thesis.version,
      preparedDate: snap.thesis.preparedDate,
      conditions: snap.conditions,
      record: snap.record,
      status: snap.status,
      events: snap.events,
    });
    return new NextResponse(md, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="thesis-check-${snap.thesis.slug || thesisId}.md"`,
      },
    });
  }

  return NextResponse.json({
    thesis: {
      id: snap.thesis.id,
      title: snap.thesis.title,
      version: snap.thesis.version,
      preparedDate: snap.thesis.preparedDate,
      readOnlyReference: snap.thesis.readOnlyReference,
      convictionLevel: snap.thesis.executiveSummary.convictionLevel,
    },
    conditions: snap.conditions,
    record: snap.record,
    status: snap.status,
    events: snap.events.slice(0, 20),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const thesisId = String(body.thesisId || '').trim();
  if (!thesisId) return NextResponse.json({ error: 'thesisId is required.' }, { status: 400 });

  const snap = await snapshot(principal, thesisId);
  if (!snap) return NextResponse.json({ error: 'Thesis not found.' }, { status: 404 });
  if (snap.thesis.readOnlyReference) {
    return NextResponse.json({ error: 'The reference case is read-only. Clone it into your workspace to track it.' }, { status: 403 });
  }

  try {
    const next = applyAction(snap.record, body as unknown as TrackerAction, snap.conditions);
    const saved = await saveTracker(principal, thesisId, next);
    const status = deriveThesisStatus({
      conditions: snap.conditions,
      record: saved,
      events: snap.events,
      preparedDate: snap.thesis.preparedDate,
    });
    return NextResponse.json({ record: saved, status }, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Tracker update failed.' }, { status: 400 });
  }
}
