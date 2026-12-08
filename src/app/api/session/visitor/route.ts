// Starts (or resumes) an isolated anonymous visitor session. No login, no password, no client-supplied org.
// The server generates the visitor org, signs the cookie, and expires it. Idempotent for a valid session.
import { NextRequest, NextResponse } from 'next/server';
import { createVisitorSession, purgeExpiredVisitors, resolvePrincipal, setSessionCookie } from '@/lib/platform/auth';
import { getDb } from '@/lib/platform/db';
import { checkSharedRateLimit, extractClientKey } from '@/lib/platform/rateLimit';
import { withPolicy } from '@/lib/platform/routePolicy';

export const runtime = 'nodejs';

const NEW_VISITORS_PER_IP_PER_HOUR = Number(process.env.RL_NEW_VISITORS_PER_IP_HOUR) || 20;

function publicView(p: { userId: string; orgId: string; orgName: string; role: string; isVisitor?: boolean; csrfToken?: string; displayName: string }) {
  return {
    ok: true,
    isVisitor: Boolean(p.isVisitor),
    displayName: p.displayName,
    orgName: p.orgName,
    role: p.role,
    csrfToken: p.csrfToken,
  };
}

async function handlePOST(req: NextRequest) {
  const existing = await resolvePrincipal(req);
  if (existing.authenticated) {
    return NextResponse.json(publicView(existing), { headers: { 'Cache-Control': 'no-store' } });
  }

  const db = await getDb();
  const rl = await checkSharedRateLimit(db, `visitor-new:${extractClientKey(req)}`, {
    maxRequests: NEW_VISITORS_PER_IP_PER_HOUR,
    windowMs: 60 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many new sessions from this address. Try again later.', code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const { principal, signedToken } = await createVisitorSession();
  void purgeExpiredVisitors(10).catch(() => undefined);
  const res = NextResponse.json(publicView(principal), { status: 201, headers: { 'Cache-Control': 'no-store' } });
  setSessionCookie(res, signedToken);
  return res;
}

export const POST = withPolicy('POST /api/session/visitor', 'public', handlePOST);
