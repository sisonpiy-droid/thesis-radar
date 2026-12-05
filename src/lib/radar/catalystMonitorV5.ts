// ThesisRadar V5 — Feature #8: Live Thesis Watchlist & Catalyst Alert Monitor (Exa + Tavily + RSS/SEC + Gemini)
// Scans live external sources for regulatory changes, funding rounds, M&A exits, pricing shifts,
// and Safe-Bucket company developments against a living ThesisDocument; evaluates every retrieved
// item against thesis falsification conditions & Safe-Bucket bring-back triggers; persists genuine
// ThesisEvolutionEventV4 + RevisionProposal rows via recordThesisEvolutionSignal.
//
// Non-Negotiable Guarantees:
//  - SSRF-guarded via safeFetchExternal / searchSecEdgar / fetchPublicRssFeed.
//  - API keys read strictly from process.env (EXA_API_KEY, TAVILY_API_KEY, GEMINI_API_KEY).
//  - ZERO fabricated catalysts, funding rounds, regulatory alerts, or URLs — every event cites a real retrieved sourceUrl.

import {
  EPISTEMIC_CLASS_META,
  queryEvidenceGraph,
  type EpistemicClassV4,
  type RevisionProposal,
} from '../platform/evidenceGraph';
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
import { safeFetchExternal } from '../platform/ssrf';
import type { RequestPrincipal } from '../platform/types';
import { fetchPublicRssFeed, searchSecEdgar } from './sourceRouterV4';
import {
  recordThesisEvolutionSignal,
  seedThesisEvidenceGraph,
} from './thesisEvolutionV4';
import type { ThesisDocument } from './v3Types';
import type { SourceCategoryIdV4, ThesisEvolutionEventV4 } from './v4Types';

export interface CatalystSourceStatusV5 {
  source: 'exa' | 'tavily' | 'sec_edgar' | 'public_rss';
  label: string;
  status: 'ok' | 'unconnected' | 'degraded' | 'offline_disabled';
  itemsCount: number;
  note: string;
}

export interface TriggeredFalsificationAlertV5 {
  condition: string;
  signalTitle: string;
  evidenceSummary: string;
  sourceUrl: string;
  sourceDate: string;
  epistemicClass: EpistemicClassV4;
  materiality: ThesisEvolutionEventV4['materiality'];
  eventId?: string;
  proposalId?: string;
}

export interface TriggeredSafeBucketAlertV5 {
  companyName: string;
  bringBackTrigger: string;
  signalTitle: string;
  evidenceSummary: string;
  sourceUrl: string;
  sourceDate: string;
  epistemicClass: EpistemicClassV4;
  eventId?: string;
  proposalId?: string;
}

export interface CatalystScanResultV5 {
  ok: true;
  thesisId: string;
  scannedAt: string;
  sourcesQueried: CatalystSourceStatusV5[];
  eventsCreated: ThesisEvolutionEventV4[];
  proposalsCreated: RevisionProposal[];
  triggeredFalsifications: TriggeredFalsificationAlertV5[];
  triggeredSafeBucket: TriggeredSafeBucketAlertV5[];
  summary: string;
  llmUsed: boolean;
  modelUsed: string;
}

interface RetrievedCatalystItem {
  sourceAdapter: 'exa' | 'tavily' | 'sec_edgar' | 'public_rss';
  sourceCategory: SourceCategoryIdV4;
  title: string;
  url: string;
  normalizedUrl: string;
  publisher: string;
  publishedDate: string;
  excerpt: string;
  epistemicClass: EpistemicClassV4;
}

interface EvaluatedCatalystFinding {
  signalTitle: string;
  sourceUrl: string;
  sourceDate: string;
  sourceCategory: SourceCategoryIdV4;
  epistemicClass: EpistemicClassV4;
  matchType: 'falsification_trigger' | 'safe_bucket_trigger' | 'industry_shift';
  matchedFalsificationCondition?: string;
  matchedSafeBucketCompany?: string;
  matchedSafeBucketTrigger?: string;
  whatWeBelieved: string;
  whatWeLearned: string;
  whyItChanged: string;
  impactType: 'supports' | 'contradicts' | 'challenges' | 'supersedes';
  materiality: ThesisEvolutionEventV4['materiality'];
}

const EXA_TIMEOUT_MS = 8_000;
const TAVILY_TIMEOUT_MS = 8_000;
const SEC_TIMEOUT_MS = 6_500;
const RSS_TIMEOUT_MS = 6_500;
const LLM_TIMEOUT_MS = 14_000;

const STATUTORY_DOMAINS = [
  'sec.gov',
  'mca.gov.in',
  'fssai.gov.in',
  'bis.gov.in',
  'sebi.gov.in',
  'rbi.org.in',
  'fda.gov',
  'ftc.gov',
  'gov.in',
  'gov.uk',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over', 'under', 'more', 'less',
  'than', 'below', 'above', 'when', 'where', 'which', 'their', 'about', 'after', 'before',
  'remains', 'remain', 'stays', 'stay', 'across', 'within', 'through', 'during', 'should',
  'would', 'could', 'being', 'have', 'been', 'will', 'does', 'not', 'only', 'also', 'very',
  'high', 'low', 'new', 'market', 'industry', 'company', 'companies', 'brand', 'brands',
]);

function normalizeUrlForMatch(raw: string): string {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const pathname = u.pathname.replace(/\/+$/, '') || '/';
    return `${u.protocol}//${host}${pathname}${u.search}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, '');
  }
}

function extractHost(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

function classifyCatalystItem(
  url: string,
  title: string,
  text: string
): { sourceCategory: SourceCategoryIdV4; epistemicClass: EpistemicClassV4 } {
  const host = extractHost(url);
  const combined = `${title} ${text}`.toLowerCase();

  if (STATUTORY_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) {
    if (/\b(recall|penalty|enforcement|ban|notice|fine|order|violation)\b/i.test(combined)) {
      return {
        sourceCategory: 'litigation_enforcement_records',
        epistemicClass: 'independently_verified_fact',
      };
    }
    return {
      sourceCategory: 'regulatory_filings',
      epistemicClass: 'independently_verified_fact',
    };
  }

  if (/\b(prnewswire|businesswire|globenewswire)\b/i.test(host)) {
    return {
      sourceCategory: 'press_releases_syndication',
      epistemicClass: 'company_reported_information',
    };
  }

  if (/\b(pricing|commission|take[- ]rate|discount|tariff|duty|mrp)\b/i.test(combined)) {
    return { sourceCategory: 'pricing_channel_checks', epistemicClass: 'secondary_estimate' };
  }

  return { sourceCategory: 'news_trade_press', epistemicClass: 'secondary_estimate' };
}

function extractSafeBucketTargets(
  thesis: ThesisDocument
): Array<{ companyName: string; bringBackTrigger: string }> {
  const result: Array<{ companyName: string; bringBackTrigger: string }> = [];
  const seen = new Set<string>();

  const pushEntry = (companyName?: string, bringBackTrigger?: string) => {
    const name = (companyName || '').trim();
    if (!name || name.length < 2) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push({
      companyName: name,
      bringBackTrigger:
        (bringBackTrigger || '').trim() ||
        'Bring back to diligence if verified traction, repeat cohort, or valuation reset clears mandate gates.',
    });
  };

  for (const sb of thesis.rankingAnalysis?.safeBucket ?? []) {
    pushEntry(sb.companyName, sb.bringBackTrigger);
  }

  // Forward-compatible support if a caller provides screeningFunnel.safeBucket
  const funnelMaybe = thesis.screeningFunnel as unknown as {
    safeBucket?: Array<{ companyName?: string; bringBackTrigger?: string }>;
  };
  for (const sb of funnelMaybe?.safeBucket ?? []) {
    pushEntry(sb.companyName, sb.bringBackTrigger);
  }

  for (const co of thesis.companies ?? []) {
    if (co.bringBackTrigger) {
      pushEntry(co.companyName, co.bringBackTrigger);
    }
  }

  return result;
}

function clampEpistemic(
  proposed: string | undefined,
  ceiling: EpistemicClassV4
): EpistemicClassV4 {
  const valid = Object.keys(EPISTEMIC_CLASS_META) as EpistemicClassV4[];
  const cand =
    proposed && valid.includes(proposed as EpistemicClassV4)
      ? (proposed as EpistemicClassV4)
      : ceiling;
  return (EPISTEMIC_CLASS_META[cand]?.tier ?? 5) < (EPISTEMIC_CLASS_META[ceiling]?.tier ?? 5)
    ? ceiling
    : cand;
}

function significantTokens(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 4 && !STOP_WORDS.has(t))
    )
  );
}

/* -------------------------------------------------------------------------- */
/* Live Search Adapters (Exa + Tavily + SEC EDGAR + Public RSS)               */
/* -------------------------------------------------------------------------- */

async function queryExaCatalysts(
  thesis: ThesisDocument,
  safeBucketNames: string[],
  topCompanyNames: string[],
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedCatalystItem[]; status: CatalystSourceStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        source: 'exa',
        label: 'Exa',
        status: 'offline_disabled',
        itemsCount: 0,
        note: 'Live network disabled for deterministic offline scan.',
      },
    };
  }
  const exaKey = process.env.EXA_API_KEY?.trim();
  if (!exaKey) {
    return {
      items: [],
      status: {
        source: 'exa',
        label: 'Exa',
        status: 'unconnected',
        itemsCount: 0,
        note: 'EXA_API_KEY not configured; returned 0 items honestly.',
      },
    };
  }

  const queries: string[] = [
    `${thesis.industry} ${thesis.geography} regulatory change OR funding round OR acquisition OR pricing shift 2025 2026`,
  ];
  const watchCompanies = Array.from(new Set([...safeBucketNames, ...topCompanyNames])).slice(0, 4);
  if (watchCompanies.length > 0) {
    queries.push(
      `(${watchCompanies.map((c) => `"${c}"`).join(' OR ')}) ${thesis.industry} funding OR revenue OR expansion OR partnership OR regulatory`
    );
  }

  const now = new Date().toISOString().slice(0, 10);
  const responses = await Promise.all(
    queries.map((query) =>
      safeFetchExternal('https://api.exa.ai/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': exaKey,
        },
        body: JSON.stringify({
          query,
          numResults: 4,
          type: 'auto',
          contents: { text: { maxCharacters: 900 } },
        }),
        timeoutMs: EXA_TIMEOUT_MS,
        maxBytes: 350_000,
      })
    )
  );

  const items: RetrievedCatalystItem[] = [];
  let anyOk = false;
  for (const res of responses) {
    if (!res.ok) continue;
    anyOk = true;
    try {
      const data = JSON.parse(res.body) as {
        results?: Array<{ title?: string; url?: string; text?: string; publishedDate?: string }>;
      };
      for (const r of data.results ?? []) {
        const url = (r.url || '').trim();
        if (!/^https?:\/\//i.test(url)) continue;
        const title = (r.title || url).trim();
        const text = (r.text || title).replace(/\s+/g, ' ').trim();
        const classified = classifyCatalystItem(url, title, text);
        items.push({
          sourceAdapter: 'exa',
          sourceCategory: classified.sourceCategory,
          title,
          url,
          normalizedUrl: normalizeUrlForMatch(url),
          publisher: extractHost(url),
          publishedDate: r.publishedDate?.slice(0, 10) || now,
          excerpt: text.slice(0, 520),
          epistemicClass: classified.epistemicClass,
        });
      }
    } catch {
      // Ignore malformed chunk
    }
  }

  return {
    items,
    status: {
      source: 'exa',
      label: 'Exa',
      status: anyOk ? 'ok' : 'degraded',
      itemsCount: items.length,
      note: anyOk
        ? `Exa neural search returned ${items.length} catalyst item(s).`
        : 'Exa neural search failed or timed out.',
    },
  };
}

async function queryTavilyCatalysts(
  thesis: ThesisDocument,
  safeBucketNames: string[],
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedCatalystItem[]; status: CatalystSourceStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        source: 'tavily',
        label: 'Tavily',
        status: 'offline_disabled',
        itemsCount: 0,
        note: 'Live network disabled for deterministic offline scan.',
      },
    };
  }
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (!tavilyKey) {
    return {
      items: [],
      status: {
        source: 'tavily',
        label: 'Tavily',
        status: 'unconnected',
        itemsCount: 0,
        note: 'TAVILY_API_KEY not configured; returned 0 items honestly.',
      },
    };
  }

  const companyHints = safeBucketNames.slice(0, 3).join(' ');
  const query = `${thesis.industry} ${thesis.geography} regulatory notice funding M&A exit pricing ${companyHints}`
    .replace(/\s+/g, ' ')
    .trim();

  const res = await safeFetchExternal('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: tavilyKey,
      query,
      max_results: 6,
      search_depth: 'basic',
    }),
    timeoutMs: TAVILY_TIMEOUT_MS,
    maxBytes: 350_000,
  });

  if (!res.ok) {
    return {
      items: [],
      status: {
        source: 'tavily',
        label: 'Tavily',
        status: 'degraded',
        itemsCount: 0,
        note: `Tavily search failed (${res.error || `HTTP ${res.status}`}).`,
      },
    };
  }

  const now = new Date().toISOString().slice(0, 10);
  try {
    const data = JSON.parse(res.body) as {
      results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
    };
    const items: RetrievedCatalystItem[] = [];
    for (const r of data.results ?? []) {
      const url = (r.url || '').trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const title = (r.title || url).trim();
      const text = (r.content || title).replace(/\s+/g, ' ').trim();
      const classified = classifyCatalystItem(url, title, text);
      items.push({
        sourceAdapter: 'tavily',
        sourceCategory: classified.sourceCategory,
        title,
        url,
        normalizedUrl: normalizeUrlForMatch(url),
        publisher: extractHost(url),
        publishedDate: r.published_date?.slice(0, 10) || now,
        excerpt: text.slice(0, 520),
        epistemicClass: classified.epistemicClass,
      });
    }
    return {
      items,
      status: {
        source: 'tavily',
        label: 'Tavily',
        status: 'ok',
        itemsCount: items.length,
        note: `Tavily web monitor returned ${items.length} catalyst item(s).`,
      },
    };
  } catch {
    return {
      items: [],
      status: {
        source: 'tavily',
        label: 'Tavily',
        status: 'degraded',
        itemsCount: 0,
        note: 'Tavily returned unparseable JSON.',
      },
    };
  }
}

async function querySecCatalysts(
  thesis: ThesisDocument,
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedCatalystItem[]; status: CatalystSourceStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        source: 'sec_edgar',
        label: 'SEC EDGAR',
        status: 'offline_disabled',
        itemsCount: 0,
        note: 'Live network disabled for deterministic offline scan.',
      },
    };
  }

  const res = await searchSecEdgar(thesis.industry, { limit: 3, timeoutMs: SEC_TIMEOUT_MS });
  const items: RetrievedCatalystItem[] = res.items
    .filter((i) => /^https?:\/\//i.test(i.url))
    .map((i) => ({
      sourceAdapter: 'sec_edgar',
      sourceCategory: i.category,
      title: i.title,
      url: i.url,
      normalizedUrl: normalizeUrlForMatch(i.url),
      publisher: i.publisher,
      publishedDate: i.publishedDate,
      excerpt: i.excerpt,
      epistemicClass: i.epistemicClass,
    }));

  return {
    items,
    status: {
      source: 'sec_edgar',
      label: 'SEC EDGAR',
      status: res.status === 'ok' ? 'ok' : 'degraded',
      itemsCount: items.length,
      note: res.note,
    },
  };
}

async function queryPublicRssCatalysts(
  thesis: ThesisDocument,
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedCatalystItem[]; status: CatalystSourceStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        source: 'public_rss',
        label: 'Public RSS',
        status: 'offline_disabled',
        itemsCount: 0,
        note: 'Live network disabled for deterministic offline scan.',
      },
    };
  }

  const rssQuery = `${thesis.industry} ${thesis.geography} funding OR regulation OR acquisition OR pricing`;
  const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(rssQuery)}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetchPublicRssFeed(feedUrl, { limit: 5, timeoutMs: RSS_TIMEOUT_MS });

  const items: RetrievedCatalystItem[] = res.items
    .filter((i) => /^https?:\/\//i.test(i.url))
    .map((i) => ({
      sourceAdapter: 'public_rss',
      sourceCategory: i.category,
      title: i.title,
      url: i.url,
      normalizedUrl: normalizeUrlForMatch(i.url),
      publisher: i.publisher,
      publishedDate: i.publishedDate,
      excerpt: i.excerpt,
      epistemicClass: i.epistemicClass,
    }));

  return {
    items,
    status: {
      source: 'public_rss',
      label: 'Public RSS',
      status: res.status === 'ok' ? 'ok' : 'degraded',
      itemsCount: items.length,
      note: res.note,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Deterministic & Gemini Evaluation against Falsifications + Safe Bucket     */
/* -------------------------------------------------------------------------- */

const DISCONFIRMING_RISK_RE =
  /\b(decline|slowdown|drop|fell|fall|ban|banned|recall|penalty|fine|sanction|churn|heavy\s+discount|margin\s+compression|take[- ]rate\s+hik|commission\s+hik|layoff|shut\s*down|shutdown|loss|widened\s+loss|default|downgrade|warning|investigation|lawsuit|non[- ]compliance|tariff\s+hik|cost\s+surge)\b/i;

const POSITIVE_BRINGBACK_RE =
  /\b(raised|raises|funding|series\s+[a-d]|seed\s+round|profitable|profitability|ebitda|repeat|retention|revenue|arr\b|growth|expansion|stores?|launch|partnership|contract|approval|certified|patent|valuation|acquired|acquisition)\b/i;

const MATERIAL_SHIFT_RE =
  /\b(regulatory|regulation|fssai|bis\b|sebi|rbi|fda|sec\s+form|acquisition|acquired|merger|ipo|raised|series\s+[a-d]|funding|pricing|tariff|duty|policy|mandate|commission)\b/i;

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function deterministicEvaluateCatalysts(params: {
  thesis: ThesisDocument;
  items: RetrievedCatalystItem[];
  falsificationConditions: string[];
  safeBucket: Array<{ companyName: string; bringBackTrigger: string }>;
}): EvaluatedCatalystFinding[] {
  const { thesis, items, falsificationConditions, safeBucket } = params;
  const findings: EvaluatedCatalystFinding[] = [];

  for (const item of items) {
    const combined = `${item.title}. ${item.excerpt}`;
    const lowerCombined = combined.toLowerCase();

    // 1. Check Safe-Bucket bring-back triggers first
    let matchedSafe: { companyName: string; bringBackTrigger: string } | undefined;
    for (const sb of safeBucket) {
      const re = new RegExp(`\\b${escapeRegex(sb.companyName)}\\b`, 'i');
      if (re.test(combined)) {
        matchedSafe = sb;
        break;
      }
    }

    if (matchedSafe && POSITIVE_BRINGBACK_RE.test(combined)) {
      findings.push({
        signalTitle: `Safe-Bucket Signal: ${matchedSafe.companyName} — ${item.title.slice(0, 80)}`,
        sourceUrl: item.url,
        sourceDate: item.publishedDate,
        sourceCategory: item.sourceCategory,
        epistemicClass: item.epistemicClass,
        matchType: 'safe_bucket_trigger',
        matchedSafeBucketCompany: matchedSafe.companyName,
        matchedSafeBucketTrigger: matchedSafe.bringBackTrigger,
        whatWeBelieved: `${matchedSafe.companyName} was held in Safe Bucket pending bring-back trigger: ${matchedSafe.bringBackTrigger}`,
        whatWeLearned: `${item.title} (${item.publisher}, ${item.publishedDate}): ${item.excerpt.slice(0, 260)} [Source: ${item.url}]`,
        whyItChanged: `Retrieved external development directly references Safe-Bucket company ${matchedSafe.companyName} with potential bring-back trigger indicators.`,
        impactType: 'supports',
        materiality:
          item.epistemicClass === 'independently_verified_fact' ? 'high' : 'medium',
      });
      continue;
    }

    // 2. Check Falsification Conditions (disconfirming evidence!)
    let bestCondition: string | undefined;
    let bestOverlap = 0;
    const itemTokens = new Set(significantTokens(combined));
    for (const cond of falsificationConditions) {
      const condTokens = significantTokens(cond);
      if (condTokens.length === 0) continue;
      let overlap = 0;
      for (const tok of condTokens) {
        if (itemTokens.has(tok)) overlap += 1;
      }
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestCondition = cond;
      }
    }

    if (bestCondition && bestOverlap >= 2 && DISCONFIRMING_RISK_RE.test(combined)) {
      findings.push({
        signalTitle: `Falsification Alert: ${item.title.slice(0, 90)}`,
        sourceUrl: item.url,
        sourceDate: item.publishedDate,
        sourceCategory: item.sourceCategory,
        epistemicClass: item.epistemicClass,
        matchType: 'falsification_trigger',
        matchedFalsificationCondition: bestCondition,
        whatWeBelieved: `Thesis assumed falsification condition would hold: "${bestCondition}"`,
        whatWeLearned: `${item.title} (${item.publisher}, ${item.publishedDate}): ${item.excerpt.slice(0, 260)} [Source: ${item.url}]`,
        whyItChanged: `External disconfirming signal overlaps thesis falsification condition ("${bestCondition.slice(0, 120)}") with risk indicators.`,
        impactType: 'contradicts',
        materiality:
          item.epistemicClass === 'independently_verified_fact' ? 'critical' : 'high',
      });
      continue;
    }

    // 3. Material industry shifts (regulatory, funding, M&A, pricing)
    if (
      MATERIAL_SHIFT_RE.test(combined) &&
      (lowerCombined.includes(thesis.industry.toLowerCase().split(/\s+/)[0] || '') ||
        item.sourceAdapter === 'sec_edgar' ||
        item.sourceAdapter === 'exa' ||
        item.sourceAdapter === 'tavily')
    ) {
      const isRisk = DISCONFIRMING_RISK_RE.test(combined);
      findings.push({
        signalTitle: item.title.slice(0, 110),
        sourceUrl: item.url,
        sourceDate: item.publishedDate,
        sourceCategory: item.sourceCategory,
        epistemicClass: item.epistemicClass,
        matchType: 'industry_shift',
        whatWeBelieved: `Prior ${thesis.industry} (${thesis.geography}) thesis baseline prepared ${thesis.preparedDate}.`,
        whatWeLearned: `${item.title} (${item.publisher}, ${item.publishedDate}): ${item.excerpt.slice(0, 260)} [Source: ${item.url}]`,
        whyItChanged: isRisk
          ? `Material sector headwind or regulatory/pricing shift observed in ${thesis.industry}.`
          : `Material sector funding, M&A, or regulatory catalyst observed in ${thesis.industry}.`,
        impactType: isRisk ? 'challenges' : 'supports',
        materiality:
          item.epistemicClass === 'independently_verified_fact'
            ? 'high'
            : isRisk
              ? 'medium'
              : 'low',
      });
    }
  }

  // Prioritize falsification triggers -> safe bucket triggers -> highest materiality shifts
  const priorityOrder: Record<EvaluatedCatalystFinding['matchType'], number> = {
    falsification_trigger: 0,
    safe_bucket_trigger: 1,
    industry_shift: 2,
  };
  const matOrder: Record<ThesisEvolutionEventV4['materiality'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };

  findings.sort(
    (a, b) =>
      priorityOrder[a.matchType] - priorityOrder[b.matchType] ||
      matOrder[a.materiality] - matOrder[b.materiality]
  );

  return findings.slice(0, 5);
}

async function evaluateCatalystsWithLlm(params: {
  thesis: ThesisDocument;
  items: RetrievedCatalystItem[];
  falsificationConditions: string[];
  safeBucket: Array<{ companyName: string; bringBackTrigger: string }>;
  disableLiveLlm: boolean;
}): Promise<{
  findings: EvaluatedCatalystFinding[];
  llmUsed: boolean;
  modelUsed: string;
}> {
  const { thesis, items, falsificationConditions, safeBucket, disableLiveLlm } = params;
  const deterministic = deterministicEvaluateCatalysts({
    thesis,
    items,
    falsificationConditions,
    safeBucket,
  });

  if (items.length === 0) {
    return { findings: [], llmUsed: false, modelUsed: 'deterministic_no_sources' };
  }

  if (disableLiveLlm || (!isGeminiDirectConfigured() && !isOpenRouterConfigured())) {
    return { findings: deterministic, llmUsed: false, modelUsed: 'deterministic_local' };
  }

  const itemsByNormUrl = new Map<string, RetrievedCatalystItem>();
  for (const it of items) {
    itemsByNormUrl.set(it.normalizedUrl, it);
  }

  const itemsText = items
    .slice(0, 12)
    .map(
      (it, idx) =>
        `[C${idx + 1}] URL: ${it.url}\nDate: ${it.publishedDate} | Publisher: ${it.publisher} | Category: ${it.sourceCategory} | EpistemicCeiling: ${it.epistemicClass}\nTitle: ${it.title}\nExcerpt: ${it.excerpt}`
    )
    .join('\n\n');

  const falsList =
    falsificationConditions.length > 0
      ? falsificationConditions.map((c, i) => `F${i + 1}. ${c}`).join('\n')
      : 'None listed.';
  const sbList =
    safeBucket.length > 0
      ? safeBucket.map((s) => `- ${s.companyName}: Bring-back trigger = ${s.bringBackTrigger}`).join('\n')
      : 'None listed.';

  const systemPrompt = [
    'You are an institutional VC Thesis Watchlist & Catalyst Monitoring Analyst.',
    'STRICT GROUNDING: Evaluate ONLY the retrieved external items [C1..CN]. NEVER invent events, numbers, funding rounds, regulatory rulings, or URLs.',
    'Every returned finding MUST copy an EXACT verbatim sourceUrl from [C1..CN]. Items without a real provided URL are strictly stripped.',
    'Flag a falsification_trigger ONLY when a retrieved item genuinely contradicts or threatens one of the thesis falsification conditions.',
    'Flag a safe_bucket_trigger ONLY when a retrieved item explicitly names one of the Safe-Bucket companies and shows material progress toward its bring-back trigger.',
    'Return strict JSON only.',
  ].join(' ');

  const userPrompt = `Thesis: ${thesis.title}
Industry: ${thesis.industry} (${thesis.subSector}) | Geography: ${thesis.geography}
Central Thesis Headline: ${thesis.centralThesis.nonConsensusView.headline}

Falsification Conditions (Kill Criteria):
${falsList}

Safe-Bucket Companies & Bring-Back Triggers:
${sbList}

Retrieved External Items:
${itemsText}

Select up to 5 genuinely material catalyst findings (return empty array if none are material to this thesis). Return JSON:
{
  "findings": [
    {
      "signalTitle": "concise factual headline",
      "sourceUrl": "EXACT verbatim URL from Retrieved External Items",
      "matchType": "falsification_trigger | safe_bucket_trigger | industry_shift",
      "matchedFalsificationCondition": "exact condition text from Falsification Conditions above or null",
      "matchedSafeBucketCompany": "exact companyName from Safe-Bucket list above or null",
      "whatWeBelieved": "what the thesis previously assumed",
      "whatWeLearned": "concise factual summary grounded in the source",
      "whyItChanged": "why this external catalyst matters for thesis conviction or selection",
      "impactType": "contradicts | challenges | supports | supersedes",
      "materiality": "critical | high | medium | low"
    }
  ]
}`;

  let rawText = '';
  let modelUsed = '';

  if (isGeminiDirectConfigured()) {
    const gemRes = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.fast,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1500,
      jsonMode: true,
      timeoutMs: LLM_TIMEOUT_MS,
    });
    if (gemRes.ok && gemRes.text) {
      rawText = gemRes.text;
      modelUsed = gemRes.modelUsed;
    }
  }

  if (!rawText && isOpenRouterConfigured()) {
    const orRes = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1500,
      jsonMode: true,
      timeoutMs: LLM_TIMEOUT_MS,
    });
    if (orRes.ok && orRes.text) {
      rawText = orRes.text;
      modelUsed = orRes.modelUsed;
    }
  }

  if (!rawText) {
    return { findings: deterministic, llmUsed: false, modelUsed: 'deterministic_fallback' };
  }

  try {
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as {
      findings?: Array<Record<string, unknown>>;
    };

    const validated: EvaluatedCatalystFinding[] = [];
    const seenUrls = new Set<string>();

    for (const raw of Array.isArray(parsed.findings) ? parsed.findings : []) {
      const rawUrl = typeof raw.sourceUrl === 'string' ? raw.sourceUrl.trim() : '';
      if (!rawUrl) continue;
      const normUrl = normalizeUrlForMatch(rawUrl);
      const sourceItem = itemsByNormUrl.get(normUrl);
      if (!sourceItem || seenUrls.has(normUrl)) continue;
      seenUrls.add(normUrl);

      const rawType = String(raw.matchType || 'industry_shift');
      let matchType: EvaluatedCatalystFinding['matchType'] =
        rawType === 'falsification_trigger' || rawType === 'safe_bucket_trigger'
          ? rawType
          : 'industry_shift';

      let matchedFalsificationCondition: string | undefined;
      if (matchType === 'falsification_trigger') {
        const candCond =
          typeof raw.matchedFalsificationCondition === 'string'
            ? raw.matchedFalsificationCondition.trim()
            : '';
        let exactCond = falsificationConditions.find(
          (c) =>
            c.toLowerCase() === candCond.toLowerCase() ||
            (candCond.length >= 12 &&
              (c.toLowerCase().includes(candCond.toLowerCase().slice(0, 30)) ||
                candCond.toLowerCase().includes(c.toLowerCase().slice(0, 30))))
        );
        if (!exactCond && candCond.length >= 8) {
          const candTokens = significantTokens(candCond);
          let bestScore = 0;
          for (const cond of falsificationConditions) {
            const condSet = new Set(significantTokens(cond));
            const hits = candTokens.filter((t) => condSet.has(t)).length;
            if (hits >= 2 && hits > bestScore) {
              bestScore = hits;
              exactCond = cond;
            }
          }
        }
        if (exactCond) {
          matchedFalsificationCondition = exactCond;
        } else {
          matchType = 'industry_shift';
        }
      }

      let matchedSafeBucketCompany: string | undefined;
      let matchedSafeBucketTrigger: string | undefined;
      if (matchType === 'safe_bucket_trigger') {
        const candCo =
          typeof raw.matchedSafeBucketCompany === 'string'
            ? raw.matchedSafeBucketCompany.trim()
            : '';
        const exactSb = safeBucket.find(
          (s) => s.companyName.toLowerCase() === candCo.toLowerCase()
        );
        // Double-check the retrieved text actually mentions the Safe-Bucket company!
        if (
          exactSb &&
          new RegExp(`\\b${escapeRegex(exactSb.companyName)}\\b`, 'i').test(
            `${sourceItem.title} ${sourceItem.excerpt}`
          )
        ) {
          matchedSafeBucketCompany = exactSb.companyName;
          matchedSafeBucketTrigger = exactSb.bringBackTrigger;
        } else {
          matchType = 'industry_shift';
        }
      }

      const rawImpact = String(raw.impactType || 'challenges');
      const impactType: EvaluatedCatalystFinding['impactType'] =
        rawImpact === 'supports' ||
        rawImpact === 'contradicts' ||
        rawImpact === 'challenges' ||
        rawImpact === 'supersedes'
          ? rawImpact
          : matchType === 'falsification_trigger'
            ? 'contradicts'
            : matchType === 'safe_bucket_trigger'
              ? 'supports'
              : 'challenges';

      const rawMat = String(raw.materiality || 'medium');
      const materiality: ThesisEvolutionEventV4['materiality'] =
        rawMat === 'critical' || rawMat === 'high' || rawMat === 'medium' || rawMat === 'low'
          ? rawMat
          : matchType === 'falsification_trigger'
            ? 'high'
            : 'medium';

      const signalTitle =
        typeof raw.signalTitle === 'string' && raw.signalTitle.trim().length >= 5
          ? raw.signalTitle.trim().slice(0, 140)
          : sourceItem.title.slice(0, 140);
      const whatWeBelieved =
        typeof raw.whatWeBelieved === 'string' && raw.whatWeBelieved.trim().length >= 5
          ? raw.whatWeBelieved.trim().slice(0, 320)
          : `Prior ${thesis.industry} thesis assumptions prepared ${thesis.preparedDate}.`;
      const learnedCore =
        typeof raw.whatWeLearned === 'string' && raw.whatWeLearned.trim().length >= 10
          ? raw.whatWeLearned.trim().slice(0, 340)
          : sourceItem.excerpt.slice(0, 340);
      const whatWeLearned = learnedCore.includes(sourceItem.url)
        ? learnedCore
        : `${learnedCore} [Source: ${sourceItem.url}]`;
      const whyItChanged =
        typeof raw.whyItChanged === 'string' && raw.whyItChanged.trim().length >= 5
          ? raw.whyItChanged.trim().slice(0, 320)
          : `New external catalyst from ${sourceItem.publisher} (${sourceItem.publishedDate}).`;

      validated.push({
        signalTitle,
        sourceUrl: sourceItem.url,
        sourceDate: sourceItem.publishedDate,
        sourceCategory: sourceItem.sourceCategory,
        epistemicClass: clampEpistemic(
          typeof raw.epistemicClass === 'string' ? raw.epistemicClass : undefined,
          sourceItem.epistemicClass
        ),
        matchType,
        matchedFalsificationCondition,
        matchedSafeBucketCompany,
        matchedSafeBucketTrigger,
        whatWeBelieved,
        whatWeLearned,
        whyItChanged,
        impactType,
        materiality,
      });
    }

    return {
      findings: validated.slice(0, 5),
      llmUsed: true,
      modelUsed,
    };
  } catch {
    return { findings: deterministic, llmUsed: false, modelUsed: 'deterministic_fallback' };
  }
}

/* -------------------------------------------------------------------------- */
/* Main Exported Entrypoint: scanThesisLiveCatalystsV5                        */
/* -------------------------------------------------------------------------- */

export async function scanThesisLiveCatalystsV5(
  principal: RequestPrincipal,
  params: {
    thesis: ThesisDocument;
    disableLiveNetwork?: boolean;
    disableLiveLlm?: boolean;
  }
): Promise<CatalystScanResultV5> {
  const { thesis } = params;
  const disableLiveNetwork = Boolean(params.disableLiveNetwork);
  const disableLiveLlm = Boolean(params.disableLiveLlm);
  const scannedAt = new Date().toISOString();

  const falsificationConditions = (thesis.centralThesis?.falsificationConditions ?? []).filter(
    (c) => typeof c === 'string' && c.trim().length > 0
  );
  const safeBucket = extractSafeBucketTargets(thesis);
  const safeBucketNames = safeBucket.map((s) => s.companyName);
  const topCompanyNames = (thesis.companies ?? [])
    .slice(0, 4)
    .map((c) => c.companyName)
    .filter((n) => !safeBucketNames.some((sb) => sb.toLowerCase() === n.toLowerCase()));

  // 1. Run all 4 live catalyst search adapters in parallel (bounded timeouts, SSRF-guarded)
  const [exaRes, tavilyRes, secRes, rssRes] = await Promise.all([
    queryExaCatalysts(thesis, safeBucketNames, topCompanyNames, disableLiveNetwork),
    queryTavilyCatalysts(thesis, safeBucketNames, disableLiveNetwork),
    querySecCatalysts(thesis, disableLiveNetwork),
    queryPublicRssCatalysts(thesis, disableLiveNetwork),
  ]);

  const sourcesQueried: CatalystSourceStatusV5[] = [
    exaRes.status,
    tavilyRes.status,
    secRes.status,
    rssRes.status,
  ];

  // Deduplicate retrieved catalyst items by normalized URL
  const dedupedItems: RetrievedCatalystItem[] = [];
  const seenUrls = new Set<string>();
  for (const item of [...exaRes.items, ...tavilyRes.items, ...secRes.items, ...rssRes.items]) {
    if (seenUrls.has(item.normalizedUrl)) continue;
    seenUrls.add(item.normalizedUrl);
    dedupedItems.push(item);
  }

  // 2. Evaluate retrieved items against falsification conditions + Safe-Bucket triggers + sector shifts
  const evalOut = await evaluateCatalystsWithLlm({
    thesis,
    items: dedupedItems,
    falsificationConditions,
    safeBucket,
    disableLiveLlm,
  });

  const eventsCreated: ThesisEvolutionEventV4[] = [];
  const proposalsCreated: RevisionProposal[] = [];
  const triggeredFalsifications: TriggeredFalsificationAlertV5[] = [];
  const triggeredSafeBucket: TriggeredSafeBucketAlertV5[] = [];

  if (evalOut.findings.length > 0) {
    // Ensure the thesis Evidence Graph has base hypothesis/recommendation nodes for incremental propagation
    const existingGraph = await queryEvidenceGraph(principal, { entityScopeId: thesis.id });
    if (existingGraph.nodes.length === 0) {
      await seedThesisEvidenceGraph(principal, thesis);
    }

    // Track already-recorded source URLs so repeated clicks do not duplicate identical articles
    const existingSourceUrls = new Set<string>();
    for (const node of existingGraph.nodes) {
      const u = typeof node.metadata?.sourceUrl === 'string' ? node.metadata.sourceUrl : '';
      if (u) existingSourceUrls.add(normalizeUrlForMatch(u));
    }

    for (const finding of evalOut.findings) {
      const normUrl = normalizeUrlForMatch(finding.sourceUrl);
      const alreadyLogged = existingSourceUrls.has(normUrl);

      let eventId: string | undefined;
      let proposalId: string | undefined;

      if (!alreadyLogged) {
        existingSourceUrls.add(normUrl);
        const recorded = await recordThesisEvolutionSignal(principal, {
          thesisId: thesis.id,
          sourceCategory: finding.sourceCategory,
          signalTitle: finding.signalTitle,
          whatWeBelieved: finding.whatWeBelieved,
          whatWeLearned: finding.whatWeLearned,
          whyItChanged: finding.whyItChanged,
          epistemicClass: finding.epistemicClass,
          sourceUrl: finding.sourceUrl,
          sourceDate: finding.sourceDate,
          impactType: finding.impactType,
          materiality: finding.materiality,
          beforeSnapshot: {
            priorBelief: finding.whatWeBelieved,
            matchedFalsificationCondition: finding.matchedFalsificationCondition ?? null,
            matchedSafeBucketCompany: finding.matchedSafeBucketCompany ?? null,
          },
          proposedAfter: {
            signalTitle: finding.signalTitle,
            newLearning: finding.whatWeLearned,
            sourceUrl: finding.sourceUrl,
            matchType: finding.matchType,
          },
        });
        eventsCreated.push(recorded.event);
        proposalsCreated.push(recorded.proposal);
        eventId = recorded.event.id;
        proposalId = recorded.proposal.id;
      }

      if (finding.matchType === 'falsification_trigger' && finding.matchedFalsificationCondition) {
        triggeredFalsifications.push({
          condition: finding.matchedFalsificationCondition,
          signalTitle: finding.signalTitle,
          evidenceSummary: finding.whatWeLearned,
          sourceUrl: finding.sourceUrl,
          sourceDate: finding.sourceDate,
          epistemicClass: finding.epistemicClass,
          materiality: finding.materiality,
          eventId,
          proposalId,
        });
      }

      if (finding.matchType === 'safe_bucket_trigger' && finding.matchedSafeBucketCompany) {
        triggeredSafeBucket.push({
          companyName: finding.matchedSafeBucketCompany,
          bringBackTrigger:
            finding.matchedSafeBucketTrigger ||
            'Check verified traction/valuation against Safe-Bucket bring-back criteria.',
          signalTitle: finding.signalTitle,
          evidenceSummary: finding.whatWeLearned,
          sourceUrl: finding.sourceUrl,
          sourceDate: finding.sourceDate,
          epistemicClass: finding.epistemicClass,
          eventId,
          proposalId,
        });
      }
    }
  }

  const activeSources = sourcesQueried.filter((s) => s.status === 'ok').map((s) => s.label);
  const summary =
    dedupedItems.length === 0
      ? `Scanned ${sourcesQueried.length} monitoring channels (${sourcesQueried.map((s) => `${s.label}: ${s.status}`).join(', ')}); retrieved 0 new external catalyst items for ${thesis.industry} (0 fabricated alerts).`
      : eventsCreated.length === 0
        ? `Scanned ${dedupedItems.length} external item(s) across ${activeSources.join(' + ') || 'public feeds'}; no new unrecorded material catalysts triggered (${triggeredFalsifications.length} falsification alert(s), ${triggeredSafeBucket.length} Safe-Bucket trigger(s)).`
        : `Live catalyst scan across ${activeSources.join(' + ')} recorded ${eventsCreated.length} evolution event(s) & ${proposalsCreated.length} revision proposal(s) (${triggeredFalsifications.length} falsification alert(s), ${triggeredSafeBucket.length} Safe-Bucket trigger(s)).`;

  return {
    ok: true,
    thesisId: thesis.id,
    scannedAt,
    sourcesQueried,
    eventsCreated,
    proposalsCreated,
    triggeredFalsifications,
    triggeredSafeBucket,
    summary,
    llmUsed: evalOut.llmUsed,
    modelUsed: evalOut.modelUsed,
  };
}
