import { NextResponse } from 'next/server';
import { testModelConnectivity } from '@/lib/radar/llm';
import type { LlmConfig, LlmProvider } from '@/lib/radar/types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

interface TestModelBody {
  provider?: LlmProvider;
  apiKey?: string;
  model?: string;
  llmConfig?: LlmConfig;
}

const VALID_PROVIDERS = new Set<LlmProvider>(['local', 'gemini', 'openai', 'anthropic']);

async function handlePOST(request: Request) {
  try {
    const body = (await request.json()) as TestModelBody;
    const cfg: LlmConfig = body.llmConfig ?? {
      provider: body.provider ?? 'local',
      apiKey: body.apiKey,
      model: body.model,
    };

    if (!VALID_PROVIDERS.has(cfg.provider)) {
      return NextResponse.json(
        {
          ok: false,
          message: `Unsupported LLM provider "${String(cfg.provider)}". Use local, gemini, openai, or anthropic.`,
        },
        { status: 400 }
      );
    }

    const result = await testModelConnectivity(cfg);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON payload.';
    return NextResponse.json(
      { ok: false, message },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/test-model', 'ai', handlePOST);
