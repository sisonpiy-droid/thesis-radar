import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { claimAndExecutePendingRuns } from '@/lib/platform/controlPlane';
import { isAuthorizedSchedulerRequest } from '@/lib/platform/crypto';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

/**
 * Durable Background Job Worker Tick Endpoint.
 * Claims queued runs or expired-lease runs from PostgreSQL/SQLite and advances them from their persisted checkpoint.
 */
async function handlePOST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const isCron = isAuthorizedSchedulerRequest(req);
  const principal = await resolvePrincipal(req);
  if (!isCron) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Unauthorized' },
        { status: principal.authenticated ? 403 : 401 }
      );
    }
  }

  const workerId = `api_worker_${process.pid}_${Date.now().toString(36)}`;
  // Scope tenant-triggered ticks strictly to principal.orgId; only authenticated scheduler cron ticks scan all orgs
  const result = await claimAndExecutePendingRuns(
    workerId,
    5,
    isCron ? undefined : principal.orgId
  );
  return NextResponse.json({ workerId, ...result });
}

async function handleGET(req: NextRequest) {
  ensureThesisHandlersRegistered();
  if (!isAuthorizedSchedulerRequest(req)) {
    return NextResponse.json(
      { error: 'UNAUTHORIZED: Scheduler bearer token required for GET worker ticks.' },
      { status: 401 }
    );
  }
  const workerId = `cron_worker_${process.pid}_${Date.now().toString(36)}`;
  const result = await claimAndExecutePendingRuns(workerId, 5);
  return NextResponse.json({ workerId, ...result });
}

export const POST = withPolicy('POST /api/worker/tick', 'write', handlePOST);

export const GET = withPolicy('GET /api/worker/tick', 'write', handleGET);
