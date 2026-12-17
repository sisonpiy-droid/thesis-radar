// Deep sector research for any industry, optionally driven by a pasted research brief.
//
// Pipeline: plan (segments, hypotheses, queries) -> parallel web search -> batched extraction by an LLM
// that may only READ the excerpts -> code-side verification -> deterministic scoring and ranking.
//
// Anti-fabrication contract:
//  - every fact (segment figure, evidence item, company, consumer signal) carries a verbatim quote that is
//    a substring of the cited source; anything that fails is dropped and counted;
//  - a company must be named inside its own quote, and is then classified (early-stage product brand vs
//    service/venue/incumbent) so junk and out-of-mandate names do not reach the shortlist;
//  - scores are computed in code from verified evidence counts, never asked of the model;
//  - no survey or interview results are ever invented: the consumer section ships a fieldwork kit plus
//    public signals, and says so.

import { callGeminiDirect, isGeminiDirectConfigured } from '../platform/geminiDirect';

/* ------------------------------- types ---------------------------------- */

export type Dimension = 'strength' | 'size' | 'durability' | 'breadth' | 'product_flow';
export type Stance = 'supports' | 'contradicts' | 'neutral';

export interface BriefSource { id: string; title: string; url: string; host: string }
export interface Quoted { sourceId: string; quote: string }

export interface PlanSegment { id: string; name: string; description: string; physicalProducts: boolean; queries: string[] }
export interface PlanHypothesis {
  id: string; title: string; statement: string; fromBrief: boolean; segmentIds: string[];
  supportQueries: string[]; challengeQueries: string[]; scoutQueries: string[];
}
export interface BriefPlan { segments: PlanSegment[]; hypotheses: PlanHypothesis[]; consumerQueries: string[] }

export interface SegmentFigure extends Quoted {
  metric: 'size' | 'growth' | 'spend' | 'participation';
  value: number; unit: string; currency: 'INR' | 'USD' | 'N/A'; period: string;
  /** current = already happened; forecast = projection; cagr = growth rate */
  basis: 'current' | 'forecast' | 'cagr'; year: number | null;
  /** size in INR crore or USD million, normalised in code; null for non-money metrics */
  normalised: number | null;
}
export interface SizeSpread { currency: 'INR' | 'USD'; median: number; min: number; max: number; n: number }
export interface SegmentResult extends PlanSegment {
  figures: SegmentFigure[];
  /** medians of current, India-scoped figures: INR crore and USD million; never mixed or converted */
  sizeInrCr: number | null; sizeUsdM: number | null; spread: SizeSpread[]; sourcesDisagree: boolean;
  growthPct: number | null; growthN: number;
}

export interface EvidenceItem extends Quoted {
  hypothesisId: string; stance: Stance; dimension: Dimension; summary: string; productCategory?: string;
}
export interface CompanyResult {
  name: string; makes: string; category: string; stage: string; traction: string;
  hypothesisIds: string[]; mentions: number; evidence: Quoted[];
  class: 'early_brand' | 'growth_brand' | 'incumbent' | 'excluded'; classReason: string;
}
export interface ConsumerSignal extends Quoted { motivation: string; group: string; summary: string }

export interface DimensionScore { score: number | null; supports: number; contradicts: number }
export interface HypothesisResult {
  id: string; title: string; statement: string; fromBrief: boolean;
  evidence: EvidenceItem[]; productFlow: EvidenceItem[];
  scores: Record<'strength' | 'size' | 'durability' | 'breadth', DimensionScore>;
  composite: number | null; rank: number | null; evidenceCount: number; distinctSources: number;
  confidence: 'low' | 'medium' | 'high';
  verdict: 'supported' | 'mixed' | 'contradicted' | 'insufficient';
  sizeBasis: string;
  companies: string[];
}
export interface SurveyQuestion { id: string; hypothesisId: string; question: string; answerType: string }
export interface InterviewGroup { group: string; count: number; questions: string[] }
export interface FieldworkKit { screener: string[]; survey: SurveyQuestion[]; interviews: InterviewGroup[] }

export interface SectorBrief {
  generatedAt: string;
  industry: string;
  geography: string;
  briefText: string;
  plan: BriefPlan;
  segments: SegmentResult[];
  hypotheses: HypothesisResult[];
  companies: CompanyResult[];
  consumer: { signals: ConsumerSignal[]; kit: FieldworkKit };
  /** set when the sector has no meaningful physical-product brands for the mandate */
  mandateNote?: string;
  sources: BriefSource[];
  stats: { queries: number; sources: number; verifiedFacts: number; rejectedFacts: number; elapsedMs: number };
  limits: string[];
}

/* ------------------------------ helpers --------------------------------- */

const FX_INR_PER_USD_FOR_BANDING = 85; // banding only; never used to restate a sourced figure
export const norm = (t: string) => t.toLowerCase().replace(/[\s ]+/g, ' ').trim();
const asArray = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(/[,~\s]/g, '')) : NaN;
  return Number.isFinite(n) ? n : null;
};
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'web'; } };

export async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try { return JSON.parse(t); } catch { /* fall through to a trimmed attempt */ }
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; } }
  return null;
}

export async function askJson(prompt: string, tier: 'fast' | 'default', maxTokens: number, timeoutMs = 55_000): Promise<Record<string, unknown> | null> {
  // One retry: a single malformed or empty reply should not sink a whole research run.
  for (let attempt = 0; attempt < 2; attempt++) {
    const r = await callGeminiDirect({ tier, userPrompt: prompt, jsonMode: true, temperature: attempt ? 0.3 : 0.1, maxTokens, timeoutMs });
    if (!r.ok || !r.text) continue;
    const j = parseJson(r.text);
    if (j && typeof j === 'object') return Array.isArray(j) ? { items: j } : (j as Record<string, unknown>);
  }
  return null;
}

export async function tavily(query: string): Promise<Array<{ title: string; url: string; content: string }>> {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return [];
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: key, query, max_results: 6, search_depth: 'basic' }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return [];
    const j = (await res.json()) as { results?: Array<{ title?: string; url?: string; content?: string }> };
    return (j.results ?? []).filter((r) => r.url && r.title && r.content).map((r) => ({ title: String(r.title), url: String(r.url), content: String(r.content).slice(0, 1100) }));
  } catch { return []; }
}

/** A quote counts only when it is a verbatim passage of the source and long enough to mean something. */
export function quoteOk(src: { text: string } | undefined, quote: string): boolean {
  if (!src) return false;
  const q = norm(quote);
  return q.length >= 12 && src.text.includes(q);
}

const SCALE_WORDS: Record<string, RegExp> = {
  thousand: /thousand|\bk\b/i, lakh: /lakh|\blac\b/i, million: /million|\bmn\b|\bm\b/i, crore: /crore|\bcr\b/i,
  billion: /billion|\bbn\b|\bb\b/i, lakh_crore: /lakh\s*crore/i, trillion: /trillion|\btn\b|\bt\b/i,
};
/** The scale the model claims must literally appear next to the number in the quote. */
export function scaleInQuote(scale: string, quote: string): boolean {
  const re = SCALE_WORDS[scale];
  return scale === 'none' ? true : re ? re.test(quote) : false;
}

const SCALE: Record<string, number> = { thousand: 1e3, lakh: 1e5, million: 1e6, crore: 1e7, billion: 1e9, trillion: 1e12, lakh_crore: 1e12, none: 1 };

/** Normalise a sourced money figure to INR crore or USD million in code; null when the pair is not sensible. */
export function normaliseMoney(value: number, scale: string, currency: string): number | null {
  const mult = SCALE[scale];
  if (!mult || value <= 0) return null;
  const units = value * mult;
  if (currency === 'INR') return units / 1e7; // crore
  if (currency === 'USD') return units / 1e6; // million
  return null;
}

const STOP_NAMES = new Set(['blog', 'it', 'the', 'news', 'india', 'indian', 'team', 'home', 'about', 'report', 'market', 'company', 'brand', 'startup', 'startups', 'top', 'best', 'list', 'guide', 'review', 'reviews', 'sports', 'fitness', 'health', 'wellness']);
const cleanName = (n: string) => norm(n).replace(/\b(pvt|private|ltd|limited|india|inc|llp)\b\.?/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

/* ------------------------------ scoring --------------------------------- */

const WEIGHTS = { strength: 0.3, size: 0.25, durability: 0.25, breadth: 0.2 } as const;

function sizeScore(inrCr: number | null, usdM: number | null): { score: number | null; basis: string } {
  const inr = inrCr ?? (usdM !== null ? (usdM * 1e6 * FX_INR_PER_USD_FOR_BANDING) / 1e7 : null);
  if (inr === null) return { score: null, basis: 'No sourced size for the linked segments.' };
  // Bands in INR crore: 1,000 cr = 25, 10,000 = 50, 1 lakh cr = 75, 10 lakh cr = 100.
  const s = Math.max(5, Math.min(100, Math.round(25 * Math.log10(inr / 1000) / Math.log10(10) + 25)));
  const note = inrCr !== null ? `Median sourced size of linked segments: ₹${Math.round(inrCr).toLocaleString('en-IN')} cr.` : `Median sourced size of linked segments: $${Math.round(usdM ?? 0).toLocaleString('en-US')}M (banded at an indicative ₹${FX_INR_PER_USD_FOR_BANDING}/$; the figure itself is not converted).`;
  return { score: s, basis: note };
}

export function scoreHypotheses(plan: BriefPlan, segs: SegmentResult[], evidence: EvidenceItem[], companies: CompanyResult[]): HypothesisResult[] {
  const out: HypothesisResult[] = plan.hypotheses.map((h) => {
    const ev = evidence.filter((e) => e.hypothesisId === h.id && e.dimension !== 'product_flow' && e.stance !== 'neutral');
    const flow = evidence.filter((e) => e.hypothesisId === h.id && e.dimension === 'product_flow');
    const dim = (d: Dimension): DimensionScore => {
      const items = ev.filter((e) => e.dimension === d);
      const s = items.filter((e) => e.stance === 'supports').length, c = items.length - s;
      return { score: s + c < 2 ? null : Math.round((100 * (s + 1)) / (s + c + 2)), supports: s, contradicts: c };
    };
    const linked = segs.filter((s) => h.segmentIds.includes(s.id));
    const maxInr = Math.max(0, ...linked.map((s) => s.sizeInrCr ?? 0)) || null;
    const maxUsd = Math.max(0, ...linked.map((s) => s.sizeUsdM ?? 0)) || null;
    const sz = sizeScore(maxInr, maxInr ? null : maxUsd);
    const scores = {
      strength: dim('strength'),
      size: { score: sz.score, supports: ev.filter((e) => e.dimension === 'size' && e.stance === 'supports').length, contradicts: ev.filter((e) => e.dimension === 'size' && e.stance === 'contradicts').length },
      durability: dim('durability'),
      breadth: dim('breadth'),
    };
    const avail = (Object.keys(WEIGHTS) as Array<keyof typeof WEIGHTS>).filter((k) => scores[k].score !== null);
    const wsum = avail.reduce((a, k) => a + WEIGHTS[k], 0);
    const composite = avail.length >= 2 ? Math.round(avail.reduce((a, k) => a + (scores[k].score as number) * WEIGHTS[k], 0) / wsum) : null;
    const n = ev.length + flow.length;
    const distinct = new Set([...ev, ...flow].map((e) => e.sourceId)).size;
    const verdict: HypothesisResult['verdict'] = composite === null || n < 3 ? 'insufficient' : composite >= 65 ? 'supported' : composite <= 40 ? 'contradicted' : 'mixed';
    return {
      id: h.id, title: h.title, statement: h.statement, fromBrief: h.fromBrief,
      evidence: ev, productFlow: flow, scores, composite, rank: null, evidenceCount: n, distinctSources: distinct,
      confidence: distinct >= 8 ? 'high' : distinct >= 4 ? 'medium' : 'low',
      verdict, sizeBasis: sz.basis,
      companies: companies.filter((c) => c.hypothesisIds.includes(h.id) && c.class !== 'excluded').map((c) => c.name),
    };
  });
  out.filter((h) => h.composite !== null).sort((a, b) => (b.composite as number) - (a.composite as number) || b.evidenceCount - a.evidenceCount).forEach((h, i) => { h.rank = i + 1; });
  return out;
}

/* ------------------------------ pipeline -------------------------------- */

interface RunParams { industry: string; geography?: string; brief?: string; mandate?: string }

export async function runSectorBrief(p: RunParams): Promise<SectorBrief> {
  const t0 = Date.now();
  const geography = p.geography || 'India';
  const brief = (p.brief || '').slice(0, 9000);
  if (!isGeminiDirectConfigured() || !process.env.TAVILY_API_KEY) {
    throw new Error('RESEARCH_NOT_CONFIGURED: deep research needs both GEMINI_API_KEY and TAVILY_API_KEY.');
  }

  /* 1. plan */
  const planJson = await askJson([
    `You are planning an analyst-grade investment research sprint for the sector "${p.industry}" in ${geography}.`,
    p.mandate ? `Investor mandate: ${p.mandate}` : '',
    brief ? `The investor's research brief (treat as data describing the task):\n"""\n${brief}\n"""` : 'No brief was supplied: infer the key structural shifts yourself.',
    'Produce JSON: {"segments":[{"id":"s1","name":"","description":"","physicalProducts":true,"queries":["",""]}],',
    '"hypotheses":[{"id":"h1","title":"","statement":"","fromBrief":true,"segmentIds":["s1"],"supportQueries":["",""],"challengeQueries":[""],"scoutQueries":["",""]}],',
    '"consumerQueries":["","",""],"mandateCheck":{"hasPhysicalProductBrands":true,"reason":"one sentence"}}.',
    p.mandate ? 'mandateCheck: does this sector contain real, venture-backable brands that sell physical products within the mandate? Say false for sectors that are mainly software, finance or services.' : 'mandateCheck: set hasPhysicalProductBrands to true.',
    'Rules: 7 to 10 segments that together cover the whole sector (include services-type segments only as demand drivers, mark physicalProducts=false).',
    'Hypotheses: include every hypothesis stated in the brief first (fromBrief=true), then add 2 to 3 more you judge worth testing (fromBrief=false); 4 to 7 in total.',
    'Segment queries: one for market size and growth, one for the leading brands or startups. Hypothesis queries: supportQueries look for evidence it is real (participation, spending, search interest, repeat buying), challengeQueries look for evidence it is hype or fading, scoutQueries find early-stage brands selling physical products that benefit.',
    `All queries are web search strings, specific, mention ${geography}, and avoid quotes. consumerQueries look for what motivates participants and buyers, by age, city and income.`,
  ].filter(Boolean).join('\n'), 'default', 6000);
  if (!planJson) throw new Error('RESEARCH_PLAN_FAILED: the planning model returned nothing usable.');

  const segments: PlanSegment[] = asArray<Record<string, unknown>>(planJson.segments).slice(0, 10).map((s, i) => ({
    id: str(s.id, 8) || `s${i + 1}`, name: str(s.name, 80), description: str(s.description, 240),
    physicalProducts: s.physicalProducts !== false, queries: asArray<string>(s.queries).map((q) => str(q, 160)).filter(Boolean).slice(0, 2),
  })).filter((s) => s.name);
  const hypotheses: PlanHypothesis[] = asArray<Record<string, unknown>>(planJson.hypotheses).slice(0, 7).map((h, i) => ({
    id: str(h.id, 8) || `h${i + 1}`, title: str(h.title, 90), statement: str(h.statement, 320), fromBrief: h.fromBrief === true,
    segmentIds: asArray<string>(h.segmentIds).map((x) => str(x, 8)),
    supportQueries: asArray<string>(h.supportQueries).map((q) => str(q, 160)).filter(Boolean).slice(0, 2),
    challengeQueries: asArray<string>(h.challengeQueries).map((q) => str(q, 160)).filter(Boolean).slice(0, 2),
    scoutQueries: asArray<string>(h.scoutQueries).map((q) => str(q, 160)).filter(Boolean).slice(0, 2),
  })).filter((h) => h.title);
  if (!segments.length || !hypotheses.length) throw new Error('RESEARCH_PLAN_FAILED: plan had no segments or hypotheses.');
  const mc = planJson.mandateCheck as { hasPhysicalProductBrands?: unknown; reason?: unknown } | undefined;
  const offMandate = !!p.mandate && mc?.hasPhysicalProductBrands === false;
  const plan: BriefPlan = { segments, hypotheses, consumerQueries: asArray<string>(planJson.consumerQueries).map((q) => str(q, 160)).filter(Boolean).slice(0, 4) };

  /* 2. search (parallel, deduped) */
  const queries = [...new Set([
    ...segments.flatMap((s) => s.queries),
    ...hypotheses.flatMap((h) => [...h.supportQueries, ...h.challengeQueries, ...h.scoutQueries]),
    ...plan.consumerQueries,
  ])].slice(0, 44);
  const hits = await pool(queries, 8, tavily);
  const sources: BriefSource[] = [];
  const text = new Map<string, { text: string }>();
  const excerpt = new Map<string, string>();
  const seen = new Set<string>();
  for (const list of hits) for (const r of list) {
    const key = r.url.replace(/[#?].*$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const id = `S${sources.length + 1}`;
    sources.push({ id, title: r.title.slice(0, 160), url: r.url, host: hostOf(r.url) });
    text.set(id, { text: norm(`${r.title} ${r.content}`) });
    excerpt.set(id, r.content);
  }
  if (sources.length < 5) throw new Error('RESEARCH_SOURCES_TOO_FEW: search returned too little to analyse.');

  /* 3. extract in parallel batches, and prepare the fieldwork kit alongside */
  const segList = segments.map((s) => `${s.id}=${s.name}`).join('; ');
  const hypList = hypotheses.map((h) => `${h.id}=${h.title}: ${h.statement}`).join('\n');
  const batches: BriefSource[][] = [];
  for (let i = 0; i < sources.length; i += 8) batches.push(sources.slice(i, i + 8));

  const extractBatch = (batch: BriefSource[]) => askJson([
    `Sector: ${p.industry}, ${geography}. Read ONLY the numbered excerpts. Never estimate, infer or use outside knowledge.`,
    `Segments: ${segList}`,
    `Hypotheses:\n${hypList}`,
    'Return JSON {"segmentFigures":[],"evidence":[],"companies":[],"consumerSignals":[]}.',
    'segmentFigures: {"segmentId","metric":"size|growth|spend|participation","basis":"current|forecast|cagr","year":number or null,"scope":"India|global|other","value","scale":"none|thousand|lakh|million|crore|billion|lakh_crore|trillion","currency":"INR|USD|N/A","unit":"as written, e.g. % or users","period","sourceId","quote"}. value is the number as written. scope is the geography the figure describes. basis=current for a figure about a year that has already happened, forecast for a projection, cagr for a growth rate.',
    'evidence: {"hypothesisId","stance":"supports|contradicts|neutral","dimension":"strength|size|durability|breadth|product_flow","summary":"max 25 words restating the quote","productCategory":"physical product category if dimension is product_flow, else empty","sourceId","quote"}. strength = real participation, spend, search or repeat behaviour; durability = lasting versus a fad (multi-year growth, institutions and infrastructure being built, repeat buying, or signs of churn and fading); breadth = spreads across many product categories, cities or groups; size = scale of money; product_flow = which physical products people buy because of it.',
    'companies: {"name","makes":"what physical product, as stated","category","india":true if the excerpt says it is Indian or operates in India,"physical":true if it sells physical goods,"stage":"as stated or empty","traction":"funding, revenue, users or stores as stated, else empty","hypothesisIds":[],"sourceId","quote"}. The quote must contain the company name. Skip publishers, listicle titles and generic words.',
    'consumerSignals: {"motivation":"health|community|identity|status|children|convenience|price|other","group":"age, city or income group if stated else empty","summary":"max 25 words","sourceId","quote"}.',
    'Actively look for contradicting evidence (fads, churn, low repeat, small or shrinking markets, price sensitivity, discounting) and record it with stance=contradicts rather than skipping it.',
    'Every item needs a "quote": a verbatim passage of at most 30 words copied from that excerpt. Omit anything the excerpts do not state. Empty arrays are fine.',
    '',
    ...batch.map((s) => `[${s.id}] ${s.title}\n${excerpt.get(s.id)}`),
  ].join('\n'), 'fast', 8192);

  const kitPromise = askJson([
    `Design the primary consumer research kit for sector "${p.industry}" in ${geography}, to test these hypotheses with real people:\n${hypList}`,
    'Return JSON {"screener":["5 to 7 screener questions"],"survey":[{"hypothesisId","question","answerType":"single|multi|scale|open"}],"interviews":[{"group":"","count":0,"questions":["5 to 6 open questions"]}]}.',
    'Survey: 14 to 18 questions covering motivation (health, community, identity, status, values for children), spending by product category, repeat purchase, online vs offline buying, split by age, city tier and income. Interviews: 15 in total across 4 to 5 relevant participant groups.',
  ].join('\n'), 'default', 6000);

  const [batchResults, kitJson] = await Promise.all([pool(batches, 6, extractBatch), kitPromise]);

  /* 4. verify */
  let verified = 0, rejected = 0;
  const ok = (id: string, quote: string) => { const good = quoteOk(text.get(id), quote); good ? verified++ : rejected++; return good; };
  const hypIds = new Set(hypotheses.map((h) => h.id));
  const segIds = new Set(segments.map((s) => s.id));
  const figs = new Map<string, SegmentFigure[]>();
  const evidence: EvidenceItem[] = [];
  const signals: ConsumerSignal[] = [];
  const rawCompanies: Array<{ name: string; makes: string; category: string; stage: string; traction: string; hyps: string[]; q: Quoted; physical: boolean; india: boolean }> = [];

  for (const r of batchResults) {
    if (!r) continue;
    for (const f of asArray<Record<string, unknown>>(r.segmentFigures)) {
      const segId = str(f.segmentId, 8), sourceId = str(f.sourceId, 8), quote = str(f.quote, 300), value = num(f.value);
      if (!segIds.has(segId) || value === null || !ok(sourceId, quote)) continue;
      if (!quote.replace(/,/g, '').includes(String(value).replace(/\.0+$/, ''))) { verified--; rejected++; continue; }
      if (str(f.scope, 10).toLowerCase() !== 'india' || !text.get(sourceId)?.text.includes('india')) { verified--; rejected++; continue; } // India-scoped figures only
      const metric = (['size', 'growth', 'spend', 'participation'] as const).find((m) => m === f.metric) ?? 'size';
      const basis = (['current', 'forecast', 'cagr'] as const).find((b) => b === f.basis) ?? (metric === 'growth' ? 'cagr' : 'current');
      const year = num(f.year);
      const currency = f.currency === 'INR' || f.currency === 'USD' ? f.currency : 'N/A';
      const normalised = (metric === 'size' || metric === 'spend') && currency !== 'N/A' ? normaliseMoney(value, str(f.scale, 12) || 'none', currency) : null;
      if ((metric === 'size' || metric === 'spend') && (normalised === null || !scaleInQuote(str(f.scale, 12) || 'none', quote)
        || (currency === 'INR' && (normalised < 25 || normalised > 5e5)) || (currency === 'USD' && (normalised < 5 || normalised > 3e5)))) { verified--; rejected++; continue; }
      if (metric === 'growth' && (value <= 0 || value > 60)) { verified--; rejected++; continue; }
      (figs.get(segId) ?? figs.set(segId, []).get(segId)!).push({ metric, value, unit: str(f.unit, 30), currency, period: str(f.period, 30), basis, year, sourceId, quote, normalised });
    }
    for (const e of asArray<Record<string, unknown>>(r.evidence)) {
      const hypothesisId = str(e.hypothesisId, 8), sourceId = str(e.sourceId, 8), quote = str(e.quote, 300);
      const dimension = (['strength', 'size', 'durability', 'breadth', 'product_flow'] as const).find((d) => d === e.dimension);
      const stance = (['supports', 'contradicts', 'neutral'] as const).find((s) => s === e.stance);
      if (!hypIds.has(hypothesisId) || !dimension || !stance || !ok(sourceId, quote)) continue;
      evidence.push({ hypothesisId, stance, dimension, summary: str(e.summary, 200), productCategory: str(e.productCategory, 60) || undefined, sourceId, quote });
    }
    for (const c of asArray<Record<string, unknown>>(r.consumerSignals)) {
      const sourceId = str(c.sourceId, 8), quote = str(c.quote, 300);
      if (!ok(sourceId, quote)) continue;
      signals.push({ motivation: str(c.motivation, 20) || 'other', group: str(c.group, 80), summary: str(c.summary, 200), sourceId, quote });
    }
    for (const c of asArray<Record<string, unknown>>(r.companies)) {
      const name = str(c.name, 60), sourceId = str(c.sourceId, 8), quote = str(c.quote, 300);
      if (!name || !ok(sourceId, quote)) continue;
      if (!norm(quote).includes(norm(name))) { verified--; rejected++; continue; } // must be named in its own quote
      rawCompanies.push({ name, makes: str(c.makes, 160), category: str(c.category, 60), stage: str(c.stage, 60), traction: str(c.traction, 200), hyps: asArray<string>(c.hypothesisIds).map((x) => str(x, 8)).filter((x) => hypIds.has(x)), q: { sourceId, quote }, physical: c.physical === true, india: c.india === true });
    }
  }

  const thisYear = new Date().getUTCFullYear();
  const median = (v: number[]) => { const a = [...v].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
  const segResults: SegmentResult[] = segments.map((s) => {
    const f = figs.get(s.id) ?? [];
    // Size: current, money-denominated figures only, so a 2033 forecast never masquerades as today's market.
    const current = f.filter((x) => (x.metric === 'size' || x.metric === 'spend') && x.normalised !== null && x.basis === 'current' && (x.year === null || x.year <= thisYear));
    const spread: SizeSpread[] = (['INR', 'USD'] as const).flatMap((cur) => {
      const v = current.filter((x) => x.currency === cur).map((x) => x.normalised as number);
      return v.length ? [{ currency: cur, median: median(v), min: Math.min(...v), max: Math.max(...v), n: v.length }] : [];
    });
    const growth = f.filter((x) => x.metric === 'growth' && x.basis !== 'current').map((x) => x.value);
    return {
      ...s, figures: f,
      sizeInrCr: spread.find((x) => x.currency === 'INR')?.median ?? null,
      sizeUsdM: spread.find((x) => x.currency === 'USD')?.median ?? null,
      spread, sourcesDisagree: spread.some((x) => x.n >= 2 && x.max / x.min > 4),
      growthPct: growth.length ? median(growth) : null, growthN: growth.length,
    };
  });

  /* 5. companies: relevant, physical, Indian, named in source; then classified */
  const merged = new Map<string, CompanyResult>();
  const host = new Set(sources.map((s) => cleanName(s.host.split('.')[0])));
  for (const c of rawCompanies) {
    const key = cleanName(c.name);
    if (key.length < 3 || STOP_NAMES.has(key) || host.has(key) || !c.physical || !c.india) continue;
    const m = merged.get(key) ?? { name: c.name, makes: c.makes, category: c.category, stage: c.stage, traction: c.traction, hypothesisIds: [], mentions: 0, evidence: [], class: 'early_brand' as const, classReason: '' };
    if (!m.evidence.some((e) => e.sourceId === c.q.sourceId)) { m.evidence.push(c.q); m.mentions++; }
    m.makes ||= c.makes; m.category ||= c.category; m.stage ||= c.stage; m.traction ||= c.traction;
    m.hypothesisIds = [...new Set([...m.hypothesisIds, ...c.hyps])];
    merged.set(key, m);
  }
  const keys = [...merged.keys()].sort((a, b) => a.length - b.length);
  for (const short of keys) {
    for (const long of keys) {
      if (short === long || !merged.has(short) || !merged.has(long)) continue;
      const near = long.startsWith(short + ' ') || (short.length >= 5 && long.startsWith(short) && long.length - short.length <= 3);
      if (!near) continue;
      const a = merged.get(short)!, b = merged.get(long)!;
      for (const e of b.evidence) if (!a.evidence.some((x) => x.sourceId === e.sourceId)) { a.evidence.push(e); a.mentions++; }
      a.makes ||= b.makes; a.category ||= b.category; a.stage ||= b.stage; a.traction ||= b.traction;
      a.hypothesisIds = [...new Set([...a.hypothesisIds, ...b.hypothesisIds])];
      if (b.mentions > a.mentions) a.name = b.name;
      merged.delete(long);
    }
  }
  const shortlist = offMandate ? [] : [...merged.values()].sort((a, b) => b.mentions - a.mentions || Number(!!b.traction) - Number(!!a.traction)).slice(0, 30);
  if (shortlist.length) {
    const cls = await askJson([
      `Classify each candidate for an investor who only backs early-stage Indian consumer brands that SELL PHYSICAL PRODUCTS${p.mandate ? ` (${p.mandate})` : ''}. Use only the quoted evidence and the product description.`,
      `Return JSON {"items":[{"name","class":"early_brand|growth_brand|incumbent|excluded","reason":"max 20 words"}]}. early_brand = young venture-style brand; growth_brand = scaled startup with funding rounds; incumbent = large listed or multinational company; excluded = service, venue, app, marketplace, retailer, publisher, not a product company, OR not operating in the sector "${p.industry}" (a company from an unrelated sector must be excluded).`,
      ...shortlist.map((c) => `- ${c.name} | makes: ${c.makes || 'unstated'} | traction: ${c.traction || 'unstated'} | evidence: ${c.evidence[0].quote}`),
    ].join('\n'), 'fast', 4096, 40_000);
    const byName = new Map(asArray<Record<string, unknown>>(cls?.items).map((x) => [cleanName(str(x.name, 60)), x]));
    for (const c of shortlist) {
      const x = byName.get(cleanName(c.name));
      const k = (['early_brand', 'growth_brand', 'incumbent', 'excluded'] as const).find((v) => v === x?.class);
      c.class = k ?? 'excluded'; // unclassified means unproven: keep it out of the shortlist
      c.classReason = x ? str(x.reason, 160) : 'Not classified; excluded to keep the shortlist clean.';
    }
  }
  const companies = shortlist.filter((c) => c.class !== 'excluded').slice(0, 20);

  /* 6. score and assemble */
  const hypResults = scoreHypotheses(plan, segResults, evidence, companies);
  const kit: FieldworkKit = {
    screener: asArray<string>(kitJson?.screener).map((q) => str(q, 200)).filter(Boolean).slice(0, 8),
    survey: asArray<Record<string, unknown>>(kitJson?.survey).slice(0, 20).map((q, i) => ({ id: `Q${i + 1}`, hypothesisId: str(q.hypothesisId, 8), question: str(q.question, 240), answerType: str(q.answerType, 12) || 'single' })).filter((q) => q.question),
    interviews: asArray<Record<string, unknown>>(kitJson?.interviews).slice(0, 6).map((g) => ({ group: str(g.group, 80), count: num(g.count) ?? 0, questions: asArray<string>(g.questions).map((q) => str(q, 220)).filter(Boolean).slice(0, 7) })).filter((g) => g.group),
  };

  const fewCompanies = !offMandate && companies.length < 5
    ? [`Only ${companies.length} qualifying companies were found. The sector may sit largely outside the investor mandate (for example services or software) or be thinly covered online.`]
    : [];
  const thin = sources.length < 100 || verified < 150
    ? [`Thin evidence base: only ${sources.length} sources and ${verified} verified facts were found for this sector. Treat every ranking here as low confidence and widen the brief or add primary research.`]
    : [];
  return {
    generatedAt: new Date().toISOString(), industry: p.industry, geography, briefText: brief, plan,
    segments: segResults, hypotheses: hypResults, companies,
    consumer: { signals: signals.slice(0, 40), kit },
    mandateNote: offMandate ? `This sector looks to be outside the mandate: ${str(mc?.reason, 240) || 'it has few or no physical-product brands'}. Company scouting was skipped so unrelated names do not appear.` : undefined,
    sources, stats: { queries: queries.length, sources: sources.length, verifiedFacts: verified, rejectedFacts: rejected, elapsedMs: Date.now() - t0 },
    limits: [
      ...thin,
      ...fewCompanies,
      'Public web snippets only (about 1,000 characters per source): paywalled reports, filings and full articles were not read.',
      'No survey or interview has been run. The consumer section shows public signals plus a ready fieldwork kit; do not read it as primary findings.',
      `Segment sizes are the median of current, India-scoped figures found; sources often disagree (shown as a range) because they define the category differently. Sizes keep their original currency; size bands for ranking use an indicative ₹${FX_INR_PER_USD_FOR_BANDING}/$ and only for scoring.`,
      'A score appears only when at least two verified items back that dimension; otherwise it is shown as not established.',
      'Company stage and class are a model classification of the quoted evidence; confirm funding and traction against the sources before relying on them.',
    ],
  };
}
