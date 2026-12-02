// ThesisRadar — Real Permitted Public Source Adapters & Entity Resolution Engine
// Adapters:
//   (a) GitHub Public Repository Search API (api.github.com/search/repositories) w/ optional GITHUB_TOKEN
//   (b) Hacker News Algolia Public API (hn.algolia.com/api/v1/search?tags=show_hn)
//   (c) SSRF-Hardened Startup Website Metadata Harvester
//   (d) Structured Accelerator / Inbound JSON & CSV Ingestion Adapter
// Strictly honest failure reporting: rate-limits (403/429) or network errors record
// status='rate_limited'/'degraded' transparently and NEVER fabricate fake stars, launches, or revenue.

import crypto from 'node:crypto';
import { parseCandidatesCsv } from './engine';
import { harvestLiveSignals, normalizeGithubRepo } from './harvester';
import { validateExternalUrl } from './security';
import type { SourcingStage } from './types';

export type SourceAdapterKey =
  | 'github_search'
  | 'hn_algolia'
  | 'website_metadata'
  | 'structured_intake';

export type SourceHealthStatus =
  | 'healthy'
  | 'degraded'
  | 'rate_limited'
  | 'error'
  | 'idle';

export interface SourceHealthTelemetry {
  adapter: SourceAdapterKey;
  label: string;
  status: SourceHealthStatus;
  lastCheckedAt?: string;
  latencyMs?: number;
  rateLimitRemaining?: number | null;
  rateLimitResetAt?: string | null;
  cacheHit: boolean;
  itemCount: number;
  message: string;
  tokenConfigured?: boolean;
}

export interface HarvestedStartupSignal {
  fingerprint: string; // SHA-256 dedup fingerprint
  canonicalKey: string;
  companyName: string;
  aliases: string[];
  websiteUrl?: string;
  githubRepo?: string;
  sourceAdapter: SourceAdapterKey;
  sourceUrl: string;
  sourceDocumentRef: string;
  sourceReliability: number;
  sector: string;
  stage: SourcingStage;
  geography: string;
  pitchSummary: string;
  founderSummary: string;
  observedMetrics: {
    githubStars?: number;
    githubForks?: number;
    githubLanguage?: string;
    githubPushedAt?: string;
    hnPoints?: number;
    hnComments?: number;
    hnAuthor?: string;
    hnCreatedAt?: string;
    websiteSignals?: string[];
    hiringRolesOpen?: number;
  };
  observedAt: string;
  excerpt: string;
  evidenceClassification: 'verified_fact' | 'reported_claim' | 'founder_provided';
  knownUnknowns: string[];
  rawMetadata: Record<string, unknown>;
}

export interface CanonicalHarvestedEntity {
  canonicalKey: string;
  companyName: string;
  aliases: string[];
  websiteUrl?: string;
  githubRepo?: string;
  mergedSources: SourceAdapterKey[];
  signals: HarvestedStartupSignal[];
  primarySector: string;
  stage: SourcingStage;
  geography: string;
  pitchSummary: string;
  founderSummary: string;
  observedMetrics: HarvestedStartupSignal['observedMetrics'];
  knownUnknowns: string[];
}

export interface MultiSourceHarvestReport {
  harvestId: string;
  executedAt: string;
  query: string;
  sourcesHealth: SourceHealthTelemetry[];
  rawItemsFound: number;
  deduplicatedSignalsCount: number;
  canonicalEntities: CanonicalHarvestedEntity[];
}

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const adapterCache = new Map<
  string,
  { expiresAt: number; signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry }
>();

const latestAdapterHealth: Record<SourceAdapterKey, SourceHealthTelemetry> = {
  github_search: {
    adapter: 'github_search',
    label: 'GitHub Public Repo Search API',
    status: 'idle',
    cacheHit: false,
    itemCount: 0,
    tokenConfigured: Boolean(process.env.GITHUB_TOKEN),
    message: process.env.GITHUB_TOKEN
      ? 'Ready (GITHUB_TOKEN configured for elevated rate limits).'
      : 'Ready (unauthenticated public tier: 10 search req/min; set GITHUB_TOKEN for higher limits).',
  },
  hn_algolia: {
    adapter: 'hn_algolia',
    label: 'Hacker News Algolia (Show HN / Launch HN)',
    status: 'idle',
    cacheHit: false,
    itemCount: 0,
    message: 'Ready (public Algolia Search API — no key required).',
  },
  website_metadata: {
    adapter: 'website_metadata',
    label: 'SSRF-Hardened Website Metadata Harvester',
    status: 'idle',
    cacheHit: false,
    itemCount: 0,
    message: 'Ready (static + DNS SSRF guard active).',
  },
  structured_intake: {
    adapter: 'structured_intake',
    label: 'Structured Accelerator / Inbound CSV & JSON Adapter',
    status: 'idle',
    cacheHit: false,
    itemCount: 0,
    message: 'Ready for RFC-4180 CSV or JSON startup batch ingestion.',
  },
};

export function clearSourceAdapterCacheForTests(): void {
  adapterCache.clear();
}

export function getSourceAdaptersReadiness(): SourceHealthTelemetry[] {
  latestAdapterHealth.github_search.tokenConfigured = Boolean(process.env.GITHUB_TOKEN);
  return Object.values(latestAdapterHealth).map((h) => ({ ...h }));
}

const LEGAL_AND_BRAND_SUFFIXES = new Set([
  'inc',
  'incorporated',
  'llc',
  'llp',
  'ltd',
  'limited',
  'pvt',
  'private',
  'corp',
  'corporation',
  'co',
  'company',
  'labs',
  'lab',
  'systems',
  'technologies',
  'technology',
  'tech',
  'software',
  'solutions',
  'ventures',
  'studios',
  'studio',
  'hq',
  'ai',
  'io',
  'ml',
  'app',
  'cloud',
  'dev',
]);

const COMMON_HOST_SUBDOMAINS = new Set(['www', 'app', 'get', 'try', 'use', 'docs', 'go', 'my', 'beta']);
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

function extractDomainRootToken(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim().toLowerCase();
  if (!trimmed) return null;
  let host = trimmed
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^www\./, '');
  if (!host || !host.includes('.')) return null;

  if (
    host.endsWith('github.com') ||
    host.endsWith('ycombinator.com') ||
    host.endsWith('notion.so') ||
    host.endsWith('substack.com') ||
    host.endsWith('medium.com') ||
    host.endsWith('vercel.app') ||
    host.endsWith('netlify.app')
  ) {
    return null;
  }

  const parts = host.split('.').filter(Boolean);
  while (parts.length > 1 && COMMON_TLDS.has(parts[parts.length - 1])) {
    parts.pop();
  }
  while (parts.length > 1 && COMMON_HOST_SUBDOMAINS.has(parts[0])) {
    parts.shift();
  }
  host = parts.join('-');
  return canonicalizeNameString(host);
}

export function canonicalizeNameString(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .replace(/\.(com|ai|io|co|in|dev|app|org|net|xyz|tech|cloud|so|sh)$/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!cleaned) return 'unknown-entity';
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const stripped = tokens.filter((tok) => !LEGAL_AND_BRAND_SUFFIXES.has(tok));
  const finalTokens = stripped.length > 0 ? stripped : tokens;
  return finalTokens.join('-') || 'unknown-entity';
}

/**
 * Resolves entity identity so variants like:
 *   "acme.ai" === "Acme Labs Inc." === "https://www.acme.ai/pricing"
 * produce the exact same canonicalKey ("acme").
 */
export function canonicalizeStartupIdentity(input: {
  companyName?: string;
  websiteUrl?: string;
  githubRepo?: string;
}): string {
  const fromDomain = extractDomainRootToken(input.websiteUrl);
  const fromName = input.companyName ? canonicalizeNameString(input.companyName) : null;

  if (fromName && fromName !== 'unknown-entity') {
    if (fromDomain && fromDomain !== 'unknown-entity') {
      if (
        fromName === fromDomain ||
        fromName.startsWith(`${fromDomain}-`) ||
        fromDomain.startsWith(`${fromName}-`)
      ) {
        return fromDomain.length <= fromName.length ? fromDomain : fromName;
      }
    }
    return fromName;
  }
  if (fromDomain && fromDomain !== 'unknown-entity') return fromDomain;

  const repoSlug = normalizeGithubRepo(input.githubRepo);
  if (repoSlug) {
    const [owner, repo] = repoSlug.split('/');
    return canonicalizeNameString(owner || repo);
  }
  return 'unknown-entity';
}

export function computeSignalFingerprint(input: {
  sourceAdapter: SourceAdapterKey;
  canonicalKey: string;
  sourceUrl: string;
  excerpt: string;
}): string {
  const payload = `${input.sourceAdapter}|${input.canonicalKey}|${input.sourceUrl
    .trim()
    .toLowerCase()}|${input.excerpt.trim().replace(/\s+/g, ' ').toLowerCase()}`;
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 24);
}

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function inferSectorFromText(text: string, fallback = 'Software & AI'): string {
  const t = text.toLowerCase();
  if (/\b(voice|telephony|speech|audio|asr|tts)\b/.test(t)) return 'Vertical Voice AI';
  if (/\b(healthcare|clinical|ehr|hipaa|bio|protein|medical)\b/.test(t)) return 'Healthcare & Bio AI';
  if (/\b(fintech|payment|bank|ledger|compliance|fraud|treasury)\b/.test(t)) return 'Fintech & Compliance';
  if (/\b(agent|llm|mcp|rag|sandbox|inference|eval|telemetry|ai)\b/.test(t)) return 'AI Infrastructure';
  if (/\b(postgres|database|rust|compiler|cli|sdk|kubernetes|devtools|observability)\b/.test(t)) return 'Developer Tools';
  if (/\b(security|auth|soc2|encryption|firewall)\b/.test(t)) return 'Cybersecurity';
  if (/\b(logistics|freight|supply|robotics|hardware)\b/.test(t)) return 'Industrial & Logistics';
  return fallback;
}

function extractCompanyNameFromHnTitle(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/^(Show HN|Launch HN)\s*:\s*/i, '')
    .trim();
  const splitMatch = cleaned.split(/\s*(?:[–—-]|:\s|\(|\|)\s*/)[0]?.trim();
  if (splitMatch && splitMatch.length >= 2 && splitMatch.length <= 48) {
    return splitMatch;
  }
  return cleaned.slice(0, 48) || 'Show HN Launch';
}

// ---------- (a) GitHub Public Repository Search API ----------
export async function harvestGithubSearch(options: {
  query: string;
  limit?: number;
  timeoutMs?: number;
  bypassCache?: boolean;
  fetchImpl?: FetchLike;
}): Promise<{ signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry }> {
  const startedAt = Date.now();
  const limit = Math.max(1, Math.min(12, options.limit ?? 5));
  const query = (options.query || 'ai agent workflow').trim();
  const cacheKey = `gh:${query.toLowerCase()}:${limit}`;
  const tokenConfigured = Boolean(process.env.GITHUB_TOKEN);

  if (!options.bypassCache) {
    const cached = adapterCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const health: SourceHealthTelemetry = { ...cached.health, cacheHit: true };
      latestAdapterHealth.github_search = health;
      return { signals: cached.signals, health };
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const searchQuery = `${query} stars:>=25 archived:false`;
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(searchQuery)}&sort=updated&order=desc&per_page=${limit}`;
  const headers: Record<string, string> = {
    'User-Agent': 'ThesisRadar-Ascension-Scout/2.0',
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      url,
      { method: 'GET', headers },
      options.timeoutMs ?? 6000
    );
    const remainingRaw = res.headers.get('x-ratelimit-remaining');
    const resetRaw = res.headers.get('x-ratelimit-reset');
    const rateLimitRemaining = remainingRaw !== null ? Number(remainingRaw) : null;
    const rateLimitResetAt =
      resetRaw && Number.isFinite(Number(resetRaw))
        ? new Date(Number(resetRaw) * 1000).toISOString()
        : null;

    if (res.status === 403 || res.status === 429) {
      const health: SourceHealthTelemetry = {
        adapter: 'github_search',
        label: 'GitHub Public Repo Search API',
        status: 'rate_limited',
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        rateLimitRemaining: rateLimitRemaining ?? 0,
        rateLimitResetAt,
        cacheHit: false,
        itemCount: 0,
        tokenConfigured,
        message: `GitHub Search API rate-limited (HTTP ${res.status}). Configure GITHUB_TOKEN for elevated quota. Returned 0 items honestly (no fabricated stars).`,
      };
      latestAdapterHealth.github_search = health;
      return { signals: [], health };
    }

    if (!res.ok) {
      const health: SourceHealthTelemetry = {
        adapter: 'github_search',
        label: 'GitHub Public Repo Search API',
        status: 'degraded',
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        rateLimitRemaining,
        rateLimitResetAt,
        cacheHit: false,
        itemCount: 0,
        tokenConfigured,
        message: `GitHub Search API returned HTTP ${res.status}. Returned 0 items honestly.`,
      };
      latestAdapterHealth.github_search = health;
      return { signals: [], health };
    }

    const json = (await res.json()) as { items?: Array<Record<string, unknown>> };
    const items = Array.isArray(json.items) ? json.items : [];
    const nowIso = new Date().toISOString();

    const signals: HarvestedStartupSignal[] = items.map((repo) => {
      const fullName = typeof repo.full_name === 'string' ? repo.full_name : 'unknown/repo';
      const ownerLogin =
        typeof (repo.owner as Record<string, unknown> | undefined)?.login === 'string'
          ? String((repo.owner as Record<string, unknown>).login)
          : fullName.split('/')[0] || 'unknown';
      const repoName =
        typeof repo.name === 'string' ? repo.name : fullName.split('/')[1] || fullName;
      const htmlUrl =
        typeof repo.html_url === 'string' ? repo.html_url : `https://github.com/${fullName}`;
      const homepageRaw = typeof repo.homepage === 'string' ? repo.homepage.trim() : '';
      const validHomepage =
        homepageRaw && validateExternalUrl(homepageRaw).ok ? homepageRaw : undefined;
      const description =
        typeof repo.description === 'string' && repo.description.trim()
          ? repo.description.trim()
          : `Public GitHub repository ${fullName}.`;
      const stars = typeof repo.stargazers_count === 'number' ? repo.stargazers_count : 0;
      const forks = typeof repo.forks_count === 'number' ? repo.forks_count : 0;
      const language = typeof repo.language === 'string' ? repo.language : undefined;
      const pushedAt = typeof repo.pushed_at === 'string' ? repo.pushed_at : nowIso;
      const topics = Array.isArray(repo.topics)
        ? repo.topics.filter((t): t is string => typeof t === 'string')
        : [];

      const displayName = repoName
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
      const canonicalKey = canonicalizeStartupIdentity({
        companyName: displayName,
        websiteUrl: validHomepage,
        githubRepo: fullName,
      });

      const excerpt = `${fullName}: ${stars} stars, ${forks} forks, language=${language ?? 'unspecified'}, pushed_at=${pushedAt}. ${description}`;
      const fingerprint = computeSignalFingerprint({
        sourceAdapter: 'github_search',
        canonicalKey,
        sourceUrl: htmlUrl,
        excerpt,
      });

      return {
        fingerprint,
        canonicalKey,
        companyName: displayName,
        aliases: Array.from(
          new Set([fullName, ownerLogin, ...(validHomepage ? [validHomepage] : [])])
        ),
        websiteUrl: validHomepage,
        githubRepo: fullName,
        sourceAdapter: 'github_search',
        sourceUrl: htmlUrl,
        sourceDocumentRef: `GitHub Search API (${fullName})`,
        sourceReliability: 93,
        sector: inferSectorFromText(
          `${description} ${topics.join(' ')} ${language ?? ''}`,
          'Developer & AI Infrastructure'
        ),
        stage: 'Seed',
        geography: 'Global',
        pitchSummary: description,
        founderSummary: `Maintained by GitHub org/author "${ownerLogin}" (commercial entity & full founder team require verification).`,
        observedMetrics: {
          githubStars: stars,
          githubForks: forks,
          githubLanguage: language,
          githubPushedAt: pushedAt,
        },
        observedAt: pushedAt,
        excerpt,
        evidenceClassification: 'verified_fact',
        knownUnknowns: [
          'Commercial revenue / ARR is not disclosed in public GitHub telemetry',
          'Paying enterprise customer count and NRR are unverified',
          'Legal corporate entity, funding history, and full founding team pedigree require verification',
        ],
        rawMetadata: { topics, ownerLogin, fullName },
      };
    });

    const health: SourceHealthTelemetry = {
      adapter: 'github_search',
      label: 'GitHub Public Repo Search API',
      status: 'healthy',
      lastCheckedAt: nowIso,
      latencyMs: Math.max(1, Date.now() - startedAt),
      rateLimitRemaining,
      rateLimitResetAt,
      cacheHit: false,
      itemCount: signals.length,
      tokenConfigured,
      message: `Harvested ${signals.length} live GitHub repository signal(s) for "${query}".`,
    };
    latestAdapterHealth.github_search = health;
    adapterCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, signals, health });
    return { signals, health };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'network error';
    const health: SourceHealthTelemetry = {
      adapter: 'github_search',
      label: 'GitHub Public Repo Search API',
      status: 'degraded',
      lastCheckedAt: new Date().toISOString(),
      latencyMs: Math.max(1, Date.now() - startedAt),
      rateLimitRemaining: null,
      rateLimitResetAt: null,
      cacheHit: false,
      itemCount: 0,
      tokenConfigured,
      message: `GitHub Search API unreachable (${msg}). Recorded degraded status honestly; 0 fake repos created.`,
    };
    latestAdapterHealth.github_search = health;
    return { signals: [], health };
  }
}

// ---------- (b) Hacker News Algolia Public API (Show HN / Launch HN) ----------
export async function harvestHackerNewsShowHn(options: {
  query: string;
  limit?: number;
  timeoutMs?: number;
  bypassCache?: boolean;
  fetchImpl?: FetchLike;
}): Promise<{ signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry }> {
  const startedAt = Date.now();
  const limit = Math.max(1, Math.min(12, options.limit ?? 5));
  const query = (options.query || 'ai').trim();
  const cacheKey = `hn:${query.toLowerCase()}:${limit}`;

  if (!options.bypassCache) {
    const cached = adapterCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const health: SourceHealthTelemetry = { ...cached.health, cacheHit: true };
      latestAdapterHealth.hn_algolia = health;
      return { signals: cached.signals, health };
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const url = `https://hn.algolia.com/api/v1/search?tags=show_hn&query=${encodeURIComponent(query)}&hitsPerPage=${limit}`;

  try {
    const res = await fetchWithTimeout(
      fetchImpl,
      url,
      {
        method: 'GET',
        headers: {
          'User-Agent': 'ThesisRadar-Ascension-Scout/2.0',
          Accept: 'application/json',
        },
      },
      options.timeoutMs ?? 6000
    );

    if (res.status === 429 || res.status === 403) {
      const health: SourceHealthTelemetry = {
        adapter: 'hn_algolia',
        label: 'Hacker News Algolia (Show HN / Launch HN)',
        status: 'rate_limited',
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        cacheHit: false,
        itemCount: 0,
        message: `HN Algolia API rate-limited (HTTP ${res.status}). Returned 0 items honestly.`,
      };
      latestAdapterHealth.hn_algolia = health;
      return { signals: [], health };
    }

    if (!res.ok) {
      const health: SourceHealthTelemetry = {
        adapter: 'hn_algolia',
        label: 'Hacker News Algolia (Show HN / Launch HN)',
        status: 'degraded',
        lastCheckedAt: new Date().toISOString(),
        latencyMs: Math.max(1, Date.now() - startedAt),
        cacheHit: false,
        itemCount: 0,
        message: `HN Algolia API returned HTTP ${res.status}. Returned 0 items honestly.`,
      };
      latestAdapterHealth.hn_algolia = health;
      return { signals: [], health };
    }

    const json = (await res.json()) as { hits?: Array<Record<string, unknown>> };
    const hits = Array.isArray(json.hits) ? json.hits : [];
    const nowIso = new Date().toISOString();

    const signals: HarvestedStartupSignal[] = hits
      .filter((h) => typeof h.title === 'string' && h.title.trim().length > 0)
      .map((hit) => {
        const rawTitle = String(hit.title).trim();
        const objectId = String(hit.objectID ?? crypto.randomBytes(4).toString('hex'));
        const hnUrl = `https://news.ycombinator.com/item?id=${objectId}`;
        const rawExternalUrl = typeof hit.url === 'string' ? hit.url.trim() : '';
        const githubRepo = rawExternalUrl.includes('github.com/')
          ? normalizeGithubRepo(rawExternalUrl) ?? undefined
          : undefined;
        const websiteUrl =
          rawExternalUrl && !githubRepo && validateExternalUrl(rawExternalUrl).ok
            ? rawExternalUrl
            : undefined;
        const points = typeof hit.points === 'number' ? hit.points : 0;
        const numComments = typeof hit.num_comments === 'number' ? hit.num_comments : 0;
        const author = typeof hit.author === 'string' ? hit.author : 'hn-founder';
        const createdAt = typeof hit.created_at === 'string' ? hit.created_at : nowIso;

        const companyName = extractCompanyNameFromHnTitle(rawTitle);
        const canonicalKey = canonicalizeStartupIdentity({
          companyName,
          websiteUrl,
          githubRepo,
        });

        const excerpt = `${rawTitle} (${points} HN points, ${numComments} comments by ${author} on ${createdAt.slice(0, 10)})`;
        const fingerprint = computeSignalFingerprint({
          sourceAdapter: 'hn_algolia',
          canonicalKey,
          sourceUrl: hnUrl,
          excerpt,
        });

        return {
          fingerprint,
          canonicalKey,
          companyName,
          aliases: Array.from(
            new Set([
              ...(websiteUrl ? [websiteUrl] : []),
              ...(githubRepo ? [githubRepo] : []),
              `hn:${objectId}`,
            ])
          ),
          websiteUrl,
          githubRepo,
          sourceAdapter: 'hn_algolia',
          sourceUrl: hnUrl,
          sourceDocumentRef: `Hacker News Show HN #${objectId}`,
          sourceReliability: 78,
          sector: inferSectorFromText(rawTitle, 'Early Technical Launch'),
          stage: 'Pre-Seed',
          geography: 'Global',
          pitchSummary: rawTitle.replace(/^(Show HN|Launch HN)\s*:\s*/i, '').trim(),
          founderSummary: `Launched on Hacker News by "${author}" (founder background & company incorporation require verification).`,
          observedMetrics: {
            hnPoints: points,
            hnComments: numComments,
            hnAuthor: author,
            hnCreatedAt: createdAt,
          },
          observedAt: createdAt,
          excerpt,
          evidenceClassification: 'reported_claim',
          knownUnknowns: [
            'Commercial revenue / ARR is unverified from a Show HN post',
            'Enterprise customer conversion and retention unknown',
            'Founder team size and prior institutional pedigree unverified',
          ],
          rawMetadata: { objectId, rawTitle, rawExternalUrl },
        };
      });

    const health: SourceHealthTelemetry = {
      adapter: 'hn_algolia',
      label: 'Hacker News Algolia (Show HN / Launch HN)',
      status: 'healthy',
      lastCheckedAt: nowIso,
      latencyMs: Math.max(1, Date.now() - startedAt),
      cacheHit: false,
      itemCount: signals.length,
      message: `Harvested ${signals.length} live Show HN / Launch HN startup post(s) for "${query}".`,
    };
    latestAdapterHealth.hn_algolia = health;
    adapterCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, signals, health });
    return { signals, health };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'network error';
    const health: SourceHealthTelemetry = {
      adapter: 'hn_algolia',
      label: 'Hacker News Algolia (Show HN / Launch HN)',
      status: 'degraded',
      lastCheckedAt: new Date().toISOString(),
      latencyMs: Math.max(1, Date.now() - startedAt),
      cacheHit: false,
      itemCount: 0,
      message: `HN Algolia API unreachable (${msg}). Recorded degraded status honestly; 0 fake launches created.`,
    };
    latestAdapterHealth.hn_algolia = health;
    return { signals: [], health };
  }
}

// ---------- (c) SSRF-Hardened Startup Website Metadata Harvester ----------
export async function harvestWebsiteMetadataBatch(options: {
  urls: string[];
  timeoutMs?: number;
  skipDnsCheck?: boolean;
}): Promise<{ signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry }> {
  const startedAt = Date.now();
  const urls = options.urls.map((u) => u.trim()).filter(Boolean).slice(0, 6);
  const nowIso = new Date().toISOString();

  if (urls.length === 0) {
    const health: SourceHealthTelemetry = {
      adapter: 'website_metadata',
      label: 'SSRF-Hardened Website Metadata Harvester',
      status: 'idle',
      lastCheckedAt: nowIso,
      latencyMs: 1,
      cacheHit: false,
      itemCount: 0,
      message: 'No startup URLs supplied for metadata harvest.',
    };
    latestAdapterHealth.website_metadata = health;
    return { signals: [], health };
  }

  const signals: HarvestedStartupSignal[] = [];
  const errors: string[] = [];

  for (const rawUrl of urls) {
    const check = validateExternalUrl(
      /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    );
    if (!check.ok || !check.normalizedUrl) {
      errors.push(`${rawUrl}: blocked by SSRF guard (${check.reason})`);
      continue;
    }

    const hostLabel = check.hostname?.replace(/^www\./, '') || rawUrl;
    const guessName = hostLabel.split('.')[0]?.replace(/^./, (c) => c.toUpperCase()) || hostLabel;
    const res = await harvestLiveSignals({
      companyName: guessName,
      websiteUrl: check.normalizedUrl,
      timeoutMs: options.timeoutMs ?? 4500,
      skipDnsCheck: options.skipDnsCheck,
    });

    if (!res.websiteFetched) {
      errors.push(`${rawUrl}: ${res.note}`);
      continue;
    }

    const companyName = res.websiteTitle
      ? res.websiteTitle.split(/\s*(?:[–—|-]|:\s)\s*/)[0].trim().slice(0, 56) || guessName
      : guessName;
    const canonicalKey = canonicalizeStartupIdentity({
      companyName,
      websiteUrl: res.websiteUrl ?? check.normalizedUrl,
    });
    const excerpt = [
      res.websiteTitle ? `Title: ${res.websiteTitle}` : '',
      res.websiteMeta ? `Meta: ${res.websiteMeta}` : '',
      res.websiteSignals.length > 0 ? `Detected signals: ${res.websiteSignals.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const fingerprint = computeSignalFingerprint({
      sourceAdapter: 'website_metadata',
      canonicalKey,
      sourceUrl: res.websiteUrl ?? check.normalizedUrl,
      excerpt: excerpt || check.normalizedUrl,
    });

    signals.push({
      fingerprint,
      canonicalKey,
      companyName,
      aliases: [res.websiteUrl ?? check.normalizedUrl, hostLabel],
      websiteUrl: res.websiteUrl ?? check.normalizedUrl,
      sourceAdapter: 'website_metadata',
      sourceUrl: res.websiteUrl ?? check.normalizedUrl,
      sourceDocumentRef: `Live Website Metadata (${hostLabel})`,
      sourceReliability: 84,
      sector: inferSectorFromText(
        `${res.websiteTitle ?? ''} ${res.websiteMeta ?? ''} ${res.websiteSignals.join(' ')}`
      ),
      stage: 'Seed',
      geography: 'Global',
      pitchSummary:
        res.websiteMeta || res.websiteTitle || `Live metadata harvested from ${hostLabel}.`,
      founderSummary: `Public website metadata harvested from ${hostLabel} (founder bios require direct verification).`,
      observedMetrics: {
        websiteSignals: res.websiteSignals,
      },
      observedAt: nowIso,
      excerpt: excerpt || `Live HTTP 200 parsed for ${hostLabel}.`,
      evidenceClassification: 'verified_fact',
      knownUnknowns: [
        'Verified ARR / revenue figures not publicly audited on marketing site',
        'Customer retention and cohort churn unverified',
        'Cap table & prior financing terms unknown',
      ],
      rawMetadata: { title: res.websiteTitle, meta: res.websiteMeta, signals: res.websiteSignals },
    });
  }

  const status: SourceHealthStatus =
    signals.length > 0 && errors.length === 0 ? 'healthy' : 'degraded';
  const health: SourceHealthTelemetry = {
    adapter: 'website_metadata',
    label: 'SSRF-Hardened Website Metadata Harvester',
    status,
    lastCheckedAt: nowIso,
    latencyMs: Math.max(1, Date.now() - startedAt),
    cacheHit: false,
    itemCount: signals.length,
    message:
      errors.length > 0
        ? `Harvested ${signals.length}/${urls.length} URL(s). Issues: ${errors.slice(0, 2).join('; ')}`
        : `Harvested live metadata from ${signals.length} startup website(s).`,
  };
  latestAdapterHealth.website_metadata = health;
  return { signals, health };
}

// ---------- (d) Structured Accelerator / Inbound JSON & CSV Ingestion Adapter ----------
export function ingestStructuredStartupFeed(options: {
  csvText?: string;
  jsonItems?: Array<Record<string, unknown>>;
  sourceLabel?: string;
}): { signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry } {
  const startedAt = Date.now();
  const nowIso = new Date().toISOString();
  const sourceLabel = options.sourceLabel?.trim() || 'Accelerator / Inbound Deal Sheet';
  const signals: HarvestedStartupSignal[] = [];

  if (options.csvText && options.csvText.trim()) {
    const parsed = parseCandidatesCsv(options.csvText);
    for (const c of parsed) {
      const canonicalKey = canonicalizeStartupIdentity({
        companyName: c.companyName,
        websiteUrl: c.websiteUrl,
        githubRepo: c.githubRepo,
      });
      const sourceUrl =
        c.websiteUrl ||
        (c.githubRepo
          ? `https://github.com/${normalizeGithubRepo(c.githubRepo) ?? c.githubRepo}`
          : `intake://${canonicalKey}`);
      const excerpt = `${c.companyName} (${c.sector}, ${c.stage}, ${c.geography}): ${c.pitchDescription}${c.tractionNote ? ` | Traction: ${c.tractionNote}` : ''}`;
      const knownUnknowns: string[] = [];
      if (!c.tractionNote)
        knownUnknowns.push('Commercial traction / revenue not provided in structured CSV intake');
      if (!c.pricingSignal) knownUnknowns.push('Monetization / pricing structure not disclosed');
      if (c.priorCompanies.length === 0) knownUnknowns.push('Founder institutional pedigree unverified');

      signals.push({
        fingerprint: computeSignalFingerprint({
          sourceAdapter: 'structured_intake',
          canonicalKey,
          sourceUrl,
          excerpt,
        }),
        canonicalKey,
        companyName: c.companyName,
        aliases: Array.from(
          new Set([
            ...(c.websiteUrl ? [c.websiteUrl] : []),
            ...(c.githubRepo ? [c.githubRepo] : []),
          ])
        ),
        websiteUrl: c.websiteUrl,
        githubRepo: c.githubRepo,
        sourceAdapter: 'structured_intake',
        sourceUrl,
        sourceDocumentRef: `${sourceLabel} (CSV)`,
        sourceReliability: 74,
        sector: c.sector,
        stage: c.stage,
        geography: c.geography,
        pitchSummary: c.pitchDescription,
        founderSummary: c.founderSummary,
        observedMetrics: {
          githubStars: c.githubStars,
          hiringRolesOpen: c.hiringRolesOpen,
        },
        observedAt: nowIso,
        excerpt,
        evidenceClassification: 'founder_provided',
        knownUnknowns,
        rawMetadata: { channel: 'csv', priorCompanies: c.priorCompanies },
      });
    }
  }

  if (Array.isArray(options.jsonItems)) {
    for (const raw of options.jsonItems) {
      const companyName = String(raw.companyName || raw.name || raw.company || '').trim();
      if (!companyName) continue;
      const websiteUrl =
        typeof raw.websiteUrl === 'string'
          ? raw.websiteUrl.trim()
          : typeof raw.website === 'string'
            ? raw.website.trim()
            : typeof raw.url === 'string'
              ? raw.url.trim()
              : undefined;
      const githubRepo =
        typeof raw.githubRepo === 'string'
          ? normalizeGithubRepo(raw.githubRepo) ?? raw.githubRepo.trim()
          : typeof raw.github === 'string'
            ? normalizeGithubRepo(raw.github) ?? undefined
            : undefined;
      const sector = String(raw.sector || raw.category || raw.vertical || 'Vertical Software').trim();
      const stageRaw = String(raw.stage || 'Seed').trim();
      const stage: SourcingStage =
        stageRaw === 'Pre-Seed' ||
        stageRaw === 'Seed' ||
        stageRaw === 'Series A' ||
        stageRaw === 'Series B'
          ? stageRaw
          : 'Seed';
      const geography = String(raw.geography || raw.location || 'Global').trim();
      const pitchSummary = String(
        raw.pitchSummary || raw.pitchDescription || raw.description || `${companyName} inbound record.`
      ).trim();
      const founderSummary = String(
        raw.founderSummary ||
          raw.founders ||
          'Founding team submitted via structured accelerator/inbound feed.'
      ).trim();
      const tractionNote = typeof raw.tractionNote === 'string' ? raw.tractionNote.trim() : '';
      const observedAt =
        typeof raw.observedAt === 'string' && !Number.isNaN(Date.parse(raw.observedAt))
          ? raw.observedAt
          : nowIso;

      const canonicalKey = canonicalizeStartupIdentity({
        companyName,
        websiteUrl,
        githubRepo,
      });
      const sourceUrl =
        websiteUrl || (githubRepo ? `https://github.com/${githubRepo}` : `intake://${canonicalKey}`);
      const excerpt = `${companyName} (${sector}, ${stage}): ${pitchSummary}${tractionNote ? ` | Traction: ${tractionNote}` : ''}`;

      const knownUnknowns: string[] = [];
      if (!tractionNote)
        knownUnknowns.push('Commercial traction / ARR not provided in inbound JSON feed');
      if (!websiteUrl) knownUnknowns.push('Public website URL missing');
      if (!githubRepo) knownUnknowns.push('Engineering / repository telemetry unverified');

      signals.push({
        fingerprint: computeSignalFingerprint({
          sourceAdapter: 'structured_intake',
          canonicalKey,
          sourceUrl,
          excerpt,
        }),
        canonicalKey,
        companyName,
        aliases: Array.from(
          new Set([
            ...(websiteUrl ? [websiteUrl] : []),
            ...(githubRepo ? [githubRepo] : []),
          ])
        ),
        websiteUrl,
        githubRepo,
        sourceAdapter: 'structured_intake',
        sourceUrl,
        sourceDocumentRef: `${sourceLabel} (JSON)`,
        sourceReliability: 76,
        sector,
        stage,
        geography,
        pitchSummary,
        founderSummary,
        observedMetrics: {
          githubStars: typeof raw.githubStars === 'number' ? raw.githubStars : undefined,
          hiringRolesOpen: typeof raw.hiringRolesOpen === 'number' ? raw.hiringRolesOpen : undefined,
        },
        observedAt,
        excerpt,
        evidenceClassification: 'founder_provided',
        knownUnknowns,
        rawMetadata: raw,
      });
    }
  }

  const health: SourceHealthTelemetry = {
    adapter: 'structured_intake',
    label: 'Structured Accelerator / Inbound CSV & JSON Adapter',
    status: signals.length > 0 ? 'healthy' : 'idle',
    lastCheckedAt: nowIso,
    latencyMs: Math.max(1, Date.now() - startedAt),
    cacheHit: false,
    itemCount: signals.length,
    message:
      signals.length > 0
        ? `Ingested ${signals.length} structured startup record(s) from ${sourceLabel}.`
        : 'No structured CSV/JSON records supplied.',
  };
  latestAdapterHealth.structured_intake = health;
  return { signals, health };
}

/**
 * Deduplicates signals via SHA-256 fingerprints and resolves cross-source duplicate
 * startup entities (e.g., "acme.ai" + "Acme Labs Inc." -> single canonical entity).
 */
export function resolveAndDeduplicateHarvestedSignals(
  rawSignals: HarvestedStartupSignal[]
): {
  deduplicatedSignalsCount: number;
  canonicalEntities: CanonicalHarvestedEntity[];
} {
  const seenFingerprints = new Set<string>();
  const uniqueSignals: HarvestedStartupSignal[] = [];

  for (const sig of rawSignals) {
    if (seenFingerprints.has(sig.fingerprint)) continue;
    seenFingerprints.add(sig.fingerprint);
    uniqueSignals.push(sig);
  }

  const entityMap = new Map<string, CanonicalHarvestedEntity>();

  for (const sig of uniqueSignals) {
    const sigDomain = extractDomainRootToken(sig.websiteUrl);
    const sigRepo = normalizeGithubRepo(sig.githubRepo);

    let matchedKey: string | undefined = entityMap.has(sig.canonicalKey)
      ? sig.canonicalKey
      : undefined;

    if (!matchedKey) {
      for (const [key, ent] of entityMap.entries()) {
        const entDomain = extractDomainRootToken(ent.websiteUrl);
        const entRepo = normalizeGithubRepo(ent.githubRepo);
        if (
          (sigDomain && entDomain && sigDomain === entDomain) ||
          (sigDomain && sigDomain === key) ||
          (entDomain && entDomain === sig.canonicalKey) ||
          (sigRepo && entRepo && sigRepo.toLowerCase() === entRepo.toLowerCase())
        ) {
          matchedKey = key;
          break;
        }
      }
    }

    if (matchedKey) {
      const ent = entityMap.get(matchedKey)!;
      if (
        sig.companyName &&
        sig.companyName !== ent.companyName &&
        !ent.aliases.includes(sig.companyName)
      ) {
        ent.aliases.push(sig.companyName);
      }
      for (const a of sig.aliases) {
        if (a && !ent.aliases.includes(a)) ent.aliases.push(a);
      }
      if (!ent.websiteUrl && sig.websiteUrl) ent.websiteUrl = sig.websiteUrl;
      if (!ent.githubRepo && sig.githubRepo) ent.githubRepo = sig.githubRepo;
      if (!ent.mergedSources.includes(sig.sourceAdapter)) {
        ent.mergedSources.push(sig.sourceAdapter);
      }
      ent.signals.push(sig);
      ent.observedMetrics = {
        ...ent.observedMetrics,
        ...Object.fromEntries(
          Object.entries(sig.observedMetrics).filter(([, v]) => v !== undefined)
        ),
      };
      if (sig.pitchSummary.length > ent.pitchSummary.length) {
        ent.pitchSummary = sig.pitchSummary;
      }
      for (const unk of sig.knownUnknowns) {
        if (!ent.knownUnknowns.includes(unk)) ent.knownUnknowns.push(unk);
      }
      const looksLikeBareDomain = (s: string) => /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(s.trim());
      if (looksLikeBareDomain(ent.companyName) && !looksLikeBareDomain(sig.companyName)) {
        if (!ent.aliases.includes(ent.companyName)) ent.aliases.push(ent.companyName);
        ent.companyName = sig.companyName;
      }
    } else {
      entityMap.set(sig.canonicalKey, {
        canonicalKey: sig.canonicalKey,
        companyName: sig.companyName,
        aliases: [...sig.aliases],
        websiteUrl: sig.websiteUrl,
        githubRepo: sig.githubRepo,
        mergedSources: [sig.sourceAdapter],
        signals: [sig],
        primarySector: sig.sector,
        stage: sig.stage,
        geography: sig.geography,
        pitchSummary: sig.pitchSummary,
        founderSummary: sig.founderSummary,
        observedMetrics: { ...sig.observedMetrics },
        knownUnknowns: [...sig.knownUnknowns],
      });
    }
  }

  return {
    deduplicatedSignalsCount: uniqueSignals.length,
    canonicalEntities: Array.from(entityMap.values()),
  };
}

export async function runMultiSourceHarvest(options: {
  query?: string;
  sources?: SourceAdapterKey[];
  websiteUrls?: string[];
  structuredCsv?: string;
  structuredJson?: Array<Record<string, unknown>>;
  limitPerSource?: number;
  timeoutMs?: number;
  bypassCache?: boolean;
  skipDnsCheck?: boolean;
  fetchImpl?: FetchLike;
}): Promise<MultiSourceHarvestReport> {
  const harvestId = `hrv_${crypto.randomBytes(4).toString('hex')}`;
  const query = (options.query || 'agentic workflow developer tools').trim();
  const sources = options.sources ?? ['github_search', 'hn_algolia'];
  const limit = options.limitPerSource ?? 4;

  const tasks: Array<
    Promise<{ signals: HarvestedStartupSignal[]; health: SourceHealthTelemetry }>
  > = [];

  if (sources.includes('github_search')) {
    tasks.push(
      harvestGithubSearch({
        query,
        limit,
        timeoutMs: options.timeoutMs,
        bypassCache: options.bypassCache,
        fetchImpl: options.fetchImpl,
      })
    );
  }
  if (sources.includes('hn_algolia')) {
    tasks.push(
      harvestHackerNewsShowHn({
        query,
        limit,
        timeoutMs: options.timeoutMs,
        bypassCache: options.bypassCache,
        fetchImpl: options.fetchImpl,
      })
    );
  }
  if (
    sources.includes('website_metadata') ||
    (options.websiteUrls && options.websiteUrls.length > 0)
  ) {
    tasks.push(
      harvestWebsiteMetadataBatch({
        urls: options.websiteUrls ?? [],
        timeoutMs: options.timeoutMs,
        skipDnsCheck: options.skipDnsCheck,
      })
    );
  }
  if (
    sources.includes('structured_intake') ||
    Boolean(options.structuredCsv?.trim()) ||
    Boolean(options.structuredJson?.length)
  ) {
    tasks.push(
      Promise.resolve(
        ingestStructuredStartupFeed({
          csvText: options.structuredCsv,
          jsonItems: options.structuredJson,
        })
      )
    );
  }

  const settled = await Promise.all(tasks);
  const sourcesHealth = settled.map((s) => s.health);
  const rawSignals = settled.flatMap((s) => s.signals);
  const { deduplicatedSignalsCount, canonicalEntities } =
    resolveAndDeduplicateHarvestedSignals(rawSignals);

  return {
    harvestId,
    executedAt: new Date().toISOString(),
    query,
    sourcesHealth,
    rawItemsFound: rawSignals.length,
    deduplicatedSignalsCount,
    canonicalEntities,
  };
}
