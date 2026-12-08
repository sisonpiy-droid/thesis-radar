// Project Ascension V4 — Value-of-Information (VOI) Diligence Prioritization API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { compileEvidenceToModel } from '@/lib/radar/evidenceModelCompiler';
import { computeInformationValuePlan } from '@/lib/radar/informationValueEngine';
import { buildDynamicResearchPlan, normalizeResearchModeV4 } from '@/lib/radar/researchEngineV4';
import { createDefaultFundParameters } from '@/lib/radar/rubricStudio';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ResearchModeV4, UserModelInputOverrideV4 } from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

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
    thesisId?: string;
    industry?: string;
    geography?: string;
    researchMode?: ResearchModeV4;
    userAssumptions?: UserModelInputOverrideV4[];
  };

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    if (body.thesisId) {
      const thesis = await getOrgThesis(principal, body.thesisId);
      if (!thesis) {
        return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
      }
      const plan = computeInformationValuePlan({
        industry: thesis.industry,
        geography: thesis.geography,
        compiledModel: thesis.v4CompiledModel,
        scoringReport: thesis.v4Scoring,
        assassinationReport: thesis.v4Assassination,
        researchPlan: thesis.v4ResearchPlan,
      });
      return NextResponse.json({ thesisId: thesis.id, informationValue: plan });
    }

    const industry = (body.industry || '').trim();
    if (!industry) {
      return NextResponse.json(
        { error: 'Either thesisId or industry is required to compute VOI diligence priorities.' },
        { status: 400 }
      );
    }
    const geography = (body.geography || 'India').trim();
    const researchPlan = buildDynamicResearchPlan({
      industry,
      geography,
      researchMode: normalizeResearchModeV4(body.researchMode),
    });
    const fp = createDefaultFundParameters({
      currency: /\bindia\b/i.test(geography) ? 'INR_CR' : 'USD_M',
      geographyFocus: geography,
    });
    const compiled = compileEvidenceToModel({
      archetype: researchPlan.archetype,
      geography,
      fundParameters: fp,
      userAssumptions: body.userAssumptions,
    });

    const informationValue = computeInformationValuePlan({
      industry,
      geography,
      researchPlan,
      compiledModel: compiled.bundle,
    });

    return NextResponse.json({ informationValue });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'VOI computation failed.' },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/info-value', 'write', handlePOST);
