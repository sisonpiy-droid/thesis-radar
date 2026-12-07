import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { exportIcPackArtifact, type IcPackExportFormat } from '@/lib/modules/icPacks';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const principal = await resolvePrincipal(req);
  const { id } = await context.params;
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const rawFormat = searchParams?.get('format') || 'preread-pdf';
  const format: IcPackExportFormat =
    rawFormat === 'deck-pptx' || rawFormat === 'model-xlsx' ? rawFormat : 'preread-pdf';

  try {
    const out = await exportIcPackArtifact(principal, id, format);
    return new NextResponse(new Uint8Array(out.buffer), {
      status: 200,
      headers: {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename="${out.fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Export failed.';
    return NextResponse.json({ error: msg }, { status: msg.includes('not found') ? 404 : 400 });
  }
}
