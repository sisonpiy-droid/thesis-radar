import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import { exportIcPackArtifact, type IcPackExportFormat } from '@/lib/modules/icPacks';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

const ALLOWED_EXPORT_FORMATS = new Set<IcPackExportFormat>([
  'preread-pdf',
  'deck-pptx',
  'model-xlsx',
]);

async function handleGET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const principal = await resolvePrincipal(req);
  const { id } = await context.params;
  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const rawFormat = searchParams?.get('format');
  const formatCandidate =
    rawFormat === null || rawFormat.trim() === '' ? 'preread-pdf' : rawFormat.trim().toLowerCase();

  if (!ALLOWED_EXPORT_FORMATS.has(formatCandidate as IcPackExportFormat)) {
    return NextResponse.json(
      {
        error: `Unsupported IC Pack export format "${rawFormat}". Allowed formats: preread-pdf, deck-pptx, model-xlsx.`,
      },
      { status: 400 }
    );
  }

  const format = formatCandidate as IcPackExportFormat;

  try {
    const out = await exportIcPackArtifact(principal, id, format);
    const extIdx = out.fileName.lastIndexOf('.');
    const basePart = extIdx > 0 ? out.fileName.slice(0, extIdx) : out.fileName;
    const extPart = extIdx > 0 ? out.fileName.slice(extIdx) : '';
    const safeDownloadName = `${sanitizeExportFilename(basePart, 'ic-pack')}${extPart}`;

    return new NextResponse(new Uint8Array(out.buffer), {
      status: 200,
      headers: {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename="${safeDownloadName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Export failed.';
    return NextResponse.json({ error: msg }, { status: msg.includes('not found') ? 404 : 400 });
  }
}

export const GET = withPolicy('GET /api/ic-packs/[id]/export', 'demo-read', handleGET);
