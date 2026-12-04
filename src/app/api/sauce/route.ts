// Sauce Desk API: firm profile and saved diligence inputs. Thesis generation reuses POST /api/theses.
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { applyWorkspaceAction, getWorkspace, saveWorkspace, type WorkspaceAction } from '@/lib/radar/sauce/workspace';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated) {
    return NextResponse.json({ authenticated: false, workspace: { firm: null, play: {}, kill: {} } });
  }
  return NextResponse.json({ authenticated: true, orgName: principal.orgName, workspace: await getWorkspace(principal) });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Analyst role required.' }, { status: principal.authenticated ? 403 : 401 });
  }
  let body: WorkspaceAction;
  try {
    body = (await req.json()) as WorkspaceAction;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  try {
    const saved = await saveWorkspace(principal, applyWorkspaceAction(await getWorkspace(principal), body));
    return NextResponse.json({ workspace: saved });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Update failed.' }, { status: 400 });
  }
}
