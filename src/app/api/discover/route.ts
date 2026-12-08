import { NextResponse } from 'next/server';
import { DEFAULT_MANDATE, STARTER_CANDIDATES } from '@/lib/radar/presets';
import { runDiscoveryPipeline } from '@/lib/radar/engine';
import type {
  LlmConfig,
  PipelineStatus,
  SourcingMandate,
  StartupCandidateInput,
} from '@/lib/radar/types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

interface DiscoverRequestBody {
  mandate?: Partial<SourcingMandate>;
  candidates?: StartupCandidateInput[];
  pipelineStatuses?: Record<string, PipelineStatus>;
  enableLiveHarvest?: boolean;
  llmConfig?: LlmConfig;
}

async function handlePOST(request: Request) {
  try {
    const body = (await request.json()) as DiscoverRequestBody;
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Request body must be a JSON object.' },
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

    const candidates: StartupCandidateInput[] = Array.isArray(body.candidates)
      ? body.candidates
      : [];

    if (candidates.length > 100) {
      return NextResponse.json(
        { error: 'Maximum 100 candidates supported per discovery run.' },
        { status: 400 }
      );
    }

    const result = await runDiscoveryPipeline({
      mandate,
      candidates,
      pipelineStatuses: body.pipelineStatuses ?? {},
      enableLiveHarvest: Boolean(body.enableLiveHarvest),
      llmConfig: body.llmConfig,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Discovery pipeline error.';
    return NextResponse.json(
      { error: 'Failed to execute ThesisRadar discovery pipeline.', details: message },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/discover', 'ai', handlePOST);
