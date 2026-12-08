import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { hasRoleAtLeast, insertSingleAuditLogRow } from '@/lib/platform/store';
import {
  deleteOrgThesis,
  ensureThesisHandlersRegistered,
  getOrgThesis,
  reevaluateOrgThesis,
  type ReevaluateThesisPatch,
} from '@/lib/radar/thesisGenerator';
import { getToysReferenceCase, TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';
import type { ThesisDocument } from '@/lib/radar/v3Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

function normalizeThesisId(raw: string | undefined): string | null {
  const clean = (raw ?? '').trim();
  if (!clean || clean.length > 180) return null;
  return clean;
}

function preserveV5IntelligenceFields(
  updated: ThesisDocument,
  previous: ThesisDocument
): ThesisDocument {
  return {
    ...updated,
    v5ResearchDepth: updated.v5ResearchDepth ?? previous.v5ResearchDepth,
    v5MandateAlignment: updated.v5MandateAlignment ?? previous.v5MandateAlignment,
    v5DevilsAdvocate: updated.v5DevilsAdvocate ?? previous.v5DevilsAdvocate,
    v5Telemetry: updated.v5Telemetry ?? previous.v5Telemetry,
  };
}

async function handleGET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const cleanId = normalizeThesisId(id);
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  try {
    if (cleanId === TOYS_REFERENCE_CASE_ID) {
      return NextResponse.json({
        thesis: getToysReferenceCase(),
        isReferenceCase: true,
        readOnlyReference: true,
      });
    }
    const principal = await resolvePrincipal(req);
    const thesis = await getOrgThesis(principal, cleanId);
    if (!thesis) {
      return NextResponse.json(
        { error: 'Thesis not found or access denied.' },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { thesis },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load thesis.' },
      { status: 500 }
    );
  }
}

async function handlePATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const cleanId = normalizeThesisId(id);
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot modify or re-evaluate theses.' },
      { status: 403 }
    );
  }

  let patch: ReevaluateThesisPatch;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'PATCH body must be a valid JSON object.' },
        { status: 400 }
      );
    }
    patch = parsed as ReevaluateThesisPatch;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (cleanId === TOYS_REFERENCE_CASE_ID) {
    return NextResponse.json(
      {
        error:
          'READ_ONLY_REFERENCE: Clone the Reference Case into your workspace before saving mutations.',
      },
      { status: 409 }
    );
  }

  try {
    const existing = await getOrgThesis(principal, cleanId);
    if (!existing) {
      return NextResponse.json(
        { error: 'Thesis not found or access denied.' },
        { status: 404 }
      );
    }

    const updated = await reevaluateOrgThesis(principal, cleanId, patch);
    const preserved = preserveV5IntelligenceFields(updated, existing);
    const storageDurability = getStorageDurabilityMeta();
    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'thesis.updated',
      resourceType: 'thesis_document',
      resourceId: cleanId,
      details: { version: preserved.version, changeReason: patch.changeReason, durable: storageDurability.durable },
    }).catch(() => {});
    return NextResponse.json(
      { thesis: preserved, storageDurability },
      {
        status: 200,
        headers: {
          'Cache-Control': 'no-store',
          'X-Storage-Durability': storageDurability.writeIntegrityMode,
        },
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to re-evaluate thesis.';
    const status =
      msg.includes('READ_ONLY_REFERENCE') || msg.includes('VERSION_CONFLICT')
        ? 409
        : msg.includes('FORBIDDEN')
          ? 403
          : msg.toLowerCase().includes('not found')
            ? 404
            : /DATABASE_NOT_CONFIGURED|connection/i.test(msg)
              ? 503
              : 400;
    return NextResponse.json(
      {
        error: msg,
        code: msg.includes('VERSION_CONFLICT') ? 'VERSION_CONFLICT' : undefined,
      },
      { status }
    );
  }
}

async function handleDELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const cleanId = normalizeThesisId(id);
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot delete theses.' },
      { status: 403 }
    );
  }

  try {
    const deleted = await deleteOrgThesis(principal, cleanId);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Thesis not found or access denied.' },
        { status: 404 }
      );
    }
    const storageDurability = getStorageDurabilityMeta();
    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'thesis.deleted',
      resourceType: 'thesis_document',
      resourceId: cleanId,
      details: { durable: storageDurability.durable },
    }).catch(() => {});
    return NextResponse.json(
      { deleted: true, id: cleanId, storageDurability },
      { status: 200, headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to delete thesis.';
    const status = msg.includes('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export const GET = withPolicy('GET /api/theses/[id]', 'demo-read', handleGET);

export const PATCH = withPolicy('PATCH /api/theses/[id]', 'write', handlePATCH);

export const DELETE = withPolicy('DELETE /api/theses/[id]', 'write', handleDELETE);
