// Project Ascension V4 — Evidence & Claim Graph + Incremental Propagation API
import { NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import {
  linkEvidenceGraphNodes,
  propagateEvidenceChange,
  queryEvidenceGraph,
  reviewRevisionProposal,
  upsertEvidenceGraphNode,
  type EpistemicClassV4,
  type EvidenceGraphEdgeType,
  type EvidenceGraphNodeType,
} from '@/lib/platform/evidenceGraph';

import { withPolicy } from '@/lib/platform/routePolicy';
function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function handleGET(request: Request) {
  const principal = await resolvePrincipal(request);
  const url = new URL(request.url);
  const entityScopeId = url.searchParams.get('entityScopeId') || undefined;
  const nodeType = (url.searchParams.get('nodeType') || undefined) as EvidenceGraphNodeType | undefined;
  const includeSuperseded = url.searchParams.get('includeSuperseded') === 'true';

  const graph = await queryEvidenceGraph(principal, {
    entityScopeId,
    nodeType,
    includeSuperseded,
  });
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    ...graph,
  });
}

async function handlePOST(request: Request) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(request);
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

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const action = String(body.action || 'upsert_node');

    if (action === 'link_nodes') {
      const edge = await linkEvidenceGraphNodes(principal, {
        fromNodeId: String(body.fromNodeId || ''),
        toNodeId: String(body.toNodeId || ''),
        edgeType: String(body.edgeType || 'supports') as EvidenceGraphEdgeType,
        weight: typeof body.weight === 'number' ? body.weight : 1,
        rationale: String(body.rationale || ''),
      });
      return NextResponse.json({ edge }, { status: 201 });
    }

    if (action === 'propagate_change') {
      const res = await propagateEvidenceChange(principal, {
        entityScopeId: String(body.entityScopeId || 'default'),
        triggerNodeId: String(body.triggerNodeId || ''),
        changeDescription: String(body.changeDescription || 'Evidence updated'),
        beforeSnapshot: (body.beforeSnapshot as Record<string, unknown>) || undefined,
        proposedAfter: (body.proposedAfter as Record<string, unknown>) || undefined,
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (action === 'review_proposal') {
      const proposal = await reviewRevisionProposal(
        principal,
        String(body.proposalId || ''),
        body.decision === 'accepted' ? 'accepted' : 'rejected'
      );
      return NextResponse.json({ proposal });
    }

    const node = await upsertEvidenceGraphNode(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      entityScopeId: typeof body.entityScopeId === 'string' ? body.entityScopeId : undefined,
      restrictedRoomId: typeof body.restrictedRoomId === 'string' ? body.restrictedRoomId : undefined,
      nodeType: String(body.nodeType || 'claim') as EvidenceGraphNodeType,
      label: String(body.label || 'Untitled Node'),
      content: String(body.content || ''),
      epistemicClass: String(body.epistemicClass || 'unknown_information') as EpistemicClassV4,
      sourceId: typeof body.sourceId === 'string' ? body.sourceId : undefined,
      documentLocation: typeof body.documentLocation === 'string' ? body.documentLocation : undefined,
      sourceDate: typeof body.sourceDate === 'string' ? body.sourceDate : undefined,
      reliabilityScore: typeof body.reliabilityScore === 'number' ? body.reliabilityScore : undefined,
      metadata: (body.metadata as Record<string, unknown>) || undefined,
      supersedesNodeId: typeof body.supersedesNodeId === 'string' ? body.supersedesNodeId : undefined,
    });
    return NextResponse.json({ node }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid evidence graph payload.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/evidence-graph', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/evidence-graph', 'write', handlePOST);
