// Module 3 — Deal Intelligence (Document-Driven Deal Rooms)
// Processes Pitch Decks (PDF/text), MIS Spreadsheets (XLSX/CSV), and Founder Call Notes.
// Attaches exact page/slide/sheet/row/cell citations, reconciles contradictions,
// flags missing VC metrics, evaluates against Sauce.vc mandate + parent thesis benchmarks,
// generates VOI diligence questions, and persists editable Partner Pre-Reads in PostgreSQL.

import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import {
  SAUCE_MANDATE,
  buildSauceFundDnaMandate,
  killFlags as evaluateSauceKillFlags,
  requiredCagrPct,
  type KillFlag,
} from '@/lib/radar/sauce/lens';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const DEAL_ROOM_RECORD_TYPE = 'deal_room';
export const MAX_DOCUMENTS_PER_DEAL_ROOM = 30;
export const MAX_METRICS_PER_DEAL_ROOM = 300;

export type DealDocumentKind = 'pitch_deck' | 'mis_spreadsheet' | 'founder_call_notes' | 'other';

export const VALID_DEAL_DOCUMENT_KINDS: ReadonlySet<string> = new Set<DealDocumentKind>([
  'pitch_deck',
  'mis_spreadsheet',
  'founder_call_notes',
  'other',
]);

export const VALID_PRE_READ_NEXT_STEPS: ReadonlySet<string> = new Set([
  'Advance to Partner Meeting',
  'Targeted Diligence First',
  'Watchlist',
  'Pass',
]);

export function isValidDealDocumentKind(v: unknown): v is DealDocumentKind {
  return typeof v === 'string' && VALID_DEAL_DOCUMENT_KINDS.has(v);
}

export interface DealDocumentRecord {
  id: string;
  name: string;
  kind: DealDocumentKind;
  mimeType: string;
  byteSize: number;
  pageOrSheetCount: number;
  uploadedAt: string;
  uploadedBy: string;
  extractedPreview: string;
  contentHash: string;
  needsOcr?: boolean;
  warning?: string;
}

export interface MetricCitation {
  documentId: string;
  documentName: string;
  documentKind: DealDocumentKind;
  location: string; // e.g. "Slide/Page 7", "MIS_Summary!B2", "Paragraph 4", "CSV Row 3"
  verbatimExcerpt: string;
}

export type DealMetricKey =
  | 'annual_revenue_cr'
  | 'monthly_revenue_cr'
  | 'gross_margin_pct'
  | 'cm2_margin_pct'
  | 'aov_inr'
  | 'repeat_rate_12m_pct'
  | 'cac_inr'
  | 'cac_payback_months'
  | 'raise_size_cr'
  | 'pre_money_valuation_cr'
  | 'runway_months'
  | 'd2c_share_pct'
  | 'qcomm_share_pct';

export interface ExtractedDealMetric {
  id: string;
  metricKey: DealMetricKey;
  label: string;
  value: number;
  unit: string;
  formattedValue: string;
  epistemicTag: 'company_reported' | 'founder_reported' | 'verified_filing';
  confidence: 'high' | 'medium' | 'low';
  period?: string;
  basis?: 'actual' | 'projected' | 'target';
  scope?: 'gmv' | 'gross' | 'net';
  rawCurrency?: 'INR' | 'USD';
  rawUnit?: string;
  citation: MetricCitation;
}

export interface DealContradiction {
  id: string;
  metricKey: DealMetricKey;
  metricLabel: string;
  severity: 'high' | 'medium';
  summary: string;
  claimA: { value: string; source: string; location: string; excerpt: string };
  claimB: { value: string; source: string; location: string; excerpt: string };
  deltaPct: number;
}

export interface DealReconciliationNote {
  id: string;
  metricKey: DealMetricKey;
  metricLabel: string;
  reason: 'period_mismatch' | 'actual_vs_projected' | 'scope_mismatch' | 'currency_mismatch';
  summary: string;
  claimA: { value: string; source: string; location: string; qualifier?: string };
  claimB: { value: string; source: string; location: string; qualifier?: string };
}

export interface MandateEvaluationRow {
  gate: string;
  mandateRule: string;
  observed: string;
  status: 'pass' | 'fail' | 'unknown';
  note: string;
  mandatory?: boolean;
}

export interface DiligenceQuestionItem {
  id: string;
  priority: 'high' | 'medium';
  category: 'unit_economics' | 'contradiction' | 'missing_data' | 'mandate_fit' | 'retention';
  question: string;
  whyItMatters: string;
  evidenceNeeded: string;
}

export interface DealRoomRecord {
  id: string;
  companyId: string;
  companyName: string;
  sector: string;
  geography: string;
  stage: string;
  linkedThesisId?: string;
  linkedThesisTitle?: string;
  processingStatus: 'idle' | 'processing' | 'ready' | 'needs_ocr' | 'error';
  documents: DealDocumentRecord[];
  extractedMetrics: ExtractedDealMetric[];
  authoritativeMetrics?: Partial<Record<DealMetricKey, ExtractedDealMetric>>;
  contradictions: DealContradiction[];
  reconciliationNotes?: DealReconciliationNote[];
  killFlags?: KillFlag[];
  missingMetrics: Array<{ metricKey: string; label: string; whyRequired: string }>;
  mandateEvaluation: MandateEvaluationRow[];
  diligenceQuestions: DiligenceQuestionItem[];
  partnerPreReadStale?: boolean;
  partnerPreRead: {
    executiveTakeaway: string;
    strengths: string[];
    concerns: string[];
    suggestedNextStep: 'Advance to Partner Meeting' | 'Targeted Diligence First' | 'Watchlist' | 'Pass';
    editedBy?: string;
    editedAt?: string;
  };
  version: number;
  createdBy: string;
  createdByName: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  createdAt: string;
  updatedAt: string;
}

interface IndexedUnit {
  location: string;
  text: string;
}

const REQUIRED_VC_METRICS: Array<{
  metricKey: DealMetricKey;
  label: string;
  whyRequired: string;
}> = [
  { metricKey: 'gross_margin_pct', label: 'Brand Gross Margin (%)', whyRequired: 'Sauce hard gate requires >= 50% sustainable brand gross margin.' },
  { metricKey: 'pre_money_valuation_cr', label: 'Entry Pre-Money Valuation (₹ cr)', whyRequired: 'Sauce hard gate requires post-money entry valuation <= ₹100 cr.' },
  { metricKey: 'repeat_rate_12m_pct', label: '12-Month Repeat Rate (%)', whyRequired: 'Separates real organic consumer pull from one-time ad-bought trials.' },
  { metricKey: 'cac_payback_months', label: 'CAC Payback (months)', whyRequired: 'Sauce payback discipline requires <= 12 months payback.' },
  { metricKey: 'annual_revenue_cr', label: 'Annualised Revenue (₹ cr)', whyRequired: 'Required to verify current scale & required 7-year CAGR to Sauce ₹500 cr bar.' },
  { metricKey: 'raise_size_cr', label: 'Round / Cheque Size (₹ cr)', whyRequired: 'Matches Sauce ₹4–5 cr first-cheque & >= 10% entry ownership discipline.' },
  { metricKey: 'aov_inr', label: 'Average Order Value (₹)', whyRequired: 'Drives shipping/fulfilment viability across D2C and Q-commerce.' },
];

/** Converts 1-based Excel column index into column letters (1 -> A, 26 -> Z, 27 -> AA, 52 -> AZ). */
export function colIndexToLetters(colNum: number): string {
  let n = Math.max(1, Math.floor(colNum));
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function normalizeTextForHash(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .trim();
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractWordXmlText(xmlFragment: string): string {
  const withBreaks = xmlFragment
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<w:br\b[^>]*\/>/g, ' ')
    .replace(/<w:cr\b[^>]*\/>/g, ' ');
  const parts: string[] = [];
  const tRegex = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  let m: RegExpExecArray | null;
  while ((m = tRegex.exec(withBreaks)) !== null) {
    parts.push(decodeXmlEntities(m[1]));
  }
  return parts.join('').replace(/[ \t]+/g, ' ').trim();
}

function formatCleanNumber(n: number): string {
  const rounded = Math.round(n * 10000) / 10000;
  return String(rounded);
}

function unwrapExcelRawValue(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === 'object') {
    if (val instanceof Date) return val;
    const obj = val as Record<string, unknown>;
    if ('error' in obj) return null;
    if ('formula' in obj || 'sharedFormula' in obj) {
      return 'result' in obj ? unwrapExcelRawValue(obj.result) : null;
    }
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((seg) =>
          seg && typeof seg === 'object' && 'text' in seg ? String((seg as { text?: unknown }).text ?? '') : ''
        )
        .join('');
    }
    if ('hyperlink' in obj) {
      return 'text' in obj ? unwrapExcelRawValue(obj.text) : String(obj.hyperlink ?? '');
    }
    return null;
  }
  return val;
}

function formatExcelCellValue(cell: ExcelJS.Cell): string {
  const unwrapped = unwrapExcelRawValue(cell.value);
  if (unwrapped === null || unwrapped === undefined) {
    // Fallback only if cell.text is a safe non-object string
    const fallback = typeof cell.text === 'string' ? cell.text.trim() : '';
    return fallback && fallback !== '[object Object]' ? fallback : '';
  }
  if (unwrapped instanceof Date) {
    return Number.isNaN(unwrapped.getTime()) ? '' : unwrapped.toISOString().slice(0, 10);
  }
  if (typeof unwrapped === 'number') {
    if (!Number.isFinite(unwrapped)) return '';
    const numFmt = String(cell.numFmt || '');
    if (numFmt.includes('%')) {
      const pct = Math.round(unwrapped * 10000) / 100;
      return `${pct}%`;
    }
    if (numFmt.includes('₹') || /\bINR\b/i.test(numFmt)) {
      return `₹${formatCleanNumber(unwrapped)}`;
    }
    if (numFmt.includes('$') || /\bUSD\b/i.test(numFmt)) {
      return `$${formatCleanNumber(unwrapped)}`;
    }
    return formatCleanNumber(unwrapped);
  }
  if (typeof unwrapped === 'boolean') {
    return unwrapped ? 'true' : 'false';
  }
  const str = String(unwrapped).trim();
  return str === '[object Object]' ? '' : str;
}

function looksLikeNumericValue(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  return /^(?:₹|rs\.?|inr|\$|us\$)?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:%|cr|crores?|l|lac|lacs|lakhs?|m|mn|k|months?|mos?|x)?$/i.test(
    t
  );
}

function looksLikePeriodLabel(s: string): boolean {
  const t = s.trim();
  return /^(?:fy\s*20?\d{2}(?:[-–]\d{2})?[ae]?|q[1-4]\s*fy\s*\d{2,4}|h[12]\s*fy\s*\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-]*20?\d{2}|20[123]\d|ltm|ttm|ytd|mtd|actuals?|projected|forecast|budget)$/i.test(
    t
  );
}

function isGenericValueHeader(s?: string): boolean {
  if (!s) return true;
  return /^(?:value|observed\s+value|figure|amount|metric|metrics|parameter|kpi|item|particulars|description|data|numbers?|notes?|remarks?)$/i.test(
    s.trim()
  );
}

/** RFC-4180 compliant CSV parser preserving exact 1-based physical line numbers across blank lines & quoted newlines. */
function parseRfc4180Csv(text: string): Array<{ rowNum: number; fields: string[] }> {
  const rows: Array<{ rowNum: number; fields: string[] }> = [];
  let fields: string[] = [];
  let current = '';
  let inQuotes = false;
  let lineNumber = 1;
  let rowStartLine = 1;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === '\n') lineNumber += 1;
        else if (ch === '\r') {
          if (text[i + 1] === '\n') i += 1;
          lineNumber += 1;
        }
        current += ch;
      }
    } else if (ch === '"' && current.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      fields.push(current.trim());
      if (fields.some((f) => f.length > 0)) {
        rows.push({ rowNum: rowStartLine, fields });
      }
      fields = [];
      current = '';
      lineNumber += 1;
      rowStartLine = lineNumber;
    } else {
      current += ch;
    }
  }

  fields.push(current.trim());
  if (fields.some((f) => f.length > 0)) {
    rows.push({ rowNum: rowStartLine, fields });
  }
  return rows;
}

function buildTabularUnitsFromRow(
  rowLabel: string,
  colHeader: string | undefined,
  cellVal: string
): string {
  const genericHeader = isGenericValueHeader(colHeader);
  if (!genericHeader && colHeader) {
    if (looksLikePeriodLabel(rowLabel) && !looksLikePeriodLabel(colHeader)) {
      return `${colHeader}: ${cellVal} [${rowLabel}]`;
    }
    return `${rowLabel}: ${cellVal} [${colHeader}]`;
  }
  return `${rowLabel}: ${cellVal}`;
}

export async function parseUploadedDealDocument(input: {
  name: string;
  kind: DealDocumentKind;
  mimeType?: string;
  buffer?: Buffer;
  rawText?: string;
}): Promise<{
  units: IndexedUnit[];
  pageOrSheetCount: number;
  preview: string;
  byteSize: number;
  contentHash: string;
  needsOcr?: boolean;
  warning?: string;
}> {
  const lower = input.name.toLowerCase();

  if (lower.endsWith('.xls')) {
    throw new Error('Legacy .xls binary spreadsheets are unsupported. Save as .xlsx or .csv and re-upload.');
  }

  // 1. Excel (.xlsx) parsing with exact single-cell Sheet!ColRow coordinates and header-row context
  if (
    input.buffer &&
    (lower.endsWith('.xlsx') ||
      input.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  ) {
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(input.buffer as any);
    const units: IndexedUnit[] = [];

    wb.eachSheet((sheet) => {
      const sheetRows: Array<{ rowNum: number; cells: Map<number, string> }> = [];
      sheet.eachRow({ includeEmpty: false }, (row, rowNum) => {
        const cellMap = new Map<number, string>();
        row.eachCell({ includeEmpty: false }, (cell, colNum) => {
          const formatted = formatExcelCellValue(cell);
          if (formatted) cellMap.set(colNum, formatted);
        });
        if (cellMap.size > 0) {
          sheetRows.push({ rowNum, cells: cellMap });
        }
      });

      // Detect header row among first 5 non-empty rows
      let headerRowNum = -1;
      const colHeaders = new Map<number, string>();
      for (const candidate of sheetRows.slice(0, 5)) {
        if (candidate.cells.size < 2) continue;
        const vals = Array.from(candidate.cells.values());
        const nonNumericCount = vals.filter((v) => !looksLikeNumericValue(v)).length;
        if (nonNumericCount >= Math.ceil(vals.length * 0.6)) {
          headerRowNum = candidate.rowNum;
          for (const [c, v] of candidate.cells.entries()) {
            colHeaders.set(c, v);
          }
          break;
        }
      }

      for (const row of sheetRows) {
        if (row.rowNum === headerRowNum) continue;
        const cols = Array.from(row.cells.keys()).sort((a, b) => a - b);
        if (cols.length === 1) {
          const c = cols[0];
          units.push({
            location: `${sheet.name}!${colIndexToLetters(c)}${row.rowNum}`,
            text: row.cells.get(c)!,
          });
          continue;
        }

        const labelCol = cols[0];
        const rowLabel = row.cells.get(labelCol)!;
        for (let i = 1; i < cols.length; i += 1) {
          const colNum = cols[i];
          const val = row.cells.get(colNum)!;
          const colHeader = colHeaders.get(colNum);
          units.push({
            location: `${sheet.name}!${colIndexToLetters(colNum)}${row.rowNum}`,
            text: buildTabularUnitsFromRow(rowLabel, colHeader, val),
          });
        }
      }
    });

    const preview = units
      .slice(0, 6)
      .map((u) => `${u.location}: ${u.text}`)
      .join('\n')
      .slice(0, 600);
    return {
      units,
      pageOrSheetCount: wb.worksheets.length || 1,
      preview: preview || 'Spreadsheet parsed (0 non-empty data cells).',
      byteSize: input.buffer.length,
      contentHash: crypto.createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
    };
  }

  // 2. Real DOCX parsing via jszip (word/document.xml paragraphs + tables with Section/Paragraph citations)
  if (
    input.buffer &&
    (lower.endsWith('.docx') ||
      input.mimeType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  ) {
    const { default: JSZip } = await import('jszip');
    const zip = await JSZip.loadAsync(input.buffer);
    const docEntry = zip.file('word/document.xml');
    if (!docEntry) {
      throw new Error('Invalid DOCX document: missing word/document.xml.');
    }
    const xml = await docEntry.async('string');
    const bodyMatch = xml.match(/<w:body\b[^>]*>([\s\S]*?)<\/w:body>/);
    const bodyXml = bodyMatch ? bodyMatch[1] : xml;

    const units: IndexedUnit[] = [];
    let currentSection: string | null = null;
    let paragraphCount = 0;
    let tableCount = 0;

    // Walk top-level tables and paragraphs in document order without double-counting table paragraphs
    const blockRegex = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
    let blockMatch: RegExpExecArray | null;
    while ((blockMatch = blockRegex.exec(bodyXml)) !== null) {
      const block = blockMatch[0];
      if (block.startsWith('<w:tbl')) {
        tableCount += 1;
        const tableRows: string[][] = [];
        const rowRegex = /<w:tr\b[\s\S]*?<\/w:tr>/g;
        let rm: RegExpExecArray | null;
        while ((rm = rowRegex.exec(block)) !== null) {
          const cells: string[] = [];
          const cellRegex = /<w:tc\b[\s\S]*?<\/w:tc>/g;
          let cm: RegExpExecArray | null;
          while ((cm = cellRegex.exec(rm[0])) !== null) {
            cells.push(extractWordXmlText(cm[0]));
          }
          if (cells.some((c) => c.length > 0)) {
            tableRows.push(cells);
          }
        }

        const headerRow =
          tableRows.length >= 2 &&
          tableRows[0].filter((c) => c && !looksLikeNumericValue(c)).length >=
            Math.ceil(tableRows[0].length * 0.6)
            ? tableRows[0]
            : null;
        const startIdx = headerRow ? 1 : 0;

        for (let r = startIdx; r < tableRows.length; r += 1) {
          const rowCells = tableRows[r];
          const rowNum = r + 1;
          if (rowCells.length === 1) {
            if (rowCells[0]) {
              units.push({
                location: `Table ${tableCount} · Row ${rowNum}`,
                text: rowCells[0],
              });
            }
          } else {
            const rowLabel = rowCells[0] || `Row ${rowNum}`;
            for (let c = 1; c < rowCells.length; c += 1) {
              const val = rowCells[c];
              if (!val) continue;
              const colHeader = headerRow?.[c];
              units.push({
                location: `Table ${tableCount} · Row ${rowNum}${colHeader ? ` · ${colHeader}` : ''}`,
                text: buildTabularUnitsFromRow(rowLabel, colHeader, val),
              });
            }
          }
        }
      } else {
        const text = extractWordXmlText(block);
        if (!text) continue;
        paragraphCount += 1;
        const isHeading =
          /<w:pStyle\b[^>]*w:val="(?:Heading|Title|Subtitle)[^"]*"/i.test(block) &&
          text.length <= 90;
        if (isHeading) {
          currentSection = text.slice(0, 60);
        }
        units.push({
          location: currentSection
            ? `${currentSection} · Paragraph ${paragraphCount}`
            : `Paragraph ${paragraphCount}`,
          text,
        });
      }
    }

    const pageBreaks = (bodyXml.match(/<w:br\b[^>]*w:type="page"|<w:lastRenderedPageBreak\b/g) || [])
      .length;
    const pageOrSheetCount = Math.max(1, pageBreaks > 0 ? pageBreaks + 1 : Math.ceil(units.length / 20));
    const preview = units
      .slice(0, 6)
      .map((u) => `${u.location}: ${u.text}`)
      .join('\n')
      .slice(0, 600);

    return {
      units,
      pageOrSheetCount,
      preview: preview || 'DOCX parsed (0 non-empty paragraphs/tables).',
      byteSize: input.buffer.length,
      contentHash: crypto.createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
    };
  }

  // 3. RFC-4180 CSV parsing preserving original 1-based row numbers across blank lines
  if (lower.endsWith('.csv') || input.mimeType === 'text/csv') {
    const text = input.rawText ?? (input.buffer ? input.buffer.toString('utf-8') : '');
    const normalized = normalizeTextForHash(text);
    const parsedRows = parseRfc4180Csv(text);
    const units: IndexedUnit[] = [];

    const firstRow = parsedRows[0];
    const hasHeader =
      Boolean(firstRow) &&
      firstRow.fields.length >= 2 &&
      firstRow.fields.filter((f) => f && !looksLikeNumericValue(f)).length >=
        Math.ceil(firstRow.fields.length * 0.6);
    const headers = hasHeader ? firstRow.fields : [];
    const dataRows = hasHeader ? parsedRows.slice(1) : parsedRows;

    for (const row of dataRows) {
      if (row.fields.length === 1) {
        units.push({
          location: `CSV Row ${row.rowNum}`,
          text: row.fields[0],
        });
      } else {
        const rowLabel = row.fields[0];
        for (let c = 1; c < row.fields.length; c += 1) {
          const val = row.fields[c];
          if (!val) continue;
          const colHeader = headers[c];
          units.push({
            location: colHeader ? `CSV Row ${row.rowNum} · ${colHeader}` : `CSV Row ${row.rowNum}`,
            text: buildTabularUnitsFromRow(rowLabel, colHeader, val),
          });
        }
      }
    }

    return {
      units,
      pageOrSheetCount: 1,
      preview: units
        .slice(0, 6)
        .map((u) => `${u.location}: ${u.text}`)
        .join('\n')
        .slice(0, 600),
      byteSize: Buffer.byteLength(text, 'utf-8'),
      contentHash: crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16),
    };
  }

  // 4. PDF parsing via unpdf (preserving line breaks & flagging scanned/image-only PDFs!)
  if (input.buffer && (lower.endsWith('.pdf') || input.mimeType === 'application/pdf')) {
    const { extractText } = await import('unpdf');
    const parsed = await extractText(new Uint8Array(input.buffer), { mergePages: false });
    const pages = Array.isArray(parsed.text) ? parsed.text : [String(parsed.text || '')];
    const units: IndexedUnit[] = [];

    pages.forEach((pageText, pageIdx) => {
      const rawLines = String(pageText || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map((l) => l.replace(/[ \t]+/g, ' ').trim())
        .filter(Boolean);

      if (rawLines.length === 1) {
        units.push({
          location: `Slide/Page ${pageIdx + 1}`,
          text: rawLines[0],
        });
      } else {
        rawLines.forEach((line, lineIdx) => {
          units.push({
            location: `Slide/Page ${pageIdx + 1} · Line ${lineIdx + 1}`,
            text: line,
          });
        });
      }
    });

    const needsOcr = units.length === 0;
    const warning = needsOcr
      ? 'This PDF contains no extractable text layer (likely a scanned or image-only document). Run OCR or upload text/XLSX/DOCX to extract metrics.'
      : undefined;

    return {
      units,
      pageOrSheetCount: pages.length || 1,
      preview: needsOcr
        ? 'Scanned/image-only PDF detected (0 text characters extracted). OCR or structured MIS upload required.'
        : units
            .slice(0, 5)
            .map((u) => `${u.location}: ${u.text.slice(0, 140)}`)
            .join('\n')
            .slice(0, 600),
      byteSize: input.buffer.length,
      contentHash: crypto.createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
      needsOcr,
      warning,
    };
  }

  // 5. Plain text / Markdown / Founder Call Notes (strict slide/page/sheet markers)
  const text = input.rawText ?? (input.buffer ? input.buffer.toString('utf-8') : '');
  const normalized = normalizeTextForHash(text);
  const lines = text.split(/\r?\n/);
  const units: IndexedUnit[] = [];
  let currentSlide: string | null = null;
  const SLIDE_OR_PAGE_HEADER_RX = /^(?:slide|page)\s*#?\s*(\d{1,3})(?:\s*[:–—|-]|\s*$)/i;
  const SHEET_HEADER_RX =
    /^sheet\s*#?\s*(?:(\d{1,3})(?:\s*[:–—|-]|\s*$)|([A-Za-z0-9_-]{1,32})\s*[:–—|-])/i;

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return;
    const slideMatch = line.match(SLIDE_OR_PAGE_HEADER_RX);
    const sheetMatch = !slideMatch ? line.match(SHEET_HEADER_RX) : null;
    if (slideMatch) {
      const kindWord = /^page/i.test(line) ? 'Page' : 'Slide';
      currentSlide = `${kindWord} ${slideMatch[1]}`;
    } else if (sheetMatch) {
      currentSlide = `Sheet ${sheetMatch[1] || sheetMatch[2]}`;
    }
    units.push({
      location: currentSlide ? `${currentSlide} · Line ${idx + 1}` : `Line ${idx + 1}`,
      text: line,
    });
  });

  return {
    units,
    pageOrSheetCount: Math.max(1, Math.ceil(units.length / 25)),
    preview: units
      .slice(0, 6)
      .map((u) => u.text)
      .join('\n')
      .slice(0, 600),
    byteSize: Buffer.byteLength(text, 'utf-8'),
    contentHash: crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16),
  };
}

interface RuleMatchCapture {
  value: number;
  rawCurrency?: 'INR' | 'USD';
  rawUnit?: string;
  unitOverride?: string;
  formattedOverride?: string;
}

interface MetricRule {
  metricKey: DealMetricKey;
  label: string;
  unit: string;
  patterns: RegExp[];
  min: number;
  max: number;
  isCurrencyMetric?: boolean;
  rejectGrowthContext?: boolean;
  rejectTrailingPct?: boolean;
  parseMatch: (m: RegExpExecArray, fullText: string) => RuleMatchCapture | null;
  format: (v: number, currency?: 'INR' | 'USD') => string;
}

function parseFormattedNumber(raw?: string): number {
  if (!raw) return NaN;
  return Number(raw.replace(/,/g, ''));
}

function detectCurrencyToken(token?: string): 'INR' | 'USD' | undefined {
  if (!token) return undefined;
  const t = token.trim().toLowerCase();
  if (t.includes('$') || t.includes('usd')) return 'USD';
  if (t.includes('₹') || t.includes('rs') || t.includes('inr')) return 'INR';
  return undefined;
}

function isGrowthRateOrDiscountContext(
  fullText: string,
  matchStart: number,
  matchEnd: number,
  matchedText: string,
  opts?: { rejectTrailingPct?: boolean; rejectWeightOrPromo?: boolean }
): boolean {
  if (
    /\b(?:grew|grow(?:s|th|ing)?|increased?|rose|jumped|up\s+by|down\s+by|declined?|dropped?|fell|expanded|improved|yoy|y-o-y|mom|m-o-m|qoq|q-o-q|cagr)\b/i.test(
      matchedText
    ) &&
    !/\b(?:to|at)\s+(?:₹|rs\.?|inr|us\$|\$|usd)\s*\d/i.test(matchedText)
  ) {
    return true;
  }
  const trailing = fullText.slice(matchEnd, matchEnd + 20);
  if (/^\s*(?:yoy|y-o-y|mom|m-o-m|qoq|q-o-q|cagr|growth|increase|decline|drop)\b/i.test(trailing)) {
    return true;
  }
  if (opts?.rejectTrailingPct && /^\s*%/.test(trailing)) {
    return true;
  }
  if (
    opts?.rejectWeightOrPromo &&
    (/\b(?:off|discount|pack|gram|grams|weight|pouch|sachet|bottle)\b/i.test(matchedText) ||
      /^\s*(?:off|discount)\b/i.test(trailing))
  ) {
    return true;
  }
  const leading = fullText.slice(Math.max(0, matchStart - 16), matchStart);
  if (opts?.rejectWeightOrPromo && /\d\s*$/.test(leading)) {
    return true;
  }
  return false;
}

function parseCroreOrLakhCapture(m: RegExpExecArray, unitGroupIdx: number): RuleMatchCapture | null {
  const numVal = parseFormattedNumber(m[1]);
  if (!Number.isFinite(numVal)) return null;
  const rawUnitTok = (m[unitGroupIdx] || 'cr').toLowerCase();
  const isLakh = rawUnitTok === 'l' || rawUnitTok.startsWith('lac') || rawUnitTok.startsWith('lakh');
  const valueCr = isLakh ? Math.round((numVal / 100) * 1000) / 1000 : numVal;
  return {
    value: valueCr,
    rawCurrency: 'INR',
    rawUnit: isLakh ? 'lakhs' : 'cr',
  };
}

const INR_OR_USD_NUM = '(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const CR_OR_LAKH_UNIT = '(cr|crores?|lakhs?|lacs?|lac|l)\\b';

const EXTRACTION_RULES: MetricRule[] = [
  {
    metricKey: 'annual_revenue_cr',
    label: 'Annualised Revenue',
    unit: '₹ cr',
    patterns: [
      new RegExp(
        `(?:\\barr\\b|annual(?:ised|ized)?\\s+revenue|fy\\s*20?\\d{2}\\s+(?:net\\s+|gross\\s+)?revenue|revenue\\s+run[- ]?rate)[^\\d₹$]{0,28}(?:₹|rs\\.?|inr)?\\s*${INR_OR_USD_NUM}\\s*${CR_OR_LAKH_UNIT}`,
        'gi'
      ),
      new RegExp(
        `(?:₹|rs\\.?|inr)\\s*${INR_OR_USD_NUM}\\s*${CR_OR_LAKH_UNIT}\\s*(?:arr|annual(?:ised|ized)?\\s+revenue|run[- ]?rate)`,
        'gi'
      ),
    ],
    min: 0.05,
    max: 5000,
    isCurrencyMetric: true,
    rejectGrowthContext: true,
    parseMatch: (m) => parseCroreOrLakhCapture(m, 2),
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'monthly_revenue_cr',
    label: 'Monthly Revenue',
    unit: '₹ cr/mo',
    patterns: [
      new RegExp(
        `(?:monthly\\s+(?:net\\s+|gross\\s+)?revenue|\\bmrr\\b|monthly\\s+gmv|monthly\\s+net\\s+sales)[^\\d₹$]{0,28}(?:₹|rs\\.?|inr)?\\s*${INR_OR_USD_NUM}\\s*${CR_OR_LAKH_UNIT}`,
        'gi'
      ),
    ],
    min: 0.01,
    max: 500,
    isCurrencyMetric: true,
    rejectGrowthContext: true,
    parseMatch: (m) => parseCroreOrLakhCapture(m, 2),
    format: (v) => `₹${v} cr/mo`,
  },
  {
    metricKey: 'gross_margin_pct',
    label: 'Brand Gross Margin',
    unit: '%',
    patterns: [
      /(?:gross\s+margin|brand\s+gm|product\s+gm|net\s+gm|blended\s+gm|gm%|gm\s*(?:is|at|of|:|=)|cm0)[^\d]{0,24}(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%/gi,
      /(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%\s*(?:brand\s+)?(?:gross\s+margin|brand\s+gm)/gi,
    ],
    min: 5,
    max: 99,
    rejectGrowthContext: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: '%' } : null;
    },
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'cm2_margin_pct',
    label: 'CM2 Contribution Margin',
    unit: '%',
    patterns: [
      /(?:cm2|contribution\s+margin\s*2)[^\d-]{0,24}(-?(?:100(?:\.0+)?|\d{1,2}(?:\.\d+)?))\s*%/gi,
    ],
    min: -50,
    max: 90,
    rejectGrowthContext: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: '%' } : null;
    },
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'aov_inr',
    label: 'Average Order Value (AOV)',
    unit: '₹',
    patterns: [
      new RegExp(
        `(?:\\baov\\b|average\\s+order\\s+value)[^\\d₹$]{0,24}(₹|rs\\.?|inr|us\\$|\\$|usd)?\\s*${INR_OR_USD_NUM}(?:\\s*(usd|inr))?`,
        'gi'
      ),
      new RegExp(
        `(?:\\baov\\b|average\\s+order\\s+value)[^.\\n]{0,40}\\b(?:to|at)\\s+(₹|rs\\.?|inr|us\\$|\\$|usd)\\s*${INR_OR_USD_NUM}(?:\\s*(usd|inr))?`,
        'gi'
      ),
    ],
    min: 10,
    max: 500000,
    isCurrencyMetric: true,
    rejectGrowthContext: true,
    rejectTrailingPct: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[2]);
      if (!Number.isFinite(val)) return null;
      const currency = detectCurrencyToken(m[1] || m[3]) ?? 'INR';
      // Minimum sanity bounds by currency (USD AOV can be $15+; INR AOV >= ₹50)
      if (currency === 'INR' && val < 50) return null;
      if (currency === 'USD' && val < 5) return null;
      return {
        value: val,
        rawCurrency: currency,
        rawUnit: currency,
        unitOverride: currency === 'USD' ? 'USD' : '₹',
        formattedOverride:
          currency === 'USD'
            ? `$${val.toLocaleString('en-US')}`
            : `₹${Math.round(val).toLocaleString('en-IN')}`,
      };
    },
    format: (v, currency) =>
      currency === 'USD'
        ? `$${v.toLocaleString('en-US')}`
        : `₹${Math.round(v).toLocaleString('en-IN')}`,
  },
  {
    metricKey: 'repeat_rate_12m_pct',
    label: '12-Month Repeat Rate',
    unit: '%',
    patterns: [
      /(?:12[- ]?m(?:onth)?\s+repeat(?:\s+rate)?|repeat\s+(?:rate|order\s+share|customer\s+rate))[^\d]{0,24}(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%/gi,
      /(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%\s*(?:12[- ]?m(?:onth)?\s+)?repeat\s+(?:rate|customers)/gi,
    ],
    min: 1,
    max: 100,
    rejectGrowthContext: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: '%' } : null;
    },
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'cac_inr',
    label: 'Customer Acquisition Cost (CAC)',
    unit: '₹',
    patterns: [
      new RegExp(
        `(?:\\bcac\\b(?!\\s+payback)|customer\\s+acquisition\\s+cost)[^\\d₹$]{0,24}(₹|rs\\.?|inr|us\\$|\\$|usd)?\\s*${INR_OR_USD_NUM}(?:\\s*(usd|inr))?`,
        'gi'
      ),
    ],
    min: 5,
    max: 500000,
    isCurrencyMetric: true,
    rejectGrowthContext: true,
    rejectTrailingPct: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[2]);
      if (!Number.isFinite(val)) return null;
      const currency = detectCurrencyToken(m[1] || m[3]) ?? 'INR';
      if (currency === 'INR' && val < 20) return null;
      return {
        value: val,
        rawCurrency: currency,
        rawUnit: currency,
        unitOverride: currency === 'USD' ? 'USD' : '₹',
        formattedOverride:
          currency === 'USD'
            ? `$${val.toLocaleString('en-US')}`
            : `₹${Math.round(val).toLocaleString('en-IN')}`,
      };
    },
    format: (v, currency) =>
      currency === 'USD'
        ? `$${v.toLocaleString('en-US')}`
        : `₹${Math.round(v).toLocaleString('en-IN')}`,
  },
  {
    metricKey: 'cac_payback_months',
    label: 'CAC Payback',
    unit: 'months',
    patterns: [
      /(?:cac\s+payback|payback\s+period|payback)[^\d]{0,24}(\d{1,2}(?:\.\d+)?)\s*(?:months?|mos?|m\b)/gi,
    ],
    min: 0.5,
    max: 60,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: 'months' } : null;
    },
    format: (v) => `${v} mo`,
  },
  {
    metricKey: 'pre_money_valuation_cr',
    label: 'Pre-Money Valuation Ask',
    unit: '₹ cr',
    patterns: [
      new RegExp(
        `(?:pre[- ]?money(?:\\s+valuation)?|valuation\\s+(?:ask|cap)|entry\\s+valuation)[^\\d₹$]{0,28}(?:₹|rs\\.?|inr)?\\s*${INR_OR_USD_NUM}\\s*${CR_OR_LAKH_UNIT}`,
        'gi'
      ),
    ],
    min: 0.5,
    max: 2000,
    isCurrencyMetric: true,
    parseMatch: (m) => parseCroreOrLakhCapture(m, 2),
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'raise_size_cr',
    label: 'Round / Cheque Size',
    unit: '₹ cr',
    patterns: [
      new RegExp(
        `(?:raising|round\\s+size|cheque\\s+size|fundraise|seed\\s+round)[^\\d₹$]{0,28}(?:₹|rs\\.?|inr)?\\s*${INR_OR_USD_NUM}\\s*${CR_OR_LAKH_UNIT}`,
        'gi'
      ),
    ],
    min: 0.25,
    max: 500,
    isCurrencyMetric: true,
    parseMatch: (m) => parseCroreOrLakhCapture(m, 2),
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'runway_months',
    label: 'Cash Runway',
    unit: 'months',
    patterns: [/(?:runway)[^\d]{0,20}(\d{1,2}(?:\.\d+)?)\s*(?:months?|mos?)/gi],
    min: 1,
    max: 60,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: 'months' } : null;
    },
    format: (v) => `${v} mo`,
  },
  {
    metricKey: 'd2c_share_pct',
    label: 'D2C Channel Share',
    unit: '%',
    patterns: [
      /(?:d2c\s+(?:share|mix|revenue(?:\s+share)?))[^\d]{0,20}(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%/gi,
    ],
    min: 1,
    max: 100,
    rejectGrowthContext: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: '%' } : null;
    },
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'qcomm_share_pct',
    label: 'Quick-Commerce Share',
    unit: '%',
    patterns: [
      /(?:q[- ]?comm(?:erce)?|quick[- ]?commerce|blinkit\/zepto)(?:\s+(?:share|mix|channel|revenue(?:\s+share)?))?[^\d]{0,24}(100(?:\.0+)?|\d{1,2}(?:\.\d+)?)\s*%/gi,
    ],
    min: 1,
    max: 100,
    rejectGrowthContext: true,
    parseMatch: (m) => {
      const val = parseFormattedNumber(m[1]);
      return Number.isFinite(val) ? { value: val, rawUnit: '%' } : null;
    },
    format: (v) => `${v}%`,
  },
];

function extractMetricQualifiers(
  unitText: string,
  matchStart: number,
  matchEnd: number,
  metricKey: DealMetricKey
): {
  period?: string;
  basis?: 'actual' | 'projected' | 'target';
  scope?: 'gmv' | 'gross' | 'net';
} {
  // Inspect local context around the match plus any trailing bracketed spreadsheet header `[...]`
  const localWindow = unitText.slice(
    Math.max(0, matchStart - 45),
    Math.min(unitText.length, matchEnd + 45)
  );
  const bracketMatches = unitText.match(/\[[^\]]+\]/g);
  const context = `${localWindow} ${bracketMatches ? bracketMatches.join(' ') : ''}`;

  // Period extraction (normalized)
  let period: string | undefined;
  const qFy = context.match(/\b(Q[1-4])\s*FY\s*(?:20)?(\d{2})\b/i);
  const hFy = context.match(/\b(H[12])\s*FY\s*(?:20)?(\d{2})\b/i);
  const fyOnly = context.match(/\bFY\s*(?:20)?(\d{2})(?:-\d{2})?([AE])?\b/i);
  const monthYr = context.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(20\d{2})\b/i
  );
  const rolling = context.match(/\b(LTM|TTM|YTD|MTD)\b/i);
  const calYear = context.match(/\b(20[23]\d)\b/);

  if (qFy) period = `${qFy[1].toUpperCase()} FY${qFy[2]}`;
  else if (hFy) period = `${hFy[1].toUpperCase()} FY${hFy[2]}`;
  else if (fyOnly) period = `FY${fyOnly[1]}`;
  else if (monthYr) period = `${monthYr[1].slice(0, 3)} ${monthYr[2]}`;
  else if (rolling) period = rolling[1].toUpperCase();
  else if (calYear) period = calYear[1];

  // Basis extraction (actual vs projected vs target)
  let basis: 'actual' | 'projected' | 'target' | undefined;
  if (
    /\b(?:projected|projection|forecast|estimate[ds]?|est\.?|expected|plan(?:ned)?|budget(?:ed)?|guidance)\b/i.test(
      context
    ) ||
    /\bFY\s*(?:20)?\d{2}E\b/i.test(context)
  ) {
    basis = 'projected';
  } else if (/\b(?:target(?:ed|ing)?|goal|aspirational|steady[- ]?state)\b/i.test(context)) {
    basis = 'target';
  } else if (
    /\b(?:actuals?|audited|realised|realized|achieved|historical)\b/i.test(context) ||
    /\bFY\s*(?:20)?\d{2}A\b/i.test(context)
  ) {
    basis = 'actual';
  }

  // Scope extraction (gmv vs gross vs net) — avoid misclassifying the phrase "gross margin" as gross revenue scope
  let scope: 'gmv' | 'gross' | 'net' | undefined;
  if (/\b(?:gmv|gross\s+merchandise\s+value)\b/i.test(context)) {
    scope = 'gmv';
  } else if (
    /\b(?:net\s+(?:revenue|sales|arr|mrr|margin|realisation|realization)|net\s+of\s+(?:returns|gst|discounts))\b/i.test(
      context
    )
  ) {
    scope = 'net';
  } else if (
    metricKey !== 'gross_margin_pct' &&
    /\b(?:gross\s+(?:revenue|sales|arr|mrr|billings|sales\s+value))\b/i.test(context)
  ) {
    scope = 'gross';
  }

  return { period, basis, scope };
}

function buildCenteredExcerpt(text: string, matchIndex: number, matchLen: number): string {
  const start = Math.max(0, matchIndex - 90);
  const end = Math.min(text.length, matchIndex + matchLen + 90);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < text.length ? '…' : '';
  return `${prefix}${text.slice(start, end).trim()}${suffix}`;
}

export function extractCitedMetricsFromUnits(
  doc: DealDocumentRecord,
  units: IndexedUnit[]
): ExtractedDealMetric[] {
  const results: ExtractedDealMetric[] = [];
  // Dedupe within doc by (metricKey + qualifiers + rounded value) so period-distinct rows AND genuine within-doc contradictions both survive!
  const seenSignatureInDoc = new Set<string>();
  const epistemicTag: ExtractedDealMetric['epistemicTag'] =
    doc.kind === 'founder_call_notes' ? 'founder_reported' : 'company_reported';

  for (const unit of units) {
    for (const rule of EXTRACTION_RULES) {
      for (const baseRx of rule.patterns) {
        const rx = new RegExp(baseRx.source, baseRx.flags.includes('g') ? baseRx.flags : `${baseRx.flags}g`);
        let m: RegExpExecArray | null;
        while ((m = rx.exec(unit.text)) !== null) {
          const matchStart = m.index;
          const matchEnd = matchStart + m[0].length;

          if (
            rule.rejectGrowthContext &&
            isGrowthRateOrDiscountContext(unit.text, matchStart, matchEnd, m[0], {
              rejectTrailingPct: rule.rejectTrailingPct,
              rejectWeightOrPromo: rule.metricKey === 'gross_margin_pct',
            })
          ) {
            continue;
          }

          const captured = rule.parseMatch(m, unit.text);
          if (!captured) continue;
          const { value, rawCurrency, rawUnit, unitOverride, formattedOverride } = captured;
          if (!Number.isFinite(value) || value < rule.min || value > rule.max) continue;

          // Prevent INR crore rules from accidentally matching USD figures (e.g. "$5M")
          if (
            rule.isCurrencyMetric &&
            rule.unit.includes('₹ cr') &&
            /\$\s*\d/.test(m[0])
          ) {
            continue;
          }

          const qualifiers = extractMetricQualifiers(unit.text, matchStart, matchEnd, rule.metricKey);
          const signature = [
            rule.metricKey,
            qualifiers.period || '',
            qualifiers.basis || '',
            qualifiers.scope || '',
            rawCurrency || '',
            Math.round(value * 1000) / 1000,
          ].join('|');

          if (seenSignatureInDoc.has(signature)) continue;
          seenSignatureInDoc.add(signature);

          results.push({
            id: `dm_${crypto.randomBytes(5).toString('hex')}`,
            metricKey: rule.metricKey,
            label: rule.label,
            value,
            unit: unitOverride ?? rule.unit,
            formattedValue: formattedOverride ?? rule.format(value, rawCurrency),
            epistemicTag,
            confidence: doc.kind === 'mis_spreadsheet' ? 'high' : 'medium',
            period: qualifiers.period,
            basis: qualifiers.basis,
            scope: qualifiers.scope,
            rawCurrency,
            rawUnit,
            citation: {
              documentId: doc.id,
              documentName: doc.name,
              documentKind: doc.kind,
              location: unit.location,
              verbatimExcerpt: buildCenteredExcerpt(unit.text, matchStart, m[0].length),
            },
          });
        }
      }
    }
  }
  return results;
}

const PERCENTAGE_METRIC_KEYS: ReadonlySet<DealMetricKey> = new Set([
  'gross_margin_pct',
  'cm2_margin_pct',
  'repeat_rate_12m_pct',
  'd2c_share_pct',
  'qcomm_share_pct',
]);

const MONTH_METRIC_KEYS: ReadonlySet<DealMetricKey> = new Set([
  'cac_payback_months',
  'runway_months',
]);

function describeQualifiers(m: ExtractedDealMetric): string | undefined {
  const parts = [m.period, m.basis, m.scope?.toUpperCase(), m.rawCurrency].filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

function checkQualifierCompatibility(
  a: ExtractedDealMetric,
  b: ExtractedDealMetric
): {
  compatible: boolean;
  mismatchReason?: DealReconciliationNote['reason'];
  explanation?: string;
} {
  const currA = a.rawCurrency ?? (a.unit === 'USD' ? 'USD' : 'INR');
  const currB = b.rawCurrency ?? (b.unit === 'USD' ? 'USD' : 'INR');
  if (currA !== currB) {
    return {
      compatible: false,
      mismatchReason: 'currency_mismatch',
      explanation: `Different currencies (${currA} vs ${currB})`,
    };
  }

  if (a.period && b.period && a.period.toUpperCase() !== b.period.toUpperCase()) {
    return {
      compatible: false,
      mismatchReason: 'period_mismatch',
      explanation: `Different reporting periods (${a.period} vs ${b.period})`,
    };
  }

  const effBasisA = a.basis ?? 'actual';
  const effBasisB = b.basis ?? 'actual';
  if (effBasisA !== effBasisB) {
    return {
      compatible: false,
      mismatchReason: 'actual_vs_projected',
      explanation: `Different reporting bases (${effBasisA} vs ${effBasisB})`,
    };
  }

  if (a.scope && b.scope && a.scope !== b.scope) {
    return {
      compatible: false,
      mismatchReason: 'scope_mismatch',
      explanation: `Different revenue/margin definitions (${a.scope.toUpperCase()} vs ${b.scope.toUpperCase()})`,
    };
  }

  return { compatible: true };
}

function deterministicId(prefix: string, seed: string): string {
  return `${prefix}_${crypto.createHash('sha256').update(seed).digest('hex').slice(0, 10)}`;
}

/**
 * Full reconciliation engine distinguishing:
 *  - Genuine cross-doc & within-doc contradictions on compatible (period, basis, scope, currency)
 *  - Non-contradiction reconciliation notes (e.g. FY25 vs FY26, Actual vs Projected, GMV vs Net)
 *  - Cross-metric arithmetic impossibilities (MRR*12 vs ARR > 20% off, CM2 > Gross Margin, D2C + Q-comm > 100%)
 */
export function analyzeDealReconciliation(
  metrics: ExtractedDealMetric[]
): {
  contradictions: DealContradiction[];
  reconciliationNotes: DealReconciliationNote[];
} {
  const byKey = new Map<DealMetricKey, ExtractedDealMetric[]>();
  for (const m of metrics) {
    const arr = byKey.get(m.metricKey) ?? [];
    arr.push(m);
    byKey.set(m.metricKey, arr);
  }

  const contradictions: DealContradiction[] = [];
  const reconciliationNotes: DealReconciliationNote[] = [];
  const seenPairKeys = new Set<string>();

  for (const [metricKey, items] of byKey.entries()) {
    if (items.length < 2) continue;
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i];
        const b = items[j];
        // Allow cross-doc AND within-doc comparisons as long as location differs
        if (
          a.citation.documentId === b.citation.documentId &&
          a.citation.location === b.citation.location
        ) {
          continue;
        }
        const pairSig = [
          metricKey,
          [
            `${a.citation.documentId}:${a.citation.location}:${a.value}`,
            `${b.citation.documentId}:${b.citation.location}:${b.value}`,
          ]
            .sort()
            .join('<>'),
        ].join('::');
        if (seenPairKeys.has(pairSig)) continue;
        seenPairKeys.add(pairSig);

        const absDiff = Math.abs(a.value - b.value);
        if (absDiff < 0.0001) continue;

        const compat = checkQualifierCompatibility(a, b);
        if (!compat.compatible && compat.mismatchReason) {
          reconciliationNotes.push({
            id: deterministicId('rec', pairSig),
            metricKey,
            metricLabel: a.label,
            reason: compat.mismatchReason,
            summary: `${a.label}: ${a.citation.documentName} (${a.formattedValue}) vs ${b.citation.documentName} (${b.formattedValue}) — ${compat.explanation} (not flagged as a contradiction).`,
            claimA: {
              value: a.formattedValue,
              source: a.citation.documentName,
              location: a.citation.location,
              qualifier: describeQualifiers(a),
            },
            claimB: {
              value: b.formattedValue,
              source: b.citation.documentName,
              location: b.citation.location,
              qualifier: describeQualifiers(b),
            },
          });
          continue;
        }

        const denom = Math.max(Math.abs(a.value), Math.abs(b.value), 0.0001);
        const deltaPct = Math.round((absDiff / denom) * 100);

        let isContradiction = false;
        let severity: 'high' | 'medium' = 'medium';
        let deltaDescriptor = `${deltaPct}%`;

        if (PERCENTAGE_METRIC_KEYS.has(metricKey)) {
          if (absDiff >= 4) {
            isContradiction = true;
            severity = absDiff >= 10 ? 'high' : 'medium';
            const pp = Math.round(absDiff * 10) / 10;
            deltaDescriptor = `${pp} pp (${deltaPct}%)`;
          }
        } else if (MONTH_METRIC_KEYS.has(metricKey)) {
          if (deltaPct >= 15 || absDiff >= 2) {
            isContradiction = true;
            severity = deltaPct >= 25 || absDiff >= 4 ? 'high' : 'medium';
            const moDiff = Math.round(absDiff * 10) / 10;
            deltaDescriptor = `${moDiff} mo (${deltaPct}%)`;
          }
        } else {
          if (deltaPct >= 10) {
            isContradiction = true;
            severity = deltaPct >= 20 ? 'high' : 'medium';
          }
        }

        if (isContradiction) {
          const scopeLabel =
            a.citation.documentId === b.citation.documentId
              ? `within ${a.citation.documentName} (${a.citation.location} vs ${b.citation.location})`
              : `between ${a.citation.documentName} (${a.formattedValue}) and ${b.citation.documentName} (${b.formattedValue})`;
          contradictions.push({
            id: deterministicId('con', pairSig),
            metricKey,
            metricLabel: a.label,
            severity,
            summary: `${a.label} diverges by ${deltaDescriptor} ${scopeLabel}.`,
            claimA: {
              value: a.formattedValue,
              source: a.citation.documentName,
              location: a.citation.location,
              excerpt: a.citation.verbatimExcerpt,
            },
            claimB: {
              value: b.formattedValue,
              source: b.citation.documentName,
              location: b.citation.location,
              excerpt: b.citation.verbatimExcerpt,
            },
            deltaPct,
          });
        }
      }
    }
  }

  // Cross-metric arithmetic impossibilities
  // 1) MRR * 12 vs ARR (> 20% divergence on compatible qualifiers)
  const mrrList = byKey.get('monthly_revenue_cr') ?? [];
  const arrList = byKey.get('annual_revenue_cr') ?? [];
  for (const mrr of mrrList) {
    for (const arr of arrList) {
      if (!checkQualifierCompatibility(mrr, arr).compatible) continue;
      const impliedArr = Math.round(mrr.value * 12 * 100) / 100;
      const denom = Math.max(impliedArr, arr.value, 0.0001);
      const diffPct = Math.round((Math.abs(impliedArr - arr.value) / denom) * 100);
      if (diffPct > 20) {
        const sig = `arith:mrr_arr:${mrr.citation.documentId}:${arr.citation.documentId}`;
        if (!seenPairKeys.has(sig)) {
          seenPairKeys.add(sig);
          contradictions.push({
            id: deterministicId('con', sig),
            metricKey: 'annual_revenue_cr',
            metricLabel: 'MRR × 12 vs Annualised Revenue',
            severity: 'high',
            summary: `Arithmetic inconsistency: 12 × Monthly Revenue (${mrr.formattedValue} → ₹${impliedArr} cr) diverges by ${diffPct}% from reported Annualised Revenue (${arr.formattedValue}).`,
            claimA: {
              value: `${mrr.formattedValue} (×12 = ₹${impliedArr} cr)`,
              source: mrr.citation.documentName,
              location: mrr.citation.location,
              excerpt: mrr.citation.verbatimExcerpt,
            },
            claimB: {
              value: arr.formattedValue,
              source: arr.citation.documentName,
              location: arr.citation.location,
              excerpt: arr.citation.verbatimExcerpt,
            },
            deltaPct: diffPct,
          });
        }
      }
    }
  }

  // 2) CM2 > Gross Margin (arithmetically impossible)
  const cm2List = byKey.get('cm2_margin_pct') ?? [];
  const gmList = byKey.get('gross_margin_pct') ?? [];
  for (const cm2 of cm2List) {
    for (const gm of gmList) {
      if (!checkQualifierCompatibility(cm2, gm).compatible) continue;
      if (cm2.value > gm.value) {
        const sig = `arith:cm2_gm:${cm2.citation.documentId}:${gm.citation.documentId}`;
        if (!seenPairKeys.has(sig)) {
          seenPairKeys.add(sig);
          const diffPp = Math.round((cm2.value - gm.value) * 10) / 10;
          contradictions.push({
            id: deterministicId('con', sig),
            metricKey: 'cm2_margin_pct',
            metricLabel: 'CM2 vs Brand Gross Margin',
            severity: 'high',
            summary: `Arithmetic impossibility: CM2 Contribution Margin (${cm2.formattedValue}) exceeds Brand Gross Margin (${gm.formattedValue}) by ${diffPp} pp.`,
            claimA: {
              value: cm2.formattedValue,
              source: cm2.citation.documentName,
              location: cm2.citation.location,
              excerpt: cm2.citation.verbatimExcerpt,
            },
            claimB: {
              value: gm.formattedValue,
              source: gm.citation.documentName,
              location: gm.citation.location,
              excerpt: gm.citation.verbatimExcerpt,
            },
            deltaPct: Math.round((diffPp / Math.max(gm.value, 1)) * 100),
          });
        }
      }
    }
  }

  // 3) D2C Share + Q-Commerce Share > 100%
  const d2cList = byKey.get('d2c_share_pct') ?? [];
  const qcommList = byKey.get('qcomm_share_pct') ?? [];
  for (const d2c of d2cList) {
    for (const qc of qcommList) {
      if (!checkQualifierCompatibility(d2c, qc).compatible) continue;
      const sum = Math.round((d2c.value + qc.value) * 10) / 10;
      if (sum > 100) {
        const sig = `arith:channel_mix:${d2c.citation.documentId}:${qc.citation.documentId}`;
        if (!seenPairKeys.has(sig)) {
          seenPairKeys.add(sig);
          contradictions.push({
            id: deterministicId('con', sig),
            metricKey: 'd2c_share_pct',
            metricLabel: 'Channel Mix (D2C + Q-Commerce)',
            severity: 'high',
            summary: `Arithmetic impossibility: D2C Share (${d2c.formattedValue}) + Quick-Commerce Share (${qc.formattedValue}) sums to ${sum}%, exceeding 100%.`,
            claimA: {
              value: d2c.formattedValue,
              source: d2c.citation.documentName,
              location: d2c.citation.location,
              excerpt: d2c.citation.verbatimExcerpt,
            },
            claimB: {
              value: qc.formattedValue,
              source: qc.citation.documentName,
              location: qc.citation.location,
              excerpt: qc.citation.verbatimExcerpt,
            },
            deltaPct: Math.round(sum - 100),
          });
        }
      }
    }
  }

  return { contradictions, reconciliationNotes };
}

export function detectDealContradictions(metrics: ExtractedDealMetric[]): DealContradiction[] {
  return analyzeDealReconciliation(metrics).contradictions;
}

const DOC_KIND_AUTHORITY_RANK: Record<DealDocumentKind, number> = {
  mis_spreadsheet: 4,
  pitch_deck: 3,
  founder_call_notes: 2,
  other: 1,
};

/**
 * Selects the single authoritative metric per key:
 *   latest MIS Spreadsheet > Pitch Deck > Founder Call Notes > Other,
 *   preferring actual/unspecified over projected/target, and newest document first!
 */
export function computeAuthoritativeMetrics(
  documents: DealDocumentRecord[],
  metrics: ExtractedDealMetric[]
): Partial<Record<DealMetricKey, ExtractedDealMetric>> {
  const docUploadedMs = new Map<string, number>();
  documents.forEach((doc, idx) => {
    const ts = Date.parse(doc.uploadedAt);
    docUploadedMs.set(doc.id, Number.isNaN(ts) ? documents.length - idx : ts);
  });

  const byKey = new Map<DealMetricKey, ExtractedDealMetric[]>();
  for (const m of metrics) {
    const arr = byKey.get(m.metricKey) ?? [];
    arr.push(m);
    byKey.set(m.metricKey, arr);
  }

  const authoritative: Partial<Record<DealMetricKey, ExtractedDealMetric>> = {};
  for (const [key, candidates] of byKey.entries()) {
    const sorted = [...candidates].sort((a, b) => {
      // 1. Document kind precedence (MIS > Pitch Deck > Founder Notes > Other)
      const kindDiff =
        (DOC_KIND_AUTHORITY_RANK[b.citation.documentKind] ?? 0) -
        (DOC_KIND_AUTHORITY_RANK[a.citation.documentKind] ?? 0);
      if (kindDiff !== 0) return kindDiff;

      // 2. Actual/unspecified beats projected/target
      const basisRank = (m: ExtractedDealMetric) =>
        m.basis === 'actual' ? 3 : m.basis === undefined ? 2 : 1;
      const basisDiff = basisRank(b) - basisRank(a);
      if (basisDiff !== 0) return basisDiff;

      // 3. Newest uploaded document first
      const tsDiff =
        (docUploadedMs.get(b.citation.documentId) ?? 0) -
        (docUploadedMs.get(a.citation.documentId) ?? 0);
      if (tsDiff !== 0) return tsDiff;

      // 4. Prefer INR for INR-mandate metrics
      const currRank = (m: ExtractedDealMetric) => (m.rawCurrency === 'USD' ? 0 : 1);
      return currRank(b) - currRank(a);
    });
    if (sorted[0]) authoritative[key] = sorted[0];
  }

  return authoritative;
}

const METRIC_EVIDENCE_REQUESTS: Record<DealMetricKey, string> = {
  pre_money_valuation_cr: 'Signed cap table, term sheet / SHA, and MCA PAS-3 allotment filings.',
  raise_size_cr: 'Signed term sheet, proposed post-money cap table, and Sauce pro-rata allocation schedule.',
  gross_margin_pct: 'SKU-level landed COGS build, audited monthly P&L, and promotional discount ledger.',
  cm2_margin_pct: 'Channel-wise contribution P&L net of freight, packaging, payment gateway & marketplace take-rates.',
  repeat_rate_12m_pct: 'Raw order-level 6m/12m customer cohort dump split by full-price vs discounted orders.',
  cac_payback_months: 'Channel-wise paid marketing ledger (Meta/Google/Amazon/Q-comm) tied to new-buyer CM2.',
  cac_inr: 'Monthly ad spend export and first-order attribution report by acquisition channel.',
  annual_revenue_cr: 'GST GSTR-3B / GSTR-1 filings reconciled against audited financials and MIS net revenue.',
  monthly_revenue_cr: 'Last 12 months monthly MIS P&L reconciled to bank receipts and GST filings.',
  runway_months: 'Latest bank statements, monthly net burn schedule, and working-capital facility terms.',
  aov_inr: 'Channel-wise order export detailing gross MRP, net selling price, and RTO/return rates.',
  d2c_share_pct: 'Channel revenue mix tab across D2C, marketplaces, quick-commerce, and offline GT/MT.',
  qcomm_share_pct: 'Blinkit/Zepto/Instamart PO & payout statements showing net realization after platform ads.',
};

function checkSauceExclusionsAndGeo(context?: {
  sector?: string;
  geography?: string;
  companyName?: string;
  documents?: DealDocumentRecord[];
}): { status: 'pass' | 'fail' | 'unknown'; observed: string; note: string } {
  const geo = (context?.geography || '').trim();
  const sector = (context?.sector || '').trim();
  const previewText = (context?.documents ?? [])
    .map((d) => d.extractedPreview)
    .join(' ')
    .slice(0, 1200);
  const hay = `${sector} ${context?.companyName || ''} ${previewText}`.toLowerCase();

  const exclusions = buildSauceFundDnaMandate().exclusions;
  const isB2bSaas =
    /\b(b2b\s+saas|enterprise\s+software|developer\s+tools?|devtools|api\s+infrastructure|cloud\s+infrastructure|enterprise\s+devops)\b/i.test(
      hay
    );
  const isHeavyCapexOrTrading =
    /\b(heavy\s+industrial|commodity\s+trading|unbranded\s+trading|pure\s+trading|mining|oil\s+and\s+gas)\b/i.test(
      hay
    );

  if (isB2bSaas) {
    return {
      status: 'fail',
      observed: `${sector || 'Sector'} (${geo || 'Unspecified geo'})`,
      note: `Triggers Sauce exclusion: ${exclusions[0]?.label || 'Exclude enterprise B2B software and developer infrastructure'}.`,
    };
  }
  if (isHeavyCapexOrTrading) {
    return {
      status: 'fail',
      observed: `${sector || 'Sector'} (${geo || 'Unspecified geo'})`,
      note: `Triggers Sauce exclusion: ${exclusions[1]?.label || 'Exclude heavy industrial CapEx and unbranded commodity trading'}.`,
    };
  }

  if (!geo) {
    return {
      status: 'unknown',
      observed: `${sector || 'Consumer'} · Geography unspecified`,
      note: 'Verify majority revenue is India-first consumer brand sales.',
    };
  }
  if (!/\bindia\b/i.test(geo)) {
    return {
      status: 'fail',
      observed: `${sector || 'Consumer'} · ${geo}`,
      note: `Outside Sauce.vc geography mandate (${SAUCE_MANDATE.scope}).`,
    };
  }

  return {
    status: 'pass',
    observed: `${sector || 'Indian Consumer Brands'} · ${geo}`,
    note: 'Aligned with Sauce.vc India-first consumer brand scope and clears fund exclusions.',
  };
}

export function evaluateDealAgainstMandate(
  metrics: ExtractedDealMetric[],
  contradictions: DealContradiction[],
  context?: {
    documents?: DealDocumentRecord[];
    sector?: string;
    geography?: string;
    companyName?: string;
  }
): {
  mandateEvaluation: MandateEvaluationRow[];
  missingMetrics: DealRoomRecord['missingMetrics'];
  diligenceQuestions: DiligenceQuestionItem[];
  authoritativeMetrics: Partial<Record<DealMetricKey, ExtractedDealMetric>>;
  killFlags: KillFlag[];
} {
  const authoritativeMetrics = computeAuthoritativeMetrics(context?.documents ?? [], metrics);
  const conflictedKeys = new Set<DealMetricKey>(contradictions.map((c) => c.metricKey));

  const gm = authoritativeMetrics.gross_margin_pct;
  const payback = authoritativeMetrics.cac_payback_months;
  const preMoney = authoritativeMetrics.pre_money_valuation_cr;
  const raise = authoritativeMetrics.raise_size_cr;
  const rev = authoritativeMetrics.annual_revenue_cr;
  const repeat = authoritativeMetrics.repeat_rate_12m_pct;

  const [chequeMin, chequeMax] = SAUCE_MANDATE.firstChequeCr;
  const postMoneyCr =
    preMoney !== undefined
      ? Math.round((preMoney.value + (raise?.value ?? chequeMax)) * 100) / 100
      : undefined;
  const impliedOwnershipPct =
    postMoneyCr && postMoneyCr > 0
      ? Math.round((chequeMax / postMoneyCr) * 1000) / 10
      : undefined;

  // Gate 1: Entry Post-Money Valuation Cap <= ₹100 cr (Mandatory)
  const valConflicted =
    conflictedKeys.has('pre_money_valuation_cr') || conflictedKeys.has('raise_size_cr');
  const gate1Status: MandateEvaluationRow['status'] = valConflicted
    ? 'unknown'
    : postMoneyCr === undefined
      ? 'unknown'
      : postMoneyCr <= SAUCE_MANDATE.valuationCapCr
        ? 'pass'
        : 'fail';
  const gate1Observed = !preMoney
    ? 'Not disclosed in uploaded docs'
    : `Pre-money ${preMoney.formattedValue}${raise ? ` + Raise ${raise.formattedValue} = ₹${postMoneyCr} cr post-money` : ` (~₹${postMoneyCr} cr post-money w/ ₹${chequeMax} cr cheque)`} (${preMoney.citation.location})`;
  const gate1Note = valConflicted
    ? 'Valuation or round size is conflicted across documents — reconcile before gate sign-off.'
    : postMoneyCr === undefined
      ? 'Confirm cap table, target pre-money valuation, and post-money cap before partner meeting.'
      : postMoneyCr <= SAUCE_MANDATE.valuationCapCr
        ? `Post-money (₹${postMoneyCr} cr) clears Sauce.vc <= ₹${SAUCE_MANDATE.valuationCapCr} cr entry discipline.`
        : `Implied post-money (₹${postMoneyCr} cr) breaches Sauce.vc ₹${SAUCE_MANDATE.valuationCapCr} cr valuation ceiling.`;

  // Gate 2: First Cheque (₹4–5 cr) & Implied Ownership (>= 10%) Fit (Mandatory)
  const roundConflicted =
    conflictedKeys.has('raise_size_cr') || conflictedKeys.has('pre_money_valuation_cr');
  let gate2Status: MandateEvaluationRow['status'] = 'unknown';
  let gate2Note = `Confirm round size for Sauce ₹${chequeMin}–${chequeMax} cr first cheque and >= 10% ownership target.`;
  if (roundConflicted) {
    gate2Status = 'unknown';
    gate2Note = 'Round size or entry valuation is conflicted — reconcile cap table before sign-off.';
  } else if (raise || postMoneyCr !== undefined) {
    const roundFits = raise ? raise.value >= 1 && raise.value <= 20 : true;
    const ownershipFits = impliedOwnershipPct !== undefined ? impliedOwnershipPct >= 10 : null;
    if (ownershipFits === false) {
      gate2Status = 'fail';
      gate2Note = `A ₹${chequeMax} cr Sauce first cheque at ₹${postMoneyCr} cr post-money yields only ${impliedOwnershipPct}% ownership (below 10% target).`;
    } else if (!roundFits) {
      gate2Status = 'fail';
      gate2Note = `Round size (${raise?.formattedValue}) falls outside Sauce ₹${chequeMin}–${chequeMax} cr lead/co-lead cheque discipline.`;
    } else if (raise && ownershipFits === true) {
      gate2Status = 'pass';
      gate2Note = `Round (${raise.formattedValue}) supports Sauce ₹${chequeMin}–${chequeMax} cr cheque with ~${impliedOwnershipPct}% entry ownership (>= 10%).`;
    } else {
      gate2Status = 'unknown';
      gate2Note = raise
        ? `Round size (${raise.formattedValue}) fits cheque band, but pre-money valuation is missing to verify >= 10% ownership.`
        : `Implied ownership is ~${impliedOwnershipPct}%, but total round size is not disclosed.`;
    }
  }
  const gate2Observed = [
    raise ? `Round: ${raise.formattedValue} (${raise.citation.location})` : null,
    impliedOwnershipPct !== undefined ? `Implied ₹${chequeMax} cr stake: ${impliedOwnershipPct}%` : null,
  ]
    .filter(Boolean)
    .join(' · ') || 'Not disclosed in uploaded docs';

  // Gate 3: Brand Gross Margin >= 50% (Mandatory; downgraded to unknown if conflicted!)
  const gmConflicted = conflictedKeys.has('gross_margin_pct');
  const gate3Status: MandateEvaluationRow['status'] = gmConflicted
    ? 'unknown'
    : !gm
      ? 'unknown'
      : gm.value >= SAUCE_MANDATE.brandGrossMarginMin
        ? 'pass'
        : 'fail';
  const gate3Note = gmConflicted
    ? 'Gross margin is conflicted across documents (e.g. Deck vs MIS) — downgraded to unknown until reconciled.'
    : !gm
      ? 'Request SKU-level COGS & landed margin sheet.'
      : gm.value >= SAUCE_MANDATE.brandGrossMarginMin
        ? `Clears Sauce >= ${SAUCE_MANDATE.brandGrossMarginMin}% gross margin bar; verify net of promotional discounting.`
        : `Below ${SAUCE_MANDATE.brandGrossMarginMin}% brand gross margin gate — check freight/packaging/COGS levers.`;

  // Gate 4: CAC Payback <= 12 months
  const paybackConflicted = conflictedKeys.has('cac_payback_months');
  const gate4Status: MandateEvaluationRow['status'] = paybackConflicted
    ? 'unknown'
    : !payback
      ? 'unknown'
      : payback.value <= SAUCE_MANDATE.paybackMaxMonths
        ? 'pass'
        : 'fail';
  const gate4Note = paybackConflicted
    ? 'CAC payback is conflicted across documents — reconcile channel attribution before sign-off.'
    : !payback
      ? 'Request channel-wise blended & paid CAC payback cohorts.'
      : payback.value <= SAUCE_MANDATE.paybackMaxMonths
        ? `Within ${SAUCE_MANDATE.paybackMaxMonths}-month payback discipline.`
        : `Payback exceeds ${SAUCE_MANDATE.paybackMaxMonths} months — capital intensity risk.`;

  // Gate 5: Repeat Pull & Scale Path (NEVER auto-PASS when repeat is missing; evaluates requiredCagrPct(rev, 500, 7))
  const repeatConflicted =
    conflictedKeys.has('repeat_rate_12m_pct') || conflictedKeys.has('annual_revenue_cr');
  const reqCagr7Yr = rev ? requiredCagrPct(rev.value, SAUCE_MANDATE.revenueBarCr, 7) : null;
  let gate5Status: MandateEvaluationRow['status'] = 'unknown';
  let gate5Note = 'Verify 6m/12m organic repeat cohorts excluding deep discount codes and current ARR scale.';
  if (repeatConflicted) {
    gate5Status = 'unknown';
    gate5Note = 'Revenue or repeat rate is conflicted across documents — reconcile cohorts before sign-off.';
  } else if (!repeat) {
    // Strictly UNKNOWN when repeat is missing — never auto-PASS!
    gate5Status = 'unknown';
    gate5Note = rev
      ? `12m repeat rate missing (cannot pass without retention proof). At ${rev.formattedValue}, hitting ₹${SAUCE_MANDATE.revenueBarCr} cr in 7 yrs requires ${reqCagr7Yr}% CAGR.`
      : '12m repeat rate and annualised revenue are missing — request order-level cohorts.';
  } else if (repeat.value < 25) {
    gate5Status = 'fail';
    gate5Note = `12m repeat (${repeat.formattedValue}) is below 25% repeat-pull floor${reqCagr7Yr !== null ? `; scale path requires ${reqCagr7Yr}% 7-yr CAGR to ₹${SAUCE_MANDATE.revenueBarCr} cr` : ''}.`;
  } else if (!rev) {
    gate5Status = 'unknown';
    gate5Note = `12m repeat (${repeat.formattedValue}) clears 25% bar, but current ARR is missing to model required 7-yr CAGR to ₹${SAUCE_MANDATE.revenueBarCr} cr.`;
  } else if (reqCagr7Yr !== null && reqCagr7Yr > 125) {
    gate5Status = 'fail';
    gate5Note = `At ${rev.formattedValue}, reaching ₹${SAUCE_MANDATE.revenueBarCr} cr in 7 yrs requires an extreme ${reqCagr7Yr}% annual CAGR despite ${repeat.formattedValue} repeat.`;
  } else {
    gate5Status = 'pass';
    gate5Note = `12m repeat (${repeat.formattedValue}) clears bar; reaching ₹${SAUCE_MANDATE.revenueBarCr} cr in 7 yrs from ${rev.formattedValue} requires ${reqCagr7Yr}% CAGR.`;
  }

  // Gate 6: India Consumer Scope & Exclusions (Mandatory)
  const scopeCheck = checkSauceExclusionsAndGeo(context);

  const mandateEvaluation: MandateEvaluationRow[] = [
    {
      gate: 'Entry Valuation Cap',
      mandateRule: `Post-money <= ₹${SAUCE_MANDATE.valuationCapCr} cr`,
      observed: gate1Observed,
      status: gate1Status,
      note: gate1Note,
      mandatory: true,
    },
    {
      gate: 'First Cheque / Ownership Fit',
      mandateRule: `₹${chequeMin}–${chequeMax} cr cheque · >= 10% ownership`,
      observed: gate2Observed,
      status: gate2Status,
      note: gate2Note,
      mandatory: true,
    },
    {
      gate: 'Brand Gross Margin',
      mandateRule: `>= ${SAUCE_MANDATE.brandGrossMarginMin}% sustainable brand GM`,
      observed: gm ? `${gm.formattedValue} (${gm.citation.location})` : 'Not disclosed in uploaded docs',
      status: gate3Status,
      note: gate3Note,
      mandatory: true,
    },
    {
      gate: 'CAC Payback',
      mandateRule: `<= ${SAUCE_MANDATE.paybackMaxMonths} months payback`,
      observed: payback ? `${payback.formattedValue} (${payback.citation.location})` : 'Not disclosed in uploaded docs',
      status: gate4Status,
      note: gate4Note,
      mandatory: false,
    },
    {
      gate: 'Repeat Pull & Scale Path',
      mandateRule: `Path to ₹${SAUCE_MANDATE.revenueBarCr} cr (7-yr CAGR) & >= 25% 12m repeat`,
      observed:
        [
          rev ? `Rev: ${rev.formattedValue} (${reqCagr7Yr}% 7-yr CAGR)` : null,
          repeat ? `Repeat: ${repeat.formattedValue}` : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Not disclosed in uploaded docs',
      status: gate5Status,
      note: gate5Note,
      mandatory: false,
    },
    {
      gate: 'India Consumer Scope & Exclusions',
      mandateRule: `${SAUCE_MANDATE.scope} (no B2B SaaS / heavy CapEx / pure trading)`,
      observed: scopeCheck.observed,
      status: scopeCheck.status,
      note: scopeCheck.note,
      mandatory: true,
    },
  ];

  // Evaluate Sauce Kill Criteria from lens.ts (excluding conflicted metrics so noisy claims don't falsely clear)
  const computedKillFlags = evaluateSauceKillFlags({
    paybackMonths: !paybackConflicted ? payback?.value : undefined,
    grossMarginPct: !gmConflicted ? gm?.value : undefined,
    valuationCr: !valConflicted ? postMoneyCr : undefined,
    repeatProven: !repeatConflicted && repeat ? repeat.value >= 25 : false,
  });

  const presentKeys = new Set(metrics.map((m) => m.metricKey));
  const missingMetrics = REQUIRED_VC_METRICS.filter((req) => !presentKeys.has(req.metricKey));

  // Build VOI-ranked, metric/gate-specific Diligence Questions with deterministic IDs
  const diligenceQuestions: DiligenceQuestionItem[] = [];
  const seenQuestionIds = new Set<string>();
  const pushUniqueQuestion = (q: DiligenceQuestionItem) => {
    if (seenQuestionIds.has(q.id)) return;
    seenQuestionIds.add(q.id);
    diligenceQuestions.push(q);
  };

  // Tier 1 VOI: Tripped Sauce Kill Criteria
  for (const kf of computedKillFlags.filter((f) => f.state === 'tripped')) {
    pushUniqueQuestion({
      id: deterministicId('dq', `kill:${kf.id}`),
      priority: 'high',
      category: 'mandate_fit',
      question: `Sauce kill criterion tripped — "${kf.label}" (${kf.detail}). Is there audited evidence or a contracted structural change that resolves this immediately?`,
      whyItMatters: 'A tripped kill criterion is an automatic fund-level pass unless primary evidence refutes it.',
      evidenceNeeded:
        kf.id === 3
          ? METRIC_EVIDENCE_REQUESTS.gross_margin_pct
          : kf.id === 5
            ? METRIC_EVIDENCE_REQUESTS.pre_money_valuation_cr
            : METRIC_EVIDENCE_REQUESTS.repeat_rate_12m_pct,
    });
  }

  // Tier 2 VOI: Cross-document & arithmetic contradictions
  for (const c of contradictions) {
    pushUniqueQuestion({
      id: deterministicId('dq', `con:${c.metricKey}:${c.claimA.location}:${c.claimB.location}`),
      priority: 'high',
      category: 'contradiction',
      question: `Reconcile ${c.metricLabel}: ${c.claimA.source} (${c.claimA.location}) reports ${c.claimA.value} whereas ${c.claimB.source} (${c.claimB.location}) reports ${c.claimB.value}. Which figure is audited and net of returns, GST, and promotional discounts?`,
      whyItMatters: `A ${c.deltaPct}% discrepancy directly shifts underwriting conviction and entry valuation.`,
      evidenceNeeded:
        METRIC_EVIDENCE_REQUESTS[c.metricKey] || 'Audited monthly P&L and raw order-level export.',
    });
  }

  // Tier 3 VOI: Failed mandatory & soft mandate gates (ordered mandatory first)
  const failedGates = [
    ...mandateEvaluation.filter((g) => g.status === 'fail' && g.mandatory),
    ...mandateEvaluation.filter((g) => g.status === 'fail' && !g.mandatory),
  ];
  for (const gate of failedGates) {
    const evidenceForGate =
      gate.gate === 'Entry Valuation Cap'
        ? METRIC_EVIDENCE_REQUESTS.pre_money_valuation_cr
        : gate.gate === 'First Cheque / Ownership Fit'
          ? METRIC_EVIDENCE_REQUESTS.raise_size_cr
          : gate.gate === 'Brand Gross Margin'
            ? METRIC_EVIDENCE_REQUESTS.gross_margin_pct
            : gate.gate === 'CAC Payback'
              ? METRIC_EVIDENCE_REQUESTS.cac_payback_months
              : gate.gate === 'Repeat Pull & Scale Path'
                ? METRIC_EVIDENCE_REQUESTS.repeat_rate_12m_pct
                : 'Revenue split by geography (India vs export) and own-brand IP vs third-party trading.';

    pushUniqueQuestion({
      id: deterministicId('dq', `gate:${gate.gate}`),
      priority: 'high',
      category: gate.gate === 'Repeat Pull & Scale Path' ? 'retention' : 'mandate_fit',
      question: `${gate.gate} currently reads "${gate.observed}" against fund gate (${gate.mandateRule}). What verifiable bridge closes this gap within 12–18 months?`,
      whyItMatters: gate.note,
      evidenceNeeded: evidenceForGate,
    });
  }

  // Tier 4 VOI: Missing high-impact VC metrics (already ordered by VOI in REQUIRED_VC_METRICS)
  for (const miss of missingMetrics.slice(0, 5)) {
    pushUniqueQuestion({
      id: deterministicId('dq', `missing:${miss.metricKey}`),
      priority: 'medium',
      category:
        miss.metricKey === 'repeat_rate_12m_pct'
          ? 'retention'
          : miss.metricKey === 'gross_margin_pct' || miss.metricKey === 'cac_payback_months'
            ? 'unit_economics'
            : 'missing_data',
      question: `Provide primary verified data for ${miss.label}, which is absent from the current data room.`,
      whyItMatters: miss.whyRequired,
      evidenceNeeded: METRIC_EVIDENCE_REQUESTS[miss.metricKey],
    });
  }

  return {
    mandateEvaluation,
    missingMetrics,
    diligenceQuestions,
    authoritativeMetrics,
    killFlags: computedKillFlags,
  };
}

function buildDefaultPreRead(
  companyName: string,
  metrics: ExtractedDealMetric[],
  contradictions: DealContradiction[],
  mandateEvaluation: MandateEvaluationRow[],
  killFlagsList: KillFlag[] = []
): DealRoomRecord['partnerPreRead'] {
  const passed = mandateEvaluation.filter((g) => g.status === 'pass');
  const failed = mandateEvaluation.filter((g) => g.status === 'fail');
  const mandatoryFailed = failed.filter((g) => g.mandatory);
  const unknowns = mandateEvaluation.filter((g) => g.status === 'unknown');
  const trippedKills = killFlagsList.filter((k) => k.state === 'tripped');

  const strengths = passed.map((p) => `${p.gate}: ${p.observed} (meets ${p.mandateRule})`);
  if (strengths.length === 0 && metrics.length > 0) {
    strengths.push(`${metrics.length} cited metrics extracted from company materials.`);
  }
  const concerns = [
    ...trippedKills.map((k) => `Sauce Kill Criterion Tripped: ${k.label} (${k.detail})`),
    ...contradictions.map((c) => c.summary),
    ...failed.map((f) => `${f.gate} miss: ${f.observed} vs ${f.mandateRule}`),
    ...(unknowns.length > 0
      ? [`${unknowns.length} core mandate gate(s) remain unverified in uploaded documents.`]
      : []),
  ];

  // NEVER auto-recommend 'Advance to Partner Meeting' when ANY mandatory gate fails,
  // any kill criterion trips, or contradictions remain unresolved!
  let suggestedNextStep: DealRoomRecord['partnerPreRead']['suggestedNextStep'];
  if (trippedKills.length > 0 || failed.length >= 2 || mandatoryFailed.length >= 2) {
    suggestedNextStep = 'Pass';
  } else if (mandatoryFailed.length >= 1) {
    suggestedNextStep = 'Watchlist';
  } else if (failed.length >= 1 || contradictions.length > 0 || unknowns.length >= 2) {
    suggestedNextStep = 'Targeted Diligence First';
  } else {
    suggestedNextStep = 'Advance to Partner Meeting';
  }

  return {
    executiveTakeaway:
      metrics.length === 0
        ? `Deal Room opened for ${companyName}. Upload Pitch Deck (PDF/DOCX), MIS (XLSX/CSV), and Founder Call Notes to run cited extraction and mandate reconciliation.`
        : `${companyName}: ${metrics.length} cited metrics extracted across uploaded materials. ${passed.length}/${mandateEvaluation.length} mandate gates pass, ${failed.length} fail, ${unknowns.length} unknown, ${trippedKills.length} kill flag(s) tripped, with ${contradictions.length} contradiction(s) flagged.`,
    strengths,
    concerns,
    suggestedNextStep,
  };
}

function hydrateDealRoom(room: DealRoomRecord, version: number, updatedAt: string): DealRoomRecord {
  const authoritativeMetrics =
    room.authoritativeMetrics ?? computeAuthoritativeMetrics(room.documents ?? [], room.extractedMetrics ?? []);
  return {
    ...room,
    authoritativeMetrics,
    reconciliationNotes: room.reconciliationNotes ?? [],
    killFlags: room.killFlags ?? [],
    version,
    updatedAt,
  };
}

export async function listDealRooms(principal: RequestPrincipal): Promise<DealRoomRecord[]> {
  const rows = await listDomainRecords<DealRoomRecord>(principal, DEAL_ROOM_RECORD_TYPE);
  return rows
    .map((r) => hydrateDealRoom(r.payload, r.version, r.updatedAt))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getDealRoom(
  principal: RequestPrincipal,
  dealId: string
): Promise<DealRoomRecord | null> {
  const row = await getDomainRecord<DealRoomRecord>(principal, DEAL_ROOM_RECORD_TYPE, dealId);
  if (!row) return null;
  return hydrateDealRoom(row.payload, row.version, row.updatedAt);
}

export async function createOrOpenDealRoom(
  principal: RequestPrincipal,
  input: {
    companyId?: string;
    companyName: string;
    sector?: string;
    geography?: string;
    stage?: string;
    linkedThesisId?: string;
    linkedThesisTitle?: string;
  }
): Promise<DealRoomRecord> {
  const canonical = await resolveOrCreateCanonicalCompany(principal, {
    companyId: input.companyId,
    companyName: input.companyName,
    sector: input.sector,
    geography: input.geography || 'India',
    stage: input.stage,
    historySummary: `Deal Room opened for ${input.companyName}.`,
  });
  if (!canonical) throw new Error('Company name or valid companyId is required.');

  // Reuse existing Deal Room for the same canonical company if one exists (zero duplicates!)
  const all = await listDealRooms(principal);
  const existing = all.find((d) => d.companyId === canonical.id);
  if (existing) {
    if (input.linkedThesisId && !existing.linkedThesisId) {
      const updated: DealRoomRecord = {
        ...existing,
        linkedThesisId: input.linkedThesisId,
        linkedThesisTitle: input.linkedThesisTitle,
        version: existing.version + 1,
        lastEditedBy: principal.userId,
        lastEditedByName: principal.displayName,
        updatedAt: new Date().toISOString(),
      };
      const saved = await upsertDomainRecord(
        principal,
        DEAL_ROOM_RECORD_TYPE,
        existing.id,
        updated,
        undefined,
        { expectedVersion: existing.version }
      );
      return hydrateDealRoom(saved.payload, saved.version, saved.updatedAt);
    }
    return existing;
  }

  const now = new Date().toISOString();
  const dealId = `deal_${crypto.randomBytes(5).toString('hex')}`;
  const evalResult = evaluateDealAgainstMandate([], [], {
    documents: [],
    sector: canonical.sector,
    geography: canonical.geography,
    companyName: canonical.companyName,
  });
  const room: DealRoomRecord = {
    id: dealId,
    companyId: canonical.id,
    companyName: canonical.companyName,
    sector: canonical.sector,
    geography: canonical.geography,
    stage: canonical.stage,
    linkedThesisId: input.linkedThesisId,
    linkedThesisTitle: input.linkedThesisTitle,
    processingStatus: 'idle',
    documents: [],
    extractedMetrics: [],
    authoritativeMetrics: evalResult.authoritativeMetrics,
    contradictions: [],
    reconciliationNotes: [],
    killFlags: evalResult.killFlags,
    missingMetrics: evalResult.missingMetrics,
    mandateEvaluation: evalResult.mandateEvaluation,
    diligenceQuestions: evalResult.diligenceQuestions,
    partnerPreReadStale: false,
    partnerPreRead: buildDefaultPreRead(
      canonical.companyName,
      [],
      [],
      evalResult.mandateEvaluation,
      evalResult.killFlags
    ),
    version: 1,
    createdBy: principal.userId,
    createdByName: principal.displayName,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    createdAt: now,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(principal, DEAL_ROOM_RECORD_TYPE, dealId, room);
  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.created',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: dealId,
    details: { companyId: canonical.id, companyName: canonical.companyName },
  });

  return hydrateDealRoom(saved.payload, saved.version, saved.updatedAt);
}

export async function ingestDocumentIntoDealRoom(
  principal: RequestPrincipal,
  input: {
    dealId: string;
    name: string;
    kind: DealDocumentKind;
    mimeType?: string;
    buffer?: Buffer;
    rawText?: string;
    expectedVersion?: number;
  }
): Promise<{
  dealRoom: DealRoomRecord;
  deduplicated: boolean;
  newlyExtractedCount: number;
  needsOcr?: boolean;
  warning?: string;
}> {
  if (!isValidDealDocumentKind(input.kind)) {
    throw new Error(`Invalid document kind "${String(input.kind)}".`);
  }
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');

  const parsed = await parseUploadedDealDocument({
    name: input.name,
    kind: input.kind,
    mimeType: input.mimeType,
    buffer: input.buffer,
    rawText: input.rawText,
  });

  // Idempotent duplicate processing guard via normalized contentHash across the entire room!
  if (existing.documents.some((d) => d.contentHash === parsed.contentHash)) {
    return { dealRoom: existing, deduplicated: true, newlyExtractedCount: 0 };
  }

  if (existing.documents.length >= MAX_DOCUMENTS_PER_DEAL_ROOM) {
    throw new Error(
      `Deal Room document limit reached (maximum ${MAX_DOCUMENTS_PER_DEAL_ROOM} documents per room). Remove an older document first.`
    );
  }

  const now = new Date().toISOString();
  const docRecord: DealDocumentRecord = {
    id: `ddoc_${crypto.randomBytes(5).toString('hex')}`,
    name: input.name,
    kind: input.kind,
    mimeType: input.mimeType || 'text/plain',
    byteSize: parsed.byteSize,
    pageOrSheetCount: parsed.pageOrSheetCount,
    uploadedAt: now,
    uploadedBy: principal.displayName,
    extractedPreview: parsed.preview,
    contentHash: parsed.contentHash,
    needsOcr: parsed.needsOcr,
    warning: parsed.warning,
  };

  const newlyExtracted = extractCitedMetricsFromUnits(docRecord, parsed.units);
  const combinedMetrics = [...existing.extractedMetrics, ...newlyExtracted];
  const allMetrics =
    combinedMetrics.length > MAX_METRICS_PER_DEAL_ROOM
      ? combinedMetrics.slice(combinedMetrics.length - MAX_METRICS_PER_DEAL_ROOM)
      : combinedMetrics;

  const updatedDocuments = [docRecord, ...existing.documents];
  const { contradictions, reconciliationNotes } = analyzeDealReconciliation(allMetrics);
  const evalResult = evaluateDealAgainstMandate(allMetrics, contradictions, {
    documents: updatedDocuments,
    sector: existing.sector,
    geography: existing.geography,
    companyName: existing.companyName,
  });

  // NEVER overwrite human-edited Partner Pre-Read! Preserve edits & mark stale instead.
  const hasHumanPreReadEdits = Boolean(existing.partnerPreRead.editedAt);
  const nextPreRead = hasHumanPreReadEdits
    ? existing.partnerPreRead
    : buildDefaultPreRead(
        existing.companyName,
        allMetrics,
        contradictions,
        evalResult.mandateEvaluation,
        evalResult.killFlags
      );

  const updated: DealRoomRecord = {
    ...existing,
    processingStatus: parsed.needsOcr ? 'needs_ocr' : 'ready',
    documents: updatedDocuments,
    extractedMetrics: allMetrics,
    authoritativeMetrics: evalResult.authoritativeMetrics,
    contradictions,
    reconciliationNotes,
    killFlags: evalResult.killFlags,
    missingMetrics: evalResult.missingMetrics,
    mandateEvaluation: evalResult.mandateEvaluation,
    diligenceQuestions: evalResult.diligenceQuestions,
    partnerPreReadStale: hasHumanPreReadEdits ? true : false,
    partnerPreRead: nextPreRead,
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    DEAL_ROOM_RECORD_TYPE,
    existing.id,
    updated,
    undefined,
    { expectedVersion: typeof input.expectedVersion === 'number' ? input.expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.document_ingested',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: existing.id,
    details: {
      documentId: docRecord.id,
      documentName: docRecord.name,
      kind: docRecord.kind,
      extractedMetricsCount: newlyExtracted.length,
      contradictionsCount: contradictions.length,
      needsOcr: Boolean(parsed.needsOcr),
    },
  });

  return {
    dealRoom: hydrateDealRoom(saved.payload, saved.version, saved.updatedAt),
    deduplicated: false,
    newlyExtractedCount: newlyExtracted.length,
    needsOcr: parsed.needsOcr,
    warning: parsed.warning,
  };
}

export async function removeDocumentFromDealRoom(
  principal: RequestPrincipal,
  input: {
    dealId: string;
    documentId: string;
    expectedVersion?: number;
  }
): Promise<DealRoomRecord> {
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');

  const targetDoc = existing.documents.find((d) => d.id === input.documentId);
  if (!targetDoc) throw new Error('Document not found in Deal Room.');

  const now = new Date().toISOString();
  const remainingDocs = existing.documents.filter((d) => d.id !== input.documentId);
  const remainingMetrics = existing.extractedMetrics.filter(
    (m) => m.citation.documentId !== input.documentId
  );

  const { contradictions, reconciliationNotes } = analyzeDealReconciliation(remainingMetrics);
  const evalResult = evaluateDealAgainstMandate(remainingMetrics, contradictions, {
    documents: remainingDocs,
    sector: existing.sector,
    geography: existing.geography,
    companyName: existing.companyName,
  });

  const hasHumanPreReadEdits = Boolean(existing.partnerPreRead.editedAt);
  const nextPreRead = hasHumanPreReadEdits
    ? existing.partnerPreRead
    : buildDefaultPreRead(
        existing.companyName,
        remainingMetrics,
        contradictions,
        evalResult.mandateEvaluation,
        evalResult.killFlags
      );

  const updated: DealRoomRecord = {
    ...existing,
    processingStatus:
      remainingDocs.length === 0
        ? 'idle'
        : remainingDocs.some((d) => d.needsOcr) && remainingMetrics.length === 0
          ? 'needs_ocr'
          : 'ready',
    documents: remainingDocs,
    extractedMetrics: remainingMetrics,
    authoritativeMetrics: evalResult.authoritativeMetrics,
    contradictions,
    reconciliationNotes,
    killFlags: evalResult.killFlags,
    missingMetrics: evalResult.missingMetrics,
    mandateEvaluation: evalResult.mandateEvaluation,
    diligenceQuestions: evalResult.diligenceQuestions,
    partnerPreReadStale: hasHumanPreReadEdits ? true : false,
    partnerPreRead: nextPreRead,
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    DEAL_ROOM_RECORD_TYPE,
    existing.id,
    updated,
    undefined,
    { expectedVersion: typeof input.expectedVersion === 'number' ? input.expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.document_removed',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: existing.id,
    details: {
      documentId: targetDoc.id,
      documentName: targetDoc.name,
      remainingDocuments: remainingDocs.length,
    },
  });

  return hydrateDealRoom(saved.payload, saved.version, saved.updatedAt);
}

export async function refreshDealRoomPreRead(
  principal: RequestPrincipal,
  input: {
    dealId: string;
    expectedVersion?: number;
  }
): Promise<DealRoomRecord> {
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');

  const now = new Date().toISOString();
  const { contradictions, reconciliationNotes } = analyzeDealReconciliation(existing.extractedMetrics);
  const evalResult = evaluateDealAgainstMandate(existing.extractedMetrics, contradictions, {
    documents: existing.documents,
    sector: existing.sector,
    geography: existing.geography,
    companyName: existing.companyName,
  });

  const rebuiltPreRead = buildDefaultPreRead(
    existing.companyName,
    existing.extractedMetrics,
    contradictions,
    evalResult.mandateEvaluation,
    evalResult.killFlags
  );

  const updated: DealRoomRecord = {
    ...existing,
    authoritativeMetrics: evalResult.authoritativeMetrics,
    contradictions,
    reconciliationNotes,
    killFlags: evalResult.killFlags,
    missingMetrics: evalResult.missingMetrics,
    mandateEvaluation: evalResult.mandateEvaluation,
    diligenceQuestions: evalResult.diligenceQuestions,
    partnerPreReadStale: false,
    partnerPreRead: rebuiltPreRead,
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    DEAL_ROOM_RECORD_TYPE,
    existing.id,
    updated,
    undefined,
    { expectedVersion: typeof input.expectedVersion === 'number' ? input.expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.preread_refreshed',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: existing.id,
    details: {
      metricsCount: existing.extractedMetrics.length,
      suggestedNextStep: rebuiltPreRead.suggestedNextStep,
    },
  });

  return hydrateDealRoom(saved.payload, saved.version, saved.updatedAt);
}

export async function updateDealRoomPreRead(
  principal: RequestPrincipal,
  input: {
    dealId: string;
    expectedVersion?: number;
    executiveTakeaway?: string;
    strengths?: string[];
    concerns?: string[];
    suggestedNextStep?: DealRoomRecord['partnerPreRead']['suggestedNextStep'];
    linkedThesisId?: string | null;
    linkedThesisTitle?: string | null;
  }
): Promise<DealRoomRecord> {
  if (
    input.suggestedNextStep !== undefined &&
    !VALID_PRE_READ_NEXT_STEPS.has(input.suggestedNextStep)
  ) {
    throw new Error(`Invalid suggestedNextStep "${String(input.suggestedNextStep)}".`);
  }
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');
  const now = new Date().toISOString();

  const nextLinkedThesisId =
    input.linkedThesisId === null || input.linkedThesisId === ''
      ? undefined
      : input.linkedThesisId !== undefined
        ? input.linkedThesisId
        : existing.linkedThesisId;
  const nextLinkedThesisTitle =
    input.linkedThesisId === null || input.linkedThesisId === ''
      ? undefined
      : input.linkedThesisTitle !== undefined
        ? input.linkedThesisTitle || undefined
        : existing.linkedThesisTitle;

  const cleanStrengths =
    input.strengths !== undefined
      ? input.strengths.map((s) => String(s).trim()).filter(Boolean)
      : existing.partnerPreRead.strengths;
  const cleanConcerns =
    input.concerns !== undefined
      ? input.concerns.map((s) => String(s).trim()).filter(Boolean)
      : existing.partnerPreRead.concerns;

  const updated: DealRoomRecord = {
    ...existing,
    linkedThesisId: nextLinkedThesisId,
    linkedThesisTitle: nextLinkedThesisTitle,
    partnerPreReadStale: false,
    partnerPreRead: {
      executiveTakeaway: input.executiveTakeaway ?? existing.partnerPreRead.executiveTakeaway,
      strengths: cleanStrengths,
      concerns: cleanConcerns,
      suggestedNextStep: input.suggestedNextStep ?? existing.partnerPreRead.suggestedNextStep,
      editedBy: principal.displayName,
      editedAt: now,
    },
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    DEAL_ROOM_RECORD_TYPE,
    existing.id,
    updated,
    undefined,
    { expectedVersion: typeof input.expectedVersion === 'number' ? input.expectedVersion : existing.version }
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.preread_updated',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: existing.id,
    details: {
      suggestedNextStep: updated.partnerPreRead.suggestedNextStep,
      linkedThesisId: updated.linkedThesisId ?? null,
      strengthsCount: cleanStrengths.length,
      concernsCount: cleanConcerns.length,
    },
  });

  return hydrateDealRoom(saved.payload, saved.version, saved.updatedAt);
}
