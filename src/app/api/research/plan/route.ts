// Project Ascension V4 — Dynamic Research Planner & Research Engine 2.0 API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { compileEvidenceToModel } from '@/lib/radar/evidenceModelCompiler';
import { getActiveFundDnaMandate } from '@/lib/radar/fundDnaStore';
import {
  buildDynamicResearchPlan,
  executeResearchLoopV4,
  normalizeResearchModeV4,
  RESEARCH_MODE_BUDGETS_V4,
} from '@/lib/radar/researchEngineV4';
import { createDefaultFundParameters } from '@/lib/radar/rubricStudio';
import {
  routeSourcesForIndustry,
  SOURCE_CATEGORIES_V4,
} from '@/lib/radar/sourceRouterV4';
import type { ResearchModeV4, UserModelInputOverrideV4 } from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const previewIndustry = url.searchParams.get('industry')?.trim();
  const previewGeo = url.searchParams.get('geography')?.trim() || 'India';
  const previewMode = normalizeResearchModeV4(url.searchParams.get('mode') || undefined);
  const categoriesList = Object.values(SOURCE_CATEGORIES_V4);

  return NextResponse.json({
    orgId: principal.orgId,
    researchModes: RESEARCH_MODE_BUDGETS_V4,
    sourceCategoriesCount: categoriesList.length,
    sourceCategories: categoriesList,
    previewRouting: previewIndustry
      ? routeSourcesForIndustry(previewIndustry, previewGeo)
      : undefined,
    previewPlan: previewIndustry
      ? buildDynamicResearchPlan({
          industry: previewIndustry,
          geography: previewGeo,
          researchMode: previewMode,
        })
      : undefined,
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  let body: {
    industry?: string;
    subSector?: string;
    geography?: string;
    researchMode?: ResearchModeV4;
    execute?: boolean;
    enableLiveNetwork?: boolean;
    targetUrls?: string[];
    rssFeedUrls?: string[];
    primaryContextNotes?: string;
    currency?: 'INR' | 'USD';
    userAssumptions?: UserModelInputOverrideV4[];
    explicitScenarioAssumptions?: UserModelInputOverrideV4[];
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const industry = (body.industry || '').trim();
  if (!industry) {
    return NextResponse.json({ error: 'industry is required.' }, { status: 400 });
  }

  try {
    const mode = normalizeResearchModeV4(body.researchMode);
    const activeFundDna = await getActiveFundDnaMandate(principal);
    const plan = buildDynamicResearchPlan({
      industry,
      subSector: body.subSector,
      geography: body.geography || 'India',
      researchMode: mode,
      fundDna: activeFundDna,
    });

    if (!body.execute) {
      return NextResponse.json({ plan });
    }

    const currency =
      body.currency ?? (/\bindia\b/i.test(plan.geography) ? 'INR' : 'USD');

    const execution = await executeResearchLoopV4({
      plan,
      principal,
      enableLiveNetwork: body.enableLiveNetwork !== false,
      targetUrls: body.targetUrls,
      rssFeedUrls: body.rssFeedUrls,
      primaryContextNotes: body.primaryContextNotes,
      currency,
    });

    const fp = createDefaultFundParameters({
      currency: currency === 'INR' ? 'INR_CR' : 'USD_M',
      geographyFocus: plan.geography,
    });

    const compiled = compileEvidenceToModel({
      archetype: plan.archetype,
      geography: plan.geography,
      fundParameters: fp,
      observations: execution.observations,
      userAssumptions: body.userAssumptions,
      explicitScenarioAssumptions: body.explicitScenarioAssumptions,
    });

    return NextResponse.json({
      plan,
      execution,
      compiledModel: compiled.bundle,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Research planning/execution failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/research/plan', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/research/plan', 'ai', handlePOST);
