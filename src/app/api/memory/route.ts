import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  linkEntityEdge,
  searchOrgMemory,
  upsertEntityNode,
  writeOrgMemory,
} from '@/lib/platform/memory';
import { hasRoleAtLeast } from '@/lib/platform/store';
import type { MemoryLayer } from '@/lib/platform/types';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const query = req.nextUrl.searchParams.get('q') || undefined;
  const layer = (req.nextUrl.searchParams.get('layer') || undefined) as MemoryLayer | undefined;
  const entityId = req.nextUrl.searchParams.get('entityId') || undefined;

  const data = await searchOrgMemory(principal, { query, layer, entityId });
  return NextResponse.json(data);
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot modify organisation memory.' },
      { status: 403 }
    );
  }
  let body: {
    kind?: 'memory' | 'entity' | 'edge';
    layer?: MemoryLayer;
    entityId?: string;
    restrictedRoomId?: string;
    title?: string;
    content?: string;
    tags?: string[];
    sourceRef?: string;
    supersedesMemoryId?: string;
    entityType?: string;
    name?: string;
    domainOrAlias?: string;
    attributes?: Record<string, unknown>;
    snapshotSummary?: string;
    fromEntityId?: string;
    toEntityId?: string;
    relation?: string;
    epistemicType?: 'observed_fact' | 'inferred_relationship';
    confidence?: number;
    evidenceIds?: string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    if (body.kind === 'entity') {
      const res = await upsertEntityNode(principal, {
        entityType: body.entityType || 'company',
        name: body.name || '',
        domainOrAlias: body.domainOrAlias,
        restrictedRoomId: body.restrictedRoomId,
        attributes: body.attributes,
        snapshotSummary: body.snapshotSummary,
        sourceRef: body.sourceRef || 'manual-entity',
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (body.kind === 'edge') {
      if (!body.fromEntityId || !body.toEntityId || !body.relation) {
        return NextResponse.json(
          { error: 'fromEntityId, toEntityId, and relation are required.' },
          { status: 400 }
        );
      }
      const edge = await linkEntityEdge(principal, {
        fromEntityId: body.fromEntityId,
        toEntityId: body.toEntityId,
        relation: body.relation,
        epistemicType: body.epistemicType || 'observed_fact',
        confidence: typeof body.confidence === 'number' ? body.confidence : 0.8,
        evidenceIds: body.evidenceIds,
      });
      return NextResponse.json({ edge }, { status: 201 });
    }

    const record = await writeOrgMemory(principal, {
      layer: body.layer || 'semantic',
      entityId: body.entityId,
      restrictedRoomId: body.restrictedRoomId,
      title: body.title || '',
      content: body.content || '',
      tags: body.tags,
      sourceRef: body.sourceRef || 'user-entry',
      supersedesMemoryId: body.supersedesMemoryId,
    });
    return NextResponse.json({ memory: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Memory write failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/memory', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/memory', 'write', handlePOST);
