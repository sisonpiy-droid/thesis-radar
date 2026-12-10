// POST /api/theses/[id]/research-brief
// Runs the deep sector research (optionally driven by a pasted brief) and stores it on the thesis.

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { ensureThesisHandlersRegistered, getOrgThesis, saveOrgThesis } from '@/lib/radar/thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';
import { runSectorBrief } from '@/lib/radar/sectorBrief';
import { withPolicy } from '@/lib/platform/routePolicy';

export const runtime = 'nodejs';
export const maxDuration = 300;

async function handlePOST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  ensureThesisHandlersRegistered();
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) return NextResponse.json({ error: originCheck.reason }, { status: 403 });

  const { id } = await context.params;
  const cleanId = (id ?? '').trim();
  if (!cleanId || cleanId.length > 180) return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  if (cleanId === TOYS_REFERENCE_CASE_ID) return NextResponse.json({ error: 'The reference case is read-only.' }, { status: 400 });

  const principal = await resolvePrincipal(req);
  try { assertRole(principal, 'analyst'); } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'FORBIDDEN' }, { status: 403 });
  }

  let body: { brief?: unknown; mandate?: unknown } = {};
  try {
    const raw = await req.text();
    if (raw.trim()) {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad');
      body = parsed as typeof body;
    }
  } catch { return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 }); }

  const brief = typeof body.brief === 'string' ? body.brief.slice(0, 9000) : '';
  const mandate = typeof body.mandate === 'string' ? body.mandate.slice(0, 600) : undefined;

  try {
    const thesis = await getOrgThesis(principal, cleanId);
    if (!thesis) return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
    const sectorBrief = await runSectorBrief({ industry: thesis.industry, geography: thesis.geography, brief, mandate });
    await saveOrgThesis(principal, { ...thesis, sectorBrief, updatedAt: new Date().toISOString() });
    return NextResponse.json({ ok: true, thesisId: cleanId, sectorBrief }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Research failed.';
    const code = /^(RESEARCH_[A-Z_]+):/.exec(message)?.[1] ?? 'RESEARCH_FAILED';
    return NextResponse.json({ error: message.replace(/^RESEARCH_[A-Z_]+:\s*/, ''), code }, { status: code === 'RESEARCH_NOT_CONFIGURED' ? 503 : 500 });
  }
}

export const POST = withPolicy('POST /api/theses/[id]/research-brief', 'ai', handlePOST);
