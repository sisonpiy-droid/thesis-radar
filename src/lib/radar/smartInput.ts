// Universal Smart Input detector for ThesisRadar's 1-line Sourcing Bar & Live Scout

export type SmartSourcingMode = 'github' | 'url' | 'thesis-query';
export type SmartScoutMode = 'github' | 'url' | 'startup-name';

export interface ParsedSmartInput {
  sourcingMode: SmartSourcingMode;
  scoutMode: SmartScoutMode;
  raw: string;
  companyName: string;
  githubRepo?: string;
  websiteUrl?: string;
  extractedKeywords: string[];
  badgeLabel: string;
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'for',
  'with',
  'in',
  'on',
  'at',
  'to',
  'of',
  'by',
  'from',
  'is',
  'are',
  'be',
  'that',
  'this',
  'these',
  'those',
  'who',
  'what',
  'where',
  'find',
  'source',
  'scout',
  'search',
  'startups',
  'startup',
  'companies',
  'company',
  'building',
  'focused',
  'looking',
  'seed',
  'pre-seed',
  'series',
  'stage',
  'using',
  'powered',
]);

function titleCaseToken(token: string): string {
  if (!token) return '';
  if (token.toLowerCase() === 'ai' || token.toLowerCase() === 'sdk' || token.toLowerCase() === 'os') {
    return token.toUpperCase();
  }
  return token.charAt(0).toUpperCase() + token.slice(1);
}

export function extractThesisKeywords(query: string): string[] {
  const normalized = query
    .toLowerCase()
    .replace(/[^a-z0-9\s\-+₹$]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const token of normalized) {
    if (!seen.has(token)) {
      seen.add(token);
      out.push(token);
    }
  }
  return out.slice(0, 10);
}

export function parseUniversalInput(rawInput: string, explicitName?: string): ParsedSmartInput {
  const raw = rawInput.trim();
  const explicit = explicitName?.trim() || '';

  // 1. GitHub repo shorthand (owner/repo) or github.com URL
  const githubUrlMatch = raw.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)/i
  );
  const githubShorthandMatch = !raw.includes(' ')
    ? /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/.exec(raw)
    : null;

  if (githubUrlMatch || githubShorthandMatch) {
    const owner = (githubUrlMatch?.[1] ?? githubShorthandMatch?.[1] ?? '').trim();
    const repo = (githubUrlMatch?.[2] ?? githubShorthandMatch?.[2] ?? '')
      .replace(/\.git$/i, '')
      .trim();
    const githubRepo = `${owner}/${repo}`;
    const inferredName =
      explicit ||
      (owner.toLowerCase() === repo.toLowerCase()
        ? titleCaseToken(owner)
        : `${titleCaseToken(owner)} ${titleCaseToken(repo)}`);

    return {
      sourcingMode: 'github',
      scoutMode: 'github',
      raw,
      companyName: inferredName,
      githubRepo,
      extractedKeywords: [],
      badgeLabel: `GitHub Repo · ${githubRepo}`,
    };
  }

  // 2. Website URL (explicit protocol or bare domain like linear.app, stripe.com/docs)
  const hasProtocol = /^https?:\/\/\S+$/i.test(raw);
  const isBareDomain =
    !raw.includes(' ') &&
    /^(?:www\.)?[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,}(?:\/\S*)?$/.test(raw);

  if (hasProtocol || isBareDomain) {
    const websiteUrl = hasProtocol ? raw : `https://${raw}`;
    let inferredName = explicit;
    if (!inferredName) {
      try {
        const host = new URL(websiteUrl).hostname.replace(/^www\./i, '');
        const base = host.split('.')[0] || host;
        inferredName = titleCaseToken(base);
      } catch {
        inferredName = raw;
      }
    }
    return {
      sourcingMode: 'url',
      scoutMode: 'url',
      raw,
      companyName: inferredName,
      websiteUrl,
      extractedKeywords: [],
      badgeLabel: `Live Website · ${websiteUrl.replace(/^https?:\/\//i, '')}`,
    };
  }

  // 3. Natural-language thesis query (for Smart Sourcing Bar) or Startup Name (for Live Scout)
  const keywords = extractThesisKeywords(raw);
  return {
    sourcingMode: 'thesis-query',
    scoutMode: 'startup-name',
    raw,
    companyName: explicit || raw || 'Scouted Startup',
    extractedKeywords: keywords,
    badgeLabel: raw
      ? `Thesis Query · ${Math.max(1, keywords.length)} signal vector${keywords.length === 1 ? '' : 's'}`
      : 'Auto-Detecting Input',
  };
}
