import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  deleteOrgThesis,
  ensureThesisHandlersRegistered,
  getOrgThesis,
  reevaluateOrgThesis,
  type ReevaluateThesisPatch,
} from '@/lib/radar/thesisGenerator';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const principal = await resolvePrincipal(req);
  const thesis = await getOrgThesis(principal, id);
  if (!thesis) {
    return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
  }
  return NextResponse.json({ thesis });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot modify or re-evaluate theses.' },
      { status: 403 }
    );
  }

  let patch: ReevaluateThesisPatch;
  try {
    patch = (await req.json()) as ReevaluateThesisPatch;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const updated = await reevaluateOrgThesis(principal, id, patch);
    return NextResponse.json({ thesis: updated }, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to re-evaluate thesis.';
    const status = msg.includes('READ_ONLY_REFERENCE') ? 409 : msg.includes('not found') ? 404 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot delete theses.' },
      { status: 403 }
    );
  }
  try {
    const deleted = await deleteOrgThesis(principal, id);
    if (!deleted) {
      return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete thesis.' },
      { status: 400 }
    );
  }
}
