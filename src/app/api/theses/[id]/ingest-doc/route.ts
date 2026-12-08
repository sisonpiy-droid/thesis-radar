import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  ALLOWED_PRIMARY_DOC_TYPES,
  ingestPrimaryDiligenceDocumentV5,
  isValidPrimaryDocType,
  type PrimaryDiligenceDocType,
} from '@/lib/radar/primaryDocIngestV5';
import { extractTextFromUploadedBuffer } from '@/lib/radar/rubricStudio';
import {
  ensureThesisHandlersRegistered,
  getOrgThesis,
  saveOrgThesis,
} from '@/lib/radar/thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from '@/lib/radar/toysReferenceCase';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';
export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_TEXT_CHARS = 1_500_000;

function normalizeThesisId(raw: string | undefined): string | null {
  const clean = (raw ?? '').trim();
  if (!clean || clean.length > 180) return null;
  return clean;
}

function inferDefaultDocType(filename: string): PrimaryDiligenceDocType {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'survey_csv';
  if (/(filing|mca|roc|10-k|10k|annual[-_ ]?report|audited|balance[-_ ]?sheet|p&l)/i.test(lower)) {
    return 'financial_filing';
  }
  if (/(interview|transcript|call[-_ ]?notes|customer[-_ ]?call)/i.test(lower)) {
    return 'interview_transcript';
  }
  return 'founder_deck';
}

async function handlePOST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();

  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json({ error: originCheck.reason }, { status: 403 });
  }

  const { id } = await context.params;
  const cleanId = normalizeThesisId(id);
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  const principal = await resolvePrincipal(req);
  {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'FORBIDDEN: Viewer role cannot ingest primary diligence documents.',
        },
        { status: 403 }
      );
    }
  }

  const thesis = await getOrgThesis(principal, cleanId);
  if (!thesis) {
    return NextResponse.json(
      { error: 'Thesis not found or access denied.' },
      { status: 404 }
    );
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  let filename = 'primary-diligence.txt';
  let textContent = '';
  let docTypeRaw: unknown;
  let sourceLabel: string | undefined;
  let disableLiveLlm = false;

  if (contentType.includes('multipart/form-data')) {
    try {
      const form = await req.formData();
      const fileField = form.get('file');
      const rawTextField = form.get('textContent');
      docTypeRaw = form.get('docType');
      const rawSource = form.get('sourceLabel');
      const rawDisableLlm = form.get('disableLiveLlm');

      if (typeof rawSource === 'string' && rawSource.trim()) {
        sourceLabel = rawSource.trim().slice(0, 180);
      }
      if (typeof rawDisableLlm === 'string' && rawDisableLlm.toLowerCase() === 'true') {
        disableLiveLlm = true;
      }

      if (fileField instanceof File) {
        if (fileField.size === 0) {
          return NextResponse.json(
            { error: 'Uploaded file is empty.' },
            { status: 400 }
          );
        }
        if (fileField.size > MAX_UPLOAD_BYTES) {
          return NextResponse.json(
            {
              error: `FILE_TOO_LARGE: Uploaded file exceeds the 8 MB limit (${(fileField.size / (1024 * 1024)).toFixed(1)} MB).`,
            },
            { status: 413 }
          );
        }
        filename = (fileField.name || 'uploaded-document.txt').trim().slice(0, 180);
        const buf = Buffer.from(await fileField.arrayBuffer());
        textContent = await extractTextFromUploadedBuffer(buf, filename);
      } else if (typeof rawTextField === 'string' && rawTextField.trim()) {
        const rawFilename = form.get('filename');
        filename =
          typeof rawFilename === 'string' && rawFilename.trim()
            ? rawFilename.trim().slice(0, 180)
            : 'pasted-primary-doc.txt';
        textContent = rawTextField;
      } else {
        return NextResponse.json(
          {
            error:
              'Upload a `file` field (.pdf, .txt, .md, .csv) up to 8 MB or provide `textContent`.',
          },
          { status: 400 }
        );
      }
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : 'Failed to parse multipart document upload.',
        },
        { status: 400 }
      );
    }
  } else {
    let body: {
      filename?: unknown;
      textContent?: unknown;
      docType?: unknown;
      sourceLabel?: unknown;
      disableLiveLlm?: unknown;
    };
    try {
      const parsed: unknown = await req.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return NextResponse.json(
          { error: 'Request body must be a valid JSON object or multipart/form-data.' },
          { status: 400 }
        );
      }
      body = parsed as typeof body;
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      );
    }

    filename =
      typeof body.filename === 'string' && body.filename.trim()
        ? body.filename.trim().slice(0, 180)
        : 'primary-diligence.txt';
    textContent = typeof body.textContent === 'string' ? body.textContent : '';
    docTypeRaw = body.docType;
    if (typeof body.sourceLabel === 'string' && body.sourceLabel.trim()) {
      sourceLabel = body.sourceLabel.trim().slice(0, 180);
    }
    disableLiveLlm = body.disableLiveLlm === true;
  }

  if (!textContent.trim()) {
    return NextResponse.json(
      { error: 'Document contained no extractable text content.' },
      { status: 400 }
    );
  }
  if (textContent.length > MAX_TEXT_CHARS) {
    textContent = textContent.slice(0, MAX_TEXT_CHARS);
  }

  let docType: PrimaryDiligenceDocType;
  if (docTypeRaw === undefined || docTypeRaw === null || String(docTypeRaw).trim() === '') {
    docType = inferDefaultDocType(filename);
  } else if (isValidPrimaryDocType(String(docTypeRaw).trim())) {
    docType = String(docTypeRaw).trim() as PrimaryDiligenceDocType;
  } else {
    return NextResponse.json(
      {
        error: `INVALID_DOC_TYPE: "${String(docTypeRaw)}" is not supported. Allowed values: ${ALLOWED_PRIMARY_DOC_TYPES.join(', ')}.`,
      },
      { status: 400 }
    );
  }

  try {
    const result = await ingestPrimaryDiligenceDocumentV5({
      thesis,
      filename,
      textContent,
      docType,
      sourceLabel,
      disableLiveLlm,
      addedBy: principal.email,
    });

    const readOnlyPreview = Boolean(
      thesis.readOnlyReference || cleanId === TOYS_REFERENCE_CASE_ID
    );

    if (!readOnlyPreview) {
      await saveOrgThesis(principal, result.updatedThesis);
    }

    return NextResponse.json(
      {
        ok: true,
        thesisId: cleanId,
        readOnlyPreview,
        extractedFacts: result.extractedFacts,
        beforeAfterDiff: result.beforeAfterDiff,
        updatedThesis: result.updatedThesis,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Primary diligence document ingestion failed.',
      },
      { status: 500 }
    );
  }
}

export const POST = withPolicy('POST /api/theses/[id]/ingest-doc', 'ai', handlePOST);
