// Project Ascension V5 — Bounded LRU + TTL In-Memory Cache with In-Flight Promise Deduplication
//
// Guarantees:
//  1. Identical concurrent async queries share a single in-flight promise (zero duplicate network calls).
//  2. Bounded LRU capacity (default max 500 entries) prevents serverless memory growth.
//  3. Rejected promises are NEVER cached — in-flight entries are evicted immediately on rejection.
//  4. Optional `shouldCache` predicate prevents transient degraded/error payloads from poisoning the cache.

export interface PerfCacheStats {
  hits: number;
  misses: number;
  deduplicated: number;
  size: number;
}

export interface PerfCacheOptions<T> {
  shouldCache?: (value: T) => boolean;
}

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

export const DEFAULT_PERF_CACHE_MAX_ENTRIES = 500;

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();

let hits = 0;
let misses = 0;
let deduplicated = 0;
let cacheGeneration = 0;

function pruneExpiredEntries(now: number): void {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(key);
    }
  }
}

function setLruEntry(key: string, value: unknown, expiresAt: number): void {
  if (cache.has(key)) {
    cache.delete(key);
  }

  if (cache.size >= DEFAULT_PERF_CACHE_MAX_ENTRIES) {
    pruneExpiredEntries(Date.now());
    while (cache.size >= DEFAULT_PERF_CACHE_MAX_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
  }

  cache.set(key, { value, expiresAt });
}

/**
 * Executes `compute` with bounded LRU+TTL caching and concurrent in-flight deduplication.
 * - Cache hit (unexpired): refreshes LRU recency, increments `hits`, returns cached value.
 * - In-flight hit: increments `deduplicated`, joins the active promise so only 1 compute executes.
 * - Miss: increments `misses`, runs `compute`, stores result only if resolved (and allowed by `shouldCache`).
 * - Rejection: evicts the in-flight slot immediately without writing to cache.
 */
export async function cachedDeduplicatedFetch<T>(
  key: string,
  ttlMs: number,
  compute: () => Promise<T>,
  options?: PerfCacheOptions<T>
): Promise<T> {
  const now = Date.now();
  const cached = cache.get(key);
  if (cached !== undefined) {
    if (cached.expiresAt > now) {
      // Refresh LRU position (move to most-recently-used tail of Map)
      cache.delete(key);
      cache.set(key, cached);
      hits += 1;
      return cached.value as T;
    }
    cache.delete(key);
  }

  const active = inFlight.get(key);
  if (active !== undefined) {
    deduplicated += 1;
    return active as Promise<T>;
  }

  misses += 1;
  const generationAtStart = cacheGeneration;

  let promise!: Promise<T>;
  promise = Promise.resolve()
    .then(() => compute())
    .then((value) => {
      const canStore =
        generationAtStart === cacheGeneration &&
        ttlMs > 0 &&
        (options?.shouldCache ? options.shouldCache(value) : true);
      if (canStore) {
        setLruEntry(key, value, Date.now() + ttlMs);
      }
      return value;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, promise);
  return promise;
}

export function getPerfCacheStats(): PerfCacheStats {
  pruneExpiredEntries(Date.now());
  return {
    hits,
    misses,
    deduplicated,
    size: cache.size,
  };
}

export function resetPerfCacheStats(): void {
  hits = 0;
  misses = 0;
  deduplicated = 0;
}

export function clearPerfCacheForTests(): void {
  cacheGeneration += 1;
  cache.clear();
  inFlight.clear();
  resetPerfCacheStats();
}
