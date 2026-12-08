import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { isSafeHttpUrl } from '@/lib/platform/uploadGuard';
import {
  INDIA_COMMERCIAL_CHANNELS,
  addManualCommercialObservation,
  getCommercialSignalProfile,
  isValidCommercialChannel,
  isValidSignalCategory,
  isValidSignalConfidence,
  isValidSignalNature,
  isValidSignalStatus,
  linkCommercialProfileToThesis,
  listCommercialSignalProfiles,
  scanCommercialSignalsForCompany,
  unlinkCommercialProfileFromThesis,
  type CommercialChannelKey,
} from '@/lib/modules/commercialSignals';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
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

async function handlePOST(req: NextRequest) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason || 'Forbidden origin.' }, { status: 403 });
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

  const action = String(body.action || 'scan');
  try {
    if (action === 'scan') {
      const companyName = String(body.companyName || '').trim();
      if (!companyName) {
        return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
      }
      const websiteUrl = typeof body.websiteUrl === 'string' ? body.websiteUrl.trim() : undefined;
      if (websiteUrl && !isSafeHttpUrl(websiteUrl)) {
        return NextResponse.json(
          { error: 'Invalid websiteUrl: only http:// and https:// URLs are allowed.' },
          { status: 400 }
        );
      }

      let validatedChannels: CommercialChannelKey[] | undefined;
      if (body.channels !== undefined) {
        if (!Array.isArray(body.channels) || body.channels.length === 0) {
          return NextResponse.json(
            { error: 'channels must be a non-empty array of valid channel keys.' },
            { status: 400 }
          );
        }
        const bad = body.channels.filter((c) => !isValidCommercialChannel(c));
        if (bad.length > 0) {
          return NextResponse.json(
            { error: `Invalid channel value(s): ${bad.map(String).join(', ')}.` },
            { status: 400 }
          );
        }
        validatedChannels = body.channels as CommercialChannelKey[];
      }

      const result = await scanCommercialSignalsForCompany(principal, {
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        companyName,
        sector: typeof body.sector === 'string' ? body.sector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        websiteUrl: websiteUrl || undefined,
        thesisId: typeof body.thesisId === 'string' ? body.thesisId : undefined,
        channels: validatedChannels,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'add_observation') {
      const channelRaw = body.channel === undefined ? 'amazon_india' : body.channel;
      if (!isValidCommercialChannel(channelRaw)) {
        return NextResponse.json(
          { error: `Invalid channel "${String(channelRaw)}".` },
          { status: 400 }
        );
      }

      const statusRaw = body.status === undefined ? 'observed' : body.status;
      if (!isValidSignalStatus(statusRaw)) {
        return NextResponse.json(
          { error: `Invalid status "${String(statusRaw)}".` },
          { status: 400 }
        );
      }

      const confidenceRaw = body.confidence === undefined ? 'high' : body.confidence;
      if (!isValidSignalConfidence(confidenceRaw)) {
        return NextResponse.json(
          { error: `Invalid confidence "${String(confidenceRaw)}".` },
          { status: 400 }
        );
      }

      if (body.category !== undefined && !isValidSignalCategory(body.category)) {
        return NextResponse.json(
          { error: `Invalid category "${String(body.category)}".` },
          { status: 400 }
        );
      }

      if (body.signalNature !== undefined && !isValidSignalNature(body.signalNature)) {
        return NextResponse.json(
          { error: `Invalid signalNature "${String(body.signalNature)}".` },
          { status: 400 }
        );
      }

      const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : undefined;
      if (sourceUrl && !isSafeHttpUrl(sourceUrl)) {
        return NextResponse.json(
          { error: 'Invalid sourceUrl: only http:// and https:// URLs are allowed.' },
          { status: 400 }
        );
      }

      const profile = await addManualCommercialObservation(principal, {
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        companyName: String(body.companyName || ''),
        sector: typeof body.sector === 'string' ? body.sector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        channel: channelRaw,
        category: body.category,
        status: statusRaw,
        signalNature: body.signalNature,
        summary: String(body.summary || ''),
        evidenceMetric: typeof body.evidenceMetric === 'string' ? body.evidenceMetric : undefined,
        sourceName: String(body.sourceName || ''),
        sourceUrl: sourceUrl || undefined,
        sourcePublishedAt:
          typeof body.sourcePublishedAt === 'string' ? body.sourcePublishedAt : undefined,
        confidence: confidenceRaw,
        limitations: typeof body.limitations === 'string' ? body.limitations : undefined,
        thesisId: typeof body.thesisId === 'string' ? body.thesisId : undefined,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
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
        return NextResponse.json(
          { error: 'companyId and thesisId are required.' },
          { status: 400 }
        );
      }
      const profile = await linkCommercialProfileToThesis(
        principal,
        companyId,
        thesisId,
        typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined
      );
      return NextResponse.json({
        profile,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'unlink_thesis') {
      const companyId = String(body.companyId || '').trim();
      const thesisId = String(body.thesisId || '').trim();
      if (!companyId || !thesisId) {
        return NextResponse.json(
          { error: 'companyId and thesisId are required.' },
          { status: 400 }
        );
      }
      const profile = await unlinkCommercialProfileFromThesis(
        principal,
        companyId,
        thesisId,
        typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined
      );
      return NextResponse.json({
        profile,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    return NextResponse.json({ error: `Unsupported action "${action}".` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Commercial Signal operation failed';
    const status = msg.startsWith('VERSION_CONFLICT')
      ? 409
      : msg.startsWith('FORBIDDEN')
        ? 403
        : /not found/i.test(msg)
          ? 404
          : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}

export const GET = withPolicy('GET /api/commercial-signals', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/commercial-signals', 'ai', handlePOST);
