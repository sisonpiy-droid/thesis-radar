// Project Ascension — Policy-Blocked Direct Gemini Stub (DEC-001)
// Direct Google AI Studio / Vertex AI network calls are strictly disabled by policy.
// ALL Google model calls MUST route exclusively through OpenRouter (src/lib/platform/openrouter.ts)
// using OPENROUTER_API_KEY with provider pinning:
//   provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }
//
// Exports are preserved solely for backward import compatibility so no legacy module breaks
// while making any direct bypass mathematically impossible.

import { VERIFIED_GOOGLE_MODELS, isAllowedGoogleModel } from './openrouter';

export const GEMINI_API_BASE = 'POLICY_BLOCKED_OPENROUTER_ONLY';

export const VERIFIED_GEMINI_DIRECT_MODELS = {
  fast: VERIFIED_GOOGLE_MODELS.fastLite,
  default: VERIFIED_GOOGLE_MODELS.default,
  reasoning: VERIFIED_GOOGLE_MODELS.reasoning,
  fallback: VERIFIED_GOOGLE_MODELS.default,
} as const;

export const POLICY_BLOCKED_DIRECT_GEMINI_ERROR =
  'POLICY_BLOCKED: Direct Google AI Studio calls are disabled. Route Google models strictly via OpenRouter (OPENROUTER_API_KEY).';

export function getGeminiDirectApiKeys(_explicitKey?: string): string[] {
  return [];
}

export function isGeminiDirectConfigured(): boolean {
  return false;
}

export function normalizeGeminiDirectModel(
  requestedModel?: string,
  tier: 'fast' | 'default' | 'reasoning' = 'default'
): string {
  const clean = (requestedModel || '').trim();
  if (isAllowedGoogleModel(clean)) return clean;
  if (tier === 'fast') return VERIFIED_GOOGLE_MODELS.fastLite;
  if (tier === 'reasoning') return VERIFIED_GOOGLE_MODELS.reasoning;
  return VERIFIED_GOOGLE_MODELS.default;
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
  const modelUsed = normalizeGeminiDirectModel(params.model, params.tier ?? 'default');
  return {
    ok: false,
    modelUsed,
    latencyMs: 0,
    error: POLICY_BLOCKED_DIRECT_GEMINI_ERROR,
  };
}
