import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  appendAuditLog,
  hasRoleAtLeast,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import {
  VALID_MERIDIAN_FEEDBACK_STATUSES,
  computeDiscoveryPrecisionMetrics,
  type MeridianFeedbackStatus,
  type MeridianFeedbackToRadar,
  type ThesisRadarMeridianHandoffPacket,
} from '@/lib/radar/handoff';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

function readOrgPackets(
  domainData: Record<string, Record<string, unknown>>,
  orgId: string
): ThesisRadarMeridianHandoffPacket[] {
  const orgDomain = domainData[orgId] ?? {};
  return Array.isArray(orgDomain.handoffPackets)
    ? (orgDomain.handoffPackets as ThesisRadarMeridianHandoffPacket[])
    : [];
}

function readOrgFeedback(
  domainData: Record<string, Record<string, unknown>>,
  orgId: string
): MeridianFeedbackToRadar[] {
  const orgDomain = domainData[orgId] ?? {};
  return Array.isArray(orgDomain.meridianFeedbackLog)
    ? (orgDomain.meridianFeedbackLog as MeridianFeedbackToRadar[])
    : [];
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const packets = readOrgPackets(state.domainData, principal.orgId);
  const feedbackLog = readOrgFeedback(state.domainData, principal.orgId);
  const precisionMetrics = computeDiscoveryPrecisionMetrics(packets, feedbackLog);

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    packets,
    feedbackLog,
    precisionMetrics,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot ingest handoff feedback.' },
      { status: 403 }
    );
  }

  let body: Partial<MeridianFeedbackToRadar>;
  try {
    body = (await req.json()) as Partial<MeridianFeedbackToRadar>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const packetId = (body.packetId ?? '').trim();
  const companyName = (body.companyName ?? '').trim();
  const reason = (body.reason ?? '').trim();
  const status = body.status as MeridianFeedbackStatus | undefined;

  if (!packetId || !companyName || !reason) {
    return NextResponse.json(
      { error: 'packetId, companyName, and reason are required.' },
      { status: 400 }
    );
  }
  if (!status || !VALID_MERIDIAN_FEEDBACK_STATUSES.includes(status)) {
    return NextResponse.json(
      {
        error: `status must be one of: ${VALID_MERIDIAN_FEEDBACK_STATUSES.join(', ')}.`,
      },
      { status: 400 }
    );
  }

  const feedback: MeridianFeedbackToRadar = {
    packetId,
    companyName,
    status,
    reason,
    missingEvidence: Array.isArray(body.missingEvidence)
      ? body.missingEvidence.map((m) => String(m).trim()).filter(Boolean)
      : undefined,
    updatedAt:
      typeof body.updatedAt === 'string' && !Number.isNaN(Date.parse(body.updatedAt))
        ? body.updatedAt
        : new Date().toISOString(),
  };

  const result = await mutatePlatformState((state) => {
    const now = new Date().toISOString();
    if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};

    const packets = readOrgPackets(state.domainData, principal.orgId);
    const feedbackLog = readOrgFeedback(state.domainData, principal.orgId);
    feedbackLog.unshift(feedback);
    state.domainData[principal.orgId].meridianFeedbackLog = feedbackLog.slice(0, 200);

    // Persist into sourcing memory (episodic lesson; NEVER auto-mutates mandate rules)
    const memoryId = `mem_mfb_${crypto.randomBytes(4).toString('hex')}`;
    const missingStr =
      feedback.missingEvidence && feedback.missingEvidence.length > 0
        ? ` Missing evidence requested: ${feedback.missingEvidence.join('; ')}.`
        : '';
    state.memories.unshift({
      id: memoryId,
      orgId: principal.orgId,
      layer: 'episodic',
      title: `MeridianVC Feedback [${feedback.status.toUpperCase()}]: ${feedback.companyName}`,
      content: `Packet ${feedback.packetId} received IC status "${feedback.status}". Reason: ${feedback.reason}.${missingStr}${
        feedback.status === 'mandate_update'
          ? ' Proposed mandate refinement logged for human review (auto-mutation disabled).'
          : ''
      }`,
      tags: ['meridian-feedback', feedback.status, feedback.companyName.toLowerCase()],
      sourceRef: `meridian-feedback:${feedback.packetId}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });

    // Synchronize measured outcome into Loop E outcomes ledger
    const outcomeId = `out_mfb_${crypto.randomBytes(4).toString('hex')}`;
    state.outcomes.unshift({
      id: outcomeId,
      orgId: principal.orgId,
      category: 'meridian-ic-handoff',
      metricBasis: 'measured',
      recommendationAccepted: feedback.status === 'progressed',
      reworkRequired:
        feedback.status === 'missing_evidence' || feedback.status === 'thesis_mismatch',
      expectedOutcome: `Promoted startup ${feedback.companyName} (${feedback.packetId}) qualifies for MeridianVC IC progression`,
      actualOutcome: `MeridianVC status=${feedback.status}: ${feedback.reason}`,
      userCorrection:
        feedback.status !== 'progressed'
          ? `${feedback.status}: ${feedback.reason}${missingStr}`
          : undefined,
      recordedBy: principal.email,
      createdAt: now,
    });

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'handoff.feedback_ingested',
      resourceType: 'meridian_feedback',
      resourceId: feedback.packetId,
      details: {
        companyName: feedback.companyName,
        status: feedback.status,
        missingEvidenceCount: feedback.missingEvidence?.length ?? 0,
      },
    });

    const precisionMetrics = computeDiscoveryPrecisionMetrics(packets, feedbackLog);
    return { feedback, precisionMetrics, memoryId, outcomeId };
  });

  return NextResponse.json(result, { status: 201 });
}

export const GET = withPolicy('GET /api/handoff/feedback', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/handoff/feedback', 'write', handlePOST);
