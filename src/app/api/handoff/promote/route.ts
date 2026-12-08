import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  hasRoleAtLeast,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import {
  buildAscensionHandoffPacket,
  buildHandoffFromThesis,
  type ThesisRadarMeridianHandoffPacket,
} from '@/lib/radar/handoff';
import { validateExternalUrlWithDns } from '@/lib/radar/security';
import { ensureThesisHandlersRegistered, getOrgThesis } from '@/lib/radar/thesisGenerator';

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

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const packets = readOrgPackets(state.domainData, principal.orgId);

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    packets,
  });
}

async function handlePOST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot promote deals to MeridianVC.' },
      { status: 403 }
    );
  }

  let body: {
    thesisId?: string;
    companyId?: string;
    entityId?: string;
    companyName?: string;
    websiteUrl?: string;
    githubRepo?: string;
    sector?: string;
    stage?: string;
    geography?: string;
    founderSummary?: string;
    pitchSummary?: string;
    thesisMatchScore?: number;
    researchConfidence?: number;
    signals?: Array<{ id: string; channel: string; label: string; evidence: string }>;
    knownUnknowns?: string[];
    researchPriorities?: string[];
    recommendedCheckM?: number;
    targetEndpointUrl?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const thesisObj = body.thesisId ? await getOrgThesis(principal, body.thesisId) : null;
  if (body.thesisId && !thesisObj) {
    return NextResponse.json({ error: 'Requested thesisId not found or access denied.' }, { status: 404 });
  }

  const companyName = (
    body.companyName ??
    (thesisObj
      ? (body.companyId
          ? thesisObj.companies.find((c) => c.id === body.companyId)?.companyName
          : thesisObj.companies.find((c) => c.funnelStatus === 'diligence_priority')?.companyName ??
            thesisObj.companies[0]?.companyName) ?? `${thesisObj.industry} Thesis Deal`
      : '')
  ).trim();
  if (!companyName) {
    return NextResponse.json(
      { error: 'companyName or thesisId is required to build a handoff packet.' },
      { status: 400 }
    );
  }

  // Optional SSRF-safe validation if dispatching to a configured MeridianVC endpoint
  let validatedTargetUrl: string | undefined;
  if (body.targetEndpointUrl && body.targetEndpointUrl.trim()) {
    const ssrfCheck = await validateExternalUrlWithDns(body.targetEndpointUrl.trim(), 2500);
    if (!ssrfCheck.ok || !ssrfCheck.normalizedUrl) {
      return NextResponse.json(
        {
          error: `Target MeridianVC endpoint blocked by SSRF security guard: ${ssrfCheck.reason}`,
        },
        { status: 400 }
      );
    }
    validatedTargetUrl = ssrfCheck.normalizedUrl;
  }

  const persisted = await mutatePlatformState((state) => {
    const now = new Date().toISOString();
    const twin = state.entities.find(
      (e) =>
        canPrincipalAccessRecord(principal, e) &&
        ((body.entityId && e.id === body.entityId) ||
          e.name.toLowerCase() === companyName.toLowerCase())
    );

    const linkedEvidence = state.evidence.filter(
      (ev) =>
        canPrincipalAccessRecord(principal, ev) &&
        ((twin && ev.entityId === twin.id) ||
          ev.claim.toLowerCase().includes(companyName.toLowerCase()))
    );

    const twinAttrs = (twin?.attributes ?? {}) as Record<string, unknown>;
    const packet = thesisObj
      ? buildHandoffFromThesis({
          sourceOrgName: principal.orgName,
          thesis: thesisObj,
          company: body.companyId
            ? thesisObj.companies.find((c) => c.id === body.companyId)
            : body.companyName
              ? thesisObj.companies.find(
                  (c) => c.companyName.toLowerCase() === body.companyName!.trim().toLowerCase()
                )
              : undefined,
          evidenceRecords: linkedEvidence,
        })
      : buildAscensionHandoffPacket({
      sourceOrgName: principal.orgName,
      companyName,
      websiteUrl:
        body.websiteUrl ??
        (typeof twinAttrs.websiteUrl === 'string' ? twinAttrs.websiteUrl : undefined),
      githubRepo:
        body.githubRepo ??
        (typeof twinAttrs.githubRepo === 'string' ? twinAttrs.githubRepo : undefined),
      sector:
        body.sector ??
        (typeof twinAttrs.sector === 'string' ? twinAttrs.sector : 'Technology'),
      stage:
        body.stage ?? (typeof twinAttrs.stage === 'string' ? twinAttrs.stage : 'Seed'),
      geography:
        body.geography ??
        (typeof twinAttrs.geography === 'string' ? twinAttrs.geography : 'Global'),
      founderSummary:
        body.founderSummary ??
        (typeof twinAttrs.founderSummary === 'string'
          ? twinAttrs.founderSummary
          : 'Technical founding team sourced via ThesisRadar.'),
      pitchSummary:
        body.pitchSummary ??
        (typeof twinAttrs.pitchSummary === 'string'
          ? twinAttrs.pitchSummary
          : `${companyName} promoted for MeridianVC IC diligence.`),
      thesisMatchScore:
        typeof body.thesisMatchScore === 'number'
          ? body.thesisMatchScore
          : typeof twinAttrs.qualityScore === 'number'
            ? twinAttrs.qualityScore
            : 75,
      researchConfidence:
        typeof body.researchConfidence === 'number'
          ? body.researchConfidence
          : typeof twinAttrs.researchConfidence === 'number'
            ? twinAttrs.researchConfidence
            : 65,
      signals: body.signals,
      knownUnknowns:
        body.knownUnknowns ??
        (Array.isArray(twinAttrs.knownUnknowns)
          ? (twinAttrs.knownUnknowns as string[])
          : undefined),
      researchPriorities: body.researchPriorities,
      recommendedCheckM: body.recommendedCheckM,
      evidenceRecords: linkedEvidence,
    });

    if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
    const existing = readOrgPackets(state.domainData, principal.orgId);
    existing.unshift(packet);
    state.domainData[principal.orgId].handoffPackets = existing.slice(0, 100);

    state.memories.unshift({
      id: `mem_hnd_${crypto.randomBytes(4).toString('hex')}`,
      orgId: principal.orgId,
      layer: 'episodic',
      entityId: twin?.id,
      title: `Promoted ${packet.companyName} to MeridianVC (${packet.packetId})`,
      content: `Sent ascension-handoff-1.0 packet (match=${packet.thesisMatchScore}/100, confidence=${packet.researchConfidence}/100, ${packet.signals.length} cited signals, ${packet.knownUnknowns.length} known unknowns).`,
      tags: ['meridian-handoff', 'ic-promotion', packet.sector.toLowerCase()],
      sourceRef: `handoff:${packet.packetId}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'handoff.promoted_to_meridian',
      resourceType: 'handoff_packet',
      resourceId: packet.packetId,
      details: {
        companyName: packet.companyName,
        schemaVersion: packet.schemaVersion,
        thesisMatchScore: packet.thesisMatchScore,
        researchConfidence: packet.researchConfidence,
        dispatchedRemotely: Boolean(validatedTargetUrl),
      },
    });

    return { packet, totalPackets: existing.length };
  });

  // Optional live HTTP dispatch to configured SSRF-validated MeridianVC endpoint
  let dispatchResult: {
    attempted: boolean;
    ok: boolean;
    httpStatus?: number;
    endpointUrl?: string;
    message: string;
  } = {
    attempted: false,
    ok: true,
    message:
      'Packet persisted and ready for transferable JSON import into MeridianVC (no remote endpoint specified).',
  };

  if (validatedTargetUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(validatedTargetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Ascension-Schema': 'ascension-handoff-1.0',
        },
        body: JSON.stringify(persisted.packet),
        signal: controller.signal,
      });
      dispatchResult = {
        attempted: true,
        ok: res.ok,
        httpStatus: res.status,
        endpointUrl: validatedTargetUrl,
        message: res.ok
          ? `Successfully dispatched handoff packet ${persisted.packet.packetId} to MeridianVC (HTTP ${res.status}).`
          : `MeridianVC endpoint returned HTTP ${res.status}; packet remains persisted locally for manual transfer.`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'network error';
      dispatchResult = {
        attempted: true,
        ok: false,
        endpointUrl: validatedTargetUrl,
        message: `Remote MeridianVC endpoint unreachable (${msg}); packet persisted locally for transfer.`,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return NextResponse.json(
    {
      persisted: true,
      packet: persisted.packet,
      dispatchResult,
      totalPackets: persisted.totalPackets,
    },
    { status: 201 }
  );
}

export const GET = withPolicy('GET /api/handoff/promote', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/handoff/promote', 'write', handlePOST);
