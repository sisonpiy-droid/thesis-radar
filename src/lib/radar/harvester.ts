import type { LiveHarvestResult } from './types';
import { validateExternalUrl, validateExternalUrlWithDns } from './security';

export interface ParsedHtmlSignals {
  title?: string;
  metaDescription?: string;
  signals: string[];
}

export interface ParsedGithubPayload {
  repo: string;
  stars: number;
  forks: number;
  openIssues: number;
  language?: string;
  pushedAt?: string;
  description?: string;
  topics: string[];
}

const ENTITY_MAP: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function decodeEntities(text: string): string {
  return text
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/gi, (m) => ENTITY_MAP[m.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a GitHub repo reference (`owner/repo`, `https://github.com/owner/repo`,
 * `github.com/owner/repo.git`, etc.) into a safe canonical `owner/repo` slug.
 */
export function normalizeGithubRepo(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  cleaned = cleaned
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/^(www\.)?github\.com\//i, '')
    .replace(/^\/+/, '')
    .replace(/\.git$/i, '');

  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length < 2) return null;

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');
  const slugPattern = /^[A-Za-z0-9._-]+$/;
  if (!slugPattern.test(owner) || !slugPattern.test(repo)) return null;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') return null;

  return `${owner}/${repo}`;
}

/**
 * Extracts title, meta description, and structured commercial/engineering signals
 * from raw startup HTML without requiring a headless browser.
 */
export function parseHtmlSignals(html: string): ParsedHtmlSignals {
  if (!html || typeof html !== 'string') {
    return { signals: [] };
  }

  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? decodeEntities(titleMatch[1]).slice(0, 160) : undefined;

  let metaDescription: string | undefined;
  const metaTagRegex = /<meta\s+[^>]*>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = metaTagRegex.exec(html)) !== null) {
    const tag = tagMatch[0];
    const isDesc =
      /\bname\s*=\s*["']description["']/i.test(tag) ||
      /\bproperty\s*=\s*["']og:description["']/i.test(tag);
    if (!isDesc) continue;
    const contentMatch = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const extracted = contentMatch?.[1] ?? contentMatch?.[2];
    if (extracted && extracted.trim()) {
      metaDescription = decodeEntities(extracted).slice(0, 320);
      if (/\bname\s*=\s*["']description["']/i.test(tag)) break;
    }
  }

  // Strip scripts and styles before keyword signal inspection
  const visibleCorpus = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const fullLower = `${title ?? ''} ${metaDescription ?? ''} ${visibleCorpus}`.toLowerCase();

  const detectors: Array<{ label: string; pattern: RegExp }> = [
    {
      label: 'Enterprise / B2B positioning',
      pattern: /\b(enterprise|custom sla|dedicated vpc|on-prem|sso|saml|book a demo|request demo)\b/i,
    },
    {
      label: 'Transparent pricing / monetization',
      pattern: /\b(pricing|\/mo\b|\/month|per seat|usage-based|annual plan|starter plan|pro plan)\b/i,
    },
    {
      label: 'Active hiring / careers footprint',
      pattern: /\b(careers|we['’]re hiring|open roles|join our team|open positions|\/jobs)\b/i,
    },
    {
      label: 'Security & compliance posture (SOC2/HIPAA/ISO)',
      pattern: /\b(soc\s*2|soc2|hipaa|iso\s*27001|gdpr compliant|audit logs?|zero data retention)\b/i,
    },
    {
      label: 'Developer API / SDK documentation',
      pattern: /\b(api docs?|documentation|sdk|rest api|graphql|webhooks?|cli|developer portal)\b/i,
    },
    {
      label: 'Open-source / GitHub presence',
      pattern: /(github\.com\/|\bopen[- ]source\b|\bmit license\b|\bapache 2\.0\b)/i,
    },
    {
      label: 'Enterprise customer proof / case studies',
      pattern: /\b(case stud(y|ies)|trusted by|customer stories|deployments?)\b/i,
    },
    {
      label: 'Quick-commerce / retail distribution',
      pattern: /\b(blinkit|zepto|instamart|refill|clean-label|dark store|subscribe & save)\b/i,
    },
    {
      label: 'Pre-launch waitlist capture',
      pattern: /\b(join (the )?waitlist|early access waitlist|sign up for waitlist)\b/i,
    },
  ];

  const signals: string[] = [];
  for (const detector of detectors) {
    if (detector.pattern.test(fullLower)) {
      signals.push(detector.label);
    }
  }

  return {
    title: title || undefined,
    metaDescription: metaDescription || undefined,
    signals,
  };
}

/**
 * Parses a GitHub REST API `/repos/{owner}/{repo}` JSON object safely.
 */
export function parseGithubRepoPayload(
  data: Record<string, unknown>,
  repoSlug: string
): ParsedGithubPayload {
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const topics = Array.isArray(data.topics)
    ? data.topics.filter((t): t is string => typeof t === 'string')
    : [];

  return {
    repo: str(data.full_name) ?? repoSlug,
    stars: num(data.stargazers_count),
    forks: num(data.forks_count),
    openIssues: num(data.open_issues_count),
    language: str(data.language),
    pushedAt: str(data.pushed_at),
    description: str(data.description),
    topics,
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSafeWebsiteHtml(
  rawUrl: string,
  timeoutMs: number,
  skipDnsCheck: boolean
): Promise<{
  ok: boolean;
  finalUrl?: string;
  html?: string;
  note: string;
}> {
  let currentUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(currentUrl)) {
    currentUrl = `https://${currentUrl}`;
  }

  for (let hop = 0; hop <= 2; hop++) {
    const check = skipDnsCheck
      ? validateExternalUrl(currentUrl)
      : await validateExternalUrlWithDns(currentUrl, Math.min(2000, timeoutMs));
    if (!check.ok || !check.normalizedUrl) {
      return {
        ok: false,
        note: `Website blocked by SSRF guard: ${check.reason ?? 'unsafe URL'}`,
      };
    }

    try {
      const res = await fetchWithTimeout(
        check.normalizedUrl,
        {
          method: 'GET',
          redirect: 'manual',
          headers: {
            'User-Agent': 'ThesisRadar-Sourcing-Harvester/1.0 (+https://thesisradar.local)',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
          },
        },
        timeoutMs
      );

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) {
          return { ok: false, note: `Website redirect (${res.status}) missing Location header.` };
        }
        currentUrl = new URL(loc, check.normalizedUrl).toString();
        continue;
      }

      if (!res.ok) {
        return {
          ok: false,
          finalUrl: check.normalizedUrl,
          note: `Website returned HTTP ${res.status}; fell back to structured signals.`,
        };
      }

      const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
      if (contentType && !contentType.includes('text/') && !contentType.includes('html') && !contentType.includes('xml')) {
        return {
          ok: false,
          finalUrl: check.normalizedUrl,
          note: `Non-HTML content-type (${contentType}); skipped body parse.`,
        };
      }

      const rawText = await res.text();
      return {
        ok: true,
        finalUrl: check.normalizedUrl,
        html: rawText.slice(0, 260_000),
        note: `Live website parsed (${res.status}).`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'network timeout';
      return {
        ok: false,
        finalUrl: check.normalizedUrl,
        note: `Website unreachable (${msg}); gracefully fell back to candidate metadata.`,
      };
    }
  }

  return { ok: false, note: 'Too many redirects while fetching website.' };
}

async function fetchLiveGithubRepo(
  rawRepo: string,
  timeoutMs: number
): Promise<{
  ok: boolean;
  payload?: ParsedGithubPayload;
  note: string;
}> {
  const slug = normalizeGithubRepo(rawRepo);
  if (!slug) {
    return { ok: false, note: 'Invalid GitHub repository slug.' };
  }

  const apiUrl = `https://api.github.com/repos/${slug}`;
  const headers: Record<string, string> = {
    'User-Agent': 'ThesisRadar-Sourcing-Harvester/1.0',
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetchWithTimeout(apiUrl, { method: 'GET', headers }, timeoutMs);
    if (res.status === 403 || res.status === 429) {
      return {
        ok: false,
        note: `GitHub API rate-limited (${res.status}); gracefully fell back to local repo metrics.`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        note: `GitHub API returned HTTP ${res.status} for ${slug}; using fallback metrics.`,
      };
    }

    const json = (await res.json()) as Record<string, unknown>;
    const payload = parseGithubRepoPayload(json, slug);
    return {
      ok: true,
      payload,
      note: `Live GitHub telemetry fetched for ${payload.repo} (${payload.stars} stars).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'network error';
    return {
      ok: false,
      note: `GitHub API unavailable (${msg}); gracefully fell back to candidate metrics.`,
    };
  }
}

export interface LiveHarvestOptions {
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  timeoutMs?: number;
  skipDnsCheck?: boolean;
}

/**
 * Multi-Source Live Signal Harvester:
 * Pulls live public GitHub repository telemetry and SSRF-checked website HTML signals
 * in parallel with strict timeouts and graceful fallback on network/rate-limit errors.
 */
export async function harvestLiveSignals(
  options: LiveHarvestOptions
): Promise<LiveHarvestResult> {
  const startedAt = Date.now();
  const timeoutMs = options.timeoutMs ?? 4000;
  const skipDnsCheck = options.skipDnsCheck ?? false;

  const [githubRes, websiteRes] = await Promise.all([
    options.githubRepo
      ? fetchLiveGithubRepo(options.githubRepo, timeoutMs)
      : Promise.resolve<{ ok: boolean; payload?: ParsedGithubPayload; note: string }>({
          ok: false,
          note: '',
        }),
    options.websiteUrl
      ? fetchSafeWebsiteHtml(options.websiteUrl, timeoutMs, skipDnsCheck)
      : Promise.resolve<{ ok: boolean; finalUrl?: string; html?: string; note: string }>({
          ok: false,
          note: '',
        }),
  ]);

  const parsedHtml = websiteRes.ok && websiteRes.html ? parseHtmlSignals(websiteRes.html) : null;
  const notes = [githubRes.note, websiteRes.note].filter(Boolean);

  return {
    companyName: options.companyName,
    websiteFetched: Boolean(websiteRes.ok && parsedHtml),
    websiteUrl: websiteRes.finalUrl ?? options.websiteUrl,
    websiteTitle: parsedHtml?.title,
    websiteMeta: parsedHtml?.metaDescription,
    websiteSignals: parsedHtml?.signals ?? [],
    githubFetched: Boolean(githubRes.ok && githubRes.payload),
    githubRepo: githubRes.payload?.repo ?? normalizeGithubRepo(options.githubRepo) ?? options.githubRepo,
    githubStars: githubRes.payload?.stars,
    githubForks: githubRes.payload?.forks,
    githubOpenIssues: githubRes.payload?.openIssues,
    githubLanguage: githubRes.payload?.language,
    githubPushedAt: githubRes.payload?.pushedAt,
    latencyMs: Math.max(1, Date.now() - startedAt),
    note: notes.length > 0 ? notes.join(' | ') : 'No external URLs supplied; used structured candidate signals.',
  };
}
