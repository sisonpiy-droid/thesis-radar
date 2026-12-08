import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  createOrSaveIcPack,
  getIcPack,
  listIcPacks,
  refreshIcPackFromSources,
  type IcPackSections,
} from '@/lib/modules/icPacks';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

function sanitizeSectionsPatch(raw: unknown): Partial<IcPackSections> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const out: Partial<IcPackSections> = {};
  const strKeys: Array<Exclude<keyof IcPackSections, 'diligenceQuestions'>> = [
    'companyOverview',
    'marketOpportunity',
    'investmentThesis',
    'competition',
    'businessModel',
    'tractionAndUnitEconomics',
    'commercialSignals',
    'mandateFit',
    'risks',
    'recommendation',
    'suggestedNextStep',
  ];
  for (const k of strKeys) {
    if (typeof obj[k] === 'string') {
      out[k] = obj[k] as string;
    }
  }
  if (Array.isArray(obj.diligenceQuestions)) {
    out.diligenceQuestions = obj.diligenceQuestions
      .map((q) => String(q ?? '').trim())
      .filter(Boolean)
      .slice(0, 20);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

async function handleGET(req: NextRequest) {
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

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Forbidden cross-origin request.' },
      { status: 403 }
    );
  }

  const principal = await resolvePrincipal(req);
  {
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
    if (body.action === 'refresh_from_sources') {
      const packId = typeof body.id === 'string' ? body.id.trim() : '';
      if (!packId) {
        return NextResponse.json(
          { error: 'Pack id is required for refresh_from_sources.' },
          { status: 400 }
        );
      }
      const pack = await refreshIcPackFromSources(principal, packId, {
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
        linkedThesisId:
          typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
        linkedDealId:
          typeof body.linkedDealId === 'string' ? body.linkedDealId : undefined,
        linkedModelId:
          typeof body.linkedModelId === 'string' ? body.linkedModelId : undefined,
      });
      return NextResponse.json(
        { pack, refreshed: true, storageDurability: getStorageDurabilityMeta() },
        { status: 200 }
      );
    }

    const pack = await createOrSaveIcPack(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
      companyName: typeof body.companyName === 'string' ? body.companyName : undefined,
      sector: typeof body.sector === 'string' ? body.sector : undefined,
      linkedThesisId: typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
      linkedDealId: typeof body.linkedDealId === 'string' ? body.linkedDealId : undefined,
      linkedModelId: typeof body.linkedModelId === 'string' ? body.linkedModelId : undefined,
      sections: sanitizeSectionsPatch(body.sections),
      expectedVersion: typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
    });
    return NextResponse.json(
      { pack, storageDurability: getStorageDurabilityMeta() },
      { status: body.id ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save IC Pack.';
    const status = msg.startsWith('VERSION_CONFLICT')
      ? 409
      : msg.startsWith('FORBIDDEN')
        ? 403
        : msg.startsWith('NOT_FOUND')
          ? 404
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export const GET = withPolicy('GET /api/ic-packs', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/ic-packs', 'write', handlePOST);
