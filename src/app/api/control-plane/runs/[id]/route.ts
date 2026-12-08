import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { controlRunLifecycle } from '@/lib/platform/controlPlane';
import { hasRoleAtLeast } from '@/lib/platform/store';

import { withPolicy } from '@/lib/platform/routePolicy';
async function handlePATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot modify research run lifecycle.' },
      { status: 403 }
    );
  }
  const { id } = await context.params;

  let body: {
    action?: 'pause' | 'resume' | 'cancel' | 'approve' | 'reject' | 'retry_dlq';
    note?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body.action) {
    return NextResponse.json({ error: 'Lifecycle action is required.' }, { status: 400 });
  }

  try {
    const run = await controlRunLifecycle(principal, id, body.action, body.note);
    return NextResponse.json({ run });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Run lifecycle update failed.';
    return NextResponse.json({ error: msg }, { status: msg.startsWith('FORBIDDEN') ? 403 : 400 });
  }
}

export const PATCH = withPolicy('PATCH /api/control-plane/runs/[id]', 'write', handlePATCH);
