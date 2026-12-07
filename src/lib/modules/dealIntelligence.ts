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
import { SAUCE_MANDATE } from '@/lib/radar/sauce/lens';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const DEAL_ROOM_RECORD_TYPE = 'deal_room';

export type DealDocumentKind = 'pitch_deck' | 'mis_spreadsheet' | 'founder_call_notes' | 'other';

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
}

export interface MetricCitation {
  documentId: string;
  documentName: string;
  documentKind: DealDocumentKind;
  location: string; // e.g. "Slide/Page 7", "MIS!C14", "Notes Line 19"
  verbatimExcerpt: string;
}

export interface ExtractedDealMetric {
  id: string;
  metricKey:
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
  label: string;
  value: number;
  unit: string;
  formattedValue: string;
  epistemicTag: 'company_reported' | 'founder_reported' | 'verified_filing';
  confidence: 'high' | 'medium' | 'low';
  citation: MetricCitation;
}

export interface DealContradiction {
  id: string;
  metricKey: ExtractedDealMetric['metricKey'];
  metricLabel: string;
  severity: 'high' | 'medium';
  summary: string;
  claimA: { value: string; source: string; location: string; excerpt: string };
  claimB: { value: string; source: string; location: string; excerpt: string };
  deltaPct: number;
}

export interface MandateEvaluationRow {
  gate: string;
  mandateRule: string;
  observed: string;
  status: 'pass' | 'fail' | 'unknown';
  note: string;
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
  processingStatus: 'idle' | 'processing' | 'ready' | 'error';
  documents: DealDocumentRecord[];
  extractedMetrics: ExtractedDealMetric[];
  contradictions: DealContradiction[];
  missingMetrics: Array<{ metricKey: string; label: string; whyRequired: string }>;
  mandateEvaluation: MandateEvaluationRow[];
  diligenceQuestions: DiligenceQuestionItem[];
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
  metricKey: ExtractedDealMetric['metricKey'];
  label: string;
  whyRequired: string;
}> = [
  { metricKey: 'annual_revenue_cr', label: 'Annualised Revenue (₹ cr)', whyRequired: 'Required to verify current scale vs Sauce ₹500 cr path.' },
  { metricKey: 'gross_margin_pct', label: 'Brand Gross Margin (%)', whyRequired: 'Sauce hard gate requires >50% sustainable brand gross margin.' },
  { metricKey: 'repeat_rate_12m_pct', label: '12-Month Repeat Rate (%)', whyRequired: 'Separates real consumer pull from one-time ad-bought trials.' },
  { metricKey: 'cac_payback_months', label: 'CAC Payback (months)', whyRequired: 'Sauce hard gate requires <= 12 months payback.' },
  { metricKey: 'pre_money_valuation_cr', label: 'Entry Pre-Money Valuation (₹ cr)', whyRequired: 'Sauce hard gate requires entry valuation < ₹100 cr.' },
  { metricKey: 'raise_size_cr', label: 'Round / Cheque Size (₹ cr)', whyRequired: 'Matches Sauce first-cheque discipline (₹4–5 cr).' },
  { metricKey: 'aov_inr', label: 'Average Order Value (₹)', whyRequired: 'Drives shipping/fulfilment viability across D2C and Q-commerce.' },
];

export async function parseUploadedDealDocument(input: {
  name: string;
  kind: DealDocumentKind;
  mimeType?: string;
  buffer?: Buffer;
  rawText?: string;
}): Promise<{ units: IndexedUnit[]; pageOrSheetCount: number; preview: string; byteSize: number; contentHash: string }> {
  const lower = input.name.toLowerCase();

  // 1. Excel (.xlsx) parsing with exact Sheet!RowCol coordinates
  if (input.buffer && (lower.endsWith('.xlsx') || lower.endsWith('.xls'))) {
    const wb = new ExcelJS.Workbook();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await wb.xlsx.load(input.buffer as any);
    const units: IndexedUnit[] = [];
    wb.eachSheet((sheet) => {
      sheet.eachRow((row, rowNum) => {
        const parts: string[] = [];
        let firstValCol = 1;
        let lastValCol = 1;
        row.eachCell({ includeEmpty: false }, (cell, colNum) => {
          const val = cell.text?.trim() || String(cell.value ?? '').trim();
          if (val) {
            if (parts.length === 0) firstValCol = colNum;
            lastValCol = colNum;
            parts.push(val);
          }
        });
        if (parts.length > 0) {
          const c1 = String.fromCharCode(64 + Math.min(26, firstValCol));
          const c2 = String.fromCharCode(64 + Math.min(26, lastValCol));
          const range = firstValCol === lastValCol ? `${c1}${rowNum}` : `${c1}${rowNum}:${c2}${rowNum}`;
          units.push({
            location: `${sheet.name}!${range}`,
            text: parts.join(': '),
          });
        }
      });
    });
    const preview = units.slice(0, 6).map((u) => `${u.location}: ${u.text}`).join('\n').slice(0, 600);
    return {
      units,
      pageOrSheetCount: wb.worksheets.length || 1,
      preview: preview || 'Spreadsheet parsed (0 non-empty rows).',
      byteSize: input.buffer.length,
      contentHash: crypto.createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
    };
  }

  // 2. CSV parsing with exact Row numbers
  if (lower.endsWith('.csv') || input.mimeType === 'text/csv') {
    const text = input.rawText ?? (input.buffer ? input.buffer.toString('utf-8') : '');
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const units: IndexedUnit[] = lines.map((line, idx) => ({
      location: `CSV Row ${idx + 1}`,
      text: line,
    }));
    return {
      units,
      pageOrSheetCount: 1,
      preview: lines.slice(0, 6).join('\n').slice(0, 600),
      byteSize: Buffer.byteLength(text, 'utf-8'),
      contentHash: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16),
    };
  }

  // 3. PDF parsing via unpdf (page-by-page Slide/Page N citations!)
  if (input.buffer && (lower.endsWith('.pdf') || input.mimeType === 'application/pdf')) {
    const { extractText } = await import('unpdf');
    const parsed = await extractText(new Uint8Array(input.buffer), { mergePages: false });
    const pages = Array.isArray(parsed.text) ? parsed.text : [String(parsed.text || '')];
    const units: IndexedUnit[] = [];
    pages.forEach((pageText, idx) => {
      const cleaned = String(pageText || '').replace(/\s+/g, ' ').trim();
      if (cleaned) {
        units.push({
          location: `Slide/Page ${idx + 1}`,
          text: cleaned,
        });
      }
    });
    return {
      units,
      pageOrSheetCount: pages.length || 1,
      preview: units.slice(0, 2).map((u) => `${u.location}: ${u.text.slice(0, 240)}`).join('\n').slice(0, 600),
      byteSize: input.buffer.length,
      contentHash: crypto.createHash('sha256').update(input.buffer).digest('hex').slice(0, 16),
    };
  }

  // 4. Plain text / Markdown / Founder Call Notes (line / slide markers)
  const text = input.rawText ?? (input.buffer ? input.buffer.toString('utf-8') : '');
  const lines = text.split(/\r?\n/);
  const units: IndexedUnit[] = [];
  let currentSlide: string | null = null;
  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return;
    const slideMatch = line.match(/^(?:slide|page|sheet)\s*#?\s*(\d+|[A-Za-z0-9_-]+)/i);
    if (slideMatch) {
      currentSlide = `${slideMatch[0]}`;
    }
    units.push({
      location: currentSlide ? `${currentSlide} · Line ${idx + 1}` : `Line ${idx + 1}`,
      text: line,
    });
  });

  return {
    units,
    pageOrSheetCount: Math.max(1, Math.ceil(units.length / 25)),
    preview: units.slice(0, 6).map((u) => u.text).join('\n').slice(0, 600),
    byteSize: Buffer.byteLength(text, 'utf-8'),
    contentHash: crypto.createHash('sha256').update(text).digest('hex').slice(0, 16),
  };
}

interface MetricRule {
  metricKey: ExtractedDealMetric['metricKey'];
  label: string;
  unit: string;
  patterns: RegExp[];
  min: number;
  max: number;
  format: (v: number) => string;
}

const EXTRACTION_RULES: MetricRule[] = [
  {
    metricKey: 'annual_revenue_cr',
    label: 'Annualised Revenue',
    unit: '₹ cr',
    patterns: [
      /(?:arr|annual(?:ised|ized)?\s+revenue|fy\d{2}\s+revenue|revenue\s+run[- ]?rate)[^\d₹$]{0,28}(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)/i,
      /(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)\s*(?:arr|annual(?:ised|ized)?\s+revenue|run[- ]?rate)/i,
    ],
    min: 0.1,
    max: 5000,
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'monthly_revenue_cr',
    label: 'Monthly Revenue',
    unit: '₹ cr/mo',
    patterns: [
      /(?:monthly\s+revenue|mrr|monthly\s+gmv|monthly\s+net\s+sales)[^\d₹$]{0,28}(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)/i,
    ],
    min: 0.01,
    max: 500,
    format: (v) => `₹${v} cr/mo`,
  },
  {
    metricKey: 'gross_margin_pct',
    label: 'Brand Gross Margin',
    unit: '%',
    patterns: [
      /(?:gross\s+margin|brand\s+gm|gm\b|cm0)[^\d]{0,24}(\d{1,2}(?:\.\d+)?)\s*%/i,
      /(\d{1,2}(?:\.\d+)?)\s*%\s*(?:gross\s+margin|brand\s+gm)/i,
    ],
    min: 5,
    max: 95,
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'cm2_margin_pct',
    label: 'CM2 Contribution Margin',
    unit: '%',
    patterns: [/(?:cm2|contribution\s+margin\s*2)[^\d-]{0,24}(-?\d{1,2}(?:\.\d+)?)\s*%/i],
    min: -50,
    max: 80,
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'aov_inr',
    label: 'Average Order Value (AOV)',
    unit: '₹',
    patterns: [/(?:\baov\b|average\s+order\s+value)[^\d₹]{0,24}(?:₹|rs\.?|inr)?\s*(\d{2,5}(?:\.\d+)?)/i],
    min: 50,
    max: 50000,
    format: (v) => `₹${Math.round(v).toLocaleString('en-IN')}`,
  },
  {
    metricKey: 'repeat_rate_12m_pct',
    label: '12-Month Repeat Rate',
    unit: '%',
    patterns: [
      /(?:12[- ]?m(?:onth)?\s+repeat|repeat\s+(?:rate|order\s+share|customer\s+rate))[^\d]{0,24}(\d{1,2}(?:\.\d+)?)\s*%/i,
      /(\d{1,2}(?:\.\d+)?)\s*%\s*(?:12[- ]?m(?:onth)?\s+)?repeat\s+(?:rate|customers)/i,
    ],
    min: 1,
    max: 99,
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'cac_inr',
    label: 'Customer Acquisition Cost (CAC)',
    unit: '₹',
    patterns: [/(?:\bcac\b|customer\s+acquisition\s+cost)[^\d₹]{0,24}(?:₹|rs\.?|inr)?\s*(\d{2,5}(?:\.\d+)?)/i],
    min: 20,
    max: 50000,
    format: (v) => `₹${Math.round(v).toLocaleString('en-IN')}`,
  },
  {
    metricKey: 'cac_payback_months',
    label: 'CAC Payback',
    unit: 'months',
    patterns: [
      /(?:cac\s+payback|payback\s+period|payback)[^\d]{0,24}(\d{1,2}(?:\.\d+)?)\s*(?:months?|mos?|m\b)/i,
    ],
    min: 0.5,
    max: 60,
    format: (v) => `${v} mo`,
  },
  {
    metricKey: 'pre_money_valuation_cr',
    label: 'Pre-Money Valuation Ask',
    unit: '₹ cr',
    patterns: [
      /(?:pre[- ]?money(?:\s+valuation)?|valuation\s+(?:ask|cap)|entry\s+valuation)[^\d₹]{0,28}(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)/i,
    ],
    min: 1,
    max: 2000,
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'raise_size_cr',
    label: 'Round / Cheque Size',
    unit: '₹ cr',
    patterns: [
      /(?:raising|round\s+size|cheque\s+size|fundraise|seed\s+round)[^\d₹]{0,28}(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)\s*(?:cr|crore)/i,
    ],
    min: 0.5,
    max: 500,
    format: (v) => `₹${v} cr`,
  },
  {
    metricKey: 'runway_months',
    label: 'Cash Runway',
    unit: 'months',
    patterns: [/(?:runway)[^\d]{0,20}(\d{1,2}(?:\.\d+)?)\s*(?:months?|mos?)/i],
    min: 1,
    max: 60,
    format: (v) => `${v} mo`,
  },
  {
    metricKey: 'd2c_share_pct',
    label: 'D2C Channel Share',
    unit: '%',
    patterns: [/(?:d2c\s+(?:share|mix|revenue))[^\d]{0,20}(\d{1,2}(?:\.\d+)?)\s*%/i],
    min: 1,
    max: 100,
    format: (v) => `${v}%`,
  },
  {
    metricKey: 'qcomm_share_pct',
    label: 'Quick-Commerce Share',
    unit: '%',
    patterns: [/(?:q[- ]?comm(?:erce)?|quick[- ]?commerce|blinkit\/zepto)[^\d]{0,24}(\d{1,2}(?:\.\d+)?)\s*%/i],
    min: 1,
    max: 100,
    format: (v) => `${v}%`,
  },
];

export function extractCitedMetricsFromUnits(
  doc: DealDocumentRecord,
  units: IndexedUnit[]
): ExtractedDealMetric[] {
  const results: ExtractedDealMetric[] = [];
  const seenKeyInDoc = new Set<string>();
  const epistemicTag: ExtractedDealMetric['epistemicTag'] =
    doc.kind === 'founder_call_notes' ? 'founder_reported' : 'company_reported';

  for (const unit of units) {
    for (const rule of EXTRACTION_RULES) {
      if (seenKeyInDoc.has(rule.metricKey)) continue;
      for (const rx of rule.patterns) {
        const m = unit.text.match(rx);
        if (!m) continue;
        const val = Number(m[1]);
        if (!Number.isFinite(val) || val < rule.min || val > rule.max) continue;
        seenKeyInDoc.add(rule.metricKey);
        results.push({
          id: `dm_${crypto.randomBytes(5).toString('hex')}`,
          metricKey: rule.metricKey,
          label: rule.label,
          value: val,
          unit: rule.unit,
          formattedValue: rule.format(val),
          epistemicTag,
          confidence: doc.kind === 'mis_spreadsheet' ? 'high' : 'medium',
          citation: {
            documentId: doc.id,
            documentName: doc.name,
            documentKind: doc.kind,
            location: unit.location,
            verbatimExcerpt: unit.text.slice(0, 180),
          },
        });
        break;
      }
    }
  }
  return results;
}

export function detectDealContradictions(metrics: ExtractedDealMetric[]): DealContradiction[] {
  const byKey = new Map<ExtractedDealMetric['metricKey'], ExtractedDealMetric[]>();
  for (const m of metrics) {
    const arr = byKey.get(m.metricKey) ?? [];
    arr.push(m);
    byKey.set(m.metricKey, arr);
  }

  const contradictions: DealContradiction[] = [];
  for (const [metricKey, items] of byKey.entries()) {
    if (items.length < 2) continue;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        if (a.citation.documentId === b.citation.documentId) continue;
        const denom = Math.max(Math.abs(a.value), Math.abs(b.value), 0.0001);
        const deltaPct = Math.round((Math.abs(a.value - b.value) / denom) * 100);
        if (deltaPct >= 10) {
          contradictions.push({
            id: `con_${crypto.randomBytes(4).toString('hex')}`,
            metricKey,
            metricLabel: a.label,
            severity: deltaPct >= 20 ? 'high' : 'medium',
            summary: `${a.label} diverges by ${deltaPct}% between ${a.citation.documentName} (${a.formattedValue}) and ${b.citation.documentName} (${b.formattedValue}).`,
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
  return contradictions;
}

function pickAuthoritativeMetric(
  metrics: ExtractedDealMetric[],
  key: ExtractedDealMetric['metricKey']
): ExtractedDealMetric | undefined {
  const candidates = metrics.filter((m) => m.metricKey === key);
  if (candidates.length === 0) return undefined;
  // Prefer MIS spreadsheet over pitch deck over call notes when reconciling
  return (
    candidates.find((c) => c.citation.documentKind === 'mis_spreadsheet') ??
    candidates.find((c) => c.citation.documentKind === 'pitch_deck') ??
    candidates[0]
  );
}

export function evaluateDealAgainstMandate(
  metrics: ExtractedDealMetric[],
  contradictions: DealContradiction[]
): {
  mandateEvaluation: MandateEvaluationRow[];
  missingMetrics: DealRoomRecord['missingMetrics'];
  diligenceQuestions: DiligenceQuestionItem[];
} {
  const gm = pickAuthoritativeMetric(metrics, 'gross_margin_pct');
  const payback = pickAuthoritativeMetric(metrics, 'cac_payback_months');
  const preMoney = pickAuthoritativeMetric(metrics, 'pre_money_valuation_cr');
  const raise = pickAuthoritativeMetric(metrics, 'raise_size_cr');
  const rev = pickAuthoritativeMetric(metrics, 'annual_revenue_cr');
  const repeat = pickAuthoritativeMetric(metrics, 'repeat_rate_12m_pct');

  const mandateEvaluation: MandateEvaluationRow[] = [
    {
      gate: 'Entry Valuation Cap',
      mandateRule: `< ₹${SAUCE_MANDATE.valuationCapCr} cr`,
      observed: preMoney ? `${preMoney.formattedValue} (${preMoney.citation.location})` : 'Not disclosed in uploaded docs',
      status: !preMoney ? 'unknown' : preMoney.value < SAUCE_MANDATE.valuationCapCr ? 'pass' : 'fail',
      note: !preMoney
        ? 'Confirm cap table & target pre-money valuation before partner meeting.'
        : preMoney.value < SAUCE_MANDATE.valuationCapCr
          ? 'Within Sauce.vc early-stage entry discipline.'
          : `Exceeds ₹${SAUCE_MANDATE.valuationCapCr} cr valuation ceiling.`,
    },
    {
      gate: 'First Cheque / Round Fit',
      mandateRule: `₹${SAUCE_MANDATE.firstChequeCr.join('–')} cr first cheque`,
      observed: raise ? `${raise.formattedValue} (${raise.citation.location})` : 'Not disclosed in uploaded docs',
      status: !raise ? 'unknown' : raise.value <= 20 ? 'pass' : 'fail',
      note: !raise
        ? 'Confirm total round size and Sauce ownership target (10–15%).'
        : raise.value <= 20
          ? 'Round size supports meaningful early ownership.'
          : 'Large round may dilute Sauce ownership below fund model threshold.',
    },
    {
      gate: 'Brand Gross Margin',
      mandateRule: '> 50% sustainable brand GM',
      observed: gm ? `${gm.formattedValue} (${gm.citation.location})` : 'Not disclosed in uploaded docs',
      status: !gm ? 'unknown' : gm.value >= 50 ? 'pass' : 'fail',
      note: !gm
        ? 'Request SKU-level COGS & landed margin sheet.'
        : gm.value >= 50
          ? 'Clears Sauce >50% gross margin bar; verify net of promotional discounting.'
          : 'Below 50% brand gross margin gate — check freight/packaging/COGS levers.',
    },
    {
      gate: 'CAC Payback',
      mandateRule: '<= 12 months payback',
      observed: payback ? `${payback.formattedValue} (${payback.citation.location})` : 'Not disclosed in uploaded docs',
      status: !payback ? 'unknown' : payback.value <= 12 ? 'pass' : 'fail',
      note: !payback
        ? 'Request channel-wise blended & paid CAC payback cohorts.'
        : payback.value <= 12
          ? 'Within 12-month payback discipline.'
          : 'Payback exceeds 12 months — capital intensity risk.',
    },
    {
      gate: 'Repeat Pull & Scale Path',
      mandateRule: `Path to ₹${SAUCE_MANDATE.revenueBarCr} cr (${SAUCE_MANDATE.horizonYears.join('–')} yrs)`,
      observed: [
        rev ? `Rev: ${rev.formattedValue}` : null,
        repeat ? `Repeat: ${repeat.formattedValue}` : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Not disclosed in uploaded docs',
      status: !rev && !repeat ? 'unknown' : (repeat ? repeat.value >= 25 : true) ? 'pass' : 'fail',
      note: !repeat
        ? 'Verify 6m/12m organic repeat cohorts excluding deep discount codes.'
        : 'Cross-check cohort retention against marketplace vs D2C mix.',
    },
  ];

  const presentKeys = new Set(metrics.map((m) => m.metricKey));
  const missingMetrics = REQUIRED_VC_METRICS.filter((req) => !presentKeys.has(req.metricKey));

  const diligenceQuestions: DiligenceQuestionItem[] = [];
  for (const c of contradictions) {
    diligenceQuestions.push({
      id: `dq_${crypto.randomBytes(4).toString('hex')}`,
      priority: 'high',
      category: 'contradiction',
      question: `Reconcile ${c.metricLabel}: ${c.claimA.source} (${c.claimA.location}) reports ${c.claimA.value} whereas ${c.claimB.source} (${c.claimB.location}) reports ${c.claimB.value}. Which definition is net of returns, GST & promo discounts?`,
      whyItMatters: `A ${c.deltaPct}% discrepancy directly shifts underwriting conviction and entry valuation.`,
      evidenceNeeded: 'Audited monthly P&L / raw order-level cohort dump.',
    });
  }
  for (const gate of mandateEvaluation.filter((g) => g.status === 'fail')) {
    diligenceQuestions.push({
      id: `dq_${crypto.randomBytes(4).toString('hex')}`,
      priority: 'high',
      category: 'mandate_fit',
      question: `${gate.gate} currently reads ${gate.observed} against fund gate (${gate.mandateRule}). What structural lever closes this gap within 12–18 months?`,
      whyItMatters: gate.note,
      evidenceNeeded: 'Unit-economics bridge by SKU and channel.',
    });
  }
  for (const miss of missingMetrics.slice(0, 4)) {
    diligenceQuestions.push({
      id: `dq_${crypto.randomBytes(4).toString('hex')}`,
      priority: 'medium',
      category: 'missing_data',
      question: `Please provide verified figures for ${miss.label}, which was absent from the uploaded documents.`,
      whyItMatters: miss.whyRequired,
      evidenceNeeded: 'Updated MIS tab or audited management statement.',
    });
  }

  return { mandateEvaluation, missingMetrics, diligenceQuestions };
}

function buildDefaultPreRead(
  companyName: string,
  metrics: ExtractedDealMetric[],
  contradictions: DealContradiction[],
  mandateEvaluation: MandateEvaluationRow[]
): DealRoomRecord['partnerPreRead'] {
  const passed = mandateEvaluation.filter((g) => g.status === 'pass');
  const failed = mandateEvaluation.filter((g) => g.status === 'fail');
  const unknowns = mandateEvaluation.filter((g) => g.status === 'unknown');

  const strengths = passed.map((p) => `${p.gate}: ${p.observed} (meets ${p.mandateRule})`);
  if (strengths.length === 0 && metrics.length > 0) {
    strengths.push(`${metrics.length} cited metrics extracted from company materials.`);
  }
  const concerns = [
    ...contradictions.map((c) => c.summary),
    ...failed.map((f) => `${f.gate} miss: ${f.observed} vs ${f.mandateRule}`),
    ...(unknowns.length > 0
      ? [`${unknowns.length} core mandate gates remain unverified in uploaded documents.`]
      : []),
  ];

  const suggestedNextStep: DealRoomRecord['partnerPreRead']['suggestedNextStep'] =
    failed.length >= 2
      ? 'Pass'
      : contradictions.length > 0 || unknowns.length >= 3
        ? 'Targeted Diligence First'
        : 'Advance to Partner Meeting';

  return {
    executiveTakeaway:
      metrics.length === 0
        ? `Deal Room opened for ${companyName}. Upload Pitch Deck (PDF), MIS (XLSX/CSV), and Founder Call Notes to run cited extraction and mandate reconciliation.`
        : `${companyName}: ${metrics.length} cited metrics extracted across uploaded materials. ${passed.length}/${mandateEvaluation.length} mandate gates pass, ${failed.length} fail, ${unknowns.length} unknown, with ${contradictions.length} cross-document contradiction(s) flagged.`,
    strengths,
    concerns,
    suggestedNextStep,
  };
}

export async function listDealRooms(principal: RequestPrincipal): Promise<DealRoomRecord[]> {
  const rows = await listDomainRecords<DealRoomRecord>(principal, DEAL_ROOM_RECORD_TYPE);
  return rows
    .map((r) => ({ ...r.payload, version: r.version, updatedAt: r.updatedAt }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getDealRoom(
  principal: RequestPrincipal,
  dealId: string
): Promise<DealRoomRecord | null> {
  const row = await getDomainRecord<DealRoomRecord>(principal, DEAL_ROOM_RECORD_TYPE, dealId);
  if (!row) return null;
  return { ...row.payload, version: row.version, updatedAt: row.updatedAt };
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
      const saved = await upsertDomainRecord(principal, DEAL_ROOM_RECORD_TYPE, existing.id, updated);
      return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
    }
    return existing;
  }

  const now = new Date().toISOString();
  const dealId = `deal_${crypto.randomBytes(5).toString('hex')}`;
  const { mandateEvaluation, missingMetrics, diligenceQuestions } = evaluateDealAgainstMandate([], []);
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
    contradictions: [],
    missingMetrics,
    mandateEvaluation,
    diligenceQuestions,
    partnerPreRead: buildDefaultPreRead(canonical.companyName, [], [], mandateEvaluation),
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

  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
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
  }
): Promise<{
  dealRoom: DealRoomRecord;
  deduplicated: boolean;
  newlyExtractedCount: number;
}> {
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');

  const parsed = await parseUploadedDealDocument({
    name: input.name,
    kind: input.kind,
    mimeType: input.mimeType,
    buffer: input.buffer,
    rawText: input.rawText,
  });

  // Idempotent duplicate processing guard via contentHash!
  if (existing.documents.some((d) => d.contentHash === parsed.contentHash && d.kind === input.kind)) {
    return { dealRoom: existing, deduplicated: true, newlyExtractedCount: 0 };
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
  };

  const newlyExtracted = extractCitedMetricsFromUnits(docRecord, parsed.units);
  const allMetrics = [...existing.extractedMetrics, ...newlyExtracted];
  const contradictions = detectDealContradictions(allMetrics);
  const { mandateEvaluation, missingMetrics, diligenceQuestions } = evaluateDealAgainstMandate(
    allMetrics,
    contradictions
  );

  const updated: DealRoomRecord = {
    ...existing,
    processingStatus: 'ready',
    documents: [docRecord, ...existing.documents],
    extractedMetrics: allMetrics,
    contradictions,
    missingMetrics,
    mandateEvaluation,
    diligenceQuestions,
    partnerPreRead: buildDefaultPreRead(
      existing.companyName,
      allMetrics,
      contradictions,
      mandateEvaluation
    ),
    version: existing.version + 1,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(principal, DEAL_ROOM_RECORD_TYPE, existing.id, updated);
  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'deal_room.document_ingested',
    resourceType: DEAL_ROOM_RECORD_TYPE,
    resourceId: existing.id,
    details: {
      documentName: docRecord.name,
      kind: docRecord.kind,
      extractedMetricsCount: newlyExtracted.length,
      contradictionsCount: contradictions.length,
    },
  });

  return {
    dealRoom: { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt },
    deduplicated: false,
    newlyExtractedCount: newlyExtracted.length,
  };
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
    linkedThesisId?: string;
    linkedThesisTitle?: string;
  }
): Promise<DealRoomRecord> {
  const existing = await getDealRoom(principal, input.dealId);
  if (!existing) throw new Error('Deal Room not found.');
  const now = new Date().toISOString();

  const updated: DealRoomRecord = {
    ...existing,
    linkedThesisId: input.linkedThesisId ?? existing.linkedThesisId,
    linkedThesisTitle: input.linkedThesisTitle ?? existing.linkedThesisTitle,
    partnerPreRead: {
      executiveTakeaway: input.executiveTakeaway ?? existing.partnerPreRead.executiveTakeaway,
      strengths: input.strengths ?? existing.partnerPreRead.strengths,
      concerns: input.concerns ?? existing.partnerPreRead.concerns,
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
    typeof input.expectedVersion === 'number' ? { expectedVersion: input.expectedVersion } : undefined
  );
  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}
