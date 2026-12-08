import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import { listOrgBacktests, runAndPersistBacktest } from '@/lib/radar/backtestEngine';
import { createDefaultRubric, getOrgRubric } from '@/lib/radar/rubricStudio';
import type { HistoricalCohortCompany, InvestmentRubric } from '@/lib/radar/v3Types';
import type { BacktestV4Extensions } from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const runs = await listOrgBacktests(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    backtests: runs,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot execute backtests.' },
      { status: 403 }
    );
  }

  let body: {
    name?: string;
    asOfDate?: string;
    rubricId?: string;
    rubric?: InvestmentRubric;
    cohort?: HistoricalCohortCompany[];
    topKValues?: number[];
  } & BacktestV4Extensions;
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body.asOfDate) {
    return NextResponse.json({ error: 'asOfDate (YYYY-MM-DD) is required for point-in-time backtesting.' }, { status: 400 });
  }
  if (!Array.isArray(body.cohort) || body.cohort.length === 0) {
    return NextResponse.json(
      { error: 'cohort (array of user-supplied historical companies with dated signals) is required.' },
      { status: 400 }
    );
  }

  try {
    const rubric =
      body.rubric ??
      (body.rubricId ? await getOrgRubric(principal, body.rubricId) : null) ??
      createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email });

    const result = await runAndPersistBacktest(principal, {
      name: body.name || `Historical Backtest as of ${body.asOfDate}`,
      asOfDate: body.asOfDate,
      rubric,
      cohort: body.cohort,
      topKValues: body.topKValues,
      historicalTheses: body.historicalTheses,
      pastRubrics: body.pastRubrics,
      historicalDecisions: body.historicalDecisions,
      dealPipeline: body.dealPipeline,
      knownOutcomes: body.knownOutcomes,
    });
    return NextResponse.json({ backtest: result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Backtest execution failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/backtest', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/backtest', 'write', handlePOST);
