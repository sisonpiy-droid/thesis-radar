// ThesisRadar Platform — Serverless-Safe Sliding-Window Rate Limiter & Structured JSON Logger
//
// Guarantees:
//   1. Exact sliding-window rate limiting with bounded Map storage (max 2,000 keys) so
//      serverless / long-lived Node runtimes never leak unbounded memory.
//   2. Client identity extraction from x-forwarded-for, x-real-ip, or orgId fallback.
//   3. Structured JSON event logging that recursively strips any key matching
//      apiKey|secret|password|token|authorization and scrubs inline credential substrings.

export const MAX_RATE_LIMIT_KEYS = 2_000;

export interface RateLimitOptions {
  maxRequests: number;
  windowMs: number;
  nowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
  limit: number;
  current: number;
}

interface RateLimitBucket {
  timestamps: number[];
  windowMs: number;
  lastSeenMs: number;
}

const buckets = new Map<string, RateLimitBucket>();

function pruneBucketsIfNeeded(nowMs: number, incomingKey: string): void {
  if (buckets.has(incomingKey) || buckets.size < MAX_RATE_LIMIT_KEYS) {
    return;
  }

  // First pass: drop buckets with zero active timestamps inside their sliding window
  for (const [key, bucket] of buckets) {
    const cutoff = nowMs - bucket.windowMs;
    const newest = bucket.timestamps[bucket.timestamps.length - 1];
    if (newest === undefined || newest <= cutoff) {
      buckets.delete(key);
    }
  }

  // Second pass (LRU eviction): keep Map strictly bounded below MAX_RATE_LIMIT_KEYS
  while (buckets.size >= MAX_RATE_LIMIT_KEYS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

/**
 * Serverless-safe sliding-window rate limiter.
 * Tracks per-key timestamps inside `(now - windowMs, now]` with bounded Map pruning (<= 2,000 keys).
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): RateLimitResult {
  const safeKey = (key || 'anonymous').trim().slice(0, 160) || 'anonymous';
  const safeMax = Math.max(1, Math.floor(options.maxRequests));
  const safeWindow = Math.max(1, Math.floor(options.windowMs));
  const now =
    typeof options.nowMs === 'number' && Number.isFinite(options.nowMs)
      ? options.nowMs
      : Date.now();
  const windowStart = now - safeWindow;

  pruneBucketsIfNeeded(now, safeKey);

  const existing = buckets.get(safeKey);
  const activeTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > windowStart)
    : [];

  if (activeTimestamps.length >= safeMax) {
    const oldestActive = activeTimestamps[0] ?? now;
    const resetAtMs = oldestActive + safeWindow;
    const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));

    // Refresh LRU order while preserving pruned timestamps
    buckets.delete(safeKey);
    buckets.set(safeKey, {
      timestamps: activeTimestamps,
      windowMs: safeWindow,
      lastSeenMs: now,
    });

    return {
      allowed: false,
      remaining: 0,
      resetAtMs,
      retryAfterSec,
      limit: safeMax,
      current: activeTimestamps.length,
    };
  }

  activeTimestamps.push(now);
  buckets.delete(safeKey);
  buckets.set(safeKey, {
    timestamps: activeTimestamps,
    windowMs: safeWindow,
    lastSeenMs: now,
  });

  const oldestActive = activeTimestamps[0] ?? now;
  const resetAtMs = oldestActive + safeWindow;
  const remaining = Math.max(0, safeMax - activeTimestamps.length);

  return {
    allowed: true,
    remaining,
    resetAtMs,
    retryAfterSec: 0,
    limit: safeMax,
    current: activeTimestamps.length,
  };
}

export function getRateLimitStoreSize(): number {
  return buckets.size;
}

export function resetRateLimitStoreForTests(): void {
  buckets.clear();
}

/* -------------------------------------------------------------------------- */
/* Client Key Extraction                                                      */
/* -------------------------------------------------------------------------- */

export interface HeaderCarrier {
  headers?:
    | Headers
    | Record<string, string | string[] | undefined>;
}

function readHeaderValue(req: HeaderCarrier | null | undefined, name: string): string {
  const headers = req?.headers;
  if (!headers) return '';

  if (typeof (headers as Headers).get === 'function') {
    return ((headers as Headers).get(name) ?? '').trim();
  }

  const record = headers as Record<string, string | string[] | undefined>;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return (v[0] ?? '').trim();
      return typeof v === 'string' ? v.trim() : '';
    }
  }
  return '';
}

function sanitizeKeySegment(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9.:_-]/g, '')
    .slice(0, 96);
}

/**
 * Extracts a stable client rate-limiting identifier from incoming HTTP requests.
 * Priority: `x-forwarded-for` (first IP) -> `x-real-ip` -> `orgId` (param or `x-org-id`) -> `'anonymous'`.
 */
export function extractClientKey(
  req: Request | HeaderCarrier | null | undefined,
  orgId?: string
): string {
  const forwardedFor = readHeaderValue(req, 'x-forwarded-for');
  if (forwardedFor) {
    const firstIp = sanitizeKeySegment(forwardedFor.split(',')[0] ?? '');
    if (firstIp) return `ip:${firstIp}`;
  }

  const realIp = sanitizeKeySegment(readHeaderValue(req, 'x-real-ip'));
  if (realIp) return `ip:${realIp}`;

  const resolvedOrg = sanitizeKeySegment(orgId || readHeaderValue(req, 'x-org-id'));
  if (resolvedOrg) return `org:${resolvedOrg}`;

  return 'anonymous';
}

/* -------------------------------------------------------------------------- */
/* Structured JSON Logger with Automatic Secret Stripping                     */
/* -------------------------------------------------------------------------- */

export type StructuredLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  timestamp: string;
  level: StructuredLogLevel;
  service: 'thesis-radar';
  event: string;
  meta: Record<string, unknown>;
}

const SENSITIVE_KEY_PATTERN = /api[-_]?key|secret|password|token|authorization/i;
const INLINE_SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bsk-or-v1-[A-Za-z0-9_-]{12,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
];

function scrubInlineSecrets(input: string): string {
  let out = input;
  for (const pattern of INLINE_SECRET_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

function sanitizeValue(
  value: unknown,
  depth: number,
  seen: WeakSet<object>
): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubInlineSecrets(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'bigint') return value.toString();

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : value.toISOString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubInlineSecrets(value.message),
    };
  }

  if (depth >= 6) {
    return '[MaxDepth]';
  }

  if (Array.isArray(value)) {
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    const out = value.slice(0, 50).map((item) => sanitizeValue(item, depth + 1, seen));
    seen.delete(value);
    return out;
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (seen.has(obj)) return '[Circular]';
    seen.add(obj);
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        // Strictly strip any key matching apiKey|secret|password|token|authorization
        continue;
      }
      clean[k] = sanitizeValue(v, depth + 1, seen);
    }
    seen.delete(obj);
    return clean;
  }

  return String(value);
}

/**
 * Recursively strips sensitive keys (`apiKey|secret|password|token|authorization`)
 * and scrubs inline credential substrings from structured log metadata.
 */
export function sanitizeStructuredMeta(
  meta?: Record<string, unknown>
): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const result = sanitizeValue(meta, 0, new WeakSet<object>());
  return result && typeof result === 'object' && !Array.isArray(result)
    ? (result as Record<string, unknown>)
    : {};
}

/**
 * Emits a structured single-line JSON log event with automatic sensitive-key stripping.
 * Returns the exact sanitized log entry for deterministic assertions and observability.
 */
export function logStructuredEvent(
  level: StructuredLogLevel,
  event: string,
  meta?: Record<string, unknown>
): StructuredLogEntry {
  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'thesis-radar',
    event: scrubInlineSecrets(String(event || 'unnamed_event').trim()),
    meta: sanitizeStructuredMeta(meta),
  };

  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.info(serialized);
  }

  return entry;
}

/* -------------------------------------------------------------------------- */
/* Shared (database-backed) fixed-window limiter                              */
/* -------------------------------------------------------------------------- */

type SharedDb = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

/**
 * Cross-instance rate limit using the existing relational database (ascension_app_state, key prefix `rl:`).
 * Atomic upsert-increment on Postgres. If the dialect or table does not support it (local SQLite/JSON
 * fallback), it degrades to the in-process limiter, which is correct for a single process.
 */
export async function checkSharedRateLimit(
  db: SharedDb,
  key: string,
  options: RateLimitOptions
): Promise<RateLimitResult & { shared: boolean }> {
  const safeKey = (key || 'anonymous').replace(/[^a-zA-Z0-9.:_-]/g, '').slice(0, 120) || 'anonymous';
  const windowMs = Math.max(1000, Math.floor(options.windowMs));
  const max = Math.max(1, Math.floor(options.maxRequests));
  const now = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
  const windowIndex = Math.floor(now / windowMs);
  const rowKey = `rl:${safeKey}:${windowIndex}`;
  const resetAtMs = (windowIndex + 1) * windowMs;
  try {
    const res = await db.query(
      `INSERT INTO ascension_app_state (app_slug, state_json, updated_at)
       VALUES ($1, '{"n":1}'::jsonb, $2)
       ON CONFLICT (app_slug) DO UPDATE
         SET state_json = jsonb_build_object('n', COALESCE((ascension_app_state.state_json->>'n')::int, 0) + 1),
             updated_at = $2
       RETURNING state_json->>'n' AS n`,
      [rowKey, new Date(now).toISOString()]
    );
    const current = Number(res.rows[0]?.n ?? 1);
    const allowed = current <= max;
    return {
      allowed,
      remaining: Math.max(0, max - current),
      resetAtMs,
      retryAfterSec: allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      limit: max,
      current,
      shared: true,
    };
  } catch {
    return { ...checkRateLimit(`local:${safeKey}`, options), shared: false };
  }
}

/** Deletes expired shared limiter rows. Safe to call opportunistically. */
export async function purgeSharedRateLimitRows(db: SharedDb, olderThanMs = 2 * 60 * 60 * 1000): Promise<void> {
  try {
    await db.query(`DELETE FROM ascension_app_state WHERE app_slug LIKE 'rl:%' AND updated_at < $1`, [
      new Date(Date.now() - olderThanMs).toISOString(),
    ]);
  } catch {
    /* best effort */
  }
}
