import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  configureAndTestIntegration,
  listOrgIntegrations,
} from '@/lib/platform/integrations';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const integrations = await listOrgIntegrations(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    integrations,
  });
}

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  {
    try {
      assertRole(principal, 'partner');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Forbidden' },
        { status: 403 }
      );
    }
  }

  let body: {
    provider?: string;
    credentials?: Record<string, string>;
    fieldMapping?: Record<string, string>;
    webhookSecret?: string;
    disconnect?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body.provider) {
    return NextResponse.json({ error: 'provider is required.' }, { status: 400 });
  }

  try {
    const connection = await configureAndTestIntegration(principal, {
      provider: body.provider,
      credentials: body.credentials,
      fieldMapping: body.fieldMapping,
      webhookSecret: body.webhookSecret,
      disconnect: body.disconnect,
    });
    return NextResponse.json({ integration: connection });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Integration configuration failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/integrations', 'member-read', handleGET);

export const POST = withPolicy('POST /api/integrations', 'partner', handlePOST);
