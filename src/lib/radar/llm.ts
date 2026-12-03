import {
  VERIFIED_GEMINI_DIRECT_MODELS,
  callGeminiDirect,
  getGeminiDirectApiKeys,
  isGeminiDirectConfigured,
} from '@/lib/platform/geminiDirect';
import {
  VERIFIED_GOOGLE_MODELS,
  callGoogleViaOpenRouter,
  getOpenRouterApiKey,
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
  return getGeminiDirectApiKeys()[0] || getOpenRouterApiKey() || undefined;
}

/**
 * Resolves effective LLM configuration in priority order:
 * (1) Per-request BYOK key, (2) GEMINI_API_KEY env var, (3) OPENROUTER_API_KEY env var, (4) local engine fallback.
 */
export function resolveLlmConfig(input?: LlmConfig): ResolvedLlmConfig {
  const provider: LlmProvider =
    input?.provider ?? (isGeminiDirectConfigured() || getOpenRouterApiKey() ? 'gemini' : 'local');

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

  const inlineKey = input?.apiKey?.trim() || undefined;
  const envKey = getEnvApiKey(provider);
  const apiKey = inlineKey ?? envKey;

  if (!apiKey) {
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
    return `${provider} rejected the API key (HTTP ${status}). Verify your key or stay in Local Signal Engine mode.`;
  }
  if (status === 429) {
    return `${provider} rate limit exceeded (HTTP 429). Retry shortly or use Local Signal Engine fallback.`;
  }
  if (status === 404) {
    return `Configured model was not found on ${provider} (HTTP 404).`;
  }
  if (status >= 500) {
    return `${provider} upstream service error (HTTP ${status}).`;
  }
  return `${provider} returned HTTP ${status}.`;
}

async function callProviderRaw(
  resolved: ResolvedLlmConfig,
  prompt: string,
  timeoutMs = 8000
): Promise<{ ok: boolean; text?: string; error?: string }> {
  if (resolved.provider === 'openai' || resolved.provider === 'anthropic') {
    return {
      ok: false,
      error: 'POLICY_BLOCKED: Only Google models ("google/...") via OpenRouter are permitted.',
    };
  }
  if (!resolved.isLive || !resolved.apiKey) {
    return { ok: false, error: 'Neither GEMINI_API_KEY nor OPENROUTER_API_KEY is configured.' };
  }

  const useDirectGemini =
    isGeminiDirectConfigured() ||
    resolved.apiKey.startsWith('AIza') ||
    resolved.apiKey.startsWith('AQ.');

  if (useDirectGemini) {
    const direct = await callGeminiDirect({
      apiKey: resolved.apiKey.startsWith('sk-or-') ? undefined : resolved.apiKey,
      model: VERIFIED_GEMINI_DIRECT_MODELS.default,
      systemPrompt:
        'You are a concise VC sourcing analyst. Never use buzzwords like synergy, disruptive, or loved what you are building. Cite signal IDs like [S1], [S2].',
      userPrompt: prompt,
      temperature: 0.2,
      maxTokens: 320,
      timeoutMs,
    });
    if (direct.ok && direct.text) {
      return { ok: true, text: direct.text };
    }
    if (!getOpenRouterApiKey()) {
      return { ok: false, error: direct.error || mapProviderHttpError('gemini', direct.httpStatus ?? 503) };
    }
  }

  const res = await callGoogleViaOpenRouter({
    apiKey: resolved.apiKey,
    model: resolved.model,
    systemPrompt:
      'You are a concise VC sourcing analyst. Never use buzzwords like synergy, disruptive, or loved what you are building. Cite signal IDs like [S1], [S2].',
    userPrompt: prompt,
    temperature: 0.2,
    maxTokens: 280,
    timeoutMs,
  });

  if (!res.ok || !res.text) {
    return {
      ok: false,
      error: res.error || mapProviderHttpError('gemini', res.httpStatus ?? 503),
    };
  }
  return { ok: true, text: res.text };
}

/**
 * Tests connectivity for Gemini, OpenAI, Anthropic, or Local Signal Engine.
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

  const resolved = resolveLlmConfig(config);
  if (!resolved.isLive) {
    return {
      ok: false,
      provider,
      model: requestedModel,
      mode: 'local-signal-engine',
      latencyMs: Math.max(1, Date.now() - startedAt),
      message: `No API key supplied for ${provider}. Paste a BYOK key or switch to Local Signal Engine.`,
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
    model: resolved.model,
    mode: 'live-llm',
    latencyMs,
    message: `Connected to ${resolved.provider} (${resolved.model}) in ${latencyMs}ms.`,
  };
}

/**
 * Optional live LLM synthesis with strict graceful fallback to local mode.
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
      providerUsed: `${resolved.provider}:${resolved.model} (fallback->local)`,
      mode: 'local-signal-engine',
      tokensEstimate: 0,
      costUsd: 0,
      fallbackReason: res.error ?? 'Provider call failed; fell back to local synthesis.',
    };
  }

  const tokensEstimate = Math.max(40, Math.round((prompt.length + res.text.length) / 4));
  const ratePer1k =
    resolved.provider === 'gemini'
      ? 0.00035
      : resolved.provider === 'openai'
        ? 0.0006
        : 0.0012;

  return {
    ok: true,
    text: res.text,
    providerUsed: `${resolved.provider}:${resolved.model}`,
    mode: 'live-llm',
    tokensEstimate,
    costUsd: Number(((tokensEstimate / 1000) * ratePer1k).toFixed(6)),
  };
}
