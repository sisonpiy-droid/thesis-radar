// Project Ascension V4 — Direct Google Gemini API Client with Multi-Key Failover
// Uses GEMINI_API_KEY (+ optional GEMINI_API_KEY_FALLBACK / GEMINI_API_KEYS) strictly from env
// or explicit runtime BYOK. Never hardcodes, logs, or returns API keys.

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Live-verified against generativelanguage.googleapis.com/v1beta/models on 2026-12-03 */
export const VERIFIED_GEMINI_DIRECT_MODELS = {
  fast: 'gemini-3.5-flash-lite',
  default: 'gemini-3.5-flash',
  reasoning: 'gemini-3.1-pro-preview',
  fallback: 'gemini-3-flash-preview',
} as const;

export function getGeminiDirectApiKeys(explicitKey?: string): string[] {
  const keys: string[] = [];
  const push = (raw?: string) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const clean = part.trim();
      if (clean && !keys.includes(clean)) keys.push(clean);
    }
  };
  push(explicitKey);
  push(process.env.GEMINI_API_KEY);
  push(process.env.GEMINI_API_KEY_FALLBACK);
  push(process.env.GEMINI_API_KEYS);
  return keys;
}

export function isGeminiDirectConfigured(): boolean {
  return getGeminiDirectApiKeys().length > 0;
}

export function normalizeGeminiDirectModel(
  requestedModel?: string,
  tier: 'fast' | 'default' | 'reasoning' = 'default'
): string {
  const raw = (requestedModel || '').trim().replace(/^models\//i, '').replace(/^google\//i, '');
  if (!raw) {
    if (tier === 'fast') return VERIFIED_GEMINI_DIRECT_MODELS.fast;
    if (tier === 'reasoning') return VERIFIED_GEMINI_DIRECT_MODELS.reasoning;
    return VERIFIED_GEMINI_DIRECT_MODELS.default;
  }
  if (/^gemini-3\.7-flash$/i.test(raw) || /^gemini-3\.8-flash$/i.test(raw)) {
    return VERIFIED_GEMINI_DIRECT_MODELS.default;
  }
  if (/^(gemini|gemma)-/i.test(raw)) return raw;
  return tier === 'reasoning'
    ? VERIFIED_GEMINI_DIRECT_MODELS.reasoning
    : tier === 'fast'
      ? VERIFIED_GEMINI_DIRECT_MODELS.fast
      : VERIFIED_GEMINI_DIRECT_MODELS.default;
}

export interface GeminiDirectResult {
  ok: boolean;
  text?: string;
  modelUsed: string;
  latencyMs: number;
  httpStatus?: number;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  keyIndexUsed?: number;
  error?: string;
}

export async function callGeminiDirect(params: {
  apiKey?: string;
  model?: string;
  tier?: 'fast' | 'default' | 'reasoning';
  systemPrompt?: string;
  userPrompt: string;
  temperature?: number;
  maxTokens?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
}): Promise<GeminiDirectResult> {
  const started = Date.now();
  const keys = getGeminiDirectApiKeys(params.apiKey);
  const model = normalizeGeminiDirectModel(params.model, params.tier ?? 'default');

  if (keys.length === 0) {
    return {
      ok: false,
      modelUsed: model,
      latencyMs: Date.now() - started,
      error: 'GEMINI_API_KEY is not configured.',
    };
  }

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
    generationConfig: {
      temperature: params.temperature ?? 0.2,
      maxOutputTokens: params.maxTokens ?? 1024,
      ...(params.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (params.systemPrompt?.trim()) {
    body.systemInstruction = { parts: [{ text: params.systemPrompt.trim() }] };
  }

  let lastErr = 'Gemini request failed.';
  let lastStatus: number | undefined;

  for (let i = 0; i < keys.length; i += 1) {
    const key = keys[i];
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(params.timeoutMs ?? 20_000),
      });
      lastStatus = res.status;
      const json = (await res.json().catch(() => ({}))) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
        error?: { message?: string };
      };

      if (res.ok) {
        const text = (json.candidates?.[0]?.content?.parts || [])
          .map((p) => p.text || '')
          .join('')
          .trim();
        if (text) {
          const u = json.usageMetadata;
          return {
            ok: true,
            text,
            modelUsed: model,
            latencyMs: Math.max(1, Date.now() - started),
            httpStatus: res.status,
            keyIndexUsed: i,
            usage: u
              ? {
                  promptTokens: Number(u.promptTokenCount ?? 0),
                  completionTokens: Number(u.candidatesTokenCount ?? 0),
                  totalTokens: Number(u.totalTokenCount ?? 0),
                }
              : undefined,
          };
        }
        lastErr = 'Gemini returned an empty response body.';
      } else {
        lastErr = `Gemini HTTP ${res.status}: ${(json.error?.message || 'Upstream error').slice(0, 180)}`;
        // Rotate to fallback key on 401/403/429/5xx
        if ([401, 403, 429, 500, 502, 503, 504].includes(res.status) && i + 1 < keys.length) {
          continue;
        }
      }
    } catch (err) {
      lastErr = `Gemini network/timeout error: ${err instanceof Error ? err.message : String(err)}`;
      if (i + 1 < keys.length) continue;
    }
  }

  return {
    ok: false,
    modelUsed: model,
    latencyMs: Math.max(1, Date.now() - started),
    httpStatus: lastStatus,
    error: lastErr,
  };
}
