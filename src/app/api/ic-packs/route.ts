import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  createOrSaveIcPack,
  getIcPack,
  listIcPacks,
  type IcPackSections,
} from '@/lib/modules/icPacks';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const packId = searchParams?.get('packId');

  if (packId) {
    const pack = await getIcPack(principal, packId);
    if (!pack) return NextResponse.json({ error: 'IC Pack not found.' }, { status: 404 });
    return NextResponse.json({
      pack,
      storageDurability: getStorageDurabilityMeta(),
    });
  }

  const packs = await listIcPacks(principal);
  return NextResponse.json({
    packs,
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
        { error: err instanceof Error ? err.message : 'Forbidden' },
        { status: 403 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  try {
    const pack = await createOrSaveIcPack(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
      companyName: typeof body.companyName === 'string' ? body.companyName : undefined,
      sector: typeof body.sector === 'string' ? body.sector : undefined,
      linkedThesisId: typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
      linkedDealId: typeof body.linkedDealId === 'string' ? body.linkedDealId : undefined,
      linkedModelId: typeof body.linkedModelId === 'string' ? body.linkedModelId : undefined,
      sections: (body.sections as Partial<IcPackSections>) || undefined,
      expectedVersion: typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
    });
    return NextResponse.json(
      { pack, storageDurability: getStorageDurabilityMeta() },
      { status: body.id ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save IC Pack.';
    const status = msg.startsWith('VERSION_CONFLICT') ? 409 : msg.startsWith('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
