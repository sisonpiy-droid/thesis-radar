import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { loadAgentRunForPrincipal } from '@/lib/platform/controlPlane';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { getGatewayUsageSnapshot } from '@/lib/platform/modelGateway';
import {
  checkRateLimit,
  extractClientKey,
  logStructuredEvent,
} from '@/lib/platform/rateLimit';
import { hasRoleAtLeast, insertSingleAuditLogRow } from '@/lib/platform/store';
import {
  cloneReferenceCaseToOrg,
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  listOrgTheses,
  resumeAutonomousThesis,
  type GenerateThesisInput,
} from '@/lib/radar/thesisGenerator';
import { getToysReferenceCaseSummary } from '@/lib/radar/toysReferenceCase';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

const DEFAULT_THESIS_POST_MAX_REQUESTS = 20;
const DEFAULT_THESIS_POST_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

function resolveThesisPostRateLimitConfig(): { maxRequests: number; windowMs: number } {
  const envMax = Number(process.env.THESIS_RATE_LIMIT_MAX);
  const envWindow = Number(process.env.THESIS_RATE_LIMIT_WINDOW_MS);
  return {
    maxRequests:
      Number.isFinite(envMax) && envMax >= 1
        ? Math.floor(envMax)
        : DEFAULT_THESIS_POST_MAX_REQUESTS,
    windowMs:
      Number.isFinite(envWindow) && envWindow >= 100
        ? Math.floor(envWindow)
        : DEFAULT_THESIS_POST_WINDOW_MS,
  };
}

async function handleGET(req: NextRequest) {
  const startedAt = Date.now();
  try {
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
      mandateFitScore: t.v5MandateAlignment?.overallFitScore,
      qualityScore: t.v5QualityAudit?.overallQualityScore,
      qualityReadiness: t.v5QualityAudit?.readinessStatus,
      createdBy: t.createdBy,
      createdByName: t.createdByName,
      lastEditedBy: t.lastEditedBy,
      lastEditedByName: t.lastEditedByName,
      decisionStage: t.decisionStage,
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
  } catch (err) {
    const durationMs = Math.max(1, Date.now() - startedAt);
    const message = err instanceof Error ? err.message : 'Failed to list theses.';
    logStructuredEvent('error', 'theses.list_failed', {
      durationMs,
      error: message,
    });
    return NextResponse.json(
      {
        error: message,
        code: 'THESES_LIST_FAILED',
        recoverable: true,
        durationMs,
      },
      { status: 500 }
    );
  }
}

async function handlePOST(req: NextRequest) {
  const startedAt = Date.now();
  let requestedIndustry = '';
  let resolvedOrgId = 'unknown';

  try {
    ensureThesisHandlersRegistered();
    const principal = await resolvePrincipal(req);
    resolvedOrgId = principal.orgId;

    if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
      return NextResponse.json(
        { error: 'FORBIDDEN: Viewer role cannot generate or clone theses.', code: 'FORBIDDEN' },
        { status: 403 }
      );
    }

    // Serverless-safe sliding-window rate limiting (default: 20 POST requests / 5 min per client key)
    const clientKey = extractClientKey(req, principal.orgId);
    const rlConfig = resolveThesisPostRateLimitConfig();
    const rateCheck = checkRateLimit(`theses:post:${clientKey}`, rlConfig);

    if (!rateCheck.allowed) {
      const windowMinutes = Math.max(1, Math.round(rlConfig.windowMs / 60_000));
      logStructuredEvent('warn', 'theses.rate_limited', {
        durationMs: Math.max(1, Date.now() - startedAt),
        clientKey,
        orgId: principal.orgId,
        limit: rateCheck.limit,
        retryAfterSec: rateCheck.retryAfterSec,
      });
      return NextResponse.json(
        {
          error: `Rate limit exceeded (${rateCheck.limit} requests per ${windowMinutes} min window). Please retry in ${rateCheck.retryAfterSec} seconds.`,
          code: 'RATE_LIMITED',
          retryAfterSec: rateCheck.retryAfterSec,
          resetAt: new Date(rateCheck.resetAtMs).toISOString(),
          recoverable: true,
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateCheck.retryAfterSec),
            'X-RateLimit-Limit': String(rateCheck.limit),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': String(Math.ceil(rateCheck.resetAtMs / 1000)),
          },
        }
      );
    }

    const rateHeaders = {
      'X-RateLimit-Limit': String(rateCheck.limit),
      'X-RateLimit-Remaining': String(rateCheck.remaining),
      'X-RateLimit-Reset': String(Math.ceil(rateCheck.resetAtMs / 1000)),
    };

    let body: {
      action?: 'generate' | 'clone_reference';
      customTitle?: string;
      resumeRunId?: string;
    } & Partial<GenerateThesisInput>;

    try {
      body = (await req.json()) as typeof body;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.', code: 'INVALID_JSON', recoverable: true },
        { status: 400, headers: rateHeaders }
      );
    }

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Request payload must be a JSON object.', code: 'INVALID_PAYLOAD', recoverable: true },
        { status: 400, headers: rateHeaders }
      );
    }

    if (body.action === 'clone_reference') {
      const cloned = await cloneReferenceCaseToOrg(principal, body.customTitle);
      const durationMs = Math.max(1, Date.now() - startedAt);
      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'thesis.cloned_reference',
        resourceType: 'thesis_document',
        resourceId: cloned.id,
        details: { title: cloned.title, durable: storageDurability.durable },
      }).catch(() => {});
      logStructuredEvent('info', 'theses.cloned_reference', {
        durationMs,
        industry: cloned.industry,
        verdict: cloned.investabilityVerdict ?? 'investable_conditional',
        gatewayMode: getGatewayUsageSnapshot().gatewayMode,
        thesisId: cloned.id,
        orgId: principal.orgId,
      });
      return NextResponse.json(
        { thesis: cloned, cloned: true, storageDurability },
        {
          status: 201,
          headers: { ...rateHeaders, 'X-Storage-Durability': storageDurability.writeIntegrityMode },
        }
      );
    }

    const resumeRunId = typeof body.resumeRunId === 'string' ? body.resumeRunId.trim() : '';
    if (resumeRunId) {
      const existingRun = await loadAgentRunForPrincipal(principal, resumeRunId);
      if (!existingRun) {
        return NextResponse.json(
          {
            error: 'Research run not found or access denied.',
            code: 'RUN_NOT_FOUND',
            recoverable: false,
          },
          { status: 404, headers: rateHeaders }
        );
      }

      const result = await resumeAutonomousThesis(principal, resumeRunId, {
        deadlineAtMs: Date.now() + 46_000,
      });

      const resolvedIndustry = result.thesis.industry || 'unknown';
      requestedIndustry = resolvedIndustry;
      const durationMs = Math.max(1, Date.now() - startedAt);
      const verdict = result.thesis.investabilityVerdict ?? 'investable_conditional';
      const gatewayMode =
        result.thesis.v5Telemetry?.gatewayMode ?? getGatewayUsageSnapshot().gatewayMode;

      logStructuredEvent('info', 'theses.resumed', {
        durationMs,
        industry: resolvedIndustry,
        geography: result.thesis.geography,
        researchMode: result.thesis.researchMode ?? 'deep_research',
        verdict,
        mandateFitScore: result.thesis.v5MandateAlignment?.overallFitScore ?? null,
        gatewayMode,
        runId: result.runId,
        thesisId: result.thesis.id,
        orgId: principal.orgId,
      });

      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'thesis.generated',
        resourceType: 'thesis_document',
        resourceId: result.thesis.id,
        details: {
          industry: resolvedIndustry,
          geography: result.thesis.geography,
          runId: result.runId,
          resumed: true,
          durable: storageDurability.durable,
        },
      }).catch(() => {});

      return NextResponse.json(
        { ...result, storageDurability },
        {
          status: 201,
          headers: { ...rateHeaders, 'X-Storage-Durability': storageDurability.writeIntegrityMode },
        }
      );
    }

    const industry = (body.industry ?? '').trim();
    requestedIndustry = industry;
    if (!industry) {
      return NextResponse.json(
        {
          error: 'industry is required to generate an autonomous investment thesis.',
          code: 'INDUSTRY_REQUIRED',
          recoverable: true,
        },
        { status: 400, headers: rateHeaders }
      );
    }

    const result = await generateAutonomousThesis(
      principal,
      {
        industry,
        subSector: body.subSector,
        geography: body.geography,
        businessModelArchetype: body.businessModelArchetype,
        currency: body.currency,
        researchMode: body.researchMode,
        fundParameters: body.fundParameters,
        fundDna: body.fundDna,
        fundDnaMandate: body.fundDnaMandate,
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
      },
      { deadlineAtMs: Date.now() + 46_000 }
    );

    const durationMs = Math.max(1, Date.now() - startedAt);
    const verdict = result.thesis.investabilityVerdict ?? 'investable_conditional';
    const gatewayMode =
      result.thesis.v5Telemetry?.gatewayMode ?? getGatewayUsageSnapshot().gatewayMode;

    logStructuredEvent('info', 'theses.generated', {
      durationMs,
      industry,
      geography: result.thesis.geography,
      researchMode: result.thesis.researchMode ?? 'deep_research',
      verdict,
      mandateFitScore: result.thesis.v5MandateAlignment?.overallFitScore ?? null,
      gatewayMode,
      runId: result.runId,
      thesisId: result.thesis.id,
      orgId: principal.orgId,
    });

    const storageDurability = getStorageDurabilityMeta();
    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'thesis.generated',
      resourceType: 'thesis_document',
      resourceId: result.thesis.id,
      details: { industry, geography: result.thesis.geography, runId: result.runId, durable: storageDurability.durable },
    }).catch(() => {});

    return NextResponse.json(
      { ...result, storageDurability },
      {
        status: 201,
        headers: { ...rateHeaders, 'X-Storage-Durability': storageDurability.writeIntegrityMode },
      }
    );
  } catch (err) {
    const durationMs = Math.max(1, Date.now() - startedAt);
    const message = err instanceof Error ? err.message : 'Failed to create thesis.';
    const gatewayMode = getGatewayUsageSnapshot().gatewayMode;

    logStructuredEvent('error', 'theses.generation_failed', {
      durationMs,
      industry: requestedIndustry || 'unknown',
      verdict: 'error',
      gatewayMode,
      orgId: resolvedOrgId,
      error: message,
    });

    const isRunNotFound = /^RUN_NOT_FOUND:/i.test(message);
    const isClientError =
      /required|INVALID_|validation/i.test(message) && !/DATABASE_NOT_CONFIGURED/i.test(message);
    const status = isRunNotFound
      ? 404
      : /DATABASE_NOT_CONFIGURED/i.test(message)
        ? 503
        : isClientError
          ? 400
          : 500;

    return NextResponse.json(
      {
        error: message,
        code: isRunNotFound
          ? 'RUN_NOT_FOUND'
          : /DATABASE_NOT_CONFIGURED/i.test(message)
            ? 'DATABASE_NOT_CONFIGURED'
            : isClientError
              ? 'INVALID_REQUEST'
              : 'THESIS_GENERATION_FAILED',
        recoverable: !isRunNotFound,
        durationMs,
      },
      { status }
    );
  }
}

export const GET = withPolicy('GET /api/theses', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/theses', 'ai', handlePOST);
