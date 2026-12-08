// Investment Intelligence Dashboard — Single Read-Only Aggregation Endpoint
// Enforces org-level multi-tenant and restricted_room_id isolation via resolvePrincipal(req).

import { NextRequest, NextResponse } from 'next/server';
import {
  getDashboardIntelligence,
  parseDashboardTimeRange,
} from '@/lib/modules/dashboardIntelligence';
import { resolvePrincipal } from '@/lib/platform/auth';

export const runtime = 'nodejs';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

export async function GET(req: NextRequest) {
  try {
    const principal = await resolvePrincipal(req);
    const searchParams =
      req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);

    const range = parseDashboardTimeRange(searchParams?.get('range'));
    const rawThesisId = searchParams?.get('thesisId');
    const thesisId = rawThesisId && rawThesisId.trim().length > 0 ? rawThesisId.trim() : null;

    const data = await getDashboardIntelligence(principal, { range, thesisId });
    return NextResponse.json(data, {
      status: 200,
      headers: PRIVATE_NO_STORE_HEADERS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load dashboard intelligence.';
    return NextResponse.json(
      { error: message },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
