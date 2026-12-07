import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  INDIA_COMMERCIAL_CHANNELS,
  addManualCommercialObservation,
  getCommercialSignalProfile,
  linkCommercialProfileToThesis,
  listCommercialSignalProfiles,
  scanCommercialSignalsForCompany,
  type CommercialChannelKey,
  type SignalCategory,
  type SignalObservationStatus,
} from '@/lib/modules/commercialSignals';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const companyId = searchParams?.get('companyId');

  if (companyId) {
    const profile = await getCommercialSignalProfile(principal, companyId);
    return NextResponse.json({
      profile,
      channels: INDIA_COMMERCIAL_CHANNELS,
      storageDurability: getStorageDurabilityMeta(),
    });
  }

  const profiles = await listCommercialSignalProfiles(principal);
  return NextResponse.json({
    profiles,
    channels: INDIA_COMMERCIAL_CHANNELS,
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

  const action = String(body.action || 'scan');
  try {
    if (action === 'scan') {
      const companyName = String(body.companyName || '').trim();
      if (!companyName) {
        return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
      }
      const result = await scanCommercialSignalsForCompany(principal, {
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        companyName,
        sector: typeof body.sector === 'string' ? body.sector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : undefined,
        thesisId: typeof body.thesisId === 'string' ? body.thesisId : undefined,
        channels: Array.isArray(body.channels) ? (body.channels as CommercialChannelKey[]) : undefined,
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'add_observation') {
      const profile = await addManualCommercialObservation(principal, {
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        companyName: String(body.companyName || ''),
        sector: typeof body.sector === 'string' ? body.sector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        channel: String(body.channel || 'amazon_india') as CommercialChannelKey,
        category: typeof body.category === 'string' ? (body.category as SignalCategory) : undefined,
        status: typeof body.status === 'string' ? (body.status as SignalObservationStatus) : 'observed',
        summary: String(body.summary || ''),
        evidenceMetric: typeof body.evidenceMetric === 'string' ? body.evidenceMetric : undefined,
        sourceName: String(body.sourceName || ''),
        sourceUrl: typeof body.sourceUrl === 'string' ? body.sourceUrl : undefined,
        confidence: (body.confidence as 'high' | 'medium' | 'low') || 'high',
        limitations: typeof body.limitations === 'string' ? body.limitations : undefined,
        thesisId: typeof body.thesisId === 'string' ? body.thesisId : undefined,
        expectedVersion: typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
      });
      return NextResponse.json({
        profile,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'link_thesis') {
      const companyId = String(body.companyId || '').trim();
      const thesisId = String(body.thesisId || '').trim();
      if (!companyId || !thesisId) {
        return NextResponse.json({ error: 'companyId and thesisId are required.' }, { status: 400 });
      }
      const profile = await linkCommercialProfileToThesis(principal, companyId, thesisId);
      return NextResponse.json({
        profile,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    return NextResponse.json({ error: `Unsupported action "${action}".` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Commercial Signal operation failed';
    const status = msg.startsWith('VERSION_CONFLICT') ? 409 : msg.startsWith('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
