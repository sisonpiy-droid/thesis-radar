import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie, logoutSession } from '@/lib/platform/auth';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handlePOST(req: NextRequest) {
  await logoutSession(req);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}

export const POST = withPolicy('POST /api/auth/logout', 'public', handlePOST);
