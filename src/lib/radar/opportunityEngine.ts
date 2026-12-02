// ThesisRadar — Multidimensional Opportunity Scoring, Pre-Consensus Market Map,
// Sparse-Data Stealth Fairness, Stale Momentum Decay & Portfolio Conflict/Synergy Engine

import crypto from 'node:crypto';
import type { EvidenceRecord, RequestPrincipal } from '../platform/types';
import { canonicalizeStartupIdentity } from './sourceAdapters';
import type { CompiledThesisRuleset } from './thesisStudio';
import type { SourcingMandate, SourcingStage, StartupCandidateInput } from './types';

export type EvidenceSufficiency = 'sparse' | 'moderate' | 'comprehensive';

export type DiscoveryLane = 'mandate_match' | 'contrarian_outlier' | 'filtered';

export type PortfolioOverlapRelation =
  | 'direct_conflict'
  | 'concentration_risk'
  | 'complementary_synergy'
  | 'none';

export interface OpportunityWeights {
  founderStrength: number;
  thesisAlignment: number;
  technicalDepth: number;
  commercialMomentum: number;
}

export interface WeightProfilePreset {
  id: string;
  label: string;
  description: string;
  weights: OpportunityWeights;
}

export const DEFAULT_WEIGHT_PROFILES: WeightProfilePreset[] = [
  {
    id: 'balanced',
    label: 'Balanced Institutional',
    description: 'Balanced weighting across thesis fit, founder depth, technical shipping, and commercial pull.',
    weights: {
      founderStrength: 0.28,
      thesisAlignment: 0.30,
      technicalDepth: 0.22,
      commercialMomentum: 0.20,
    },
  },
  {
    id: 'founder_first',
    label: 'Pre-Seed Founder-First',
    description: 'Heavily weights technical/operator pedigree and architecture depth for stealth pre-traction teams.',
    weights: {
      founderStrength: 0.48,
      thesisAlignment: 0.22,
      technicalDepth: 0.22,
      commercialMomentum: 0.08,
    },
  },
  {
    id: 'traction_first',
    label: 'Commercial Traction-First',
    description: 'Prioritizes verified enterprise pilots, ARR/GMV velocity, and NRR over early stealth signals.',
    weights: {
      founderStrength: 0.16,
      thesisAlignment: 0.22,
      technicalDepth: 0.14,
      commercialMomentum: 0.48,
    },
  },
  {
    id: 'thesis_strict',
    label: 'Strict Mandate Discipline',
    description: 'Enforces tight sector/business-model/stage mandate alignment.',
    weights: {
      founderStrength: 0.16,
      thesisAlignment: 0.52,
      technicalDepth: 0.16,
      commercialMomentum: 0.16,
    },
  },
];

export interface OpportunityCandidateInput extends StartupCandidateInput {
  lastSignalObservedAt?: string; // ISO timestamp for stale momentum decay (>90d)
  observedGithubStars?: number; // Live verified stars (for contradiction checks against pitch claims)
  observedWeeklyCommits?: number;
  evidenceRecords?: EvidenceRecord[];
  isStealth?: boolean;
  knownUnknowns?: string[];
}

export interface StartupContradiction {
  code:
    | 'claimed_vs_observed_stars'
    | 'revenue_vs_prerevenue_conflict'
    | 'stealth_vs_viral_hype_conflict'
    | 'stage_traction_mismatch'
    | 'evidence_ledger_contradiction';
  severity: 'high' | 'medium';
  description: string;
}

export interface ManualScoreOverride {
  id: string;
  startupId: string;
  companyName: string;
  previousQualityScore: number;
  overriddenQualityScore: number;
  reason: string;
  actorEmail: string;
  actorRole: string;
  createdAt: string;
  active: boolean;
}

export interface PortfolioCompanyRecord {
  id: string;
  orgId?: string;
  companyName: string;
  canonicalKey: string;
  sector: string;
  subSector?: string;
  geography: string;
  stage: SourcingStage;
  description: string;
  keywords: string[];
  restrictedRoomId?: string;
  importedAt: string;
  importedBy: string;
}

export interface PortfolioOverlapFinding {
  startupId: string;
  companyName: string;
  relation: PortfolioOverlapRelation;
  severity: 'high' | 'medium' | 'positive' | 'none';
  matchedPortfolioCompanies: Array<{
    portfolioCompanyId: string;
    portfolioCompanyName: string;
    relation: PortfolioOverlapRelation;
    overlapScore: number; // 0-100
    sharedConcepts: string[];
    explanation: string;
  }>;
  summary: string;
  restrictedEntriesSkipped: number;
}

export interface OpportunityDimensionBreakdown {
  founderStrength: number; // 0-100
  thesisAlignment: number; // 0-100
  technicalDepth: number | null; // null when unobserved in stealth (so it doesn't drag quality down!)
  commercialMomentum: number | null; // null when unobserved in stealth
  rawMomentumBeforeDecay: number | null;
}

export interface EvaluatedOpportunity {
  startupId: string;
  canonicalKey: string;
  companyName: string;
  sector: string;
  stage: SourcingStage;
  geography: string;
  /** Fundamental attractiveness of the startup based on available signals (0-100) */
  modelOpportunityQuality: number;
  /** Effective quality score after any audited partner override */
  opportunityQuality: number;
  /** Epistemic confidence in our research coverage & verification depth (0-100) */
  researchConfidence: number;
  evidenceSufficiency: EvidenceSufficiency;
  sparseDataStealthProtected: boolean;
  dimensions: OpportunityDimensionBreakdown;
  lane: DiscoveryLane;
  contrarianRationale?: string;
  staleMomentumWarning: boolean;
  signalAgeDays: number | null;
  momentumDecayPct: number;
  hypeTrapFlags: string[];
  antiThesisHits: string[];
  contradictions: StartupContradiction[];
  knownUnknowns: string[];
  researchPriorities: string[];
  activeOverride?: ManualScoreOverride;
  portfolioOverlap?: PortfolioOverlapFinding;
  evidenceLinks: Array<{
    id: string;
    label: string;
    classification: string;
    excerpt: string;
    sourceUrl?: string;
  }>;
}

export interface WeightSensitivityRow {
  startupId: string;
  companyName: string;
  baseRank: number;
  baseQuality: number;
  profileResults: Array<{
    profileId: string;
    profileLabel: string;
    rank: number;
    quality: number;
    rankDelta: number; // positive = moved up in rank
    scoreDelta: number;
  }>;
  maxRankSwing: number;
  rankStabilityScore: number; // 0-100
}

export interface EmergingCategoryCluster {
  clusterId: string;
  clusterName: string;
  maturity: 'pre_consensus' | 'inflection' | 'crowded';
  startupCount: number;
  avgQuality: number;
  avgConfidence: number;
  preConsensusRatioPct: number;
  startups: Array<{
    startupId: string;
    companyName: string;
    opportunityQuality: number;
    researchConfidence: number;
    lane: DiscoveryLane;
  }>;
}

export interface MarketMapAndLanesResult {
  clusters: EmergingCategoryCluster[];
  mandateMatchLane: EvaluatedOpportunity[];
  contrarianOutlierLane: EvaluatedOpportunity[];
  filteredLane: EvaluatedOpportunity[];
}

function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function normalizeWeights(w: Partial<OpportunityWeights>): OpportunityWeights {
  const f = Math.max(0, Number(w.founderStrength ?? 0.28));
  const t = Math.max(0, Number(w.thesisAlignment ?? 0.30));
  const d = Math.max(0, Number(w.technicalDepth ?? 0.22));
  const c = Math.max(0, Number(w.commercialMomentum ?? 0.20));
  const sum = f + t + d + c;
  if (sum <= 0) {
    return { ...DEFAULT_WEIGHT_PROFILES[0].weights };
  }
  return {
    founderStrength: f / sum,
    thesisAlignment: t / sum,
    technicalDepth: d / sum,
    commercialMomentum: c / sum,
  };
}

const TIER1_PEDIGREE = [
  'stripe',
  'deepmind',
  'openai',
  'anthropic',
  'cloudflare',
  'google',
  'datadog',
  'snowflake',
  'databricks',
  'vercel',
  'linear',
  'figma',
  'twilio',
  'epic systems',
  'palantir',
  'nvidia',
  'razorpay',
  'zerodha',
  'zepto',
  'blinkit',
  'swiggy',
  'hul',
  'unilever',
  'nestle',
  'itc',
  'meta',
  'aws',
  'microsoft',
  'uber',
  'airbnb',
  'ramp',
  'rippling',
];

const ELITE_ACADEMIC = [
  'stanford',
  'mit',
  'cmu',
  'berkeley',
  'harvard',
  'oxford',
  'caltech',
  'eth zurich',
  'iit',
  'iim',
  'iisc',
  'waterloo',
];

const SENIOR_FOUNDER_ROLE =
  /\b(staff|principal|distinguished|director|vp|head of|tech lead|founding engineer|research scientist|research engineer|architect|repeat founder|2x founder|exited founder|cto|phd|professor)\b/i;

const LOW_CRED_FOUNDER =
  /\b(anonymous|discord moderator|influencer|growth agency|tiktok marketer|meme|unverified promoter|affiliate marketer)\b/i;

const ANTI_THESIS_MAP: Record<string, string[]> = {
  'crypto token': ['crypto token', 'token presale', 'memecoin', 'defi token', 'ico', 'tokenomics', 'web3 token'],
  'generic chatbot wrapper': ['generic chatbot wrapper', 'chatbot wrapper', 'chatgpt wrapper', 'gpt wrapper', 'thin wrapper', 'reskinned chatgpt', 'ui over openai'],
  'prompt marketplace': ['prompt marketplace', 'prompt pack', 'prompt store'],
  'ai headshot': ['ai headshot', 'ai avatar', 'headshot generator'],
  'no-code agency': ['no-code agency', 'nocode agency', 'automation agency', 'dev shop', 'consulting shop'],
  'dropshipping': ['dropshipping', 'dropship'],
  'white-label': ['white-label', 'white label', 'whitelabel'],
  'paid-ads-only': ['paid-ads-only', 'meta ads only', 'instagram ads only'],
  'gambling': ['gambling', 'casino', 'betting', 'sportsbook'],
};

const STAGE_INDEX: Record<SourcingStage, number> = {
  'Pre-Seed': 0,
  Seed: 1,
  'Series A': 2,
  'Series B': 3,
};

/**
 * Computes stale momentum decay cleanly when the latest momentum signal is >90 days old.
 */
export function computeStaleMomentumDecay(
  lastSignalObservedAt?: string,
  nowMs: number = Date.now()
): {
  ageDays: number | null;
  decayFactor: number;
  decayPct: number;
  staleWarning: boolean;
} {
  if (!lastSignalObservedAt) {
    return { ageDays: null, decayFactor: 1, decayPct: 0, staleWarning: false };
  }
  const ts = Date.parse(lastSignalObservedAt);
  if (!Number.isFinite(ts)) {
    return { ageDays: null, decayFactor: 1, decayPct: 0, staleWarning: false };
  }
  const ageDays = Math.max(0, Math.round((nowMs - ts) / 86_400_000));
  if (ageDays <= 30) {
    return { ageDays, decayFactor: 1, decayPct: 0, staleWarning: false };
  }
  if (ageDays <= 90) {
    const frac = (ageDays - 30) / 60; // 0..1
    const factor = Number((1 - frac * 0.14).toFixed(3)); // 1.0 -> 0.86
    return {
      ageDays,
      decayFactor: factor,
      decayPct: Math.round((1 - factor) * 100),
      staleWarning: false,
    };
  }
  // Beyond 90 days: clean exponential decay toward floor 0.30 + explicit stale warning
  const excessDays = ageDays - 90;
  const factor = Number(Math.max(0.30, 0.72 * Math.exp(-excessDays / 160)).toFixed(3));
  return {
    ageDays,
    decayFactor: factor,
    decayPct: Math.round((1 - factor) * 100),
    staleWarning: true,
  };
}

/**
 * Detects internal & cross-source contradictory startup information.
 */
export function detectStartupContradictions(
  c: OpportunityCandidateInput
): StartupContradiction[] {
  const contradictions: StartupContradiction[] = [];
  const pitch = `${c.pitchDescription} ${c.founderSummary}`.toLowerCase();
  const traction = `${c.tractionNote ?? ''} ${c.pricingSignal ?? ''}`.toLowerCase();
  const combined = `${pitch} ${traction}`;

  // 1. Claimed high GitHub stars in pitch vs observed low live GitHub stars
  const claimedStarsMatch = /(\d{1,3}(?:,\d{3})+|\d+\s*k)\+?\s*(?:github\s+)?stars/i.exec(pitch);
  const actualStars = c.observedGithubStars ?? c.githubStars;
  if (claimedStarsMatch && typeof actualStars === 'number') {
    const rawStr = claimedStarsMatch[1].toLowerCase().replace(/,/g, '').trim();
    const claimedStars = rawStr.endsWith('k')
      ? parseFloat(rawStr) * 1000
      : parseFloat(rawStr);
    if (Number.isFinite(claimedStars) && claimedStars >= 1000 && actualStars < claimedStars * 0.25) {
      contradictions.push({
        code: 'claimed_vs_observed_stars',
        severity: 'high',
        description: `Pitch claims ~${claimedStars.toLocaleString('en-US')} GitHub stars, but observed repository telemetry shows only ${actualStars.toLocaleString('en-US')} stars.`,
      });
    }
  }

  // 2. Claimed revenue / paying enterprise scale vs pre-revenue / zero paying customers
  const claimsRevenue =
    /(\$\s*[1-9]\d*(?:\.\d+)?\s*m\s*arr|\$\s*[5-9]\d{2}k\s*arr|\b\d{2,}\+?\s*(?:paying\s+)?enterprise\s+customers\b|\bprofitable\b)/i.test(
      pitch
    );
  const admitsPreRevenue =
    /\b(pre[- ]revenue|zero\s+paying|0\s+paying|no\s+paying\s+customers|waitlist\s+only|whitepaper[- ]only|no\s+revenue|zero\s+enterprise\s+retention)\b/i.test(
      traction
    );
  if (claimsRevenue && admitsPreRevenue) {
    contradictions.push({
      code: 'revenue_vs_prerevenue_conflict',
      severity: 'high',
      description:
        'Contradictory commercial traction: pitch asserts material ARR/enterprise customer base while traction telemetry indicates pre-revenue or zero paying customers.',
    });
  }

  // 3. Stealth / zero-PR claim vs viral social/ProductHunt press blitz
  const claimsStealth = /\b(strict\s+stealth|zero\s+pr|no\s+public\s+launch|unannounced\s+stealth)\b/i.test(
    combined
  );
  const showsViralBlitz =
    /\b(viral\s+producthunt|500%\s*twitter\s+hype|press\s+blitz|viral\s+tiktok|50k\s*waitlist)\b/i.test(
      combined
    );
  if (claimsStealth && showsViralBlitz) {
    contradictions.push({
      code: 'stealth_vs_viral_hype_conflict',
      severity: 'medium',
      description:
        'Positioning contradiction: startup claims stealth/zero-PR posture while simultaneously showing viral consumer hype/press blitz signals.',
    });
  }

  // 4. Stage vs traction contradiction (e.g., Pre-Seed claiming $10M+ ARR or Series B with waitlist-only)
  const hugeArrMatch = /\$\s*(\d+(?:\.\d+)?)\s*m\s*arr/i.exec(combined);
  if (c.stage === 'Pre-Seed' && hugeArrMatch && Number(hugeArrMatch[1]) >= 10) {
    contradictions.push({
      code: 'stage_traction_mismatch',
      severity: 'medium',
      description: `Stage/traction mismatch: labeled Pre-Seed while claiming $${hugeArrMatch[1]}M ARR — verify round label or audited revenue.`,
    });
  }
  if (c.stage === 'Series B' && admitsPreRevenue) {
    contradictions.push({
      code: 'stage_traction_mismatch',
      severity: 'high',
      description: 'Stage/traction mismatch: labeled Series B while traction notes indicate pre-revenue / waitlist-only.',
    });
  }

  // 5. Explicit contradictions in linked platform EvidenceRecords
  if (c.evidenceRecords && c.evidenceRecords.some((e) => e.contradictsEvidenceIds.length > 0)) {
    const count = c.evidenceRecords.filter((e) => e.contradictsEvidenceIds.length > 0).length;
    contradictions.push({
      code: 'evidence_ledger_contradiction',
      severity: 'high',
      description: `${count} linked evidence record(s) explicitly contradict another verified claim in the provenance ledger.`,
    });
  }

  return contradictions;
}

export function evaluateOpportunity(
  c: OpportunityCandidateInput,
  mandate: SourcingMandate,
  options?: {
    weights?: Partial<OpportunityWeights>;
    compiledRules?: CompiledThesisRuleset;
    override?: ManualScoreOverride;
    nowMs?: number;
  }
): EvaluatedOpportunity {
  const nowMs = options?.nowMs ?? Date.now();
  const weights = normalizeWeights(options?.weights ?? DEFAULT_WEIGHT_PROFILES[0].weights);
  const canonicalKey = canonicalizeStartupIdentity({
    companyName: c.companyName,
    websiteUrl: c.websiteUrl,
    githubRepo: c.githubRepo,
  });

  const corpus = [
    c.companyName,
    c.sector,
    c.stage,
    c.geography,
    c.founderSummary,
    c.priorCompanies.join(' '),
    c.pitchDescription,
    c.pricingSignal ?? '',
    c.tractionNote ?? '',
  ]
    .join(' ')
    .toLowerCase();

  // ---- 1. Founder Strength (0-100) ----
  const founderText = `${c.founderSummary} ${c.priorCompanies.join(' ')}`.toLowerCase();
  const tier1Hits = TIER1_PEDIGREE.filter((co) => founderText.includes(co));
  const academicHits = ELITE_ACADEMIC.filter((inst) => founderText.includes(inst));
  let founderStrength = 42;
  founderStrength += Math.min(34, tier1Hits.length * 18);
  founderStrength += Math.min(14, academicHits.length * 10);
  if (SENIOR_FOUNDER_ROLE.test(founderText)) founderStrength += 15;
  if (/\b(patent|nature|science|neurips|icml|published|open[- ]source author)\b/i.test(founderText)) {
    founderStrength += 10;
  }
  if (LOW_CRED_FOUNDER.test(founderText)) founderStrength -= 30;
  founderStrength = clamp(founderStrength, 8, 98);

  // ---- 2. Thesis Alignment (0-100) ----
  const mandateKeywords = Array.from(
    new Set([
      ...(mandate.positiveKeywords ?? []).map((k) => k.trim().toLowerCase()),
      ...(options?.compiledRules?.positiveSignals ?? []).map((k) => k.toLowerCase()),
      ...(options?.compiledRules?.sectors ?? []).map((s) => s.toLowerCase()),
    ])
  ).filter(Boolean);

  const kwHits = mandateKeywords.filter((k) => corpus.includes(k));
  const kwRatio = mandateKeywords.length > 0 ? Math.min(1, kwHits.length / Math.min(5, mandateKeywords.length)) : 0.45;
  const stageDiff = Math.abs((STAGE_INDEX[c.stage] ?? 1) - (STAGE_INDEX[mandate.stageFocus] ?? 1));
  const stagePts = stageDiff === 0 ? 22 : stageDiff === 1 ? 13 : 4;

  const geoFocus = mandate.geographyFocus.toLowerCase();
  const candGeo = c.geography.toLowerCase();
  let geoPts = 6;
  if (geoFocus.includes('global') || candGeo.includes('global')) {
    geoPts = 14;
  } else {
    const tokens = geoFocus.split(/[^a-z0-9]+/).filter((t) => t.length >= 2);
    const geoMatch =
      tokens.some((t) => candGeo.includes(t)) ||
      (geoFocus.includes('india') && /\b(bengaluru|bangalore|mumbai|delhi|hyderabad|pune)\b/.test(candGeo)) ||
      (geoFocus.includes('us') && /\b(sf|san francisco|nyc|new york|boston|seattle|austin|usa|delaware)\b/.test(candGeo));
    geoPts = geoMatch ? 16 : 4;
  }

  const thesisWords = `${mandate.mandateTitle} ${mandate.thesisStatement}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  const sectorMatches = thesisWords.filter((w) => `${c.sector} ${c.pitchDescription}`.toLowerCase().includes(w));
  const sectorPts = Math.min(18, sectorMatches.length * 4);
  let thesisAlignment = clamp(Math.round(kwRatio * 44) + stagePts + geoPts + sectorPts, 8, 98);

  // ---- 3. Skeptic Hype-Trap & Anti-Thesis Detection ----
  const antiThesisExclusions = Array.from(
    new Set([
      ...(mandate.antiThesisExclusions ?? []),
      ...(options?.compiledRules?.exclusions ?? []),
    ])
  );
  const antiThesisHits: string[] = [];
  const matchesTermBoundary = (haystack: string, term: string) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
  };
  for (const rawExcl of antiThesisExclusions) {
    const ex = rawExcl.trim().toLowerCase();
    if (!ex) continue;
    const aliases = ANTI_THESIS_MAP[ex] ?? [ex];
    if (aliases.some((a) => matchesTermBoundary(corpus, a))) {
      antiThesisHits.push(rawExcl.trim());
    }
  }

  const hypeTrapFlags: string[] = [];
  const hasViralBuzz =
    /\b(\d+k\s*waitlist|waitlist signups?|twitter hype|500%\s*twitter|viral producthunt|viral launch|viral tiktok|influencer|x threads?|press blitz|hype wave)\b/i.test(
      corpus
    );
  const hasWeakRetention =
    /(<[1-4]%\s*(paid\s*)?conversion|zero enterprise retention|zero paying|0 paying|no paying|high churn|whitepaper[- ]only|waitlist only|no revenue)/i.test(
      corpus
    );
  if (hasViralBuzz && hasWeakRetention) {
    hypeTrapFlags.push('Hype Without Distribution');
  }
  if (
    /\b(generic chatbot wrapper|chatbot wrapper|chatgpt wrapper|gpt wrapper|thin wrapper|prompt marketplace|ai headshot|reskinned chatgpt|ui over openai|chat-with-pdf wrapper)\b/i.test(
      corpus
    )
  ) {
    hypeTrapFlags.push('Thin Wrapper / Generic Chatbot');
  }
  if (
    /\b(crowded consensus|50\+\s*funded competitors|saturated category|me[- ]too clone|100m valuation pre-revenue)\b/i.test(
      corpus
    )
  ) {
    hypeTrapFlags.push('Crowded Consensus');
  }

  // ---- 4. Sparse-Data Stealth Detection (Key Fairness Rule!) ----
  const isExplicitStealth =
    Boolean(c.isStealth) ||
    c.sourceChannel === 'stealth-departure' ||
    /\b(stealth|pre[- ]launch|incorporated.*delaware|not yet indexed|unannounced)\b/i.test(corpus);
  const hasGithubTelemetry =
    (c.githubStars ?? 0) > 0 || (c.weeklyCommits ?? 0) > 0 || Boolean(c.githubRepo);
  const hasCommercialTelemetry =
    Boolean(c.tractionNote && !/\b(unknown|stealth|not yet|unverified|no public)\b/i.test(c.tractionNote)) ||
    Boolean(c.pricingSignal) ||
    (c.hiringRolesOpen ?? 0) > 0;

  // ---- 5. Technical & Product Depth (nullable when stealth & unobserved) ----
  const decay = computeStaleMomentumDecay(c.lastSignalObservedAt, nowMs);
  let technicalDepth: number | null = null;

  const hasTechnicalArchitectureText =
    /\b(compiler|microvm|deterministic|proprietary|protein|kernel|rust|cuda|sip trunking|ehr|hipaa|soc\s*2|sub-\d+ms|formulation|patented|algorithm|photonics|silicon)\b/i.test(
      corpus
    );

  if (hasGithubTelemetry || hasTechnicalArchitectureText || (c.hiringRolesOpen ?? 0) >= 3) {
    let tech = 42;
    const stars = c.observedGithubStars ?? c.githubStars ?? 0;
    const commits = c.observedWeeklyCommits ?? c.weeklyCommits ?? 0;
    const growth = c.githubStarGrowth30dPct ?? 0;
    if (stars >= 2000) tech += 22;
    else if (stars >= 500) tech += 16;
    else if (stars >= 100) tech += 10;

    if (commits >= 50) tech += 22;
    else if (commits >= 20) tech += 16;
    else if (commits >= 8) tech += 8;
    else if (hasGithubTelemetry && commits <= 4 && stars >= 1000) {
      // Vanity stars with dead commit cadence -> deduct!
      tech -= 16;
    }

    if (growth >= 40) tech += 12;
    else if (growth >= 15) tech += 6;

    if (hasTechnicalArchitectureText) tech += 18;
    if (hypeTrapFlags.includes('Thin Wrapper / Generic Chatbot')) tech -= 28;

    // Apply stale decay only to momentum-derived telemetry (stars/commits), keeping core IP partially intact
    if (decay.staleWarning && hasGithubTelemetry) {
      tech = Math.round(tech * (0.45 + 0.55 * decay.decayFactor));
    }
    technicalDepth = clamp(tech, 8, 98);
  }

  // ---- 6. Commercial Momentum (nullable when sparse-data stealth & no negative proof!) ----
  let rawMomentumBeforeDecay: number | null = null;
  let commercialMomentum: number | null = null;

  if (hasCommercialTelemetry || hasWeakRetention) {
    let mom = 34;
    if (/\b(\d+\s+paid|paid enterprise|enterprise pilots?|vpc rollout|paying enterprise)\b/i.test(corpus)) {
      mom += 26;
    }
    if (/(\$[\d.]+\s*[km]\s*arr|₹[\d.]+\s*cr|monthly gmv|\$\d+k\s*acv)/i.test(corpus)) {
      mom += 24;
    }
    if (/(\b1[1-9]\d%\s*nrr\b|\b[4-9]\d%\s*(90-day\s*)?repeat\b|\badopted organically\b)/i.test(corpus)) {
      mom += 20;
    }
    if ((c.hiringRolesOpen ?? 0) >= 4 || (c.hiringVelocityPct ?? 0) >= 55) {
      mom += 14;
    }
    if (hasWeakRetention) {
      mom -= 34;
    }
    rawMomentumBeforeDecay = clamp(mom, 6, 98);
    commercialMomentum = clamp(rawMomentumBeforeDecay * decay.decayFactor, 6, 98);
  }

  // ---- 7. Contradictions ----
  const contradictions = detectStartupContradictions(c);

  // ---- 8. Opportunity Quality Calculation (Explicitly Decoupled from Missing Stealth Data!) ----
  const sparseDataStealthProtected =
    isExplicitStealth &&
    antiThesisHits.length === 0 &&
    hypeTrapFlags.length === 0 &&
    contradictions.length === 0 &&
    (commercialMomentum === null || technicalDepth === null);

  let weightedSum = 0;
  let activeWeight = 0;
  weightedSum += founderStrength * weights.founderStrength;
  activeWeight += weights.founderStrength;

  weightedSum += thesisAlignment * weights.thesisAlignment;
  activeWeight += weights.thesisAlignment;

  if (technicalDepth !== null) {
    weightedSum += technicalDepth * weights.technicalDepth;
    activeWeight += weights.technicalDepth;
  }
  if (commercialMomentum !== null) {
    weightedSum += commercialMomentum * weights.commercialMomentum;
    activeWeight += weights.commercialMomentum;
  }

  let modelOpportunityQuality = clamp(activeWeight > 0 ? weightedSum / activeWeight : 50);

  // Penalize genuine negative signals (anti-thesis, hype traps, contradictions, stale decay)
  if (antiThesisHits.length > 0) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - 42, 6, 42);
    thesisAlignment = clamp(Math.min(thesisAlignment, 28), 4, 28);
  }
  if (hypeTrapFlags.includes('Hype Without Distribution')) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - 30, 8, 52);
  }
  if (hypeTrapFlags.includes('Thin Wrapper / Generic Chatbot')) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - 24, 8, 54);
  }
  if (hypeTrapFlags.includes('Crowded Consensus')) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - 10, 12, 74);
  }
  if (contradictions.some((ct) => ct.severity === 'high')) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - 14, 10, 78);
  }
  if (decay.staleWarning && commercialMomentum !== null) {
    modelOpportunityQuality = clamp(modelOpportunityQuality - Math.round(decay.decayPct * 0.25), 10, 92);
  }

  // ---- 9. Research Confidence & Evidence Sufficiency (Strictly Separate from Quality!) ----
  let confidence = 22;
  if (c.websiteUrl) confidence += 12;
  if (hasGithubTelemetry) confidence += 18;
  if (hasCommercialTelemetry) confidence += 20;
  if (c.priorCompanies.length > 0) confidence += 10;
  if ((c.hiringRolesOpen ?? 0) > 0) confidence += 8;
  if (c.evidenceRecords && c.evidenceRecords.length > 0) {
    const verifiedCount = c.evidenceRecords.filter((e) => e.classification === 'verified_fact').length;
    confidence += Math.min(18, verifiedCount * 9 + c.evidenceRecords.length * 3);
  }

  // Deductions to confidence for staleness, stealth sparsity, or contradictions
  if (isExplicitStealth && !hasCommercialTelemetry) confidence -= 10;
  if (decay.staleWarning) confidence -= 22;
  for (const ct of contradictions) {
    confidence -= ct.severity === 'high' ? 24 : 12;
  }
  const researchConfidence = clamp(confidence, 12, 98);

  const evidenceSufficiency: EvidenceSufficiency =
    researchConfidence >= 74
      ? 'comprehensive'
      : researchConfidence >= 50
        ? 'moderate'
        : 'sparse';

  // ---- 10. Known Unknowns & Research Priorities ----
  const knownUnknowns = [...(c.knownUnknowns ?? [])];
  if (!hasCommercialTelemetry) {
    knownUnknowns.push('Verified ARR, paid pilot count, and NRR are currently unobserved.');
  }
  if (!c.websiteUrl) {
    knownUnknowns.push('Public product website and pricing page are not yet indexed.');
  }
  if (!hasGithubTelemetry && /ai|infra|dev|software|voice|bio/i.test(c.sector)) {
    knownUnknowns.push('Codebase shipping cadence and technical repo activity are private/unobserved.');
  }
  if (decay.staleWarning && decay.ageDays !== null) {
    knownUnknowns.push(
      `Latest momentum telemetry is ${decay.ageDays} days old (>90d stale window); current trajectory unverified.`
    );
  }
  const dedupUnknowns = Array.from(new Set(knownUnknowns));

  const researchPriorities: string[] = [];
  if (contradictions.length > 0) {
    researchPriorities.push(
      `Resolve ${contradictions.length} detected claim contradiction(s) with primary raw telemetry before partner meeting.`
    );
  }
  if (sparseDataStealthProtected) {
    researchPriorities.push(
      'Run warm founder backchannel & direct technical deep-dive (high quality score despite sparse public footprint).'
    );
  }
  if (!hasCommercialTelemetry) {
    researchPriorities.push('Request design-partner references, pilot terms, and unit-economics breakdown.');
  }
  if (decay.staleWarning) {
    researchPriorities.push('Refresh live GitHub, hiring, and customer traction snapshots to verify momentum.');
  }
  if (researchPriorities.length === 0) {
    researchPriorities.push('Conduct customer retention backchannel and competitive moat audit.');
  }

  // ---- 11. Apply Audited Manual Override if Present ----
  const activeOverride = options?.override?.active ? options.override : undefined;
  const opportunityQuality = activeOverride
    ? clamp(activeOverride.overriddenQualityScore)
    : modelOpportunityQuality;

  // ---- 12. Lane Assignment (Mandate Match vs Contrarian Outlier vs Filtered) ----
  let lane: DiscoveryLane = 'mandate_match';
  let contrarianRationale: string | undefined;

  if (
    antiThesisHits.length > 0 ||
    hypeTrapFlags.includes('Hype Without Distribution') ||
    hypeTrapFlags.includes('Thin Wrapper / Generic Chatbot')
  ) {
    lane = 'filtered';
  } else if (
    thesisAlignment < 64 &&
    (founderStrength >= 72 ||
      (technicalDepth ?? 0) >= 74 ||
      (commercialMomentum ?? 0) >= 74 ||
      sparseDataStealthProtected)
  ) {
    lane = 'contrarian_outlier';
    contrarianRationale =
      `Diverges from core mandate keywords (thesisAlignment=${thesisAlignment}/100) yet shows exceptional underlying fundamentals ` +
      `(founder=${founderStrength}, quality=${opportunityQuality}${sparseDataStealthProtected ? ', stealth pre-consensus' : ''}). Flagged separately for exploratory partner review.`;
  } else if (thesisAlignment < 46 && opportunityQuality < 55) {
    lane = 'filtered';
  }

  // ---- 13. Clickable Evidence Provenance Summary ----
  const evidenceLinks: EvaluatedOpportunity['evidenceLinks'] = (c.evidenceRecords ?? []).map((ev) => ({
    id: ev.id,
    label: ev.documentRef,
    classification: ev.classification,
    excerpt: ev.excerpt,
    sourceUrl: ev.sourceUrl,
  }));

  if (evidenceLinks.length === 0) {
    evidenceLinks.push({
      id: `SIG-${canonicalKey.slice(0, 6).toUpperCase()}-1`,
      label: 'Founder & Pedigree Signal',
      classification: c.priorCompanies.length > 0 ? 'reported_claim' : 'unknown',
      excerpt: c.founderSummary,
    });
    if (c.tractionNote) {
      evidenceLinks.push({
        id: `SIG-${canonicalKey.slice(0, 6).toUpperCase()}-2`,
        label: 'Commercial Traction Note',
        classification: 'founder_provided',
        excerpt: c.tractionNote,
        sourceUrl: c.websiteUrl,
      });
    }
    if (c.githubRepo) {
      evidenceLinks.push({
        id: `SIG-${canonicalKey.slice(0, 6).toUpperCase()}-3`,
        label: `GitHub Repo (${c.githubRepo})`,
        classification: 'verified_fact',
        excerpt: `${c.observedGithubStars ?? c.githubStars ?? 0} stars · ${c.observedWeeklyCommits ?? c.weeklyCommits ?? 0} commits/wk`,
        sourceUrl: `https://github.com/${c.githubRepo}`,
      });
    }
  }

  return {
    startupId: c.id,
    canonicalKey,
    companyName: c.companyName,
    sector: c.sector,
    stage: c.stage,
    geography: c.geography,
    modelOpportunityQuality,
    opportunityQuality,
    researchConfidence,
    evidenceSufficiency,
    sparseDataStealthProtected,
    dimensions: {
      founderStrength,
      thesisAlignment,
      technicalDepth,
      commercialMomentum,
      rawMomentumBeforeDecay,
    },
    lane,
    contrarianRationale,
    staleMomentumWarning: decay.staleWarning,
    signalAgeDays: decay.ageDays,
    momentumDecayPct: decay.decayPct,
    hypeTrapFlags,
    antiThesisHits,
    contradictions,
    knownUnknowns: dedupUnknowns,
    researchPriorities,
    activeOverride,
    evidenceLinks,
  };
}

/**
 * Validates and builds an audited Manual Score Override requiring documented partner reasoning.
 */
export function createManualScoreOverrideRecord(input: {
  startupId: string;
  companyName: string;
  previousQualityScore: number;
  overriddenQualityScore: number;
  reason: string;
  actorEmail: string;
  actorRole: string;
}): ManualScoreOverride {
  const reason = (input.reason || '').trim();
  if (reason.length < 12) {
    throw new Error(
      'Manual score overrides require documented partner reasoning (at least 12 characters explaining why the model score is adjusted).'
    );
  }
  const score = Number(input.overriddenQualityScore);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new Error('overriddenQualityScore must be a number between 0 and 100.');
  }
  return {
    id: `ovr_${crypto.randomBytes(4).toString('hex')}`,
    startupId: input.startupId,
    companyName: input.companyName.trim(),
    previousQualityScore: clamp(input.previousQualityScore),
    overriddenQualityScore: clamp(score),
    reason,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    createdAt: new Date().toISOString(),
    active: true,
  };
}

/**
 * Live Sensitivity Analysis: computes rank & score deltas across fund weight profiles.
 */
export function runWeightSensitivityAnalysis(
  candidates: OpportunityCandidateInput[],
  mandate: SourcingMandate,
  baseWeights: Partial<OpportunityWeights>,
  options?: {
    compiledRules?: CompiledThesisRuleset;
    profiles?: WeightProfilePreset[];
    nowMs?: number;
  }
): WeightSensitivityRow[] {
  const profiles = options?.profiles ?? DEFAULT_WEIGHT_PROFILES;
  const baseEval = candidates
    .map((c) =>
      evaluateOpportunity(c, mandate, {
        weights: baseWeights,
        compiledRules: options?.compiledRules,
        nowMs: options?.nowMs,
      })
    )
    .sort((a, b) => b.modelOpportunityQuality - a.modelOpportunityQuality);

  const baseRankMap = new Map<string, { rank: number; quality: number }>();
  baseEval.forEach((ev, idx) => {
    baseRankMap.set(ev.startupId, { rank: idx + 1, quality: ev.modelOpportunityQuality });
  });

  const altRankMaps = profiles.map((prof) => {
    const scored = candidates
      .map((c) =>
        evaluateOpportunity(c, mandate, {
          weights: prof.weights,
          compiledRules: options?.compiledRules,
          nowMs: options?.nowMs,
        })
      )
      .sort((a, b) => b.modelOpportunityQuality - a.modelOpportunityQuality);
    const map = new Map<string, { rank: number; quality: number }>();
    scored.forEach((ev, idx) => {
      map.set(ev.startupId, { rank: idx + 1, quality: ev.modelOpportunityQuality });
    });
    return { profile: prof, map };
  });

  return baseEval.map((ev) => {
    const base = baseRankMap.get(ev.startupId)!;
    const profileResults = altRankMaps.map(({ profile, map }) => {
      const alt = map.get(ev.startupId)!;
      return {
        profileId: profile.id,
        profileLabel: profile.label,
        rank: alt.rank,
        quality: alt.quality,
        rankDelta: base.rank - alt.rank,
        scoreDelta: alt.quality - base.quality,
      };
    });
    const maxRankSwing = profileResults.reduce(
      (max, r) => Math.max(max, Math.abs(r.rankDelta)),
      0
    );
    const rankStabilityScore = clamp(
      100 - maxRankSwing * Math.round(100 / Math.max(2, candidates.length)),
      15,
      100
    );

    return {
      startupId: ev.startupId,
      companyName: ev.companyName,
      baseRank: base.rank,
      baseQuality: base.quality,
      profileResults,
      maxRankSwing,
      rankStabilityScore,
    };
  });
}

// ---------- Pre-Consensus Emerging Category Market Map & Contrarian Lane ----------

const CATEGORY_CLUSTER_RULES: Array<{ id: string; name: string; regex: RegExp }> = [
  {
    id: 'agentic-runtime',
    name: 'Agentic Runtime, Sandboxes & Telemetry',
    regex: /\b(sandbox|microvm|agentic infra|telemetry|observability|eval|ai infra|runtime|mcp)\b/i,
  },
  {
    id: 'vertical-voice-ai',
    name: 'Vertical Voice & Autonomous Operations AI',
    regex: /\b(voice|telephony|sip|dispatch|call|logistics voice)\b/i,
  },
  {
    id: 'healthcare-bio-ai',
    name: 'Clinical Healthcare & Computational Bio',
    regex: /\b(health|clinical|ehr|hipaa|claims|prior[- ]auth|protein|bio|pharma)\b/i,
  },
  {
    id: 'fintech-compliance',
    name: 'Regulated Fintech & Compliance Automation',
    regex: /\b(fintech|compliance|legal|contract|bank|insurance|regtech|payments?)\b/i,
  },
  {
    id: 'oss-devtools',
    name: 'Open-Source Developer & Database Infra',
    regex: /\b(database|postgres|compiler|rust|cli|devtools|developer tools?|kubernetes|sdk)\b/i,
  },
  {
    id: 'india-repeat-consumer',
    name: 'Repeat Consumer & Quick-Commerce Brands',
    regex: /\b(consumer|quick[- ]commerce|blinkit|zepto|nutrition|beverage|refill|fmcg|clean[- ]label)\b/i,
  },
];

export function buildMarketMapAndContrarianLane(
  evaluated: EvaluatedOpportunity[]
): MarketMapAndLanesResult {
  const clusterGroups = new Map<string, { name: string; items: EvaluatedOpportunity[] }>();

  for (const item of evaluated) {
    const text = `${item.sector} ${item.companyName} ${item.evidenceLinks.map((e) => e.excerpt).join(' ')}`;
    const matched = CATEGORY_CLUSTER_RULES.find((r) => r.regex.test(text));
    const fallbackId = item.sector.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'general';
    const clusterId = matched?.id ?? fallbackId;
    const clusterName = matched?.name ?? item.sector;

    const bucket = clusterGroups.get(clusterId) ?? { name: clusterName, items: [] };
    bucket.items.push(item);
    clusterGroups.set(clusterId, bucket);
  }

  const clusters: EmergingCategoryCluster[] = Array.from(clusterGroups.entries())
    .map(([clusterId, { name, items }]) => {
      const avgQuality = Math.round(
        items.reduce((s, i) => s + i.opportunityQuality, 0) / Math.max(1, items.length)
      );
      const avgConfidence = Math.round(
        items.reduce((s, i) => s + i.researchConfidence, 0) / Math.max(1, items.length)
      );
      const preConsensusCount = items.filter(
        (i) =>
          i.sparseDataStealthProtected ||
          i.lane === 'contrarian_outlier' ||
          i.stage === 'Pre-Seed' ||
          i.researchConfidence < 65
      ).length;
      const hypeCount = items.filter(
        (i) => i.hypeTrapFlags.length > 0 || i.antiThesisHits.length > 0
      ).length;
      const preConsensusRatioPct = Math.round((preConsensusCount / Math.max(1, items.length)) * 100);
      const maturity: EmergingCategoryCluster['maturity'] =
        hypeCount / Math.max(1, items.length) >= 0.5
          ? 'crowded'
          : preConsensusRatioPct >= 45
            ? 'pre_consensus'
            : 'inflection';

      return {
        clusterId,
        clusterName: name,
        maturity,
        startupCount: items.length,
        avgQuality,
        avgConfidence,
        preConsensusRatioPct,
        startups: [...items]
          .sort((a, b) => b.opportunityQuality - a.opportunityQuality)
          .map((i) => ({
            startupId: i.startupId,
            companyName: i.companyName,
            opportunityQuality: i.opportunityQuality,
            researchConfidence: i.researchConfidence,
            lane: i.lane,
          })),
      };
    })
    .sort((a, b) => b.avgQuality - a.avgQuality);

  const mandateMatchLane = evaluated
    .filter((e) => e.lane === 'mandate_match')
    .sort((a, b) => b.opportunityQuality - a.opportunityQuality);
  const contrarianOutlierLane = evaluated
    .filter((e) => e.lane === 'contrarian_outlier')
    .sort((a, b) => b.opportunityQuality - a.opportunityQuality);
  const filteredLane = evaluated
    .filter((e) => e.lane === 'filtered')
    .sort((a, b) => b.opportunityQuality - a.opportunityQuality);

  return {
    clusters,
    mandateMatchLane,
    contrarianOutlierLane,
    filteredLane,
  };
}

// ---------- Portfolio-Aware Conflict & Synergy Engine (Permission-Aware) ----------

const PORTFOLIO_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'building',
  'platform',
  'software',
  'enterprise',
  'company',
  'startup',
  'solution',
  'solutions',
  'systems',
  'modern',
  'automated',
  'powered',
  'using',
]);

function extractDomainTokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !PORTFOLIO_STOPWORDS.has(t))
  );
}

const COMPLEMENTARY_PAIRS: Array<{
  a: RegExp;
  b: RegExp;
  synergyThesis: string;
}> = [
  {
    a: /\b(sandbox|microvm|telemetry|observability|eval|compliance|guardrail|security)\b/i,
    b: /\b(voice agent|agent|workflow|llm|copilot|clinical|claims|fintech)\b/i,
    synergyThesis:
      'Infrastructure/guardrail layer directly accelerates and de-risks production deployments for application-layer portfolio companies.',
  },
  {
    a: /\b(ehr|hospital|clinic|healthcare|claims|prior[- ]auth)\b/i,
    b: /\b(voice|telephony|billing|compliance|hipaa|audit)\b/i,
    synergyThesis:
      'Shared regulated healthcare buyer with complementary workflow module (co-sell & design-partner bridge).',
  },
  {
    a: /\b(quick[- ]commerce|blinkit|zepto|dark store|supply chain|logistics)\b/i,
    b: /\b(consumable|nutrition|beverage|brand|refill|packaging|cold chain)\b/i,
    synergyThesis:
      'Shared distribution channel / supply-chain ecosystem without SKU cannibalization.',
  },
  {
    a: /\b(database|postgres|storage|compiler|cli|sdk)\b/i,
    b: /\b(ai infra|agentic|observability|cloud|security|fintech)\b/i,
    synergyThesis:
      'Complementary developer-stack integration opportunity across shared engineering buyers.',
  },
];

function canAccessPortfolioCompany(
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>,
  company: PortfolioCompanyRecord
): boolean {
  if (company.orgId && company.orgId !== principal.orgId) return false;
  if (!company.restrictedRoomId) return true;
  if (principal.role === 'admin') return true;
  return principal.restrictedRoomIds.includes(company.restrictedRoomId);
}

export function evaluatePortfolioOverlap(
  startup: {
    id: string;
    companyName: string;
    sector: string;
    geography: string;
    stage: SourcingStage;
    pitchDescription: string;
  },
  portfolioCompanies: PortfolioCompanyRecord[],
  principal: Pick<RequestPrincipal, 'orgId' | 'role' | 'restrictedRoomIds'>
): PortfolioOverlapFinding {
  const startupCanonical = canonicalizeStartupIdentity({ companyName: startup.companyName });
  const startupText = `${startup.companyName} ${startup.sector} ${startup.pitchDescription}`.toLowerCase();
  const startupTokens = extractDomainTokens(startupText);
  const startupSectorTokens = extractDomainTokens(startup.sector);

  let restrictedEntriesSkipped = 0;
  const permittedPortfolio: PortfolioCompanyRecord[] = [];
  for (const p of portfolioCompanies) {
    if (canAccessPortfolioCompany(principal, p)) {
      permittedPortfolio.push(p);
    } else if (!p.orgId || p.orgId === principal.orgId) {
      // Count restricted entries inside the same org WITHOUT leaking their names/sectors
      restrictedEntriesSkipped += 1;
    }
  }

  const matches: PortfolioOverlapFinding['matchedPortfolioCompanies'] = [];
  let sameSectorCount = 0;

  for (const port of permittedPortfolio) {
    const portText = `${port.companyName} ${port.sector} ${port.subSector ?? ''} ${port.description} ${port.keywords.join(' ')}`.toLowerCase();
    const portTokens = extractDomainTokens(portText);
    const portSectorTokens = extractDomainTokens(`${port.sector} ${port.subSector ?? ''}`);

    const sharedTokens = Array.from(startupTokens).filter((t) => portTokens.has(t));
    const sharedSectorTokens = Array.from(startupSectorTokens).filter((t) =>
      portSectorTokens.has(t)
    );
    const denom = Math.max(1, Math.min(startupTokens.size, portTokens.size));
    const tokenOverlapRatio = sharedTokens.length / denom;

    const sameCanonical = startupCanonical === port.canonicalKey;
    const sameSector =
      startup.sector.toLowerCase() === port.sector.toLowerCase() ||
      sharedSectorTokens.length >= 2 ||
      (sharedSectorTokens.length === 1 &&
        !['ai', 'software', 'tech', 'vertical'].includes(sharedSectorTokens[0]));

    if (sameSector) sameSectorCount += 1;

    // 1. Direct Conflict check (high product/problem collision or same canonical target)
    if (
      sameCanonical ||
      (sameSector && (sharedTokens.length >= 3 || tokenOverlapRatio >= 0.34)) ||
      (sharedTokens.length >= 4 && tokenOverlapRatio >= 0.42)
    ) {
      const overlapScore = clamp(Math.round(Math.max(0.65, tokenOverlapRatio) * 100), 65, 99);
      matches.push({
        portfolioCompanyId: port.id,
        portfolioCompanyName: port.companyName,
        relation: 'direct_conflict',
        overlapScore,
        sharedConcepts: sharedTokens.slice(0, 6),
        explanation: sameCanonical
          ? `Canonical entity collision with existing portfolio company ${port.companyName}.`
          : `Direct competitive overlap with ${port.companyName} (${port.sector}) on shared core problem space: ${sharedTokens.slice(0, 5).join(', ')}.`,
      });
      continue;
    }

    // 2. Complementary Synergy check (adjacent layer / co-sell buyer)
    const synergyRule = COMPLEMENTARY_PAIRS.find(
      (pair) =>
        (pair.a.test(startupText) && pair.b.test(portText) && !pair.a.test(portText)) ||
        (pair.b.test(startupText) && pair.a.test(portText) && !pair.b.test(portText))
    );
    if (synergyRule && !sameSector) {
      matches.push({
        portfolioCompanyId: port.id,
        portfolioCompanyName: port.companyName,
        relation: 'complementary_synergy',
        overlapScore: clamp(45 + sharedTokens.length * 10, 48, 86),
        sharedConcepts: sharedTokens.slice(0, 5),
        explanation: `Complementary synergy with ${port.companyName} (${port.sector}): ${synergyRule.synergyThesis}`,
      });
      continue;
    }

    // 3. Concentration Risk check (same broad sector without direct feature collision)
    if (sameSector) {
      matches.push({
        portfolioCompanyId: port.id,
        portfolioCompanyName: port.companyName,
        relation: 'concentration_risk',
        overlapScore: clamp(35 + sharedTokens.length * 8, 35, 64),
        sharedConcepts: sharedTokens.slice(0, 5),
        explanation: `Sector exposure concentration alongside ${port.companyName} in ${port.sector} (${port.geography}).`,
      });
    }
  }

  // Prioritize finding severity: direct_conflict > concentration_risk > complementary_synergy > none
  const directConflicts = matches.filter((m) => m.relation === 'direct_conflict');
  const concentrationMatches = matches.filter((m) => m.relation === 'concentration_risk');
  const synergyMatches = matches.filter((m) => m.relation === 'complementary_synergy');

  let relation: PortfolioOverlapRelation = 'none';
  let severity: PortfolioOverlapFinding['severity'] = 'none';
  let summary = 'No portfolio conflicts or concentration overlaps detected within permitted portfolio scope.';

  if (directConflicts.length > 0) {
    relation = 'direct_conflict';
    severity = 'high';
    summary = `DIRECT CONFLICT with ${directConflicts.map((d) => d.portfolioCompanyName).join(', ')} — verify competitive clearance before founder outreach.`;
  } else if (concentrationMatches.length >= 2 || (concentrationMatches.length >= 1 && sameSectorCount >= 2)) {
    relation = 'concentration_risk';
    severity = 'medium';
    summary = `CONCENTRATION RISK: ${concentrationMatches.length} portfolio holding(s) already exposed to ${startup.sector} (${concentrationMatches.map((m) => m.portfolioCompanyName).join(', ')}).`;
  } else if (synergyMatches.length > 0) {
    relation = 'complementary_synergy';
    severity = 'positive';
    summary = `COMPLEMENTARY SYNERGY with ${synergyMatches.map((s) => s.portfolioCompanyName).join(', ')} — potential design-partner or co-sell leverage.`;
  } else if (concentrationMatches.length === 1) {
    relation = 'concentration_risk';
    severity = 'medium';
    summary = `Adjacent sector concentration with ${concentrationMatches[0].portfolioCompanyName} (${startup.sector}).`;
  }

  return {
    startupId: startup.id,
    companyName: startup.companyName,
    relation,
    severity,
    matchedPortfolioCompanies: matches,
    summary,
    restrictedEntriesSkipped,
  };
}

export function buildDefaultSeedPortfolio(orgId: string, importedBy = 'system-seed'): PortfolioCompanyRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'port_sentinel_ehr',
      orgId,
      companyName: 'SentinelEHR Cloud',
      canonicalKey: 'sentinelehr',
      sector: 'Healthcare Workflow AI',
      subSector: 'Hospital EHR Revenue Cycle',
      geography: 'US',
      stage: 'Series A',
      description: 'Hospital EHR billing infrastructure and automated payer coding workflow suite.',
      keywords: ['ehr', 'hospital', 'hipaa', 'healthcare', 'billing', 'payer'],
      importedAt: now,
      importedBy,
    },
    {
      id: 'port_kestrel_agents',
      orgId,
      companyName: 'Kestrel Support Agents',
      canonicalKey: 'kestrel-support',
      sector: 'Enterprise Support AI',
      subSector: 'Autonomous Ticketing',
      geography: 'US & India',
      stage: 'Seed',
      description: 'Autonomous Tier-2 customer support agents deployed inside B2B fintech and SaaS helpdesks.',
      keywords: ['agent', 'workflow', 'enterprise', 'support', 'fintech', 'llm'],
      importedAt: now,
      importedBy,
    },
    {
      id: 'port_stealth_voice_conf',
      orgId,
      companyName: 'Project Vayu (Confidential Term Sheet)',
      canonicalKey: 'project-vayu',
      sector: 'Vertical Voice AI',
      subSector: 'Insurance Collections Voice Runtime',
      geography: 'India & US',
      stage: 'Seed',
      description: 'Confidential signed term sheet in Indian insurance claims voice agent runtime.',
      keywords: ['voice agent', 'insurance', 'claims', 'sip', 'telephony', 'banking'],
      restrictedRoomId: 'room_ic_confidential',
      importedAt: now,
      importedBy,
    },
  ];
}
