// Project Ascension V4 — Provider Readiness & Connection Testing API (Section 32)
import { NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { SHARED_V4_AGENT_CONTRACTS } from '@/lib/platform/agentContracts';
import { getProviderReadinessMatrix, testProviderConnection } from '@/lib/platform/providerConfig';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handleGET(request: Request) {
  const principal = await resolvePrincipal(request);
  const matrix = getProviderReadinessMatrix();
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    ...matrix,
    agentContracts: SHARED_V4_AGENT_CONTRACTS,
  });
}

async function handlePOST(request: Request) {
  const principal = await resolvePrincipal(request);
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
  try {
    const body = (await request.json()) as { providerKey?: string };
    const key = String(body.providerKey || '').trim();
    if (!key) {
      return NextResponse.json({ error: 'providerKey is required.' }, { status: 400 });
    }
    const result = await testProviderConnection(key);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Provider test failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/providers', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/providers', 'write', handlePOST);
