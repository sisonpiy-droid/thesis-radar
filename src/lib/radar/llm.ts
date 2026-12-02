import type { LlmConfig, LlmProvider } from './types';

export const DEFAULT_MODELS: Record<LlmProvider, string> = {
  local: 'local-signal-engine-v1',
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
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
  if (provider === 'gemini') return process.env.GEMINI_API_KEY?.trim() || undefined;
  if (provider === 'openai') return process.env.OPENAI_API_KEY?.trim() || undefined;
  if (provider === 'anthropic') return process.env.ANTHROPIC_API_KEY?.trim() || undefined;
  return undefined;
}

/**
 * Resolves effective LLM configuration in priority order:
 * (1) Per-request BYOK apiKey, (2) server env var for selected provider, (3) local engine fallback.
 */
export function resolveLlmConfig(input?: LlmConfig): ResolvedLlmConfig {
  const provider: LlmProvider = input?.provider ?? 'local';
  const model = input?.model?.trim() || DEFAULT_MODELS[provider];

  if (provider === 'local') {
    return {
      provider: 'local',
      model: DEFAULT_MODELS.local,
      isLive: false,
    };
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
    provider,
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
  if (!resolved.isLive || !resolved.apiKey) {
    return { ok: false, error: 'No API key configured.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (resolved.provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        resolved.model
      )}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 280 },
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return { ok: false, error: mapProviderHttpError('gemini', res.status) };
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();
      return text ? { ok: true, text } : { ok: false, error: 'Gemini returned an empty response.' };
    }

    if (resolved.provider === 'openai') {
      const baseUrl = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resolved.apiKey}`,
        },
        body: JSON.stringify({
          model: resolved.model,
          temperature: 0.2,
          max_tokens: 280,
          messages: [
            {
              role: 'system',
              content:
                'You are a concise VC sourcing analyst. Never use buzzwords like synergy, disruptive, or loved what you are building. Cite signal IDs like [S1], [S2].',
            },
            { role: 'user', content: prompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return { ok: false, error: mapProviderHttpError('openai', res.status) };
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();
      return text ? { ok: true, text } : { ok: false, error: 'OpenAI returned an empty response.' };
    }

    if (resolved.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': resolved.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: resolved.model,
          max_tokens: 280,
          temperature: 0.2,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        return { ok: false, error: mapProviderHttpError('anthropic', res.status) };
      }

      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = data.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('')
        .trim();
      return text
        ? { ok: true, text }
        : { ok: false, error: 'Anthropic returned an empty response.' };
    }

    return { ok: false, error: 'Unsupported provider.' };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? `${resolved.provider} request timed out after ${timeoutMs}ms.`
        : `Network error connecting to ${resolved.provider}.`,
    };
  } finally {
    clearTimeout(timer);
  }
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
