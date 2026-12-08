import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { compareTheses } from '@/lib/radar/thesisCompare';
import { ensureThesisHandlersRegistered, getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ThesisDocument } from '@/lib/radar/v3Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handlePOST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);

  let body: { thesisIds?: unknown };
  try {
    body = (await req.json()) as { thesisIds?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!Array.isArray(body.thesisIds)) {
    return NextResponse.json(
      { error: 'thesisIds must be an array of 2 to 4 thesis identifiers.' },
      { status: 400 }
    );
  }

  const uniqueIds = Array.from(
    new Set(
      body.thesisIds
        .filter((id): id is string => typeof id === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length > 0)
    )
  );

  if (uniqueIds.length < 2) {
    return NextResponse.json(
      { error: 'At least 2 distinct thesisIds are required for side-by-side comparison.' },
      { status: 400 }
    );
  }

  if (uniqueIds.length > 4) {
    return NextResponse.json(
      { error: 'At most 4 theses can be compared side-by-side in a single request.' },
      { status: 400 }
    );
  }

  const loaded: ThesisDocument[] = [];
  const missingOrUnauthorizedIds: string[] = [];

  for (const id of uniqueIds) {
    const doc = await getOrgThesis(principal, id);
    if (doc) {
      loaded.push(doc);
    } else {
      missingOrUnauthorizedIds.push(id);
    }
  }

  if (loaded.length < 2) {
    return NextResponse.json(
      {
        error:
          'At least 2 accessible theses are required for comparison (some requested thesisIds were not found or belong to another organisation).',
        foundCount: loaded.length,
        missingOrUnauthorizedIds,
      },
      { status: 400 }
    );
  }

  try {
    const comparison = compareTheses(loaded);
    return NextResponse.json(
      {
        comparison,
        missingOrUnauthorizedIds,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to compare theses.' },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/theses/compare', 'write', handlePOST);
