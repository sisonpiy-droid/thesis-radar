// Project Ascension V4 — Full 23-Parameter Fund DNA Workspace & Visual Sandbox API
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getStorageDurabilityMeta } from '@/lib/platform/db';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import {
  DEFAULT_MAX_UPLOAD_BYTES,
  validateRawTextUpload,
  validateUploadedFile,
} from '@/lib/platform/uploadGuard';
import {
  confirmFundDnaMandate,
  createDefaultDataDependentConditions,
  createDefaultFundDnaParameters23,
  extractFundDnaProposalFromDocument,
  FUND_DNA_23_PARAMETER_KEYS,
  getActiveFundDnaMandate,
  getFundDnaMandate,
  listFundDnaMandates,
  listFundDnaVersionHistory,
  runFundDnaSandbox,
  saveFundDnaMandate,
} from '@/lib/radar/fundDnaStore';
import {
  buildScoringSubjectFromProfile,
  listCompanyProfiles,
} from '@/lib/radar/startupDiscoveryV4';
import { DEFAULT_SEVEN_CRITERIA } from '@/lib/radar/rubricStudio';
import type { MandateGate, RubricCriterion, RubricCriterionKey } from '@/lib/radar/v3Types';
import type {
  DataDependentConditionV4,
  FundDnaParameters23,
} from '@/lib/radar/v4Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const url = new URL(req.url);
  const mandateId = url.searchParams.get('id');

  const [mandates, active] = await Promise.all([
    listFundDnaMandates(principal),
    getActiveFundDnaMandate(principal),
  ]);

  let versionHistory = undefined;
  if (mandateId) {
    const selected = await getFundDnaMandate(principal, mandateId);
    if (selected) {
      versionHistory = await listFundDnaVersionHistory(principal, selected.rubricId);
    }
  } else if (active) {
    versionHistory = await listFundDnaVersionHistory(principal, active.rubricId);
  }

  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    parameterKeys23: FUND_DNA_23_PARAMETER_KEYS,
    defaultParameters: createDefaultFundDnaParameters23(),
    defaultDataDependentConditions: createDefaultDataDependentConditions(),
    activeMandate: active,
    mandates,
    versionHistory: versionHistory ?? [],
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  const contentType = req.headers.get('content-type') || '';

  // Support multipart file uploads for mandate document extraction (PDF/DOCX/TXT/MD -> DRAFT only)
  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await req.formData();
      const file = form.get('file');
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: 'file field is required for multipart upload.' }, { status: 400 });
      }
      if (file.size <= 0) {
        return NextResponse.json({ error: 'Uploaded file is empty (0 bytes).' }, { status: 400 });
      }
      if (file.size > DEFAULT_MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'Uploaded file exceeds maximum allowed size of 12 MB.' },
          { status: 413 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      const check = await validateUploadedFile(
        { name: file.name, type: file.type, size: file.size, buffer },
        { allowedExtensions: ['.pdf', '.docx', '.txt', '.md'], maxBytes: DEFAULT_MAX_UPLOAD_BYTES }
      );
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }
      const proposal = await extractFundDnaProposalFromDocument(principal, {
        buffer,
        filename: check.safeName,
      });
      return NextResponse.json({ proposal }, { status: 201 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Failed to extract Fund DNA proposal.' },
        { status: 400 }
      );
    }
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const action = String(body.action || 'save');

  try {
    if (action === 'extract_document') {
      let validatedRawText: string | undefined;
      if (typeof body.rawText === 'string') {
        const textCheck = validateRawTextUpload(body.rawText);
        if (!textCheck.ok) {
          return NextResponse.json({ error: textCheck.error }, { status: textCheck.status });
        }
        validatedRawText = textCheck.text;
      }
      const proposal = await extractFundDnaProposalFromDocument(principal, {
        rawText: validatedRawText,
        filename: typeof body.filename === 'string' ? body.filename : 'mandate-upload.txt',
      });
      return NextResponse.json({ proposal }, { status: 201 });
    }

    if (action === 'confirm') {
      const mandateId = String(body.mandateId || body.draftMandateId || '').trim();
      if (!mandateId) {
        return NextResponse.json({ error: 'mandateId is required to confirm a draft mandate.' }, { status: 400 });
      }
      const confirmed = await confirmFundDnaMandate(principal, mandateId, {
        name: typeof body.name === 'string' ? body.name : undefined,
        philosophy: typeof body.philosophy === 'string' ? body.philosophy : undefined,
        parameters: body.parameters as Partial<FundDnaParameters23> | undefined,
        weightedCriteria: body.weightedCriteria as RubricCriterion[] | undefined,
        mandatoryGates: body.mandatoryGates as MandateGate[] | undefined,
        softPreferences: body.softPreferences as MandateGate[] | undefined,
        exploratoryHypotheses: body.exploratoryHypotheses as MandateGate[] | undefined,
        dataDependentConditions: body.dataDependentConditions as DataDependentConditionV4[] | undefined,
        exclusions: body.exclusions as MandateGate[] | undefined,
      });
      const storageDurability = getStorageDurabilityMeta();
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'fund_dna.confirmed',
        resourceType: 'fund_mandate',
        resourceId: confirmed.id,
        details: { name: confirmed.name, version: confirmed.version, durable: storageDurability.durable },
      }).catch(() => {});
      return NextResponse.json(
        { mandate: confirmed, confirmed: true, storageDurability },
        { headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
      );
    }

    if (action === 'sandbox') {
      const savedMandate =
        (typeof body.mandateId === 'string' ? await getFundDnaMandate(principal, body.mandateId) : null) ??
        (await getActiveFundDnaMandate(principal));
      const now = new Date().toISOString();
      const baseMandate = savedMandate ?? {
        id: 'fdna_ephemeral_default',
        orgId: principal.orgId,
        fundId: 'fund_ephemeral_default',
        rubricId: 'rub_ephemeral_default',
        name: 'Default Fund DNA Baseline (Unsaved)',
        philosophy: 'Default institutional baseline for non-mutating what-if simulation.',
        version: 1,
        status: 'draft' as const,
        parameters: createDefaultFundDnaParameters23(),
        weightedCriteria: DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c })),
        mandatoryGates: [],
        softPreferences: [],
        exploratoryHypotheses: [],
        dataDependentConditions: createDefaultDataDependentConditions(),
        exclusions: [],
        createdBy: principal.email,
        createdAt: now,
        updatedAt: now,
      };
      const profiles = await listCompanyProfiles(principal, {
        sector: typeof body.sector === 'string' ? body.sector : undefined,
      });
      const industry = typeof body.industry === 'string' ? body.industry : baseMandate.parameters.sectorMandates[0] || 'Venture';
      const subjects = profiles.map((p) => buildScoringSubjectFromProfile(p, industry));
      const simulation = runFundDnaSandbox({
        baseMandate,
        hypotheticalWeightOverrides: body.hypotheticalWeightOverrides as
          | Partial<Record<RubricCriterionKey, number>>
          | undefined,
        hypotheticalParameterOverrides: body.hypotheticalParameterOverrides as
          | Partial<FundDnaParameters23>
          | undefined,
        subjects,
      });
      return NextResponse.json({ simulation });
    }

    if (typeof body.expectedVersion === 'number' && typeof body.id === 'string') {
      const existing = await getFundDnaMandate(principal, body.id);
      if (existing && existing.version !== body.expectedVersion) {
        return NextResponse.json(
          {
            error: `VERSION_CONFLICT: Mandate "${existing.name}" was updated by another teammate (expected v${body.expectedVersion}, current v${existing.version}). Reload before saving.`,
            code: 'VERSION_CONFLICT',
            currentVersion: existing.version,
          },
          { status: 409 }
        );
      }
    }
    const saved = await saveFundDnaMandate(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      name: String(body.name || 'Primary Fund DNA Mandate'),
      philosophy: typeof body.philosophy === 'string' ? body.philosophy : undefined,
      status: body.status === 'draft' ? 'draft' : 'active',
      parameters: body.parameters as Partial<FundDnaParameters23> | undefined,
      weightedCriteria: body.weightedCriteria as RubricCriterion[] | undefined,
      mandatoryGates: body.mandatoryGates as MandateGate[] | undefined,
      softPreferences: body.softPreferences as MandateGate[] | undefined,
      exploratoryHypotheses: body.exploratoryHypotheses as MandateGate[] | undefined,
      dataDependentConditions: body.dataDependentConditions as DataDependentConditionV4[] | undefined,
      exclusions: body.exclusions as MandateGate[] | undefined,
      diffSummary: typeof body.diffSummary === 'string' ? body.diffSummary : undefined,
    });
    const storageDurability = getStorageDurabilityMeta();
    await insertSingleAuditLogRow({
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'fund_dna.saved',
      resourceType: 'fund_mandate',
      resourceId: saved.id,
      details: { name: saved.name, status: saved.status, version: saved.version, durable: storageDurability.durable },
    }).catch(() => {});
    return NextResponse.json(
      { mandate: saved, storageDurability },
      { status: 201, headers: { 'X-Storage-Durability': storageDurability.writeIntegrityMode } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Fund DNA operation failed.' },
      { status: 400 }
    );
  }
}

export const GET = withPolicy('GET /api/fund-dna', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/fund-dna', 'write', handlePOST);
