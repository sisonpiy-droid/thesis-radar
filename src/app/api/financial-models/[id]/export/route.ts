import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import { sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import {
  FINANCIAL_MODEL_RECORD_TYPE,
  generateFinancialModelXlsxBuffer,
  getFinancialModel,
} from '@/lib/modules/financialModelling';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(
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
  const safeBase = sanitizeExportFilename(
    model.companyName || model.title || 'financial-model',
    'financial-model'
  )
    .toLowerCase()
    .slice(0, 42) || 'financial-model';
  const fileName = `${safeBase}-v${model.version}.xlsx`;

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'financial_model.exported',
    resourceType: FINANCIAL_MODEL_RECORD_TYPE,
    resourceId: model.id,
    details: {
      fileName,
      version: model.version,
      activeCase: model.activeCase,
      title: model.title,
    },
  });

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    },
  });
}

export const GET = withPolicy('GET /api/financial-models/[id]/export', 'demo-read', handleGET);
