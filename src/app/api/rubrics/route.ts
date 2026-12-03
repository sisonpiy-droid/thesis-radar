import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  createDefaultRubric,
  extractMandateProposalFromText,
  extractTextFromUploadedBuffer,
  listOrgRubrics,
  saveOrgRubric,
} from '@/lib/radar/rubricStudio';
import type { InvestmentRubric } from '@/lib/radar/v3Types';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const rubrics = await listOrgRubrics(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    rubrics,
    defaultTemplate: createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email }),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && !hasRoleAtLeast(principal.role, 'analyst')) {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot modify fund rubrics.' },
      { status: 403 }
    );
  }

  const contentType = req.headers.get('content-type') || '';

  // Support multipart file upload (.pdf / .txt / .md) for Mandate Document Extraction
  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await req.formData();
      const file = form.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Upload a file field (.pdf, .txt, .md).' }, { status: 400 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const text = await extractTextFromUploadedBuffer(buf, file.name);
      const proposal = extractMandateProposalFromText(text, file.name);
      return NextResponse.json({ proposal }, { status: 200 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Document extraction failed.' },
        { status: 400 }
      );
    }
  }

  let body: {
    action?: 'save' | 'extract_from_document';
    rawText?: string;
    filename?: string;
    rubric?: Partial<InvestmentRubric> & { name: string };
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (body.action === 'extract_from_document') {
    const rawText = (body.rawText ?? '').trim();
    if (!rawText) {
      return NextResponse.json({ error: 'rawText is required for mandate document extraction.' }, { status: 400 });
    }
    const proposal = extractMandateProposalFromText(rawText, body.filename || 'pasted-mandate.txt');
    return NextResponse.json({ proposal }, { status: 200 });
  }

  try {
    const rubricInput = body.rubric ?? (body as unknown as Partial<InvestmentRubric> & { name?: string });
    const saved = await saveOrgRubric(principal, {
      ...rubricInput,
      name: rubricInput.name?.trim() || 'Fund Investment Rubric',
    });
    return NextResponse.json({ rubric: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save rubric.' },
      { status: 400 }
    );
  }
}
