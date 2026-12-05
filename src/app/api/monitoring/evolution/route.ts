// Project Ascension V4/V5 — Continuous Thesis Monitoring, Live Catalyst Scanner & Evolution Engine API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { queryEvidenceGraph, type EpistemicClassV4 } from '@/lib/platform/evidenceGraph';
import { scanThesisLiveCatalystsV5 } from '@/lib/radar/catalystMonitorV5';
import {
  listThesisEvolutionEvents,
  recordThesisEvolutionSignal,
  seedThesisEvidenceGraph,
} from '@/lib/radar/thesisEvolutionV4';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ThesisEvolutionEventV4 } from '@/lib/radar/v4Types';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const thesisId = url.searchParams.get('thesisId') || undefined;

  const [evolutionData, graph] = await Promise.all([
    listThesisEvolutionEvents(principal, thesisId),
    thesisId ? queryEvidenceGraph(principal, { entityScopeId: thesisId }) : Promise.resolve(null),
  ]);

  return NextResponse.json({
    orgId: principal.orgId,
    thesisId: thesisId ?? null,
    events: evolutionData.events,
    pendingProposals: evolutionData.pendingProposals,
    evidenceGraph: graph,
  });
}

export async function POST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Cross-origin mutation rejected.' },
      { status: 403 }
    );
  }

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
