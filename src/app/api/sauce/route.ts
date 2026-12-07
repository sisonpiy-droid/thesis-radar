// Sauce Desk API: firm profile and saved diligence inputs. Thesis generation reuses POST /api/theses.
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { applyWorkspaceAction, getWorkspace, saveWorkspace, type WorkspaceAction } from '@/lib/radar/sauce/workspace';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  return NextResponse.json({
    authenticated: principal.authenticated,
    orgName: principal.orgName,
    workspace: await getWorkspace(principal),
    storageDurability: getStorageDurabilityMeta(),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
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
