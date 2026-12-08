// Sauce Desk API: firm profile and saved diligence inputs. Thesis generation reuses POST /api/theses.
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { applyWorkspaceAction, getWorkspace, saveWorkspace, type WorkspaceAction } from '@/lib/radar/sauce/workspace';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  return NextResponse.json({
    authenticated: principal.authenticated,
    orgName: principal.orgName,
    workspace: await getWorkspace(principal),
    storageDurability: getStorageDurabilityMeta(),
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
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
  let body: WorkspaceAction & { expectedVersion?: number };
  try {
    body = (await req.json()) as WorkspaceAction & { expectedVersion?: number };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  try {
    const saved = await saveWorkspace(
      principal,
      applyWorkspaceAction(await getWorkspace(principal), body),
      {
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
        actionName: body.action,
      }
    );
    const storageDurability = getStorageDurabilityMeta();
    return NextResponse.json(
      { workspace: saved, storageDurability },
      { headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Update failed.';
    const status = msg.includes('VERSION_CONFLICT')
      ? 409
      : msg.includes('FORBIDDEN')
        ? 403
        : 400;
    return NextResponse.json({ error: msg, code: msg.includes('VERSION_CONFLICT') ? 'VERSION_CONFLICT' : undefined }, { status });
  }
}

export const GET = withPolicy('GET /api/sauce', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/sauce', 'write', handlePOST);
