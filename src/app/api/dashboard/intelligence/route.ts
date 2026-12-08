// Investment Intelligence Dashboard — Single Read-Only Aggregation Endpoint
// Enforces org-level multi-tenant and restricted_room_id isolation via resolvePrincipal(req).

import { NextRequest, NextResponse } from 'next/server';
import {
  getDashboardIntelligence,
  parseDashboardTimeRange,
} from '@/lib/modules/dashboardIntelligence';
import { resolvePrincipal } from '@/lib/platform/auth';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

const PRIVATE_NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store',
};

async function handleGET(req: NextRequest) {
  try {
    const principal = await resolvePrincipal(req);
    const searchParams =
      req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);

    const range = parseDashboardTimeRange(searchParams?.get('range'));
    const rawThesisId = searchParams?.get('thesisId');
    const thesisId = rawThesisId && rawThesisId.trim().length > 0 ? rawThesisId.trim() : null;
    const rawRefresh = searchParams?.get('refresh')?.trim().toLowerCase();
    const forceRefresh = rawRefresh === '1' || rawRefresh === 'true';

    const t0 = performance.now();
    const data = await getDashboardIntelligence(principal, {
      range,
      thesisId,
      forceRefresh,
    });
    const computeMs =
      typeof data.telemetry?.computeMs === 'number' && Number.isFinite(data.telemetry.computeMs)
        ? data.telemetry.computeMs
        : Math.max(0, Math.round((performance.now() - t0) * 10) / 10);

    return NextResponse.json(data, {
      status: 200,
      headers: {
        ...PRIVATE_NO_STORE_HEADERS,
        'Server-Timing': `dash;dur=${computeMs}`,
      },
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

export const GET = withPolicy('GET /api/dashboard/intelligence', 'demo-read', handleGET);
