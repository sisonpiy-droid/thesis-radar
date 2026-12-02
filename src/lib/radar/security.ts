import { createHmac, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface UrlValidationResult {
  ok: boolean;
  normalizedUrl?: string;
  hostname?: string;
  reason?: string;
}

export interface DnsValidationResult {
  ok: boolean;
  addresses?: string[];
  reason?: string;
}

export interface FullUrlValidationResult extends UrlValidationResult {
  addresses?: string[];
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
  'metadata',
  'instance-data',
  'instance-data.ec2.internal',
  '0.0.0.0',
  '::',
  '::1',
]);

const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.home.arpa',
  '.lan',
  '.corp',
  '.intranet',
];

function parseIpv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    value = (value << 8) | n;
  }
  return value >>> 0;
}

function isIpv4InCidr(ipInt: number, baseIp: string, prefixLen: number): boolean {
  const baseInt = parseIpv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

const BLOCKED_IPV4_CIDRS: Array<[string, number]> = [
  ['0.0.0.0', 8],       // Current network / unspecified
  ['10.0.0.0', 8],      // RFC 1918 private
  ['100.64.0.0', 10],   // Shared / CGNAT (RFC 6598)
  ['127.0.0.0', 8],     // Loopback
  ['169.254.0.0', 16],  // Link-local & AWS/GCP/Azure metadata
  ['172.16.0.0', 12],   // RFC 1918 private
  ['192.0.0.0', 24],    // IETF protocol assignments
  ['192.0.2.0', 24],    // TEST-NET-1
  ['192.168.0.0', 16],  // RFC 1918 private
  ['198.18.0.0', 15],   // Benchmarking
  ['198.51.100.0', 24], // TEST-NET-2
  ['203.0.113.0', 24],  // TEST-NET-3
  ['224.0.0.0', 4],     // Multicast
  ['240.0.0.0', 4],     // Reserved / Broadcast
];

/**
 * Checks whether an IPv4 or IPv6 literal belongs to a loopback, private,
 * link-local, metadata, multicast, or reserved address block.
 */
export function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const version = isIP(ip);

  if (version === 4) {
    const ipInt = parseIpv4ToInt(ip);
    if (ipInt === null) return true;
    return BLOCKED_IPV4_CIDRS.some(([base, prefix]) => isIpv4InCidr(ipInt, base, prefix));
  }

  if (version === 6) {
    // Unspecified & loopback
    if (ip === '::' || ip === '::1' || /^0(:0)*(:0|:1)?$/.test(ip)) {
      return true;
    }

    // IPv4-mapped IPv6 (e.g., ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (ip.startsWith('::ffff:')) {
      const suffix = ip.slice('::ffff:'.length);
      if (isIP(suffix) === 4) {
        return isPrivateIp(suffix);
      }
      const hexMatch = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(suffix);
      if (hexMatch) {
        const hi = parseInt(hexMatch[1], 16);
        const lo = parseInt(hexMatch[2], 16);
        const dotted = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
        return isPrivateIp(dotted);
      }
      return true;
    }

    // Unique Local Addresses fc00::/7 (fc.. and fd..)
    if (ip.startsWith('fc') || ip.startsWith('fd')) {
      return true;
    }

    // Link-local fe80::/10 (fe8., fe9., fea., feb.)
    if (/^fe[89ab][0-9a-f]:/.test(ip) || /^fe[89ab]$/.test(ip)) {
      return true;
    }

    // Multicast ff00::/8
    if (ip.startsWith('ff')) {
      return true;
    }

    // 6to4 / Teredo / Discard / Documentation
    if (ip.startsWith('2001:db8:') || ip.startsWith('100::') || ip.startsWith('::')) {
      return true;
    }

    return false;
  }

  return true;
}

/**
 * SSRF-hardened static validator for external HTTP(S) URLs.
 * Blocks non-HTTP(S) protocols, embedded credentials, localhost/internal suffixes,
 * cloud metadata hosts, and private/loopback/link-local IPv4 & IPv6 literals.
 */
export function validateExternalUrl(rawUrl: string): UrlValidationResult {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { ok: false, reason: 'URL is required.' };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return { ok: false, reason: 'URL is empty or exceeds maximum allowed length.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Malformed URL syntax.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: `Disallowed URL protocol "${parsed.protocol}". Only http: and https: are permitted.`,
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      reason: 'Embedded credentials in URLs are blocked for security.',
    };
  }

  const rawHost = parsed.hostname.toLowerCase().replace(/\.$/, '');
  const unbracketedHost = rawHost.replace(/^\[|\]$/g, '');

  if (!unbracketedHost) {
    return { ok: false, reason: 'URL hostname is missing.' };
  }

  if (BLOCKED_HOSTNAMES.has(unbracketedHost)) {
    return {
      ok: false,
      reason: `Blocked internal/metadata hostname "${unbracketedHost}".`,
    };
  }

  if (BLOCKED_SUFFIXES.some((suffix) => unbracketedHost.endsWith(suffix))) {
    return {
      ok: false,
      reason: `Blocked private network domain "${unbracketedHost}".`,
    };
  }

  const ipVersion = isIP(unbracketedHost);
  if (ipVersion !== 0) {
    if (isPrivateIp(unbracketedHost)) {
      return {
        ok: false,
        reason: `Blocked private, loopback, or link-local IP address "${unbracketedHost}".`,
      };
    }
    return {
      ok: true,
      normalizedUrl: parsed.toString(),
      hostname: unbracketedHost,
    };
  }

  // Require at least one dot for public hostnames (prevents bare internal hosts like http://redis)
  if (!unbracketedHost.includes('.')) {
    return {
      ok: false,
      reason: `Blocked single-label internal hostname "${unbracketedHost}".`,
    };
  }

  return {
    ok: true,
    normalizedUrl: parsed.toString(),
    hostname: unbracketedHost,
  };
}

/**
 * Resolves DNS for a public hostname and rejects any target resolving to
 * private, loopback, link-local, or cloud metadata IP ranges (DNS rebinding guard).
 */
export async function resolveAndValidateDns(
  hostname: string,
  timeoutMs = 2500
): Promise<DnsValidationResult> {
  const cleanHost = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (isIP(cleanHost) !== 0) {
    if (isPrivateIp(cleanHost)) {
      return { ok: false, reason: `Blocked private IP literal "${cleanHost}".` };
    }
    return { ok: true, addresses: [cleanHost] };
  }

  try {
    const records = await Promise.race([
      lookup(cleanHost, { all: true, verbatim: true }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DNS lookup timed out')), timeoutMs)
      ),
    ]);

    if (!records || records.length === 0) {
      return { ok: false, reason: `DNS returned no records for "${cleanHost}".` };
    }

    const addresses = records.map((r) => r.address);
    for (const addr of addresses) {
      if (isPrivateIp(addr)) {
        return {
          ok: false,
          addresses,
          reason: `DNS for "${cleanHost}" resolved to blocked private/internal IP "${addr}".`,
        };
      }
    }

    return { ok: true, addresses };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'DNS lookup failed';
    return { ok: false, reason: `DNS resolution failed for "${cleanHost}": ${msg}` };
  }
}

/**
 * Full SSRF validation combining static URL/host/IP checks + live DNS resolution check.
 */
export async function validateExternalUrlWithDns(
  rawUrl: string,
  timeoutMs = 2500
): Promise<FullUrlValidationResult> {
  const staticCheck = validateExternalUrl(rawUrl);
  if (!staticCheck.ok || !staticCheck.hostname) {
    return staticCheck;
  }

  const dnsCheck = await resolveAndValidateDns(staticCheck.hostname, timeoutMs);
  if (!dnsCheck.ok) {
    return {
      ok: false,
      hostname: staticCheck.hostname,
      reason: dnsCheck.reason,
    };
  }

  return {
    ok: true,
    normalizedUrl: staticCheck.normalizedUrl,
    hostname: staticCheck.hostname,
    addresses: dnsCheck.addresses,
  };
}

/**
 * Signs an outbound webhook body with HMAC-SHA256 (`sha256=<hex>`).
 */
export function signWebhookPayload(payload: string, secret: string): string {
  const digest = createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return `sha256=${digest}`;
}

/**
 * Constant-time verification helper for signed webhook payloads.
 */
export function verifyWebhookSignature(
  payload: string,
  secret: string,
  signatureHeader: string
): boolean {
  const expected = signWebhookPayload(payload, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
