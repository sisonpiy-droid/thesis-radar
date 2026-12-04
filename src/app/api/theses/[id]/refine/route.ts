import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';
import {
  inferRefineMode,
  isRefinableSection,
  REFINABLE_SECTIONS,
  refineThesisSection,
  type RefineThesisSectionRequest,
} from '@/lib/radar/thesisRefiner';

export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const principal = await resolvePrincipal(req);

  let body: RefineThesisSectionRequest;
  try {
    body = (await req.json()) as RefineThesisSectionRequest;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (body.section !== undefined && !isRefinableSection(body.section)) {
    return NextResponse.json(
      {
        error: `INVALID_SECTION: "${String(body.section)}" is not valid. Allowed sections: ${REFINABLE_SECTIONS.join(', ')}.`,
      },
      { status: 400 }
    );
  }

  const effectiveMode = inferRefineMode(body);
  if (
    effectiveMode === 'regenerate' &&
    principal.authenticated &&
    !hasRoleAtLeast(principal.role, 'analyst')
  ) {
    return NextResponse.json(
      {
        error:
          'FORBIDDEN: Viewer role cannot regenerate or mutate thesis sections. Read-only follow-up Q&A (mode: "ask") is permitted.',
      },
      { status: 403 }
    );
  }

  try {
    const result = await refineThesisSection(principal, id, body);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to refine thesis section.';
    const status = msg.includes('READ_ONLY_REFERENCE')
      ? 409
      : msg.includes('THESIS_NOT_FOUND')
        ? 404
        : msg.includes('FORBIDDEN')
          ? 403
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
