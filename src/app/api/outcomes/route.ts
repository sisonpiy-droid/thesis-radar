import { NextRequest, NextResponse } from 'next/server';
import { APP_PLATFORM_CONFIG } from '@/lib/platform/appConfig';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  buildMonthlyImpactReportMarkdown,
  listOutcomesForOrg,
  recordOutcomeAndFeedback,
} from '@/lib/platform/outcomes';
import { hasRoleAtLeast } from '@/lib/platform/store';
import type { MetricBasis } from '@/lib/platform/types';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const { outcomes, summary } = await listOutcomesForOrg(principal);
  const wantReport = req.nextUrl.searchParams.get('format') === 'markdown';
  if (wantReport) {
    const markdown = buildMonthlyImpactReportMarkdown(
      principal.orgName,
      APP_PLATFORM_CONFIG.appName,
      outcomes,
      summary
    );
    return new NextResponse(markdown, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="${APP_PLATFORM_CONFIG.appSlug}-monthly-impact.md"`,
      },
    });
  }
  return NextResponse.json({ outcomes, summary });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot record outcomes.' },
      { status: 403 }
    );
  }
  let body: {
    runId?: string;
    entityId?: string;
    category?: string;
    metricBasis?: MetricBasis;
    recommendationAccepted?: boolean;
    reworkRequired?: boolean;
    baselineMinutes?: number;
    actualMinutes?: number;
    expectedOutcome?: string;
    actualOutcome?: string;
    userCorrection?: string;
    suggestedImprovement?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const outcome = await recordOutcomeAndFeedback(principal, {
      runId: body.runId,
      entityId: body.entityId,
      category: body.category || 'workflow-outcome',
      metricBasis: body.metricBasis || 'user_reported',
      recommendationAccepted: body.recommendationAccepted,
      reworkRequired: body.reworkRequired,
      baselineMinutes: body.baselineMinutes,
      actualMinutes: body.actualMinutes,
      expectedOutcome: body.expectedOutcome || '',
      actualOutcome: body.actualOutcome || '',
      userCorrection: body.userCorrection,
      suggestedImprovement: body.suggestedImprovement,
    });
    const { summary } = await listOutcomesForOrg(principal);
    return NextResponse.json({ outcome, summary }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to log outcome.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/outcomes', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/outcomes', 'write', handlePOST);
