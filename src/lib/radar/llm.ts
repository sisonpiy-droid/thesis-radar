// ThesisRadar Sourcing LLM Adapter — Strictly Google-Only via OpenRouter (DEC-001)
// Enforces:
//   - Only Google models ("google/*") routed via OpenRouter (OPENROUTER_API_KEY)
//   - Provider routing pinned to ["google-vertex", "google-ai-studio"] with allow_fallbacks: false
//   - Zero direct Google AI Studio / Vertex AI, OpenAI, or Anthropic calls
//   - Transparent deterministic fallback when OPENROUTER_API_KEY is absent

import {
  VERIFIED_GOOGLE_MODELS,
  callGoogleViaOpenRouter,
  estimateGoogleModelCostUsd,
  getOpenRouterApiKey,
  isAllowedGoogleModel,
  normalizeGoogleModelId,
} from '@/lib/platform/openrouter';
import type { LlmConfig, LlmProvider } from './types';

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  local: 'local-signal-engine-v1',
  gemini: VERIFIED_GOOGLE_MODELS.default,
  openai: VERIFIED_GOOGLE_MODELS.default,
  anthropic: VERIFIED_GOOGLE_MODELS.default,
};

export interface ResolvedLlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey?: string;
  isLive: boolean;
}

export interface ModelConnectivityResult {
  ok: boolean;
  provider: LlmProvider;
  model: string;
  mode: 'live-llm' | 'local-signal-engine';
  latencyMs: number;
  message: string;
}

export interface LlmSynthesisResult {
  ok: boolean;
  text?: string;
  providerUsed: string;
  mode: 'live-llm' | 'local-signal-engine';
  tokensEstimate: number;
  costUsd: number;
  fallbackReason?: string;
}

function getEnvApiKey(provider: LlmProvider): string | undefined {
  if (provider === 'local') return undefined;
  return getOpenRouterApiKey() || undefined;
}

/**
 * Resolves effective LLM configuration strictly via OpenRouter (Google-only):
 * (1) Explicit per-request OpenRouter BYOK key, (2) OPENROUTER_API_KEY env var, (3) deterministic local engine.
 */
export function resolveLlmConfig(input?: LlmConfig): ResolvedLlmConfig {
  const provider: LlmProvider =
    input?.provider ?? (getOpenRouterApiKey() ? 'gemini' : 'local');

  if (provider === 'local') {
    return {
      provider: 'local',
      model: DEFAULT_MODELS.local,
      isLive: false,
    };
  }

  if (provider === 'openai' || provider === 'anthropic') {
    return {
      provider,
      model: input?.model?.trim() || DEFAULT_MODELS[provider],
      isLive: false,
    };
  }

  let model: string = VERIFIED_GOOGLE_MODELS.default;
  try {
    model = normalizeGoogleModelId(input?.model, 'default');
  } catch {
    model = input?.model?.trim() || VERIFIED_GOOGLE_MODELS.default;
  }

  const rawInline = input?.apiKey?.trim() || undefined;
  // Reject direct Google AI Studio keys — OpenRouter is the sole gateway
  const inlineKey = rawInline && !rawInline.startsWith('AIza') ? rawInline : undefined;
  const envKey = getEnvApiKey(provider);
  const apiKey = inlineKey ?? envKey;

  if (!apiKey || !isAllowedGoogleModel(model)) {
    return {
      provider: 'local',
      model: DEFAULT_MODELS.local,
      isLive: false,
    };
  }

  return {
    provider: 'gemini',
    model,
    apiKey,
    isLive: true,
  };
}

function mapProviderHttpError(provider: LlmProvider, status: number): string {
  if (status === 401 || status === 403) {
    return `OpenRouter (${provider}) rejected OPENROUTER_API_KEY (HTTP ${status}). Verify key or stay in Local Signal Engine mode.`;
  }
  if (status === 429) {
    return `OpenRouter (${provider}) rate limit exceeded (HTTP 429). Retry shortly or use Local Signal Engine fallback.`;
  }
  if (status === 404) {
    return `Configured Google model was not found on OpenRouter (HTTP 404).`;
  }
  if (status >= 500) {
    return `OpenRouter Google upstream error (HTTP ${status}).`;
  }
  return `OpenRouter returned HTTP ${status}.`;
}

async function callProviderRaw(
  resolved: ResolvedLlmConfig,
  prompt: string,
  timeoutMs = 8000
): Promise<{
  ok: boolean;
  text?: string;
  modelUsed?: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  estimatedCostUsd?: number;
  error?: string;
}> {
  if (resolved.provider === 'openai' || resolved.provider === 'anthropic') {
    return {
      ok: false,
      error: 'POLICY_BLOCKED: Only Google models ("google/...") via OpenRouter are permitted.',
    };
  }
  if (!resolved.isLive || !resolved.apiKey) {
    return { ok: false, error: 'OPENROUTER_API_KEY is not configured.' };
  }

  const res = await callGoogleViaOpenRouter({
    apiKey: resolved.apiKey,
    model: resolved.model,
    tier: 'default',
    systemPrompt:
      'You are a concise VC sourcing analyst. Never use buzzwords like synergy, disruptive, or loved what you are building. Cite signal IDs like [S1], [S2]. Never invent metrics.',
    userPrompt: prompt,
    temperature: 0.15,
    maxTokens: 280,
    timeoutMs,
  });

  if (!res.ok || !res.text) {
    return {
      ok: false,
      error: res.error || mapProviderHttpError('gemini', res.httpStatus ?? 503),
    };
  }
  return {
    ok: true,
    text: res.text,
    modelUsed: res.modelUsed,
    promptTokens: res.usage?.promptTokens,
    completionTokens: res.usage?.completionTokens,
    totalTokens: res.usage?.totalTokens,
    estimatedCostUsd: res.estimatedCostUsd,
  };
}

/**
 * Tests connectivity strictly for Google models via OpenRouter or Local Signal Engine.
 */
export async function testModelConnectivity(
  config: LlmConfig
): Promise<ModelConnectivityResult> {
  const startedAt = Date.now();
  const provider: LlmProvider = config?.provider ?? 'local';
  const requestedModel = config?.model?.trim() || DEFAULT_MODELS[provider];

  if (provider === 'local') {
    return {
      ok: true,
      provider: 'local',
      model: DEFAULT_MODELS.local,
      mode: 'local-signal-engine',
      latencyMs: Math.max(1, Date.now() - startedAt),
      message: 'Local 7-Node ThesisRadar Signal Engine active (zero API key required).',
    };
  }

  if (provider === 'openai' || provider === 'anthropic') {
    return {
      ok: false,
      provider,
      model: requestedModel,
      mode: 'local-signal-engine',
      latencyMs: Math.max(1, Date.now() - startedAt),
      message:
        'POLICY_BLOCKED: Only Google models ("google/...") routed via OpenRouter (OPENROUTER_API_KEY) are permitted.',
    };
  }

  if (config?.apiKey?.trim().startsWith('AIza')) {
    return {
      ok: false,
      provider,
      model: requestedModel,
      mode: 'local-signal-engine',
      latencyMs: Math.max(1, Date.now() - startedAt),
      message:
        'POLICY_BLOCKED: Direct Google AI Studio keys are disabled. Provide an OpenRouter API key (OPENROUTER_API_KEY) or use Local Signal Engine.',
    };
  }

  const resolved = resolveLlmConfig(config);
  if (!resolved.isLive) {
    return {
      ok: false,
      provider,
      model: requestedModel,
      mode: 'local-signal-engine',
      latencyMs: Math.max(1, Date.now() - startedAt),
      message:
        'OPENROUTER_API_KEY is not configured. Supply an OpenRouter key (Google-only Vertex/AI Studio pinned) or switch to Local Signal Engine.',
    };
  }

  const ping = await callProviderRaw(resolved, 'Reply with exactly: READY', 8000);
  const latencyMs = Math.max(1, Date.now() - startedAt);

  if (!ping.ok) {
    return {
      ok: false,
      provider: resolved.provider,
      model: resolved.model,
      mode: 'local-signal-engine',
      latencyMs,
      message: `${ping.error} Automatic fallback to Local Signal Engine remains available.`,
    };
  }

  return {
    ok: true,
    provider: resolved.provider,
    model: ping.modelUsed || resolved.model,
    mode: 'live-llm',
    latencyMs,
    message: `Connected via OpenRouter Google-Only (${ping.modelUsed || resolved.model}) in ${latencyMs}ms.`,
  };
}

/**
 * Optional live LLM synthesis strictly via OpenRouter Google-only with deterministic local fallback.
 */
export async function generateLlmSynthesis(
  config: LlmConfig | undefined,
  prompt: string,
  timeoutMs = 7000
): Promise<LlmSynthesisResult> {
  const resolved = resolveLlmConfig(config);
  if (!resolved.isLive) {
    return {
      ok: false,
      providerUsed: DEFAULT_MODELS.local,
      mode: 'local-signal-engine',
      tokensEstimate: 0,
      costUsd: 0,
      fallbackReason: 'Running deterministic local signal engine.',
    };
  }

  const res = await callProviderRaw(resolved, prompt, timeoutMs);
  if (!res.ok || !res.text) {
    return {
      ok: false,
      providerUsed: `openrouter:${resolved.model} (fallback->local)`,
      mode: 'local-signal-engine',
      tokensEstimate: 0,
      costUsd: 0,
      fallbackReason: res.error ?? 'OpenRouter Google call failed; fell back to local synthesis.',
    };
  }

  const modelUsed = res.modelUsed || resolved.model;
  const promptTokens = res.promptTokens ?? Math.max(20, Math.round(prompt.length / 4));
  const completionTokens = res.completionTokens ?? Math.max(20, Math.round(res.text.length / 4));
  const totalTokens = res.totalTokens ?? promptTokens + completionTokens;
  const costUsd =
    res.estimatedCostUsd ?? estimateGoogleModelCostUsd(modelUsed, promptTokens, completionTokens);

  return {
    ok: true,
    text: res.text,
    providerUsed: `openrouter:${modelUsed}`,
    mode: 'live-llm',
    tokensEstimate: totalTokens,
    costUsd: Number(costUsd.toFixed(6)),
  };
}
