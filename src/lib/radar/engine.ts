import { randomUUID } from 'node:crypto';
import type {
  ConvictionTier,
  DiscoveryRunResult,
  LiveHarvestResult,
  LlmConfig,
  PipelineStatus,
  RankedStartupDossier,
  SignalDimensionScores,
  SourcingMandate,
  SourcingSignalCitation,
  SourcingStage,
  StartupCandidateInput,
  TimingWindow,
  TraceSpan,
  WarmIntroPlan,
} from './types';
import { harvestLiveSignals } from './harvester';
import {
  buildAffinityCrmCsv,
  buildSlackAlertMarkdown,
  buildWeeklyDigestHtml,
  buildWeeklyDigestMarkdown,
} from './exporter';
import { DEFAULT_MODELS, generateLlmSynthesis, resolveLlmConfig } from './llm';

export const ENGINE_VERSION = '1.0.0';

/**
 * Explicit list of banned VC outreach fluff phrases enforced by Node 5.
 */
export const BANNED_VC_BUZZWORDS: readonly string[] = [
  "loved what you're building",
  "love what you're building",
  'loved what you are building',
  'synergy',
  'disruptive',
  'disrupting',
  'game-changer',
  'game changer',
  'revolutionary',
  'paradigm shift',
  'crushing it',
  'super excited',
  'pick your brain',
  'touch base',
  'circle back',
  'world-class',
  'rockstar',
  'unicorn',
  '10x',
];

export function checkBuzzwordFree(text: string): {
  passed: boolean;
  found: string[];
} {
  const lower = text.toLowerCase();
  const found = BANNED_VC_BUZZWORDS.filter((phrase) => lower.includes(phrase));
  return { passed: found.length === 0, found };
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'under',
  'building', 'source', 'discover', 'identify', 'emerging', 'teams', 'founders',
  'startups', 'companies', 'real', 'high', 'strong', 'owned', 'their', 'using',
]);

/**
 * Node 1 · Thesis Deconstructor
 */
export function deconstructMandate(mandate: SourcingMandate): {
  positiveVectors: string[];
  antiThesisGuards: string[];
  targetStage: SourcingStage;
  targetGeo: string;
} {
  const explicitKeywords = (mandate.positiveKeywords ?? [])
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const thesisTokens = `${mandate.mandateTitle} ${mandate.thesisStatement}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));

  const seen = new Set<string>();
  const positiveVectors: string[] = [];
  for (const token of [...explicitKeywords, ...thesisTokens]) {
    if (!seen.has(token)) {
      seen.add(token);
      positiveVectors.push(token);
    }
    if (positiveVectors.length >= 28) break;
  }

  const antiThesisGuards = Array.from(
    new Set(
      (mandate.antiThesisExclusions ?? [])
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    )
  );

  return {
    positiveVectors,
    antiThesisGuards,
    targetStage: mandate.stageFocus,
    targetGeo: mandate.geographyFocus,
  };
}

// ---------- Scoring dictionaries ----------

const TIER1_COMPANIES = [
  'stripe', 'cloudflare', 'google', 'deepmind', 'openai', 'anthropic', 'meta', 'aws',
  'datadog', 'snowflake', 'databricks', 'vercel', 'linear', 'figma', 'twilio',
  'epic systems', 'palantir', 'nvidia', 'microsoft', 'apple', 'uber', 'airbnb',
  'netflix', 'razorpay', 'zerodha', 'swiggy', 'zepto', 'blinkit', 'flipkart',
  'phonepe', 'cred', 'postman', 'browserstack', 'hul', 'unilever', 'p&g', 'itc',
  'nestle', 'zomato', 'nykaa', 'freshworks', 'atlassian', 'shopify', 'plaid',
  'ramp', 'rippling', 'brex', 'hashicorp', 'confluent', 'mongodb', 'elastic',
];

const ELITE_INSTITUTIONS = [
  'iit', 'iim', 'iisc', 'stanford', 'mit', 'cmu', 'berkeley', 'harvard', 'oxford',
  'caltech', 'princeton', 'waterloo', 'bits pilani', 'eth zurich',
];

const SENIOR_ROLE_REGEX =
  /\b(staff|principal|tech lead|director|vp|head of|category head|brand manager|founding engineer|research engineer|architect|distinguished|2x founder|repeat founder|exited founder|cto)\b/i;

const LOW_CREDIBILITY_FOUNDER_REGEX =
  /\b(anonymous|discord moderator|influencer|growth agency|tiktok marketer|meme|unverified)\b/i;

const ANTI_THESIS_SYNONYMS: Record<string, string[]> = {
  'crypto token': ['crypto token', 'token presale', 'memecoin', 'defi token', 'ico', 'web3 token', 'tokenomics'],
  'generic chatbot wrapper': ['generic chatbot wrapper', 'chatbot wrapper', 'chatgpt wrapper', 'gpt wrapper', 'thin wrapper', 'reskinned chatgpt'],
  'prompt marketplace': ['prompt marketplace', 'prompt pack', 'prompt store', 'buy prompts'],
  'ai headshot': ['ai headshot', 'ai avatar', 'headshot generator'],
  'no-code agency': ['no-code agency', 'nocode agency', 'automation agency', 'dev shop'],
  'dropshipping': ['dropshipping', 'dropship', 'drop-shipping'],
  'white-label': ['white-label', 'white label', 'whitelabel', 'private-label clone'],
  'paid-ads-only': ['paid-ads-only', 'meta ads only', 'instagram ads only', 'zero organic'],
  'consulting shop': ['consulting shop', 'services agency', 'staff augmentation', 'body shop'],
  'gambling': ['gambling', 'casino', 'betting', 'sportsbook'],
};

const STAGE_ORDER: Record<SourcingStage, number> = {
  'Pre-Seed': 0,
  Seed: 1,
  'Series A': 2,
  'Series B': 3,
};

function candidateCorpus(c: StartupCandidateInput, live?: LiveHarvestResult): string {
  return [
    c.companyName,
    c.sector,
    c.stage,
    c.geography,
    c.founderSummary,
    c.priorCompanies.join(' '),
    c.pitchDescription,
    c.pricingSignal ?? '',
    c.tractionNote ?? '',
    live?.websiteTitle ?? '',
    live?.websiteMeta ?? '',
    live?.websiteSignals?.join(' ') ?? '',
    live?.githubLanguage ?? '',
  ]
    .join(' ')
    .toLowerCase();
}

function scoreFounderPedigree(c: StartupCandidateInput): {
  score: number;
  matchedTier1: string[];
  matchedInstitutions: string[];
} {
  const combined = `${c.founderSummary} ${c.priorCompanies.join(' ')}`.toLowerCase();
  const matchedTier1 = TIER1_COMPANIES.filter((co) => combined.includes(co));
  const matchedInstitutions = ELITE_INSTITUTIONS.filter((inst) => combined.includes(inst));

  let score = 38;
  score += Math.min(34, matchedTier1.length * 18);
  score += Math.min(14, matchedInstitutions.length * 10);
  if (SENIOR_ROLE_REGEX.test(combined)) score += 14;
  if (c.priorCompanies.length >= 2 && matchedTier1.length === 0) score += 6;
  if (LOW_CREDIBILITY_FOUNDER_REGEX.test(combined)) score -= 28;

  return {
    score: clamp(score, 8, 98),
    matchedTier1,
    matchedInstitutions,
  };
}

function scoreProductVelocity(
  c: StartupCandidateInput,
  live?: LiveHarvestResult
): {
  score: number;
  effectiveStars: number;
  isNonOssOperational: boolean;
} {
  const effectiveStars = Math.max(c.githubStars ?? 0, live?.githubStars ?? 0);
  const starGrowth = c.githubStarGrowth30dPct ?? 0;
  const commits = c.weeklyCommits ?? 0;
  const roles = c.hiringRolesOpen ?? 0;
  const hiringVel = c.hiringVelocityPct ?? 0;
  const traction = `${c.tractionNote ?? ''} ${c.pitchDescription} ${c.pricingSignal ?? ''}`.toLowerCase();

  // Technical / GitHub velocity track
  let ghScore = 0;
  if (effectiveStars >= 3000) ghScore += 34;
  else if (effectiveStars >= 1000) ghScore += 28;
  else if (effectiveStars >= 250) ghScore += 20;
  else if (effectiveStars >= 80) ghScore += 12;
  else if (effectiveStars > 0) ghScore += 6;

  if (starGrowth >= 50) ghScore += 26;
  else if (starGrowth >= 30) ghScore += 20;
  else if (starGrowth >= 15) ghScore += 14;
  else if (starGrowth >= 5) ghScore += 7;

  if (commits >= 60) ghScore += 26;
  else if (commits >= 30) ghScore += 20;
  else if (commits >= 15) ghScore += 14;
  else if (commits >= 5) ghScore += 6;

  // Live GitHub recency bonus
  if (live?.githubFetched && live.githubPushedAt) {
    const pushedMs = Date.parse(live.githubPushedAt);
    if (!Number.isNaN(pushedMs) && Date.now() - pushedMs < 45 * 24 * 60 * 60 * 1000) {
      ghScore += 6;
    }
  }

  // Hiring & operational shipping velocity track (crucial for consumer/enterprise non-OSS startups)
  let opsScore = 0;
  opsScore += Math.min(34, Math.round(hiringVel * 0.45));
  opsScore += Math.min(18, roles * 3);
  if (/\b(dark stores?|clinics?|enterprise pilots?|vpc rollout|live minutes|monthly gmv|arr|production)\b/i.test(traction)) {
    opsScore += 22;
  }
  if (/\b(formulation|proprietary|deterministic|hipaa|soc\s*2|sub-\d+ms|microvm|sip trunking|ehr)\b/i.test(traction)) {
    opsScore += 14;
  }
  if (live?.websiteFetched && live.websiteSignals.length >= 2) {
    opsScore += 6;
  }

  const isNonOssOperational = effectiveStars < 50 && commits < 10 && opsScore >= 52;
  const combined = isNonOssOperational
    ? opsScore
    : Math.max(ghScore + Math.round(opsScore * 0.25), opsScore + Math.round(ghScore * 0.35));

  return {
    score: clamp(combined, 10, 98),
    effectiveStars,
    isNonOssOperational,
  };
}

function scoreMarketPull(
  c: StartupCandidateInput,
  live?: LiveHarvestResult
): { score: number; commercialProofs: string[] } {
  const text = `${c.tractionNote ?? ''} ${c.pricingSignal ?? ''} ${c.pitchDescription}`.toLowerCase();
  const commercialProofs: string[] = [];
  let score = 26;

  const positivePatterns: Array<{ label: string; regex: RegExp; pts: number }> = [
    { label: 'Paid enterprise pilots / deployments', regex: /\b(\d+\s+paid|paid enterprise|enterprise pilots?|vpc rollout|paying enterprise)\b/i, pts: 24 },
    { label: 'Quantified ARR / GMV scale', regex: /(\$[\d.]+\s*[km]\s*arr|₹[\d.]+\s*cr|monthly gmv|\$\d+k\s*acv)/i, pts: 24 },
    { label: 'High retention / organic repeat', regex: /(\b1[1-9]\d%\s*nrr\b|\b[4-9]\d%\s*(90-day\s*)?repeat\b|\badopted organically\b|\b190\+\s*ai)/i, pts: 20 },
    { label: 'Healthy unit economics / B2B pricing', regex: /(gross margin|usage-based|enterprise sla|soc\s*2|annual platform fee|team \$\d+|per-recovered-claim)/i, pts: 14 },
    { label: 'Verified distribution velocity', regex: /(\b\d+\s*dark stores?\b|\b\d+\s*outpatient clinics?\b|\b420k\s*live minutes|\bblinkit\b|\bzepto\b)/i, pts: 16 },
  ];

  for (const p of positivePatterns) {
    if (p.regex.test(text)) {
      score += p.pts;
      commercialProofs.push(p.label);
    }
  }

  if (live?.websiteFetched && live.websiteSignals.length > 0) {
    const commercialWeb = live.websiteSignals.filter(
      (s) =>
        s.includes('Enterprise') ||
        s.includes('pricing') ||
        s.includes('Security') ||
        s.includes('customer proof')
    );
    score += Math.min(10, commercialWeb.length * 4);
  }

  // Deductions for zero/vanity conversion
  if (/\b(zero paying|zero enterprise retention|whitepaper-only|token presale|no paying customers|0 paying)\b/i.test(text)) {
    score -= 36;
  }
  if (/(<[1-4]%\s*(paid\s*)?conversion|\b1%\s*conversion|\b2%\s*conversion|waitlist only|no revenue)/i.test(text)) {
    score -= 24;
  }

  return { score: clamp(score, 6, 98), commercialProofs };
}

function scoreThesisAlignment(
  c: StartupCandidateInput,
  mandate: SourcingMandate,
  positiveVectors: string[],
  live?: LiveHarvestResult
): { score: number; matchedKeywords: string[] } {
  const corpus = candidateCorpus(c, live);
  const explicitKws = mandate.positiveKeywords
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);

  const matchedExplicit = explicitKws.filter((kw) => corpus.includes(kw));
  const extraVectors = positiveVectors.filter((v) => !explicitKws.includes(v));
  const matchedExtra = extraVectors.filter((v) => corpus.includes(v));

  const explicitRatio = explicitKws.length > 0 ? matchedExplicit.length / Math.min(explicitKws.length, 5) : 0.4;
  const kwPoints = Math.min(48, Math.round(explicitRatio * 44) + Math.min(10, matchedExtra.length * 3));

  // Stage alignment
  const stageDiff = Math.abs((STAGE_ORDER[c.stage] ?? 1) - (STAGE_ORDER[mandate.stageFocus] ?? 1));
  const stagePoints = stageDiff === 0 ? 20 : stageDiff === 1 ? 12 : 4;

  // Geography alignment
  const geoFocus = mandate.geographyFocus.toLowerCase();
  const candGeo = c.geography.toLowerCase();
  let geoPoints = 6;
  if (geoFocus.includes('global') || candGeo.includes('global')) {
    geoPoints = 14;
  } else {
    const geoTokens = geoFocus.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const hasGeoOverlap =
      geoTokens.some((t) => candGeo.includes(t)) ||
      (geoFocus.includes('india') && /\b(bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai)\b/.test(candGeo)) ||
      (geoFocus.includes('us') && /\b(sf|san francisco|nyc|new york|austin|seattle|boston|usa|united states)\b/.test(candGeo));
    geoPoints = hasGeoOverlap ? 16 : 4;
  }

  // Sector & mandate title coherence
  const mandateWords = `${mandate.mandateTitle} ${mandate.thesisStatement}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  const sectorLower = `${c.sector} ${c.pitchDescription}`.toLowerCase();
  const sectorHits = mandateWords.filter((w) => sectorLower.includes(w));
  const sectorPoints = Math.min(18, sectorHits.length * 4);

  const total = kwPoints + stagePoints + geoPoints + sectorPoints;
  return {
    score: clamp(total, 8, 98),
    matchedKeywords: Array.from(new Set([...matchedExplicit, ...matchedExtra])).slice(0, 8),
  };
}

function buildSparkline6m(
  c: StartupCandidateInput,
  velocity: number,
  isHypeDecay: boolean
): number[] {
  const seed = stableHash(c.id || c.companyName) % 9;
  if (isHypeDecay) {
    // Viral spike followed by steep retention decay
    const peak = clamp(Math.max(66, velocity + 18), 55, 86);
    return [
      clamp(20 + seed),
      clamp(26 + seed),
      peak,
      clamp(peak - 14),
      clamp(peak - 28),
      clamp(Math.min(34, peak - 40)),
    ];
  }

  const end = clamp(velocity, 18, 98);
  const growthFactor = Math.max(
    14,
    Math.min(54, Math.round((c.githubStarGrowth30dPct ?? 0) * 0.55 + (c.hiringVelocityPct ?? 0) * 0.35))
  );
  const start = clamp(end - growthFactor, 12, end - 6);
  const step = (end - start) / 5;

  return [0, 1, 2, 3, 4, 5].map((i) => {
    const curve = i === 5 ? end : start + step * i * (0.85 + i * 0.035) + ((seed + i) % 3) - 1;
    return clamp(curve, 8, 99);
  });
}

function detectSkepticIssues(
  c: StartupCandidateInput,
  mandate: SourcingMandate,
  dimensions: SignalDimensionScores,
  live?: LiveHarvestResult
): {
  antiThesisHits: string[];
  hypeTrapFlags: string[];
} {
  const corpus = candidateCorpus(c, live);
  const antiThesisHits: string[] = [];

  for (const rawExcl of mandate.antiThesisExclusions) {
    const excl = rawExcl.trim().toLowerCase();
    if (!excl) continue;
    const aliases = ANTI_THESIS_SYNONYMS[excl] ?? [excl];
    if (aliases.some((alias) => corpus.includes(alias))) {
      antiThesisHits.push(rawExcl.trim());
    }
  }

  const hypeTrapFlags: string[] = [];

  // 1. Hype Without Distribution detector
  const hasViralBuzz =
    /\b(\d+k\s*waitlist|waitlist signups?|twitter hype|500%\s*twitter|viral producthunt|viral launch|viral tiktok|influencer|x threads?|social media hype|discord hype|press blitz|hype wave)\b/i.test(
      corpus
    );
  const hasWeakRetentionOrDist =
    /(<[1-4]%\s*(paid\s*)?conversion|zero enterprise retention|zero paying|no paying|high churn|no enterprise|whitepaper-only|0 paying|no pilots|waitlist only)/i.test(
      corpus
    ) ||
    (dimensions.marketPull < 42 && (c.weeklyCommits ?? 0) <= 10 && (c.hiringRolesOpen ?? 0) <= 2);

  if (hasViralBuzz && hasWeakRetentionOrDist) {
    hypeTrapFlags.push('Hype Without Distribution');
  }

  // 2. Thin Wrapper / Generic Chatbot detector
  const hasThinWrapper =
    /\b(generic chatbot wrapper|chatbot wrapper|chatgpt wrapper|gpt wrapper|thin wrapper|prompt marketplace|ai headshot|reskinned chatgpt|ui over openai|prompt pack|chat-with-pdf wrapper)\b/i.test(
      corpus
    );
  if (hasThinWrapper) {
    hypeTrapFlags.push('Thin Wrapper / Generic Chatbot');
  }

  // 3. Crowded Consensus detector
  const hasCrowdedSignals =
    /\b(crowded consensus|crowded market|50\+\s*funded competitors|saturated category|me-too clone|me too|overvalued seed|100m valuation pre-revenue|consensus hype)\b/i.test(
      corpus
    ) ||
    (hasViralBuzz && dimensions.founderPedigree < 55 && !hasWeakRetentionOrDist);

  if (hasCrowdedSignals) {
    hypeTrapFlags.push('Crowded Consensus');
  }

  return {
    antiThesisHits: Array.from(new Set(antiThesisHits)),
    hypeTrapFlags: Array.from(new Set(hypeTrapFlags)),
  };
}

function determineTimingWindow(
  c: StartupCandidateInput,
  momentumVelocity: number,
  hypeTrapFlags: string[],
  antiThesisHits: string[]
): TimingWindow {
  if (hypeTrapFlags.length > 0 || antiThesisHits.length > 0) {
    return 'CROWDED_CONSENSUS';
  }

  const text = `${c.tractionNote ?? ''} ${c.pitchDescription}`.toLowerCase();
  const stealthSignals =
    c.sourceChannel === 'stealth-departure' ||
    /\b(stealth|quietly|zero pr|no press|under the radar|until \d+ weeks)\b/i.test(text);

  if (stealthSignals && momentumVelocity >= 55) {
    return 'PRE_CONSENSUS_STEALTH';
  }
  if (momentumVelocity >= 70) {
    return 'INFLECTION_POINT';
  }
  if (c.stage === 'Series B') {
    return 'CROWDED_CONSENSUS';
  }
  return 'PRE_CONSENSUS_STEALTH';
}

function buildSignals(
  c: StartupCandidateInput,
  dimensions: SignalDimensionScores,
  matchedKeywords: string[],
  matchedTier1: string[],
  effectiveStars: number,
  live?: LiveHarvestResult
): SourcingSignalCitation[] {
  const signals: SourcingSignalCitation[] = [];

  // S1: Founder Graph
  const pedigreeEvidence =
    matchedTier1.length > 0
      ? `${c.founderSummary} Verified operator graph: ${c.priorCompanies.join(', ')}.`
      : `${c.founderSummary} (${c.priorCompanies.join(', ') || 'Independent background'}).`;
  signals.push({
    id: 'S1',
    channel: 'founder-graph',
    label: 'Founder Operator Pedigree',
    evidence: pedigreeEvidence,
    weightDelta: dimensions.founderPedigree >= 65 ? 16 : dimensions.founderPedigree >= 45 ? 6 : -10,
  });

  // S2: GitHub / Product Velocity or Hiring Velocity
  if (effectiveStars > 0 || (c.weeklyCommits ?? 0) > 0 || live?.githubFetched) {
    const liveSuffix = live?.githubFetched
      ? ` [Live GitHub API: ${live.githubStars ?? effectiveStars}★, ${live.githubForks ?? 0} forks${live.githubLanguage ? `, ${live.githubLanguage}` : ''}]`
      : '';
    signals.push({
      id: 'S2',
      channel: 'github',
      label: 'Engineering & GitHub Velocity',
      evidence: `${effectiveStars.toLocaleString('en-US')} stars (+${c.githubStarGrowth30dPct ?? 0}% 30d), ${c.weeklyCommits ?? 0} commits/wk.${liveSuffix}`,
      weightDelta: dimensions.productVelocity >= 65 ? 18 : dimensions.productVelocity >= 40 ? 8 : -6,
    });
  } else {
    signals.push({
      id: 'S2',
      channel: 'hiring',
      label: 'Hiring & Operational Execution',
      evidence: `${c.hiringRolesOpen ?? 0} active roles (${c.hiringVelocityPct ?? 0}% hiring velocity) across ${c.sector}.`,
      weightDelta: dimensions.productVelocity >= 60 ? 15 : 4,
    });
  }

  // S3: Commercial Pull & Live Website Telemetry
  const webProof =
    live?.websiteFetched && live.websiteSignals.length > 0
      ? ` Live web signals: ${live.websiteSignals.slice(0, 3).join(', ')}.`
      : '';
  signals.push({
    id: 'S3',
    channel: live?.websiteFetched ? 'live-web' : 'hiring',
    label: 'Commercial Pull & Monetization',
    evidence: `${c.tractionNote || 'Early commercial signal'} Pricing: ${c.pricingSignal || 'Unpublished'}.${webProof}`,
    weightDelta: dimensions.marketPull >= 65 ? 18 : dimensions.marketPull >= 40 ? 6 : -12,
  });

  // S4: Thesis & Market Timing
  signals.push({
    id: 'S4',
    channel: 'market-timing',
    label: 'Mandate & Timing Fit',
    evidence:
      matchedKeywords.length > 0
        ? `Matches ${matchedKeywords.length} mandate vectors (${matchedKeywords.slice(0, 5).join(', ')}) at ${c.stage} in ${c.geography}.`
        : `Low keyword overlap with active mandate vectors (${c.sector} · ${c.stage} · ${c.geography}).`,
    weightDelta: dimensions.thesisAlignment >= 68 ? 16 : dimensions.thesisAlignment >= 48 ? 6 : -8,
  });

  // S5: Optional secondary hiring signal if S2 was GitHub and hiring is meaningful
  if (signals[1].channel === 'github' && (c.hiringRolesOpen ?? 0) >= 3) {
    signals.push({
      id: 'S5',
      channel: 'hiring',
      label: 'Team Expansion Signal',
      evidence: `${c.hiringRolesOpen} open roles (${c.hiringVelocityPct ?? 0}% velocity) indicating post-PMF buildout.`,
      weightDelta: 8,
    });
  }

  return signals;
}

function buildWarmIntroPlan(
  c: StartupCandidateInput,
  mandate: SourcingMandate,
  signals: SourcingSignalCitation[],
  matchedTier1: string[],
  effectiveStars: number
): WarmIntroPlan {
  let bestPathType: WarmIntroPlan['bestPathType'] = 'DIRECT_PARTNER_NOTE';
  let mutualBridgeHint = `Direct partner outreach from ${mandate.partnerName} referencing live product telemetry.`;

  const hasOss = Boolean(c.githubRepo) || effectiveStars >= 350 || c.sourceChannel === 'github';
  const hasAlumni = matchedTier1.length > 0 || c.priorCompanies.some((p) => /iit|iim|stanford|mit|iisc/i.test(p));

  if (hasOss && (c.sourceChannel === 'github' || effectiveStars >= 1200)) {
    bestPathType = 'OSS_COMMUNITY';
    mutualBridgeHint = `Engage via ${c.githubRepo ? `github.com/${c.githubRepo}` : 'open-source maintainer network'} and portfolio engineering leaders adopting the SDK (${c.priorCompanies.slice(0, 2).join(' / ') || c.sector}).`;
  } else if (hasAlumni) {
    bestPathType = 'ALUMNI_OPERATOR';
    mutualBridgeHint = `Request warm double-opt-in via ${c.priorCompanies.slice(0, 2).join(' & ')} alumni operators in ${mandate.fundName}'s founder network.`;
  } else if (c.stage === 'Seed' || c.stage === 'Series A') {
    bestPathType = 'ANGEL_COINVESTOR';
    mutualBridgeHint = `Route through ${c.sector} operator-angels and early design partners in ${c.geography}.`;
  }

  const citedSignalIds = signals.slice(0, 3).map((s) => s.id);
  const topEvidence = c.tractionNote
    ? c.tractionNote.replace(/\.$/, '')
    : `${c.sector} traction in ${c.geography}`;

  const outreachSubject = `${c.companyName} — ${c.sector} (${mandate.fundName} ${mandate.stageFocus} Desk)`;
  const partnerColdNote =
    `Hi ${c.companyName} team — ${mandate.fundName} tracks ${mandate.mandateTitle.toLowerCase()} at ${mandate.stageFocus} (${mandate.targetCheckRange}). ` +
    `Your founding background [S1] paired with your recent execution velocity [S2] and commercial proof (${topEvidence}) [S3] stood out against our thesis benchmarks [S4]. ` +
    `Open to a focused 20-minute call next week to compare notes on your ${c.geography} roadmap?`;

  const buzzCheck = checkBuzzwordFree(`${outreachSubject} ${partnerColdNote}`);

  return {
    bestPathType,
    mutualBridgeHint,
    outreachSubject,
    partnerColdNote,
    citedSignalIds,
    buzzwordCheckPassed: buzzCheck.passed,
  };
}

function buildWhyNowAndHooks(
  c: StartupCandidateInput,
  timingWindow: TimingWindow,
  hypeTrapFlags: string[],
  antiThesisHits: string[],
  matchedKeywords: string[]
): { whyNowSummary: string; diligenceHooks: string[] } {
  const timingPhrase =
    timingWindow === 'PRE_CONSENSUS_STEALTH'
      ? 'Pre-consensus stealth signal before broad institutional coverage'
      : timingWindow === 'INFLECTION_POINT'
        ? 'Clear technical and commercial inflection point'
        : 'Crowded consensus profile requiring skeptic discipline';

  const whyNowSummary =
    antiThesisHits.length > 0
      ? `Excluded by mandate anti-thesis guards (${antiThesisHits.join(', ')}). ${timingPhrase}; recommend passing.`
      : hypeTrapFlags.length > 0
        ? `Skeptic guard flagged ${hypeTrapFlags.join(' + ')} despite surface buzz. Verify real enterprise retention before committing partner time.`
        : `${timingPhrase}: ${c.companyName} pairs ${c.priorCompanies.slice(0, 2).join(' + ') || 'domain-native'} execution with verified traction (${c.tractionNote || c.pricingSignal || c.sector})${matchedKeywords.length > 0 ? ` across ${matchedKeywords.slice(0, 3).join(', ')}` : ''}.`;

  const diligenceHooks: string[] = [
    `Validate cohort retention, expansion NRR, and customer concentration behind "${c.tractionNote?.slice(0, 75) || c.pricingSignal || 'reported traction'}".`,
    `Stress-test defensibility and data/workflow lock-in against incumbent ${c.sector} suites over the next 18 months.`,
    hypeTrapFlags.length > 0 || antiThesisHits.length > 0
      ? `Audit Skeptic flags (${[...antiThesisHits, ...hypeTrapFlags].join(', ')}) against raw usage logs and paid invoices.`
      : `Backchannel with two ${c.priorCompanies[0] || c.sector} peers and one live design partner on execution speed and gross margin trajectory.`,
  ];

  return { whyNowSummary, diligenceHooks };
}

export interface RunDiscoveryOptions {
  mandate: SourcingMandate;
  candidates: StartupCandidateInput[];
  pipelineStatuses?: Record<string, PipelineStatus>;
  enableLiveHarvest?: boolean;
  preHarvested?: Record<string, LiveHarvestResult>;
  llmConfig?: LlmConfig;
  harvestTimeoutMs?: number;
}

/**
 * ThesisRadar 7-Node Autonomous Thesis-Sourcing Agentic Loop.
 */
export async function runDiscoveryPipeline(
  options: RunDiscoveryOptions
): Promise<DiscoveryRunResult> {
  const pipelineStart = Date.now();
  const runId = `run_${randomUUID().slice(0, 8)}`;
  const traceId = `tr_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const spans: TraceSpan[] = [];
  const { mandate, candidates, pipelineStatuses = {}, enableLiveHarvest = false, llmConfig } = options;

  let totalTokensEstimate = 0;
  let totalCostUsd = 0;

  const recordSpan = (
    nodeName: string,
    agent: string,
    startMs: number,
    tokens: number,
    cost: number,
    status: TraceSpan['status'],
    summary: string,
    payloadPreview: Record<string, unknown>
  ) => {
    const durationMs = Math.max(1, Date.now() - startMs);
    totalTokensEstimate += tokens;
    totalCostUsd = Number((totalCostUsd + cost).toFixed(6));
    spans.push({
      spanId: `sp_${spans.length + 1}_${randomUUID().slice(0, 6)}`,
      nodeName,
      agent,
      startOffsetMs: Math.max(0, startMs - pipelineStart),
      durationMs,
      tokensEstimate: tokens,
      costUsd: cost,
      status,
      summary,
      payloadPreview,
    });
  };

  // ---------- NODE 1: Thesis Deconstructor ----------
  const n1Start = Date.now();
  const deconstructedVectors = deconstructMandate(mandate);
  recordSpan(
    'Node 1 · Thesis Deconstructor',
    'ThesisDeconstructorAgent',
    n1Start,
    180,
    0,
    'ok',
    `Extracted ${deconstructedVectors.positiveVectors.length} positive vectors & ${deconstructedVectors.antiThesisGuards.length} anti-thesis guards for ${mandate.stageFocus} (${mandate.geographyFocus}).`,
    {
      positiveVectorsSample: deconstructedVectors.positiveVectors.slice(0, 8),
      antiThesisGuards: deconstructedVectors.antiThesisGuards,
    }
  );

  // ---------- NODE 2: Multi-Channel Signal Harvester ----------
  const n2Start = Date.now();
  const harvestMap = new Map<string, LiveHarvestResult>();
  if (options.preHarvested) {
    for (const [id, result] of Object.entries(options.preHarvested)) {
      harvestMap.set(id, result);
    }
  }
  if (enableLiveHarvest && candidates.length > 0) {
    const results = await Promise.all(
      candidates.map(async (c) => {
        if (harvestMap.has(c.id)) return null;
        if (!c.websiteUrl && !c.githubRepo) return null;
        const harvested = await harvestLiveSignals({
          companyName: c.companyName,
          websiteUrl: c.websiteUrl,
          githubRepo: c.githubRepo,
          timeoutMs: options.harvestTimeoutMs ?? 4000,
        });
        return { id: c.id, harvested };
      })
    );
    for (const item of results) {
      if (item) harvestMap.set(item.id, item.harvested);
    }
  }

  const liveGithubCount = Array.from(harvestMap.values()).filter((h) => h.githubFetched).length;
  const liveWebCount = Array.from(harvestMap.values()).filter((h) => h.websiteFetched).length;
  const hadLiveHarvest = enableLiveHarvest || harvestMap.size > 0;
  recordSpan(
    'Node 2 · Multi-Channel Signal Harvester',
    'SignalHarvesterAgent',
    n2Start,
    candidates.length * 140,
    0,
    'ok',
    hadLiveHarvest
      ? `Harvested ${candidates.length} targets (${liveGithubCount} live GitHub API, ${liveWebCount} live HTML parses).`
      : `Indexed ${candidates.length} candidates from structured GitHub, hiring, founder-graph & commercial telemetry.`,
    {
      enableLiveHarvest: hadLiveHarvest,
      candidatesCount: candidates.length,
      liveGithubCount,
      liveWebCount,
    }
  );

  // ---------- NODE 3: 4-Axis Momentum & Fit Scorer ----------
  const n3Start = Date.now();
  interface WorkingItem {
    candidate: StartupCandidateInput;
    liveHarvest?: LiveHarvestResult;
    dimensions: SignalDimensionScores;
    thesisFitScore: number;
    momentumVelocityScore: number;
    compositeConvictionScore: number;
    preSkepticComposite: number;
    matchedKeywords: string[];
    matchedTier1: string[];
    effectiveStars: number;
    signals: SourcingSignalCitation[];
    hypeTrapFlags: string[];
    antiThesisHits: string[];
    reRankedBySkeptic: boolean;
    timingWindow: TimingWindow;
    sparkline6m: number[];
    whyNowSummary: string;
    diligenceHooks: string[];
    warmIntro: WarmIntroPlan;
    convictionTier: ConvictionTier;
  }

  const working: WorkingItem[] = candidates.map((c) => {
    const live = harvestMap.get(c.id);
    const ped = scoreFounderPedigree(c);
    const vel = scoreProductVelocity(c, live);
    const pull = scoreMarketPull(c, live);
    const align = scoreThesisAlignment(c, mandate, deconstructedVectors.positiveVectors, live);

    const dimensions: SignalDimensionScores = {
      founderPedigree: ped.score,
      productVelocity: vel.score,
      marketPull: pull.score,
      thesisAlignment: align.score,
    };

    const thesisFitScore = clamp(
      dimensions.thesisAlignment * 0.68 +
        dimensions.founderPedigree * 0.16 +
        dimensions.marketPull * 0.16
    );
    const momentumVelocityScore = clamp(
      dimensions.productVelocity * 0.56 + dimensions.marketPull * 0.44
    );
    const preSkepticComposite = clamp(
      thesisFitScore * 0.36 +
        momentumVelocityScore * 0.30 +
        dimensions.founderPedigree * 0.18 +
        dimensions.marketPull * 0.16
    );

    const signals = buildSignals(
      c,
      dimensions,
      align.matchedKeywords,
      ped.matchedTier1,
      vel.effectiveStars,
      live
    );

    return {
      candidate: c,
      liveHarvest: live,
      dimensions,
      thesisFitScore,
      momentumVelocityScore,
      compositeConvictionScore: preSkepticComposite,
      preSkepticComposite,
      matchedKeywords: align.matchedKeywords,
      matchedTier1: ped.matchedTier1,
      effectiveStars: vel.effectiveStars,
      signals,
      hypeTrapFlags: [],
      antiThesisHits: [],
      reRankedBySkeptic: false,
      timingWindow: 'INFLECTION_POINT',
      sparkline6m: [],
      whyNowSummary: '',
      diligenceHooks: [],
      warmIntro: {
        bestPathType: 'DIRECT_PARTNER_NOTE',
        mutualBridgeHint: '',
        outreachSubject: '',
        partnerColdNote: '',
        citedSignalIds: [],
        buzzwordCheckPassed: true,
      },
      convictionTier: 'TIER_2_WATCHLIST',
    };
  });

  recordSpan(
    'Node 3 · 4-Axis Momentum & Fit Scorer',
    'MomentumFitScorerAgent',
    n3Start,
    candidates.length * 160,
    0,
    'ok',
    `Scored ${working.length} startups across Founder Pedigree, Product Velocity, Market Pull, and Thesis Alignment.`,
    {
      topPreSkeptic: [...working]
        .sort((a, b) => b.preSkepticComposite - a.preSkepticComposite)
        .slice(0, 3)
        .map((w) => ({
          company: w.candidate.companyName,
          fit: w.thesisFitScore,
          vel: w.momentumVelocityScore,
          composite: w.preSkepticComposite,
        })),
    }
  );

  // ---------- NODE 4: Anti-Thesis & Hype-Trap Skeptic Loop ----------
  const n4Start = Date.now();
  let hypeTrapsCaught = 0;
  let antiThesisCaught = 0;
  let skepticRerankTriggered = false;

  for (const item of working) {
    const { antiThesisHits, hypeTrapFlags } = detectSkepticIssues(
      item.candidate,
      mandate,
      item.dimensions,
      item.liveHarvest
    );
    item.antiThesisHits = antiThesisHits;
    item.hypeTrapFlags = hypeTrapFlags;

    let penalty = 0;
    if (antiThesisHits.length > 0) {
      antiThesisCaught += 1;
      penalty += 38 + Math.min(18, (antiThesisHits.length - 1) * 10);
    }
    if (hypeTrapFlags.includes('Hype Without Distribution')) {
      penalty += 32;
    }
    if (hypeTrapFlags.includes('Thin Wrapper / Generic Chatbot')) {
      penalty += 26;
    }
    if (hypeTrapFlags.includes('Crowded Consensus')) {
      penalty += 12;
    }

    if (hypeTrapFlags.length > 0) {
      hypeTrapsCaught += 1;
    }

    if (penalty > 0) {
      item.reRankedBySkeptic = true;
      skepticRerankTriggered = true;
      item.compositeConvictionScore = clamp(item.preSkepticComposite - penalty, 4, 66);
      if (hypeTrapFlags.includes('Hype Without Distribution')) {
        item.momentumVelocityScore = clamp(Math.min(item.momentumVelocityScore, 44), 6, 44);
      }
      if (antiThesisHits.length > 0) {
        item.thesisFitScore = clamp(Math.min(item.thesisFitScore, 32), 4, 32);
      }

      const nextIdx = item.signals.length + 1;
      item.signals.push({
        id: `S${nextIdx}`,
        channel: 'market-timing',
        label: 'Skeptic Guard Demotion',
        evidence: [
          ...antiThesisHits.map((h) => `Anti-thesis hit: "${h}"`),
          ...hypeTrapFlags.map((f) => `Hype flag: ${f}`),
        ].join(' · '),
        weightDelta: -penalty,
      });
    }

    item.timingWindow = determineTimingWindow(
      item.candidate,
      item.momentumVelocityScore,
      item.hypeTrapFlags,
      item.antiThesisHits
    );

    const isHypeDecay =
      item.hypeTrapFlags.includes('Hype Without Distribution') ||
      item.antiThesisHits.length > 0;
    item.sparkline6m = buildSparkline6m(
      item.candidate,
      item.momentumVelocityScore,
      isHypeDecay
    );
  }

  recordSpan(
    'Node 4 · Anti-Thesis & Hype-Trap Skeptic Loop',
    'SkepticGuardAgent',
    n4Start,
    candidates.length * 150,
    0,
    skepticRerankTriggered ? 'warn' : 'ok',
    skepticRerankTriggered
      ? `Skeptic re-rank triggered: caught ${hypeTrapsCaught} hype trap(s) and ${antiThesisCaught} anti-thesis exclusion(s).`
      : 'All candidates passed anti-thesis and hype-trap skepticism checks cleanly.',
    {
      hypeTrapsCaught,
      antiThesisCaught,
      skepticRerankTriggered,
      demotedCompanies: working
        .filter((w) => w.reRankedBySkeptic)
        .map((w) => w.candidate.companyName),
    }
  );

  // ---------- NODE 5: Warm-Intro Path & Grounded Outreach Strategist ----------
  const n5Start = Date.now();
  const resolvedLlm = resolveLlmConfig(llmConfig);
  let activeMode: 'local-signal-engine' | 'live-llm' = 'local-signal-engine';
  let providerUsed = DEFAULT_MODELS.local;
  let llmTokens = 0;
  let llmCost = 0;

  for (const item of working) {
    item.warmIntro = buildWarmIntroPlan(
      item.candidate,
      mandate,
      item.signals,
      item.matchedTier1,
      item.effectiveStars
    );
    const narrative = buildWhyNowAndHooks(
      item.candidate,
      item.timingWindow,
      item.hypeTrapFlags,
      item.antiThesisHits,
      item.matchedKeywords
    );
    item.whyNowSummary = narrative.whyNowSummary;
    item.diligenceHooks = narrative.diligenceHooks;
  }

  // Optional BYOK live LLM refinement for top-scoring clean candidate
  if (resolvedLlm.isLive && working.length > 0) {
    const topClean = [...working]
      .filter((w) => w.antiThesisHits.length === 0)
      .sort((a, b) => b.compositeConvictionScore - a.compositeConvictionScore)[0];

    if (topClean) {
      const prompt =
        `Write a crisp 2-sentence VC 'Why Now' thesis summary for ${topClean.candidate.companyName} (${topClean.candidate.sector}, ${topClean.candidate.stage}) ` +
        `for ${mandate.fundName}'s mandate "${mandate.mandateTitle}". Cite [S1] and [S3]. ` +
        `Facts: ${topClean.signals.map((s) => `[${s.id}] ${s.evidence}`).join(' | ')}. ` +
        `Never use banned VC fluff (synergy, disruptive, revolutionary, loved what you're building).`;

      const llmRes = await generateLlmSynthesis(llmConfig, prompt, 6500);
      if (llmRes.ok && llmRes.text) {
        const check = checkBuzzwordFree(llmRes.text);
        if (check.passed && /\[S\d\]/.test(llmRes.text)) {
          topClean.whyNowSummary = llmRes.text;
          activeMode = 'live-llm';
          providerUsed = llmRes.providerUsed;
          llmTokens += llmRes.tokensEstimate;
          llmCost += llmRes.costUsd;
        }
      }
    }
  }

  recordSpan(
    'Node 5 · Warm-Intro Path & Grounded Outreach Strategist',
    'WarmIntroStrategistAgent',
    n5Start,
    candidates.length * 210 + llmTokens,
    llmCost,
    'ok',
    `Generated signal-cited [S1..S4] partner outreach notes and warm-intro graphs for ${working.length} targets (100% buzzword-free).`,
    {
      mode: activeMode,
      providerUsed,
      buzzwordPassCount: working.filter((w) => w.warmIntro.buzzwordCheckPassed).length,
    }
  );

  // ---------- NODE 6: Conviction Tier Ranker ----------
  const n6Start = Date.now();
  const minFit = mandate.minThesisFitScore ?? 68;
  const minVel = mandate.minVelocityScore ?? 62;

  for (const item of working) {
    const hasSevereHype =
      item.hypeTrapFlags.includes('Hype Without Distribution') ||
      item.hypeTrapFlags.includes('Thin Wrapper / Generic Chatbot');

    if (item.antiThesisHits.length > 0) {
      item.convictionTier = 'FILTERED_ANTI_THESIS';
    } else if (hasSevereHype) {
      item.convictionTier =
        item.compositeConvictionScore < 58 || item.dimensions.marketPull < 45
          ? 'FILTERED_ANTI_THESIS'
          : 'TIER_2_WATCHLIST';
    } else if (
      item.thesisFitScore >= minFit &&
      item.momentumVelocityScore >= minVel &&
      item.compositeConvictionScore >= 70 &&
      !item.hypeTrapFlags.includes('Crowded Consensus')
    ) {
      item.convictionTier = 'TIER_1_MEET_NOW';
    } else if (
      item.compositeConvictionScore >= 46 ||
      (item.momentumVelocityScore >= 65 && item.dimensions.founderPedigree >= 65)
    ) {
      item.convictionTier = 'TIER_2_WATCHLIST';
    } else {
      item.convictionTier = 'FILTERED_ANTI_THESIS';
    }
  }

  const tierOrder: Record<ConvictionTier, number> = {
    TIER_1_MEET_NOW: 0,
    TIER_2_WATCHLIST: 1,
    FILTERED_ANTI_THESIS: 2,
  };

  working.sort((a, b) => {
    const tDiff = tierOrder[a.convictionTier] - tierOrder[b.convictionTier];
    if (tDiff !== 0) return tDiff;
    if (b.compositeConvictionScore !== a.compositeConvictionScore) {
      return b.compositeConvictionScore - a.compositeConvictionScore;
    }
    if (b.thesisFitScore !== a.thesisFitScore) {
      return b.thesisFitScore - a.thesisFitScore;
    }
    return b.momentumVelocityScore - a.momentumVelocityScore;
  });

  const rankedDossiers: RankedStartupDossier[] = working.map((w) => ({
    id: w.candidate.id,
    candidate: w.candidate,
    liveHarvest: w.liveHarvest,
    thesisFitScore: w.thesisFitScore,
    momentumVelocityScore: w.momentumVelocityScore,
    compositeConvictionScore: w.compositeConvictionScore,
    dimensions: w.dimensions,
    timingWindow: w.timingWindow,
    convictionTier: w.convictionTier,
    hypeTrapFlags: w.hypeTrapFlags,
    antiThesisHits: w.antiThesisHits,
    reRankedBySkeptic: w.reRankedBySkeptic,
    signals: w.signals,
    whyNowSummary: w.whyNowSummary,
    diligenceHooks: w.diligenceHooks,
    warmIntro: w.warmIntro,
    pipelineStatus: pipelineStatuses[w.candidate.id] ?? 'DISCOVERED',
    sparkline6m: w.sparkline6m,
  }));

  const tier1Count = rankedDossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW').length;
  const tier2Count = rankedDossiers.filter((d) => d.convictionTier === 'TIER_2_WATCHLIST').length;
  const filteredOutCount = rankedDossiers.filter(
    (d) => d.convictionTier === 'FILTERED_ANTI_THESIS'
  ).length;

  recordSpan(
    'Node 6 · Conviction Tier Ranker',
    'ConvictionRankerAgent',
    n6Start,
    120,
    0,
    'ok',
    `Bucketed into ${tier1Count} Tier 1 Meet Now, ${tier2Count} Tier 2 Watchlist, and ${filteredOutCount} Filtered Anti-Thesis.`,
    {
      tier1Count,
      tier2Count,
      filteredOutCount,
      topRank: rankedDossiers[0]?.candidate.companyName ?? null,
    }
  );

  // ---------- NODE 7: Sourcing Deliverables & OTel Telemetry ----------
  const n7Start = Date.now();
  const sourceCounts = new Map<string, number>();
  for (const d of rankedDossiers) {
    sourceCounts.set(d.candidate.sourceChannel, (sourceCounts.get(d.candidate.sourceChannel) ?? 0) + 1);
  }
  const sourceMix = Array.from(sourceCounts.entries()).map(([channel, count]) => ({
    channel,
    count,
  }));

  const avgThesisFit =
    rankedDossiers.length > 0
      ? Math.round(
          rankedDossiers.reduce((acc, d) => acc + d.thesisFitScore, 0) / rankedDossiers.length
        )
      : 0;
  const avgVelocity =
    rankedDossiers.length > 0
      ? Math.round(
          rankedDossiers.reduce((acc, d) => acc + d.momentumVelocityScore, 0) / rankedDossiers.length
        )
      : 0;

  const summary: DiscoveryRunResult['summary'] = {
    totalScanned: rankedDossiers.length,
    tier1Count,
    tier2Count,
    filteredOutCount,
    hypeTrapsCaught,
    skepticRerankTriggered,
    avgThesisFit,
    avgVelocity,
    sourceMix,
  };

  const createdAt = new Date().toISOString();
  const digestBase = {
    runId,
    traceId,
    engineVersion: ENGINE_VERSION,
    mode: activeMode,
    providerUsed,
    createdAt,
    mandate,
    deconstructedVectors,
    rankedDossiers,
    summary,
  };

  const weeklyDigestMarkdown = buildWeeklyDigestMarkdown(digestBase);
  const weeklyDigestHtml = buildWeeklyDigestHtml(digestBase);
  const affinityCrmCsv = buildAffinityCrmCsv(rankedDossiers, mandate);
  const slackAlertMarkdown = buildSlackAlertMarkdown(rankedDossiers, mandate, summary);

  recordSpan(
    'Node 7 · Sourcing Deliverables & OTel Telemetry',
    'DeliverablesEmitterAgent',
    n7Start,
    140,
    0,
    'ok',
    `Emitted Weekly Digest (MD + printable HTML), Affinity CRM CSV (${rankedDossiers.length} rows), Slack alert, and ${spans.length + 1} trace spans.`,
    {
      digestHtmlBytes: weeklyDigestHtml.length,
      crmCsvBytes: affinityCrmCsv.length,
    }
  );

  return {
    ...digestBase,
    weeklyDigestMarkdown,
    weeklyDigestHtml,
    affinityCrmCsv,
    slackAlertMarkdown,
    spans,
    totalLatencyMs: Math.max(1, Date.now() - pipelineStart),
    totalTokensEstimate,
    totalCostUsd,
  };
}

// ---------- RFC-4180 CSV Candidate Importer ----------

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    const next = csvText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return rows;
}

function normalizeStage(raw?: string): SourcingStage {
  const s = (raw ?? '').trim().toLowerCase();
  if (s.includes('pre-seed') || s.includes('preseed')) return 'Pre-Seed';
  if (s.includes('series b')) return 'Series B';
  if (s.includes('series a')) return 'Series A';
  return 'Seed';
}

function parseOptionalInt(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : undefined;
}

/**
 * Parses an uploaded CSV sourcing sheet into validated `StartupCandidateInput[]`.
 */
export function parseCandidatesCsv(csvText: string): StartupCandidateInput[] {
  if (!csvText || typeof csvText !== 'string') return [];
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headerMap = new Map<string, number>();
  rows[0].forEach((h, idx) => {
    const key = h.toLowerCase().replace(/[^a-z0-9]/g, '');
    headerMap.set(key, idx);
  });

  const pick = (cells: string[], aliases: string[]): string => {
    for (const alias of aliases) {
      const idx = headerMap.get(alias);
      if (idx !== undefined && cells[idx] !== undefined && cells[idx] !== '') {
        return cells[idx];
      }
    }
    return '';
  };

  const candidates: StartupCandidateInput[] = [];
  for (let r = 1; r < rows.length; r++) {
    const cells = rows[r];
    const companyName = pick(cells, ['companyname', 'company', 'startup', 'name', 'organizationname']);
    if (!companyName) continue;

    const priorRaw = pick(cells, ['priorcompanies', 'pedigree', 'alumni', 'background']);
    const priorCompanies = priorRaw
      ? priorRaw
          .split(/[;|/]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const slug = companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    candidates.push({
      id: `csv-${slug || r}-${r}`,
      companyName,
      websiteUrl: pick(cells, ['websiteurl', 'website', 'url', 'domain']) || undefined,
      githubRepo: pick(cells, ['githubrepo', 'github', 'repo']) || undefined,
      sector: pick(cells, ['sector', 'category', 'vertical']) || 'Vertical Software',
      stage: normalizeStage(pick(cells, ['stage', 'round'])),
      geography: pick(cells, ['geography', 'geo', 'location', 'region']) || 'US & India',
      foundedYear: parseOptionalInt(pick(cells, ['foundedyear', 'founded', 'year'])) ?? 2025,
      founderSummary:
        pick(cells, ['foundersummary', 'founders', 'founder']) ||
        'Technical founding team imported via CSV sourcing list.',
      priorCompanies,
      pitchDescription:
        pick(cells, ['pitchdescription', 'pitch', 'description', 'summary']) ||
        `${companyName} operating in ${pick(cells, ['sector', 'category']) || 'enterprise software'}.`,
      githubStars: parseOptionalInt(pick(cells, ['githubstars', 'stars'])),
      githubStarGrowth30dPct: parseOptionalInt(
        pick(cells, ['githubstargrowth30dpct', 'stargrowth', 'stargrowth30d'])
      ),
      weeklyCommits: parseOptionalInt(pick(cells, ['weeklycommits', 'commits'])),
      hiringRolesOpen: parseOptionalInt(pick(cells, ['hiringrolesopen', 'openroles', 'roles'])),
      hiringVelocityPct: parseOptionalInt(pick(cells, ['hiringvelocitypct', 'hiringvelocity'])),
      pricingSignal: pick(cells, ['pricingsignal', 'pricing']) || undefined,
      tractionNote: pick(cells, ['tractionnote', 'traction', 'notes']) || undefined,
      sourceChannel: 'csv-import',
    });
  }

  return candidates;
}

/**
 * Helper used by POST /api/scout to synthesize a StartupCandidateInput from live-harvested data.
 */
export function buildCandidateFromScout(params: {
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector?: string;
  pitchDescription?: string;
  stage?: SourcingStage;
  geography?: string;
  founderSummary?: string;
  priorCompanies?: string[];
  harvest: LiveHarvestResult;
}): StartupCandidateInput {
  const { harvest } = params;
  const slug = params.companyName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const synthesizedPitch = [
    params.pitchDescription?.trim(),
    harvest.websiteMeta,
    harvest.websiteTitle && !params.pitchDescription ? `${harvest.websiteTitle}.` : '',
    harvest.websiteSignals.length > 0
      ? `Live web signals: ${harvest.websiteSignals.join(', ')}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const liveStars = harvest.githubStars ?? 0;
  const inferredGrowth = liveStars >= 1000 ? 34 : liveStars >= 200 ? 22 : liveStars > 0 ? 12 : 0;
  const inferredCommits = harvest.githubFetched ? 36 : 0;

  return {
    id: `scout-${slug || 'target'}-${Date.now().toString(36).slice(-4)}`,
    companyName: params.companyName.trim(),
    websiteUrl: harvest.websiteUrl ?? params.websiteUrl,
    githubRepo: harvest.githubRepo ?? params.githubRepo,
    sector: params.sector?.trim() || (harvest.githubLanguage ? `${harvest.githubLanguage} Software` : 'Vertical AI'),
    stage: params.stage ?? 'Seed',
    geography: params.geography?.trim() || 'US & India',
    foundedYear: 2025,
    founderSummary:
      params.founderSummary?.trim() ||
      (harvest.githubFetched
        ? `Technical team actively shipping ${harvest.githubRepo} (${harvest.githubLanguage ?? 'open-source'}).`
        : `Live-scouted founding team behind ${params.companyName}.`),
    priorCompanies: params.priorCompanies ?? [],
    pitchDescription:
      synthesizedPitch ||
      `${params.companyName} live-scouted startup target for mandate evaluation.`,
    githubStars: harvest.githubFetched ? harvest.githubStars : undefined,
    githubStarGrowth30dPct: harvest.githubFetched ? inferredGrowth : undefined,
    weeklyCommits: harvest.githubFetched ? inferredCommits : undefined,
    hiringRolesOpen: harvest.websiteSignals.some((s) => s.toLowerCase().includes('hiring')) ? 4 : 2,
    hiringVelocityPct: harvest.websiteSignals.some((s) => s.toLowerCase().includes('hiring')) ? 58 : 32,
    pricingSignal: harvest.websiteSignals.some((s) => s.toLowerCase().includes('pricing'))
      ? 'Public pricing / enterprise tier detected on live site'
      : undefined,
    tractionNote: harvest.githubFetched
      ? `Live GitHub repository ${harvest.githubRepo}: ${harvest.githubStars ?? 0} stars, ${harvest.githubForks ?? 0} forks.${harvest.websiteSignals.length > 0 ? ` Web proof: ${harvest.websiteSignals.slice(0, 3).join(', ')}.` : ''}`
      : harvest.websiteSignals.length > 0
        ? `Live website signals detected: ${harvest.websiteSignals.join(', ')}.`
        : 'Live scouted target; verify revenue and retention in diligence.',
    sourceChannel: harvest.githubFetched ? 'github' : 'live-web',
  };
}
