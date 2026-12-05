// Project Ascension — Google-Only OpenRouter Gateway Client
// Enforces:
// 1. OpenRouter base URL only (https://openrouter.ai/api/v1/chat/completions)
// 2. Google models ONLY (model IDs strictly starting with "google/")
// 3. Google infrastructure pinning:
//    provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }
// 4. API key read strictly from process.env.OPENROUTER_API_KEY (or explicit runtime BYOK) — never hardcoded or logged.

export const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const OPENROUTER_CHAT_URL = `${OPENROUTER_BASE_URL}/chat/completions`;
export const OPENROUTER_MODELS_URL = `${OPENROUTER_BASE_URL}/models`;

export const GOOGLE_PROVIDER_ROUTING = {
  only: ['google-vertex', 'google-ai-studio'] as const,
  allow_fallbacks: false as const,
};

/** Verified live against GET https://openrouter.ai/api/v1/models on 2026-12-02 */
export const VERIFIED_GOOGLE_MODELS = {
  default: 'google/gemini-3.7-flash',
  newestFlash: 'google/gemini-3.8-flash',
  reasoning: 'google/gemini-3.1-pro-preview',
  fastLite: 'google/gemini-3.5-flash-lite',
  freeTest: 'google/gemma-4-31b-it:free',
  imageDefault: 'google/gemini-3.1-flash-image',
  imagePro: 'google/gemini-3-pro-image',
} as const;

export type VerifiedGoogleModelId =
  (typeof VERIFIED_GOOGLE_MODELS)[keyof typeof VERIFIED_GOOGLE_MODELS];

export interface GoogleModelPricingTier {
  tier: 'free' | 'flash-lite' | 'flash' | 'pro';
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

/**
 * Transparent per-model USD pricing table (per 1M tokens) based on published
 * Google Gemini Flash-Lite / Flash / Pro tiers routed through OpenRouter.
 */
export const GOOGLE_MODEL_PRICING_PER_MILLION_USD: Record<string, GoogleModelPricingTier> = {
  [VERIFIED_GOOGLE_MODELS.fastLite]: {
    tier: 'flash-lite',
    inputPerMillionUsd: 0.1,
    outputPerMillionUsd: 0.4,
  },
  [VERIFIED_GOOGLE_MODELS.default]: {
    tier: 'flash',
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
  },
  [VERIFIED_GOOGLE_MODELS.newestFlash]: {
    tier: 'flash',
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
  },
  [VERIFIED_GOOGLE_MODELS.reasoning]: {
    tier: 'pro',
    inputPerMillionUsd: 1.25,
    outputPerMillionUsd: 10.0,
  },
  [VERIFIED_GOOGLE_MODELS.freeTest]: {
    tier: 'free',
    inputPerMillionUsd: 0,
    outputPerMillionUsd: 0,
  },
  [VERIFIED_GOOGLE_MODELS.imageDefault]: {
    tier: 'flash',
    inputPerMillionUsd: 0.3,
    outputPerMillionUsd: 2.5,
  },
  [VERIFIED_GOOGLE_MODELS.imagePro]: {
    tier: 'pro',
    inputPerMillionUsd: 1.25,
    outputPerMillionUsd: 10.0,
  },
};

export function isAllowedGoogleModel(modelId: string): boolean {
  const clean = modelId.trim();
  return clean.startsWith('google/') && clean.length > 'google/'.length;
}

export function normalizeGoogleModelId(
  requestedModel?: string,
  tier: 'fast' | 'default' | 'reasoning' = 'default'
): string {
  const clean = requestedModel?.trim() || '';
  if (!clean) {
    if (tier === 'fast') return VERIFIED_GOOGLE_MODELS.fastLite;
    if (tier === 'reasoning') return VERIFIED_GOOGLE_MODELS.reasoning;
    return VERIFIED_GOOGLE_MODELS.default;
  }
  if (isAllowedGoogleModel(clean)) return clean;

  // Map legacy bare Gemini identifiers onto verified OpenRouter google/* IDs
  const lower = clean.toLowerCase();
  if (lower.startsWith('gemini') || lower.startsWith('gemma')) {
    if (lower.includes('pro')) return VERIFIED_GOOGLE_MODELS.reasoning;
    if (lower.includes('lite')) return VERIFIED_GOOGLE_MODELS.fastLite;
    return VERIFIED_GOOGLE_MODELS.default;
  }

  throw new Error(
    `POLICY_BLOCKED: Only Google models ("google/...") via OpenRouter are permitted. Rejected model "${clean}".`
  );
}

export function getGoogleModelPricingTier(modelId: string): GoogleModelPricingTier {
  const normalized = normalizeGoogleModelId(modelId);
  const exact = GOOGLE_MODEL_PRICING_PER_MILLION_USD[normalized];
  if (exact) return exact;

  const lower = normalized.toLowerCase();
  if (lower.endsWith(':free')) {
    return { tier: 'free', inputPerMillionUsd: 0, outputPerMillionUsd: 0 };
  }
  if (lower.includes('flash-lite') || lower.includes('lite')) {
    return { tier: 'flash-lite', inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 };
  }
  if (lower.includes('pro')) {
    return { tier: 'pro', inputPerMillionUsd: 1.25, outputPerMillionUsd: 10.0 };
  }
  return { tier: 'flash', inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5 };
}

/**
 * Estimates transparent USD cost for a verified Google model given real prompt and completion token counts.
 */
export function estimateGoogleModelCostUsd(
  modelId: string,
  promptTokens: number,
  completionTokens: number
): number {
  const pricing = getGoogleModelPricingTier(modelId);
  const safePrompt = Number.isFinite(promptTokens) && promptTokens > 0 ? promptTokens : 0;
  const safeCompletion =
    Number.isFinite(completionTokens) && completionTokens > 0 ? completionTokens : 0;
  if (safePrompt === 0 && safeCompletion === 0) return 0;

  const usd =
    (safePrompt / 1_000_000) * pricing.inputPerMillionUsd +
    (safeCompletion / 1_000_000) * pricing.outputPerMillionUsd;
  return Number(usd.toFixed(8));
}

export function getOpenRouterApiKey(explicitKey?: string): string {
  const fromArg = explicitKey?.trim();
  if (fromArg) {
    // Reject direct Google AI Studio keys — OpenRouter is the sole gateway
    if (fromArg.startsWith('AIza')) return '';
    return fromArg;
  }
  return process.env.OPENROUTER_API_KEY?.trim() || '';
}

export function isOpenRouterConfigured(): boolean {
  return getOpenRouterApiKey().length > 0;
}

export interface OpenRouterChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterPayload {
  model: string;
  provider: {
    only: ['google-vertex', 'google-ai-studio'];
    allow_fallbacks: false;
  };
  messages: OpenRouterChatMessage[];
  temperature: number;
  max_tokens: number;
  response_format?: { type: 'json_object' };
}

export function buildGoogleOpenRouterPayload(params: {
  model?: string;
  tier?: 'fast' | 'default' | 'reasoning';
  messages: OpenRouterChatMessage[];
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
}): OpenRouterPayload {
  const model = normalizeGoogleModelId(params.model, params.tier ?? 'default');
  if (!isAllowedGoogleModel(model)) {
    throw new Error(`POLICY_BLOCKED: Model "${model}" must start with "google/".`);
  }
  const payload: OpenRouterPayload = {
    model,
    provider: {
      only: ['google-vertex', 'google-ai-studio'],
      allow_fallbacks: false,
    },
    messages: params.messages,
    temperature: params.temperature ?? 0.15,
    max_tokens: params.maxTokens ?? 900,
  };
  if (params.jsonMode) {
    payload.response_format = { type: 'json_object' };
  }
  return payload;
}

export interface OpenRouterCallResult {
  ok: boolean;
  text?: string;
  modelUsed: string;
  providerServed?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  estimatedCostUsd?: number;
  latencyMs: number;
  httpStatus?: number;
  error?: string;
}

export interface OpenRouterUsageEvent {
  ok: boolean;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
}

type OpenRouterUsageListener = (event: OpenRouterUsageEvent) => void;
const usageListeners = new Set<OpenRouterUsageListener>();

export function subscribeOpenRouterUsage(listener: OpenRouterUsageListener): () => void {
  usageListeners.add(listener);
  return () => {
    usageListeners.delete(listener);
  };
}

function emitOpenRouterUsage(event: OpenRouterUsageEvent): void {
  for (const listener of usageListeners) {
    try {
      listener(event);
    } catch {
      // Telemetry listeners must never disrupt live inference
    }
  }
}

function mapOpenRouterHttpError(status: number, detail: string): string {
  if (status === 401 || status === 403) {
    return `OpenRouter authentication failed (HTTP ${status}). Verify OPENROUTER_API_KEY.`;
  }
  if (status === 429) {
    return `OpenRouter rate limit reached (HTTP 429). Retry shortly or use deterministic fallback.`;
  }
  if (status >= 500) {
    return `OpenRouter upstream provider error (HTTP ${status}).`;
  }
  const safeDetail = detail ? ` (${detail.slice(0, 140)})` : '';
  return `OpenRouter HTTP ${status}${safeDetail}`;
}

export async function callGoogleViaOpenRouter(params: {
  apiKey?: string;
  model?: string;
  tier?: 'fast' | 'default' | 'reasoning';
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}): Promise<OpenRouterCallResult> {
  const started = Date.now();
  let modelUsed: string;
  try {
    modelUsed = normalizeGoogleModelId(params.model, params.tier ?? 'default');
  } catch (err) {
    return {
      ok: false,
      modelUsed: params.model || VERIFIED_GOOGLE_MODELS.default,
      latencyMs: Math.max(1, Date.now() - started),
      error: err instanceof Error ? err.message : 'Invalid model identifier.',
    };
  }

  if (params.apiKey?.trim().startsWith('AIza')) {
    return {
      ok: false,
      modelUsed,
      latencyMs: Math.max(1, Date.now() - started),
      error:
        'POLICY_BLOCKED: Direct Google AI Studio keys are not accepted. Configure OPENROUTER_API_KEY instead.',
    };
  }

  const apiKey = getOpenRouterApiKey(params.apiKey);
  if (!apiKey) {
    return {
      ok: false,
      modelUsed,
      latencyMs: Math.max(1, Date.now() - started),
      error: 'OPENROUTER_API_KEY is not configured in environment.',
    };
  }

  const messages: OpenRouterChatMessage[] = [];
  if (params.systemPrompt?.trim()) {
    messages.push({ role: 'system', content: params.systemPrompt.trim() });
  }
  messages.push({ role: 'user', content: params.userPrompt });

  const payload = buildGoogleOpenRouterPayload({
    model: modelUsed,
    tier: params.tier,
    messages,
    temperature: params.temperature,
    maxTokens: params.maxTokens,
    jsonMode: params.jsonMode,
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 15_000);

  try {
    const res = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': 'ThesisRadar Institutional VC Intelligence',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const latencyMs = Math.max(1, Date.now() - started);
    if (!res.ok) {
      let detail = '';
      try {
        const errJson = (await res.json()) as { error?: { message?: string } };
        detail = errJson.error?.message || '';
      } catch {
        // Ignore body parse failure
      }
      emitOpenRouterUsage({
        ok: false,
        modelUsed,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
      });
      return {
        ok: false,
        modelUsed,
        latencyMs,
        httpStatus: res.status,
        error: mapOpenRouterHttpError(res.status, detail),
      };
    }

    const body = (await res.json()) as {
      model?: string;
      provider?: string;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = body.choices?.[0]?.message?.content?.trim() || '';
    if (!text) {
      emitOpenRouterUsage({
        ok: false,
        modelUsed,
        promptTokens: 0,
        completionTokens: 0,
        estimatedCostUsd: 0,
      });
      return {
        ok: false,
        modelUsed,
        latencyMs,
        error: 'OpenRouter returned empty completion text.',
      };
    }

    const resolvedModel =
      body.model && isAllowedGoogleModel(body.model) ? body.model : modelUsed;

    const usage =
      typeof body.usage?.prompt_tokens === 'number' && typeof body.usage?.completion_tokens === 'number'
        ? {
            promptTokens: Math.max(0, body.usage.prompt_tokens),
            completionTokens: Math.max(0, body.usage.completion_tokens),
            totalTokens: Math.max(
              0,
              body.usage.total_tokens ?? body.usage.prompt_tokens + body.usage.completion_tokens
            ),
          }
        : undefined;

    const estimatedCostUsd = usage
      ? estimateGoogleModelCostUsd(resolvedModel, usage.promptTokens, usage.completionTokens)
      : undefined;

    emitOpenRouterUsage({
      ok: true,
      modelUsed: resolvedModel,
      promptTokens: usage?.promptTokens ?? 0,
      completionTokens: usage?.completionTokens ?? 0,
      estimatedCostUsd: estimatedCostUsd ?? 0,
    });

    return {
      ok: true,
      text,
      modelUsed: resolvedModel,
      providerServed: body.provider,
      usage,
      estimatedCostUsd,
      latencyMs,
    };
  } catch (err) {
    emitOpenRouterUsage({
      ok: false,
      modelUsed,
      promptTokens: 0,
      completionTokens: 0,
      estimatedCostUsd: 0,
    });
    return {
      ok: false,
      modelUsed,
      latencyMs: Math.max(1, Date.now() - started),
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'OpenRouter request timed out.'
          : err instanceof Error
            ? err.message
            : 'OpenRouter request failed.',
    };
  } finally {
    clearTimeout(timer);
  }
}
