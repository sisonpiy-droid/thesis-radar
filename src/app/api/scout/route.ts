import { NextResponse } from 'next/server';
import { DEFAULT_MANDATE } from '@/lib/radar/presets';
import { harvestLiveSignals } from '@/lib/radar/harvester';
import { buildCandidateFromScout, runDiscoveryPipeline } from '@/lib/radar/engine';
import type { LlmConfig, SourcingMandate, SourcingStage } from '@/lib/radar/types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

interface ScoutRequestBody {
  companyName?: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector?: string;
  pitchDescription?: string;
  stage?: SourcingStage;
  geography?: string;
  founderSummary?: string;
  priorCompanies?: string[];
  mandate?: Partial<SourcingMandate>;
  llmConfig?: LlmConfig;
}

async function handlePOST(request: Request) {
  try {
    const body = (await request.json()) as ScoutRequestBody;
    const companyName = body?.companyName?.trim();
    if (!companyName) {
      return NextResponse.json(
        { error: 'companyName is required to run a live scout.' },
        { status: 400 }
      );
    }

    const mandate: SourcingMandate = {
      ...DEFAULT_MANDATE,
      ...(body.mandate ?? {}),
      positiveKeywords: Array.isArray(body.mandate?.positiveKeywords)
        ? body.mandate.positiveKeywords
        : DEFAULT_MANDATE.positiveKeywords,
      antiThesisExclusions: Array.isArray(body.mandate?.antiThesisExclusions)
        ? body.mandate.antiThesisExclusions
        : DEFAULT_MANDATE.antiThesisExclusions,
    };

    // Execute live multi-source harvest (GitHub API + SSRF-checked website HTML)
    const harvest = await harvestLiveSignals({
      companyName,
      websiteUrl: body.websiteUrl?.trim() || undefined,
      githubRepo: body.githubRepo?.trim() || undefined,
      timeoutMs: 4000,
    });

    const candidate = buildCandidateFromScout({
      companyName,
      websiteUrl: body.websiteUrl?.trim() || undefined,
      githubRepo: body.githubRepo?.trim() || undefined,
      sector: body.sector?.trim() || undefined,
      pitchDescription: body.pitchDescription?.trim() || undefined,
      stage: body.stage,
      geography: body.geography?.trim() || undefined,
      founderSummary: body.founderSummary?.trim() || undefined,
      priorCompanies: Array.isArray(body.priorCompanies) ? body.priorCompanies : undefined,
      harvest,
    });

    const runResult = await runDiscoveryPipeline({
      mandate,
      candidates: [candidate],
      enableLiveHarvest: false,
      preHarvested: { [candidate.id]: harvest },
      llmConfig: body.llmConfig,
    });

    const dossier = runResult.rankedDossiers[0];

    return NextResponse.json(
      {
        candidate,
        dossier,
        harvest,
        runMeta: {
          runId: runResult.runId,
          traceId: runResult.traceId,
          totalLatencyMs: runResult.totalLatencyMs,
          mode: runResult.mode,
          providerUsed: runResult.providerUsed,
        },
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Live scout failed.';
    return NextResponse.json(
      { error: 'Failed to scout startup target.', details: message },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/scout', 'ai', handlePOST);
