import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  generateFinancialModelXlsxBuffer,
  getFinancialModel,
} from '@/lib/modules/financialModelling';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const principal = await resolvePrincipal(req);
  const { id } = await context.params;
  const model = await getFinancialModel(principal, id);
  if (!model) {
    return NextResponse.json({ error: 'Financial model not found.' }, { status: 404 });
  }

  const buffer = await generateFinancialModelXlsxBuffer(model);
  const safeName =
    (model.companyName || model.title || 'financial-model')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 42) || 'financial-model';

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${safeName}-v${model.version}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
