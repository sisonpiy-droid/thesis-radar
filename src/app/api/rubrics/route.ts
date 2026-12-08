import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { hasRoleAtLeast } from '@/lib/platform/store';
import {
  DEFAULT_MAX_UPLOAD_BYTES,
  validateRawTextUpload,
  validateUploadedFile,
} from '@/lib/platform/uploadGuard';
import {
  createDefaultRubric,
  extractMandateProposalFromText,
  extractTextFromUploadedBuffer,
  listOrgRubrics,
  saveOrgRubric,
} from '@/lib/radar/rubricStudio';
import type { InvestmentRubric } from '@/lib/radar/v3Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

async function handleGET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const rubrics = await listOrgRubrics(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    rubrics,
    defaultTemplate: createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email }),
  });
}

async function handlePOST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (!principal.authenticated || !hasRoleAtLeast(principal.role, 'analyst')) {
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
      if (file.size <= 0) {
        return NextResponse.json({ error: 'Uploaded file is empty (0 bytes).' }, { status: 400 });
      }
      if (file.size > DEFAULT_MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: 'Uploaded file exceeds maximum allowed size of 12 MB.' },
          { status: 413 }
        );
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const check = await validateUploadedFile(
        { name: file.name, type: file.type, size: file.size, buffer: buf },
        { allowedExtensions: ['.pdf', '.txt', '.md'], maxBytes: DEFAULT_MAX_UPLOAD_BYTES }
      );
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }
      const text = await extractTextFromUploadedBuffer(buf, check.safeName);
      const proposal = extractMandateProposalFromText(text, check.safeName);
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
    const textCheck = validateRawTextUpload(body.rawText ?? '');
    if (!textCheck.ok) {
      return NextResponse.json(
        {
          error:
            textCheck.status === 413
              ? textCheck.error
              : 'rawText is required for mandate document extraction.',
        },
        { status: textCheck.status }
      );
    }
    const proposal = extractMandateProposalFromText(textCheck.text, body.filename || 'pasted-mandate.txt');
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

export const GET = withPolicy('GET /api/rubrics', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/rubrics', 'write', handlePOST);
