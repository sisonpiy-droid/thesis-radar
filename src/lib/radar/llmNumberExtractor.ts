// Verified number extraction: lets the research engine fill model inputs (market size, growth, margins,
// prices) from the sources it already harvested, for any industry.
//
// Anti-fabrication contract (same spirit as the regex extractor it complements):
//  - the model only READS figures stated in the supplied excerpts; it never estimates or computes;
//  - every figure must carry a verbatim quote that is a substring of that source's text;
//  - the figure's digits must appear inside that quote;
//  - unit conversion (lakh crore, billion ...) is done here in code, not by the model;
//  - anything that fails a check is dropped, so a missing value stays "unknown".

import { callGeminiDirect, isGeminiDirectConfigured } from '../platform/geminiDirect';
import type { ExtractedNumericObservationV4, RetrievedSourceItemV4 } from './v4Types';
import type { ModelVariableSpecV4 } from './evidenceModelCompiler';

const MAX_SOURCES = 14;
const EXCERPT_CHARS = 900;
const FUND_VARS = new Set(['check_size', 'entry_post_money', 'target_revenue_scale']);

type Scale = 'none' | 'thousand' | 'lakh' | 'million' | 'crore' | 'billion' | 'lakh_crore' | 'trillion';
interface RawFigure {
  variableName?: string;
  value?: number;
  scale?: Scale;
  currency?: string;
  period?: string;
  sourceId?: string;
  quote?: string;
}

const norm = (t: string) => t.toLowerCase().replace(/[\s ]+/g, ' ').trim();
const digitsOf = (n: number) => String(n).replace(/\.0+$/, '');

/** Convert a figure stated as `value scale` into the model unit. Returns null when the pair makes no sense. */
export function toModelUnits(value: number, scale: Scale, currency: string, spec: ModelVariableSpecV4): number | null {
  if (!Number.isFinite(value)) return null;
  if (!spec.isCurrencyDenominated || spec.unit === '%' || spec.unit === 'x') return value; // percentages and ratios are taken as stated
  // INR crore / USD million macro values; micro values (AOV, CAC) stay in single currency units.
  const macro = /crore|million/i.test(spec.unit);
  if (!macro) {
    const f: Partial<Record<Scale, number>> = { none: 1, thousand: 1e3 };
    const k = f[scale];
    return k === undefined ? null : value * k;
  }
  if (currency === 'INR') {
    const toCrore: Partial<Record<Scale, number>> = { crore: 1, lakh: 0.01, lakh_crore: 1e5, million: 0.1, billion: 100, trillion: 1e5 };
    const k = toCrore[scale];
    return k === undefined ? null : value * k;
  }
  const toMillion: Partial<Record<Scale, number>> = { million: 1, billion: 1e3, trillion: 1e6, thousand: 0.001 };
  const k = toMillion[scale];
  return k === undefined ? null : value * k;
}

/** Keep only figures that are verifiably stated in the source text. Exported for tests. */
export function verifyFigures(
  figures: RawFigure[],
  sources: RetrievedSourceItemV4[],
  schema: ModelVariableSpecV4[],
  geography: string
): ExtractedNumericObservationV4[] {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const specs = new Map(schema.map((s) => [s.variableName, s]));
  const out: ExtractedNumericObservationV4[] = [];
  for (let f of figures) {
    if (!f || !f.variableName || !f.sourceId || !f.quote) continue;
    const quoteRaw: string = f.quote;
    f = { ...f, value: typeof f.value === 'string' ? Number(String(f.value).replace(/[,~]/g, '')) : f.value };
    if (typeof f.value !== 'number' || !Number.isFinite(f.value)) continue;
    const spec = specs.get(f.variableName as string);
    const src = byId.get(f.sourceId as string);
    if (!spec || !src || FUND_VARS.has(spec.variableName)) continue;
    const text = norm(`${src.title} ${src.excerpt}`);
    const quote = norm(quoteRaw);
    if (quote.length < 12 || !text.includes(quote)) continue; // quote must be verbatim
    if (!quote.replace(/,/g, '').includes(digitsOf(f.value))) continue; // the number must be in the quote
    const currency = (f.currency || (spec.isCurrencyDenominated ? 'INR' : 'N/A')).toUpperCase();
    const value = toModelUnits(f.value, (f.scale ?? 'none') as Scale, currency, spec);
    if (value === null || value <= 0) continue;
    if (spec.minValid !== undefined && value < spec.minValid) continue;
    if (spec.maxValid !== undefined && value > spec.maxValid) continue;
    out.push({
      variableName: spec.variableName,
      numericValue: Number(value.toFixed(2)),
      unit: spec.unit,
      currency: spec.isCurrencyDenominated ? currency : 'N/A',
      period: f.period || src.publishedDate.slice(0, 4),
      geography,
      sourceId: src.id,
      sourceTitle: `${src.publisher}: ${src.title}`,
      sourceUrl: src.url,
      sourceDate: src.publishedDate,
      epistemicClass: src.epistemicClass,
      confidence: Math.min(80, src.reliabilityScore),
      excerpt: quoteRaw.slice(0, 220),
    });
  }
  return out;
}

export async function extractObservationsWithLlm(params: {
  sources: RetrievedSourceItemV4[];
  schema: ModelVariableSpecV4[];
  geography: string;
  industry: string;
  timeoutMs?: number;
}): Promise<ExtractedNumericObservationV4[]> {
  if (!isGeminiDirectConfigured()) return [];
  const sources = params.sources
    .filter((s) => !s.isSyndicatedCopy && s.excerpt && s.excerpt.length > 40)
    .sort((a, b) => b.reliabilityScore - a.reliabilityScore)
    .slice(0, MAX_SOURCES);
  if (sources.length === 0) return [];
  const vars = params.schema.filter((s) => !FUND_VARS.has(s.variableName));

  const prompt = [
    `Industry: ${params.industry}. Geography: ${params.geography}.`,
    'Read ONLY the numbered source excerpts below and extract figures that are explicitly stated for the variables listed.',
    'Rules: never estimate, average, convert or infer. If a figure is not stated, leave it out. Copy the figure exactly as written.',
    'Each item needs a "quote": a verbatim passage of at most 30 words copied from that excerpt that contains the number.',
    'Prefer figures for the whole industry in the stated geography over narrow sub-segments (e.g. organic only) or other countries; skip a figure if its scope is clearly narrower or different.',
    'Return JSON: an array of {"variableName","value","scale","currency","period","sourceId","quote"}.',
    '"value" is the number as written (e.g. 2.5 for "$2.5 billion"). "scale" is one of none|thousand|lakh|million|crore|billion|lakh_crore|trillion as written next to the number. "currency" is INR or USD for money, else N/A.',
    'Percent variables: value is the percentage number, scale none.',
    '',
    'Variables:',
    ...vars.map((v) => `- ${v.variableName}: ${v.label} (${v.unit})`),
    '',
    'Sources:',
    ...sources.map((s) => `[${s.id}] ${s.title}\n${s.excerpt.slice(0, EXCERPT_CHARS)}`),
  ].join('\n');

  const res = await callGeminiDirect({
    tier: 'fast',
    userPrompt: prompt,
    jsonMode: true,
    temperature: 0,
    maxTokens: 2048,
    timeoutMs: params.timeoutMs ?? 25_000,
  });
  if (!res.ok || !res.text) return [];
  try {
    const parsed = JSON.parse(res.text) as unknown;
    const arr = Array.isArray(parsed) ? parsed : (parsed as { figures?: unknown[] })?.figures;
    return verifyFigures(Array.isArray(arr) ? (arr as RawFigure[]) : [], sources, params.schema, params.geography);
  } catch {
    return [];
  }
}
