// Project Ascension V4 — Adversarial Thesis Assassination Engine API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  applyMandateAndDevilsAdvocateVerdictGate,
  buildDevilsAdvocateReviewV5,
  runThesisAssassination,
  type AssassinationChallengeV4,
} from '@/lib/radar/assassinationEngine';
import { compileEvidenceToModel } from '@/lib/radar/evidenceModelCompiler';
import { getActiveFundDnaMandate } from '@/lib/radar/fundDnaStore';
import { evaluateMandateAlignmentV5 } from '@/lib/radar/mandateAlignmentV5';
import { buildDynamicResearchPlan, normalizeResearchModeV4 } from '@/lib/radar/researchEngineV4';
import { createDefaultFundParameters } from '@/lib/radar/rubricStudio';
import { classifyIndustryVerticalV4 } from '@/lib/radar/sourceRouterV4';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type {
  ResearchModeV4,
  UserModelInputOverrideV4,
} from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Cross-origin request rejected.' },
      { status: 403 }
    );
  }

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
      const msComputable =
        thesis.marketSizing.input.baseMarketRetailValue > 0 &&
        (thesis.v4CompiledModel?.sectionReadiness.marketSizing.computable ?? true);
      const ueComputable =
        thesis.unitEconomics.input.netOrderValue > 0 &&
        thesis.unitEconomics.input.grossMarginPct > 0 &&
        (thesis.v4CompiledModel?.sectionReadiness.unitEconomics.computable ?? true);

      const rawReport = await runThesisAssassination({
        industry: thesis.industry,
        geography: thesis.geography,
        researchMode: mode,
        priorConviction: body.priorConviction ?? thesis.executiveSummary.convictionLevel,
        researchPlan: thesis.v4ResearchPlan,
        compiledModel: thesis.v4CompiledModel,
        marketSizing: msComputable ? thesis.marketSizing : null,
        unitEconomics: ueComputable ? thesis.unitEconomics : null,
        ventureReturns: thesis.ventureReturns,
        fundParameters: thesis.rubric.fundParameters,
        retrievedSources: thesis.v4ResearchExecution?.deduplication.canonicalItems ?? [],
        explicitRiskFlags: body.explicitRiskFlags,
        enableLiveCounterSearch: body.enableLiveCounterSearch ?? false,
        disableLiveLlm: body.disableLiveLlm ?? true,
        principal,
        entityScopeId: thesis.id,
      });

      const vertical =
        thesis.v4ResearchPlan?.vertical ??
        thesis.v5ResearchDepth?.vertical ??
        classifyIndustryVerticalV4(thesis.industry, thesis.subSector);
      const activeMandate = thesis.v5MandateAlignment
        ? null
        : await getActiveFundDnaMandate(principal).catch(() => null);
      const mandateAlignment =
        thesis.v5MandateAlignment ??
        evaluateMandateAlignmentV5({
          industry: thesis.industry,
          geography: thesis.geography,
          vertical,
          archetype: thesis.businessModelArchetype,
          fundParameters: thesis.rubric.fundParameters,
          fundDnaMandate: activeMandate,
          rubric: thesis.rubric,
          unitEconomics: ueComputable ? thesis.unitEconomics : null,
          ventureReturns: thesis.ventureReturns,
          companies: thesis.companies,
        });

      const devilsAdvocate = buildDevilsAdvocateReviewV5({
        industry: thesis.industry,
        geography: thesis.geography,
        researchMode: mode,
        priorConviction: body.priorConviction ?? thesis.executiveSummary.convictionLevel,
        researchPlan: thesis.v4ResearchPlan,
        compiledModel: thesis.v4CompiledModel,
        marketSizing: msComputable ? thesis.marketSizing : null,
        unitEconomics: ueComputable ? thesis.unitEconomics : null,
        ventureReturns: thesis.ventureReturns,
        fundParameters: thesis.rubric.fundParameters,
        retrievedSources: thesis.v4ResearchExecution?.deduplication.canonicalItems ?? [],
        explicitRiskFlags: body.explicitRiskFlags,
        assassination: rawReport,
        voiPlan: thesis.v4InformationValue,
        companies: thesis.companies,
        mandateAlignment,
      });

      // Enforce canonical Mandate + Devil's Advocate Verdict Gate on every thesis assassination run
      const { effectiveAssassination } = applyMandateAndDevilsAdvocateVerdictGate({
        assassination: rawReport,
        mandateAlignment,
        devilsAdvocate,
      });

      return NextResponse.json({
        thesisId: thesis.id,
        assassination: effectiveAssassination,
        mandateAlignment,
        devilsAdvocate,
      });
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

export const POST = withPolicy('POST /api/assassinate', 'ai', handlePOST);
