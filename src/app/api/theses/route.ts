import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  cloneReferenceCaseToOrg,
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  listOrgTheses,
  type GenerateThesisInput,
} from '@/lib/radar/thesisGenerator';
import { getToysReferenceCaseSummary } from '@/lib/radar/toysReferenceCase';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  const orgTheses = await listOrgTheses(principal);

  const summaries = orgTheses.map((t) => ({
    id: t.id,
    slug: t.slug,
    title: t.title,
    subtitle: t.subtitle,
    preparedDate: t.preparedDate,
    version: t.version,
    provenance: t.provenance,
    isReferenceCase: false,
    readOnlyReference: false,
    industry: t.industry,
    geography: t.geography,
    researchMode: t.researchMode ?? 'deep_research',
    investabilityVerdict: t.investabilityVerdict ?? 'investable_conditional',
    convictionLevel: t.executiveSummary.convictionLevel,
    companiesCount: t.companies.length,
    somBaseRevenue: t.marketSizing.scenarios[1].somBrandNetRevenue,
    expectedMoic: t.ventureReturns.expectedMoic,
    currencySymbol: t.rubric.fundParameters.currencySymbol,
    unitLabel: t.rubric.fundParameters.unitLabel,
    updatedAt: t.updatedAt,
  }));

  return NextResponse.json({
    orgId: principal.orgId,
    orgName: principal.orgName,
    authenticated: principal.authenticated,
    orgTheses: summaries,
    referenceCases: [getToysReferenceCaseSummary()],
  });
}

export async function POST(req: NextRequest) {
  ensureThesisHandlersRegistered();
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot generate or clone theses.' },
      { status: 403 }
    );
  }

  let body: {
    action?: 'generate' | 'clone_reference';
    customTitle?: string;
  } & Partial<GenerateThesisInput>;

  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    if (body.action === 'clone_reference') {
      const cloned = await cloneReferenceCaseToOrg(principal, body.customTitle);
      return NextResponse.json({ thesis: cloned, cloned: true }, { status: 201 });
    }

    const industry = (body.industry ?? '').trim();
    if (!industry) {
      return NextResponse.json(
        { error: 'industry is required to generate an autonomous investment thesis.' },
        { status: 400 }
      );
    }

    const result = await generateAutonomousThesis(principal, {
      industry,
      subSector: body.subSector,
      geography: body.geography,
      businessModelArchetype: body.businessModelArchetype,
      currency: body.currency,
      researchMode: body.researchMode,
      fundParameters: body.fundParameters,
      fundDna: body.fundDna,
      rubric: body.rubric,
      targetUrls: body.targetUrls,
      rssFeedUrls: body.rssFeedUrls,
      seedCompaniesCsv: body.seedCompaniesCsv,
      seedCompaniesJson: body.seedCompaniesJson,
      userAssumptions: body.userAssumptions,
      explicitScenarioAssumptions: body.explicitScenarioAssumptions,
      enableLivePublicDiscovery: body.enableLivePublicDiscovery,
      primaryContextNotes: body.primaryContextNotes,
      disableLiveLlm: body.disableLiveLlm,
      seed: body.seed,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create thesis.' },
      { status: 400 }
    );
  }
}
