import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  exportThesisToDocx,
  exportThesisToPdf,
  exportThesisToPptx,
  exportThesisToXlsx,
  exportThesisUniverseCsv,
} from '@/lib/radar/documentExports';
import { ensureThesisHandlersRegistered, getOrgThesis } from '@/lib/radar/thesisGenerator';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const format = (req.nextUrl.searchParams.get('format') || 'pdf').toLowerCase();
  const principal = await resolvePrincipal(req);

  const thesis = await getOrgThesis(principal, id);
  if (!thesis) {
    return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
  }

  const safeSlug = (thesis.slug || thesis.id).replace(/[^a-z0-9_-]/gi, '-');

  try {
    switch (format) {
      case 'pdf': {
        const buf = await exportThesisToPdf(thesis);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}.pdf"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'docx': {
        const buf = await exportThesisToDocx(thesis);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}.docx"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'pptx': {
        const buf = await exportThesisToPptx(thesis);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}.pptx"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'xlsx': {
        const buf = await exportThesisToXlsx(thesis);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}-model.xlsx"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'csv': {
        const csv = exportThesisUniverseCsv(thesis);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}-universe.csv"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'json': {
        return new NextResponse(JSON.stringify(thesis, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="${safeSlug}-v${thesis.version}.json"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      default:
        return NextResponse.json(
          { error: `Unsupported export format "${format}". Supported: pdf, docx, pptx, xlsx, csv, json.` },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Export generation failed.' },
      { status: 500 }
    );
  }
}
