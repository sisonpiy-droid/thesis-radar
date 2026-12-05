// Project Ascension V4 — Provider Readiness & Connection Testing API (Section 32)
import { NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { SHARED_V4_AGENT_CONTRACTS } from '@/lib/platform/agentContracts';
import { getProviderReadinessMatrix, testProviderConnection } from '@/lib/platform/providerConfig';

export async function GET(request: Request) {
  const principal = await resolvePrincipal(request);
  const matrix = getProviderReadinessMatrix();
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    ...matrix,
    agentContracts: SHARED_V4_AGENT_CONTRACTS,
  });
}

export async function POST(request: Request) {
  const principal = await resolvePrincipal(request);
  if (principal.authenticated) {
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
