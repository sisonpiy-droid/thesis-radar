// Project Ascension V4 — Adversarial Thesis Assassination Engine API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import {
  runThesisAssassination,
  type AssassinationChallengeV4,
} from '@/lib/radar/assassinationEngine';
import { compileEvidenceToModel } from '@/lib/radar/evidenceModelCompiler';
import { buildDynamicResearchPlan, normalizeResearchModeV4 } from '@/lib/radar/researchEngineV4';
import { createDefaultFundParameters } from '@/lib/radar/rubricStudio';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type {
  ResearchModeV4,
  UserModelInputOverrideV4,
} from '@/lib/radar/v4Types';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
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
    priorConviction?: string;
    userAssumptions?: UserModelInputOverrideV4[];
    explicitRiskFlags?: Array<{
      pillar: AssassinationChallengeV4['pillar'];
      claim: string;
      counterEvidenceSummary: string;
      source: string;
      severity: AssassinationChallengeV4['severity'];
    }>;
    enableLiveCounterSearch?: boolean;
    disableLiveLlm?: boolean;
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
      const mode = normalizeResearchModeV4(body.researchMode ?? thesis.researchMode);
      const report = await runThesisAssassination({
        industry: thesis.industry,
        geography: thesis.geography,
        researchMode: mode,
        priorConviction: body.priorConviction ?? thesis.executiveSummary.convictionLevel,
        researchPlan: thesis.v4ResearchPlan,
        compiledModel: thesis.v4CompiledModel,
        marketSizing: thesis.v4CompiledModel?.sectionReadiness.marketSizing.computable
          ? thesis.marketSizing
          : null,
        unitEconomics: thesis.v4CompiledModel?.sectionReadiness.unitEconomics.computable
          ? thesis.unitEconomics
          : null,
        ventureReturns: thesis.ventureReturns,
        fundParameters: thesis.rubric.fundParameters,
        retrievedSources: thesis.v4ResearchExecution?.deduplication.canonicalItems ?? [],
        explicitRiskFlags: body.explicitRiskFlags,
        enableLiveCounterSearch: body.enableLiveCounterSearch ?? false,
        disableLiveLlm: body.disableLiveLlm ?? true,
        principal,
        entityScopeId: thesis.id,
      });
      return NextResponse.json({ thesisId: thesis.id, assassination: report });
    }

    const industry = (body.industry || '').trim();
    if (!industry) {
      return NextResponse.json(
        { error: 'Either thesisId or industry is required to run Thesis Assassination.' },
        { status: 400 }
      );
    }
    const geography = (body.geography || 'India').trim();
    const mode = normalizeResearchModeV4(body.researchMode);
    const plan = buildDynamicResearchPlan({ industry, geography, researchMode: mode });
    const fp = createDefaultFundParameters({
      currency: /\bindia\b/i.test(geography) ? 'INR_CR' : 'USD_M',
      geographyFocus: geography,
    });
    const compiled = compileEvidenceToModel({
      archetype: plan.archetype,
      geography,
      fundParameters: fp,
      userAssumptions: body.userAssumptions,
    });

    const report = await runThesisAssassination({
      industry,
      geography,
      researchMode: mode,
      priorConviction: body.priorConviction,
      researchPlan: plan,
      compiledModel: compiled.bundle,
      marketSizing: compiled.marketSizingModel,
      unitEconomics: compiled.unitEconomicsModel,
      ventureReturns: compiled.ventureReturnsModel,
      fundParameters: fp,
      explicitRiskFlags: body.explicitRiskFlags,
      enableLiveCounterSearch: body.enableLiveCounterSearch ?? false,
      disableLiveLlm: body.disableLiveLlm ?? true,
      principal,
    });

    return NextResponse.json({ assassination: report, compiledModel: compiled.bundle });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Thesis assassination failed.' },
      { status: 400 }
    );
  }
}
