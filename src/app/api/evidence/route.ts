import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { listEvidenceForPrincipal, recordEvidence } from '@/lib/platform/evidence';
import { hasRoleAtLeast } from '@/lib/platform/store';
import type { EvidenceClassification, EvidenceRecord } from '@/lib/platform/types';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const entityId = req.nextUrl.searchParams.get('entityId') || undefined;
  const classification = (req.nextUrl.searchParams.get('classification') || undefined) as
    | EvidenceClassification
    | undefined;
  const query = req.nextUrl.searchParams.get('q') || undefined;

  const data = await listEvidenceForPrincipal(principal, {
    entityId,
    classification,
    query,
  });
  return NextResponse.json(data);
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot record evidence.' },
      { status: 403 }
    );
  }
  let body: {
    entityId?: string;
    restrictedRoomId?: string;
    claim?: string;
    classification?: EvidenceClassification;
    sourceUrl?: string;
    documentRef?: string;
    excerpt?: string;
    sourceType?: EvidenceRecord['sourceType'];
    sourceReliability?: number;
    sectionRef?: string;
    extractionMethod?: string;
    publishedAt?: string;
    citedEvidenceIds?: string[];
    contradictsEvidenceIds?: string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const record = await recordEvidence(principal, {
      entityId: body.entityId,
      restrictedRoomId: body.restrictedRoomId,
      claim: body.claim || '',
      classification: body.classification || 'reported_claim',
      sourceUrl: body.sourceUrl,
      documentRef: body.documentRef || 'manual-upload',
      excerpt: body.excerpt || body.claim || '',
      sourceType: body.sourceType || 'user_input',
      sourceReliability: typeof body.sourceReliability === 'number' ? body.sourceReliability : 75,
      sectionRef: body.sectionRef,
      extractionMethod: body.extractionMethod || 'structured-api-intake',
      publishedAt: body.publishedAt,
      citedEvidenceIds: body.citedEvidenceIds,
      contradictsEvidenceIds: body.contradictsEvidenceIds,
    });
    return NextResponse.json({ evidence: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to record evidence.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/evidence', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/evidence', 'write', handlePOST);
