// ThesisRadar Flagship V5 — Primary Diligence Document Ingestion & Live Recalculation Engine
// Extracts quantitative variables & verifiable qualitative claims from uploaded founder decks,
// customer/operator interview transcripts, survey CSV datasets, and audited financial filings.
//
// NON-NEGOTIABLE GUARANTEES:
//  1. Strict Epistemic Integrity:
//       - financial_filing      -> tag 'V' ('independently_verified_fact')
//       - survey_csv            -> tag 'S' ('secondary_estimate')
//       - founder_deck          -> tag 'F' ('founder_reported_information') — NEVER 'V'!
//       - interview_transcript  -> tag 'F' ('company_reported_information') — NEVER 'V'!
//  2. Primary LLM: callGeminiDirect ('gemini-3.5-flash-lite', JSON mode) with
//     callGoogleViaOpenRouter fallback and deterministic regex + RFC-4180 CSV parser fallback.
//  3. Zero LLM math: all Before/After recalculations run strictly through deterministic TypeScript
//     engines (Market Sizing, Unit Economics, Venture Returns, Robustness Lab, Mandate Alignment,
//     Assassination Stress & 7-Point Devil's Advocate).
//  4. Pure non-mutating transform: clones input thesis cleanly so read-only reference cases can
//     preview full live Before/After diffs without mutating stored or cached state.

import crypto from 'node:crypto';
import {
  callGeminiDirect,
  isGeminiDirectConfigured,
  VERIFIED_GEMINI_DIRECT_MODELS,
} from '../platform/geminiDirect';
import type { EpistemicClassV4 } from '../platform/evidenceGraph';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import {
  applyMandateAndDevilsAdvocateVerdictGate,
  buildDevilsAdvocateReviewV5,
  runThesisAssassination,
} from './assassinationEngine';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
} from './financialLab';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import { evaluateMandateAlignmentV5 } from './mandateAlignmentV5';
import { evaluateResearchQualityGateV5 } from './researchQualityGateV5';
import { classifyIndustryVerticalV4 } from './sourceRouterV4';
import type {
  CurrencyCode,
  EvidenceRegisterItem,
  EvidenceTag,
  MarketSizingInput,
  PrimaryResearchEntry,
  ThesisDocument,
  UnitEconomicsInput,
  VentureReturnInput,
} from './v3Types';
import type { CompiledFinancialModelBundleV4, ResearchDepthBriefV5 } from './v4Types';

/* -------------------------------------------------------------------------- */
/* Public Types                                                               */
/* -------------------------------------------------------------------------- */

export type PrimaryDiligenceDocType =
  | 'founder_deck'
  | 'interview_transcript'
  | 'survey_csv'
  | 'financial_filing';

export const ALLOWED_PRIMARY_DOC_TYPES: readonly PrimaryDiligenceDocType[] = [
  'founder_deck',
  'interview_transcript',
  'survey_csv',
  'financial_filing',
] as const;

export interface ExtractedQuantitativeVariablesV5 {
  grossMarginPct?: number;
  netOrderValue?: number;
  paidCac?: number;
  ordersPerCustomer12m?: number;
  organicSharePct?: number;
  baseMarketRetailValue?: number;
  cagrPct?: number;
  entryPostMoney?: number;
  revenueScale?: number;
  revenueScaleIsTarget?: boolean;
}

export interface ExtractedQualitativeClaimV5 {
  claim: string;
  category:
    | 'unit_economics'
    | 'market_sizing'
    | 'retention'
    | 'distribution'
    | 'valuation'
    | 'risk'
    | 'quote';
  quote?: string;
  evidenceTag: EvidenceTag;
  epistemicClass: EpistemicClassV4;
}

export interface ExtractedPrimaryDocFactsV5 {
  docType: PrimaryDiligenceDocType;
  docTypeLabel: string;
  filename: string;
  sourceLabel: string;
  evidenceTag: EvidenceTag;
  epistemicClass: EpistemicClassV4;
  extractionMethod: 'gemini_direct' | 'openrouter_google' | 'deterministic_parser';
  modelUsed: string;
  metrics: ExtractedQuantitativeVariablesV5;
  keyFindings: string[];
  quotes: string[];
  claims: ExtractedQualitativeClaimV5[];
  rawCharCount: number;
  csvSummary?: {
    rowsParsed: number;
    detectedColumns: string[];
  };
}

export interface AppliedVariableChangeV5 {
  variable: keyof Omit<ExtractedQuantitativeVariablesV5, 'revenueScaleIsTarget'>;
  label: string;
  section: 'unit_economics' | 'market_sizing' | 'venture_returns' | 'company_evidence';
  before: number | null;
  after: number;
  unit: string;
  evidenceTag: EvidenceTag;
  epistemicClass: EpistemicClassV4;
}

export interface PrimaryDocBeforeAfterDiffV5 {
  beforeMoic: number;
  afterMoic: number;
  deltaMoic: number;
  beforeContributionMarginPct: number;
  afterContributionMarginPct: number;
  deltaContributionMarginPct: number;
  beforeUnknownCount: number;
  afterUnknownCount: number;
  deltaUnknownCount: number;
  beforeSkepticism: number;
  afterSkepticism: number;
  deltaSkepticism: number;
  beforeMandateFitScore: number | null;
  afterMandateFitScore: number;
  appliedVariables: AppliedVariableChangeV5[];
  evidenceTagApplied: EvidenceTag;
  epistemicClassApplied: EpistemicClassV4;
  summary: string;
}

export interface IngestPrimaryDocParamsV5 {
  thesis: ThesisDocument;
  filename: string;
  textContent: string;
  docType: PrimaryDiligenceDocType;
  sourceLabel?: string;
  disableLiveLlm?: boolean;
  addedBy?: string;
}

export interface IngestPrimaryDocResultV5 {
  extractedFacts: ExtractedPrimaryDocFactsV5;
  beforeAfterDiff: PrimaryDocBeforeAfterDiffV5;
  updatedThesis: ThesisDocument;
}

/* -------------------------------------------------------------------------- */
/* Strict Epistemic Tag Resolution                                            */
/* -------------------------------------------------------------------------- */

export function resolvePrimaryDocEpistemic(docType: PrimaryDiligenceDocType): {
  evidenceTag: EvidenceTag;
  epistemicClass: EpistemicClassV4;
  primaryResearchSourceType: PrimaryResearchEntry['sourceType'];
  docTypeLabel: string;
} {
  switch (docType) {
    case 'financial_filing':
      return {
        evidenceTag: 'V',
        epistemicClass: 'independently_verified_fact',
        primaryResearchSourceType: 'mca_or_filing',
        docTypeLabel: 'Audited / Statutory Financial Filing',
      };
    case 'survey_csv':
      return {
        evidenceTag: 'S',
        epistemicClass: 'secondary_estimate',
        primaryResearchSourceType: 'parent_or_customer_survey',
        docTypeLabel: 'Primary Survey Dataset (CSV)',
      };
    case 'interview_transcript':
      return {
        evidenceTag: 'F',
        epistemicClass: 'company_reported_information',
        primaryResearchSourceType: 'channel_interview',
        docTypeLabel: 'Customer / Operator Interview Transcript',
      };
    case 'founder_deck':
    default:
      return {
        evidenceTag: 'F',
        epistemicClass: 'founder_reported_information',
        primaryResearchSourceType: 'founder_data_room',
        docTypeLabel: 'Founder Pitch Deck / Data Room Document',
      };
  }
}

export function isValidPrimaryDocType(raw: unknown): raw is PrimaryDiligenceDocType {
  return (
    typeof raw === 'string' &&
    (ALLOWED_PRIMARY_DOC_TYPES as readonly string[]).includes(raw)
  );
}

/* -------------------------------------------------------------------------- */
/* Helpers: Rounding, Bounds & Currency Scaling                               */
/* -------------------------------------------------------------------------- */

function roundTo(val: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function parseFormattedNumber(raw: string): number | null {
  const clean = raw.replace(/,/g, '').trim();
  if (!clean) return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

/**
 * Scales macro currency expressions (cr, crore, lakh, M, million, B, billion) into
 * the thesis's native macro unit (INR crore for INR_CR, USD million for USD_M).
 */
function scaleMacroAmountToThesisUnit(
  amount: number,
  unitToken: string | undefined,
  currencyToken: string | undefined,
  thesisCurrency: CurrencyCode,
  fxInrPerUsd: number
): number {
  const u = (unitToken || '').toLowerCase().trim();
  const c = (currencyToken || '').toLowerCase().trim();
  const isInrMention = c.includes('₹') || c.includes('rs') || c.includes('inr') || /^cr|crore|lakh|lac/.test(u);
  const isUsdMention = c.includes('$') || c.includes('usd');
  const fx = Math.max(40, fxInrPerUsd || 94);

  // Convert into INR crore or USD million depending on detected source currency
  if (isInrMention && !isUsdMention) {
    let inrCr = amount;
    if (/^lakh|^lac/.test(u)) inrCr = amount / 100;
    else if (/^k\b|^thousand/.test(u)) inrCr = amount / 10_000;
    else if (/^m\b|^mn\b|^million/.test(u)) inrCr = amount / 10;
    else if (/^b\b|^bn\b|^billion/.test(u)) inrCr = amount * 100;
    // Translate to USD_M if thesis is USD_M
    if (thesisCurrency === 'USD_M') {
      return roundTo((inrCr * 10) / fx, 2);
    }
    return roundTo(inrCr, 2);
  }

  if (isUsdMention && !isInrMention) {
    let usdM = amount;
    if (/^b\b|^bn\b|^billion/.test(u)) usdM = amount * 1000;
    else if (/^t\b|^tn\b|^trillion/.test(u)) usdM = amount * 1_000_000;
    else if (/^k\b|^thousand/.test(u)) usdM = amount / 1000;
    // Translate to INR_CR if thesis is INR_CR
    if (thesisCurrency === 'INR_CR') {
      return roundTo((usdM * fx) / 10, 2);
    }
    return roundTo(usdM, 2);
  }

  // No explicit currency symbol: assume thesis currency with unit multiplier
  if (thesisCurrency === 'INR_CR') {
    if (/^lakh|^lac/.test(u)) return roundTo(amount / 100, 2);
    if (/^b\b|^bn\b|^billion/.test(u)) return roundTo(amount * 100, 2);
    if (/^m\b|^mn\b|^million/.test(u)) return roundTo(amount / 10, 2);
    return roundTo(amount, 2);
  }
  if (/^b\b|^bn\b|^billion/.test(u)) return roundTo(amount * 1000, 2);
  if (/^k\b|^thousand/.test(u)) return roundTo(amount / 1000, 2);
  return roundTo(amount, 2);
}

function sanitizeMetrics(
  raw: Partial<ExtractedQuantitativeVariablesV5>
): ExtractedQuantitativeVariablesV5 {
  const out: ExtractedQuantitativeVariablesV5 = {};
  const finiteIn = (val: unknown, min: number, max: number): number | undefined => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return undefined;
    if (val < min || val > max) return undefined;
    return roundTo(val, 2);
  };

  const gm = finiteIn(raw.grossMarginPct, 5, 98);
  if (gm !== undefined) out.grossMarginPct = gm;

  const nov = finiteIn(raw.netOrderValue, 1, 10_000_000);
  if (nov !== undefined) out.netOrderValue = nov;

  const cac = finiteIn(raw.paidCac, 1, 5_000_000);
  if (cac !== undefined) out.paidCac = cac;

  const ord = finiteIn(raw.ordersPerCustomer12m, 0.5, 52);
  if (ord !== undefined) out.ordersPerCustomer12m = ord;

  const org = finiteIn(raw.organicSharePct, 0, 95);
  if (org !== undefined) out.organicSharePct = org;

  const tam = finiteIn(raw.baseMarketRetailValue, 1, 100_000_000);
  if (tam !== undefined) out.baseMarketRetailValue = tam;

  const cagr = finiteIn(raw.cagrPct, 0.5, 75);
  if (cagr !== undefined) out.cagrPct = cagr;

  const entry = finiteIn(raw.entryPostMoney, 0.5, 1_000_000);
  if (entry !== undefined) out.entryPostMoney = entry;

  const rev = finiteIn(raw.revenueScale, 0.1, 10_000_000);
  if (rev !== undefined) {
    out.revenueScale = rev;
    if (raw.revenueScaleIsTarget) out.revenueScaleIsTarget = true;
  }

  return out;
}

/* -------------------------------------------------------------------------- */
/* RFC-4180 CSV / TSV Survey & Financial Table Parser                         */
/* -------------------------------------------------------------------------- */

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function coerceCsvNumericCell(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$€£,\s]/g, '')
    .replace(/^(?:inr|rs\.?|usd)/i, '')
    .replace(/(?:%|x|cr|crore|crores|m|mn|orders?)$/i, '')
    .trim();
  if (!cleaned || !/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

interface CsvParseOutcome {
  metrics: ExtractedQuantitativeVariablesV5;
  quotes: string[];
  keyFindings: string[];
  rowsParsed: number;
  detectedColumns: string[];
}

function tryParseStructuredCsv(
  text: string,
  filename: string,
  docType: PrimaryDiligenceDocType
): CsvParseOutcome | null {
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (rawLines.length < 2) return null;

  const isExplicitCsv =
    docType === 'survey_csv' || /\.(csv|tsv)$/i.test(filename);
  const firstLine = rawLines[0];
  const delimiter =
    firstLine.includes('\t') && !firstLine.includes(',') ? '\t' : ',';
  const headers = parseCsvLine(firstLine, delimiter);

  if (headers.length < 2) return null;
  if (!isExplicitCsv) {
    // Only auto-activate CSV mode if at least 3 consecutive lines share consistent column count >= 2
    const secondLen = parseCsvLine(rawLines[1], delimiter).length;
    if (secondLen !== headers.length || rawLines.length < 3) return null;
  }

  const normalizedHeaders = headers.map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '')
  );

  // Also support key-value 2-column CSVs (e.g., "Metric,Value" / "Gross Margin,62%")
  const isKeyValueCsv =
    headers.length === 2 &&
    /^(metric|field|variable|parameter|kpi|item|measure)$/.test(normalizedHeaders[0]) &&
    /^(value|amount|number|actual|reported|figure|avg|mean)$/.test(normalizedHeaders[1]);

  if (isKeyValueCsv) {
    const kvLines: string[] = [];
    for (let i = 1; i < rawLines.length; i += 1) {
      const cols = parseCsvLine(rawLines[i], delimiter);
      if (cols.length >= 2 && cols[0] && cols[1]) {
        kvLines.push(`${cols[0]}: ${cols[1]}`);
      }
    }
    return {
      metrics: {},
      quotes: [],
      keyFindings: kvLines.slice(0, 8),
      rowsParsed: rawLines.length - 1,
      detectedColumns: headers,
    };
  }

  type MetricKey = keyof Omit<ExtractedQuantitativeVariablesV5, 'revenueScaleIsTarget'>;
  const colToMetric = new Map<number, { key: MetricKey; isPercentHeader: boolean }>();
  const textCommentCols: number[] = [];

  normalizedHeaders.forEach((h, idx) => {
    if (/^(gross_margin|gross_margin_pct|gm|gm_pct|margin_pct|gross_profit_margin)/.test(h)) {
      colToMetric.set(idx, { key: 'grossMarginPct', isPercentHeader: true });
    } else if (/^(aov|net_order_value|order_value|avg_order_value|average_order_value|basket_size|acv|arpu|spend_per_order|order_aov)/.test(h)) {
      colToMetric.set(idx, { key: 'netOrderValue', isPercentHeader: false });
    } else if (/^(paid_cac|cac|customer_acquisition_cost|acq_cost|acquisition_cost)/.test(h)) {
      colToMetric.set(idx, { key: 'paidCac', isPercentHeader: false });
    } else if (/^(orders_per_customer|orders_per_customer_12m|orders_12m|repeat_orders|orders_per_year|annual_orders|purchase_frequency|frequency|repeat_purchases|orders_yr)/.test(h)) {
      colToMetric.set(idx, { key: 'ordersPerCustomer12m', isPercentHeader: false });
    } else if (/^(organic_share|organic_share_pct|organic_pct|organic_orders_pct|organic_mix)/.test(h)) {
      colToMetric.set(idx, { key: 'organicSharePct', isPercentHeader: true });
    } else if (/^(tam|base_market|market_size|base_market_retail_value|retail_market|total_market)/.test(h)) {
      colToMetric.set(idx, { key: 'baseMarketRetailValue', isPercentHeader: false });
    } else if (/^(cagr|cagr_pct|market_cagr|growth_rate|annual_growth)/.test(h)) {
      colToMetric.set(idx, { key: 'cagrPct', isPercentHeader: true });
    } else if (/^(entry_post_money|post_money|post_money_valuation|valuation|round_valuation)/.test(h)) {
      colToMetric.set(idx, { key: 'entryPostMoney', isPercentHeader: false });
    } else if (/^(revenue|net_revenue|annual_revenue|arr|revenue_scale|target_revenue)/.test(h)) {
      colToMetric.set(idx, { key: 'revenueScale', isPercentHeader: false });
    } else if (/(comment|quote|feedback|notes?|reason|verbatims?|observation|finding|answer)/.test(h)) {
      textCommentCols.push(idx);
    }
  });

  const buckets = new Map<MetricKey, number[]>();
  const quotes: string[] = [];
  let rowsParsed = 0;

  for (let r = 1; r < rawLines.length; r += 1) {
    const cols = parseCsvLine(rawLines[r], delimiter);
    if (cols.length < 2) continue;
    rowsParsed += 1;

    for (const [colIdx, mapping] of colToMetric.entries()) {
      const cell = cols[colIdx];
      if (!cell) continue;
      let val = coerceCsvNumericCell(cell);
      if (val === null) continue;
      // Convert decimal fractions (e.g. 0.62) in percentage columns into percentages (62)
      if (mapping.isPercentHeader && val > 0 && val <= 1 && !cell.includes('%')) {
        val = roundTo(val * 100, 2);
      }
      const list = buckets.get(mapping.key) ?? [];
      list.push(val);
      buckets.set(mapping.key, list);
    }

    for (const cIdx of textCommentCols) {
      const txt = (cols[cIdx] ?? '').trim();
      if (txt.length >= 18 && quotes.length < 6) {
        quotes.push(txt.slice(0, 240));
      }
    }
  }

  const metrics: ExtractedQuantitativeVariablesV5 = {};
  const keyFindings: string[] = [];
  for (const [key, vals] of buckets.entries()) {
    if (vals.length === 0) continue;
    const mean = roundTo(vals.reduce((a, b) => a + b, 0) / vals.length, 2);
    metrics[key] = mean;
    keyFindings.push(
      `CSV column mean (${vals.length} row${vals.length === 1 ? '' : 's'}): ${key} = ${mean}`
    );
  }

  if (rowsParsed > 0) {
    keyFindings.unshift(
      `Parsed ${rowsParsed} structured dataset row(s) across ${headers.length} column(s) (${headers.slice(0, 6).join(', ')}).`
    );
  }

  return {
    metrics: sanitizeMetrics(metrics),
    quotes,
    keyFindings: keyFindings.slice(0, 8),
    rowsParsed,
    detectedColumns: headers,
  };
}

/* -------------------------------------------------------------------------- */
/* Deterministic Prose / Deck / Filing / Transcript Regex Extractor           */
/* -------------------------------------------------------------------------- */

function extractDeterministicFromText(params: {
  text: string;
  filename: string;
  docType: PrimaryDiligenceDocType;
  thesisCurrency: CurrencyCode;
  fxInrPerUsd: number;
}): {
  metrics: ExtractedQuantitativeVariablesV5;
  keyFindings: string[];
  quotes: string[];
  csvSummary?: { rowsParsed: number; detectedColumns: string[] };
} {
  const { text, filename, docType, thesisCurrency, fxInrPerUsd } = params;
  const normalizedText = text.replace(/\u00a0/g, ' ').replace(/[–—]/g, '-');

  const csvOut = tryParseStructuredCsv(normalizedText, filename, docType);
  const metrics: ExtractedQuantitativeVariablesV5 = { ...(csvOut?.metrics ?? {}) };

  // If 2-column key-value CSV was parsed, run prose regexes over its expanded "Key: Value" lines too
  const scanText =
    csvOut && Object.keys(csvOut.metrics).length === 0 && csvOut.keyFindings.length > 0
      ? `${normalizedText}\n${csvOut.keyFindings.join('\n')}`
      : normalizedText;

  // 1. Gross Margin %
  if (metrics.grossMarginPct === undefined) {
    const gmPatterns = [
      /(?:gross\s+(?:profit\s+)?margin|gm\s*%?)\s*(?:is|of|at|=|:|was|~|approx\.?)?\s*(\d{1,2}(?:\.\d+)?)\s*%/i,
      /(\d{1,2}(?:\.\d+)?)\s*%\s*(?:gross\s+(?:profit\s+)?margin|gross\s+margin|gm\b)/i,
    ];
    for (const rx of gmPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 5 && val <= 98) {
          metrics.grossMarginPct = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 2. Net Order Value / AOV / ACV
  if (metrics.netOrderValue === undefined) {
    const aovPatterns = [
      /(?:net\s+order\s+value|average\s+order\s+value|avg\.?\s+order\s+value|\baov\b|\bacv\b|\barpu\b|net\s+realis(?:ation|ation)\s+per\s+order|basket\s+size)\s*(?:is|of|at|=|:|was|~)?\s*(?:₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\b/i,
      /(?:₹|rs\.?|inr|\$)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:net\s+)?(?:aov|net\s+order\s+value|average\s+order\s+value|acv|per\s+order)/i,
    ];
    for (const rx of aovPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 5 && val <= 5_000_000) {
          metrics.netOrderValue = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 3. Paid CAC (prefer explicit paid CAC over generic CAC)
  if (metrics.paidCac === undefined) {
    const cacPatterns = [
      /(?:paid\s+cac|paid\s+customer\s+acquisition\s+cost)\s*(?:is|of|at|=|:|was|~)?\s*(?:₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\b/i,
      /(?:customer\s+acquisition\s+cost|\bcac\b)\s*(?:is|of|at|=|:|was|~)?\s*(?:₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\b/i,
      /(?:₹|rs\.?|inr|\$)\s*(\d[\d,]*(?:\.\d+)?)\s*(?:paid\s+)?cac\b/i,
    ];
    for (const rx of cacPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 5 && val <= 2_000_000) {
          metrics.paidCac = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 4. Orders per Customer (12m Repeat)
  if (metrics.ordersPerCustomer12m === undefined) {
    const repeatPatterns = [
      /(?:12[- ]?m(?:onth)?\s+repeat\s+orders?|orders?\s*(?:per|\/)\s*customer(?:\s*(?:12m|per\s+year|\/yr|annually))?|annual\s+(?:order|purchase)\s+frequency|repeat\s+(?:orders?|frequency|cadence))\s*(?:is|of|at|=|:|was|~)?\s*(\d+(?:\.\d+)?)\s*(?:x|orders?(?:\/yr|\/year)?|times?)?/i,
      /\brepeat\s*[:=]\s*(\d+(?:\.\d+)?)\s*x\b/i,
      /(\d+(?:\.\d+)?)\s*(?:x\s+)?(?:repeat\s+orders?|orders?\s*(?:per|\/)\s*(?:customer|year|yr)|annual\s+orders?)/i,
    ];
    for (const rx of repeatPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 0.5 && val <= 52) {
          metrics.ordersPerCustomer12m = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 5. Organic Share %
  if (metrics.organicSharePct === undefined) {
    const orgPatterns = [
      /(?:organic\s+(?:acquisition\s+|customer\s+|order\s+|traffic\s+)?share|organic\s+mix)\s*(?:is|of|at|=|:|was|~)?\s*(\d{1,2}(?:\.\d+)?)\s*%/i,
      /(\d{1,2}(?:\.\d+)?)\s*%\s*organic(?:\s+(?:share|customers?|orders?|demand|acquisition|traffic))?/i,
    ];
    for (const rx of orgPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 0 && val <= 95) {
          metrics.organicSharePct = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 6. Base Market Retail Value (TAM)
  if (metrics.baseMarketRetailValue === undefined) {
    const tamPatterns = [
      /(?:total\s+addressable\s+market|base\s+market(?:\s+retail\s+value)?|retail\s+market\s+size|market\s+size|\btam\b)\s*(?:is|of|at|=|:|was|~|estimated\s+at)?\s*(₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|billions?|bn\b|b\b|millions?|mn\b|m\b)?/i,
    ];
    for (const rx of tamPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[2]);
        if (val !== null && val > 0) {
          const scaled = scaleMacroAmountToThesisUnit(
            val,
            m[3],
            m[1],
            thesisCurrency,
            fxInrPerUsd
          );
          if (scaled >= 10) {
            metrics.baseMarketRetailValue = scaled;
            break;
          }
        }
      }
    }
  }

  // 7. Market Growth CAGR %
  if (metrics.cagrPct === undefined) {
    const cagrPatterns = [
      /(?:market\s+cagr|\bcagr\b|annual\s+market\s+growth(?:\s+rate)?)\s*(?:is|of|at|=|:|was|~)?\s*(\d{1,2}(?:\.\d+)?)\s*%/i,
      /(?:growing\s+at|growth\s+of)\s*(?:~|approx\.?)?\s*(\d{1,2}(?:\.\d+)?)\s*%\s*cagr/i,
      /(\d{1,2}(?:\.\d+)?)\s*%\s*cagr\b/i,
    ];
    for (const rx of cagrPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[1]);
        if (val !== null && val >= 0.5 && val <= 75) {
          metrics.cagrPct = roundTo(val, 2);
          break;
        }
      }
    }
  }

  // 8. Entry Post-Money Valuation
  if (metrics.entryPostMoney === undefined) {
    const valPatterns = [
      /(?:entry\s+post[- ]?money(?:\s+valuation)?|post[- ]?money(?:\s+valuation)?|entry\s+valuation|round\s+valuation|raising\s+at)\s*(?:is|of|at|=|:|was|~)?\s*(₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|billions?|bn\b|b\b|millions?|mn\b|m\b)?/i,
      /(₹|rs\.?|inr|\$|usd)\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|millions?|mn\b|m\b)\s*post[- ]?money/i,
    ];
    for (const rx of valPatterns) {
      const m = scanText.match(rx);
      if (m) {
        const val = parseFormattedNumber(m[2]);
        if (val !== null && val > 0) {
          const scaled = scaleMacroAmountToThesisUnit(
            val,
            m[3],
            m[1],
            thesisCurrency,
            fxInrPerUsd
          );
          if (scaled >= 1) {
            metrics.entryPostMoney = scaled;
            break;
          }
        }
      }
    }
  }

  // 9. Revenue Scale (detect whether target/breakout scale vs current company revenue)
  if (metrics.revenueScale === undefined) {
    const targetRevMatch = scanText.match(
      /(?:target\s+(?:brand\s+)?(?:net\s+)?revenue(?:\s+scale)?|revenue\s+scale\s+target|breakout\s+revenue(?:\s+target)?|exit\s+revenue(?:\s+scale)?)\s*(?:is|of|at|=|:|was|~)?\s*(₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|billions?|bn\b|b\b|millions?|mn\b|m\b)?/i
    );
    if (targetRevMatch) {
      const val = parseFormattedNumber(targetRevMatch[2]);
      if (val !== null && val > 0) {
        metrics.revenueScale = scaleMacroAmountToThesisUnit(
          val,
          targetRevMatch[3],
          targetRevMatch[1],
          thesisCurrency,
          fxInrPerUsd
        );
        metrics.revenueScaleIsTarget = true;
      }
    } else {
      const companyRevMatch = scanText.match(
        /(?:audited\s+net\s+revenue|fy\d{2,4}\s+(?:net\s+)?revenue|net\s+revenue|annual\s+revenue(?:\s+run[- ]?rate)?|\barr\b|revenue\s+scale|revenue)\s*(?:is|of|at|=|:|was|~)?\s*(₹|rs\.?|inr|\$|usd)?\s*(\d[\d,]*(?:\.\d+)?)\s*(crores?|cr\b|lakhs?|lacs?|billions?|bn\b|b\b|millions?|mn\b|m\b)/i
      );
      if (companyRevMatch) {
        const val = parseFormattedNumber(companyRevMatch[2]);
        if (val !== null && val > 0) {
          metrics.revenueScale = scaleMacroAmountToThesisUnit(
            val,
            companyRevMatch[3],
            companyRevMatch[1],
            thesisCurrency,
            fxInrPerUsd
          );
          metrics.revenueScaleIsTarget = false;
        }
      }
    }
  }

  // Extract direct quotes (interview transcripts / founder decks)
  const quotes: string[] = [...(csvOut?.quotes ?? [])];
  const quoteRx = /["“]([^"”\n]{24,260})["”]/g;
  let qm: RegExpExecArray | null;
  while ((qm = quoteRx.exec(normalizedText)) !== null && quotes.length < 6) {
    const cleanQ = qm[1].trim().replace(/\s+/g, ' ');
    if (cleanQ && !quotes.includes(cleanQ)) {
      quotes.push(cleanQ);
    }
  }

  // Extract high-signal qualitative sentences
  const keyFindings: string[] = [...(csvOut?.keyFindings ?? [])];
  const signalRx =
    /\b(gross\s+margin|contribution|aov|acv|cac|repeat|cohort|retention|churn|organic|tam|sam|som|cagr|valuation|post[- ]?money|revenue|arr|ebitda|audited|filing|mca|distributor|quick\s+commerce|blinkit|zepto|channel|working\s+capital|patent|moat|customer|interview|survey|discount|payback)\b/i;

  const sentences = normalizedText
    .split(/(?:(?<=[.!?])\s+|\r?\n)+/)
    .map((s) => s.trim().replace(/\s+/g, ' '))
    .filter((s) => s.length >= 22 && s.length <= 280);

  for (const s of sentences) {
    if (keyFindings.length >= 8) break;
    if (signalRx.test(s) && !keyFindings.some((k) => k.toLowerCase() === s.toLowerCase())) {
      keyFindings.push(s);
    }
  }

  if (keyFindings.length === 0 && sentences.length > 0) {
    keyFindings.push(...sentences.slice(0, 4));
  }

  return {
    metrics: sanitizeMetrics(metrics),
    keyFindings: keyFindings.slice(0, 8),
    quotes: quotes.slice(0, 6),
    csvSummary: csvOut
      ? { rowsParsed: csvOut.rowsParsed, detectedColumns: csvOut.detectedColumns }
      : undefined,
  };
}

/* -------------------------------------------------------------------------- */
/* LLM Structured Extractor (Gemini Direct Primary -> OpenRouter Fallback)    */
/* -------------------------------------------------------------------------- */

interface LlmExtractionPayload {
  metrics?: Partial<ExtractedQuantitativeVariablesV5>;
  keyFindings?: string[];
  quotes?: string[];
}

function parseLlmJsonResponse(rawText: string): LlmExtractionPayload | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    const rawMetrics = (parsed.metrics && typeof parsed.metrics === 'object'
      ? parsed.metrics
      : parsed) as Record<string, unknown>;
    const numOrUndef = (v: unknown): number | undefined => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string') {
        const n = parseFormattedNumber(v.replace(/[₹$%,x]/gi, ''));
        return n === null ? undefined : n;
      }
      return undefined;
    };
    const metrics = sanitizeMetrics({
      grossMarginPct: numOrUndef(rawMetrics.grossMarginPct),
      netOrderValue: numOrUndef(rawMetrics.netOrderValue),
      paidCac: numOrUndef(rawMetrics.paidCac),
      ordersPerCustomer12m: numOrUndef(rawMetrics.ordersPerCustomer12m),
      organicSharePct: numOrUndef(rawMetrics.organicSharePct),
      baseMarketRetailValue: numOrUndef(rawMetrics.baseMarketRetailValue),
      cagrPct: numOrUndef(rawMetrics.cagrPct),
      entryPostMoney: numOrUndef(rawMetrics.entryPostMoney),
      revenueScale: numOrUndef(rawMetrics.revenueScale),
      revenueScaleIsTarget: rawMetrics.revenueScaleIsTarget === true,
    });
    const keyFindings = Array.isArray(parsed.keyFindings)
      ? parsed.keyFindings
          .filter((x): x is string => typeof x === 'string' && x.trim().length >= 12)
          .map((x) => x.trim().slice(0, 260))
          .slice(0, 8)
      : [];
    const quotes = Array.isArray(parsed.quotes)
      ? parsed.quotes
          .filter((x): x is string => typeof x === 'string' && x.trim().length >= 12)
          .map((x) => x.trim().slice(0, 240))
          .slice(0, 6)
      : [];
    return { metrics, keyFindings, quotes };
  } catch {
    return null;
  }
}

async function extractPrimaryFactsWithLlmAndFallback(params: {
  thesis: ThesisDocument;
  filename: string;
  textContent: string;
  docType: PrimaryDiligenceDocType;
  disableLiveLlm?: boolean;
}): Promise<{
  metrics: ExtractedQuantitativeVariablesV5;
  keyFindings: string[];
  quotes: string[];
  extractionMethod: 'gemini_direct' | 'openrouter_google' | 'deterministic_parser';
  modelUsed: string;
  csvSummary?: { rowsParsed: number; detectedColumns: string[] };
}> {
  const fp = params.thesis.rubric.fundParameters;
  const det = extractDeterministicFromText({
    text: params.textContent,
    filename: params.filename,
    docType: params.docType,
    thesisCurrency: params.thesis.currency,
    fxInrPerUsd: fp.fxInrPerUsd,
  });

  if (params.disableLiveLlm) {
    return {
      ...det,
      extractionMethod: 'deterministic_parser',
      modelUsed: 'deterministic_regex_csv_v5',
    };
  }

  const macroUnitDesc =
    params.thesis.currency === 'INR_CR' ? 'INR crore (₹ cr)' : 'USD million ($M)';
  const microUnitDesc =
    params.thesis.currency === 'INR_CR' ? 'INR (₹)' : 'USD ($)';

  const systemPrompt = [
    'You are an institutional VC diligence extraction engine.',
    'Extract ONLY verifiable quantitative metrics, qualitative findings, and verbatim quotes explicitly present in the uploaded document text.',
    'STRICT RULE: NEVER fabricate, estimate, or invent any number that does not appear in the document. Return null for any metric not explicitly present.',
    `Convert macro monetary fields (baseMarketRetailValue, entryPostMoney, revenueScale) into ${macroUnitDesc}. Keep unit-level fields (netOrderValue, paidCac) in ${microUnitDesc}.`,
    'Return strictly valid JSON matching this schema:',
    '{"metrics":{"grossMarginPct":number|null,"netOrderValue":number|null,"paidCac":number|null,"ordersPerCustomer12m":number|null,"organicSharePct":number|null,"baseMarketRetailValue":number|null,"cagrPct":number|null,"entryPostMoney":number|null,"revenueScale":number|null,"revenueScaleIsTarget":boolean},"keyFindings":[string],"quotes":[string]}',
  ].join(' ');

  const truncatedText = params.textContent.slice(0, 14_000);
  const userPrompt = [
    `Thesis Industry: ${params.thesis.industry} (${params.thesis.geography})`,
    `Document Filename: ${params.filename}`,
    `Document Type: ${params.docType}`,
    '--- DOCUMENT TEXT START ---',
    truncatedText,
    '--- DOCUMENT TEXT END ---',
  ].join('\n');

  let llmParsed: LlmExtractionPayload | null = null;
  let method: 'gemini_direct' | 'openrouter_google' | 'deterministic_parser' =
    'deterministic_parser';
  let modelUsed = 'deterministic_regex_csv_v5';

  // 1. Primary: Direct Google Gemini API (gemini-3.5-flash-lite, JSON mode)
  if (isGeminiDirectConfigured()) {
    const directRes = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.fast,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1200,
      jsonMode: true,
      timeoutMs: 18_000,
    });
    if (directRes.ok && directRes.text) {
      const parsed = parseLlmJsonResponse(directRes.text);
      if (parsed) {
        llmParsed = parsed;
        method = 'gemini_direct';
        modelUsed = directRes.modelUsed;
      }
    }
  }

  // 2. Fallback: Google-only OpenRouter Gateway
  if (!llmParsed && isOpenRouterConfigured()) {
    const orRes = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1200,
      jsonMode: true,
      timeoutMs: 18_000,
    });
    if (orRes.ok && orRes.text) {
      const parsed = parseLlmJsonResponse(orRes.text);
      if (parsed) {
        llmParsed = parsed;
        method = 'openrouter_google';
        modelUsed = orRes.modelUsed;
      }
    }
  }

  if (!llmParsed) {
    return {
      ...det,
      extractionMethod: 'deterministic_parser',
      modelUsed: 'deterministic_regex_csv_v5',
    };
  }

  // Merge LLM extracted fields with deterministic regex/CSV fallback (deterministic fills any misses)
  const mergedMetrics = sanitizeMetrics({
    ...det.metrics,
    ...(llmParsed.metrics ?? {}),
  });

  const mergedFindings = Array.from(
    new Set([...(llmParsed.keyFindings ?? []), ...det.keyFindings])
  ).slice(0, 8);
  const mergedQuotes = Array.from(
    new Set([...(llmParsed.quotes ?? []), ...det.quotes])
  ).slice(0, 6);

  return {
    metrics: mergedMetrics,
    keyFindings: mergedFindings,
    quotes: mergedQuotes,
    extractionMethod: method,
    modelUsed,
    csvSummary: det.csvSummary,
  };
}

/* -------------------------------------------------------------------------- */
/* Unknown Counter & Compiled Model Synchronization                           */
/* -------------------------------------------------------------------------- */

function countThesisUnknowns(thesis: ThesisDocument): number {
  const evUnknowns = thesis.evidenceRegister.filter((e) => e.tag === 'U').length;
  if (thesis.v4CompiledModel) {
    return thesis.v4CompiledModel.unknownVariables.length + evUnknowns;
  }
  let missingCore = 0;
  if (thesis.marketSizing.input.baseMarketRetailValue <= 0) missingCore += 1;
  if (thesis.unitEconomics.input.netOrderValue <= 0) missingCore += 1;
  if (thesis.unitEconomics.input.grossMarginPct <= 0) missingCore += 1;
  if (thesis.unitEconomics.input.paidCac <= 0) missingCore += 1;
  if (thesis.unitEconomics.input.ordersPerCustomer12m <= 0) missingCore += 1;
  if (thesis.ventureReturns.input.entryPostMoney <= 0) missingCore += 1;
  return missingCore + thesis.primaryResearchPlan.outstandingItems.length + evUnknowns;
}

function updateCompiledModelWithIngestedVariables(params: {
  existingBundle?: CompiledFinancialModelBundleV4;
  appliedVariables: AppliedVariableChangeV5[];
  docType: PrimaryDiligenceDocType;
  sourceLabel: string;
  filename: string;
  epistemicClass: EpistemicClassV4;
  nextMarketSizing: ThesisDocument['marketSizing'];
  nextUnitEconomics: ThesisDocument['unitEconomics'];
  nextVentureReturns: ThesisDocument['ventureReturns'];
  nowIso: string;
}): CompiledFinancialModelBundleV4 | undefined {
  if (!params.existingBundle) return undefined;

  const bundle = structuredClone(params.existingBundle);
  const varNameMap: Partial<
    Record<AppliedVariableChangeV5['variable'], string>
  > = {
    grossMarginPct: 'gross_margin_pct',
    netOrderValue: 'net_order_value',
    paidCac: 'paid_cac',
    ordersPerCustomer12m: 'orders_per_customer_12m',
    organicSharePct: 'organic_share_pct',
    baseMarketRetailValue: 'base_market_retail_value',
    cagrPct: 'market_cagr_pct',
    entryPostMoney: 'entry_post_money',
    revenueScale: 'target_revenue_scale',
  };

  const confidenceByDocType =
    params.docType === 'financial_filing'
      ? 92
      : params.docType === 'survey_csv'
        ? 74
        : 62;

  for (const ch of params.appliedVariables) {
    if (ch.variable === 'revenueScale' && ch.section !== 'market_sizing') continue;
    const compiledName = varNameMap[ch.variable];
    if (!compiledName) continue;
    const targetInput = bundle.inputs.find((i) => i.variableName === compiledName);
    if (targetInput) {
      targetInput.numericValue = ch.after;
      targetInput.epistemicClass = params.epistemicClass;
      targetInput.source = `${params.sourceLabel} (${params.filename})`;
      targetInput.assumptionStatus =
        params.docType === 'financial_filing' ? 'researched' : 'user_provided';
      targetInput.confidence = confidenceByDocType;
      targetInput.lastUpdated = params.nowIso;
      targetInput.validationWarnings = [];
    }
  }

  // Recompute counts and readiness cleanly
  bundle.compiledAt = params.nowIso;
  bundle.unknownVariables = bundle.inputs
    .filter((i) => i.numericValue === null || i.assumptionStatus === 'unknown')
    .map((i) => i.variableName);
  bundle.unknownVariablesCount = bundle.unknownVariables.length;
  bundle.researchedVariablesCount = bundle.inputs.filter(
    (i) => i.assumptionStatus === 'researched'
  ).length;
  bundle.userProvidedVariablesCount = bundle.inputs.filter(
    (i) => i.assumptionStatus === 'user_provided'
  ).length;
  bundle.explicitScenarioVariablesCount = bundle.inputs.filter(
    (i) => i.assumptionStatus === 'explicit_scenario_assumption'
  ).length;

  const missingInSection = (section: 'market_sizing' | 'unit_economics' | 'venture_returns') =>
    bundle.inputs
      .filter((i) => i.modelSection === section && (i.numericValue === null || i.assumptionStatus === 'unknown'))
      .map((i) => i.variableName);

  const msMissing = missingInSection('market_sizing');
  const ueMissing = missingInSection('unit_economics');
  const vrMissing = missingInSection('venture_returns');

  bundle.sectionReadiness = {
    marketSizing: {
      computable: params.nextMarketSizing.input.baseMarketRetailValue > 0,
      missingVariables: msMissing,
      warning: msMissing.length > 0 ? `${msMissing.length} market variable(s) still unverified.` : undefined,
    },
    unitEconomics: {
      computable:
        params.nextUnitEconomics.input.netOrderValue > 0 &&
        params.nextUnitEconomics.input.grossMarginPct > 0,
      missingVariables: ueMissing,
      warning: ueMissing.length > 0 ? `${ueMissing.length} unit-economics variable(s) still unverified.` : undefined,
    },
    ventureReturns: {
      computable: params.nextVentureReturns.input.entryPostMoney > 0,
      missingVariables: vrMissing,
    },
  };

  const baseScen = params.nextMarketSizing.scenarios[1];
  const msValid = params.nextMarketSizing.input.baseMarketRetailValue > 0;
  const ueValid =
    params.nextUnitEconomics.input.netOrderValue > 0 &&
    params.nextUnitEconomics.input.grossMarginPct > 0;

  bundle.deterministicOutputs = {
    marketSizingSummary: {
      baseTamRetail: msValid ? params.nextMarketSizing.input.baseMarketRetailValue : null,
      horizonTamRetail: msValid ? baseScen.tamHorizonRetail : null,
      horizonSamRetail: msValid ? baseScen.samHorizonRetail : null,
      baseLeaderSomNetRevenue: msValid ? baseScen.somBrandNetRevenue : null,
      shareSamLikeForLikePct: msValid ? baseScen.shareSamLikeForLikePct : null,
    },
    unitEconomicsSummary: {
      contributionBeforeMarketing: ueValid ? params.nextUnitEconomics.contributionBeforeMarketing : null,
      contributionMarginPct: ueValid ? params.nextUnitEconomics.contributionMarginPct : null,
      blendedCac: ueValid ? params.nextUnitEconomics.blendedCac : null,
      ltv12m: ueValid ? params.nextUnitEconomics.ltv12m : null,
      ltvToPaidCac: ueValid ? params.nextUnitEconomics.ltvToPaidCac : null,
      ltvToBlendedCac: ueValid ? params.nextUnitEconomics.ltvToBlendedCac : null,
      breakEvenOrdersPaid: ueValid ? params.nextUnitEconomics.breakEvenOrdersPaid : null,
      paybackMonthsBlended: ueValid ? params.nextUnitEconomics.paybackMonthsBlended : null,
    },
    ventureReturnsSummary: {
      initialOwnershipPct: params.nextVentureReturns.initialOwnershipPct,
      expectedMoic: params.nextVentureReturns.expectedMoic,
      expectedProceeds: params.nextVentureReturns.expectedProceeds,
      probabilitySumPct: params.nextVentureReturns.probabilitySumPct,
      probabilityValid: params.nextVentureReturns.probabilityValid,
    },
  };

  return bundle;
}

function recomputeEpistemicBreakdown(
  evidenceRegister: EvidenceRegisterItem[],
  compiledModel?: CompiledFinancialModelBundleV4
): ResearchDepthBriefV5['epistemicBreakdown'] {
  let verifiedFacts = 0;
  let estimates = 0;
  let assumptions = 0;
  let opinions = 0;
  let unknowns = 0;

  for (const ev of evidenceRegister) {
    if (ev.tag === 'V') {
      verifiedFacts += 1;
    } else if (ev.tag === 'S' || ev.tag === 'F') {
      estimates += 1;
    } else if (ev.tag === 'A' || ev.tag === 'H') {
      assumptions += 1;
    } else if (ev.tag === 'I') {
      opinions += 1;
    } else if (ev.tag === 'U') {
      unknowns += 1;
    }
  }

  if (compiledModel) {
    unknowns += compiledModel.unknownVariables.length;
    assumptions +=
      compiledModel.userProvidedVariablesCount +
      compiledModel.explicitScenarioVariablesCount;
  }

  return { verifiedFacts, estimates, assumptions, opinions, unknowns };
}

function filterAddressedOutstandingItems(
  items: string[],
  docType: PrimaryDiligenceDocType,
  metrics: ExtractedQuantitativeVariablesV5
): string[] {
  const hasUeMetrics =
    metrics.grossMarginPct !== undefined ||
    metrics.paidCac !== undefined ||
    metrics.ordersPerCustomer12m !== undefined ||
    metrics.netOrderValue !== undefined;

  return items.filter((item) => {
    const lower = item.toLowerCase();
    if (docType === 'financial_filing' && /\b(mca|filing|audited|statutory|gross margin|net revenue)\b/.test(lower)) {
      return false;
    }
    if (docType === 'survey_csv' && /\b(survey|willingness-to-pay|parent|customer\s+survey)\b/.test(lower)) {
      return false;
    }
    if (docType === 'interview_transcript' && /\b(interview|distributor|retailer|channel\s+check)\b/.test(lower)) {
      return false;
    }
    if (metrics.entryPostMoney !== undefined && /\b(valuation|cap\s+table|round\s+pricing)\b/.test(lower)) {
      return false;
    }
    if (docType === 'founder_deck' && hasUeMetrics && /\b(founder\s+data\s+room|data\s+room)\b/.test(lower)) {
      return false;
    }
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* Main Public Entrypoint: ingestPrimaryDiligenceDocumentV5                   */
/* -------------------------------------------------------------------------- */

export async function ingestPrimaryDiligenceDocumentV5(
  params: IngestPrimaryDocParamsV5
): Promise<IngestPrimaryDocResultV5> {
  const { thesis, docType } = params;
  const filename = (params.filename || 'uploaded-diligence-doc.txt').trim();
  const textContent = (params.textContent || '').trim();
  const epistemic = resolvePrimaryDocEpistemic(docType);
  const sourceLabel =
    params.sourceLabel?.trim() || `${epistemic.docTypeLabel} — ${filename}`;
  const addedBy = params.addedBy?.trim() || 'analyst@workspace';
  const nowIso = new Date().toISOString();

  // 1. Capture exact BEFORE snapshot (non-mutating)
  const beforeMoic = thesis.ventureReturns.expectedMoic;
  const beforeContributionMarginPct = thesis.unitEconomics.contributionMarginPct;
  const beforeUnknownCount = countThesisUnknowns(thesis);
  const beforeSkepticism = thesis.v5DevilsAdvocate?.overallSkepticismScore ?? 50;
  const beforeMandateFitScore = thesis.v5MandateAlignment?.overallFitScore ?? null;

  // 2. Extract structured quantitative metrics + qualitative findings & quotes
  const extraction = await extractPrimaryFactsWithLlmAndFallback({
    thesis,
    filename,
    textContent,
    docType,
    disableLiveLlm: params.disableLiveLlm,
  });

  const { metrics, keyFindings, quotes } = extraction;
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  // 3. Build structured qualitative & quantitative claims strictly tagged with epistemic class
  const claims: ExtractedQualitativeClaimV5[] = [];
  for (const finding of keyFindings) {
    const category: ExtractedQualitativeClaimV5['category'] =
      /\b(margin|cac|aov|acv|unit\s+econ|contribution)\b/i.test(finding)
        ? 'unit_economics'
        : /\b(tam|sam|som|cagr|market\s+size)\b/i.test(finding)
          ? 'market_sizing'
          : /\b(repeat|cohort|retention|churn)\b/i.test(finding)
            ? 'retention'
            : /\b(channel|distributor|quick\s+commerce|blinkit|zepto|offline)\b/i.test(finding)
              ? 'distribution'
              : /\b(valuation|post[- ]?money|multiple|exit)\b/i.test(finding)
                ? 'valuation'
                : /\b(risk|ban|recall|discount|loss|burn|challenge)\b/i.test(finding)
                  ? 'risk'
                  : 'unit_economics';
    claims.push({
      claim: finding,
      category,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
  }
  for (const q of quotes.slice(0, 4)) {
    claims.push({
      claim: `Direct quote (${sourceLabel}): "${q}"`,
      category: 'quote',
      quote: q,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
  }

  const extractedFacts: ExtractedPrimaryDocFactsV5 = {
    docType,
    docTypeLabel: epistemic.docTypeLabel,
    filename,
    sourceLabel,
    evidenceTag: epistemic.evidenceTag,
    epistemicClass: epistemic.epistemicClass,
    extractionMethod: extraction.extractionMethod,
    modelUsed: extraction.modelUsed,
    metrics,
    keyFindings,
    quotes,
    claims,
    rawCharCount: textContent.length,
    csvSummary: extraction.csvSummary,
  };

  // 4. Clone thesis cleanly (NEVER mutate input thesis or cached Reference Case!)
  const draft = structuredClone(thesis);
  const appliedVariables: AppliedVariableChangeV5[] = [];

  // 5. Apply valid extracted quantitative variables into deterministic model inputs
  const nextUeInput: UnitEconomicsInput = { ...draft.unitEconomics.input };
  const wasUnpopulatedUe =
    draft.unitEconomics.input.netOrderValue <= 0 &&
    draft.unitEconomics.input.grossMarginPct <= 0;

  if (metrics.netOrderValue !== undefined) {
    appliedVariables.push({
      variable: 'netOrderValue',
      label: 'Net Order Value (AOV / ACV)',
      section: 'unit_economics',
      before: draft.unitEconomics.input.netOrderValue > 0 ? draft.unitEconomics.input.netOrderValue : null,
      after: metrics.netOrderValue,
      unit: sym,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextUeInput.netOrderValue = metrics.netOrderValue;
  }

  if (metrics.grossMarginPct !== undefined) {
    appliedVariables.push({
      variable: 'grossMarginPct',
      label: 'Gross Margin (%)',
      section: 'unit_economics',
      before: draft.unitEconomics.input.grossMarginPct > 0 ? draft.unitEconomics.input.grossMarginPct : null,
      after: metrics.grossMarginPct,
      unit: '%',
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextUeInput.grossMarginPct = metrics.grossMarginPct;
  }

  if (metrics.paidCac !== undefined) {
    appliedVariables.push({
      variable: 'paidCac',
      label: 'Paid CAC',
      section: 'unit_economics',
      before: draft.unitEconomics.input.paidCac > 0 ? draft.unitEconomics.input.paidCac : null,
      after: metrics.paidCac,
      unit: sym,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextUeInput.paidCac = metrics.paidCac;
  }

  if (metrics.ordersPerCustomer12m !== undefined) {
    appliedVariables.push({
      variable: 'ordersPerCustomer12m',
      label: '12-Month Repeat Orders / Customer',
      section: 'unit_economics',
      before:
        draft.unitEconomics.input.ordersPerCustomer12m > 0
          ? draft.unitEconomics.input.ordersPerCustomer12m
          : null,
      after: metrics.ordersPerCustomer12m,
      unit: 'orders/yr',
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextUeInput.ordersPerCustomer12m = metrics.ordersPerCustomer12m;
  }

  if (metrics.organicSharePct !== undefined) {
    appliedVariables.push({
      variable: 'organicSharePct',
      label: 'Organic Acquisition Share (%)',
      section: 'unit_economics',
      before: draft.unitEconomics.input.organicSharePct,
      after: metrics.organicSharePct,
      unit: '%',
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextUeInput.organicSharePct = metrics.organicSharePct;
  }

  const anyUeApplied = appliedVariables.some((v) => v.section === 'unit_economics');
  if (anyUeApplied) {
    // Never fabricate grossMarginPct: 100 when COGS/gross margin is absent — leave UE uncomputed/unknown until supplied
    if (wasUnpopulatedUe && nextUeInput.ordersPerCustomer12m <= 0 && nextUeInput.netOrderValue > 0 && nextUeInput.grossMarginPct > 0) {
      nextUeInput.ordersPerCustomer12m = 1;
    }
    nextUeInput.assumptionDisclosure =
      nextUeInput.netOrderValue > 0 && nextUeInput.grossMarginPct <= 0
        ? `Ingested [${epistemic.evidenceTag}] ${epistemic.epistemicClass} partial unit inputs from "${sourceLabel}" (${filename}) on ${nowIso.slice(0, 10)}; grossMarginPct / COGS remains unknown (0%) so contribution margin is uncomputed until audited gross margin is provided.`
        : `Recalibrated with [${epistemic.evidenceTag}] ${epistemic.epistemicClass} inputs from "${sourceLabel}" (${filename}) on ${nowIso.slice(0, 10)}.`;
  }

  // Market Sizing updates
  const nextMsInput: MarketSizingInput = {
    ...draft.marketSizing.input,
    scenarios: draft.marketSizing.input.scenarios.map((s) => ({ ...s })) as MarketSizingInput['scenarios'],
  };

  if (metrics.baseMarketRetailValue !== undefined) {
    appliedVariables.push({
      variable: 'baseMarketRetailValue',
      label: 'Base Market Retail Size (TAM)',
      section: 'market_sizing',
      before:
        draft.marketSizing.input.baseMarketRetailValue > 0
          ? draft.marketSizing.input.baseMarketRetailValue
          : null,
      after: metrics.baseMarketRetailValue,
      unit: `${sym} ${unit}`,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextMsInput.baseMarketRetailValue = metrics.baseMarketRetailValue;
    nextMsInput.baseMarketSourceNote = `[${epistemic.evidenceTag}] Extracted from ${sourceLabel} (${filename}) on ${nowIso.slice(0, 10)}.`;
  }

  if (metrics.cagrPct !== undefined) {
    const prevBaseCagr = draft.marketSizing.input.scenarios[1].cagrPct;
    appliedVariables.push({
      variable: 'cagrPct',
      label: 'Market Growth CAGR (Base)',
      section: 'market_sizing',
      before: prevBaseCagr > 0 ? prevBaseCagr : null,
      after: metrics.cagrPct,
      unit: '%',
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextMsInput.scenarios[0].cagrPct = roundTo(Math.max(1, metrics.cagrPct - 2.5), 2);
    nextMsInput.scenarios[1].cagrPct = roundTo(metrics.cagrPct, 2);
    nextMsInput.scenarios[2].cagrPct = roundTo(Math.min(60, metrics.cagrPct + 2.5), 2);
  }

  if (metrics.revenueScale !== undefined) {
    const applyToTargetScale =
      Boolean(metrics.revenueScaleIsTarget) ||
      nextMsInput.targetBrandNetRevenue <= 0;
    if (applyToTargetScale) {
      appliedVariables.push({
        variable: 'revenueScale',
        label: 'Target Brand Net Revenue Scale',
        section: 'market_sizing',
        before:
          draft.marketSizing.input.targetBrandNetRevenue > 0
            ? draft.marketSizing.input.targetBrandNetRevenue
            : null,
        after: metrics.revenueScale,
        unit: `${sym} ${unit}`,
        evidenceTag: epistemic.evidenceTag,
        epistemicClass: epistemic.epistemicClass,
      });
      nextMsInput.targetBrandNetRevenue = metrics.revenueScale;
    } else {
      appliedVariables.push({
        variable: 'revenueScale',
        label: 'Observed Company Annual Revenue / ARR',
        section: 'company_evidence',
        before: null,
        after: metrics.revenueScale,
        unit: `${sym} ${unit}`,
        evidenceTag: epistemic.evidenceTag,
        epistemicClass: epistemic.epistemicClass,
      });
    }
  }

  // Venture Returns updates
  const nextVrInput: VentureReturnInput = {
    ...draft.ventureReturns.input,
    outcomes: draft.ventureReturns.input.outcomes.map((o) => ({ ...o })),
  };

  if (metrics.entryPostMoney !== undefined) {
    appliedVariables.push({
      variable: 'entryPostMoney',
      label: 'Entry Post-Money Valuation',
      section: 'venture_returns',
      before: draft.ventureReturns.input.entryPostMoney,
      after: metrics.entryPostMoney,
      unit: `${sym} ${unit}`,
      evidenceTag: epistemic.evidenceTag,
      epistemicClass: epistemic.epistemicClass,
    });
    nextVrInput.entryPostMoney = metrics.entryPostMoney;
  }

  // 6. Re-run ALL deterministic TypeScript financial & robustness engines
  const nextMarketSizing = computeMarketSizingModel(nextMsInput);
  const nextUnitEconomics = computeUnitEconomicsModel(nextUeInput);
  const nextVentureReturns = computeVentureReturnModel(nextVrInput);

  const nextRobustness = runRobustnessLaboratory({
    companies: draft.companies,
    baseCriteria: draft.rubric.criteria,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    marketSizing: nextMarketSizing,
    seed: draft.robustnessLab.seed,
    iterations: draft.robustnessLab.iterations,
  });

  // 7. Synchronize compiled V4 model (if present) and append Evidence Register + Primary Research Ledger
  const nextCompiledModel = updateCompiledModelWithIngestedVariables({
    existingBundle: draft.v4CompiledModel,
    appliedVariables,
    docType,
    sourceLabel,
    filename,
    epistemicClass: epistemic.epistemicClass,
    nextMarketSizing,
    nextUnitEconomics,
    nextVentureReturns,
    nowIso,
  });

  const docToken = crypto.randomBytes(3).toString('hex').toUpperCase();
  const metricSummaryText =
    appliedVariables.length > 0
      ? appliedVariables
          .map((v) => `${v.label}: ${v.after}${v.unit === '%' ? '%' : ` ${v.unit}`}`)
          .join(' | ')
      : 'Qualitative diligence claims ingested (no numeric financial overrides extracted).';

  const newPrimaryEntry: PrimaryResearchEntry = {
    id: `pr_doc_${docToken.toLowerCase()}`,
    addedAt: nowIso,
    addedBy,
    sourceType: epistemic.primaryResearchSourceType,
    title: `${sourceLabel} (${filename})`,
    summary:
      appliedVariables.length > 0
        ? `${metricSummaryText}.${keyFindings[0] ? ` Key finding: ${keyFindings[0]}` : ''}`
        : keyFindings.slice(0, 2).join(' ') || `Ingested primary document ${filename}.`,
    evidenceTag: epistemic.evidenceTag,
    affectedMetric:
      appliedVariables.map((v) => v.variable).join(', ') || 'qualitative_diligence',
    impactNote: `Strict epistemic tag [${epistemic.evidenceTag}] (${epistemic.epistemicClass}) applied via ${extraction.extractionMethod}; deterministic financial, mandate, and Devil's Advocate engines recalculated.`,
  };

  const newEvidenceItems: EvidenceRegisterItem[] = [];
  const docStatus: EvidenceRegisterItem['status'] =
    docType === 'financial_filing' ? 'user_verified' : 'active';

  newEvidenceItems.push({
    id: `EV-DOC-${docToken}-01`,
    claim: `[${epistemic.docTypeLabel}] ${sourceLabel}: ${metricSummaryText}`,
    tag: epistemic.evidenceTag,
    source: `${sourceLabel} (${filename})`,
    period: nowIso.slice(0, 10),
    reliability: docType === 'financial_filing' ? 92 : docType === 'survey_csv' ? 74 : 62,
    status: docStatus,
  });

  claims.slice(0, 5).forEach((cl, idx) => {
    newEvidenceItems.push({
      id: `EV-DOC-${docToken}-${String(idx + 2).padStart(2, '0')}`,
      claim: cl.claim,
      tag: epistemic.evidenceTag,
      source: `${sourceLabel} (${filename})`,
      period: nowIso.slice(0, 10),
      reliability: docType === 'financial_filing' ? 90 : docType === 'survey_csv' ? 72 : 60,
      status: docStatus,
    });
  });

  const nextPrimaryEntries = [newPrimaryEntry, ...draft.primaryResearchEntries];
  const nextEvidenceRegister = [...newEvidenceItems, ...draft.evidenceRegister];
  const nextOutstandingItems = filterAddressedOutstandingItems(
    draft.primaryResearchPlan.outstandingItems,
    docType,
    metrics
  );

  // Update Primary Research Scorecard dimension honestly
  const nextScorecard = draft.scorecard.map((s) => ({ ...s }));
  const primDim = nextScorecard.find((d) => d.dimension.toLowerCase().includes('primary'));
  if (primDim) {
    const bump = docType === 'financial_filing' ? 3 : docType === 'survey_csv' ? 2 : 1;
    primDim.currentScore = Math.min(9, Math.max(primDim.currentScore + bump, 2));
    primDim.note = `${nextPrimaryEntries.length} primary diligence artifact(s) ingested (latest: ${filename} [${epistemic.evidenceTag}]).`;
  }

  // 8. Re-evaluate Quantitative Mandate Alignment (V5) & Adversarial Devil's Advocate (V5)
  const vertical =
    draft.v5ResearchDepth?.vertical ??
    draft.v4ResearchPlan?.vertical ??
    classifyIndustryVerticalV4(draft.industry, draft.subSector);

  const ueComputable =
    nextUnitEconomics.input.netOrderValue > 0 && nextUnitEconomics.input.grossMarginPct > 0;
  const msComputable = nextMarketSizing.input.baseMarketRetailValue > 0;

  const nextMandateAlignment = evaluateMandateAlignmentV5({
    industry: draft.industry,
    geography: draft.geography,
    vertical,
    archetype: draft.businessModelArchetype,
    fundParameters: draft.rubric.fundParameters,
    rubric: draft.rubric,
    unitEconomics: ueComputable ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    companies: draft.companies,
  });

  const rawAssassination = await runThesisAssassination({
    industry: draft.industry,
    geography: draft.geography,
    researchMode: draft.researchMode ?? 'deep_research',
    priorConviction: draft.executiveSummary.convictionLevel,
    researchPlan: draft.v4ResearchPlan,
    compiledModel: nextCompiledModel,
    marketSizing: msComputable ? nextMarketSizing : null,
    unitEconomics: ueComputable ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    fundParameters: draft.rubric.fundParameters,
    retrievedSources: draft.v4ResearchExecution?.deduplication.canonicalItems ?? [],
    enableLiveCounterSearch: false,
    disableLiveLlm: true,
  });

  const nextDevilsAdvocate = buildDevilsAdvocateReviewV5({
    industry: draft.industry,
    geography: draft.geography,
    researchMode: draft.researchMode ?? 'deep_research',
    priorConviction: draft.executiveSummary.convictionLevel,
    researchPlan: draft.v4ResearchPlan,
    compiledModel: nextCompiledModel,
    marketSizing: msComputable ? nextMarketSizing : null,
    unitEconomics: ueComputable ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    fundParameters: draft.rubric.fundParameters,
    retrievedSources: draft.v4ResearchExecution?.deduplication.canonicalItems ?? [],
    assassination: rawAssassination,
    voiPlan: draft.v4InformationValue,
    companies: draft.companies,
    mandateAlignment: nextMandateAlignment,
  });

  // Apply canonical Mandate + Devil's Advocate Verdict Gate (NEVER bypass mandate exclusions/caps)
  const {
    effectiveVerdict: nextInvestabilityVerdict,
    effectiveAssassination: nextAssassination,
  } = applyMandateAndDevilsAdvocateVerdictGate({
    assassination: rawAssassination,
    mandateAlignment: nextMandateAlignment,
    devilsAdvocate: nextDevilsAdvocate,
  });

  // Refresh v5ResearchDepth epistemic accounting if present
  const nextResearchDepth = draft.v5ResearchDepth
    ? {
        ...draft.v5ResearchDepth,
        epistemicBreakdown: recomputeEpistemicBreakdown(
          nextEvidenceRegister,
          nextCompiledModel
        ),
      }
    : undefined;

  // 9. Assemble updated ThesisDocument
  const nextVersion = draft.version + 1;
  const baseSom = nextMarketSizing.scenarios[1].somBrandNetRevenue;

  const updatedThesis: ThesisDocument = {
    ...draft,
    version: nextVersion,
    updatedAt: nowIso,
    investabilityVerdict: nextInvestabilityVerdict,
    marketSizing: nextMarketSizing,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    robustnessLab: nextRobustness,
    primaryResearchEntries: nextPrimaryEntries,
    evidenceRegister: nextEvidenceRegister,
    scorecard: nextScorecard,
    primaryResearchPlan: {
      ...draft.primaryResearchPlan,
      outstandingItems: nextOutstandingItems,
    },
    consumerEvidence: {
      ...draft.consumerEvidence,
      primaryResearchStatusBanner: `PRIMARY DILIGENCE ACTIVE: ${nextPrimaryEntries.length} document(s) ingested (latest: "${sourceLabel}" [${epistemic.evidenceTag}]) — live models recalculated in v${nextVersion}.`,
    },
    executiveSummary: {
      ...draft.executiveSummary,
      convictionLevel: nextAssassination.revisedConviction || draft.executiveSummary.convictionLevel,
      headlineMetricSummary: [
        {
          label: `${nextMarketSizing.input.horizonYear} Base Leader SOM`,
          value:
            msComputable
              ? `${sym}${baseSom.toLocaleString()} ${unit}`
              : 'UNKNOWN',
          tag: msComputable ? epistemic.evidenceTag : 'U',
        },
        {
          label: `Share of SAM for ${sym}${nextMarketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit}`,
          value:
            msComputable
              ? `${nextMarketSizing.scenarios[1].shareSamLikeForLikePct}% (Base LFL)`
              : 'UNKNOWN',
          tag: msComputable ? 'I' : 'U',
        },
        {
          label: 'Pre-Marketing Contribution',
          value:
            ueComputable
              ? `${nextUnitEconomics.contributionMarginPct}% (${sym}${nextUnitEconomics.contributionBeforeMarketing.toFixed(0)})`
              : 'UNKNOWN',
          tag: ueComputable
            ? anyUeApplied
              ? epistemic.evidenceTag
              : draft.executiveSummary.headlineMetricSummary[2]?.tag ?? 'A'
            : 'U',
        },
        {
          label: `Weighted MOIC @ ${sym}${nextVentureReturns.input.entryPostMoney} ${unit}`,
          value: `${nextVentureReturns.expectedMoic.toFixed(2)}x`,
          tag: metrics.entryPostMoney !== undefined ? epistemic.evidenceTag : 'A',
        },
      ],
    },
    v4CompiledModel: nextCompiledModel,
    v4Assassination: nextAssassination,
    v5ResearchDepth: nextResearchDepth,
    v5MandateAlignment: nextMandateAlignment,
    v5DevilsAdvocate: nextDevilsAdvocate,
  };

  // 10. Capture exact AFTER snapshot & compute Before/After Diff
  const afterMoic = updatedThesis.ventureReturns.expectedMoic;
  const afterContributionMarginPct = updatedThesis.unitEconomics.contributionMarginPct;
  const afterUnknownCount = countThesisUnknowns(updatedThesis);
  const afterSkepticism = nextDevilsAdvocate.overallSkepticismScore;
  const afterMandateFitScore = nextMandateAlignment.overallFitScore;

  const deltaMoic = roundTo(afterMoic - beforeMoic, 2);
  const deltaContributionMarginPct = roundTo(
    afterContributionMarginPct - beforeContributionMarginPct,
    1
  );
  const deltaUnknownCount = afterUnknownCount - beforeUnknownCount;
  const deltaSkepticism = afterSkepticism - beforeSkepticism;

  const fmtSigned = (n: number, suffix = '') =>
    `${n > 0 ? '+' : ''}${n}${suffix}`;

  const summaryParts = [
    `Ingested ${epistemic.docTypeLabel} "${filename}" [${epistemic.evidenceTag} · ${epistemic.epistemicClass}]`,
    appliedVariables.length > 0
      ? `Applied ${appliedVariables.length} quantitative variable(s) (${appliedVariables.map((v) => v.variable).join(', ')})`
      : `Added ${newEvidenceItems.length} qualitative evidence claim(s)`,
    `MOIC ${beforeMoic.toFixed(2)}x -> ${afterMoic.toFixed(2)}x (${fmtSigned(deltaMoic, 'x')})`,
    `CM ${beforeContributionMarginPct}% -> ${afterContributionMarginPct}% (${fmtSigned(deltaContributionMarginPct, ' pts')})`,
    `Unknowns ${beforeUnknownCount} -> ${afterUnknownCount} (${fmtSigned(deltaUnknownCount)})`,
    `Devil's Advocate Skepticism ${beforeSkepticism} -> ${afterSkepticism}/100 (${fmtSigned(deltaSkepticism)})`,
  ];
  const diffSummary = summaryParts.join(' | ');

  updatedThesis.versionHistory = [
    ...draft.versionHistory,
    {
      version: nextVersion,
      updatedAt: nowIso,
      updatedBy: addedBy,
      changeReason: `Primary diligence ingestion: ${sourceLabel} (${filename}) [${epistemic.evidenceTag}]`,
      topRankedCompanies: updatedThesis.companies.slice(0, 5).map((c) => c.companyName),
      expectedMoic: afterMoic,
      somBaseRevenue: baseSom,
      diffSummary,
    },
  ];
  updatedThesis.analystIcPrepPack = buildAnalystIcPrepPack(updatedThesis);
  updatedThesis.v5QualityAudit = evaluateResearchQualityGateV5(updatedThesis);

  const beforeAfterDiff: PrimaryDocBeforeAfterDiffV5 = {
    beforeMoic,
    afterMoic,
    deltaMoic,
    beforeContributionMarginPct,
    afterContributionMarginPct,
    deltaContributionMarginPct,
    beforeUnknownCount,
    afterUnknownCount,
    deltaUnknownCount,
    beforeSkepticism,
    afterSkepticism,
    deltaSkepticism,
    beforeMandateFitScore,
    afterMandateFitScore,
    appliedVariables,
    evidenceTagApplied: epistemic.evidenceTag,
    epistemicClassApplied: epistemic.epistemicClass,
    summary: diffSummary,
  };

  return {
    extractedFacts,
    beforeAfterDiff,
    updatedThesis,
  };
}
