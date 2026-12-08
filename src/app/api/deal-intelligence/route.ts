import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { validateRawTextUpload, validateUploadedFile } from '@/lib/platform/uploadGuard';
import {
  VALID_PRE_READ_NEXT_STEPS,
  createOrOpenDealRoom,
  getDealRoom,
  ingestDocumentIntoDealRoom,
  isValidDealDocumentKind,
  listDealRooms,
  refreshDealRoomPreRead,
  removeDocumentFromDealRoom,
  updateDealRoomPreRead,
  type DealRoomRecord,
} from '@/lib/modules/dealIntelligence';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

const DEAL_ALLOWED_UPLOAD_EXTENSIONS = ['.pdf', '.xlsx', '.docx', '.csv', '.txt', '.md'];

function mapDealErrorStatus(msg: string): number {
  if (msg.startsWith('VERSION_CONFLICT')) return 409;
  if (msg.startsWith('FORBIDDEN')) return 403;
  if (/not found/i.test(msg)) return 404;
  return 400;
}

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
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

  const contentType = req.headers.get('content-type') || '';

  // Direct binary PDF / XLSX / DOCX / CSV / TXT / MD upload via multipart/form-data
  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await req.formData();
      const dealId = String(form.get('dealId') || '').trim();
      const kindRaw = String(form.get('kind') || 'pitch_deck').trim();
      const expectedVersionRaw = form.get('expectedVersion');
      const expectedVersion =
        typeof expectedVersionRaw === 'string' && expectedVersionRaw.trim() !== ''
          ? Number(expectedVersionRaw)
          : undefined;
      const file = form.get('file');

      if (!dealId || !(file instanceof File)) {
        return NextResponse.json(
          { error: 'dealId and uploaded file are required.' },
          { status: 400 }
        );
      }
      if (!isValidDealDocumentKind(kindRaw)) {
        return NextResponse.json(
          { error: `Invalid document kind "${kindRaw}".` },
          { status: 400 }
        );
      }

      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const validation = await validateUploadedFile(
        { name: file.name, type: file.type, size: file.size, buffer },
        { allowedExtensions: DEAL_ALLOWED_UPLOAD_EXTENSIONS }
      );
      if (!validation.ok) {
        return NextResponse.json({ error: validation.error }, { status: validation.status });
      }

      const result = await ingestDocumentIntoDealRoom(principal, {
        dealId,
        name: validation.safeName,
        kind: kindRaw,
        mimeType: file.type,
        buffer,
        expectedVersion:
          typeof expectedVersion === 'number' && Number.isFinite(expectedVersion)
            ? expectedVersion
            : undefined,
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process uploaded deal file.';
      return NextResponse.json({ error: msg }, { status: mapDealErrorStatus(msg) });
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
        linkedThesisTitle:
          typeof body.linkedThesisTitle === 'string' ? body.linkedThesisTitle : undefined,
      });
      return NextResponse.json(
        { dealRoom, storageDurability: getStorageDurabilityMeta() },
        { status: 201 }
      );
    }

    if (action === 'ingest_text') {
      const dealId = String(body.dealId || '').trim();
      const name = String(body.name || 'Uploaded Notes.txt').trim();
      const kindRaw = String(body.kind || 'founder_call_notes').trim();
      if (!dealId) {
        return NextResponse.json({ error: 'dealId is required.' }, { status: 400 });
      }
      if (!isValidDealDocumentKind(kindRaw)) {
        return NextResponse.json(
          { error: `Invalid document kind "${kindRaw}".` },
          { status: 400 }
        );
      }
      const rawTextCheck = validateRawTextUpload(
        typeof body.rawText === 'string' ? body.rawText : '',
        500_000
      );
      if (!rawTextCheck.ok) {
        return NextResponse.json({ error: rawTextCheck.error }, { status: rawTextCheck.status });
      }

      const result = await ingestDocumentIntoDealRoom(principal, {
        dealId,
        name: name || 'Uploaded Notes.txt',
        kind: kindRaw,
        mimeType: name.toLowerCase().endsWith('.csv') ? 'text/csv' : 'text/plain',
        rawText: rawTextCheck.text,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
      });
      return NextResponse.json({
        ...result,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'remove_document') {
      const dealId = String(body.dealId || '').trim();
      const documentId = String(body.documentId || '').trim();
      if (!dealId || !documentId) {
        return NextResponse.json(
          { error: 'dealId and documentId are required.' },
          { status: 400 }
        );
      }
      const dealRoom = await removeDocumentFromDealRoom(principal, {
        dealId,
        documentId,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
      });
      return NextResponse.json({
        dealRoom,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'refresh_preread') {
      const dealId = String(body.dealId || '').trim();
      if (!dealId) {
        return NextResponse.json({ error: 'dealId is required.' }, { status: 400 });
      }
      const dealRoom = await refreshDealRoomPreRead(principal, {
        dealId,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
      });
      return NextResponse.json({
        dealRoom,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    if (action === 'update_preread') {
      const dealId = String(body.dealId || '').trim();
      if (!dealId) {
        return NextResponse.json({ error: 'dealId is required.' }, { status: 400 });
      }
      if (
        body.suggestedNextStep !== undefined &&
        (typeof body.suggestedNextStep !== 'string' ||
          !VALID_PRE_READ_NEXT_STEPS.has(body.suggestedNextStep))
      ) {
        return NextResponse.json(
          { error: `Invalid suggestedNextStep "${String(body.suggestedNextStep)}".` },
          { status: 400 }
        );
      }
      const dealRoom = await updateDealRoomPreRead(principal, {
        dealId,
        expectedVersion:
          typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
        executiveTakeaway:
          typeof body.executiveTakeaway === 'string' ? body.executiveTakeaway : undefined,
        strengths: Array.isArray(body.strengths) ? (body.strengths as string[]) : undefined,
        concerns: Array.isArray(body.concerns) ? (body.concerns as string[]) : undefined,
        suggestedNextStep: body.suggestedNextStep as
          | DealRoomRecord['partnerPreRead']['suggestedNextStep']
          | undefined,
        linkedThesisId:
          body.linkedThesisId === null || typeof body.linkedThesisId === 'string'
            ? body.linkedThesisId
            : undefined,
        linkedThesisTitle:
          body.linkedThesisTitle === null || typeof body.linkedThesisTitle === 'string'
            ? body.linkedThesisTitle
            : undefined,
      });
      return NextResponse.json({
        dealRoom,
        storageDurability: getStorageDurabilityMeta(),
      });
    }

    return NextResponse.json({ error: `Unsupported action "${action}".` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Deal Intelligence error';
    return NextResponse.json({ error: msg }, { status: mapDealErrorStatus(msg) });
  }
}

export const GET = withPolicy('GET /api/deal-intelligence', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/deal-intelligence', 'write', handlePOST);
