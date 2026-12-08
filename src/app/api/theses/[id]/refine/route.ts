import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { hasRoleAtLeast, insertSingleAuditLogRow } from '@/lib/platform/store';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';
import {
  inferRefineMode,
  isRefinableSection,
  REFINABLE_SECTIONS,
  refineThesisSection,
  type RefineThesisSectionRequest,
} from '@/lib/radar/thesisRefiner';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handlePOST(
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
    const storageDurability = getStorageDurabilityMeta();
    if (effectiveMode === 'regenerate') {
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'thesis.section_regenerated',
        resourceType: 'thesis_document',
        resourceId: id,
        details: {
          section: result.section,
          version: result.thesis?.version,
          durable: storageDurability.durable,
        },
      }).catch(() => {});
    }
    return NextResponse.json(
      { ...result, storageDurability },
      {
        status: 200,
        headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode },
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to refine thesis section.';
    const status =
      msg.includes('READ_ONLY_REFERENCE') || msg.includes('VERSION_CONFLICT')
        ? 409
        : msg.includes('THESIS_NOT_FOUND')
          ? 404
          : msg.includes('FORBIDDEN')
            ? 403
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

export const POST = withPolicy('POST /api/theses/[id]/refine', 'ai-ask', handlePOST);
