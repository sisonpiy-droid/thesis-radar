// ThesisRadar — central, explicit access policy for every API route handler.
//
// Model: public demo access (no login) + isolated server-issued visitor sessions + optional accounts.
//  - Anyone may READ the public, read-only demo org.
//  - Any write needs a server-validated session (visitor or account) with at least the analyst role.
//    The org comes from the session row, never from the client.
//  - Expensive AI / outbound operations additionally require a quota.
//  - Admin / scheduler routes require a real account admin or the scheduler token.
// Every handler is wrapped with withPolicy('METHOD /api/path', policy, handler). A test fails if a route is not.

import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { resolvePrincipal } from './auth';
import { getDb } from './db';
import { hasRoleAtLeast } from './store';
import { checkRateLimit, checkSharedRateLimit, extractClientKey, logStructuredEvent, purgeSharedRateLimitRows } from './rateLimit';
import type { RequestPrincipal } from './types';

export type RoutePolicy =
  | 'public' // no identity needed (login, register, session bootstrap, liveness)
  | 'demo-read' // anyone; reads resolve to the public demo org or the caller's own org
  | 'member-read' // needs a real session (visitor or account); the demo principal is refused
  | 'write' // session + analyst; CSRF checked
  | 'ai-ask' // any authenticated role (incl. viewer) for read-only AI Q&A; AI quota applies
  | 'ai' // write + strict per-principal and per-IP quota (LLM, search, harvest)
  | 'partner' // account (not visitor) with partner role
  | 'system'; // scheduler token, or account admin

export interface PolicyLimits {
  perPrincipal: number;
  perIp: number;
  windowMs: number;
}

const HOUR = 60 * 60 * 1000;
function envInt(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : fallback;
}

export function limitsFor(policy: RoutePolicy): PolicyLimits {
  switch (policy) {
    case 'ai':
    case 'ai-ask':
      return { perPrincipal: envInt('RL_AI_PER_PRINCIPAL_HOUR', 30), perIp: envInt('RL_AI_PER_IP_HOUR', 90), windowMs: HOUR };
    case 'write':
    case 'partner':
    case 'system':
      return { perPrincipal: envInt('RL_WRITE_PER_PRINCIPAL_HOUR', 300), perIp: envInt('RL_WRITE_PER_IP_HOUR', 900), windowMs: HOUR };
    case 'public':
      return { perPrincipal: 0, perIp: envInt('RL_PUBLIC_PER_IP_HOUR', 120), windowMs: HOUR };
    default:
      return { perPrincipal: envInt('RL_READ_PER_PRINCIPAL_HOUR', 3000), perIp: envInt('RL_READ_PER_IP_HOUR', 9000), windowMs: HOUR };
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function deny(status: number, code: string, error: string, headers?: Record<string, string>): NextResponse {
  return NextResponse.json({ error, code }, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function hostOf(value: string | null): string {
  if (!value) return '';
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return '';
  }
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/**
 * CSRF for cookie-authenticated, state-changing requests.
 * Passes with the per-session token (x-csrf-token) or a same-origin proof from the browser
 * (Origin host equals the request host, or Sec-Fetch-Site: same-origin). A present foreign Origin is always rejected.
 */
export function verifyCsrf(req: Request, principal: RequestPrincipal): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return true;
  if (principal.authMode === 'scheduler-token') return true; // bearer token, not an ambient cookie
  const origin = req.headers.get('origin');
  const reqHost = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  if (origin && origin !== 'null') {
    return Boolean(hostOf(origin) && hostOf(origin) === reqHost);
  }
  if (origin === 'null') return false;
  const supplied = req.headers.get('x-csrf-token');
  if (principal.csrfToken && supplied && safeEqual(supplied, principal.csrfToken)) return true;
  return req.headers.get('sec-fetch-site') === 'same-origin';
}

export interface PolicyDecision {
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
}

/** Pure authorization decision (no I/O). Exported for unit tests. */
export function decidePolicy(policy: RoutePolicy, principal: RequestPrincipal): PolicyDecision {
  const isScheduler = principal.authMode === 'scheduler-token';
  if (policy === 'public' || policy === 'demo-read') return { ok: true };
  if (!principal.authenticated) {
    return {
      ok: false,
      status: 401,
      code: 'AUTH_REQUIRED',
      error: 'A session is required. Reload the page to start a visitor session, or sign in.',
    };
  }
  if (policy === 'member-read' || policy === 'ai-ask') return { ok: true };
  if (policy === 'system') {
    if (isScheduler || (!principal.isVisitor && hasRoleAtLeast(principal.role, 'admin'))) return { ok: true };
    return { ok: false, status: 403, code: 'FORBIDDEN', error: 'Administrator access required.' };
  }
  if (policy === 'partner') {
    if (isScheduler) return { ok: true };
    if (principal.isVisitor) {
      return { ok: false, status: 403, code: 'ACCOUNT_REQUIRED', error: 'Create a workspace account to use this feature.' };
    }
    return hasRoleAtLeast(principal.role, 'partner')
      ? { ok: true }
      : { ok: false, status: 403, code: 'FORBIDDEN', error: 'Partner role required.' };
  }
  // write | ai
  if (!hasRoleAtLeast(principal.role, 'analyst')) {
    return { ok: false, status: 403, code: 'FORBIDDEN', error: 'Analyst role required for this action.' };
  }
  return { ok: true };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (req: any, ...rest: any[]) => Promise<Response> | Response;

export function withPolicy<H extends Handler>(routeKey: string, policy: RoutePolicy, handler: H): H {
  const wrapped = async (req: Request, ...rest: unknown[]): Promise<Response> => {
    const limits = limitsFor(policy);
    try {
      const db = await getDb();
      const ip = extractClientKey(req);

      // 1. Abuse control on the cheap key first (IP), before any identity lookup cost.
      // Reads use the cheap in-process limiter (no DB write per GET); everything else uses the shared DB limiter.
      const isRead = policy === 'demo-read' || policy === 'member-read';
      const ipOpts = { maxRequests: limits.perIp, windowMs: limits.windowMs };
      const ipRl = isRead ? checkRateLimit(`${policy}:ip:${ip}`, ipOpts) : await checkSharedRateLimit(db, `${policy}:ip:${ip}`, ipOpts);
      if (!ipRl.allowed) {
        return deny(429, 'RATE_LIMITED', 'Too many requests. Try again later.', { 'Retry-After': String(ipRl.retryAfterSec) });
      }

      // 2. Identity (server-validated; the org always comes from the session, never from the request).
      const principal = await resolvePrincipal(req);

      // 3. Authorization before any handler or mutation logic runs.
      const decision = decidePolicy(policy, principal);
      if (!decision.ok) {
        return deny(decision.status ?? 403, decision.code ?? 'FORBIDDEN', decision.error ?? 'Forbidden');
      }

      // 4. CSRF for cookie-authenticated mutations.
      if (policy !== 'public' && principal.authenticated && !verifyCsrf(req, principal)) {
        return deny(403, 'CSRF_REJECTED', 'Cross-site request rejected.');
      }

      // 5. Per-principal quota for writes and AI.
      if (!isRead && limits.perPrincipal > 0 && principal.authenticated && principal.authMode !== 'scheduler-token') {
        const pRl = await checkSharedRateLimit(db, `${policy}:u:${principal.userId}`, {
          maxRequests: limits.perPrincipal,
          windowMs: limits.windowMs,
        });
        if (!pRl.allowed) {
          return deny(429, 'QUOTA_EXCEEDED', 'Hourly quota reached for this action.', { 'Retry-After': String(pRl.retryAfterSec) });
        }
      }

      if (Math.random() < 0.01) void purgeSharedRateLimitRows(db);
    } catch (err) {
      logStructuredEvent('error', 'route_policy_error', {
        route: routeKey,
        message: err instanceof Error ? err.message : 'unknown',
      });
      return deny(503, 'POLICY_UNAVAILABLE', 'Access policy could not be evaluated. Failing closed.');
    }
    return handler(req, ...rest);
  };
  return wrapped as unknown as H;
}
