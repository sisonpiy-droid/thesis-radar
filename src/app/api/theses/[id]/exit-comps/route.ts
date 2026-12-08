// ThesisRadar V5 — Feature #9: AI-Assisted Valuation & Exit Comps Triangulation API
// POST /api/theses/[id]/exit-comps
// Guest-sandbox safe (enforces analyst+ RBAC for authenticated org members + same-origin CSRF guard).

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  applyExitCompsToThesisDocument,
  triangulateExitCompsV5,
} from '@/lib/radar/exitCompsEngineV5';
import {
  ensureThesisHandlersRegistered,
  getOrgThesis,
  saveOrgThesis,
} from '@/lib/radar/thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

function normalizeThesisId(raw: string | undefined): string | null {
  const clean = (raw ?? '').trim();
  if (!clean || clean.length > 180) return null;
  return clean;
}

async function handlePOST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();

  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const { id } = await context.params;
  const cleanId = normalizeThesisId(id);
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  const principal = await resolvePrincipal(req);
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'FORBIDDEN: Analyst role required.' },
        { status: 403 }
      );
    }
  }

  let body: {
    applyToThesis?: boolean;
    disableLiveNetwork?: boolean;
    disableLiveLlm?: boolean;
  } = {};

  try {
    const rawBody = await req.text();
    if (rawBody.trim()) {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return NextResponse.json(
          { error: 'Request body must be a valid JSON object.' },
          { status: 400 }
        );
      }
      body = parsed as typeof body;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const thesis = await getOrgThesis(principal, cleanId);
    if (!thesis) {
      return NextResponse.json(
        { error: 'Thesis not found or access denied.' },
        { status: 404 }
      );
    }

    const triangulation = await triangulateExitCompsV5({
      industry: thesis.industry,
      geography: thesis.geography,
      archetype: thesis.businessModelArchetype,
      currency: thesis.currency,
      existingSources: thesis.v4ResearchExecution?.deduplication.canonicalItems ?? [],
      disableLiveNetwork: body.disableLiveNetwork === true,
      disableLiveLlm: body.disableLiveLlm === true,
    });

    const isReadOnlyRef = thesis.readOnlyReference || cleanId === TOYS_REFERENCE_CASE_ID;
    let finalThesis = thesis;
    let appliedToThesis = false;
    let ventureReturnsUpdated = false;
    let methodologyNote = triangulation.methodologyNote;

    if (body.applyToThesis === true) {
      if (isReadOnlyRef) {
        methodologyNote = `${triangulation.methodologyNote} Reference Case is read-only — clone it into your workspace to persist triangulated exit comparables.`;
      } else {
        const applied = applyExitCompsToThesisDocument(thesis, triangulation, principal.email);
        finalThesis = applied.thesis;
        appliedToThesis = applied.changed;
        ventureReturnsUpdated = applied.ventureReturnsUpdated;
        if (applied.changed) {
          await saveOrgThesis(principal, finalThesis);
        }
      }
    }

    return NextResponse.json(
      {
        ok: true,
        thesisId: cleanId,
        appliedToThesis,
        ventureReturnsUpdated,
        sourcesQueried: triangulation.sourcesQueried,
        comparables: triangulation.comparables,
        suggestedBaseMultiple: triangulation.suggestedBaseMultiple,
        suggestedBullMultiple: triangulation.suggestedBullMultiple,
        suggestedMultipleBasis: triangulation.suggestedMultipleBasis,
        extractionMode: triangulation.extractionMode,
        modelUsed: triangulation.modelUsed,
        methodologyNote,
        thesis: finalThesis,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to triangulate exit comparables.' },
      { status: 500 }
    );
  }
}

export const POST = withPolicy('POST /api/theses/[id]/exit-comps', 'ai', handlePOST);
