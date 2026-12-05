// ThesisRadar V5 — Feature #1: 1-Click Live Startup Deep-Dive Engine (Firecrawl + Exa + Tavily + Gemini)
// Orchestrates parallel, SSRF-guarded external intelligence retrieval with bounded 7–9s timeouts,
// grounds all structured signal extraction verbatim against real retrieved URLs via Gemini Direct
// (primary) / Google-only OpenRouter (fallback) / deterministic pattern extractor (offline fallback),
// refreshes Verified vs. Unverified signalsBreakdown, re-runs Evidence Scoring 2.0 against active
// Fund DNA / Rubric, and durably persists the enriched CompanyIntelligenceProfileV4.
//
// Non-Negotiable Guarantees:
//  - SSRF-guarded via assertSafeExternalUrl + safeFetchExternal on ALL external scrapes.
//  - API keys read strictly from process.env (FIRECRAWL_API_KEY, EXA_API_KEY, TAVILY_API_KEY, GEMINI_API_KEY).
//  - ZERO fabricated signals, funding rounds, revenue, or URLs — every signal cites a real retrieved sourceUrl.

import crypto from 'node:crypto';
import { EPISTEMIC_CLASS_META, type EpistemicClassV4 } from '../platform/evidenceGraph';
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
import { assertSafeExternalUrl, safeFetchExternal } from '../platform/ssrf';
import type { RequestPrincipal } from '../platform/types';
import {
  evaluateCompanyEvidenceV4,
  type CompanyCriterionEvidencePacketV4,
} from './evidenceScoringV4';
import { getActiveFundDnaMandate } from './fundDnaStore';
import { createDefaultRubric, listOrgRubrics } from './rubricStudio';
import { fetchCompanyMetadataUrl } from './sourceRouterV4';
import {
  buildScoringSubjectFromProfile,
  classifyCompanySignalsV5,
  getCompanyProfile,
  upsertCompanyProfile,
} from './startupDiscoveryV4';
import type { RubricCriterionKey } from './v3Types';
import type { CompanyIntelligenceProfileV4, SourceCategoryIdV4 } from './v4Types';

export interface CompanyDeepDiveInputV5 {
  profileId?: string;
  companyName?: string;
  websiteUrl?: string;
  sector?: string;
  geography?: string;
  disableLiveNetwork?: boolean;
  disableLiveLlm?: boolean;
}

export interface DeepDiveAdapterStatusV5 {
  adapter: 'firecrawl' | 'ssrf_html' | 'exa' | 'tavily' | 'gemini';
  label: string;
  status:
    | 'ok'
    | 'fallback'
    | 'unconnected'
    | 'degraded'
    | 'blocked_ssrf'
    | 'offline_disabled'
    | 'skipped';
  itemsCount: number;
  latencyMs: number;
  note: string;
  modelUsed?: string;
}

export interface CompanyDeepDiveResultV5 {
  ok: true;
  profile: CompanyIntelligenceProfileV4;
  deepDiveAt: string;
  adapterStatuses: DeepDiveAdapterStatusV5[];
  sourcesRetrievedCount: number;
  newEvidenceSourcesAdded: number;
  signalsDelta: {
    verifiedBefore: number;
    verifiedAfter: number;
    newVerified: number;
    unverifiedBefore: number;
    unverifiedAfter: number;
    newUnverified: number;
  };
  scoreDelta: {
    opportunityQualityBefore: number | null;
    opportunityQualityAfter: number | null;
    evidenceConfidenceBefore: number;
    evidenceConfidenceAfter: number;
    bandBefore: [number, number] | null;
    bandAfter: [number, number];
    bandWidthDelta: number | null;
    bandNarrowed: boolean;
  };
  llmUsed: boolean;
  modelUsed: string;
  summary: string;
}

interface RetrievedDeepDiveItem {
  sourceId: string;
  adapter: string;
  category: SourceCategoryIdV4;
  url: string;
  normalizedUrl: string;
  title: string;
  observedAt: string;
  epistemicClass: EpistemicClassV4;
  excerpt: string;
  fullText: string;
  hasPricingSignal?: boolean;
}

interface ExtractedGroundedSignal {
  category: 'funding' | 'hiring' | 'product' | 'distribution' | 'founder' | 'regulatory' | 'market_chatter';
  summary: string;
  sourceUrl: string;
  epistemicClass: EpistemicClassV4;
  criterionKey?: RubricCriterionKey | null;
  assessedRating?: 1 | 2 | 3 | 4 | 5 | null;
}

interface StructuredExtractionOutput {
  businessSummary: string;
  founderSummary: string;
  stage: string;
  pricingModel: string | null;
  extractedSignals: ExtractedGroundedSignal[];
  remainingUnknowns: string[];
  resolvedUnknownPatterns: string[];
}

const FIRECRAWL_TIMEOUT_MS = 8_500;
const EXA_TIMEOUT_MS = 8_000;
const TAVILY_TIMEOUT_MS = 8_000;
const HTML_FALLBACK_TIMEOUT_MS = 8_000;
const LLM_TIMEOUT_MS = 14_000;

const VERIFIED_STATUTORY_HOSTS = [
  'sec.gov',
  'mca.gov.in',
  'uspto.gov',
  'patents.google.com',
  'wipo.int',
  'fda.gov',
  'fssai.gov.in',
  'sebi.gov.in',
  'rbi.org.in',
  'bis.gov.in',
  'companieshouse.gov.uk',
  'clinicaltrials.gov',
];

const PR_WIRE_HOSTS = ['prnewswire.com', 'businesswire.com', 'globenewswire.com', 'accesswire.com'];
const JOB_BOARD_HOSTS = [
  'greenhouse.io',
  'lever.co',
  'ashbyhq.com',
  'wellfound.com',
  'angel.co',
  'workable.com',
  'naukri.com',
  'indeed.com',
  'linkedin.com/jobs',
];

function hashId(prefix: string, parts: string[]): string {
  const digest = crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 12);
  return `${prefix}_${digest}`;
}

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

function extractHost(rawUrl?: string): string {
  if (!rawUrl) return '';
  try {
    return new URL(rawUrl.trim()).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function normalizeIncomingWebsiteUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  // Preserve explicit schemes (including non-http schemes so assertSafeExternalUrl rejects them!)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function clampEpistemicToSource(
  proposed: EpistemicClassV4 | string | undefined,
  sourceEpistemic: EpistemicClassV4
): EpistemicClassV4 {
  const validClasses = Object.keys(EPISTEMIC_CLASS_META) as EpistemicClassV4[];
  const candidate =
    proposed && validClasses.includes(proposed as EpistemicClassV4)
      ? (proposed as EpistemicClassV4)
      : sourceEpistemic;
  const srcTier = EPISTEMIC_CLASS_META[sourceEpistemic]?.tier ?? 5;
  const candTier = EPISTEMIC_CLASS_META[candidate]?.tier ?? 5;
  // Lower tier number = stronger epistemic claim; NEVER let LLM upgrade epistemic authority above source!
  return candTier < srcTier ? sourceEpistemic : candidate;
}

function classifyRetrievedUrl(
  url: string,
  title: string,
  text: string,
  companyDomainHost: string
): { category: SourceCategoryIdV4; epistemicClass: EpistemicClassV4 } {
  const host = extractHost(url);
  const lowerUrl = url.toLowerCase();
  const combined = `${title} ${text}`.toLowerCase();

  if (VERIFIED_STATUTORY_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    if (host.includes('patent') || host.includes('uspto') || host.includes('wipo')) {
      return { category: 'patents_ip', epistemicClass: 'independently_verified_fact' };
    }
    return { category: 'regulatory_filings', epistemicClass: 'independently_verified_fact' };
  }

  if (companyDomainHost && (host === companyDomainHost || host.endsWith(`.${companyDomainHost}`))) {
    if (/\/(careers|jobs|hiring)\b/i.test(lowerUrl)) {
      return { category: 'job_postings_hiring', epistemicClass: 'company_reported_information' };
    }
    if (/\/(pricing|plans|shop|products|collections)\b/i.test(lowerUrl)) {
      return { category: 'pricing_channel_checks', epistemicClass: 'company_reported_information' };
    }
    return { category: 'company_websites_catalogues', epistemicClass: 'company_reported_information' };
  }

  if (JOB_BOARD_HOSTS.some((h) => lowerUrl.includes(h))) {
    return { category: 'job_postings_hiring', epistemicClass: 'company_reported_information' };
  }

  if (PR_WIRE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    return { category: 'press_releases_syndication', epistemicClass: 'company_reported_information' };
  }

  if (/\b(hiring|open\s+roles|careers|job\s+opening)\b/i.test(combined)) {
    return { category: 'job_postings_hiring', epistemicClass: 'company_reported_information' };
  }

  if (/\b(amazon\.|flipkart\.|blinkit\.|zepto|nykaa\.|g2\.com|capterra\.com)\b/i.test(host)) {
    return { category: 'ecommerce_marketplaces', epistemicClass: 'secondary_estimate' };
  }

  return { category: 'news_trade_press', epistemicClass: 'secondary_estimate' };
}

function isRelevantToCompany(
  companyName: string,
  companyDomainHost: string,
  url: string,
  title: string,
  text: string
): boolean {
  const haystack = `${url} ${title} ${text}`.toLowerCase();
  const cleanName = companyName.trim().toLowerCase();
  if (cleanName.length >= 3 && haystack.includes(cleanName)) {
    return true;
  }
  const tokens = cleanName
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['the', 'inc', 'ltd', 'labs', 'pvt', 'india', 'tech'].includes(t));
  if (tokens.length > 0 && tokens.every((t) => haystack.includes(t))) {
    return true;
  }
  if (companyDomainHost) {
    const root = companyDomainHost.split('.')[0];
    if (root && root.length >= 3 && haystack.includes(root)) {
      return true;
    }
  }
  return false;
}

/* -------------------------------------------------------------------------- */
/* Parallel Intelligence Adapters (Firecrawl + Exa + Tavily + SSRF HTML)      */
/* -------------------------------------------------------------------------- */

async function runFirecrawlOrHtmlAdapter(
  rawWebsiteUrl: string | undefined,
  disableLiveNetwork: boolean
): Promise<{
  items: RetrievedDeepDiveItem[];
  statuses: DeepDiveAdapterStatusV5[];
}> {
  if (!rawWebsiteUrl) {
    return {
      items: [],
      statuses: [
        {
          adapter: 'firecrawl',
          label: 'Firecrawl',
          status: 'skipped',
          itemsCount: 0,
          latencyMs: 0,
          note: 'No websiteUrl on company profile to scrape.',
        },
      ],
    };
  }

  if (disableLiveNetwork) {
    return {
      items: [],
      statuses: [
        {
          adapter: 'firecrawl',
          label: 'Firecrawl',
          status: 'offline_disabled',
          itemsCount: 0,
          latencyMs: 0,
          note: 'Live network disabled for deterministic offline run.',
        },
      ],
    };
  }

  const started = Date.now();
  let safeTargetUrl: URL;
  try {
    safeTargetUrl = await assertSafeExternalUrl(rawWebsiteUrl);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SSRF_BLOCKED';
    return {
      items: [],
      statuses: [
        {
          adapter: 'firecrawl',
          label: 'Firecrawl',
          status: 'blocked_ssrf',
          itemsCount: 0,
          latencyMs: Date.now() - started,
          note: msg,
        },
      ],
    };
  }

  const targetStr = safeTargetUrl.toString();
  const firecrawlKey = process.env.FIRECRAWL_API_KEY?.trim();
  const now = new Date().toISOString();

  if (firecrawlKey) {
    const res = await safeFetchExternal('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${firecrawlKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        url: targetStr,
        formats: ['markdown'],
        onlyMainContent: true,
      }),
      timeoutMs: FIRECRAWL_TIMEOUT_MS,
      maxBytes: 450_000,
    });

    if (res.ok && res.body) {
      try {
        const parsed = JSON.parse(res.body) as {
          success?: boolean;
          data?: {
            markdown?: string;
            metadata?: { title?: string; description?: string; sourceURL?: string };
          };
        };
        const markdown = (parsed.data?.markdown || '').trim();
        const desc = (parsed.data?.metadata?.description || '').trim();
        const title = (parsed.data?.metadata?.title || safeTargetUrl.hostname).trim();
        const sourceUrl = parsed.data?.metadata?.sourceURL || targetStr;
        if (markdown.length >= 40 || desc.length >= 20) {
          const cleanText = markdown || desc;
          const hasPricingSignal =
            /\b(price|pricing|mrp|₹\s*\d|\$\s*\d|subscribe|subscription|per\s+month|\/mo|plan|starter|enterprise|pack\s+of|add\s+to\s+cart)\b/i.test(
              cleanText
            );
          const items: RetrievedDeepDiveItem[] = [
            {
              sourceId: hashId('src_fc', [sourceUrl, title]),
              adapter: 'firecrawl_scrape',
              category: 'company_websites_catalogues',
              url: sourceUrl,
              normalizedUrl: normalizeUrlForMatch(sourceUrl),
              title: `${title} (Firecrawl Scrape)`,
              observedAt: now,
              epistemicClass: 'company_reported_information',
              excerpt: (desc || cleanText).replace(/\s+/g, ' ').trim().slice(0, 460),
              fullText: cleanText.slice(0, 5500),
              hasPricingSignal,
            },
          ];

          if (hasPricingSignal) {
            const pricingSnippetMatch = cleanText.match(
              /.{0,80}(?:price|pricing|mrp|₹\s*\d|\$\s*\d|subscribe|subscription|\/mo|enterprise\s+plan).{0,160}/i
            );
            const pricingExcerpt = pricingSnippetMatch
              ? pricingSnippetMatch[0].replace(/\s+/g, ' ').trim()
              : 'Public pricing, subscription, or SKU pack architecture observed on company website.';
            items.push({
              sourceId: hashId('src_fcp', [sourceUrl, 'pricing']),
              adapter: 'firecrawl_pricing',
              category: 'pricing_channel_checks',
              url: sourceUrl,
              normalizedUrl: normalizeUrlForMatch(sourceUrl),
              title: `${title} — Pricing & Pack Signal`,
              observedAt: now,
              epistemicClass: 'company_reported_information',
              excerpt: pricingExcerpt.slice(0, 380),
              fullText: pricingExcerpt,
              hasPricingSignal: true,
            });
          }

          return {
            items,
            statuses: [
              {
                adapter: 'firecrawl',
                label: 'Firecrawl',
                status: 'ok',
                itemsCount: items.length,
                latencyMs: Date.now() - started,
                note: `Firecrawl extracted ${cleanText.length} chars from ${safeTargetUrl.hostname}${hasPricingSignal ? ' (pricing signals detected)' : ''}.`,
              },
            ],
          };
        }
      } catch {
        // Fall through to SSRF HTML fallback below
      }
    }

    // Firecrawl degraded/empty -> graceful SSRF HTML fallback
    const htmlStarted = Date.now();
    const htmlFallback = await fetchCompanyMetadataUrl(targetStr, {
      timeoutMs: HTML_FALLBACK_TIMEOUT_MS,
    });
    const htmlItems: RetrievedDeepDiveItem[] = htmlFallback.item
      ? [
          {
            sourceId: htmlFallback.item.id,
            adapter: 'ssrf_company_metadata',
            category: htmlFallback.item.category,
            url: htmlFallback.item.url,
            normalizedUrl: normalizeUrlForMatch(htmlFallback.item.url),
            title: htmlFallback.item.title,
            observedAt: htmlFallback.item.retrievedAt,
            epistemicClass: htmlFallback.item.epistemicClass,
            excerpt: htmlFallback.item.excerpt,
            fullText: htmlFallback.item.excerpt,
            hasPricingSignal: Boolean(htmlFallback.item.metadata?.hasPricingSignal),
          },
        ]
      : [];

    return {
      items: htmlItems,
      statuses: [
        {
          adapter: 'firecrawl',
          label: 'Firecrawl',
          status: htmlItems.length > 0 ? 'fallback' : 'degraded',
          itemsCount: htmlItems.length,
          latencyMs: Date.now() - started,
          note:
            htmlItems.length > 0
              ? `Firecrawl returned HTTP ${res.status || 'timeout'}; fell back cleanly to SSRF HTML (${htmlFallback.note}).`
              : `Firecrawl failed (${res.error || `HTTP ${res.status}`}) and SSRF HTML fallback returned 0 items.`,
        },
        ...(htmlItems.length > 0
          ? [
              {
                adapter: 'ssrf_html' as const,
                label: 'SSRF HTML',
                status: 'ok' as const,
                itemsCount: htmlItems.length,
                latencyMs: Date.now() - htmlStarted,
                note: htmlFallback.note,
              },
            ]
          : []),
      ],
    };
  }

  // FIRECRAWL_API_KEY not set -> direct SSRF HTML fallback
  const htmlRes = await fetchCompanyMetadataUrl(targetStr, {
    timeoutMs: HTML_FALLBACK_TIMEOUT_MS,
  });
  const items: RetrievedDeepDiveItem[] = htmlRes.item
    ? [
        {
          sourceId: htmlRes.item.id,
          adapter: 'ssrf_company_metadata',
          category: htmlRes.item.category,
          url: htmlRes.item.url,
          normalizedUrl: normalizeUrlForMatch(htmlRes.item.url),
          title: htmlRes.item.title,
          observedAt: htmlRes.item.retrievedAt,
          epistemicClass: htmlRes.item.epistemicClass,
          excerpt: htmlRes.item.excerpt,
          fullText: htmlRes.item.excerpt,
          hasPricingSignal: Boolean(htmlRes.item.metadata?.hasPricingSignal),
        },
      ]
    : [];

  return {
    items,
    statuses: [
      {
        adapter: 'firecrawl',
        label: 'Firecrawl',
        status: items.length > 0 ? 'fallback' : htmlRes.status === 'blocked_ssrf' ? 'blocked_ssrf' : 'unconnected',
        itemsCount: items.length,
        latencyMs: Date.now() - started,
        note:
          items.length > 0
            ? `FIRECRAWL_API_KEY not set; used SSRF HTML fallback (${htmlRes.note}).`
            : `FIRECRAWL_API_KEY not set and SSRF HTML fallback degraded (${htmlRes.note}).`,
      },
    ],
  };
}

async function runExaCompanyAdapter(
  companyName: string,
  sector: string,
  geography: string,
  companyDomainHost: string,
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedDeepDiveItem[]; status: DeepDiveAdapterStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        adapter: 'exa',
        label: 'Exa',
        status: 'offline_disabled',
        itemsCount: 0,
        latencyMs: 0,
        note: 'Live network disabled for deterministic offline run.',
      },
    };
  }

  const exaKey = process.env.EXA_API_KEY?.trim();
  if (!exaKey) {
    return {
      items: [],
      status: {
        adapter: 'exa',
        label: 'Exa',
        status: 'unconnected',
        itemsCount: 0,
        latencyMs: 0,
        note: 'EXA_API_KEY not configured; returned 0 items honestly.',
      },
    };
  }

  const started = Date.now();
  const query = `"${companyName}" ${sector && sector !== 'General' && sector !== 'Venture' ? sector : ''} funding OR founder OR product launch OR distribution OR hiring ${geography && geography !== 'Global' ? geography : ''}`.replace(/\s+/g, ' ').trim();

  const res = await safeFetchExternal('https://api.exa.ai/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': exaKey,
    },
    body: JSON.stringify({
      query,
      numResults: 6,
      type: 'auto',
      contents: { text: { maxCharacters: 1100 } },
    }),
    timeoutMs: EXA_TIMEOUT_MS,
    maxBytes: 400_000,
  });

  if (!res.ok) {
    return {
      items: [],
      status: {
        adapter: 'exa',
        label: 'Exa',
        status: 'degraded',
        itemsCount: 0,
        latencyMs: Date.now() - started,
        note: `Exa search failed (${res.error || `HTTP ${res.status}`}).`,
      },
    };
  }

  try {
    const data = JSON.parse(res.body) as {
      results?: Array<{
        title?: string;
        url?: string;
        text?: string;
        publishedDate?: string;
      }>;
    };
    const now = new Date().toISOString();
    const items: RetrievedDeepDiveItem[] = [];

    for (const r of data.results ?? []) {
      const url = (r.url || '').trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const title = (r.title || url).trim();
      const text = (r.text || title).replace(/\s+/g, ' ').trim();
      if (!isRelevantToCompany(companyName, companyDomainHost, url, title, text)) continue;

      const classified = classifyRetrievedUrl(url, title, text, companyDomainHost);
      items.push({
        sourceId: hashId('src_exa', [url, title]),
        adapter: 'exa_neural_deep_dive',
        category: classified.category,
        url,
        normalizedUrl: normalizeUrlForMatch(url),
        title,
        observedAt: r.publishedDate ? r.publishedDate.slice(0, 10) : now,
        epistemicClass: classified.epistemicClass,
        excerpt: text.slice(0, 440),
        fullText: text.slice(0, 1100),
      });
    }

    return {
      items,
      status: {
        adapter: 'exa',
        label: 'Exa',
        status: 'ok',
        itemsCount: items.length,
        latencyMs: Date.now() - started,
        note: `Exa neural search matched ${items.length} relevant source(s) for ${companyName}.`,
      },
    };
  } catch {
    return {
      items: [],
      status: {
        adapter: 'exa',
        label: 'Exa',
        status: 'degraded',
        itemsCount: 0,
        latencyMs: Date.now() - started,
        note: 'Exa returned unparseable JSON.',
      },
    };
  }
}

async function runTavilyCompanyAdapter(
  companyName: string,
  sector: string,
  geography: string,
  companyDomainHost: string,
  disableLiveNetwork: boolean
): Promise<{ items: RetrievedDeepDiveItem[]; status: DeepDiveAdapterStatusV5 }> {
  if (disableLiveNetwork) {
    return {
      items: [],
      status: {
        adapter: 'tavily',
        label: 'Tavily',
        status: 'offline_disabled',
        itemsCount: 0,
        latencyMs: 0,
        note: 'Live network disabled for deterministic offline run.',
      },
    };
  }

  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (!tavilyKey) {
    return {
      items: [],
      status: {
        adapter: 'tavily',
        label: 'Tavily',
        status: 'unconnected',
        itemsCount: 0,
        latencyMs: 0,
        note: 'TAVILY_API_KEY not configured; returned 0 items honestly.',
      },
    };
  }

  const started = Date.now();
  const query = `"${companyName}" ${sector && sector !== 'General' && sector !== 'Venture' ? sector : ''} ${geography && geography !== 'Global' ? geography : ''} funding founder product pricing distribution`.replace(/\s+/g, ' ').trim();

  const res = await safeFetchExternal('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: tavilyKey,
      query,
      max_results: 5,
      search_depth: 'basic',
    }),
    timeoutMs: TAVILY_TIMEOUT_MS,
    maxBytes: 400_000,
  });

  if (!res.ok) {
    return {
      items: [],
      status: {
        adapter: 'tavily',
        label: 'Tavily',
        status: 'degraded',
        itemsCount: 0,
        latencyMs: Date.now() - started,
        note: `Tavily search failed (${res.error || `HTTP ${res.status}`}).`,
      },
    };
  }

  try {
    const data = JSON.parse(res.body) as {
      results?: Array<{
        title?: string;
        url?: string;
        content?: string;
        published_date?: string;
      }>;
    };
    const now = new Date().toISOString();
    const items: RetrievedDeepDiveItem[] = [];

    for (const r of data.results ?? []) {
      const url = (r.url || '').trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const title = (r.title || url).trim();
      const text = (r.content || title).replace(/\s+/g, ' ').trim();
      if (!isRelevantToCompany(companyName, companyDomainHost, url, title, text)) continue;

      const classified = classifyRetrievedUrl(url, title, text, companyDomainHost);
      items.push({
        sourceId: hashId('src_tav', [url, title]),
        adapter: 'tavily_deep_dive',
        category: classified.category,
        url,
        normalizedUrl: normalizeUrlForMatch(url),
        title,
        observedAt: r.published_date ? r.published_date.slice(0, 10) : now,
        epistemicClass: classified.epistemicClass,
        excerpt: text.slice(0, 440),
        fullText: text.slice(0, 1100),
      });
    }

    return {
      items,
      status: {
        adapter: 'tavily',
        label: 'Tavily',
        status: 'ok',
        itemsCount: items.length,
        latencyMs: Date.now() - started,
        note: `Tavily backup search matched ${items.length} relevant source(s) for ${companyName}.`,
      },
    };
  } catch {
    return {
      items: [],
      status: {
        adapter: 'tavily',
        label: 'Tavily',
        status: 'degraded',
        itemsCount: 0,
        latencyMs: Date.now() - started,
        note: 'Tavily returned unparseable JSON.',
      },
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Structured Signal Extraction (Gemini Direct -> OpenRouter -> Deterministic)*/
/* -------------------------------------------------------------------------- */

function deterministicExtractSignals(
  profile: CompanyIntelligenceProfileV4,
  retrievedItems: RetrievedDeepDiveItem[]
): StructuredExtractionOutput {
  const extractedSignals: ExtractedGroundedSignal[] = [];
  let businessSummary = '';
  let founderSummary = '';
  let stage = profile.stage || 'Unknown';
  let pricingModel: string | null = null;
  const resolvedUnknownPatterns: string[] = [];

  for (const item of retrievedItems) {
    const combined = `${item.title}. ${item.fullText}`;

    // Business summary from company website if richer
    if (
      (item.adapter === 'firecrawl_scrape' || item.adapter === 'ssrf_company_metadata') &&
      item.excerpt.length > businessSummary.length
    ) {
      businessSummary = item.excerpt.slice(0, 360);
    }

    // Funding / Stage detection
    const fundingMatch = combined.match(
      /[^.?!\n]{0,70}\b(raised|raises|secured|closed|seed\s+round|pre[- ]seed|series\s+[a-d]|funding\s+round|valuation)\b[^.?!\n]{0,110}/i
    );
    if (fundingMatch) {
      const snippet = fundingMatch[0].replace(/\s+/g, ' ').trim();
      const stageMatch = snippet.match(/\b(pre[- ]seed|seed|pre[- ]series\s*a|series\s+[a-d])\b/i);
      if (stageMatch && (!stage || /^unknown$/i.test(stage))) {
        stage = stageMatch[1].replace(/\b\w/g, (ch) => ch.toUpperCase());
      }
      extractedSignals.push({
        category: 'funding',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: 'VF',
        assessedRating: 3,
      });
    }

    // Founder background detection
    const founderMatch = combined.match(
      /[^.?!\n]{0,60}\b(founded\s+by|co-founded\s+by|founder(?:s)?|co-founder(?:s)?|ceo|cto)\b[^.?!\n]{0,120}/i
    );
    if (founderMatch) {
      const snippet = founderMatch[0].replace(/\s+/g, ' ').trim();
      if (snippet.length > founderSummary.length) {
        founderSummary = snippet.slice(0, 240);
      }
      extractedSignals.push({
        category: 'founder',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: 'FM',
        assessedRating: 3,
      });
    }

    // Pricing / Distribution channel detection
    const distMatch = combined.match(
      /[^.?!\n]{0,60}\b(pricing|subscription|mrp|blinkit|zepto|amazon|flipkart|nykaa|retail\s+stores?|omnichannel|clinics?|pharmacies|enterprise\s+customers?|distributors?|channel\s+partners?)\b[^.?!\n]{0,110}/i
    );
    if (distMatch || item.hasPricingSignal) {
      const snippet = distMatch
        ? distMatch[0].replace(/\s+/g, ' ').trim()
        : `Public website pricing/catalog structure observed at ${extractHost(item.url)}.`;
      if (!pricingModel && /\b(pricing|subscription|mrp|₹|\$|plan)\b/i.test(snippet)) {
        pricingModel = snippet.slice(0, 160);
      }
      extractedSignals.push({
        category: 'distribution',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: 'DA',
        assessedRating: 3,
      });
    }

    // Hiring / Org expansion detection
    const hiringMatch = combined.match(
      /[^.?!\n]{0,50}\b(hiring|open\s+roles|careers|recruiting|headcount|expanding\s+(?:its\s+)?team)\b[^.?!\n]{0,100}/i
    );
    if (hiringMatch || item.category === 'job_postings_hiring') {
      const snippet = (hiringMatch?.[0] || item.excerpt).replace(/\s+/g, ' ').trim();
      extractedSignals.push({
        category: 'hiring',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: null,
        assessedRating: null,
      });
    }

    // Regulatory / IP / Patents detection
    const regMatch = combined.match(
      /[^.?!\n]{0,60}\b(patent|fssai|bis\b|fda\b|sebi|rbi|sec\s+form|mca\b|hallmark|iso\s+\d|soc\s*2|hipaa|certified|regulatory\s+approval)\b[^.?!\n]{0,110}/i
    );
    if (regMatch || item.category === 'regulatory_filings' || item.category === 'patents_ip') {
      const snippet = (regMatch?.[0] || item.excerpt).replace(/\s+/g, ' ').trim();
      extractedSignals.push({
        category: item.epistemicClass === 'independently_verified_fact' ? 'regulatory' : 'product',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: 'CA',
        assessedRating: item.epistemicClass === 'independently_verified_fact' ? 4 : 3,
      });
    }

    // Product / Launch detection (if not already rich)
    const prodMatch = combined.match(
      /[^.?!\n]{0,60}\b(launched|launches|product\s+line|platform|sku|formulation|proprietary|flagship|new\s+feature)\b[^.?!\n]{0,110}/i
    );
    if (prodMatch) {
      const snippet = prodMatch[0].replace(/\s+/g, ' ').trim();
      extractedSignals.push({
        category: 'product',
        summary: snippet.slice(0, 220),
        sourceUrl: item.url,
        epistemicClass: item.epistemicClass,
        criterionKey: 'MO',
        assessedRating: 3,
      });
    }
  }

  if (retrievedItems.some((i) => i.hasPricingSignal)) {
    resolvedUnknownPatterns.push('Public pricing');
  }

  const remainingUnknowns = [
    'Audited net revenue (separated from GMV)',
    'Gross margin & channel contribution P&L',
    '12-month full-price cohort repeat / NRR and blended CAC',
    'Verified cap table & live round entry valuation',
  ];

  return {
    businessSummary,
    founderSummary,
    stage,
    pricingModel,
    extractedSignals: deduplicateExtractedSignals(extractedSignals).slice(0, 12),
    remainingUnknowns,
    resolvedUnknownPatterns,
  };
}

function deduplicateExtractedSignals(signals: ExtractedGroundedSignal[]): ExtractedGroundedSignal[] {
  const seen = new Set<string>();
  const out: ExtractedGroundedSignal[] = [];
  for (const s of signals) {
    const key = `${s.category}|${normalizeUrlForMatch(s.sourceUrl)}|${s.summary.toLowerCase().slice(0, 80)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

const ALLOWED_SIGNAL_CATEGORIES = new Set<ExtractedGroundedSignal['category']>([
  'funding',
  'hiring',
  'product',
  'distribution',
  'founder',
  'regulatory',
  'market_chatter',
]);

const ALLOWED_CRITERIA = new Set<RubricCriterionKey>(['RQ', 'MO', 'UE', 'CA', 'FM', 'DA', 'VF']);

async function extractStructuredSignalsWithLlm(params: {
  profile: CompanyIntelligenceProfileV4;
  retrievedItems: RetrievedDeepDiveItem[];
  disableLiveLlm: boolean;
}): Promise<{
  extraction: StructuredExtractionOutput;
  llmUsed: boolean;
  modelUsed: string;
  status: DeepDiveAdapterStatusV5;
}> {
  const { profile, retrievedItems, disableLiveLlm } = params;
  const deterministic = deterministicExtractSignals(profile, retrievedItems);

  if (retrievedItems.length === 0) {
    return {
      extraction: deterministic,
      llmUsed: false,
      modelUsed: 'deterministic_no_new_sources',
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'skipped',
        itemsCount: 0,
        latencyMs: 0,
        note: 'Skipped LLM extraction because live adapters returned 0 new sources (zero fabrication guarantee).',
        modelUsed: 'deterministic_no_new_sources',
      },
    };
  }

  if (disableLiveLlm) {
    return {
      extraction: deterministic,
      llmUsed: false,
      modelUsed: 'deterministic_local',
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'offline_disabled',
        itemsCount: deterministic.extractedSignals.length,
        latencyMs: 0,
        note: `Deterministic pattern extraction yielded ${deterministic.extractedSignals.length} grounded signal(s).`,
        modelUsed: 'deterministic_local',
      },
    };
  }

  const started = Date.now();
  const hasGemini = isGeminiDirectConfigured();
  const hasOpenRouter = isOpenRouterConfigured();

  if (!hasGemini && !hasOpenRouter) {
    return {
      extraction: deterministic,
      llmUsed: false,
      modelUsed: 'deterministic_local',
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'unconnected',
        itemsCount: deterministic.extractedSignals.length,
        latencyMs: 0,
        note: `GEMINI_API_KEY not configured; deterministic fallback extracted ${deterministic.extractedSignals.length} grounded signal(s).`,
        modelUsed: 'deterministic_local',
      },
    };
  }

  // Build strict URL lookup map so ANY claim without an exact retrieved source URL is stripped!
  const retrievedByNormUrl = new Map<string, RetrievedDeepDiveItem>();
  for (const item of retrievedItems) {
    retrievedByNormUrl.set(item.normalizedUrl, item);
  }

  const sourcesContext = retrievedItems
    .slice(0, 10)
    .map(
      (item, idx) =>
        `[S${idx + 1}] URL: ${item.url}\nAdapter: ${item.adapter} | Category: ${item.category} | EpistemicCeiling: ${item.epistemicClass}\nTitle: ${item.title}\nContent: ${item.fullText.slice(0, 950)}`
    )
    .join('\n\n');

  const systemPrompt = [
    'You are an institutional venture capital diligence analyst extracting STRICTLY GROUNDED company signals.',
    'ZERO FABRICATION RULE: Extract ONLY facts explicitly present in the provided sources [S1..SN]. Never invent revenue, funding rounds, investors, founders, metrics, or URLs.',
    'VERBATIM URL RULE: Every item in extractedSignals MUST copy an exact URL verbatim from the provided source list. Any claim without a real provided URL will be discarded.',
    'EPISTEMIC HONESTY: Do not claim audited financials or independently_verified_fact unless the source is an official statutory filing or patent registry. Website marketing is company_reported_information; press is secondary_estimate.',
    'Never score RQ (Revenue Quality) or UE (Unit Economics) unless audited filings or explicit primary margin/cohort data appear in the sources.',
    'Return ONLY valid JSON matching the requested schema.',
  ].join(' ');

  const userPrompt = `Company: ${profile.companyName}
Sector: ${profile.sector} | Geography: ${profile.geography} | Current Stage: ${profile.stage}
Existing Business Summary: ${profile.businessSummary || 'None'}
Existing Founder Summary: ${profile.founderSummary || 'None'}

Retrieved Sources:
${sourcesContext}

Return strict JSON:
{
  "businessSummary": "concise factual 1-2 sentence summary grounded strictly in sources (or empty string if sources add nothing)",
  "founderSummary": "factual founder/team background grounded strictly in sources (or empty string if absent)",
  "stage": "observed funding stage (e.g. Pre-Seed, Seed, Series A) or Unknown",
  "pricingModel": "observed pricing/pack/plan structure from sources or null",
  "extractedSignals": [
    {
      "category": "funding | hiring | product | distribution | founder | regulatory | market_chatter",
      "summary": "specific factual finding strictly grounded in the cited source",
      "sourceUrl": "EXACT verbatim URL from Retrieved Sources",
      "epistemicClass": "independently_verified_fact | primary_source_statement | company_reported_information | founder_reported_information | secondary_estimate | analytical_inference",
      "criterionKey": "RQ | MO | UE | CA | FM | DA | VF | null",
      "assessedRating": 1 to 5 or null
    }
  ],
  "remainingUnknowns": ["list of critical diligence items still unverified in sources"]
}`;

  let rawText = '';
  let modelUsed = '';

  if (hasGemini) {
    const geminiRes = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.fast,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1400,
      jsonMode: true,
      timeoutMs: LLM_TIMEOUT_MS,
    });
    if (geminiRes.ok && geminiRes.text) {
      rawText = geminiRes.text;
      modelUsed = geminiRes.modelUsed;
    }
  }

  if (!rawText && hasOpenRouter) {
    const orRes = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      systemPrompt,
      userPrompt,
      temperature: 0.1,
      maxTokens: 1400,
      jsonMode: true,
      timeoutMs: LLM_TIMEOUT_MS,
    });
    if (orRes.ok && orRes.text) {
      rawText = orRes.text;
      modelUsed = orRes.modelUsed;
    }
  }

  if (!rawText) {
    return {
      extraction: deterministic,
      llmUsed: false,
      modelUsed: 'deterministic_fallback',
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'fallback',
        itemsCount: deterministic.extractedSignals.length,
        latencyMs: Date.now() - started,
        note: `Live LLM unavailable/timed out; deterministic extractor produced ${deterministic.extractedSignals.length} grounded signal(s).`,
        modelUsed: 'deterministic_fallback',
      },
    };
  }

  try {
    const cleaned = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as {
      businessSummary?: unknown;
      founderSummary?: unknown;
      stage?: unknown;
      pricingModel?: unknown;
      extractedSignals?: Array<{
        category?: unknown;
        summary?: unknown;
        sourceUrl?: unknown;
        epistemicClass?: unknown;
        criterionKey?: unknown;
        assessedRating?: unknown;
      }>;
      remainingUnknowns?: unknown;
    };

    const validatedSignals: ExtractedGroundedSignal[] = [];
    let strippedUngroundedCount = 0;

    for (const rawSig of Array.isArray(parsed.extractedSignals) ? parsed.extractedSignals : []) {
      const rawUrl = typeof rawSig.sourceUrl === 'string' ? rawSig.sourceUrl.trim() : '';
      const summary = typeof rawSig.summary === 'string' ? rawSig.summary.replace(/\s+/g, ' ').trim() : '';
      if (!rawUrl || summary.length < 10) {
        strippedUngroundedCount += 1;
        continue;
      }

      // STRICT VERBATIM URL GROUNDING: Must match an actual retrieved source!
      const matchedSource = retrievedByNormUrl.get(normalizeUrlForMatch(rawUrl));
      if (!matchedSource) {
        strippedUngroundedCount += 1;
        continue;
      }

      const rawCat = typeof rawSig.category === 'string' ? rawSig.category.trim().toLowerCase() : 'product';
      const category = ALLOWED_SIGNAL_CATEGORIES.has(rawCat as ExtractedGroundedSignal['category'])
        ? (rawCat as ExtractedGroundedSignal['category'])
        : 'product';

      const epistemicClass = clampEpistemicToSource(
        typeof rawSig.epistemicClass === 'string' ? rawSig.epistemicClass.trim() : undefined,
        matchedSource.epistemicClass
      );

      let criterionKey: RubricCriterionKey | null =
        typeof rawSig.criterionKey === 'string' &&
        ALLOWED_CRITERIA.has(rawSig.criterionKey.trim().toUpperCase() as RubricCriterionKey)
          ? (rawSig.criterionKey.trim().toUpperCase() as RubricCriterionKey)
          : null;

      // Enforce Evidence Scoring 2.0 integrity: never score RQ or UE without statutory/primary audited backing!
      if (
        (criterionKey === 'RQ' || criterionKey === 'UE') &&
        epistemicClass !== 'independently_verified_fact' &&
        epistemicClass !== 'primary_source_statement'
      ) {
        criterionKey = null;
      }

      let assessedRating: 1 | 2 | 3 | 4 | 5 | null = null;
      if (criterionKey && typeof rawSig.assessedRating === 'number' && Number.isFinite(rawSig.assessedRating)) {
        const maxAllowed =
          epistemicClass === 'independently_verified_fact'
            ? 5
            : epistemicClass === 'primary_source_statement'
              ? 4
              : 3;
        const clamped = Math.max(1, Math.min(maxAllowed, Math.round(rawSig.assessedRating)));
        assessedRating = clamped as 1 | 2 | 3 | 4 | 5;
      }

      validatedSignals.push({
        category,
        summary: summary.slice(0, 240),
        sourceUrl: matchedSource.url,
        epistemicClass,
        criterionKey,
        assessedRating,
      });
    }

    const mergedSignals = deduplicateExtractedSignals([
      ...validatedSignals,
      ...(validatedSignals.length === 0 ? deterministic.extractedSignals : []),
    ]).slice(0, 12);

    const remainingUnknowns = Array.isArray(parsed.remainingUnknowns)
      ? parsed.remainingUnknowns
          .filter((u): u is string => typeof u === 'string' && u.trim().length > 4)
          .map((u) => u.trim())
          .slice(0, 8)
      : deterministic.remainingUnknowns;

    const llmBiz =
      typeof parsed.businessSummary === 'string' && parsed.businessSummary.trim().length >= 20
        ? parsed.businessSummary.trim().slice(0, 420)
        : deterministic.businessSummary;

    const llmFounder =
      typeof parsed.founderSummary === 'string' && parsed.founderSummary.trim().length >= 16
        ? parsed.founderSummary.trim().slice(0, 320)
        : deterministic.founderSummary;

    const llmStage =
      typeof parsed.stage === 'string' &&
      parsed.stage.trim() &&
      !/^unknown$/i.test(parsed.stage.trim())
        ? parsed.stage.trim()
        : deterministic.stage;

    const llmPricing =
      typeof parsed.pricingModel === 'string' && parsed.pricingModel.trim().length >= 4
        ? parsed.pricingModel.trim().slice(0, 200)
        : deterministic.pricingModel;

    return {
      extraction: {
        businessSummary: llmBiz,
        founderSummary: llmFounder,
        stage: llmStage,
        pricingModel: llmPricing,
        extractedSignals: mergedSignals,
        remainingUnknowns:
          remainingUnknowns.length > 0 ? remainingUnknowns : deterministic.remainingUnknowns,
        resolvedUnknownPatterns: deterministic.resolvedUnknownPatterns,
      },
      llmUsed: true,
      modelUsed,
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'ok',
        itemsCount: mergedSignals.length,
        latencyMs: Date.now() - started,
        note: `Grounded ${validatedSignals.length} signal(s) via ${modelUsed}${strippedUngroundedCount > 0 ? ` (${strippedUngroundedCount} ungrounded claim(s) stripped)` : ''}.`,
        modelUsed,
      },
    };
  } catch {
    return {
      extraction: deterministic,
      llmUsed: false,
      modelUsed: 'deterministic_fallback',
      status: {
        adapter: 'gemini',
        label: 'Gemini',
        status: 'fallback',
        itemsCount: deterministic.extractedSignals.length,
        latencyMs: Date.now() - started,
        note: `LLM JSON parse failed; fell back cleanly to deterministic extractor (${deterministic.extractedSignals.length} signal(s)).`,
        modelUsed: 'deterministic_fallback',
      },
    };
  }
}

function signalCategoryToSourceCategory(
  cat: ExtractedGroundedSignal['category'],
  epistemic: EpistemicClassV4
): SourceCategoryIdV4 {
  if (cat === 'regulatory') {
    return epistemic === 'independently_verified_fact'
      ? 'regulatory_filings'
      : 'litigation_enforcement_records';
  }
  if (cat === 'hiring') return 'job_postings_hiring';
  if (cat === 'distribution') return 'pricing_channel_checks';
  if (cat === 'funding') {
    return epistemic === 'independently_verified_fact'
      ? 'regulatory_filings'
      : 'news_trade_press';
  }
  if (cat === 'market_chatter') return 'news_trade_press';
  if (cat === 'founder') return 'company_websites_catalogues';
  return 'company_websites_catalogues';
}

/* -------------------------------------------------------------------------- */
/* Main Exported Entrypoint: runCompanyDeepDiveV5                             */
/* -------------------------------------------------------------------------- */

export async function runCompanyDeepDiveV5(
  principal: RequestPrincipal,
  input: CompanyDeepDiveInputV5
): Promise<CompanyDeepDiveResultV5> {
  const deepDiveAt = new Date().toISOString();
  const disableLiveNetwork = Boolean(input.disableLiveNetwork);
  const disableLiveLlm = Boolean(input.disableLiveLlm);

  // 1. Resolve or create living CompanyIntelligenceProfileV4
  let existingProfile: CompanyIntelligenceProfileV4 | null = null;
  if (input.profileId?.trim()) {
    existingProfile = await getCompanyProfile(principal, input.profileId.trim());
    if (!existingProfile && !input.companyName?.trim()) {
      throw new Error(`NOT_FOUND: Company profile "${input.profileId.trim()}" not found.`);
    }
  }

  const resolvedCompanyName =
    existingProfile?.companyName || input.companyName?.trim() || '';
  if (!resolvedCompanyName) {
    throw new Error('Either profileId or companyName is required for company deep-dive.');
  }

  const resolvedWebsiteUrl =
    normalizeIncomingWebsiteUrl(input.websiteUrl) || existingProfile?.websiteUrl;
  const resolvedSector =
    input.sector?.trim() || existingProfile?.sector || 'Venture';
  const resolvedGeography =
    input.geography?.trim() || existingProfile?.geography || 'India';

  if (!existingProfile) {
    existingProfile = await upsertCompanyProfile(principal, {
      companyName: resolvedCompanyName,
      websiteUrl: resolvedWebsiteUrl,
      sector: resolvedSector,
      geography: resolvedGeography,
    });
  }

  const beforeBreakdown =
    existingProfile.signalsBreakdown ?? classifyCompanySignalsV5(existingProfile);
  const verifiedBefore = beforeBreakdown.verifiedSignals.length;
  const unverifiedBefore = beforeBreakdown.unverifiedSignals.length;
  const evidenceBeforeCount = existingProfile.evidenceSources.length;
  const bandBefore: [number, number] | null = existingProfile.latestScoreV4
    ? [existingProfile.latestScoreV4.scoreBandLow, existingProfile.latestScoreV4.scoreBandHigh]
    : null;
  const oppQualBefore = existingProfile.latestScoreV4?.dimensions.opportunityQuality ?? null;
  const confBefore = existingProfile.latestScoreV4?.dimensions.evidenceConfidence ?? 0;

  const companyDomainHost = extractHost(resolvedWebsiteUrl);

  // 2. Run 3 parallel SSRF-guarded intelligence adapters (bounded 7–9s timeouts!)
  const [firecrawlRes, exaRes, tavilyRes] = await Promise.all([
    runFirecrawlOrHtmlAdapter(resolvedWebsiteUrl, disableLiveNetwork),
    runExaCompanyAdapter(
      resolvedCompanyName,
      resolvedSector,
      resolvedGeography,
      companyDomainHost,
      disableLiveNetwork
    ),
    runTavilyCompanyAdapter(
      resolvedCompanyName,
      resolvedSector,
      resolvedGeography,
      companyDomainHost,
      disableLiveNetwork
    ),
  ]);

  // Deduplicate retrieved items across Firecrawl + Exa + Tavily by (adapter, normalizedUrl)
  const retrievedItems: RetrievedDeepDiveItem[] = [];
  const seenUrlKeys = new Set<string>();
  for (const item of [...firecrawlRes.items, ...exaRes.items, ...tavilyRes.items]) {
    const dedupKey = `${item.category}|${item.normalizedUrl}`;
    if (seenUrlKeys.has(dedupKey)) continue;
    seenUrlKeys.add(dedupKey);
    retrievedItems.push(item);
  }

  // 3. Extract structured grounded signals via Gemini Direct -> OpenRouter -> Deterministic fallback
  const llmOut = await extractStructuredSignalsWithLlm({
    profile: existingProfile,
    retrievedItems,
    disableLiveLlm,
  });

  const adapterStatuses: DeepDiveAdapterStatusV5[] = [
    ...firecrawlRes.statuses,
    exaRes.status,
    tavilyRes.status,
    llmOut.status,
  ];

  // 4. Convert retrieved sources + grounded extracted signals into CompanyIntelligenceProfileV4 evidenceSources
  const newEvidenceSources: CompanyIntelligenceProfileV4['evidenceSources'] = [];
  for (const item of retrievedItems) {
    newEvidenceSources.push({
      sourceId: item.sourceId,
      adapter: item.adapter,
      category: item.category,
      url: item.url,
      title: item.title,
      observedAt: item.observedAt,
      epistemicClass: item.epistemicClass,
      excerpt: item.excerpt,
    });
  }

  for (const sig of llmOut.extraction.extractedSignals) {
    const srcCat = signalCategoryToSourceCategory(sig.category, sig.epistemicClass);
    newEvidenceSources.push({
      sourceId: hashId('src_ddsig', [sig.category, sig.sourceUrl, sig.summary.slice(0, 80)]),
      adapter: llmOut.llmUsed ? 'deep_dive_gemini' : 'deep_dive_deterministic',
      category: srcCat,
      url: sig.sourceUrl,
      title: `${resolvedCompanyName} — ${sig.category.replace('_', ' ')} signal`,
      observedAt: deepDiveAt,
      epistemicClass: sig.epistemicClass,
      excerpt: sig.summary,
    });
  }

  // Build candidate merged profile in memory to refresh signalsBreakdown & run Evidence Scoring 2.0
  const mergedEvidencePreview = [...existingProfile.evidenceSources, ...newEvidenceSources];
  const mergedMetrics: Record<string, unknown> = {
    ...existingProfile.observedMetrics,
    lastDeepDiveAt: deepDiveAt,
    deepDiveModelUsed: llmOut.modelUsed,
    deepDiveSourcesQueried: adapterStatuses.map((s) => `${s.adapter}:${s.status}`),
    ...(retrievedItems.some((i) => i.hasPricingSignal) || llmOut.extraction.pricingModel
      ? { hasPricingSignal: true }
      : {}),
    ...(llmOut.extraction.pricingModel ? { pricingModel: llmOut.extraction.pricingModel } : {}),
  };

  const mergedUnknowns = Array.from(
    new Set([...existingProfile.knownUnknowns, ...llmOut.extraction.remainingUnknowns])
  );

  const previewProfile: CompanyIntelligenceProfileV4 = {
    ...existingProfile,
    websiteUrl: resolvedWebsiteUrl || existingProfile.websiteUrl,
    sector: resolvedSector,
    geography: resolvedGeography,
    stage:
      llmOut.extraction.stage && !/^unknown$/i.test(llmOut.extraction.stage)
        ? llmOut.extraction.stage
        : existingProfile.stage,
    businessSummary: llmOut.extraction.businessSummary || existingProfile.businessSummary,
    founderSummary: llmOut.extraction.founderSummary || existingProfile.founderSummary,
    evidenceSources: mergedEvidencePreview,
    observedMetrics: mergedMetrics,
    knownUnknowns: mergedUnknowns,
  };
  previewProfile.signalsBreakdown = classifyCompanySignalsV5(previewProfile);

  // 5. Re-run Evidence Scoring 2.0 against active Fund DNA & Org Rubric (preserving team overrides!)
  const [fundDna, orgRubrics] = await Promise.all([
    getActiveFundDnaMandate(principal).catch(() => null),
    listOrgRubrics(principal).catch(() => []),
  ]);
  const activeRubric =
    orgRubrics[0] ??
    createDefaultRubric({
      orgId: principal.orgId,
      name: `${resolvedSector} Rubric`,
      createdBy: principal.email,
    });

  const scoringSubject = buildScoringSubjectFromProfile(previewProfile, resolvedSector);
  scoringSubject.teamOverrides = existingProfile.latestScoreV4?.overrides ?? [];

  // Add strictly grounded criterion packets from newly extracted deep-dive signals
  const existingPacketKeys = new Set(
    scoringSubject.evidencePackets.map((p) => `${p.criterionKey}|${p.evidenceId}`)
  );
  for (const sig of llmOut.extraction.extractedSignals) {
    if (!sig.criterionKey || !sig.assessedRating) continue;
    const evId = hashId('pkt_dd', [sig.criterionKey, sig.sourceUrl, sig.summary.slice(0, 60)]);
    const pkKey = `${sig.criterionKey}|${evId}`;
    if (existingPacketKeys.has(pkKey)) continue;
    existingPacketKeys.add(pkKey);
    const packet: CompanyCriterionEvidencePacketV4 = {
      criterionKey: sig.criterionKey,
      evidenceId: evId,
      epistemicClass: sig.epistemicClass,
      summary: sig.summary,
      assessedRating: sig.assessedRating,
      sourceUrl: sig.sourceUrl,
      isDeveloperTelemetryOnly: false,
    };
    scoringSubject.evidencePackets.push(packet);
  }

  const updatedScore = evaluateCompanyEvidenceV4({
    subject: scoringSubject,
    rubric: activeRubric,
    fundDna,
  });
  updatedScore.rank = existingProfile.latestScoreV4?.rank ?? 1;

  // 6. Persist enriched living profile + 'enriched' history entry to Neon PostgreSQL / SQLite
  const activeAdaptersLabel = adapterStatuses
    .filter((s) => s.status === 'ok' || s.status === 'fallback')
    .map((s) => s.label);

  const persisted = await upsertCompanyProfile(principal, {
    canonicalKey: existingProfile.canonicalKey,
    companyName: existingProfile.companyName,
    websiteUrl: resolvedWebsiteUrl,
    sector: resolvedSector,
    geography: resolvedGeography,
    stage: previewProfile.stage,
    businessSummary: llmOut.extraction.businessSummary || undefined,
    founderSummary: llmOut.extraction.founderSummary || undefined,
    evidenceSources: newEvidenceSources,
    observedMetrics: mergedMetrics,
    knownUnknowns: mergedUnknowns,
    latestScoreV4: updatedScore,
    historyEvent: {
      eventType: 'enriched',
      summary: `1-Click Deep-Dive (${activeAdaptersLabel.join(' + ') || 'offline check'}): retrieved ${retrievedItems.length} external source(s), refreshed Verified/Unverified signals, recomputed V4 score (Quality: ${updatedScore.dimensions.opportunityQuality ?? 'UNK'}, Confidence: ${updatedScore.dimensions.evidenceConfidence}%, Band: [${updatedScore.scoreBandLow}–${updatedScore.scoreBandHigh}]).`,
      watchlistStatus: existingProfile.watchlistStatus,
    },
  });

  // Ensure signalsBreakdown is freshly computed on persisted record
  const afterBreakdown = persisted.signalsBreakdown ?? classifyCompanySignalsV5(persisted);
  const verifiedAfter = afterBreakdown.verifiedSignals.length;
  const unverifiedAfter = afterBreakdown.unverifiedSignals.length;
  const newVerified = Math.max(0, verifiedAfter - verifiedBefore);
  const newUnverified = Math.max(0, unverifiedAfter - unverifiedBefore);
  const newEvidenceSourcesAdded = Math.max(0, persisted.evidenceSources.length - evidenceBeforeCount);

  const bandAfter: [number, number] = [updatedScore.scoreBandLow, updatedScore.scoreBandHigh];
  const bandWidthBefore = bandBefore ? bandBefore[1] - bandBefore[0] : null;
  const bandWidthAfter = bandAfter[1] - bandAfter[0];
  const bandWidthDelta = bandWidthBefore !== null ? bandWidthAfter - bandWidthBefore : null;
  const bandNarrowed = bandWidthDelta !== null && bandWidthDelta < 0;

  const bandNote = bandNarrowed
    ? `uncertainty band narrowed by ${Math.abs(bandWidthDelta!)} pts to [${bandAfter[0]}–${bandAfter[1]}]`
    : `score band [${bandAfter[0]}–${bandAfter[1]}] (Confidence ${updatedScore.dimensions.evidenceConfidence}%)`;

  const summary =
    retrievedItems.length === 0
      ? `Deep-dive completed for ${persisted.companyName}: 0 new external sources retrieved (${adapterStatuses.map((s) => `${s.label}: ${s.status}`).join(', ')}); 0 fabricated signals added; ${bandNote}.`
      : `Deep-dive enriched ${persisted.companyName} from ${retrievedItems.length} live source(s): +${newVerified} verified & +${newUnverified} unverified signal(s) merged; ${bandNote}.`;

  return {
    ok: true,
    profile: persisted,
    deepDiveAt,
    adapterStatuses,
    sourcesRetrievedCount: retrievedItems.length,
    newEvidenceSourcesAdded,
    signalsDelta: {
      verifiedBefore,
      verifiedAfter,
      newVerified,
      unverifiedBefore,
      unverifiedAfter,
      newUnverified,
    },
    scoreDelta: {
      opportunityQualityBefore: oppQualBefore,
      opportunityQualityAfter: updatedScore.dimensions.opportunityQuality,
      evidenceConfidenceBefore: confBefore,
      evidenceConfidenceAfter: updatedScore.dimensions.evidenceConfidence,
      bandBefore,
      bandAfter,
      bandWidthDelta,
      bandNarrowed,
    },
    llmUsed: llmOut.llmUsed,
    modelUsed: llmOut.modelUsed,
    summary,
  };
}
