import { NextRequest, NextResponse } from 'next/server';
import { registerUserAndOrg, setSessionCookie } from '@/lib/platform/auth';
import { checkRateLimit, extractClientKey } from '@/lib/platform/rateLimit';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handlePOST(req: NextRequest) {
  const clientKey = extractClientKey(req);
  const rl = checkRateLimit(`auth:register:${clientKey}`, {
    maxRequests: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many registration attempts. Please wait and try again.',
        code: 'RATE_LIMITED',
        retryAfterSec: rl.retryAfterSec,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec) },
      }
    );
  }

  let body: { email?: string; password?: string; displayName?: string; orgName?: string };
  try {
    body = (await req.json()) as {
      email?: string;
      password?: string;
      displayName?: string;
      orgName?: string;
    };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const { principal, signedToken } = await registerUserAndOrg({
      email: body.email || '',
      password: body.password || '',
      displayName: body.displayName || '',
      orgName: body.orgName || '',
    });
    const res = NextResponse.json({ principal }, { status: 201 });
    setSessionCookie(res, signedToken);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Registration failed.' },
      { status: 400 }
    );
  }
}

export const POST = withPolicy('POST /api/auth/register', 'public', handlePOST);
