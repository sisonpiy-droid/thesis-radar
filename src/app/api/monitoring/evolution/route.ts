// Project Ascension V4/V5 — Continuous Thesis Monitoring, Live Catalyst Scanner & Evolution Engine API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { getDb } from '@/lib/platform/db';
import { queryEvidenceGraph, type EpistemicClassV4 } from '@/lib/platform/evidenceGraph';
import { canPrincipalAccessRecord } from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { scanThesisLiveCatalystsV5 } from '@/lib/radar/catalystMonitorV5';
import {
  listThesisEvolutionEvents,
  recordThesisEvolutionSignal,
  seedThesisEvidenceGraph,
} from '@/lib/radar/thesisEvolutionV4';
import { getOrgThesis, THESIS_RECORD_TYPE } from '@/lib/radar/thesisGenerator';
import type { ThesisEvolutionEventV4 } from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Verifies parent thesis ACL (tenant + restricted_room_id) for a thesisId.
 * Allows standalone monitoring scope IDs that have no parent thesis record yet
 * (still strictly org-scoped in SQL), while blocking any thesis record the
 * caller cannot read via getOrgThesis (cross-tenant or restricted room).
 */
async function canAccessEvolutionThesisScope(
  principal: RequestPrincipal,
  thesisId: string
): Promise<boolean> {
  const accessible = await getOrgThesis(principal, thesisId);
  if (accessible) return true;
  const db = await getDb();
  const exists = await db.query<{ id: string }>(
    'SELECT id FROM domain_records WHERE record_type = $1 AND entity_key = $2 LIMIT 1',
    [THESIS_RECORD_TYPE, thesisId]
  );
  // If a parent thesis exists and getOrgThesis returned null, the caller lacks org/room ACL
  return exists.rows.length === 0;
}

async function listForbiddenRestrictedThesisIds(principal: RequestPrincipal): Promise<Set<string>> {
  const db = await getDb();
  const res = await db.query<{ org_id: string; entity_key: string; restricted_room_id: string }>(
    'SELECT org_id, entity_key, restricted_room_id FROM domain_records WHERE org_id = $1 AND record_type = $2 AND restricted_room_id IS NOT NULL',
    [principal.orgId, THESIS_RECORD_TYPE]
  );
  const forbidden = new Set<string>();
  for (const row of res.rows) {
    const allowed = canPrincipalAccessRecord(principal, {
      orgId: String(row.org_id),
      restrictedRoomId: String(row.restricted_room_id),
    });
    if (!allowed) forbidden.add(String(row.entity_key));
  }
  return forbidden;
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const thesisId = url.searchParams.get('thesisId')?.trim() || undefined;

  if (thesisId) {
    const allowed = await canAccessEvolutionThesisScope(principal, thesisId);
    if (!allowed) {
      return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
    }
  }

  const [evolutionData, graph, forbiddenIds] = await Promise.all([
    listThesisEvolutionEvents(principal, thesisId),
    thesisId ? queryEvidenceGraph(principal, { entityScopeId: thesisId }) : Promise.resolve(null),
    thesisId ? Promise.resolve(new Set<string>()) : listForbiddenRestrictedThesisIds(principal),
  ]);

  const events =
    forbiddenIds.size > 0
      ? evolutionData.events.filter((e) => !forbiddenIds.has(e.thesisId))
      : evolutionData.events;
  const pendingProposals =
    forbiddenIds.size > 0
      ? evolutionData.pendingProposals.filter((p) => !forbiddenIds.has(p.entityScopeId))
      : evolutionData.pendingProposals;

  return NextResponse.json({
    orgId: principal.orgId,
    thesisId: thesisId ?? null,
    events,
    pendingProposals,
    evidenceGraph: graph,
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

  const action = String(body.action || 'record_signal');
  const thesisId = String(body.thesisId || '').trim();
  if (!thesisId) {
    return NextResponse.json({ error: 'thesisId is required.' }, { status: 400 });
  }

  try {
    if (action === 'scan_live_catalysts') {
      const thesis = await getOrgThesis(principal, thesisId);
      if (!thesis) {
        return NextResponse.json({ error: 'Thesis not found.' }, { status: 404 });
      }
      const scanResult = await scanThesisLiveCatalystsV5(principal, {
        thesis,
        disableLiveNetwork: body.disableLiveNetwork === true,
        disableLiveLlm: body.disableLiveLlm === true,
      });
      return NextResponse.json(scanResult, { status: 200 });
    }

    if (action === 'seed_graph') {
      const thesis = await getOrgThesis(principal, thesisId);
      if (!thesis) {
        return NextResponse.json({ error: 'Thesis not found.' }, { status: 404 });
      }
      const seeded = await seedThesisEvidenceGraph(principal, thesis);
      return NextResponse.json({ seeded }, { status: 201 });
    }

    const canWriteScope = await canAccessEvolutionThesisScope(principal, thesisId);
    if (!canWriteScope) {
      return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
    }

    const result = await recordThesisEvolutionSignal(principal, {
      thesisId,
      sourceCategory: String(body.sourceCategory || 'news_trade_press'),
      signalTitle: String(body.signalTitle || 'Monitoring Signal'),
      whatWeBelieved: String(body.whatWeBelieved || 'Prior thesis hypothesis'),
      whatWeLearned: String(body.whatWeLearned || ''),
      whyItChanged: String(body.whyItChanged || 'New material evidence observed'),
      epistemicClass: String(body.epistemicClass || 'primary_source_statement') as EpistemicClassV4,
      sourceUrl: typeof body.sourceUrl === 'string' ? body.sourceUrl : undefined,
      sourceDate: typeof body.sourceDate === 'string' ? body.sourceDate : undefined,
      impactType: (body.impactType as 'supports' | 'contradicts' | 'challenges' | 'supersedes') || 'challenges',
      targetNodeIds: Array.isArray(body.targetNodeIds)
        ? body.targetNodeIds.filter((x): x is string => typeof x === 'string')
        : undefined,
      supersedesNodeId: typeof body.supersedesNodeId === 'string' ? body.supersedesNodeId : undefined,
      materiality: body.materiality as ThesisEvolutionEventV4['materiality'] | undefined,
      beforeSnapshot: (body.beforeSnapshot as Record<string, unknown>) || undefined,
      proposedAfter: (body.proposedAfter as Record<string, unknown>) || undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Thesis evolution signal failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/monitoring/evolution', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/monitoring/evolution', 'write', handlePOST);
