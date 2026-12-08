import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import {
  createControlPlaneRun,
  listControlPlaneRuns,
  type CustomStepSpec,
} from '@/lib/platform/controlPlane';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import type { AgentRunRecord, LoopType, RunTrigger } from '@/lib/platform/types';
import { ensureThesisHandlersRegistered } from '@/lib/radar/thesisGenerator';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

const DEFAULT_RUNS_PAGE = 25;
const MAX_RUNS_PAGE = 50;
const MAX_STRING = 600;
const MAX_ARRAY = 30;

/** Truncates oversized strings/arrays/depth so one list response cannot reach megabytes. */
function boundDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…[truncated]` : value;
  if (value === null || typeof value !== 'object') return value;
  if (depth >= 6) return '[truncated]';
  if (Array.isArray(value)) return value.slice(0, MAX_ARRAY).map((v) => boundDeep(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = boundDeep(v, depth + 1);
  return out;
}

async function handleGET(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  const stateParam = req.nextUrl.searchParams.get('state') as AgentRunRecord['state'] | null;
  const loopParam = req.nextUrl.searchParams.get('loopType') as LoopType | null;
  const rawLimit = Number(req.nextUrl.searchParams.get('limit'));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), MAX_RUNS_PAGE) : DEFAULT_RUNS_PAGE;
  const data = await listControlPlaneRuns(principal, {
    state: stateParam || undefined,
    loopType: loopParam || undefined,
    limit,
  });
  // Bound the response: run records can carry multi-hundred-KB step outputs.
  return NextResponse.json({ ...data, runs: data.runs.map((r) => boundDeep(r) as typeof r), limit });
}

async function handlePOST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unauthorized' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  let body: {
    workflowType?: string;
    loopType?: LoopType;
    trigger?: RunTrigger;
    objective?: string;
    entityId?: string;
    restrictedRoomId?: string;
    idempotencyKey?: string;
    approvalRequired?: boolean;
    approvalReason?: string;
    inputRefs?: Record<string, unknown>;
    customSteps?: CustomStepSpec[];
    queueOnly?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const res = await createControlPlaneRun(principal, {
      workflowType: body.workflowType || 'bounded_agent_workflow',
      loopType: body.loopType || 'A_research',
      trigger: body.trigger || 'manual',
      objective: body.objective || '',
      entityId: body.entityId,
      restrictedRoomId: body.restrictedRoomId,
      idempotencyKey: body.idempotencyKey,
      approvalRequired: body.approvalRequired,
      approvalReason: body.approvalReason,
      inputRefs: body.inputRefs,
      customSteps: body.customSteps,
      queueOnly: body.queueOnly,
    });
    return NextResponse.json(res, { status: res.deduplicated ? 200 : 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create run.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/control-plane/runs', 'member-read', handleGET);

export const POST = withPolicy('POST /api/control-plane/runs', 'write', handlePOST);
