// ThesisRadar V5 — Feature #9: AI-Assisted Valuation & Exit Comps Triangulation Engine
//
// Core Guarantees:
//  1. Queries SEC EDGAR + Exa + Tavily in parallel when live network is enabled.
//  2. Uses Google AI Studio (callGeminiDirect, tier: 'fast', JSON mode) PRIMARY with
//     Google-only OpenRouter (callGoogleViaOpenRouter) SECONDARY fallback, and a clean
//     deterministic regex extractor fallback when offline or unkeyed. NEVER OpenAI/Anthropic.
//  3. ZERO FABRICATION: Every exit comparable MUST resolve to an actual retrieved sourceUrl
//     and sourceTitle (from SEC EDGAR, Exa, Tavily, or existing retrieved sources) AND its
//     multiple must be grounded in that source's text — hallucinated comps are stripped.
//  4. suggestedBaseMultiple (median) & suggestedBullMultiple (75th pct) are computed strictly
//     in deterministic TypeScript when >= 2 verified comps exist, else null.

import crypto from 'node:crypto';
import {
  callGeminiDirect,
  isGeminiDirectConfigured,
  VERIFIED_GEMINI_DIRECT_MODELS,
} from '../platform/geminiDirect';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import { computeVentureReturnModel } from './financialLab';
import {
  deduplicateSyndicatedSources,
  queryLicensedProviderIfConfigured,
  searchSecEdgar,
} from './sourceRouterV4';
import type {
  BusinessModelArchetype,
  CurrencyCode,
  EvidenceRegisterItem,
  EvidenceTag,
  ThesisDocument,
} from './v3Types';
import type { RetrievedSourceItemV4 } from './v4Types';

export type ExitMultipleMetricTypeV5 =
  | 'EV/Revenue'
  | 'EV/EBITDA'
  | 'P/S'
  | 'M&A Acquisition Multiple';

export interface VerifiedExitComparableV5 {
  id: string;
  companyOrDeal: string;
  dealType: 'public_peer' | 'ma_transaction' | 'ipo_benchmark';
  multipleType: ExitMultipleMetricTypeV5;
  multipleValue: number;
  figureDisplay: string;
  dealValueNote?: string;
  period: string;
  sourceUrl: string;
  sourceTitle: string;
  sourcePublisher: string;
  evidenceClass: string;
  tag: EvidenceTag;
  adjustment: string;
}

export interface ExitCompsSourceLogV5 {
  provider: string;
  status: string;
  itemsRetrieved: number;
  note: string;
}

export interface ExitCompsTriangulationParamsV5 {
  industry: string;
  geography: string;
  archetype: BusinessModelArchetype;
  currency: CurrencyCode;
  existingSources?: RetrievedSourceItemV4[];
  disableLiveNetwork?: boolean;
  disableLiveLlm?: boolean;
  timeoutMs?: number;
  onUsage?: (usage: {
    provider: 'gemini_direct' | 'openrouter_google';
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  }) => void;
}

export interface ExitCompsTriangulationResultV5 {
  executedAt: string;
  industry: string;
  geography: string;
  archetype: BusinessModelArchetype;
  currency: CurrencyCode;
  sourcesQueried: ExitCompsSourceLogV5[];
  totalCandidateSources: number;
  extractionMode: 'gemini_direct' | 'openrouter_google' | 'deterministic_regex' | 'no_sources';
  modelUsed: string;
  comparables: VerifiedExitComparableV5[];
  legacyExitComparables: ThesisDocument['exitComparables'];
  suggestedBaseMultiple: number | null;
  suggestedBullMultiple: number | null;
  suggestedMultipleBasis: 'EV/Revenue' | 'EV/EBITDA' | 'Mixed' | null;
  methodologyNote: string;
  hallucinatedCompsStrippedCount: number;
}

/* -------------------------------------------------------------------------- */
/* Helpers: URL Normalization, Percentiles, JSON Extraction & Verification    */
/* -------------------------------------------------------------------------- */

function isValidHttpUrl(raw?: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeUrlKey(raw: string): string {
  try {
    const parsed = new URL(raw.trim());
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

function roundTo2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Deterministic linear-interpolation percentile (p in [0, 1]). */
export function computePercentileDeterministic(values: number[], p: number): number | null {
  const clean = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (clean.length === 0) return null;
  if (clean.length === 1) return roundTo2(clean[0]);
  const clampedP = Math.max(0, Math.min(1, p));
  const idx = (clean.length - 1) * clampedP;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return roundTo2(clean[lo]);
  const weight = idx - lo;
  return roundTo2(clean[lo] * (1 - weight) + clean[hi] * weight);
}

function extractBalancedJson(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1].trim() : trimmed;
  const start = body.indexOf('{');
  if (start === -1) return body;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i += 1) {
    const ch = body[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  return body.slice(start);
}

function normalizeMultipleType(raw: unknown): ExitMultipleMetricTypeV5 | null {
  const s = String(raw || '').toLowerCase().trim();
  if (!s) return null;
  if (/ebitda/.test(s)) return 'EV/EBITDA';
  if (/p\s*\/\s*s|price[- ]?to[- ]?sales/.test(s)) return 'P/S';
  if (/ev\s*\/\s*(rev|revenue|sales|arr)|revenue\s*multiple|arr\s*multiple|sales\s*multiple/.test(s)) {
    return 'EV/Revenue';
  }
  if (/m&a|acqui|deal|exit|takeover|buyout/.test(s)) return 'M&A Acquisition Multiple';
  return null;
}

function isMultipleWithinBounds(val: number, metricType: ExitMultipleMetricTypeV5): boolean {
  if (!Number.isFinite(val)) return false;
  if (metricType === 'EV/EBITDA') return val >= 1.0 && val <= 90;
  return val >= 0.2 && val <= 50;
}

/**
 * Strict anti-hallucination check: verifies that `multipleValue` is explicitly present
 * in the matched source text (either verbatim or within an explicit `a.ax - b.bx` range).
 */
function isMultipleGroundedInSourceText(multipleValue: number, sourceText: string): boolean {
  const text = sourceText.replace(/,/g, '');
  const rounded1 = multipleValue.toFixed(1);
  const rounded2 = multipleValue.toFixed(2);
  const exactInt = Math.abs(multipleValue - Math.round(multipleValue)) < 0.001
    ? String(Math.round(multipleValue))
    : null;

  const candidates = Array.from(
    new Set([
      String(multipleValue),
      rounded1,
      rounded2,
      rounded1.replace(/\.0$/, ''),
      rounded2.replace(/0+$/, '').replace(/\.$/, ''),
      ...(exactInt ? [exactInt] : []),
    ])
  ).filter(Boolean);

  for (const numStr of candidates) {
    const escaped = numStr.replace(/\./g, '\\.');
    const pat = new RegExp(`(?:^|[^\\d.])${escaped}(?:\\s*x|\\b)`, 'i');
    if (pat.test(text)) return true;
  }

  // Also allow exact midpoint of an explicit multiple range like "3.5x–4.5x" or "4x to 6x"
  const rangeRegex = /(\d+(?:\.\d+)?)\s*x?\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*x/gi;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(text)) !== null) {
    const lo = Number(match[1]);
    const hi = Number(match[2]);
    if (Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi) {
      if (multipleValue >= lo - 0.05 && multipleValue <= hi + 0.05) {
        return true;
      }
    }
  }

  return false;
}

function sourceToEvidenceTag(src: RetrievedSourceItemV4): EvidenceTag {
  if (
    src.category === 'regulatory_filings' ||
    src.epistemicClass === 'independently_verified_fact' ||
    src.epistemicClass === 'primary_source_statement'
  ) {
    return 'V';
  }
  if (
    src.epistemicClass === 'company_reported_information' ||
    src.epistemicClass === 'founder_reported_information'
  ) {
    return 'F';
  }
  return 'S';
}

function sourceToEvidenceClassLabel(src: RetrievedSourceItemV4): string {
  if (src.category === 'regulatory_filings') {
    return 'Statutory filing (SEC EDGAR / Verified)';
  }
  if (src.epistemicClass === 'primary_source_statement') {
    return 'Primary disclosure';
  }
  return `Retrieved market source (${src.adapterKey})`;
}

function defaultAdjustmentGuidance(
  archetype: BusinessModelArchetype,
  multipleType: ExitMultipleMetricTypeV5,
  dealType: VerifiedExitComparableV5['dealType']
): string {
  const liquidityHaircut =
    dealType === 'public_peer'
      ? 'Apply a 20–35% private-company illiquidity & scale discount relative to listed peers.'
      : 'Verify gross-to-net revenue basis and control premium before underwriting private exits.';
  if (multipleType === 'EV/EBITDA') {
    return `${liquidityHaircut} EBITDA multiple — requires audited steady-state EBITDA margin to translate to EV/Revenue.`;
  }
  if (archetype === 'b2b_saas') {
    return `${liquidityHaircut} Adjust for Rule-of-40, net retention (NRR), and true software GM net of cloud/AI inference COGS.`;
  }
  return `${liquidityHaircut} Anchor on profitable, high-repeat net revenue rather than subsidized GMV.`;
}

function makeCompId(companyOrDeal: string, multipleType: string, val: number, url: string): string {
  const h = crypto
    .createHash('sha256')
    .update(`${companyOrDeal.toLowerCase()}|${multipleType}|${val.toFixed(2)}|${url}`)
    .digest('hex')
    .slice(0, 10);
  return `comp_${h}`;
}

function dedupeComparables(comps: VerifiedExitComparableV5[]): VerifiedExitComparableV5[] {
  const seen = new Set<string>();
  const out: VerifiedExitComparableV5[] = [];
  for (const c of comps) {
    const key = `${c.companyOrDeal.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${c.multipleType}|${c.multipleValue.toFixed(1)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

function isRevenueMultipleType(t: ExitMultipleMetricTypeV5): boolean {
  return t === 'EV/Revenue' || t === 'P/S' || t === 'M&A Acquisition Multiple';
}

/* -------------------------------------------------------------------------- */
/* Deterministic Regex Comparable Extractor (Offline / Unkeyed Fallback)      */
/* -------------------------------------------------------------------------- */

function inferEntityNameNearMatch(
  text: string,
  matchIndex: number,
  fallbackTitle: string
): string {
  const windowStart = Math.max(0, matchIndex - 110);
  const prefix = text.slice(windowStart, matchIndex);
  // Look for a capitalized company/brand phrase immediately preceding valuation verbs
  const entityMatch = prefix.match(
    /([A-Z][A-Za-z0-9&'.-]*(?:\s+[A-Z][A-Za-z0-9&'.-]*){0,3})\s+(?:trades?|trading|valued|acquired|bought|sold|exited|priced|commands?|multiple|at|for)\b[^.;]{0,35}$/
  );
  if (entityMatch && entityMatch[1]) {
    const candidate = entityMatch[1].trim();
    if (
      candidate.length >= 2 &&
      candidate.length <= 60 &&
      !/^(The|This|That|These|In|On|At|For|With|From|While|However|Public|Private|Market|Sector|Industry|Global|Indian|Average|Median)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }
  return fallbackTitle.replace(/\s+[|–—-]\s+.*$/, '').trim().slice(0, 72) || 'Cited Peer';
}

function extractDealValueNearMatch(text: string, matchIndex: number): string | undefined {
  const windowStart = Math.max(0, matchIndex - 100);
  const windowEnd = Math.min(text.length, matchIndex + 100);
  const slice = text.slice(windowStart, windowEnd);
  const m = slice.match(/(?:\$|₹|USD\s*|INR\s*)\s*[\d,]+(?:\.\d+)?\s*(?:billion|million|crore|cr|bn|mn|b\b|m\b)/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : undefined;
}

export function extractExitCompsDeterministically(
  sources: RetrievedSourceItemV4[],
  archetype: BusinessModelArchetype
): VerifiedExitComparableV5[] {
  const found: VerifiedExitComparableV5[] = [];

  const patterns: Array<{
    regex: RegExp;
    multipleType: ExitMultipleMetricTypeV5;
    dealTypeHint?: VerifiedExitComparableV5['dealType'];
  }> = [
    {
      regex: /(\d+(?:\.\d+)?)\s*x\s*(?:ev\s*\/\s*(?:rev(?:enue)?|sales|arr|ntm\s+rev(?:enue)?|ltm\s+rev(?:enue)?)|enterprise\s+value\s*(?:to|\/)\s*(?:rev(?:enue)?|sales)|rev(?:enue)?|arr|sales)\b/gi,
      multipleType: 'EV/Revenue',
    },
    {
      regex: /(?:ev\s*\/\s*(?:rev(?:enue)?|sales|arr)|enterprise\s+value\s*(?:to|\/)\s*(?:rev(?:enue)?|sales))\s*(?:multiple\s*)?(?:of|at|:|=|~|around|near)?\s*(\d+(?:\.\d+)?)\s*x\b/gi,
      multipleType: 'EV/Revenue',
    },
    {
      regex: /(\d+(?:\.\d+)?)\s*x\s*(?:ev\s*\/\s*ebitda|ebitda)\b/gi,
      multipleType: 'EV/EBITDA',
    },
    {
      regex: /(?:ev\s*\/\s*ebitda)\s*(?:multiple\s*)?(?:of|at|:|=|~|around|near)?\s*(\d+(?:\.\d+)?)\s*x\b/gi,
      multipleType: 'EV/EBITDA',
    },
    {
      regex: /(\d+(?:\.\d+)?)\s*x\s*(?:p\s*\/\s*s|price[- ]to[- ]sales)\b/gi,
      multipleType: 'P/S',
      dealTypeHint: 'public_peer',
    },
    {
      regex: /(?:p\s*\/\s*s|price[- ]to[- ]sales)\s*(?:ratio|multiple)?\s*(?:of|at|:|=|~)?\s*(\d+(?:\.\d+)?)\s*x\b/gi,
      multipleType: 'P/S',
      dealTypeHint: 'public_peer',
    },
    {
      regex: /(?:acquired|acquisition|bought|takeover|exit(?:ed)?|buyout)[^.;]{0,55}?(?:at|for)\s*(\d+(?:\.\d+)?)\s*x(?:\s+(?:trailing|forward|annual|net|ltm|ntm))?(?:\s+(?:rev(?:enue)?|sales|arr))?\b/gi,
      multipleType: 'M&A Acquisition Multiple',
      dealTypeHint: 'ma_transaction',
    },
  ];

  for (const src of sources) {
    if (!isValidHttpUrl(src.url) || src.isSyndicatedCopy) continue;
    const text = `${src.title}. ${src.excerpt}`;
    let perSourceCount = 0;

    for (const pat of patterns) {
      pat.regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.regex.exec(text)) !== null) {
        if (perSourceCount >= 3) break;
        const val = Number(match[1]);
        if (!isMultipleWithinBounds(val, pat.multipleType)) continue;
        // Skip if this looks like an EBITDA match accidentally caught by generic M&A pattern
        const trailing = text.slice(match.index, Math.min(text.length, match.index + match[0].length + 18));
        if (pat.multipleType === 'M&A Acquisition Multiple' && /ebitda/i.test(trailing)) {
          continue;
        }
        const surrounding = text.slice(Math.max(0, match.index - 80), Math.min(text.length, match.index + 80));
        const dealType: VerifiedExitComparableV5['dealType'] =
          pat.dealTypeHint ??
          (/\b(acquir|merger|m&a|bought|takeover|buyout|exit)\b/i.test(surrounding)
            ? 'ma_transaction'
            : /\b(ipo|drhp|listing|public\s+offering)\b/i.test(surrounding)
              ? 'ipo_benchmark'
              : 'public_peer');
        const companyOrDeal = inferEntityNameNearMatch(text, match.index, src.title);
        const dealValueNote = extractDealValueNearMatch(text, match.index);
        const multipleValue = roundTo2(val);
        found.push({
          id: makeCompId(companyOrDeal, pat.multipleType, multipleValue, src.url),
          companyOrDeal,
          dealType,
          multipleType: pat.multipleType,
          multipleValue,
          figureDisplay: `${multipleValue}x ${pat.multipleType}`,
          dealValueNote,
          period: src.publishedDate?.slice(0, 10) || new Date().toISOString().slice(0, 10),
          sourceUrl: src.url,
          sourceTitle: src.title,
          sourcePublisher: src.publisher,
          evidenceClass: sourceToEvidenceClassLabel(src),
          tag: sourceToEvidenceTag(src),
          adjustment: defaultAdjustmentGuidance(archetype, pat.multipleType, dealType),
        });
        perSourceCount += 1;
      }
    }
  }

  return dedupeComparables(found).slice(0, 12);
}

/* -------------------------------------------------------------------------- */
/* Live Google Gemini (Primary) + OpenRouter (Secondary) Comp Extractor       */
/* -------------------------------------------------------------------------- */

function rankSourcesForValuationRelevance(sources: RetrievedSourceItemV4[]): RetrievedSourceItemV4[] {
  const score = (s: RetrievedSourceItemV4): number => {
    const hay = `${s.title} ${s.excerpt}`;
    let pts = 0;
    if (/\d+(?:\.\d+)?\s*x\b/i.test(hay)) pts += 40;
    if (/\b(ev\s*\/\s*rev|ev\s*\/\s*ebitda|p\s*\/\s*s|multiple|valuation)\b/i.test(hay)) pts += 30;
    if (/\b(acquir|acquisition|m&a|merger|exit|ipo|peer|comparable)\b/i.test(hay)) pts += 20;
    if (s.category === 'regulatory_filings') pts += 12;
    pts += Math.round(s.reliabilityScore / 10);
    return pts;
  };
  return [...sources].sort((a, b) => score(b) - score(a));
}

async function extractExitCompsWithGoogleLlm(params: {
  industry: string;
  geography: string;
  archetype: BusinessModelArchetype;
  sources: RetrievedSourceItemV4[];
  timeoutMs: number;
  onUsage?: ExitCompsTriangulationParamsV5['onUsage'];
}): Promise<{
  ok: boolean;
  mode: 'gemini_direct' | 'openrouter_google' | 'none';
  modelUsed: string;
  comparables: VerifiedExitComparableV5[];
  hallucinatedStripped: number;
}> {
  const ranked = rankSourcesForValuationRelevance(params.sources).slice(0, 12);
  if (ranked.length === 0) {
    return { ok: false, mode: 'none', modelUsed: 'none', comparables: [], hallucinatedStripped: 0 };
  }

  const byNormalizedUrl = new Map<string, RetrievedSourceItemV4>();
  for (const s of params.sources) {
    byNormalizedUrl.set(normalizeUrlKey(s.url), s);
  }

  const sourceBlock = ranked
    .map(
      (s, i) =>
        `[${i + 1}] URL: ${s.url}\nTitle: ${s.title}\nPublisher: ${s.publisher} (${s.publishedDate})\nExcerpt: ${s.excerpt.slice(0, 650)}`
    )
    .join('\n\n');

  const systemPrompt = [
    'You are an institutional VC valuation analyst extracting ONLY verifiable exit & public peer multiples from retrieved sources.',
    'STRICT ZERO-FABRICATION RULES:',
    '1. Extract ONLY valuation multiples (EV/Revenue, EV/EBITDA, P/S, or M&A Acquisition Multiple) EXPLICITLY stated in the provided source excerpts.',
    '2. NEVER invent, guess, or recall multiples from memory that are not written in the excerpts below.',
    '3. Every item MUST include the exact verbatim sourceUrl copied from one of the numbered sources below.',
    '4. If zero explicit multiples appear in the excerpts, return {"comparables": []}.',
    'Return ONLY valid compact JSON: {"comparables": [{"companyOrDeal": string, "dealType": "public_peer"|"ma_transaction"|"ipo_benchmark", "multipleType": "EV/Revenue"|"EV/EBITDA"|"P/S"|"M&A Acquisition Multiple", "multipleValue": number, "dealValueNote": string|null, "sourceIndex": number, "sourceUrl": string, "adjustment": string}]}',
  ].join('\n');

  const userPrompt = `Sector: ${params.industry} (${params.geography}, archetype: ${params.archetype}).\nExtract strictly verifiable valuation/exit multiples from ONLY these retrieved sources:\n\n${sourceBlock}`;

  let rawText: string | undefined;
  let mode: 'gemini_direct' | 'openrouter_google' | 'none' = 'none';
  let modelUsed = 'deterministic-regex-v5';

  // Primary: Google AI Studio Direct (fast tier)
  if (isGeminiDirectConfigured()) {
    const direct = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.fast,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.05,
      maxTokens: 1100,
      jsonMode: true,
      timeoutMs: Math.min(10_000, params.timeoutMs),
    });
    if (direct.ok && direct.text) {
      rawText = direct.text;
      mode = 'gemini_direct';
      modelUsed = direct.modelUsed;
      if (params.onUsage && direct.usage) {
        params.onUsage({
          provider: 'gemini_direct',
          modelUsed: direct.modelUsed,
          promptTokens: direct.usage.promptTokens,
          completionTokens: direct.usage.completionTokens,
        });
      }
    }
  }

  // Secondary fallback: Google-Only OpenRouter (fast tier)
  if (!rawText && isOpenRouterConfigured()) {
    const orCall = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.05,
      maxTokens: 1100,
      jsonMode: true,
      timeoutMs: Math.min(9_000, params.timeoutMs),
    });
    if (orCall.ok && orCall.text) {
      rawText = orCall.text;
      mode = 'openrouter_google';
      modelUsed = orCall.modelUsed;
      if (params.onUsage && orCall.usage) {
        params.onUsage({
          provider: 'openrouter_google',
          modelUsed: orCall.modelUsed,
          promptTokens: orCall.usage.promptTokens,
          completionTokens: orCall.usage.completionTokens,
        });
      }
    }
  }

  if (!rawText) {
    return { ok: false, mode: 'none', modelUsed, comparables: [], hallucinatedStripped: 0 };
  }

  let parsed: { comparables?: unknown[] };
  try {
    parsed = JSON.parse(extractBalancedJson(rawText)) as { comparables?: unknown[] };
  } catch {
    return { ok: false, mode, modelUsed, comparables: [], hallucinatedStripped: 0 };
  }

  if (!parsed || !Array.isArray(parsed.comparables)) {
    return { ok: false, mode, modelUsed, comparables: [], hallucinatedStripped: 0 };
  }

  const verified: VerifiedExitComparableV5[] = [];
  let hallucinatedStripped = 0;

  for (const rawItem of parsed.comparables) {
    if (!rawItem || typeof rawItem !== 'object') {
      hallucinatedStripped += 1;
      continue;
    }
    const item = rawItem as Record<string, unknown>;
    const multipleType = normalizeMultipleType(item.multipleType);
    const rawVal = Number(item.multipleValue);
    if (!multipleType || !isMultipleWithinBounds(rawVal, multipleType)) {
      hallucinatedStripped += 1;
      continue;
    }

    // Strict citation-URL verification against actually retrieved sources!
    const claimedUrl = typeof item.sourceUrl === 'string' ? item.sourceUrl.trim() : '';
    let matchedSource: RetrievedSourceItemV4 | undefined;
    if (claimedUrl && isValidHttpUrl(claimedUrl)) {
      matchedSource = byNormalizedUrl.get(normalizeUrlKey(claimedUrl));
    }
    // If LLM omitted sourceUrl (not invented a wrong one), allow exact 1-based sourceIndex lookup
    if (!matchedSource && !claimedUrl && typeof item.sourceIndex === 'number') {
      const idx = Math.round(item.sourceIndex) - 1;
      if (idx >= 0 && idx < ranked.length) {
        matchedSource = ranked[idx];
      }
    }

    if (!matchedSource || !isValidHttpUrl(matchedSource.url)) {
      hallucinatedStripped += 1;
      continue;
    }

    // Strict numeric grounding check against the matched source's actual retrieved text!
    const multipleValue = roundTo2(rawVal);
    if (!isMultipleGroundedInSourceText(multipleValue, `${matchedSource.title} ${matchedSource.excerpt}`)) {
      hallucinatedStripped += 1;
      continue;
    }

    const rawDealType = String(item.dealType || '').toLowerCase();
    const dealType: VerifiedExitComparableV5['dealType'] =
      rawDealType === 'ma_transaction' || rawDealType === 'ipo_benchmark' || rawDealType === 'public_peer'
        ? (rawDealType as VerifiedExitComparableV5['dealType'])
        : multipleType === 'M&A Acquisition Multiple'
          ? 'ma_transaction'
          : 'public_peer';

    const companyOrDeal =
      typeof item.companyOrDeal === 'string' && item.companyOrDeal.trim().length >= 2
        ? item.companyOrDeal.trim().slice(0, 90)
        : matchedSource.title.slice(0, 72);

    const dealValueNote =
      typeof item.dealValueNote === 'string' && item.dealValueNote.trim().length > 0
        ? item.dealValueNote.trim().slice(0, 80)
        : undefined;

    const adjustment =
      typeof item.adjustment === 'string' && item.adjustment.trim().length >= 15
        ? item.adjustment.trim().slice(0, 260)
        : defaultAdjustmentGuidance(params.archetype, multipleType, dealType);

    verified.push({
      id: makeCompId(companyOrDeal, multipleType, multipleValue, matchedSource.url),
      companyOrDeal,
      dealType,
      multipleType,
      multipleValue,
      figureDisplay: `${multipleValue}x ${multipleType}`,
      dealValueNote,
      period: matchedSource.publishedDate?.slice(0, 10) || new Date().toISOString().slice(0, 10),
      sourceUrl: matchedSource.url,
      sourceTitle: matchedSource.title,
      sourcePublisher: matchedSource.publisher,
      evidenceClass: sourceToEvidenceClassLabel(matchedSource),
      tag: sourceToEvidenceTag(matchedSource),
      adjustment,
    });
  }

  return {
    ok: true,
    mode,
    modelUsed,
    comparables: dedupeComparables(verified).slice(0, 12),
    hallucinatedStripped,
  };
}

/* -------------------------------------------------------------------------- */
/* Main Exported Triangulation Engine: triangulateExitCompsV5                 */
/* -------------------------------------------------------------------------- */

export async function triangulateExitCompsV5(
  params: ExitCompsTriangulationParamsV5
): Promise<ExitCompsTriangulationResultV5> {
  const executedAt = new Date().toISOString();
  const industry = params.industry.trim();
  const geography = params.geography.trim() || 'Global';
  const timeoutMs = Math.max(2_000, Math.min(15_000, params.timeoutMs ?? 8_000));
  const sourcesQueried: ExitCompsSourceLogV5[] = [];
  const rawSources: RetrievedSourceItemV4[] = [];

  // Seed with any already-retrieved canonical sources carrying real http(s) URLs
  for (const s of params.existingSources ?? []) {
    if (isValidHttpUrl(s.url)) {
      rawSources.push(s);
    }
  }
  if (rawSources.length > 0) {
    sourcesQueried.push({
      provider: 'existing_thesis_sources',
      status: 'ok',
      itemsRetrieved: rawSources.length,
      note: `Included ${rawSources.length} previously retrieved canonical source(s).`,
    });
  }

  // Parallel live retrieval across SEC EDGAR, Exa, and Tavily when live network is enabled
  if (params.disableLiveNetwork !== true) {
    const exaQuery = `${industry} ${geography} public peers EV/Revenue EV/EBITDA valuation multiples M&A exit acquisition`;
    const tavilyQuery = `${industry} ${geography} M&A acquisition exit valuation multiple EV/Revenue EV/EBITDA public comparables`;
    const netTimeout = Math.min(timeoutMs, 7_500);

    const [secSettled, exaSettled, tavilySettled] = await Promise.allSettled([
      searchSecEdgar(industry, { limit: 4, timeoutMs: netTimeout }),
      queryLicensedProviderIfConfigured('exa', exaQuery, { limit: 6, timeoutMs: netTimeout }),
      queryLicensedProviderIfConfigured('tavily', tavilyQuery, { limit: 5, timeoutMs: netTimeout }),
    ]);

    const recordSettled = (
      provider: string,
      settled: PromiseSettledResult<{ items: RetrievedSourceItemV4[]; status: string; note: string }>
    ) => {
      if (settled.status === 'fulfilled') {
        const valid = settled.value.items.filter((i) => isValidHttpUrl(i.url));
        rawSources.push(...valid);
        sourcesQueried.push({
          provider,
          status: settled.value.status,
          itemsRetrieved: valid.length,
          note: settled.value.note,
        });
      } else {
        sourcesQueried.push({
          provider,
          status: 'degraded',
          itemsRetrieved: 0,
          note: `${provider} error: ${settled.reason instanceof Error ? settled.reason.message : String(settled.reason)}`,
        });
      }
    };

    recordSettled('sec_edgar', secSettled);
    recordSettled('exa', exaSettled);
    recordSettled('tavily', tavilySettled);
  } else {
    sourcesQueried.push({
      provider: 'live_network',
      status: 'offline_disabled',
      itemsRetrieved: 0,
      note: 'Live external retrieval disabled (disableLiveNetwork=true); evaluated supplied sources only.',
    });
  }

  const dedup = deduplicateSyndicatedSources(rawSources);
  const candidateSources = dedup.canonicalItems.filter((s) => isValidHttpUrl(s.url));

  let comparables: VerifiedExitComparableV5[] = [];
  let extractionMode: ExitCompsTriangulationResultV5['extractionMode'] = 'no_sources';
  let modelUsed = 'deterministic-regex-v5';
  let hallucinatedCompsStrippedCount = 0;

  if (candidateSources.length > 0) {
    const canUseLiveLlm =
      params.disableLiveLlm !== true &&
      (isGeminiDirectConfigured() || isOpenRouterConfigured());

    if (canUseLiveLlm) {
      const llmRes = await extractExitCompsWithGoogleLlm({
        industry,
        geography,
        archetype: params.archetype,
        sources: candidateSources,
        timeoutMs,
        onUsage: params.onUsage,
      });
      hallucinatedCompsStrippedCount = llmRes.hallucinatedStripped;
      if (llmRes.ok && llmRes.mode !== 'none') {
        extractionMode = llmRes.mode;
        modelUsed = llmRes.modelUsed;
        comparables = llmRes.comparables;
        // Augment conservatively with regex-verified comps if LLM missed explicit regex matches
        const regexComps = extractExitCompsDeterministically(candidateSources, params.archetype);
        if (regexComps.length > 0) {
          comparables = dedupeComparables([...comparables, ...regexComps]).slice(0, 12);
        }
      } else {
        extractionMode = 'deterministic_regex';
        modelUsed = 'deterministic-regex-v5';
        comparables = extractExitCompsDeterministically(candidateSources, params.archetype);
      }
    } else {
      extractionMode = 'deterministic_regex';
      modelUsed = 'deterministic-regex-v5';
      comparables = extractExitCompsDeterministically(candidateSources, params.archetype);
    }
  }

  // Deterministic median & 75th-percentile computation (ONLY when >= 2 verified comps exist — NEVER fabricated!)
  const revenueComps = comparables.filter((c) => isRevenueMultipleType(c.multipleType));
  let suggestedBaseMultiple: number | null = null;
  let suggestedBullMultiple: number | null = null;
  let suggestedMultipleBasis: ExitCompsTriangulationResultV5['suggestedMultipleBasis'] = null;

  if (revenueComps.length >= 2) {
    const vals = revenueComps.map((c) => c.multipleValue);
    suggestedBaseMultiple = computePercentileDeterministic(vals, 0.5);
    suggestedBullMultiple = computePercentileDeterministic(vals, 0.75);
    suggestedMultipleBasis = 'EV/Revenue';
  } else if (comparables.length >= 2) {
    const vals = comparables.map((c) => c.multipleValue);
    suggestedBaseMultiple = computePercentileDeterministic(vals, 0.5);
    suggestedBullMultiple = computePercentileDeterministic(vals, 0.75);
    suggestedMultipleBasis = comparables.every((c) => c.multipleType === 'EV/EBITDA')
      ? 'EV/EBITDA'
      : 'Mixed';
  }

  const legacyExitComparables: ThesisDocument['exitComparables'] = comparables.map((c) => ({
    transaction: `${c.companyOrDeal} (${c.sourcePublisher}, ${c.period}) — ${c.sourceUrl}`,
    figure: c.dealValueNote ? `${c.figureDisplay} (${c.dealValueNote})` : c.figureDisplay,
    evidenceClass: `${c.evidenceClass} · Source: ${c.sourceTitle}`,
    adjustment: c.adjustment,
    tag: c.tag,
  }));

  const methodologyNote =
    comparables.length === 0
      ? `Zero verifiable exit or public-peer multiples were extracted across ${candidateSources.length} canonical source(s) for ${industry} (${geography}) under strict zero-fabrication rules. No placeholder transactions were invented. Connect EXA_API_KEY / TAVILY_API_KEY or upload primary M&A / DRHP / PitchBook comparable schedules to ground exit multiples.`
      : suggestedBaseMultiple !== null && suggestedBullMultiple !== null
        ? `Triangulated ${comparables.length} verified comparable(s) across ${candidateSources.length} retrieved source(s) (${extractionMode}): deterministic median = ${suggestedBaseMultiple}x and 75th percentile = ${suggestedBullMultiple}x (${suggestedMultipleBasis} basis).${hallucinatedCompsStrippedCount > 0 ? ` Stripped ${hallucinatedCompsStrippedCount} ungrounded LLM candidate(s) failing citation/text verification.` : ''}`
        : `Extracted ${comparables.length} verified comparable (${comparables[0].figureDisplay} from ${comparables[0].sourcePublisher}). Minimum of 2 independent verified comparables is required before computing suggestedBaseMultiple / suggestedBullMultiple (both kept null honestly).`;

  return {
    executedAt,
    industry,
    geography,
    archetype: params.archetype,
    currency: params.currency,
    sourcesQueried,
    totalCandidateSources: candidateSources.length,
    extractionMode,
    modelUsed,
    comparables,
    legacyExitComparables,
    suggestedBaseMultiple,
    suggestedBullMultiple,
    suggestedMultipleBasis,
    methodologyNote,
    hallucinatedCompsStrippedCount,
  };
}

/* -------------------------------------------------------------------------- */
/* Deterministic Merger Helper for Applying Comps to a ThesisDocument         */
/* -------------------------------------------------------------------------- */

export function applyExitCompsToThesisDocument(
  thesis: ThesisDocument,
  triangulation: ExitCompsTriangulationResultV5,
  actorEmail?: string
): {
  thesis: ThesisDocument;
  changed: boolean;
  addedCompsCount: number;
  addedEvidenceCount: number;
  ventureReturnsUpdated: boolean;
} {
  if (triangulation.comparables.length === 0) {
    return {
      thesis,
      changed: false,
      addedCompsCount: 0,
      addedEvidenceCount: 0,
      ventureReturnsUpdated: false,
    };
  }

  // 1. Merge into thesis.exitComparables (replace 'U' unknown placeholder rows once real comps exist)
  const existingRealComps = (thesis.exitComparables ?? []).filter(
    (row) => row.tag !== 'U' && !/^unknown\b/i.test(row.figure.trim())
  );
  const existingKeys = new Set(
    existingRealComps.map((r) => `${r.transaction.toLowerCase()}|${r.figure.toLowerCase()}`)
  );
  const newlyAddedLegacy: ThesisDocument['exitComparables'] = [];
  for (const row of triangulation.legacyExitComparables) {
    const key = `${row.transaction.toLowerCase()}|${row.figure.toLowerCase()}`;
    if (!existingKeys.has(key)) {
      existingKeys.add(key);
      newlyAddedLegacy.push(row);
    }
  }
  const mergedExitComparables = [...existingRealComps, ...newlyAddedLegacy];

  // 2. Add cited EvidenceRegisterItem rows (deduplicated by URL + claim)
  const existingEvidence = [...(thesis.evidenceRegister ?? [])];
  const existingEvKeys = new Set(
    existingEvidence.map((e) => `${(e.url || '').toLowerCase()}|${e.claim.toLowerCase().slice(0, 80)}`)
  );
  let nextCompEvIdx =
    existingEvidence.filter((e) => e.id.startsWith('EV-COMP-')).length + 1;
  const addedEvidence: EvidenceRegisterItem[] = [];

  for (const c of triangulation.comparables) {
    const claim = `Exit Comparable — ${c.companyOrDeal}: ${c.figureDisplay}${c.dealValueNote ? ` (${c.dealValueNote})` : ''}`;
    const key = `${c.sourceUrl.toLowerCase()}|${claim.toLowerCase().slice(0, 80)}`;
    if (existingEvKeys.has(key)) continue;
    existingEvKeys.add(key);
    addedEvidence.push({
      id: `EV-COMP-${String(nextCompEvIdx).padStart(2, '0')}`,
      claim,
      tag: c.tag,
      source: `${c.sourcePublisher} — ${c.sourceTitle}`,
      period: c.period,
      url: c.sourceUrl,
      reliability: c.tag === 'V' ? 90 : 72,
      status: 'active',
    });
    nextCompEvIdx += 1;
  }
  const mergedEvidenceRegister = [...existingEvidence, ...addedEvidence];

  // 3. Optionally update ventureReturns exit multiples ONLY when suggestedBaseMultiple is grounded
  //    on a revenue-multiple basis (EV/Revenue) since VentureReturnModel computes exitRevenue * evMultiple!
  let nextVentureReturns = thesis.ventureReturns;
  let ventureReturnsUpdated = false;
  if (
    triangulation.suggestedBaseMultiple !== null &&
    triangulation.suggestedMultipleBasis === 'EV/Revenue' &&
    triangulation.suggestedBaseMultiple > 0 &&
    thesis.ventureReturns?.input?.outcomes?.length > 0
  ) {
    const baseMult = triangulation.suggestedBaseMultiple;
    const bullMult = triangulation.suggestedBullMultiple ?? roundTo2(baseMult * 1.25);
    const updatedOutcomes = thesis.ventureReturns.input.outcomes.map((o) => {
      if (o.id === 'write_off' || o.exitRevenue <= 0) return o;
      if (o.id === 'distressed') {
        return { ...o, evMultiple: roundTo2(Math.max(0.3, Math.min(o.evMultiple, baseMult * 0.35))) };
      }
      if (o.id === 'sustainable_small') {
        return { ...o, evMultiple: roundTo2(Math.max(0.5, baseMult * 0.6)) };
      }
      if (o.id === 'moderate_success') {
        return { ...o, evMultiple: roundTo2(Math.max(0.75, baseMult * 0.85)) };
      }
      if (o.id === 'strong_exit') {
        return { ...o, evMultiple: baseMult };
      }
      if (o.id === 'breakout') {
        return { ...o, evMultiple: Math.max(baseMult, bullMult) };
      }
      return o;
    });
    nextVentureReturns = computeVentureReturnModel({
      ...thesis.ventureReturns.input,
      outcomes: updatedOutcomes,
    });
    ventureReturnsUpdated = true;
  }

  // 4. Refresh v5ResearchDepth exit multiple benchmarks note if present
  const nextV5ResearchDepth = thesis.v5ResearchDepth
    ? {
        ...thesis.v5ResearchDepth,
        regulatoryAndExitLandscape: {
          ...thesis.v5ResearchDepth.regulatoryAndExitLandscape,
          exitMultipleBenchmarks: `${triangulation.methodologyNote} ${thesis.v5ResearchDepth.regulatoryAndExitLandscape.exitMultipleBenchmarks}`,
          epistemicClass:
            triangulation.comparables.some((c) => c.tag === 'V')
              ? ('estimate' as const)
              : thesis.v5ResearchDepth.regulatoryAndExitLandscape.epistemicClass,
        },
      }
    : undefined;

  const changed = newlyAddedLegacy.length > 0 || addedEvidence.length > 0 || ventureReturnsUpdated;
  const now = new Date().toISOString();
  const nextVersion = changed && actorEmail ? thesis.version + 1 : thesis.version;

  const updatedThesis: ThesisDocument = {
    ...thesis,
    version: nextVersion,
    updatedAt: changed ? now : thesis.updatedAt,
    exitComparables: mergedExitComparables,
    evidenceRegister: mergedEvidenceRegister,
    ventureReturns: nextVentureReturns,
    ...(nextV5ResearchDepth ? { v5ResearchDepth: nextV5ResearchDepth } : {}),
    ...(changed && actorEmail
      ? {
          versionHistory: [
            ...(thesis.versionHistory ?? []),
            {
              version: nextVersion,
              updatedAt: now,
              updatedBy: actorEmail,
              changeReason: `Exit Comps Triangulation (${triangulation.comparables.length} verified comp(s))`,
              topRankedCompanies: thesis.companies.slice(0, 5).map((c) => c.companyName),
              expectedMoic: nextVentureReturns.expectedMoic,
              somBaseRevenue: thesis.marketSizing.scenarios[1]?.somBrandNetRevenue ?? 0,
              diffSummary: triangulation.methodologyNote,
            },
          ],
        }
      : {}),
  };

  return {
    thesis: updatedThesis,
    changed,
    addedCompsCount: newlyAddedLegacy.length,
    addedEvidenceCount: addedEvidence.length,
    ventureReturnsUpdated,
  };
}
