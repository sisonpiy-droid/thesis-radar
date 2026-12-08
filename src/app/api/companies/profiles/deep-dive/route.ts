// ThesisRadar V5 — Feature #1: 1-Click Live Startup Deep-Dive API (Firecrawl + Exa + Gemini)
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { runCompanyDeepDiveV5 } from '@/lib/radar/companyDeepDiveV5';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Cross-origin request rejected.' },
      { status: 403 }
    );
  }

  const principal = await resolvePrincipal(req);
  // Preserve guest-sandbox access while strictly enforcing analyst+ RBAC for authenticated org users
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const profileId = typeof body.profileId === 'string' ? body.profileId.trim() : undefined;
  const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : undefined;
  if (!profileId && !companyName) {
    return NextResponse.json(
      { error: 'Either profileId or companyName is required for company deep-dive.' },
      { status: 400 }
    );
  }

  try {
    const result = await runCompanyDeepDiveV5(principal, {
      profileId,
      companyName,
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : undefined,
      sector: typeof body.sector === 'string' ? body.sector.trim() : undefined,
      geography: typeof body.geography === 'string' ? body.geography.trim() : undefined,
      disableLiveNetwork: body.disableLiveNetwork === true,
      disableLiveLlm: body.disableLiveLlm === true,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Company deep-dive failed.';
    const status = message.startsWith('NOT_FOUND:') ? 404 : 400;
    return NextResponse.json({ error: message.replace(/^NOT_FOUND:\s*/, '') }, { status });
  }
}

export const POST = withPolicy('POST /api/companies/profiles/deep-dive', 'ai', handlePOST);
