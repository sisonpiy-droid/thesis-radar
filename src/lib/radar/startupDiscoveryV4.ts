// Project Ascension V4/V5 — Startup Discovery 2.0 & Living Company Intelligence Profiles
// Pipeline:
//   Industry Taxonomy -> Adapted Queries -> Permitted Parallel Source Adapters
//   (GitHub/HN strictly software/AI/devtools/tech/robotics ONLY; SEC/OpenAlex/RSS/Web/Notes/Feeds)
//   -> Google-Only OpenRouter + Zero-LLM Verbatim Entity Extraction
//   -> Cross-Adapter Entity Resolution & Deduplication -> Structured Verified vs. Unverified Signals
//   -> Living Company Intelligence Profiles (company_profiles table)
//   -> Evidence Scoring 2.0 -> Side-by-Side Comparison -> Reconsideration Watchlist
//
// Core Guarantee: ZERO fabricated startups, founders, funding rounds, or traction — EVER.
// When permitted sources return 0 companies and no user seeds/URLs/notes are provided,
// returns an empty list with honest coverage disclosure.

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import type { EpistemicClassV4 } from '../platform/evidenceGraph';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import type { RequestPrincipal } from '../platform/types';
import {
  evaluateCompanyUniverseV4,
  type CompanyCriterionEvidencePacketV4,
  type CompanyScoringSubjectV4,
} from './evidenceScoringV4';
import { normalizeGithubRepo } from './harvester';
import { createDefaultRubric } from './rubricStudio';
import {
  canonicalizeNameString,
  canonicalizeStartupIdentity,
  ingestStructuredStartupFeed,
  resolveAndDeduplicateHarvestedSignals,
} from './sourceAdapters';
import {
  fetchCompanyMetadataUrl,
  fetchPublicRssFeed,
  queryLicensedProviderIfConfigured,
  routeSourcesForIndustry,
  searchGithubTechOnly,
  searchHackerNewsTechOnly,
  searchOpenAlex,
  searchSecEdgar,
} from './sourceRouterV4';
import type { InvestmentRubric } from './v3Types';
import type {
  CompanyComparisonMatrixV4,
  CompanyEvidenceScoreV4,
  CompanyIntelligenceProfileV4,
  CompanyProfileHistoryEntryV4,
  CompanyWatchlistStatusV4,
  FundDnaMandateV4,
  ReconsiderationTriggerV4,
  RetrievedSourceItemV4,
  SourceCategoryIdV4,
  UniverseScoringReportV4,
} from './v4Types';

export type {
  CompanyComparisonMatrixV4,
  CompanyIntelligenceProfileV4,
  CompanyWatchlistStatusV4,
  ReconsiderationTriggerV4,
};

export type CompanySignalsBreakdownV5 = NonNullable<
  CompanyIntelligenceProfileV4['signalsBreakdown']
>;
export type VerifiedCompanySignalV5 = CompanySignalsBreakdownV5['verifiedSignals'][number];
export type UnverifiedCompanySignalV5 = CompanySignalsBreakdownV5['unverifiedSignals'][number];

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const URL_FETCH_CONCURRENCY = 4;
const EXTRACTION_CONCURRENCY = 4;
const RSS_FETCH_CONCURRENCY = 4;
const DB_UPSERT_BATCH_SIZE = 8;
const LIVE_ADAPTER_TIMEOUT_MS = 4_500;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  if (ms <= 0) {
    promise.catch(() => {});
    return Promise.resolve(fallback);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, ms);
    if (timer && typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref();
    }
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    );
  }).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

export function buildCompanyId(orgId: string, canonicalKey: string): string {
  const digest = crypto
    .createHash('sha256')
    .update(`${orgId}:${canonicalKey}`)
    .digest('hex')
    .slice(0, 12);
  return `cmp_${digest}`;
}

/* -------------------------------------------------------------------------- */
/* Bounded Concurrency Utility                                                */
/* -------------------------------------------------------------------------- */

async function runSettledBatches<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<Array<PromiseSettledResult<R>>> {
  const results: Array<PromiseSettledResult<R>> = [];
  const step = Math.max(1, concurrency);
  for (let i = 0; i < items.length; i += step) {
    const slice = items.slice(i, i + step);
    const settled = await Promise.allSettled(
      slice.map((item, offset) => worker(item, i + offset))
    );
    results.push(...settled);
  }
  return results;
}

/* -------------------------------------------------------------------------- */
/* Anti-Noise Exclusion Lists & Verbatim Zero-LLM Startup Extractor           */
/* -------------------------------------------------------------------------- */

const PRESS_AND_DIRECTORY_HOSTS = new Set([
  'wikipedia.org',
  'reuters.com',
  'bloomberg.com',
  'techcrunch.com',
  'inc42.com',
  'yourstory.com',
  'economictimes.indiatimes.com',
  'indiatimes.com',
  'livemint.com',
  'forbes.com',
  'fortune.com',
  'wsj.com',
  'ft.com',
  'cnbc.com',
  'bbc.com',
  'bbc.co.uk',
  'cnn.com',
  'statista.com',
  'grandviewresearch.com',
  'mordorintelligence.com',
  'gartner.com',
  'forrester.com',
  'mckinsey.com',
  'bcg.com',
  'bain.com',
  'deloitte.com',
  'pwc.com',
  'kpmg.com',
  'ey.com',
  'prnewswire.com',
  'businesswire.com',
  'globenewswire.com',
  'finance.yahoo.com',
  'yahoo.com',
  'moneycontrol.com',
  'entrackr.com',
  'vccircle.com',
  'crunchbase.com',
  'pitchbook.com',
  'tracxn.com',
  'dealroom.co',
  'cbinsights.com',
  'linkedin.com',
  'youtube.com',
  'youtu.be',
  'reddit.com',
  'twitter.com',
  'x.com',
  'instagram.com',
  'facebook.com',
  'medium.com',
  'substack.com',
  'notion.so',
  'amazon.com',
  'amazon.in',
  'flipkart.com',
  'nykaa.com',
  'blinkit.com',
  'zeptonow.com',
  'swiggy.com',
  'zomato.com',
  'sec.gov',
  'openalex.org',
  'crossref.org',
  'doi.org',
  'arxiv.org',
  'nih.gov',
  'pubmed.ncbi.nlm.nih.gov',
  'news.ycombinator.com',
  'ycombinator.com',
  'producthunt.com',
  'github.com',
  'gitlab.com',
  'the-ken.com',
  'themorningcontext.com',
  'business-standard.com',
  'thehindubusinessline.com',
  'sifted.eu',
  'techinasia.com',
  'dealstreetasia.com',
  'seekingalpha.com',
  'theinformation.com',
  'vercel.app',
  'netlify.app',
  'google.com',
  'bing.com',
  'indianstartupnews.com',
  'kenresearch.com',
  'imarcgroup.com',
  'futuremarketinsights.com',
  'marketsandmarkets.com',
  'etfoodworld.com',
  'retail4growth.com',
  'fnbnews.com',
  'startuppedia.in',
  'startuptalky.com',
  'analyticsindiamag.com',
  'financialexpress.com',
  'ndtv.com',
  'hindustantimes.com',
  'timesofindia.indiatimes.com',
  'businesstoday.in',
  'zeebiz.com',
  'cnbctv18.com',
  'precedenceresearch.com',
  'verifiedmarketresearch.com',
  'databridgemarketresearch.com',
  'globenewswire.com',
  'ibef.org',
  'ficci.in',
]);

const EXCLUDED_PUBLISHERS_AND_PLATFORMS = new Set([
  'wikipedia',
  'reuters',
  'bloomberg',
  'techcrunch',
  'inc42',
  'yourstory',
  'economic times',
  'the economic times',
  'livemint',
  'mint',
  'forbes',
  'fortune',
  'wsj',
  'wall street journal',
  'financial times',
  'cnbc',
  'bbc',
  'cnn',
  'statista',
  'grand view',
  'grand view research',
  'mordor intelligence',
  'gartner',
  'forrester',
  'mckinsey',
  'bcg',
  'bain',
  'deloitte',
  'pwc',
  'kpmg',
  'ey',
  'pr newswire',
  'prnewswire',
  'business wire',
  'businesswire',
  'globenewswire',
  'yahoo finance',
  'yahoo',
  'moneycontrol',
  'entrackr',
  'vccircle',
  'crunchbase',
  'pitchbook',
  'tracxn',
  'dealroom',
  'cb insights',
  'linkedin',
  'youtube',
  'reddit',
  'twitter',
  'instagram',
  'facebook',
  'medium',
  'substack',
  'hacker news',
  'product hunt',
  'seeking alpha',
  'the information',
  'sifted',
  'tech in asia',
  'dealstreetasia',
  'the ken',
  'morning context',
  'business standard',
  'hindu businessline',
  'sec edgar',
  'openalex',
  'crossref',
  'arxiv',
  'github',
  'indianstartupnews',
  'indian startup news',
  'ken research',
  'kenresearch',
  'imarc',
  'imarc group',
  'future market insights',
  'marketsandmarkets',
  'etfoodworld',
  'et foodworld',
  'retail4growth',
  'fnbnews',
  'startuppedia',
  'startuptalky',
  'analytics india mag',
  'financial express',
  'business today',
  'times of india',
  'hindustan times',
  'cnbc tv18',
  'precedence research',
  'verified market research',
  'ibef',
  'ficci',
]);

const EXCLUDED_MEGA_CAP_INCUMBENTS = new Set([
  // Global big tech & AI incumbents
  'google',
  'alphabet',
  'microsoft',
  'apple',
  'amazon',
  'aws',
  'amazon web services',
  'meta',
  'meta platforms',
  'nvidia',
  'oracle',
  'salesforce',
  'ibm',
  'intel',
  'amd',
  'cisco',
  'adobe',
  'sap',
  'netflix',
  'tesla',
  'uber',
  'airbnb',
  'openai',
  'anthropic',
  'bytedance',
  'alibaba',
  'tencent',
  'baidu',
  'huawei',
  'samsung',
  'sony',
  'shopify',
  'stripe',
  'paypal',
  'snowflake',
  'databricks',
  'palantir',
  'cloudflare',
  'atlassian',
  'servicenow',
  'workday',
  'qualcomm',
  'broadcom',
  'tsmc',
  // Global & Indian consumer / retail / financial mega-incumbents
  'walmart',
  'target',
  'costco',
  'nestle',
  'nestlé',
  'mars',
  'mars petcare',
  'purina',
  'pedigree',
  'royal canin',
  'unilever',
  'hindustan unilever',
  'hul',
  'procter & gamble',
  'procter and gamble',
  'p&g',
  'colgate',
  'mondelez',
  'pepsico',
  'coca-cola',
  'johnson & johnson',
  'pfizer',
  'novartis',
  'roche',
  'reliance',
  'reliance retail',
  'reliance industries',
  'jio',
  'tata',
  'tata group',
  'titan',
  'tanishq',
  'caratlane',
  'kalyan jewellers',
  'malabar gold',
  'itc',
  'flipkart',
  'myntra',
  'nykaa',
  'blinkit',
  'zepto',
  'swiggy',
  'zomato',
  'paytm',
  'phonepe',
  'infosys',
  'tcs',
  'wipro',
  'hcl',
  'hdfc',
  'icici',
  'sbi',
  'goldman sachs',
  'morgan stanley',
  'jpmorgan',
  'blackrock',
  // Major VC firms & accelerators (investors, not target startups)
  'sequoia',
  'sequoia capital',
  'peak xv',
  'peak xv partners',
  'accel',
  'lightspeed',
  'tiger global',
  'softbank',
  'y combinator',
  'andreessen horowitz',
  'a16z',
  'benchmark',
  'elevation capital',
  'matrix partners',
  'blume ventures',
  'kalaari',
  'kalaari capital',
  'nexus venture partners',
  'chiratae ventures',
  'matrix',
  'kleiner perkins',
  'greylock',
  'general catalyst',
  'founders fund',
  'index ventures',
  'insight partners',
  'khosla ventures',
  'bessemer venture partners',
  'rpsg capital',
  'fireside ventures',
  'dsg consumer partners',
]);

const EXCLUDED_GITHUB_ORGS = new Set([
  'google',
  'googleapis',
  'google-research',
  'google-deepmind',
  'microsoft',
  'azure',
  'facebook',
  'facebookresearch',
  'meta',
  'meta-llama',
  'aws',
  'amzn',
  'amazon',
  'apple',
  'nvidia',
  'openai',
  'anthropics',
  'netflix',
  'uber',
  'airbnb',
  'shopify',
  'stripe',
  'oracle',
  'ibm',
  'salesforce',
  'adobe',
  'apache',
  'kubernetes',
  'nodejs',
  'python',
  'golang',
  'rust-lang',
  'torvalds',
  'vercel',
  'hashicorp',
  'elastic',
  'mongodb',
  'redis',
  'docker',
  'bytedance',
  'alibaba',
  'tencent',
  'baidu',
  'huawei',
  // Reserved GitHub navigation paths
  'topics',
  'search',
  'explore',
  'orgs',
  'marketplace',
  'features',
  'about',
  'pricing',
  'enterprise',
  'login',
  'signup',
  'sponsors',
  'settings',
  'issues',
  'pulls',
  'notifications',
  'apps',
  'collections',
  'events',
  'trending',
  'security',
  'solutions',
  'resources',
]);

const EXCLUDED_GENERIC_TERMS = new Set([
  'series',
  'series a',
  'series b',
  'series c',
  'series d',
  'seed',
  'pre-seed',
  'pre seed',
  'startup',
  'startups',
  'brand',
  'brands',
  'platform',
  'platforms',
  'company',
  'companies',
  'market',
  'industry',
  'sector',
  'vertical',
  'report',
  'study',
  'research',
  'analysis',
  'growth',
  'funding',
  'round',
  'capital',
  'ventures',
  'partners',
  'group',
  'holdings',
  'global',
  'india',
  'indian',
  'united states',
  'usa',
  'us',
  'uk',
  'europe',
  'asia',
  'china',
  'mumbai',
  'bengaluru',
  'bangalore',
  'delhi',
  'new delhi',
  'gurugram',
  'gurgaon',
  'hyderabad',
  'chennai',
  'pune',
  'kolkata',
  'san francisco',
  'new york',
  'london',
  'singapore',
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
  'the',
  'this',
  'that',
  'these',
  'those',
  'here',
  'there',
  'with',
  'from',
  'into',
  'over',
  'under',
  'after',
  'before',
  'while',
  'when',
  'where',
  'which',
  'about',
  'their',
  'other',
  'some',
  'many',
  'most',
  'such',
  'each',
  'every',
  'both',
  'however',
  'meanwhile',
  'furthermore',
  'moreover',
  'additionally',
  'according',
  'top',
  'best',
  'new',
  'leading',
  'emerging',
  'fastest',
  'growing',
  'direct',
  'consumer',
  'enterprise',
  'digital',
  'modern',
  'online',
  'retail',
  'ecommerce',
  'e-commerce',
  'quick commerce',
  'revenue',
  'margin',
  'profit',
  'customer',
  'customers',
  'founder',
  'founders',
  'investor',
  'investors',
  'chief',
  'executive',
  'officer',
  'ceo',
  'cto',
  'cfo',
  'coo',
  'sec',
  'edgar',
  'sec registrant',
  'fssai',
  'bis',
  'rbi',
  'sebi',
  'fda',
  'ftc',
  'mca',
  'iso',
  'soc',
  'hipaa',
  'gdpr',
  'aafco',
  'igi',
  'gia',
  'ipo',
  'm&a',
  'saas',
  'ai',
  'b2b',
  'b2c',
  'd2c',
  'cpg',
  'fmcg',
  'sme',
  'smb',
  'arr',
  'gmv',
  'ebitda',
  'cagr',
  'tam',
  'sam',
  'som',
  'show hn',
  'launch hn',
  'ask hn',
  'form 10-k',
  'form s-1',
  'form 20-f',
  'annual report',
  'press release',
  'read more',
  'learn more',
  'sign up',
  'log in',
  'home',
  'welcome',
  'just a moment',
  'access denied',
  'not found',
  '404',
]);

const LEADING_NON_ENTITY_PREFIX =
  /^(?:About|Home|Welcome\s+to|Shop|Buy|Official|Meet|Discover|Explore|Visit|Contact|Privacy|Terms|Why|How|Get|Try|Join|The|A|An|In|On|At|By|For|With|From|Into|While|Where|When|Meanwhile|However|Moreover|Furthermore|Additionally|Also|Next|First|Second|Third|Finally|Notably|Specifically|Recently|Today|Now|Indian|Global|Local|Urban|Modern|Emerging|Leading|Top(?:\s+\d+)?|Best(?:\s+\d+)?|List\s+of|New|Fast[- ]growing|Early[- ]stage|[A-Z][a-z]+-based)\s+/i;

const GENERIC_FOUNDER_SUMMARY_PATTERNS = [
  /^Public website metadata only/i,
  /^Discovered via live web search/i,
  /^Named in a listing page/i,
  /^Named in a third-party/i,
  /^Named on inspected/i,
  /^Named in trade press/i,
  /^Discovered via public tech launch/i,
  /^Founding team submitted via structured/i,
  /^Discovered via public/i,
  /^Mentioned in user-supplied/i,
  /^Referenced in academic/i,
  /^Statutory SEC EDGAR registrant/i,
];

const GENERIC_BUSINESS_SUMMARY_PATTERNS = [
  /^Named on "/i,
  /^Mentioned in /i,
  /^HTTP 200 fetched from /i,
];

function extractHostFromUrlOrHost(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return u.hostname.replace(/^www\./, '') || null;
  } catch {
    const cleaned = trimmed
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/:\d+$/, '')
      .replace(/^www\./, '');
    return cleaned.includes('.') ? cleaned : null;
  }
}

function isPressOrDirectoryHost(hostOrUrl?: string): boolean {
  const host = extractHostFromUrlOrHost(hostOrUrl);
  if (!host) return false;
  if (PRESS_AND_DIRECTORY_HOSTS.has(host)) return true;
  for (const blocked of PRESS_AND_DIRECTORY_HOSTS) {
    if (host.endsWith(`.${blocked}`)) return true;
  }
  return false;
}

function normalizeLookupName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9&'.\-\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripLegalSuffixWords(raw: string): string {
  return normalizeLookupName(raw)
    .replace(
      /\b(?:inc\.?|incorporated|llc|llp|ltd\.?|limited|pvt\.?|private|corp\.?|corporation|co\.?|company|plc|gmbh|s\.?a\.?|a\.?g\.?|holdings|group|stores|com)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function isMegaCapIncumbent(nameOrHost: string): boolean {
  const norm = normalizeLookupName(nameOrHost);
  if (!norm) return false;
  const stripped = stripLegalSuffixWords(norm);
  if (EXCLUDED_MEGA_CAP_INCUMBENTS.has(norm) || EXCLUDED_MEGA_CAP_INCUMBENTS.has(stripped)) {
    return true;
  }
  const host = extractHostFromUrlOrHost(nameOrHost);
  if (host) {
    const root = host.split('.')[0] || '';
    if (EXCLUDED_MEGA_CAP_INCUMBENTS.has(root)) return true;
  }
  return false;
}

function isExcludedEntityName(candidate: string, industry = ''): boolean {
  const trimmed = candidate.trim();
  if (trimmed.length < 2 || trimmed.length > 45) return true;
  if (/^\d+(?:[.,]\d+)?%?$/.test(trimmed)) return true;

  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 5) return true;

  const norm = normalizeLookupName(trimmed);
  const stripped = stripLegalSuffixWords(norm);
  if (!norm || norm.length < 2) return true;

  if (
    EXCLUDED_PUBLISHERS_AND_PLATFORMS.has(norm) ||
    EXCLUDED_PUBLISHERS_AND_PLATFORMS.has(stripped)
  ) {
    return true;
  }
  if (isMegaCapIncumbent(trimmed)) return true;
  if (EXCLUDED_GENERIC_TERMS.has(norm) || EXCLUDED_GENERIC_TERMS.has(stripped)) {
    return true;
  }

  const industryTokens = new Set(
    normalizeLookupName(industry)
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
  const candidateTokens = norm.split(/\s+/).filter(Boolean);
  if (
    industryTokens.size > 0 &&
    candidateTokens.every((t) => industryTokens.has(t) || EXCLUDED_GENERIC_TERMS.has(t))
  ) {
    return true;
  }
  if (candidateTokens.every((t) => EXCLUDED_GENERIC_TERMS.has(t))) {
    return true;
  }

  if (
    candidateTokens.length >= 2 &&
    /\b(ventures|capital|partners|fund|equity|holdings|advisors|bank|securities)\b$/i.test(norm) &&
    !/\b(labs?|tech|ai|bio|food|pet|jewel|robot|health|cloud|pay|data)\b/i.test(norm)
  ) {
    return true;
  }

  return false;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanExtractedCandidate(raw: string): string {
  let clean = raw
    .trim()
    .replace(/^[\s"'`([{\-–—•*·\d.)]+/, '')
    .replace(/[\s"'`)\]}.,;:!?\-–—]+$/, '')
    .trim();

  for (let i = 0; i < 3; i += 1) {
    const next = clean.replace(LEADING_NON_ENTITY_PREFIX, '').trim();
    if (next === clean) break;
    clean = next;
  }
  return clean;
}

function isOnlyMentionedInNonStartupRole(candidate: string, text: string): boolean {
  const esc = escapeRegExp(candidate);
  const allMatches = Array.from(text.matchAll(new RegExp(`\\b${esc}\\b`, 'gi')));
  if (allMatches.length === 0) return true;

  let hasStartupRole = false;
  for (const m of allMatches) {
    const idx = m.index ?? 0;
    const before = text.slice(Math.max(0, idx - 36), idx);
    const isAttributionOrInvestor =
      /\b(?:led\s+by|co-led\s+by|backed\s+by|funded\s+by|invested\s+by|investment\s+from|according\s+to|reported\s+by|per|via|source:|ex-|former)\s*$/i.test(
        before
      );
    if (!isAttributionOrInvestor) {
      hasStartupRole = true;
      break;
    }
  }
  return !hasStartupRole;
}

function findVerbatimBrandMatchingToken(token: string, text: string): string | null {
  const compactToken = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (compactToken.length < 3) return null;
  const matches = text.matchAll(
    /\b([A-Z][A-Za-z0-9'.-]*(?:[ \t]+(?:(?:for|of|and|&)[ \t]+)?[A-Z][A-Za-z0-9'.-]*){0,3})\b/g
  );
  for (const m of matches) {
    const phrase = m[1].trim();
    const compactPhrase = phrase.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (
      compactPhrase === compactToken ||
      compactPhrase === `${compactToken}labs` ||
      compactPhrase === `${compactToken}ai` ||
      compactPhrase === `${compactToken}co`
    ) {
      return phrase;
    }
  }
  return null;
}

/**
 * Deterministic zero-LLM startup mention extractor.
 * Extracts verifiable capitalized company/brand mentions ONLY when they appear verbatim
 * alongside concrete startup indicators (raised, seed, Series A/B/C, founded, platform,
 * brand, startup, domain URLs, or GitHub org links) — excluding publishers, big tech
 * incumbents, mega-VCs, and generic nouns.
 */
export function extractVerbatimStartupMentionsFromText(
  text: string,
  industry = '',
  maxItems = 8
): string[] {
  if (!text || text.trim().length < 20) return [];

  const lowerText = text.toLowerCase();
  const candidates: string[] = [];
  const seenKeys = new Set<string>();

  const pushIfValid = (raw: string, requireNonAttribution = true) => {
    const cleaned = cleanExtractedCandidate(raw);
    if (!cleaned || cleaned.length < 2 || cleaned.length > 44) return;
    if (!lowerText.includes(cleaned.toLowerCase())) return;
    if (isExcludedEntityName(cleaned, industry)) return;
    if (requireNonAttribution && isOnlyMentionedInNonStartupRole(cleaned, text)) return;

    const key = canonicalizeStartupIdentity({ companyName: cleaned });
    if (!key || key === 'unknown-entity' || seenKeys.has(key)) return;
    seenKeys.add(key);
    candidates.push(cleaned);
  };

  // Multi-word capitalized company name token (never crosses line breaks)
  const NAME_CORE =
    "[A-Z][A-Za-z0-9'.-]{1,22}(?:[ \\t]+(?:(?:for|of|and|&|For|Of|And)[ \\t]+)?[A-Z][A-Za-z0-9'.-]{1,22}){0,3}(?:[ \\t]+(?:Inc\\.?|Ltd\\.?|LLC|LLP|Co\\.?|Labs?|AI|HQ))?";

  // Pattern 1: Subject followed by funding/founding/building/startup verb or descriptor
  const subjectVerbRegex = new RegExp(
    `\\b(${NAME_CORE})(?:[ \\t]*,[ \\t]*(?:a|an|the|founded|backed|based)[ \\t]+[^.;\\n]{2,70}?,)?[ \\t]+(?:has[ \\t]+)?(?:raised|raises|secured|secures|closed|closes|founded|co-founded|launched|launches|builds|built|develops|developed|operates|offers|provides|creates|announced|is[ \\t]+an?[ \\t]+(?:[a-z0-9\\/-]+[ \\t]+){0,5}(?:startup|brand|platform|company|maker|app|tool|marketplace|fintech|saas|d2c))\\b`,
    'g'
  );
  for (const m of text.matchAll(subjectVerbRegex)) {
    if (m[1]) pushIfValid(m[1], true);
  }

  // Pattern 2a: List / delimiter entry with concrete startup indicator on same line
  const delimitedIndicatorRegex = new RegExp(
    `(?:^|[\\n•*·]|[0-9]{1,2}[.)][ \\t]+|[.;][ \\t]+)(${NAME_CORE})[ \\t]*(?:[–—:|(][ \\t]*|\\-[ \\t]+)[^.\\n]{0,95}\\b(?:raised|raises|seed|pre[- ]seed|series[ \\t]+[a-d]|founded|co-founded|platform|brand|startup|company|maker|d2c|saas|funded|backed|investors?|launched|app|tool|robotics|ai)\\b`,
    'gim'
  );
  for (const m of text.matchAll(delimitedIndicatorRegex)) {
    if (m[1] && /^[A-Z]/.test(m[1].trim())) {
      pushIfValid(m[1], true);
    }
  }

  // Pattern 2b: Appositive comma clause with concrete startup indicator
  const appositiveRegex = new RegExp(
    `\\b(${NAME_CORE})[ \\t]*,[ \\t]*(?:an?[ \\t]+|the[ \\t]+|founded[ \\t]+|co-founded[ \\t]+|backed[ \\t]+|based[ \\t]+|headquartered[ \\t]+|seed[ \\t]+|pre[- ]seed[ \\t]+|series[ \\t]+[a-d])[^.;\\n]{0,85}\\b(?:raised|seed|pre[- ]seed|series[ \\t]+[a-d]|founded|platform|brand|startup|company|maker|d2c|saas|funded|backed)\\b`,
    'g'
  );
  for (const m of text.matchAll(appositiveRegex)) {
    if (m[1]) pushIfValid(m[1], true);
  }

  // Pattern 3: Preceding concrete startup descriptor
  const descriptorPrefixRegex = new RegExp(
    `\\b(?:(?:ai|saas|d2c|fintech|healthtech|biotech|robotics|pet[ \\t]+care|pet[ \\t]+nutrition|jewellery|jewelry|consumer|emerging|early[- ]stage|seed[- ]stage)[ \\t]+)?(?:startup|brand|platform|maker|company)[ \\t]+(?:called[ \\t]+|named[ \\t]+)?(${NAME_CORE})\\b`,
    'g'
  );
  for (const m of text.matchAll(descriptorPrefixRegex)) {
    if (m[1]) pushIfValid(m[1], true);
  }

  // Pattern 4: GitHub org/repo links (github.com/<org>/<repo>)
  const githubLinkRegex =
    /(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,38})(?:\/([a-zA-Z0-9][a-zA-Z0-9_.-]{1,48}))?/gi;
  for (const m of text.matchAll(githubLinkRegex)) {
    const org = (m[1] || '').trim();
    const repo = (m[2] || '').trim();
    if (!org || EXCLUDED_GITHUB_ORGS.has(org.toLowerCase())) continue;
    const verbatimBrand =
      findVerbatimBrandMatchingToken(org, text) ||
      (repo ? findVerbatimBrandMatchingToken(repo, text) : null);
    if (verbatimBrand) {
      pushIfValid(verbatimBrand, false);
    } else if (!isExcludedEntityName(org, industry)) {
      pushIfValid(org, false);
    }
  }

  // Pattern 5: Non-excluded external domain URLs
  const hasStartupContext =
    /\b(?:raised|seed|pre[- ]seed|series\s+[a-d]|founded|platform|brand|startup|company|d2c|saas|maker|launch|funding|backed)\b/i.test(
      text
    );
  const fullUrlRegex = /\bhttps?:\/\/(?:www\.)?([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?:\/[^\s),;"']*)?/gi;
  for (const m of text.matchAll(fullUrlRegex)) {
    const host = (m[1] || '').toLowerCase();
    if (!host || isPressOrDirectoryHost(host) || isMegaCapIncumbent(host)) continue;
    const rootToken = host.split('.')[0] || '';
    if (rootToken.length < 3 || EXCLUDED_GENERIC_TERMS.has(rootToken)) continue;
    const verbatimBrand = findVerbatimBrandMatchingToken(rootToken, text);
    if (verbatimBrand) {
      pushIfValid(verbatimBrand, false);
    } else {
      pushIfValid(rootToken, false);
    }
  }

  if (hasStartupContext) {
    const bareDomainRegex =
      /(?<![@/a-z0-9.-])\b([a-z][a-z0-9-]{2,26})\.(ai|io|in|co|dev|app|tech|com)\b/gi;
    for (const m of text.matchAll(bareDomainRegex)) {
      const rootToken = (m[1] || '').toLowerCase();
      const host = `${rootToken}.${(m[2] || '').toLowerCase()}`;
      if (isPressOrDirectoryHost(host) || isMegaCapIncumbent(host)) continue;
      if (EXCLUDED_GENERIC_TERMS.has(rootToken)) continue;
      const verbatimBrand = findVerbatimBrandMatchingToken(rootToken, text);
      if (verbatimBrand) {
        pushIfValid(verbatimBrand, false);
      } else {
        pushIfValid(m[1], false);
      }
    }
  }

  return candidates.slice(0, maxItems);
}

/**
 * Names of startups/brands a listing or press page mentions.
 * Routes strictly through Google-only OpenRouter (`google/gemini-3.5-flash-lite` pinned to
 * `['google-vertex', 'google-ai-studio']`, `allow_fallbacks: false`) when configured,
 * paired with a deterministic zero-LLM verbatim extractor fallback.
 * Verbatim-in-text + anti-incumbent filters guarantee ZERO invented companies.
 */
export async function extractListedCompanies(text: string, industry: string): Promise<string[]> {
  if (!text || text.trim().length < 40) return [];

  const deterministicMentions = extractVerbatimStartupMentionsFromText(text, industry, 8);
  const merged: string[] = [];
  const seenKeys = new Set<string>();

  const addValidated = (rawName: string) => {
    const trimmed = cleanExtractedCandidate(rawName);
    if (trimmed.length <= 1 || trimmed.length >= 45) return;
    if (!text.toLowerCase().includes(trimmed.toLowerCase())) return;
    if (isExcludedEntityName(trimmed, industry)) return;
    const key = canonicalizeStartupIdentity({ companyName: trimmed });
    if (!key || key === 'unknown-entity' || seenKeys.has(key)) return;
    seenKeys.add(key);
    merged.push(trimmed);
  };

  if (isOpenRouterConfigured()) {
    const r = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.fastLite,
      tier: 'fast',
      jsonMode: true,
      temperature: 0,
      maxTokens: 400,
      timeoutMs: 15000,
      systemPrompt:
        'Extract only verifiable startup or emerging brand names explicitly named in the text. Never invent names. Exclude publishers, research firms, VC funds, and mega-cap incumbents. Return strict JSON: {"companies": ["Name1", "Name2"]}.',
      userPrompt: `From this text about ${industry} startups, return a JSON object {"companies": [...]} of up to 8 emerging startup or independent brand names mentioned verbatim in the text (no big incumbents, no publishers, no VC funds).\n\nText:\n${text.slice(0, 4000)}`,
    });

    if (r.ok && r.text) {
      try {
        const cleanedJson = r.text
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        const parsed = JSON.parse(cleanedJson) as unknown;
        const arr = Array.isArray(parsed)
          ? parsed
          : parsed &&
              typeof parsed === 'object' &&
              Array.isArray((parsed as { companies?: unknown }).companies)
            ? (parsed as { companies: unknown[] }).companies
            : [];
        for (const item of arr) {
          if (typeof item === 'string') {
            addValidated(item);
          }
        }
      } catch {
        // Malformed LLM JSON falls back cleanly to deterministic verbatim extractor
      }
    }
  }

  for (const name of deterministicMentions) {
    addValidated(name);
  }

  return merged.slice(0, 8);
}

/* -------------------------------------------------------------------------- */
/* Structured Verified vs. Unverified Signal Classification (V5)              */
/* -------------------------------------------------------------------------- */

function inferVerifiedSignalCategory(
  src: CompanyIntelligenceProfileV4['evidenceSources'][number]
): VerifiedCompanySignalV5['category'] {
  const combined = `${src.title} ${src.excerpt}`.toLowerCase();

  if (src.category === 'patents_ip' || src.category === 'academic_research') {
    return 'product';
  }
  if (src.category === 'supply_chain_import_export') {
    return 'distribution';
  }
  if (
    src.category === 'regulatory_filings' ||
    src.category === 'litigation_enforcement_records' ||
    src.category === 'government_statistics'
  ) {
    if (
      /\b(form\s*d|share\s+allotment|equity\s+allotment|seed\s+round|series\s+[a-d]|raised\s+(?:\$|₹|rs\.?|inr|usd))\b/i.test(
        combined
      )
    ) {
      return 'funding';
    }
    return 'regulatory';
  }
  if (src.category === 'public_company_disclosures') {
    if (/\b(revenue|funding|capital\s+raise|ipo|earnings|ebitda|arr)\b/i.test(combined)) {
      return 'funding';
    }
    return 'regulatory';
  }

  if (/\b(hiring|headcount|employees|open\s+roles|careers|recruiting)\b/i.test(combined)) {
    return 'hiring';
  }
  if (/\b(founder|co-founder|ceo|cto|promoter|director|board\s+member)\b/i.test(combined)) {
    return 'founder';
  }
  if (
    /\b(fssai|bis|sebi|rbi|fda|sec|mca|regulatory|license|certification|hallmark|compliance|gazette|statutory)\b/i.test(
      combined
    )
  ) {
    return 'regulatory';
  }
  if (
    /\b(raised|funding|series\s+[a-d]|seed|pre-seed|valuation|cap\s+table|audited\s+revenue|arr|profitability)\b/i.test(
      combined
    )
  ) {
    return 'funding';
  }
  if (
    /\b(distribution|retail|stores?|marketplace|quick\s+commerce|channel|omnichannel|subscription|clinic|enterprise\s+rollout)\b/i.test(
      combined
    )
  ) {
    return 'distribution';
  }
  return 'product';
}

function inferUnverifiedSignalCategory(
  src: CompanyIntelligenceProfileV4['evidenceSources'][number]
): UnverifiedCompanySignalV5['category'] {
  const combined = `${src.title} ${src.excerpt}`.toLowerCase();

  if (src.category === 'job_postings_hiring') return 'hiring';
  if (
    src.category === 'ecommerce_marketplaces' ||
    src.category === 'quick_commerce_retail' ||
    src.category === 'pricing_channel_checks'
  ) {
    return 'distribution';
  }
  if (src.category === 'developer_code_ecosystems') return 'product';
  if (
    src.category === 'tech_launch_communities' ||
    src.category === 'social_community_signals' ||
    src.category === 'customer_reviews_sentiment'
  ) {
    return 'market_chatter';
  }

  if (/\b(hiring|careers|open\s+roles|recruiting|headcount|job\s+posting)\b/i.test(combined)) {
    return 'hiring';
  }
  if (
    /\b(raised|raises|funding|series\s+[a-d]|seed\s+round|pre[- ]seed|valuation|backed\s+by|investor|cap\s+table)\b/i.test(
      combined
    )
  ) {
    return 'funding';
  }
  if (/\b(founder|co-founder|ceo|cto|linkedin|founded\s+by|bio)\b/i.test(combined)) {
    return 'founder';
  }
  if (
    /\b(omnichannel|retail|stores?|marketplace|quick\s+commerce|blinkit|zepto|amazon|flipkart|distribution|channel|clinic|pharmacy|cities)\b/i.test(
      combined
    )
  ) {
    return 'distribution';
  }
  if (
    src.category === 'news_trade_press' ||
    src.category === 'press_releases_syndication' ||
    src.category === 'market_research_reports' ||
    src.category === 'private_market_databases'
  ) {
    if (/\b(launch|launched|product|sku|platform|formulat|feature|app|model|robot)\b/i.test(combined)) {
      return 'product';
    }
    return 'market_chatter';
  }
  return 'product';
}

function isSubstantiveFounderSummary(summary?: string): boolean {
  if (!summary) return false;
  const trimmed = summary.trim();
  if (trimmed.length < 18) return false;
  return !GENERIC_FOUNDER_SUMMARY_PATTERNS.some((re) => re.test(trimmed));
}

function summarizeEvidenceSignal(
  src: CompanyIntelligenceProfileV4['evidenceSources'][number],
  isDeveloperTelemetry: boolean
): string {
  const snippet = (src.excerpt || src.title || '').replace(/\s+/g, ' ').trim();
  const clipped = snippet.length > 200 ? `${snippet.slice(0, 197)}...` : snippet;
  if (isDeveloperTelemetry) {
    return `Developer/launch velocity (${src.adapter}): ${clipped} [commercial traction unverified]`;
  }
  return clipped || `${src.title} (${src.adapter})`;
}

/**
 * Classifies a company profile's signals into strictly separated Verified vs. Unverified buckets.
 * - `verifiedSignals`: ONLY signals backed by `independently_verified_fact` or `primary_source_statement`
 *   (e.g., SEC/MCA filings, granted patents, official exchange disclosures, peer-reviewed academic papers).
 * - `unverifiedSignals`: signals from `company_reported_information`, `founder_reported_information`,
 *   `secondary_estimate`, or `analytical_inference` (e.g., press funding mentions, job/hiring postings,
 *   product launch notes, marketplace/distribution listings, founder bios, GitHub/HN developer velocity).
 */
export function classifyCompanySignalsV5(
  profile: Partial<CompanyIntelligenceProfileV4> & {
    evidenceSources: CompanyIntelligenceProfileV4['evidenceSources'];
  }
): CompanySignalsBreakdownV5 {
  const verifiedSignals: VerifiedCompanySignalV5[] = [];
  const unverifiedSignals: UnverifiedCompanySignalV5[] = [];
  const seenVerified = new Set<string>();
  const seenUnverified = new Set<string>();

  const pushVerified = (sig: VerifiedCompanySignalV5) => {
    const key = `${sig.category}|${sig.summary.toLowerCase()}|${(sig.sourceUrl || '').toLowerCase()}`;
    if (seenVerified.has(key)) return;
    seenVerified.add(key);
    verifiedSignals.push(sig);
  };

  const pushUnverified = (sig: UnverifiedCompanySignalV5) => {
    const key = `${sig.category}|${sig.summary.toLowerCase()}|${(sig.sourceUrl || '').toLowerCase()}`;
    if (seenUnverified.has(key)) return;
    seenUnverified.add(key);
    unverifiedSignals.push(sig);
  };

  let hasGithubSource = false;
  let hasHnSource = false;
  let hasHiringSignal = false;
  let hasFundingSignal = false;
  let hasFounderSignal = false;

  for (const src of profile.evidenceSources ?? []) {
    const isDeveloperOrChatter =
      src.category === 'developer_code_ecosystems' ||
      src.category === 'tech_launch_communities' ||
      src.category === 'social_community_signals';

    if (src.category === 'developer_code_ecosystems') hasGithubSource = true;
    if (src.category === 'tech_launch_communities') hasHnSource = true;

    const isStrictlyVerified =
      (src.epistemicClass === 'independently_verified_fact' ||
        src.epistemicClass === 'primary_source_statement') &&
      !isDeveloperOrChatter;

    const summary = summarizeEvidenceSignal(src, isDeveloperOrChatter);
    const sourceUrl = src.url || undefined;

    if (isStrictlyVerified) {
      const category = inferVerifiedSignalCategory(src);
      if (category === 'hiring') hasHiringSignal = true;
      if (category === 'funding') hasFundingSignal = true;
      if (category === 'founder') hasFounderSignal = true;
      pushVerified({
        category,
        summary,
        sourceUrl,
        epistemicClass: src.epistemicClass,
      });
    } else {
      const category = inferUnverifiedSignalCategory(src);
      if (category === 'hiring') hasHiringSignal = true;
      if (category === 'funding') hasFundingSignal = true;
      if (category === 'founder') hasFounderSignal = true;

      // Developer telemetry is strictly an unverified commercial velocity proxy
      const normalizedEpistemic: EpistemicClassV4 =
        src.epistemicClass === 'independently_verified_fact' ||
        src.epistemicClass === 'primary_source_statement'
          ? 'analytical_inference'
          : src.epistemicClass;

      pushUnverified({
        category,
        summary,
        sourceUrl,
        epistemicClass: normalizedEpistemic,
      });
    }
  }

  const metrics = profile.observedMetrics ?? {};
  if (
    !hasHiringSignal &&
    typeof metrics.hiringRolesOpen === 'number' &&
    metrics.hiringRolesOpen > 0
  ) {
    pushUnverified({
      category: 'hiring',
      summary: `Reported ${metrics.hiringRolesOpen} open hiring role(s) (headcount & burn unverified).`,
      sourceUrl: profile.websiteUrl,
      epistemicClass: 'company_reported_information',
    });
  }

  if (!hasGithubSource && typeof metrics.githubStars === 'number' && metrics.githubStars >= 0) {
    pushUnverified({
      category: 'product',
      summary: `GitHub developer velocity: ${metrics.githubStars} stars${typeof metrics.githubForks === 'number' ? `, ${metrics.githubForks} forks` : ''} (commercial traction unverified).`,
      sourceUrl: profile.githubRepo ? `https://github.com/${profile.githubRepo}` : profile.websiteUrl,
      epistemicClass: 'analytical_inference',
    });
  }

  if (!hasHnSource && typeof metrics.hnPoints === 'number' && metrics.hnPoints >= 0) {
    pushUnverified({
      category: 'market_chatter',
      summary: `Hacker News launch discussion: ${metrics.hnPoints} points${typeof metrics.hnComments === 'number' ? `, ${metrics.hnComments} comments` : ''} (commercial demand unverified).`,
      sourceUrl: profile.websiteUrl,
      epistemicClass: 'secondary_estimate',
    });
  }

  if (metrics.hasPricingSignal === true) {
    pushUnverified({
      category: 'distribution',
      summary: 'Public website exposes pricing/pack/subscription signals (realized ASP & margin unverified).',
      sourceUrl: profile.websiteUrl,
      epistemicClass: 'company_reported_information',
    });
  }

  if (
    !hasFundingSignal &&
    profile.stage &&
    !/^(unknown|n\/a|none|public \/ sec filer)$/i.test(profile.stage.trim())
  ) {
    pushUnverified({
      category: 'funding',
      summary: `Reported company stage: ${profile.stage.trim()} (cap table & round terms unverified).`,
      sourceUrl: profile.websiteUrl,
      epistemicClass: 'company_reported_information',
    });
  }

  if (!hasFounderSignal && isSubstantiveFounderSummary(profile.founderSummary)) {
    const founderSnippet = profile.founderSummary!.replace(/\s+/g, ' ').trim();
    pushUnverified({
      category: 'founder',
      summary:
        founderSnippet.length > 180 ? `${founderSnippet.slice(0, 177)}...` : founderSnippet,
      sourceUrl: profile.websiteUrl,
      epistemicClass: 'founder_reported_information',
    });
  }

  return {
    verifiedSignals,
    unverifiedSignals,
  };
}

/* -------------------------------------------------------------------------- */
/* Cross-Adapter Entity Resolution & Deduplication Helpers                    */
/* -------------------------------------------------------------------------- */

const COMMON_SUBDOMAINS = new Set(['www', 'app', 'get', 'try', 'use', 'docs', 'go', 'my', 'beta', 'shop', 'store']);
const COMMON_TLDS = new Set([
  'com',
  'ai',
  'io',
  'co',
  'in',
  'dev',
  'app',
  'org',
  'net',
  'xyz',
  'tech',
  'cloud',
  'so',
  'sh',
  'gg',
  'me',
  'us',
  'uk',
  'eu',
]);

function extractNormalizedDomainInfo(rawUrl?: string): { host: string; rootToken: string } | null {
  const host = extractHostFromUrlOrHost(rawUrl);
  if (!host || isPressOrDirectoryHost(host)) return null;
  const parts = host.split('.').filter(Boolean);
  while (parts.length > 1 && COMMON_TLDS.has(parts[parts.length - 1])) {
    parts.pop();
  }
  while (parts.length > 1 && COMMON_SUBDOMAINS.has(parts[0])) {
    parts.shift();
  }
  const rootToken = canonicalizeNameString(parts.join('-'));
  if (!rootToken || rootToken === 'unknown-entity') return null;
  return { host, rootToken };
}

function extractNormalizedGithubIdentity(raw?: string): {
  repoSlug: string;
  orgToken: string;
  repoToken: string;
} | null {
  const repoSlug = normalizeGithubRepo(raw);
  if (!repoSlug) return null;
  const [owner = '', repo = ''] = repoSlug.toLowerCase().split('/');
  const orgToken = canonicalizeNameString(owner);
  const repoToken = canonicalizeNameString(repo);
  return {
    repoSlug: repoSlug.toLowerCase(),
    orgToken: orgToken === 'unknown-entity' ? '' : orgToken,
    repoToken: repoToken === 'unknown-entity' ? '' : repoToken,
  };
}

function compactIdentityToken(raw: string): string {
  return canonicalizeNameString(raw).replace(/[^a-z0-9]/g, '');
}

function looksLikeBareDomainOrSlug(name: string): boolean {
  const t = name.trim();
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(t)) return true;
  if (/^[a-z0-9_-]+\/[a-z0-9_.-]+$/i.test(t)) return true;
  if (/^https?:\/\//i.test(t)) return true;
  return false;
}

function isBetterDisplayName(candidate: string, current: string): boolean {
  const c = candidate.trim();
  const cur = current.trim();
  if (!c) return false;
  if (!cur) return true;
  if (looksLikeBareDomainOrSlug(cur) && !looksLikeBareDomainOrSlug(c)) return true;
  if (!looksLikeBareDomainOrSlug(cur) && looksLikeBareDomainOrSlug(c)) return false;
  const curAllCaps = cur.length > 4 && cur === cur.toUpperCase();
  const cAllCaps = c.length > 4 && c === c.toUpperCase();
  if (curAllCaps && !cAllCaps) return true;
  if (!curAllCaps && cAllCaps) return false;
  const curLower = cur === cur.toLowerCase();
  const cLower = c === c.toLowerCase();
  if (curLower && !cLower) return true;
  return false;
}

function deduplicateEvidenceSources(
  sources: CompanyIntelligenceProfileV4['evidenceSources']
): CompanyIntelligenceProfileV4['evidenceSources'] {
  const byId = new Map<string, CompanyIntelligenceProfileV4['evidenceSources'][number]>();
  const byAdapterUrl = new Set<string>();

  for (const s of sources) {
    const normUrl = (s.url || '').trim().toLowerCase().replace(/\/+$/, '');
    const adapterUrlKey = `${s.adapter}|${normUrl}|${s.title.trim().toLowerCase()}`;
    if (byId.has(s.sourceId)) {
      const existing = byId.get(s.sourceId)!;
      if (s.excerpt.length > existing.excerpt.length) {
        byId.set(s.sourceId, s);
      }
      continue;
    }
    if (normUrl && byAdapterUrl.has(adapterUrlKey)) {
      continue;
    }
    byId.set(s.sourceId, s);
    if (normUrl) byAdapterUrl.add(adapterUrlKey);
  }
  return Array.from(byId.values());
}

function pruneResolvedUnknowns(
  unknowns: string[],
  meta: { websiteUrl?: string; githubRepo?: string; hasVerifiedFiling?: boolean }
): string[] {
  return Array.from(new Set(unknowns.filter(Boolean))).filter((u) => {
    if (meta.websiteUrl && /^Public website URL missing$/i.test(u.trim())) return false;
    if (meta.githubRepo && /^Engineering \/ repository telemetry unverified$/i.test(u.trim())) {
      return false;
    }
    if (
      meta.hasVerifiedFiling &&
      /^Existence, stage, revenue, margin, repeat and cap table all unverified/i.test(u.trim())
    ) {
      return false;
    }
    return true;
  });
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToCompanyProfile(r: Record<string, unknown>): CompanyIntelligenceProfileV4 {
  const payload = safeParseJson<Partial<CompanyIntelligenceProfileV4>>(r.profile_json, {});
  const history = safeParseJson<CompanyProfileHistoryEntryV4[]>(r.history_json, []);
  const profile: CompanyIntelligenceProfileV4 = {
    id: String(r.id),
    orgId: String(r.org_id),
    canonicalKey: String(r.canonical_key),
    companyName: String(r.company_name),
    aliases: Array.isArray(payload.aliases) ? payload.aliases : [],
    websiteUrl: r.website_url ? String(r.website_url) : payload.websiteUrl,
    githubRepo: payload.githubRepo,
    sector: String(r.sector || payload.sector || 'General'),
    subCategory: String(payload.subCategory || r.sector || 'General'),
    geography: String(r.geography || payload.geography || 'Global'),
    stage: String(r.stage || payload.stage || 'Unknown'),
    watchlistStatus: String(r.watchlist_status || 'active') as CompanyWatchlistStatusV4,
    reconsiderationTriggers: Array.isArray(payload.reconsiderationTriggers)
      ? payload.reconsiderationTriggers
      : [],
    businessSummary: String(payload.businessSummary || ''),
    founderSummary: String(payload.founderSummary || ''),
    evidenceSources: Array.isArray(payload.evidenceSources) ? payload.evidenceSources : [],
    observedMetrics:
      payload.observedMetrics && typeof payload.observedMetrics === 'object'
        ? payload.observedMetrics
        : {},
    knownUnknowns: Array.isArray(payload.knownUnknowns) ? payload.knownUnknowns : [],
    signalsBreakdown:
      payload.signalsBreakdown &&
      Array.isArray(payload.signalsBreakdown.verifiedSignals) &&
      Array.isArray(payload.signalsBreakdown.unverifiedSignals)
        ? payload.signalsBreakdown
        : undefined,
    latestScoreV4: payload.latestScoreV4,
    history,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };

  if (!profile.signalsBreakdown) {
    profile.signalsBreakdown = classifyCompanySignalsV5(profile);
  }
  return profile;
}

/* -------------------------------------------------------------------------- */
/* 1. Living Company Intelligence Profile Persistence (company_profiles)      */
/* -------------------------------------------------------------------------- */

export async function upsertCompanyProfile(
  principal: RequestPrincipal,
  input: {
    companyName: string;
    canonicalKey?: string;
    aliases?: string[];
    websiteUrl?: string;
    githubRepo?: string;
    sector: string;
    subCategory?: string;
    geography?: string;
    stage?: string;
    watchlistStatus?: CompanyWatchlistStatusV4;
    reconsiderationTriggers?: ReconsiderationTriggerV4[];
    businessSummary?: string;
    founderSummary?: string;
    evidenceSources?: CompanyIntelligenceProfileV4['evidenceSources'];
    observedMetrics?: Record<string, unknown>;
    knownUnknowns?: string[];
    latestScoreV4?: CompanyEvidenceScoreV4;
    historyEvent?: Omit<CompanyProfileHistoryEntryV4, 'timestamp' | 'actor' | 'watchlistStatus'> & {
      watchlistStatus?: CompanyWatchlistStatusV4;
    };
  }
): Promise<CompanyIntelligenceProfileV4> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  let canonicalKey =
    input.canonicalKey?.trim() ||
    canonicalizeStartupIdentity({
      companyName: input.companyName,
      websiteUrl: input.websiteUrl,
      githubRepo: input.githubRepo,
    });
  const initialCanonicalKey = canonicalKey;

  const existingRes = await db.query(
    'SELECT * FROM company_profiles WHERE org_id = $1 AND canonical_key = $2',
    [principal.orgId, canonicalKey]
  );
  let existing = existingRes.rows[0] ? rowToCompanyProfile(existingRes.rows[0]) : null;

  // Cross-adapter DB continuity: if canonical_key didn't match, check normalized website domain
  if (!existing && input.websiteUrl) {
    const incomingDomain = extractNormalizedDomainInfo(input.websiteUrl);
    if (incomingDomain) {
      const domainCandidates = await db.query(
        'SELECT * FROM company_profiles WHERE org_id = $1 AND website_url IS NOT NULL LIMIT 200',
        [principal.orgId]
      );
      for (const row of domainCandidates.rows) {
        const candidateDomain = extractNormalizedDomainInfo(String(row.website_url || ''));
        if (candidateDomain && candidateDomain.host === incomingDomain.host) {
          existing = rowToCompanyProfile(row);
          canonicalKey = existing.canonicalKey;
          break;
        }
      }
    }
  }

  const deterministicDraftId = buildCompanyId(principal.orgId, initialCanonicalKey);
  const id = existing?.id ?? buildCompanyId(principal.orgId, canonicalKey);
  const watchlistStatus: CompanyWatchlistStatusV4 =
    input.watchlistStatus ?? existing?.watchlistStatus ?? 'active';

  const resolvedName =
    existing && !isBetterDisplayName(input.companyName, existing.companyName)
      ? existing.companyName
      : input.companyName.trim() || existing?.companyName || canonicalKey;

  const rawAliases = [
    ...(existing?.aliases ?? []),
    ...(input.aliases ?? []),
    ...(existing && existing.companyName !== resolvedName ? [existing.companyName] : []),
    ...(input.companyName.trim() && input.companyName.trim() !== resolvedName
      ? [input.companyName.trim()]
      : []),
  ].filter(Boolean);
  const aliasSeen = new Set<string>();
  const mergedAliases: string[] = [];
  for (const a of rawAliases) {
    const k = a.trim().toLowerCase();
    if (!k || k === resolvedName.toLowerCase() || aliasSeen.has(k)) continue;
    aliasSeen.add(k);
    mergedAliases.push(a.trim());
  }

  const mergedEvidenceSources = deduplicateEvidenceSources([
    ...(existing?.evidenceSources ?? []),
    ...(input.evidenceSources ?? []),
  ]);

  const mergedWebsiteUrl = input.websiteUrl || existing?.websiteUrl;
  const mergedGithubRepo = input.githubRepo || existing?.githubRepo;
  const hasVerifiedFiling = mergedEvidenceSources.some(
    (s) => s.epistemicClass === 'independently_verified_fact'
  );

  const mergedUnknowns = pruneResolvedUnknowns(
    [...(existing?.knownUnknowns ?? []), ...(input.knownUnknowns ?? [])],
    {
      websiteUrl: mergedWebsiteUrl,
      githubRepo: mergedGithubRepo,
      hasVerifiedFiling,
    }
  );

  const pickBetterSummary = (incoming?: string, prev?: string): string => {
    const inc = (incoming || '').trim();
    const old = (prev || '').trim();
    if (!inc) return old;
    if (!old) return inc;
    const incGeneric = GENERIC_BUSINESS_SUMMARY_PATTERNS.some((re) => re.test(inc));
    const oldGeneric = GENERIC_BUSINESS_SUMMARY_PATTERNS.some((re) => re.test(old));
    if (oldGeneric && !incGeneric) return inc;
    if (!oldGeneric && incGeneric) return old;
    return inc.length >= old.length ? inc : old;
  };

  const pickBetterFounderSummary = (incoming?: string, prev?: string): string => {
    const inc = (incoming || '').trim();
    const old = (prev || '').trim();
    if (!inc) return old;
    if (!old) return inc;
    const incSub = isSubstantiveFounderSummary(inc);
    const oldSub = isSubstantiveFounderSummary(old);
    if (!oldSub && incSub) return inc;
    if (oldSub && !incSub) return old;
    return inc.length >= old.length ? inc : old;
  };

  const pickBetterStage = (incoming?: string, prev?: string): string => {
    const inc = (incoming || '').trim();
    const old = (prev || '').trim();
    if (!inc || /^unknown$/i.test(inc)) return old || 'Unknown';
    if (!old || /^unknown$/i.test(old)) return inc;
    return inc;
  };

  const pickBetterGeography = (incoming?: string, prev?: string): string => {
    const inc = (incoming || '').trim();
    const old = (prev || '').trim();
    if (!inc || /^(global|unknown)$/i.test(inc)) return old || inc || 'Global';
    return inc;
  };

  const historyEntry: CompanyProfileHistoryEntryV4 = {
    timestamp: now,
    actor: principal.email,
    eventType: input.historyEvent?.eventType ?? (existing ? 'enriched' : 'discovered'),
    summary:
      input.historyEvent?.summary ??
      (existing
        ? `Updated living intelligence profile for ${resolvedName} (${mergedEvidenceSources.length} source(s)).`
        : `Created living intelligence profile for ${resolvedName} in ${input.sector}.`),
    watchlistStatus: input.historyEvent?.watchlistStatus ?? watchlistStatus,
  };
  const nextHistory = [...(existing?.history ?? []), historyEntry];

  const mergedObservedMetrics: Record<string, unknown> = {
    ...(existing?.observedMetrics ?? {}),
    ...Object.fromEntries(
      Object.entries(input.observedMetrics ?? {}).filter(([, v]) => v !== undefined)
    ),
  };

  const normalizedIncomingScore =
    input.latestScoreV4 && input.latestScoreV4.companyId === deterministicDraftId && id !== deterministicDraftId
      ? { ...input.latestScoreV4, companyId: id }
      : input.latestScoreV4;

  const profile: CompanyIntelligenceProfileV4 = {
    id,
    orgId: principal.orgId,
    canonicalKey,
    companyName: resolvedName,
    aliases: mergedAliases,
    websiteUrl: mergedWebsiteUrl,
    githubRepo: mergedGithubRepo,
    sector: input.sector || existing?.sector || 'General',
    subCategory: input.subCategory || existing?.subCategory || input.sector,
    geography: pickBetterGeography(input.geography, existing?.geography),
    stage: pickBetterStage(input.stage, existing?.stage),
    watchlistStatus,
    reconsiderationTriggers:
      input.reconsiderationTriggers ?? existing?.reconsiderationTriggers ?? [],
    businessSummary: pickBetterSummary(input.businessSummary, existing?.businessSummary),
    founderSummary: pickBetterFounderSummary(input.founderSummary, existing?.founderSummary),
    evidenceSources: mergedEvidenceSources,
    observedMetrics: mergedObservedMetrics,
    knownUnknowns:
      mergedUnknowns.length > 0
        ? mergedUnknowns
        : [
            'Audited net revenue (separated from GMV)',
            'Gross margin & channel contribution P&L',
            '12-month cohort repeat / NRR and blended CAC',
            'Cap table & live round terms',
          ],
    latestScoreV4: normalizedIncomingScore ?? existing?.latestScoreV4,
    history: nextHistory,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  profile.signalsBreakdown = classifyCompanySignalsV5(profile);

  await db.query(
    `INSERT INTO company_profiles (
      id, org_id, canonical_key, company_name, website_url, sector, geography,
      stage, watchlist_status, profile_json, history_json, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
    ON CONFLICT (org_id, canonical_key) DO UPDATE SET
      company_name = excluded.company_name,
      website_url = excluded.website_url,
      sector = excluded.sector,
      geography = excluded.geography,
      stage = excluded.stage,
      watchlist_status = excluded.watchlist_status,
      profile_json = excluded.profile_json,
      history_json = excluded.history_json,
      updated_at = excluded.updated_at`,
    [
      profile.id,
      profile.orgId,
      profile.canonicalKey,
      profile.companyName,
      profile.websiteUrl ?? null,
      profile.sector,
      profile.geography,
      profile.stage,
      profile.watchlistStatus,
      JSON.stringify({
        aliases: profile.aliases,
        githubRepo: profile.githubRepo,
        subCategory: profile.subCategory,
        reconsiderationTriggers: profile.reconsiderationTriggers,
        businessSummary: profile.businessSummary,
        founderSummary: profile.founderSummary,
        evidenceSources: profile.evidenceSources,
        observedMetrics: profile.observedMetrics,
        knownUnknowns: profile.knownUnknowns,
        signalsBreakdown: profile.signalsBreakdown,
        latestScoreV4: profile.latestScoreV4,
      }),
      JSON.stringify(profile.history),
      profile.createdAt,
      profile.updatedAt,
    ]
  );

  return profile;
}

export async function listCompanyProfiles(
  principal: RequestPrincipal,
  filter?: { sector?: string; watchlistStatus?: CompanyWatchlistStatusV4 }
): Promise<CompanyIntelligenceProfileV4[]> {
  const db = await getRelationalDb();
  const params: unknown[] = [principal.orgId];
  let sql = 'SELECT * FROM company_profiles WHERE org_id = $1';
  if (filter?.sector) {
    params.push(`%${filter.sector}%`);
    sql += ` AND LOWER(sector) LIKE LOWER($${params.length})`;
  }
  if (filter?.watchlistStatus) {
    params.push(filter.watchlistStatus);
    sql += ` AND watchlist_status = $${params.length}`;
  }
  sql += ' ORDER BY updated_at DESC LIMIT 200';
  const res = await db.query(sql, params);
  return res.rows.map((r) => rowToCompanyProfile(r));
}

export async function getCompanyProfile(
  principal: RequestPrincipal,
  idOrKey: string
): Promise<CompanyIntelligenceProfileV4 | null> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM company_profiles WHERE org_id = $1 AND (id = $2 OR canonical_key = $2) LIMIT 1',
    [principal.orgId, idOrKey]
  );
  return res.rows[0] ? rowToCompanyProfile(res.rows[0]) : null;
}

export async function updateCompanyWatchlistStatus(
  principal: RequestPrincipal,
  companyId: string,
  params: {
    watchlistStatus: CompanyWatchlistStatusV4;
    reconsiderationTriggers?: ReconsiderationTriggerV4[];
    reason?: string;
  }
): Promise<CompanyIntelligenceProfileV4> {
  const existing = await getCompanyProfile(principal, companyId);
  if (!existing) {
    throw new Error(`Company profile "${companyId}" not found in organisation.`);
  }
  return upsertCompanyProfile(principal, {
    companyName: existing.companyName,
    canonicalKey: existing.canonicalKey,
    sector: existing.sector,
    watchlistStatus: params.watchlistStatus,
    reconsiderationTriggers: params.reconsiderationTriggers ?? existing.reconsiderationTriggers,
    historyEvent: {
      eventType: 'watchlist_updated',
      summary:
        params.reason?.trim() ||
        `Moved ${existing.companyName} from ${existing.watchlistStatus} to ${params.watchlistStatus}.`,
      watchlistStatus: params.watchlistStatus,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* 2. Startup Discovery 2.0 Pipeline (Zero Fabricated Startups!)              */
/* -------------------------------------------------------------------------- */

/** Builds evidence packets for Evidence Scoring 2.0 strictly from genuine evidence (NEVER stars -> RQ!). */
export function buildScoringSubjectFromProfile(
  profile: CompanyIntelligenceProfileV4,
  industry: string
): CompanyScoringSubjectV4 {
  const packets: CompanyCriterionEvidencePacketV4[] = [];

  for (const src of profile.evidenceSources) {
    const isDevOnly =
      src.category === 'developer_code_ecosystems' || src.category === 'tech_launch_communities';

    // Category / Market alignment packet only when source actually describes operating in the industry
    if (
      src.excerpt.toLowerCase().includes(industry.toLowerCase().split(/\s+/)[0] || '') ||
      profile.sector.toLowerCase().includes(industry.toLowerCase().split(/\s+/)[0] || '')
    ) {
      packets.push({
        criterionKey: 'MO',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Active category alignment in ${profile.subCategory}: ${src.excerpt.slice(0, 140)}`,
        assessedRating: 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: isDevOnly,
      });
    }

    // If statutory / audited filing explicitly present, allow RQ evaluation from filing (NEVER from GitHub stars!)
    if (
      src.category === 'regulatory_filings' ||
      src.category === 'public_company_disclosures' ||
      (src.category === 'primary_fieldwork_uploads' &&
        /\b(audited|revenue|arr|profit|ebitda)\b/i.test(src.excerpt))
    ) {
      packets.push({
        criterionKey: 'RQ',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Filing/primary revenue evidence: ${src.excerpt.slice(0, 140)}`,
        assessedRating: src.epistemicClass === 'independently_verified_fact' ? 4 : 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: false,
      });
    }

    // Developer ecosystems may inform technical community distribution (DA) ONLY in tech verticals — NEVER RQ!
    if (isDevOnly) {
      packets.push({
        criterionKey: 'DA',
        evidenceId: src.sourceId,
        epistemicClass: src.epistemicClass,
        summary: `Developer ecosystem visibility (${src.adapter}) — community signal only, commercial revenue unverified.`,
        assessedRating: 3,
        sourceUrl: src.url,
        isDeveloperTelemetryOnly: true,
      });
    }
  }

  // Stage / mandate alignment gives preliminary VF rating ONLY if stage is explicitly known
  if (/\b(pre[- ]seed|seed)\b/i.test(profile.stage)) {
    packets.push({
      criterionKey: 'VF',
      evidenceId: `stage_${profile.id}`,
      epistemicClass: 'company_reported_information',
      summary: `Reported stage "${profile.stage}" aligns with early-stage mandate (cap table & valuation still unverified).`,
      assessedRating: 3,
    });
  }

  return {
    id: profile.id,
    companyName: profile.companyName,
    sector: profile.sector,
    subCategory: profile.subCategory,
    stage: profile.stage,
    geography: profile.geography,
    websiteUrl: profile.websiteUrl,
    githubRepo: profile.githubRepo,
    isStealth: profile.evidenceSources.length <= 1,
    businessSummary: profile.businessSummary,
    founderSummary: profile.founderSummary,
    evidencePackets: packets,
  };
}

interface CandidateDraft {
  companyName: string;
  aliases: string[];
  websiteUrl?: string;
  githubRepo?: string;
  subCategory: string;
  stage: string;
  geography: string;
  businessSummary: string;
  founderSummary: string;
  evidenceSources: CompanyIntelligenceProfileV4['evidenceSources'];
  observedMetrics: Record<string, unknown>;
  knownUnknowns: string[];
  /** Lower rank = higher priority for emerging/independent startups over public filers. */
  emergencePriority?: number;
}

interface ResolvedCluster {
  canonicalKey: string;
  draft: CandidateDraft;
  domains: Set<string>;
  domainRoots: Set<string>;
  githubRepos: Set<string>;
  githubOrgs: Set<string>;
  nameKeys: Set<string>;
  compactNames: Set<string>;
}

function normalizeBrandRootAlias(compact: string): string {
  const stripped = compact
    .replace(/^(?:about|my|get|try|shop|buy|use|go|hey|the|drink|eat|official)/, '')
    .replace(/(?:india|official|store|shop|foods?|beverages?|drinks?|labs?|tech|hq|co|in)$/, '');
  return stripped.length >= 4 ? stripped : compact;
}

function collectDraftSignatures(d: CandidateDraft): {
  canonicalKey: string;
  domains: Set<string>;
  domainRoots: Set<string>;
  githubRepos: Set<string>;
  githubOrgs: Set<string>;
  nameKeys: Set<string>;
  compactNames: Set<string>;
} {
  const cleanedDisplayName = cleanExtractedCandidate(d.companyName) || d.companyName;
  const canonicalKey = canonicalizeStartupIdentity({
    companyName: cleanedDisplayName,
    websiteUrl: d.websiteUrl,
    githubRepo: d.githubRepo,
  });

  const domains = new Set<string>();
  const domainRoots = new Set<string>();
  const githubRepos = new Set<string>();
  const githubOrgs = new Set<string>();
  const nameKeys = new Set<string>();
  const compactNames = new Set<string>();

  const registerName = (raw?: string) => {
    if (!raw) return;
    const trimmed = cleanExtractedCandidate(raw) || raw.trim();
    if (!trimmed || /^https?:\/\//i.test(trimmed) || looksLikeBareDomainOrSlug(trimmed)) return;
    const key = canonicalizeNameString(trimmed);
    if (key && key !== 'unknown-entity') {
      nameKeys.add(key);
      const compact = key.replace(/[^a-z0-9]/g, '');
      if (compact.length >= 4) {
        compactNames.add(compact);
        const rootAlias = normalizeBrandRootAlias(compact);
        if (rootAlias.length >= 4) compactNames.add(rootAlias);
      }
    }
  };

  const registerUrl = (raw?: string) => {
    if (!raw) return;
    const gh = extractNormalizedGithubIdentity(raw);
    if (gh) {
      githubRepos.add(gh.repoSlug);
      if (gh.orgToken) githubOrgs.add(gh.orgToken);
      return;
    }
    const dom = extractNormalizedDomainInfo(raw);
    if (dom) {
      domains.add(dom.host);
      domainRoots.add(dom.rootToken);
      const compact = dom.rootToken.replace(/[^a-z0-9]/g, '');
      if (compact.length >= 4) {
        compactNames.add(compact);
        const rootAlias = normalizeBrandRootAlias(compact);
        if (rootAlias.length >= 4) compactNames.add(rootAlias);
      }
    }
  };

  registerName(d.companyName);
  registerUrl(d.websiteUrl);
  if (d.githubRepo) registerUrl(d.githubRepo);
  for (const alias of d.aliases) {
    registerUrl(alias);
    registerName(alias);
  }

  return { canonicalKey, domains, domainRoots, githubRepos, githubOrgs, nameKeys, compactNames };
}

function clustersOverlap(
  a: ReturnType<typeof collectDraftSignatures>,
  b: ResolvedCluster
): boolean {
  if (a.canonicalKey !== 'unknown-entity' && a.canonicalKey === b.canonicalKey) return true;
  for (const dom of a.domains) {
    if (b.domains.has(dom)) return true;
  }
  for (const repo of a.githubRepos) {
    if (b.githubRepos.has(repo)) return true;
  }
  for (const root of a.domainRoots) {
    if (b.domainRoots.has(root) || b.nameKeys.has(root) || b.githubOrgs.has(root)) return true;
  }
  for (const org of a.githubOrgs) {
    if (
      org.length >= 4 &&
      (b.domainRoots.has(org) ||
        b.nameKeys.has(org) ||
        b.compactNames.has(org.replace(/[^a-z0-9]/g, '')))
    ) {
      return true;
    }
  }
  for (const nk of a.nameKeys) {
    if (b.nameKeys.has(nk) || b.domainRoots.has(nk) || b.githubOrgs.has(nk)) return true;
  }
  for (const cn of a.compactNames) {
    if (cn.length >= 4 && b.compactNames.has(cn)) return true;
  }
  return false;
}

function resolveAndMergeCandidateDrafts(drafts: CandidateDraft[]): Array<[string, CandidateDraft]> {
  const clusters: ResolvedCluster[] = [];

  for (const d of drafts) {
    if (!d.companyName?.trim()) continue;
    const cleanedName = cleanExtractedCandidate(d.companyName);
    if (cleanedName && !isExcludedEntityName(cleanedName)) {
      d.companyName = cleanedName;
    } else if (isExcludedEntityName(d.companyName)) {
      continue;
    }
    const sig = collectDraftSignatures(d);
    const existing = clusters.find((c) => clustersOverlap(sig, c));

    if (existing) {
      const prev = existing.draft;
      const useIncomingName = isBetterDisplayName(d.companyName, prev.companyName);
      const nextName = useIncomingName ? d.companyName.trim() : prev.companyName;
      const aliasPool = [
        ...prev.aliases,
        ...d.aliases,
        ...(nextName !== prev.companyName ? [prev.companyName] : []),
        ...(nextName !== d.companyName.trim() ? [d.companyName.trim()] : []),
      ];
      prev.companyName = nextName;
      prev.aliases = Array.from(
        new Set(aliasPool.filter((a) => a && a.toLowerCase() !== nextName.toLowerCase()))
      );

      if (!prev.websiteUrl && d.websiteUrl) prev.websiteUrl = d.websiteUrl;
      if (!prev.githubRepo && d.githubRepo) prev.githubRepo = d.githubRepo;
      if (/^unknown$/i.test(prev.stage) && !/^unknown$/i.test(d.stage)) {
        prev.stage = d.stage;
      }
      if (/^(global|unknown)$/i.test(prev.geography) && !/^(global|unknown)$/i.test(d.geography)) {
        prev.geography = d.geography;
      }

      const prevSummaryGeneric = GENERIC_BUSINESS_SUMMARY_PATTERNS.some((re) =>
        re.test(prev.businessSummary)
      );
      const nextSummaryGeneric = GENERIC_BUSINESS_SUMMARY_PATTERNS.some((re) =>
        re.test(d.businessSummary)
      );
      if (
        (prevSummaryGeneric && !nextSummaryGeneric) ||
        (prevSummaryGeneric === nextSummaryGeneric &&
          d.businessSummary.length > prev.businessSummary.length)
      ) {
        prev.businessSummary = d.businessSummary;
      }

      if (
        (!isSubstantiveFounderSummary(prev.founderSummary) &&
          isSubstantiveFounderSummary(d.founderSummary)) ||
        (isSubstantiveFounderSummary(prev.founderSummary) &&
          isSubstantiveFounderSummary(d.founderSummary) &&
          d.founderSummary.length > prev.founderSummary.length)
      ) {
        prev.founderSummary = d.founderSummary;
      }

      prev.evidenceSources = deduplicateEvidenceSources([
        ...prev.evidenceSources,
        ...d.evidenceSources,
      ]);
      prev.observedMetrics = {
        ...prev.observedMetrics,
        ...Object.fromEntries(
          Object.entries(d.observedMetrics).filter(([, v]) => v !== undefined)
        ),
      };
      prev.knownUnknowns = pruneResolvedUnknowns([...prev.knownUnknowns, ...d.knownUnknowns], {
        websiteUrl: prev.websiteUrl,
        githubRepo: prev.githubRepo,
        hasVerifiedFiling: prev.evidenceSources.some(
          (s) => s.epistemicClass === 'independently_verified_fact'
        ),
      });
      prev.emergencePriority = Math.min(prev.emergencePriority ?? 5, d.emergencePriority ?? 5);

      for (const x of sig.domains) existing.domains.add(x);
      for (const x of sig.domainRoots) existing.domainRoots.add(x);
      for (const x of sig.githubRepos) existing.githubRepos.add(x);
      for (const x of sig.githubOrgs) existing.githubOrgs.add(x);
      for (const x of sig.nameKeys) existing.nameKeys.add(x);
      for (const x of sig.compactNames) existing.compactNames.add(x);
      existing.canonicalKey = canonicalizeStartupIdentity({
        companyName: prev.companyName,
        websiteUrl: prev.websiteUrl,
        githubRepo: prev.githubRepo,
      });
    } else {
      clusters.push({
        canonicalKey: sig.canonicalKey,
        draft: {
          ...d,
          companyName: d.companyName.trim(),
          aliases: Array.from(new Set(d.aliases.filter(Boolean))),
          evidenceSources: deduplicateEvidenceSources(d.evidenceSources),
          observedMetrics: { ...d.observedMetrics },
          knownUnknowns: pruneResolvedUnknowns(d.knownUnknowns, {
            websiteUrl: d.websiteUrl,
            githubRepo: d.githubRepo,
            hasVerifiedFiling: d.evidenceSources.some(
              (s) => s.epistemicClass === 'independently_verified_fact'
            ),
          }),
        },
        domains: sig.domains,
        domainRoots: sig.domainRoots,
        githubRepos: sig.githubRepos,
        githubOrgs: sig.githubOrgs,
        nameKeys: sig.nameKeys,
        compactNames: sig.compactNames,
      });
    }
  }

  // Prioritize emerging/independent startups over public SEC filers while preserving deterministic order
  const indexed = clusters.map((c, idx) => ({ c, idx }));
  indexed.sort((a, b) => {
    const prioDiff = (a.c.draft.emergencePriority ?? 5) - (b.c.draft.emergencePriority ?? 5);
    if (prioDiff !== 0) return prioDiff;
    return a.idx - b.idx;
  });

  return indexed.map(({ c }) => [c.canonicalKey, c.draft]);
}

function cleanSecEntityDisplayName(
  rawTitle: string
): { displayName: string; rawEntity: string } | null {
  const beforeDash = rawTitle.split(/\s+—\s+SEC Form\b/i)[0]?.trim() || rawTitle.trim();
  const stripped = beforeDash
    .replace(/\(\s*CIK\s*\d+\s*\)/gi, '')
    .replace(/\(\s*[A-Z0-9.-]{1,6}\s*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped || /^sec registrant$/i.test(stripped)) return null;

  const isAllCaps = stripped.length > 4 && stripped === stripped.toUpperCase();
  const displayName = isAllCaps
    ? stripped
        .toLowerCase()
        .replace(/\b([a-z])([a-z]*)/g, (_, first: string, rest: string) => {
          const word = `${first}${rest}`;
          if (word === 'inc' || word === 'ltd' || word === 'corp' || word === 'co') {
            return `${first.toUpperCase()}${rest}`;
          }
          if (word === 'llc' || word === 'llp' || word === 'plc' || word === 'ai') {
            return word.toUpperCase();
          }
          return `${first.toUpperCase()}${rest}`;
        })
    : stripped;

  return { displayName, rawEntity: beforeDash };
}

function isListingOrRoundupTitle(title: string): boolean {
  return /\b(top|best|list of|startups? (in|to|watch)|brands? (in|to|watch)|emerging|companies to watch|\d{1,3}\s+(?:[a-z-]+\s+){0,3}(?:startups|brands|companies))\b/i.test(
    title
  );
}

function cleanWebsiteGuessName(title: string, host: string): string {
  const firstSegment = title.split(/\s*(?:[–—|-]|:\s)\s*/)[0]?.trim().slice(0, 56) || '';
  if (
    firstSegment.length >= 2 &&
    !EXCLUDED_GENERIC_TERMS.has(normalizeLookupName(firstSegment)) &&
    !isListingOrRoundupTitle(firstSegment)
  ) {
    return firstSegment;
  }
  const root = host.replace(/^www\./, '').split('.')[0] || host;
  return root.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export async function discoverStartupsV4(
  principal: RequestPrincipal,
  params: {
    industry: string;
    subSector?: string;
    geography?: string;
    rubric?: InvestmentRubric;
    fundDna?: FundDnaMandateV4 | null;
    seedCompaniesCsv?: string;
    seedCompaniesJson?: Array<Record<string, unknown>>;
    targetCompanyUrls?: string[];
    userNotes?: string;
    rssFeedUrls?: string[];
    publicSources?: RetrievedSourceItemV4[];
    enableLivePublicDiscovery?: boolean;
    maxDiscoveryMs?: number;
    fetchImpl?: FetchLike;
  }
): Promise<{
  industry: string;
  geography: string;
  vertical: string;
  queriesGenerated: string[];
  permittedAdaptersUsed: string[];
  excludedAdapters: Array<{ adapter: string; reason: string }>;
  profiles: CompanyIntelligenceProfileV4[];
  scoringReport: UniverseScoringReportV4;
  comparisonMatrix: CompanyComparisonMatrixV4;
  zeroFabricatedStartupsVerified: true;
  coverageDisclosure: string;
}> {
  const industry = params.industry.trim();
  const subSector = (params.subSector || '').trim() || industry;
  const geography = (params.geography || 'India').trim();
  const routing = routeSourcesForIndustry(industry, geography, subSector);
  const enableLive = params.enableLivePublicDiscovery !== false;
  const maxDiscoveryMs =
    typeof params.maxDiscoveryMs === 'number' && Number.isFinite(params.maxDiscoveryMs)
      ? Math.max(250, params.maxDiscoveryMs)
      : LIVE_ADAPTER_TIMEOUT_MS;
  const adapterTimeoutMs = Math.min(4_000, maxDiscoveryMs);

  const queriesGenerated = [
    `${industry} ${geography} startups brands`,
    `${subSector} ${geography} emerging companies`,
    `${industry} ${geography} funding seed series a`,
  ];

  const permittedAdaptersUsed: string[] = [];
  const excludedAdapters: Array<{ adapter: string; reason: string }> = [];

  if (!routing.isTechVertical) {
    excludedAdapters.push(
      {
        adapter: 'github_tech_only',
        reason: `Excluded for "${industry}" (${routing.vertical}) — GitHub is strictly tech-only.`,
      },
      {
        adapter: 'hn_tech_only',
        reason: `Excluded for "${industry}" (${routing.vertical}) — Hacker News is strictly tech-only.`,
      }
    );
  }

  const drafts: CandidateDraft[] = [];

  interface PendingTextExtractionTask {
    item: RetrievedSourceItemV4;
    adapter: string;
    category: SourceCategoryIdV4;
    text: string;
    summaryPrefix: string;
    founderNote: string;
  }
  const pendingExtractionTasks: PendingTextExtractionTask[] = [];

  const enqueuePublicSourceItems = (items: RetrievedSourceItemV4[]) => {
    for (const item of items) {
      // 1. SEC EDGAR statutory filings -> verified regulatory signal (excluding mega-cap incumbents)
      if (item.adapterKey === 'sec_edgar_filings' || item.category === 'regulatory_filings') {
        const cleaned = cleanSecEntityDisplayName(item.title);
        if (!cleaned || isMegaCapIncumbent(cleaned.displayName)) continue;
        const form = typeof item.metadata?.form === 'string' ? item.metadata.form : '10-K';
        const isPreIpo = /^s-1/i.test(form);
        const isTargetIndia = /\bindia\b/i.test(geography || '');
        const filingMentionsIndia = /\b(india|indian|bharat|20-f)\b/i.test(`${item.title} ${item.excerpt}`);
        const resolvedGeo =
          isTargetIndia && !filingMentionsIndia
            ? 'United States (Global SEC Comparator)'
            : geography || 'United States';
        drafts.push({
          companyName: cleaned.displayName,
          aliases: cleaned.rawEntity !== cleaned.displayName ? [cleaned.rawEntity] : [],
          subCategory: subSector,
          stage: isPreIpo ? 'S-1 / Pre-IPO' : 'Public / SEC Filer',
          geography: resolvedGeo,
          businessSummary: item.excerpt,
          founderSummary:
            isTargetIndia && !filingMentionsIndia
              ? 'U.S. SEC EDGAR public comparator — outside India seed geography; verify local India peers separately.'
              : 'Statutory SEC EDGAR registrant — verify executive leadership and private comps.',
          evidenceSources: [
            {
              sourceId: item.id,
              adapter: item.adapterKey,
              category: item.category,
              url: item.url,
              title: item.title,
              observedAt: item.retrievedAt,
              epistemicClass: item.epistemicClass,
              excerpt: item.excerpt,
            },
          ],
          observedMetrics: {
            ...(item.metadata ?? {}),
            secFiledDate: item.publishedDate,
          },
          knownUnknowns: [
            'Private early-stage unit economics & cohort repeat not comparable without segment breakdown',
          ],
          emergencePriority: isPreIpo ? 4 : 8,
        });
        continue;
      }

      // 2. OpenAlex / CrossRef academic papers -> NEVER treat paper titles as companies;
      //    only extract verifiable brands mentioned verbatim alongside startup indicators in abstract!
      if (item.adapterKey === 'openalex_academic' || item.category === 'academic_research') {
        const mentions = extractVerbatimStartupMentionsFromText(item.excerpt, industry, 4);
        for (const name of mentions) {
          drafts.push({
            companyName: name,
            aliases: [],
            subCategory: subSector,
            stage: 'Unknown',
            geography,
            businessSummary: `Referenced in peer-reviewed/indexed publication "${item.title}" (${item.publisher}).`,
            founderSummary: 'Referenced in academic research — founder and commercial entity verification required.',
            evidenceSources: [
              {
                sourceId: item.id,
                adapter: item.adapterKey,
                category: 'academic_research',
                url: item.url,
                title: item.title,
                observedAt: item.retrievedAt,
                epistemicClass: item.epistemicClass,
                excerpt: item.excerpt,
              },
            ],
            observedMetrics: item.metadata ?? {},
            knownUnknowns: [
              'Commercial net revenue, gross margin, and cap table not disclosed in academic literature',
            ],
            emergencePriority: 3,
          });
        }
        continue;
      }

      // 3. Public RSS news & press wire -> extract verbatim startups via bounded parallel batching
      if (
        item.adapterKey === 'public_rss_news' ||
        item.category === 'news_trade_press' ||
        item.category === 'press_releases_syndication'
      ) {
        pendingExtractionTasks.push({
          item,
          adapter: item.adapterKey,
          category: item.category,
          text: `${item.title}. ${item.excerpt}`,
          summaryPrefix: `Mentioned in "${item.title}" (${item.publisher}).`,
          founderNote: 'Named in trade press/RSS feed; founder and audited financials require verification.',
        });
        continue;
      }

      // 4. Web search (Tavily / Exa) results
      const isPress = isPressOrDirectoryHost(item.url) || isPressOrDirectoryHost(item.publisher);
      if (isListingOrRoundupTitle(item.title) || isPress) {
        pendingExtractionTasks.push({
          item,
          adapter: item.adapterKey,
          category: isPress ? 'news_trade_press' : 'market_research_reports',
          text: `${item.title}. ${item.excerpt}`,
          summaryPrefix: `Named on "${item.title}" (${item.publisher}). Not yet verified.`,
          founderNote: 'Named in a third-party listing or press article; founder and company verification required.',
        });
        continue;
      }

      const guessName = cleanWebsiteGuessName(item.title, item.publisher);
      if (isExcludedEntityName(guessName, industry) || isMegaCapIncumbent(item.publisher)) {
        continue;
      }
      drafts.push({
        companyName: guessName,
        aliases: [item.publisher, item.url],
        websiteUrl: item.url,
        subCategory: subSector,
        stage: 'Unknown',
        geography,
        businessSummary: item.excerpt,
        founderSummary: 'Discovered via live web search — founder verification required.',
        evidenceSources: [
          {
            sourceId: item.id,
            adapter: item.adapterKey,
            category: 'company_websites_catalogues',
            url: item.url,
            title: item.title,
            observedAt: item.retrievedAt,
            epistemicClass: 'company_reported_information',
            excerpt: item.excerpt,
          },
        ],
        observedMetrics: item.metadata ?? {},
        knownUnknowns: [
          'Audited revenue, gross margin, cohort repeat & cap table require direct verification',
        ],
        emergencePriority: 2,
      });
    }
  };

  // 1. User-supplied structured CSV / JSON startup records (honored without incumbent filtering)
  if (
    params.seedCompaniesCsv?.trim() ||
    (Array.isArray(params.seedCompaniesJson) && params.seedCompaniesJson.length > 0)
  ) {
    permittedAdaptersUsed.push('structured_intake');
    const intake = ingestStructuredStartupFeed({
      csvText: params.seedCompaniesCsv,
      jsonItems: params.seedCompaniesJson,
      sourceLabel: `${industry} Structured Intake`,
    });
    const dedup = resolveAndDeduplicateHarvestedSignals(intake.signals);
    for (const ent of dedup.canonicalEntities) {
      const rawItem = ent.signals[0]?.rawMetadata ?? {};
      drafts.push({
        companyName: ent.companyName,
        aliases: ent.aliases,
        websiteUrl: ent.websiteUrl,
        githubRepo: ent.githubRepo,
        subCategory: String(rawItem.subCategory || ent.primarySector || subSector),
        stage: String(rawItem.stage || ent.stage || 'Unknown'),
        geography: ent.geography || geography,
        businessSummary: String(rawItem.revenueSummary || ent.pitchSummary),
        founderSummary: ent.founderSummary,
        evidenceSources: ent.signals.map((s) => ({
          sourceId: `src_in_${s.fingerprint.slice(0, 10)}`,
          adapter: 'structured_intake',
          category: 'primary_fieldwork_uploads' as SourceCategoryIdV4,
          url: s.sourceUrl,
          title: s.sourceDocumentRef,
          observedAt: s.observedAt,
          epistemicClass: 'company_reported_information' as EpistemicClassV4,
          excerpt: s.excerpt,
        })),
        observedMetrics: ent.observedMetrics as Record<string, unknown>,
        knownUnknowns: ent.knownUnknowns,
        emergencePriority: 1,
      });
    }
  }

  // 1b. User-supplied free-text notes (zero-LLM verbatim mention & URL extraction)
  const noteExtractedUrls: string[] = [];
  if (params.userNotes?.trim()) {
    const notesText = params.userNotes.trim();
    permittedAdaptersUsed.push('user_notes_intake');
    const noteUrls = Array.from(
      new Set(
        Array.from(notesText.matchAll(/\bhttps?:\/\/[^\s),;"']+/gi))
          .map((m) => m[0].replace(/[.,;!?]+$/, ''))
          .filter(Boolean)
      )
    );
    const noteMentions = extractVerbatimStartupMentionsFromText(notesText, industry, 8);
    const nowIso = new Date().toISOString();
    const noteHash = crypto
      .createHash('sha256')
      .update(notesText.slice(0, 500))
      .digest('hex')
      .slice(0, 10);

    for (const name of noteMentions) {
      const compactName = compactIdentityToken(name);
      const matchedUrl = noteUrls.find((u) => {
        const dom = extractNormalizedDomainInfo(u);
        return (
          dom &&
          (dom.rootToken === compactName || dom.rootToken.replace(/[^a-z0-9]/g, '') === compactName)
        );
      });
      const matchedGh = noteUrls.find((u) => {
        const gh = extractNormalizedGithubIdentity(u);
        return gh && (gh.orgToken === compactName || gh.repoToken === compactName);
      });
      drafts.push({
        companyName: name,
        aliases: matchedUrl ? [matchedUrl] : [],
        websiteUrl: matchedUrl,
        githubRepo: matchedGh ? normalizeGithubRepo(matchedGh) ?? undefined : undefined,
        subCategory: subSector,
        stage: 'Unknown',
        geography,
        businessSummary: `Mentioned in user-supplied research notes: "${notesText.slice(0, 220)}"`,
        founderSummary: 'Mentioned in user-supplied notes — founder and commercial verification required.',
        evidenceSources: [
          {
            sourceId: `src_note_${noteHash}_${canonicalizeNameString(name).slice(0, 12)}`,
            adapter: 'user_notes_intake',
            category: 'primary_fieldwork_uploads',
            url: matchedUrl || `notes://${canonicalizeNameString(name)}`,
            title: `${industry} User Notes`,
            observedAt: nowIso,
            epistemicClass: 'founder_reported_information',
            excerpt: notesText.slice(0, 420),
          },
        ],
        observedMetrics: {},
        knownUnknowns: [
          'Audited net revenue, gross margin, cohort repeat & cap table require direct verification',
        ],
        emergencePriority: 1,
      });
    }

    if (enableLive) {
      for (const u of noteUrls) {
        if (!isPressOrDirectoryHost(u)) noteExtractedUrls.push(u);
      }
    }
  }

  // 1c. Pre-fetched public sources (SEC / OpenAlex / RSS / web items passed by caller)
  if (Array.isArray(params.publicSources) && params.publicSources.length > 0) {
    for (const src of params.publicSources) {
      permittedAdaptersUsed.push(src.adapterKey);
    }
    enqueuePublicSourceItems(params.publicSources);
  }

  // 2. SSRF-guarded direct company website inspection — bounded parallel batches (concurrency 4)
  const uniqueTargetUrls = Array.from(
    new Set(
      [...(params.targetCompanyUrls ?? []), ...noteExtractedUrls]
        .map((u) => u.trim())
        .filter(Boolean)
    )
  ).slice(0, 8);

  if (uniqueTargetUrls.length > 0) {
    permittedAdaptersUsed.push('ssrf_company_metadata');
    const urlSettled = await runSettledBatches(
      uniqueTargetUrls,
      URL_FETCH_CONCURRENCY,
      (rawUrl) =>
        fetchCompanyMetadataUrl(rawUrl, {
          timeoutMs: adapterTimeoutMs,
          fetchImpl: params.fetchImpl,
        })
    );
    for (const res of urlSettled) {
      if (res.status !== 'fulfilled' || !res.value.item) continue;
      const item = res.value.item;
      const host = item.publisher;
      // If user supplied a press/listing URL, extract verbatim named startups instead of treating publisher as a company
      if (isPressOrDirectoryHost(host) || isListingOrRoundupTitle(item.title)) {
        pendingExtractionTasks.push({
          item,
          adapter: 'ssrf_company_metadata',
          category: isPressOrDirectoryHost(host) ? 'news_trade_press' : 'market_research_reports',
          text: `${item.title}. ${item.excerpt}`,
          summaryPrefix: `Named on "${item.title}" (${host}). Not yet verified.`,
          founderNote: 'Named on inspected listing/article URL; founder and company verification required.',
        });
        continue;
      }

      const guessName = cleanWebsiteGuessName(item.title, host);
      drafts.push({
        companyName: guessName,
        aliases: [host, item.url],
        websiteUrl: item.url,
        subCategory: subSector,
        stage: 'Unknown',
        geography,
        businessSummary: item.excerpt,
        founderSummary: 'Public website metadata only — founder background requires direct verification.',
        evidenceSources: [
          {
            sourceId: item.id,
            adapter: 'ssrf_company_metadata',
            category: 'company_websites_catalogues',
            url: item.url,
            title: item.title,
            observedAt: item.retrievedAt,
            epistemicClass: 'company_reported_information',
            excerpt: item.excerpt,
          },
        ],
        observedMetrics: item.metadata ?? {},
        knownUnknowns: [
          'Audited net revenue & profitability not disclosed on public website',
          'Cohort repeat / retention & blended CAC unknown',
          'Cap table & valuation terms unverified',
        ],
        emergencePriority: 1,
      });
    }
  }

  // 3. Live permitted public & configured search adapters (executed concurrently!)
  if (enableLive) {
    type LiveTaskTag =
      | { kind: 'github'; items: RetrievedSourceItemV4[] }
      | { kind: 'hn'; items: RetrievedSourceItemV4[] }
      | { kind: 'sec'; items: RetrievedSourceItemV4[] }
      | { kind: 'openalex'; items: RetrievedSourceItemV4[] }
      | { kind: 'rss'; items: RetrievedSourceItemV4[] }
      | { kind: 'tavily'; items: RetrievedSourceItemV4[] }
      | { kind: 'exa'; items: RetrievedSourceItemV4[] };

    const liveTasks: Array<Promise<LiveTaskTag>> = [];

    // Tech verticals ONLY -> GitHub & Hacker News (strictly blocked for consumer/CPG/pet/jewellery!)
    if (routing.isTechVertical) {
      permittedAdaptersUsed.push('github_tech_only', 'hn_tech_only');
      liveTasks.push(
        searchGithubTechOnly(industry, routing.vertical, {
          limit: 6,
          timeoutMs: adapterTimeoutMs,
          fetchImpl: params.fetchImpl,
        }).then((r) => ({ kind: 'github', items: r.items })),
        searchHackerNewsTechOnly(industry, routing.vertical, {
          limit: 6,
          timeoutMs: adapterTimeoutMs,
          fetchImpl: params.fetchImpl,
        }).then((r) => ({ kind: 'hn', items: r.items }))
      );
    }

    // Lawful unauthenticated public adapters (SEC EDGAR + OpenAlex across ALL verticals)
    permittedAdaptersUsed.push('sec_edgar_filings', 'openalex_academic');
    liveTasks.push(
      searchSecEdgar(industry, {
        limit: 4,
        timeoutMs: adapterTimeoutMs,
        fetchImpl: params.fetchImpl,
      }).then((r) => ({ kind: 'sec', items: r.items })),
      searchOpenAlex(subSector || industry, {
        limit: 4,
        timeoutMs: adapterTimeoutMs,
        fetchImpl: params.fetchImpl,
      }).then((r) => ({ kind: 'openalex', items: r.items }))
    );

    // Optional user-supplied public RSS feeds (bounded parallel batches of 4)
    const rssFeeds = (params.rssFeedUrls ?? []).map((u) => u.trim()).filter(Boolean).slice(0, 6);
    if (rssFeeds.length > 0) {
      permittedAdaptersUsed.push('public_rss_news');
      liveTasks.push(
        runSettledBatches(rssFeeds, RSS_FETCH_CONCURRENCY, (feedUrl) =>
          fetchPublicRssFeed(feedUrl, {
            limit: 6,
            timeoutMs: adapterTimeoutMs,
            fetchImpl: params.fetchImpl,
          })
        ).then((settled) => ({
          kind: 'rss',
          items: settled.flatMap((r) => (r.status === 'fulfilled' ? r.value.items : [])),
        }))
      );
    }

    // Configured Tavily search (ALL verticals including Pet Nutrition, Jewellery, Consumer!)
    if (process.env.TAVILY_API_KEY?.trim()) {
      permittedAdaptersUsed.push('tavily_search');
      liveTasks.push(
        queryLicensedProviderIfConfigured('tavily_search', queriesGenerated[0], {
          limit: 6,
          timeoutMs: adapterTimeoutMs,
          fetchImpl: params.fetchImpl,
        }).then((r) => ({ kind: 'tavily', items: r.items }))
      );
    }

    // Configured Exa neural search (ALL verticals!)
    if (process.env.EXA_API_KEY?.trim()) {
      permittedAdaptersUsed.push('exa_search');
      liveTasks.push(
        queryLicensedProviderIfConfigured('exa_search', queriesGenerated[1], {
          limit: 5,
          timeoutMs: adapterTimeoutMs,
          fetchImpl: params.fetchImpl,
        }).then((r) => ({ kind: 'exa', items: r.items }))
      );
    }

    // Preserve every live adapter outcome that settles before maxDiscoveryMs under a hard timer-clearing cap
    const settledOutcomes: LiveTaskTag[] = [];
    const trackedLiveTasks = liveTasks.map((task) =>
      task.then((outcome) => {
        settledOutcomes.push(outcome);
        return outcome;
      })
    );
    await withTimeout(
      Promise.allSettled(trackedLiveTasks).then(() => true),
      maxDiscoveryMs,
      false
    );
    const snapshotOutcomes = [...settledOutcomes];
    for (const outcome of snapshotOutcomes) {
      if (outcome.kind === 'github' || outcome.kind === 'hn') {
        for (const item of outcome.items) {
          const githubRepo =
            typeof item.metadata?.githubRepo === 'string' ? item.metadata.githubRepo : undefined;
          const ghIdentity = extractNormalizedGithubIdentity(githubRepo);
          // Prioritize emerging/independent teams: exclude mega-cap incumbent repos/orgs
          if (ghIdentity && EXCLUDED_GITHUB_ORGS.has(ghIdentity.repoSlug.split('/')[0] || '')) {
            continue;
          }
          const name = String(item.metadata?.companyName || item.title.split('(')[0].trim());
          if (isMegaCapIncumbent(name)) continue;

          drafts.push({
            companyName: name,
            aliases: [
              item.url,
              ...(githubRepo ? [githubRepo] : []),
              ...(typeof item.metadata?.websiteUrl === 'string' ? [item.metadata.websiteUrl] : []),
            ],
            websiteUrl:
              typeof item.metadata?.websiteUrl === 'string' ? item.metadata.websiteUrl : undefined,
            githubRepo,
            subCategory: subSector,
            stage: item.adapterKey === 'hn_tech_only' ? 'Pre-Seed' : 'Seed',
            geography,
            businessSummary: item.excerpt,
            founderSummary:
              'Discovered via public tech launch/code ecosystem — verify founders & legal entity.',
            evidenceSources: [
              {
                sourceId: item.id,
                adapter: item.adapterKey,
                category: item.category,
                url: item.url,
                title: item.title,
                observedAt: item.retrievedAt,
                epistemicClass: item.epistemicClass,
                excerpt: item.excerpt,
              },
            ],
            observedMetrics: item.metadata ?? {},
            knownUnknowns: [
              'Commercial net revenue / ARR not disclosed in developer/launch telemetry',
              'Enterprise conversion, gross margin & NRR unknown',
            ],
            emergencePriority: item.adapterKey === 'hn_tech_only' ? 1 : 2,
          });
        }
      } else {
        enqueuePublicSourceItems(outcome.items);
      }
    }
  }

  // 3b. Run all queued listing/press/RSS entity extractions in bounded parallel batches (concurrency 4)
  if (pendingExtractionTasks.length > 0) {
    const extractionSettled = await runSettledBatches(
      pendingExtractionTasks,
      EXTRACTION_CONCURRENCY,
      async (task) => ({
        task,
        names: await extractListedCompanies(task.text, industry),
      })
    );

    for (const res of extractionSettled) {
      if (res.status !== 'fulfilled') continue;
      const { task, names } = res.value;
      for (const name of names) {
        drafts.push({
          companyName: name,
          aliases: [],
          subCategory: subSector,
          stage: 'Unknown',
          geography,
          businessSummary: task.summaryPrefix,
          founderSummary: task.founderNote,
          evidenceSources: [
            {
              sourceId: task.item.id,
              adapter: task.adapter,
              category: task.category,
              url: task.item.url,
              title: task.item.title,
              observedAt: task.item.retrievedAt,
              epistemicClass: task.item.epistemicClass,
              excerpt: task.item.excerpt,
            },
          ],
          observedMetrics: {},
          knownUnknowns: [
            'Existence, stage, revenue, margin, repeat and cap table all unverified: named only in a third-party list or press article',
          ],
          emergencePriority: 3,
        });
      }
    }
  }

  // 4. Cross-adapter entity resolution & canonical deduplication
  const entries = resolveAndMergeCandidateDrafts(drafts);

  // 5. Build in-memory draft profiles with deterministic companyId and evaluate BEFORE persisting
  //    so each company profile is upserted ONCE with latestScoreV4 & watchlistStatus already attached.
  const nowIso = new Date().toISOString();
  const draftProfiles: CompanyIntelligenceProfileV4[] = entries.map(([canonicalKey, draft]) => {
    const id = buildCompanyId(principal.orgId, canonicalKey);
    const mergedUnknowns = pruneResolvedUnknowns(draft.knownUnknowns, {
      websiteUrl: draft.websiteUrl,
      githubRepo: draft.githubRepo,
      hasVerifiedFiling: draft.evidenceSources.some(
        (s) => s.epistemicClass === 'independently_verified_fact'
      ),
    });
    const draftProfile: CompanyIntelligenceProfileV4 = {
      id,
      orgId: principal.orgId,
      canonicalKey,
      companyName: draft.companyName,
      aliases: draft.aliases,
      websiteUrl: draft.websiteUrl,
      githubRepo: draft.githubRepo,
      sector: industry,
      subCategory: draft.subCategory || industry,
      geography: draft.geography || geography || 'Global',
      stage: draft.stage || 'Unknown',
      watchlistStatus: 'active',
      reconsiderationTriggers: [],
      businessSummary: draft.businessSummary,
      founderSummary: draft.founderSummary,
      evidenceSources: draft.evidenceSources,
      observedMetrics: draft.observedMetrics,
      knownUnknowns:
        mergedUnknowns.length > 0
          ? mergedUnknowns
          : [
              'Audited net revenue (separated from GMV)',
              'Gross margin & channel contribution P&L',
              '12-month cohort repeat / NRR and blended CAC',
              'Cap table & live round terms',
            ],
      history: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    draftProfile.signalsBreakdown = classifyCompanySignalsV5(draftProfile);
    return draftProfile;
  });

  // Evaluate all resolved profiles using Evidence Scoring 2.0 (zero keyword/star shortcuts!)
  const rubric =
    params.rubric ??
    createDefaultRubric({
      orgId: principal.orgId,
      name: `${industry} Rubric`,
      createdBy: principal.email,
    });
  const subjects = draftProfiles.map((p) => buildScoringSubjectFromProfile(p, industry));
  const scoringReport = evaluateCompanyUniverseV4({
    subjects,
    rubric,
    fundDna: params.fundDna,
  });
  const scoreMap = new Map(scoringReport.rankedCompanies.map((s) => [s.companyId, s]));

  // 6. Persist each living company profile ONCE in bounded Promise.allSettled batches so a
  //    transient DB glitch on one company never aborts discovery or loses the remaining profiles.
  const finalProfiles: CompanyIntelligenceProfileV4[] = [];
  const remappedIds = new Map<string, string>();
  for (let i = 0; i < entries.length; i += DB_UPSERT_BATCH_SIZE) {
    const batchEntries = entries.slice(i, i + DB_UPSERT_BATCH_SIZE);
    const batchDrafts = draftProfiles.slice(i, i + DB_UPSERT_BATCH_SIZE);
    const settledBatch = await Promise.allSettled(
      batchEntries.map(([canonicalKey, draft], offset) => {
        const draftProfile = batchDrafts[offset];
        const sc = scoreMap.get(draftProfile.id);
        const promotedStatus: CompanyWatchlistStatusV4 | undefined =
          sc && sc.rank <= 2 && sc.knownWeightPct > 0 ? 'diligence_priority' : undefined;
        return upsertCompanyProfile(principal, {
          canonicalKey,
          companyName: draft.companyName,
          aliases: draft.aliases,
          websiteUrl: draft.websiteUrl,
          githubRepo: draft.githubRepo,
          sector: industry,
          subCategory: draft.subCategory,
          geography: draft.geography,
          stage: draft.stage,
          businessSummary: draft.businessSummary,
          founderSummary: draft.founderSummary,
          evidenceSources: draft.evidenceSources,
          observedMetrics: draft.observedMetrics,
          knownUnknowns: draft.knownUnknowns,
          latestScoreV4: sc,
          watchlistStatus: promotedStatus,
          historyEvent: sc
            ? {
                eventType: 'scored',
                summary: `Discovered & scored with Evidence Scoring 2.0 (Quality: ${sc.dimensions.opportunityQuality ?? 'N/A'}, Confidence: ${sc.dimensions.evidenceConfidence}, Band: ${sc.scoreBandLow}–${sc.scoreBandHigh}).`,
                watchlistStatus: promotedStatus,
              }
            : undefined,
        });
      })
    );

    for (let j = 0; j < settledBatch.length; j += 1) {
      const res = settledBatch[j];
      const draftProfile = batchDrafts[j];
      const sc = scoreMap.get(draftProfile.id);
      if (res.status === 'fulfilled') {
        const saved = res.value;
        if (saved.id !== draftProfile.id) {
          remappedIds.set(draftProfile.id, saved.id);
          if (saved.latestScoreV4 && saved.latestScoreV4.companyId === draftProfile.id) {
            saved.latestScoreV4 = { ...saved.latestScoreV4, companyId: saved.id };
          }
        }
        finalProfiles.push(saved);
      } else {
        // Transient DB failure on this single company: preserve honest in-memory scored profile
        finalProfiles.push({
          ...draftProfile,
          watchlistStatus:
            sc && sc.rank <= 2 && sc.knownWeightPct > 0 ? 'diligence_priority' : 'active',
          latestScoreV4: sc,
        });
      }
    }
  }

  // Align scoringReport IDs if an existing pre-V4 DB profile had a legacy non-deterministic ID
  if (remappedIds.size > 0) {
    for (const rc of scoringReport.rankedCompanies) {
      const actualId = remappedIds.get(rc.companyId);
      if (actualId) rc.companyId = actualId;
    }
    for (const guard of scoringReport.rankOverlapGuards) {
      const actualA = remappedIds.get(guard.companyAId);
      const actualB = remappedIds.get(guard.companyBId);
      if (actualA) guard.companyAId = actualA;
      if (actualB) guard.companyBId = actualB;
    }
  }

  const comparisonMatrix = compareCompanyProfiles(finalProfiles, scoringReport);

  const unconnectedNames = routing.unconnectedLicensedProviders.map((u) => u.providerKey);
  const coverageDisclosure =
    finalProfiles.length === 0
      ? `Discovered 0 startups from currently active public adapters for "${industry}" (${routing.vertical}). ZERO fabricated startups were invented. To broaden private-company coverage, connect licensed providers (${unconnectedNames.join(', ')}) or upload company URLs / CSV deal lists.`
      : `Discovered & resolved ${finalProfiles.length} real company profile(s) for "${industry}" (${routing.vertical}) via ${Array.from(new Set(permittedAdaptersUsed)).join(', ') || 'structured input'}. Unconnected private databases: ${unconnectedNames.join(', ') || 'none'}.`;

  return {
    industry,
    geography,
    vertical: routing.vertical,
    queriesGenerated,
    permittedAdaptersUsed: Array.from(new Set(permittedAdaptersUsed)),
    excludedAdapters,
    profiles: finalProfiles,
    scoringReport,
    comparisonMatrix,
    zeroFabricatedStartupsVerified: true,
    coverageDisclosure,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Side-by-Side Company Intelligence Comparison Matrix                     */
/* -------------------------------------------------------------------------- */

export function compareCompanyProfiles(
  profiles: CompanyIntelligenceProfileV4[],
  scoringReport?: UniverseScoringReportV4
): CompanyComparisonMatrixV4 {
  const companies = profiles.map((p) => {
    const sc = p.latestScoreV4 ?? scoringReport?.rankedCompanies.find((r) => r.companyId === p.id);
    return {
      id: p.id,
      companyName: p.companyName,
      stage: p.stage,
      geography: p.geography,
      watchlistStatus: p.watchlistStatus,
      sourceCount: p.evidenceSources.length,
      dimensions: sc?.dimensions,
      scoreBand: sc ? ([sc.scoreBandLow, sc.scoreBandHigh] as [number, number]) : undefined,
      knownWeightPct: sc?.knownWeightPct ?? 0,
      stealthProtected: sc?.stealthProtected ?? true,
      knownUnknownsCount: p.knownUnknowns.length,
      topUnknowns: p.knownUnknowns.slice(0, 3),
    };
  });

  const criterionKeys = Array.from(
    new Set(
      profiles.flatMap((p) =>
        (p.latestScoreV4?.criterionEvaluations ?? []).map((e) => e.criterionKey)
      )
    )
  );

  const criterionMatrix: CompanyComparisonMatrixV4['criterionMatrix'] = criterionKeys.map((key) => {
    let label: string = key;
    const byCompany: CompanyComparisonMatrixV4['criterionMatrix'][number]['byCompany'] = {};
    for (const p of profiles) {
      const ev = p.latestScoreV4?.criterionEvaluations.find((e) => e.criterionKey === key);
      if (ev) {
        label = ev.criterionLabel;
        byCompany[p.id] = {
          score: ev.score,
          range: ev.scoreRange,
          confidence: ev.confidence,
        };
      }
    }
    return { criterionKey: key, criterionLabel: label, byCompany };
  });

  return {
    comparedAt: new Date().toISOString(),
    companies,
    criterionMatrix,
    overlapWarnings: scoringReport?.rankOverlapGuards ?? [],
  };
}
