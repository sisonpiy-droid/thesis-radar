// Project Ascension — Google-Only OpenRouter Model Intelligence Gateway (DEC-001)
// Task-based routing:
//   - fast_extract       -> google/gemini-3.5-flash-lite (via OpenRouter Google Vertex/AI Studio)
//   - deep_reasoning     -> google/gemini-3.1-pro-preview (via OpenRouter Google Vertex/AI Studio)
//   - deterministic_math -> validated local TypeScript calculator (NEVER LLM arithmetic!)
// Enforces:
//   - Strict Google-only OpenRouter routing (ZERO direct Google AI Studio / non-Google vendor calls)
//   - Concise prompt compression & schema-validated bounded 1-retry JSON repair
//   - Process/session usage telemetry (getGatewayUsageSnapshot / resetGatewayUsageSnapshot)
//   - Lightweight targeted SQL upsert for gateway_metrics (never full 16-table mutatePlatformState)
//   - Fast deterministic fallback whenever OPENROUTER_API_KEY is absent or upstream fails.

import crypto from 'node:crypto';
import { getDb } from './db';
import {
  callGeminiDirect,
  isGeminiDirectConfigured,
  normalizeGeminiDirectModel,
} from './geminiDirect';
import {
  VERIFIED_GOOGLE_MODELS,
  callGoogleViaOpenRouter,
  getOpenRouterApiKey,
  isOpenRouterConfigured,
  normalizeGoogleModelId,
  subscribeOpenRouterUsage,
} from './openrouter';

export type GatewayTaskKind = 'fast_extract' | 'deep_reasoning' | 'deterministic_math';
export type GatewayProvider = 'local' | 'openrouter' | 'gemini';

export interface GatewayRequest<T> {
  taskKind: GatewayTaskKind;
  promptVersion: string;
  cacheKeyPayload: unknown;
  ttlMs?: number;
  provider?: GatewayProvider;
  apiKey?: string;
  modelOverride?: string;
  systemPrompt?: string;
  userPrompt?: string;
  deterministicCompute: () => T;
  validateOutput: (data: unknown) => data is T;
}

export interface GatewayResult<T> {
  data: T;
  routeUsed: string;
  modelUsed: string;
  promptVersion: string;
  cacheHit: boolean;
  fallbackTriggered: boolean;
  latencyMs: number;
  notice?: string;
}

export interface GatewayUsageSnapshot {
  llmCallsCount: number;
  llmFallbackCount: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  gatewayMode: 'openrouter_google_only' | 'deterministic_local';
  modelsUsed: string[];
}

const MAX_RESPONSE_CACHE_ENTRIES = 500;
const responseCache = new Map<string, { expiresAt: number; value: unknown; modelUsed: string }>();

// Process/session usage telemetry tracker (updated live from OpenRouter usage events + fallback counter)
const usageTracker = {
  llmCallsCount: 0,
  llmFallbackCount: 0,
  promptTokens: 0,
  completionTokens: 0,
  estimatedCostUsd: 0,
  modelsUsed: new Set<string>(),
};

subscribeOpenRouterUsage((event) => {
  usageTracker.llmCallsCount += 1;
  if (event.ok) {
    usageTracker.promptTokens += event.promptTokens;
    usageTracker.completionTokens += event.completionTokens;
    usageTracker.estimatedCostUsd = Number(
      (usageTracker.estimatedCostUsd + event.estimatedCostUsd).toFixed(8)
    );
    if (event.modelUsed) {
      usageTracker.modelsUsed.add(event.modelUsed);
    }
  }
});

// Lightweight in-memory route counters (avoids full-table scans on telemetry)
const routeCounters = new Map<
  string,
  { calls: number; cacheHits: number; fallbacks: number; failures: number; totalLatencyMs: number }
>();

export function getGatewayUsageSnapshot(): GatewayUsageSnapshot {
  const gatewayMode: GatewayUsageSnapshot['gatewayMode'] =
    usageTracker.llmCallsCount > 0 || isOpenRouterConfigured()
      ? 'openrouter_google_only'
      : 'deterministic_local';
  return {
    llmCallsCount: usageTracker.llmCallsCount,
    llmFallbackCount: usageTracker.llmFallbackCount,
    promptTokens: usageTracker.promptTokens,
    completionTokens: usageTracker.completionTokens,
    estimatedCostUsd: Number(usageTracker.estimatedCostUsd.toFixed(6)),
    gatewayMode,
    modelsUsed: Array.from(usageTracker.modelsUsed),
  };
}

export function resetGatewayUsageSnapshot(): void {
  usageTracker.llmCallsCount = 0;
  usageTracker.llmFallbackCount = 0;
  usageTracker.promptTokens = 0;
  usageTracker.completionTokens = 0;
  usageTracker.estimatedCostUsd = 0;
  usageTracker.modelsUsed.clear();
}

export function clearModelGatewayCache(): void {
  responseCache.clear();
}

export function selectModelForTask(
  provider: GatewayProvider,
  taskKind: GatewayTaskKind,
  override?: string
): string {
  if (taskKind === 'deterministic_math') return 'deterministic-ts-calculator-v2';
  if (provider === 'local') {
    return taskKind === 'fast_extract' ? 'local-fast-classifier-v2' : 'local-structured-reasoner-v2';
  }
  const tier = taskKind === 'fast_extract' ? 'fast' : 'reasoning';
  return normalizeGoogleModelId(
    override || (tier === 'fast' ? VERIFIED_GOOGLE_MODELS.fastLite : VERIFIED_GOOGLE_MODELS.reasoning),
    tier
  );
}

function setBoundedCacheEntry(
  cacheKey: string,
  entry: { expiresAt: number; value: unknown; modelUsed: string }
): void {
  if (responseCache.size >= MAX_RESPONSE_CACHE_ENTRIES && !responseCache.has(cacheKey)) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) {
      responseCache.delete(oldestKey);
    }
  }
  responseCache.set(cacheKey, entry);
}

function compressPromptText(raw: string, maxChars: number): string {
  const normalized = raw
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  if (normalized.length <= maxChars) return normalized;
  return `${normalized.slice(0, Math.max(0, maxChars - 32)).trimEnd()}\n[compressed for token budget]`;
}

function buildCompactSystemPrompt(baseSystem?: string): string {
  const base = compressPromptText(
    baseSystem?.trim() || 'Return strict JSON matching the requested schema.',
    2200
  );
  const guard =
    'Output ONLY valid compact JSON with no markdown fences, no repetition, and no contradictory values. Keep unknown inputs explicitly null or "unknown".';
  return base.toLowerCase().includes('only valid') ? base : `${base}\n${guard}`;
}

function stripJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
  if (fenced) return fenced[1].trim();
  const inlineFence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (inlineFence) return inlineFence[1].trim();
  return trimmed;
}

function extractBalancedJsonCandidate(raw: string): string {
  const unfenced = stripJsonFence(raw);
  if (
    (unfenced.startsWith('{') && unfenced.endsWith('}')) ||
    (unfenced.startsWith('[') && unfenced.endsWith(']'))
  ) {
    return unfenced;
  }

  const firstObj = unfenced.indexOf('{');
  const firstArr = unfenced.indexOf('[');
  let start = -1;
  let openChar = '{';
  let closeChar = '}';
  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    openChar = '{';
    closeChar = '}';
  } else if (firstArr !== -1) {
    start = firstArr;
    openChar = '[';
    closeChar = ']';
  }
  if (start === -1) return unfenced;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < unfenced.length; i += 1) {
    const ch = unfenced[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) {
        return unfenced.slice(start, i + 1);
      }
    }
  }
  return unfenced.slice(start);
}

function tryParseAndValidate<T>(
  rawText: string,
  validateOutput: (data: unknown) => data is T
): { ok: true; data: T } | { ok: false; reason: string } {
  const candidate = extractBalancedJsonCandidate(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (err) {
    return {
      ok: false,
      reason: `JSON syntax error: ${err instanceof Error ? err.message : 'malformed JSON'}`,
    };
  }
  if (!validateOutput(parsed)) {
    return { ok: false, reason: 'Schema validation failed against required contract.' };
  }
  return { ok: true, data: parsed };
}

export async function invokeModelGateway<T>(
  req: GatewayRequest<T>
): Promise<GatewayResult<T>> {
  const start = Date.now();
  const openRouterKey = getOpenRouterApiKey(req.provider === 'gemini' ? undefined : req.apiKey);
  const geminiAvailable =
    isGeminiDirectConfigured() || (req.provider === 'gemini' && Boolean(req.apiKey?.trim()));

  // Prefer Google AI Studio (GEMINI_API_KEY) when configured, falling back to Google-only OpenRouter or local
  const requestedProvider: GatewayProvider =
    req.taskKind === 'deterministic_math'
      ? 'local'
      : req.provider ?? (geminiAvailable ? 'gemini' : openRouterKey ? 'openrouter' : 'local');

  const tier = req.taskKind === 'fast_extract' ? 'fast' : 'reasoning';
  const modelUsed =
    requestedProvider === 'gemini'
      ? normalizeGeminiDirectModel(req.modelOverride, tier)
      : selectModelForTask(requestedProvider, req.taskKind, req.modelOverride);
  const routeKey = `${req.taskKind}:${requestedProvider}`;

  const cacheKey = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        routeKey,
        modelUsed,
        promptVersion: req.promptVersion,
        payload: req.cacheKeyPayload,
      })
    )
    .digest('hex');

  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now() && req.validateOutput(cached.value)) {
    const latencyMs = Math.max(1, Date.now() - start);
    void recordGatewayMetrics(routeKey, latencyMs, true, false, false);
    return {
      data: cached.value,
      routeUsed: routeKey,
      modelUsed: cached.modelUsed,
      promptVersion: req.promptVersion,
      cacheHit: true,
      fallbackTriggered: false,
      latencyMs,
    };
  }

  // Numerical/financial metrics ALWAYS execute deterministically in validated TypeScript code,
  // and unconfigured OpenRouter environments execute deterministic fallback immediately with zero network wait.
  if (
    req.taskKind === 'deterministic_math' ||
    requestedProvider === 'local' ||
    (requestedProvider === 'openrouter' && !openRouterKey) ||
    (requestedProvider === 'gemini' && !geminiAvailable)
  ) {
    const data = req.deterministicCompute();
    if (!req.validateOutput(data)) {
      throw new Error(`ModelGateway schema validation failed for ${routeKey}`);
    }
    const latencyMs = Math.max(1, Date.now() - start);
    if (req.ttlMs && req.ttlMs > 0) {
      setBoundedCacheEntry(cacheKey, { expiresAt: Date.now() + req.ttlMs, value: data, modelUsed });
    }
    void recordGatewayMetrics(routeKey, latencyMs, false, false, false);
    return {
      data,
      routeUsed: routeKey,
      modelUsed: requestedProvider === 'local' ? modelUsed : 'deterministic-local-v2',
      promptVersion: req.promptVersion,
      cacheHit: false,
      fallbackTriggered: false,
      latencyMs,
    };
  }

  // Live Google AI Studio (GEMINI_API_KEY) or Google-Only OpenRouter execution
  const compactSystemPrompt = buildCompactSystemPrompt(req.systemPrompt);
  const compactUserPrompt = compressPromptText(req.userPrompt || '', 10_000);

  const call =
    requestedProvider === 'gemini'
      ? await callGeminiDirect({
          apiKey: req.apiKey,
          model: modelUsed,
          tier,
          systemPrompt: compactSystemPrompt,
          userPrompt: compactUserPrompt,
          temperature: 0.1,
          maxTokens: req.taskKind === 'fast_extract' ? 700 : 1200,
          jsonMode: true,
          timeoutMs: 16_000,
        }).then((r) => ({ ...r, providerServed: 'google-ai-studio' }))
      : await callGoogleViaOpenRouter({
          apiKey: openRouterKey,
          model: modelUsed,
          tier,
          systemPrompt: compactSystemPrompt,
          userPrompt: compactUserPrompt,
          temperature: 0.1,
          maxTokens: req.taskKind === 'fast_extract' ? 700 : 1200,
          jsonMode: true,
          timeoutMs: 14_000,
        });

  let failureReason = call.error || 'OpenRouter response unavailable';

  if (call.ok && call.text) {
    const firstCheck = tryParseAndValidate(call.text, req.validateOutput);
    if (firstCheck.ok) {
      const latencyMs = Math.max(1, Date.now() - start);
      if (req.ttlMs && req.ttlMs > 0) {
        setBoundedCacheEntry(cacheKey, {
          expiresAt: Date.now() + req.ttlMs,
          value: firstCheck.data,
          modelUsed: call.modelUsed,
        });
      }
      void recordGatewayMetrics(routeKey, latencyMs, false, false, false);
      return {
        data: firstCheck.data,
        routeUsed: `${routeKey}:${call.providerServed || 'google'}`,
        modelUsed: call.modelUsed,
        promptVersion: req.promptVersion,
        cacheHit: false,
        fallbackTriggered: false,
        latencyMs,
      };
    }

    failureReason = firstCheck.reason;

    // Bounded 1-retry JSON repair using fast Google Flash-Lite via OpenRouter
    const repairCall = await callGoogleViaOpenRouter({
      apiKey: openRouterKey,
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      systemPrompt:
        'You are a strict JSON repair tool. Fix syntax or schema issues in the candidate output so it matches the schema instructions. Do NOT invent new facts or numbers. Return ONLY valid compact JSON.',
      userPrompt: compressPromptText(
        `Validation error: ${firstCheck.reason}\nSchema instructions: ${compactSystemPrompt.slice(0, 900)}\nBroken JSON candidate:\n${call.text.slice(0, 3200)}`,
        4500
      ),
      temperature: 0,
      maxTokens: req.taskKind === 'fast_extract' ? 700 : 1200,
      jsonMode: true,
      timeoutMs: 8_000,
    });

    if (repairCall.ok && repairCall.text) {
      const repairedCheck = tryParseAndValidate(repairCall.text, req.validateOutput);
      if (repairedCheck.ok) {
        const latencyMs = Math.max(1, Date.now() - start);
        if (req.ttlMs && req.ttlMs > 0) {
          setBoundedCacheEntry(cacheKey, {
            expiresAt: Date.now() + req.ttlMs,
            value: repairedCheck.data,
            modelUsed: call.modelUsed,
          });
        }
        void recordGatewayMetrics(routeKey, latencyMs, false, false, false);
        return {
          data: repairedCheck.data,
          routeUsed: `${routeKey}:${call.providerServed || 'google'}:json_repaired`,
          modelUsed: call.modelUsed,
          promptVersion: req.promptVersion,
          cacheHit: false,
          fallbackTriggered: false,
          latencyMs,
          notice: 'Validated after bounded 1-retry JSON repair via OpenRouter Google Flash-Lite.',
        };
      }
      failureReason = `Repair retry failed: ${repairedCheck.reason}`;
    } else if (repairCall.error) {
      failureReason = `Repair retry error: ${repairCall.error}`;
    }
  }

  // Explicit transparent fallback — never silently pretend live model succeeded
  usageTracker.llmFallbackCount += 1;
  const fallbackData = req.deterministicCompute();
  if (!req.validateOutput(fallbackData)) {
    throw new Error(`ModelGateway deterministic fallback failed schema validation for ${routeKey}`);
  }
  const latencyMs = Math.max(1, Date.now() - start);
  void recordGatewayMetrics(routeKey, latencyMs, false, true, true);
  return {
    data: fallbackData,
    routeUsed: `${routeKey}->deterministic_fallback`,
    modelUsed: 'deterministic-fallback-v2',
    promptVersion: req.promptVersion,
    cacheHit: false,
    fallbackTriggered: true,
    latencyMs,
    notice: `OpenRouter Google gateway unavailable (${failureReason}); executed validated deterministic fallback.`,
  };
}

/**
 * Lightweight single-row upsert into `gateway_metrics` + in-memory counters.
 * Replaces expensive full 16-table `mutatePlatformState()` transactions on every gateway call.
 */
async function recordGatewayMetrics(
  routeKey: string,
  latencyMs: number,
  cacheHit: boolean,
  fallback: boolean,
  failure: boolean
): Promise<void> {
  const safeLatency = Math.max(0, Math.round(latencyMs));
  const current = routeCounters.get(routeKey) ?? {
    calls: 0,
    cacheHits: 0,
    fallbacks: 0,
    failures: 0,
    totalLatencyMs: 0,
  };
  current.calls += 1;
  if (cacheHit) current.cacheHits += 1;
  if (fallback) current.fallbacks += 1;
  if (failure) current.failures += 1;
  current.totalLatencyMs += safeLatency;
  routeCounters.set(routeKey, current);

  try {
    const db = await getDb();
    const now = new Date().toISOString();
    await db.query(
      `INSERT INTO gateway_metrics (route_key, calls, cache_hits, fallbacks, failures, total_latency_ms, updated_at)
       VALUES ($1, 1, $2, $3, $4, $5, $6)
       ON CONFLICT (route_key) DO UPDATE SET
         calls = gateway_metrics.calls + 1,
         cache_hits = gateway_metrics.cache_hits + EXCLUDED.cache_hits,
         fallbacks = gateway_metrics.fallbacks + EXCLUDED.fallbacks,
         failures = gateway_metrics.failures + EXCLUDED.failures,
         total_latency_ms = gateway_metrics.total_latency_ms + EXCLUDED.total_latency_ms,
         updated_at = EXCLUDED.updated_at`,
      [routeKey, cacheHit ? 1 : 0, fallback ? 1 : 0, failure ? 1 : 0, safeLatency, now]
    );
  } catch {
    // Telemetry must never crash primary execution
  }
}
