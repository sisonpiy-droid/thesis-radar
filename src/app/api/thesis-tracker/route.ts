// Thesis Tracker API: scorecard, catalyst calendar, conviction log and derived status for one thesis.
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
} from '@/lib/platform/store';
import { sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import { evaluateResearchQualityGateV5 } from '@/lib/radar/researchQualityGateV5';
import {
  getOrgThesis,
  listOrgTheses,
  THESIS_RECORD_TYPE,
} from '@/lib/radar/thesisGenerator';
import { listThesisEvolutionEvents } from '@/lib/radar/thesisEvolutionV4';
import { TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';
import {
  applyAction,
  buildTrackerMarkdown,
  deriveThesisStatus,
  getTrackerWithMeta,
  saveTracker,
  TRACKER_RECORD_TYPE,
  type TrackerAction,
  type TrackerRecord,
} from '@/lib/radar/thesisTracker';
import type { ThesisDocument } from '@/lib/radar/v3Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function snapshot(principal: Awaited<ReturnType<typeof resolvePrincipal>>, thesisId: string) {
  const parentRow =
    thesisId === TOYS_REFERENCE_CASE_ID
      ? null
      : await getDomainRecord<ThesisDocument>(principal, THESIS_RECORD_TYPE, thesisId);
  const thesis =
    thesisId === TOYS_REFERENCE_CASE_ID
      ? await getOrgThesis(principal, thesisId)
      : parentRow?.payload ?? null;
  if (!thesis) return null;
  const [trackerMeta, evolution] = await Promise.all([
    getTrackerWithMeta(principal, thesisId),
    listThesisEvolutionEvents(principal, thesisId).catch(() => ({ events: [], pendingProposals: [] })),
  ]);
  const conditions = thesis.centralThesis.falsificationConditions ?? [];
  const events = evolution.events;
  const status = deriveThesisStatus({
    conditions,
    record: trackerMeta.record,
    events,
    preparedDate: thesis.preparedDate,
  });
  return {
    thesis,
    record: trackerMeta.record,
    trackerVersion: trackerMeta.version,
    parentRestrictedRoomId: parentRow?.restrictedRoomId,
    events,
    conditions,
    status,
  };
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const thesisId = (url.searchParams.get('thesisId') || '').trim();
  if (!thesisId) {
    const [rows, accessibleTheses] = await Promise.all([
      listDomainRecords<TrackerRecord>(principal, TRACKER_RECORD_TYPE),
      listOrgTheses(principal),
    ]);
    const accessibleIds = new Set<string>([
      TOYS_REFERENCE_CASE_ID,
      ...accessibleTheses.map((t) => t.id),
    ]);
    const tracked = rows
      .filter((r) => accessibleIds.has(r.entityKey))
      .map((r) => ({
        thesisId: r.entityKey,
        updatedAt: r.updatedAt,
        version: r.version,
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
    const safeFilenamePart = sanitizeExportFilename(snap.thesis.slug || thesisId, 'thesis-check');
    return new NextResponse(md, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="thesis-check-${safeFilenamePart}.md"`,
      },
    });
  }

  const qualityAudit = snap.thesis.v5QualityAudit ?? evaluateResearchQualityGateV5(snap.thesis);
  const investabilityVerdict =
    snap.thesis.investabilityVerdict ??
    snap.thesis.v4Assassination?.investabilityVerdict ??
    'investable_conditional';
  const mandateFitScore = snap.thesis.v5MandateAlignment?.overallFitScore ?? null;
  const skepticismScore = snap.thesis.v5DevilsAdvocate?.overallSkepticismScore ?? null;
  const qualityAuditSummary = {
    overallQualityScore: qualityAudit.overallQualityScore,
    readinessStatus: qualityAudit.readinessStatus,
    reviewerSummary: qualityAudit.reviewerSummary,
    flaggedWeaknessesCount: qualityAudit.flaggedWeaknesses.length,
    flaggedWeaknesses: qualityAudit.flaggedWeaknesses.slice(0, 4),
    staleSourcesCount: qualityAudit.staleSourcesCount,
    suspectedEntityIssuesCount: qualityAudit.suspectedEntityIssuesCount,
  };

  return NextResponse.json({
    thesis: {
      id: snap.thesis.id,
      title: snap.thesis.title,
      version: snap.thesis.version,
      preparedDate: snap.thesis.preparedDate,
      readOnlyReference: snap.thesis.readOnlyReference,
      convictionLevel: snap.thesis.executiveSummary.convictionLevel,
      investabilityVerdict,
      mandateFitScore,
      skepticismScore,
    },
    investabilityVerdict,
    qualityAuditSummary,
    mandateFitScore,
    skepticismScore,
    trackerVersion: snap.trackerVersion,
    conditions: snap.conditions,
    record: snap.record,
    status: snap.status,
    events: snap.events.slice(0, 20),
  });
}

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Cross-origin mutation rejected.' },
      { status: 403 }
    );
  }

  const principal = await resolvePrincipal(req);
  {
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

  const expectedVersion =
    typeof body.expectedVersion === 'number' && Number.isFinite(body.expectedVersion)
      ? body.expectedVersion
      : undefined;

  try {
    const next = applyAction(snap.record, body as unknown as TrackerAction, snap.conditions);
    const saved = await saveTracker(principal, thesisId, next, {
      expectedVersion,
      restrictedRoomId: snap.parentRestrictedRoomId,
    });
    const status = deriveThesisStatus({
      conditions: snap.conditions,
      record: saved,
      events: snap.events,
      preparedDate: snap.thesis.preparedDate,
    });

    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: `thesis_tracker.${String(body.action || 'updated')}`,
      resourceType: TRACKER_RECORD_TYPE,
      resourceId: thesisId,
      details: {
        thesisId,
        action: String(body.action || 'updated'),
        statusState: status.state,
      },
    }).catch(() => {});

    return NextResponse.json(
      { record: saved, status, trackerVersion: snap.trackerVersion + 1 },
      { status: 200 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Tracker update failed.';
    const statusCode = msg.includes('VERSION_CONFLICT')
      ? 409
      : msg.includes('FORBIDDEN')
        ? 403
        : 400;
    return NextResponse.json({ error: msg }, { status: statusCode });
  }
}

export const GET = withPolicy('GET /api/thesis-tracker', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/thesis-tracker', 'write', handlePOST);
