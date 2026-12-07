import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  createOrOpenDealRoom,
  getDealRoom,
  ingestDocumentIntoDealRoom,
  listDealRooms,
  updateDealRoomPreRead,
  type DealDocumentKind,
} from '@/lib/modules/dealIntelligence';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const dealId = searchParams?.get('dealId');

  if (dealId) {
    const dealRoom = await getDealRoom(principal, dealId);
    if (!dealRoom) return NextResponse.json({ error: 'Deal Room not found.' }, { status: 404 });
    return NextResponse.json({
      dealRoom,
      storageDurability: getStorageDurabilityMeta(),
    });
  }

  const dealRooms = await listDealRooms(principal);
  return NextResponse.json({
    dealRooms,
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

  const contentType = req.headers.get('content-type') || '';

  // Support direct binary PDF / XLSX / CSV / TXT upload via multipart/form-data
  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await req.formData();
      const dealId = String(form.get('dealId') || '').trim();
      const kind = (String(form.get('kind') || 'pitch_deck') as DealDocumentKind);
      const file = form.get('file');
      if (!dealId || !(file instanceof File)) {
        return NextResponse.json({ error: 'dealId and uploaded file are required.' }, { status: 400 });
      }
      if (file.size > 12 * 1024 * 1024) {
        return NextResponse.json({ error: 'File exceeds 12 MB limit.' }, { status: 413 });
      }
      const arrayBuf = await file.arrayBuffer();
      const result = await ingestDocumentIntoDealRoom(principal, {
        dealId,
        name: file.name,
        kind,
        mimeType: file.type,
        buffer: Buffer.from(arrayBuf),
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process uploaded deal file.';
      return NextResponse.json({ error: msg }, { status: 400 });
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const action = String(body.action || 'create');
  try {
    if (action === 'create') {
      const companyName = String(body.companyName || '').trim();
      if (!companyName) {
        return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
      }
      const dealRoom = await createOrOpenDealRoom(principal, {
        companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
        companyName,
        sector: typeof body.sector === 'string' ? body.sector : undefined,
        geography: typeof body.geography === 'string' ? body.geography : 'India',
        stage: typeof body.stage === 'string' ? body.stage : undefined,
        linkedThesisId: typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
        linkedThesisTitle: typeof body.linkedThesisTitle === 'string' ? body.linkedThesisTitle : undefined,
      });
      return NextResponse.json(
        { dealRoom, storageDurability: getStorageDurabilityMeta() },
        { status: 201 }
      );
    }

    if (action === 'ingest_text') {
      const dealId = String(body.dealId || '').trim();
      const name = String(body.name || 'Uploaded Notes.txt').trim();
      const rawText = String(body.rawText || '').trim();
      const kind = (String(body.kind || 'founder_call_notes') as DealDocumentKind);
      if (!dealId || !rawText) {
        return NextResponse.json({ error: 'dealId and rawText are required.' }, { status: 400 });
      }
      const result = await ingestDocumentIntoDealRoom(principal, {
        dealId,
        name,
        kind,
        mimeType: name.toLowerCase().endsWith('.csv') ? 'text/csv' : 'text/plain',
        rawText,
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'update_preread') {
      const dealId = String(body.dealId || '').trim();
      if (!dealId) {
        return NextResponse.json({ error: 'dealId is required.' }, { status: 400 });
      }
      const dealRoom = await updateDealRoomPreRead(principal, {
        dealId,
        expectedVersion: typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
        executiveTakeaway: typeof body.executiveTakeaway === 'string' ? body.executiveTakeaway : undefined,
        strengths: Array.isArray(body.strengths) ? (body.strengths as string[]) : undefined,
        concerns: Array.isArray(body.concerns) ? (body.concerns as string[]) : undefined,
        suggestedNextStep: body.suggestedNextStep as
          | 'Advance to Partner Meeting'
          | 'Targeted Diligence First'
          | 'Watchlist'
          | 'Pass'
          | undefined,
        linkedThesisId: typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
        linkedThesisTitle: typeof body.linkedThesisTitle === 'string' ? body.linkedThesisTitle : undefined,
      });
      return NextResponse.json({
        dealRoom,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    return NextResponse.json({ error: `Unsupported action "${action}".` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Deal Intelligence error';
    const status = msg.startsWith('VERSION_CONFLICT') ? 409 : msg.startsWith('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
