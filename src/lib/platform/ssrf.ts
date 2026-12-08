// Project Ascension V3 — SSRF-Hardened External HTTP Fetcher
// Blocks private/loopback/link-local/metadata IPs, non-HTTP(S) schemes, and DNS rebinding to private ranges.

import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '100.100.100.200',
  '0.0.0.0',
  '::1',
]);

export function isPrivateIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return true;
  if (
    clean === '::1' ||
    clean === '::' ||
    /^0(:0)*(:0|:1)?$/.test(clean) ||
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    /^fe[89ab][0-9a-f]:/.test(clean) ||
    clean.startsWith('fe80:') ||
    clean.startsWith('ff')
  ) {
    return true;
  }
  // IPv4-mapped IPv6 (both dotted ::ffff:a.b.c.d and hex ::ffff:xxxx:xxxx forms)
  let v4 = clean;
  if (clean.startsWith('::ffff:')) {
    const suffix = clean.slice(7);
    if (net.isIPv4(suffix)) {
      v4 = suffix;
    } else {
      const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(suffix);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      } else {
        return true;
      }
    }
  }
  if (net.isIPv4(v4)) {
    const parts = v4.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8 unspecified / current network
    if (a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // AWS/GCP link-local metadata
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
  }
  return false;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('SSRF_BLOCKED: Invalid URL format.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`SSRF_BLOCKED: Protocol "${parsed.protocol}" is not permitted (HTTP/HTTPS only).`);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error(`SSRF_BLOCKED: Host "${host || parsed.hostname}" is restricted.`);
  }

  if (net.isIP(host)) {
    if (isPrivateIpAddress(host)) {
      throw new Error(`SSRF_BLOCKED: Direct private/reserved IP "${host}" is not permitted.`);
    }
    return parsed;
  }

  // DNS resolution check to prevent DNS rebinding onto loopback/RFC1918/metadata IPs
  try {
    const records = await dns.lookup(host, { all: true, verbatim: true });
    if (records.length === 0) {
      throw new Error(`SSRF_BLOCKED: Host "${host}" did not resolve.`);
    }
    for (const rec of records) {
      if (isPrivateIpAddress(rec.address)) {
        throw new Error(`SSRF_BLOCKED: Host "${host}" resolved to restricted IP ${rec.address}.`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('SSRF_BLOCKED:')) {
      throw err;
    }
    // DNS failures handled by fetch error path, never bypass explicit private IP block
  }

  return parsed;
}

export interface SafeFetchResult {
  ok: boolean;
  url: string;
  finalUrl: string;
  status: number;
  contentType: string;
  body: string;
  latencyMs: number;
  blockedReason?: string;
  error?: string;
}

export async function safeFetchExternal(
  rawUrl: string,
  options?: {
    method?: 'GET' | 'HEAD' | 'POST';
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    maxBytes?: number;
  }
): Promise<SafeFetchResult> {
  const started = performance.now();
  let parsed: URL;
  try {
    parsed = await assertSafeExternalUrl(rawUrl);
  } catch (err) {
    return {
      ok: false,
      url: rawUrl,
      finalUrl: rawUrl,
      status: 0,
      contentType: '',
      body: '',
      latencyMs: Math.round(performance.now() - started),
      blockedReason: err instanceof Error ? err.message : 'SSRF_BLOCKED',
      error: err instanceof Error ? err.message : 'SSRF_BLOCKED',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options?.timeoutMs ?? 9000);
  const maxBytes = options?.maxBytes ?? 350_000;
  const maxRedirects = 3;

  let currentUrl = parsed;
  let currentMethod: 'GET' | 'HEAD' | 'POST' = options?.method ?? 'GET';
  let currentBody = options?.body;

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      res = await fetch(currentUrl.toString(), {
        method: currentMethod,
        headers: {
          'User-Agent': 'AscensionResearchBot/3.0 (+https://github.com/sisonpiy-droid; public-metadata-check)',
          Accept: 'text/html,application/json,application/xml,text/plain;q=0.9,*/*;q=0.5',
          ...(options?.headers ?? {}),
        },
        body: currentMethod === 'GET' || currentMethod === 'HEAD' ? undefined : currentBody,
        redirect: 'manual',
        signal: controller.signal,
      });

      const isRedirect = res.status >= 300 && res.status < 400;
      const location = res.headers.get('location');
      if (isRedirect && location) {
        if (hop >= maxRedirects) {
          try {
            await res.body?.cancel();
          } catch {
            // ignore cancellation errors
          }
          const msg = `SSRF_BLOCKED: Exceeded maximum redirects (${maxRedirects}).`;
          return {
            ok: false,
            url: parsed.toString(),
            finalUrl: currentUrl.toString(),
            status: res.status,
            contentType: res.headers.get('content-type') || '',
            body: '',
            latencyMs: Math.round(performance.now() - started),
            blockedReason: msg,
            error: msg,
          };
        }
        try {
          await res.body?.cancel();
        } catch {
          // ignore cancellation errors
        }
        let nextResolved: string;
        try {
          nextResolved = new URL(location, currentUrl).toString();
        } catch {
          throw new Error('SSRF_BLOCKED: Malformed redirect Location header.');
        }
        // Validate every redirect hop BEFORE fetching the next URL
        currentUrl = await assertSafeExternalUrl(nextResolved);
        if (
          res.status === 303 ||
          ((res.status === 301 || res.status === 302) && currentMethod === 'POST')
        ) {
          currentMethod = 'GET';
          currentBody = undefined;
        }
        continue;
      }
      break;
    }

    if (!res) {
      throw new Error('No response received from external host.');
    }

    const contentType = res.headers.get('content-type') || '';
    let sliced: Uint8Array;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      try {
        while (received < maxBytes) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          const remaining = maxBytes - received;
          if (value.byteLength > remaining) {
            chunks.push(value.subarray(0, remaining));
            received += remaining;
            await reader.cancel().catch(() => {});
            break;
          }
          chunks.push(value);
          received += value.byteLength;
        }
      } finally {
        reader.releaseLock();
      }
      const merged = new Uint8Array(received);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      sliced = merged;
    } else {
      const buf = await res.arrayBuffer();
      sliced = new Uint8Array(buf.byteLength > maxBytes ? buf.slice(0, maxBytes) : buf);
    }

    const text = new TextDecoder('utf-8', { fatal: false }).decode(sliced);
    const latencyMs = Math.round(performance.now() - started);

    return {
      ok: res.ok,
      url: parsed.toString(),
      finalUrl: currentUrl.toString(),
      status: res.status,
      contentType,
      body: text,
      latencyMs,
      error: res.ok ? undefined : `Upstream returned HTTP ${res.status}`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const isSsrfBlock = err instanceof Error && err.message.startsWith('SSRF_BLOCKED:');
    const msg = isAbort
      ? `Request timed out after ${options?.timeoutMs ?? 9000}ms`
      : err instanceof Error
        ? err.message
        : 'Network error fetching external URL';
    return {
      ok: false,
      url: parsed.toString(),
      finalUrl: currentUrl.toString(),
      status: 0,
      contentType: '',
      body: '',
      latencyMs,
      ...(isSsrfBlock ? { blockedReason: msg } : {}),
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function extractCanonicalReadableText(htmlOrText: string): {
  title: string;
  text: string;
  metaDescription: string;
} {
  const titleMatch = htmlOrText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] || '').replace(/\s+/g, ' ').trim();
  const descMatch = htmlOrText.match(
    /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i
  );
  const metaDescription = (descMatch?.[1] || '').replace(/\s+/g, ' ').trim();

  const stripped = htmlOrText
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

  return {
    title,
    text: stripped.slice(0, 40_000),
    metaDescription,
  };
}
