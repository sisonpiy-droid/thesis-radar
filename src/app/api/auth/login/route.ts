import { NextRequest, NextResponse } from 'next/server';
import { loginWithPassword, setSessionCookie } from '@/lib/platform/auth';
import { checkRateLimit, extractClientKey } from '@/lib/platform/rateLimit';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handlePOST(req: NextRequest) {
  let body: { email?: string; password?: string; orgId?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string; orgId?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const clientKey = extractClientKey(req);
  const normalizedEmail = (body.email || '').trim().toLowerCase().slice(0, 120) || 'unknown';
  const rl = checkRateLimit(`auth:login:${clientKey}:${normalizedEmail}`, {
    maxRequests: 25,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many login attempts. Please wait and try again.',
        code: 'RATE_LIMITED',
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      }
    );
  }

  try {
    const { principal, signedToken } = await loginWithPassword({
      email: body.email || '',
      password: body.password || '',
      orgId: body.orgId,
    });
    const res = NextResponse.json({ principal });
    setSessionCookie(res, signedToken);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Login failed.' },
      { status: 401 }
    );
  }
}

export const POST = withPolicy('POST /api/auth/login', 'public', handlePOST);
