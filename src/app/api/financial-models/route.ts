import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  getFinancialModel,
  listFinancialModels,
  saveFinancialModel,
  type FinancialModelInputs,
  type ModelAssumptionSource,
} from '@/lib/modules/financialModelling';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const searchParams = req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const modelId = searchParams?.get('modelId');

  if (modelId) {
    const model = await getFinancialModel(principal, modelId);
    if (!model) return NextResponse.json({ error: 'Financial model not found.' }, { status: 404 });
    return NextResponse.json({
      model,
      defaultInputs: DEFAULT_FINANCIAL_MODEL_INPUTS,
      storageDurability: getStorageDurabilityMeta(),
    });
  }

  const models = await listFinancialModels(principal);
  return NextResponse.json({
    models,
    defaultInputs: DEFAULT_FINANCIAL_MODEL_INPUTS,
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

  try {
    const model = await saveFinancialModel(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      title: typeof body.title === 'string' ? body.title : undefined,
      standalone: typeof body.standalone === 'boolean' ? body.standalone : undefined,
      companyId: typeof body.companyId === 'string' ? body.companyId : undefined,
      companyName: typeof body.companyName === 'string' ? body.companyName : undefined,
      linkedThesisId: typeof body.linkedThesisId === 'string' ? body.linkedThesisId : undefined,
      linkedDealId: typeof body.linkedDealId === 'string' ? body.linkedDealId : undefined,
      activeCase: (body.activeCase as 'Bear' | 'Base' | 'Bull' | 'Custom') || 'Base',
      inputs: (body.inputs as Partial<FinancialModelInputs>) || {},
      provenance: Array.isArray(body.provenance)
        ? (body.provenance as ModelAssumptionSource[])
        : undefined,
      expectedVersion: typeof body.expectedVersion === 'number' ? body.expectedVersion : undefined,
    });
    return NextResponse.json(
      { model, storageDurability: getStorageDurabilityMeta() },
      { status: body.id ? 200 : 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to save financial model.';
    const status = msg.startsWith('VERSION_CONFLICT') ? 409 : msg.startsWith('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
