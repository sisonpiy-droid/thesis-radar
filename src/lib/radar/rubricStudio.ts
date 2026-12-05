// ThesisRadar V3 — Investment Mandate & Scoring Rubric Studio
// Distinguishes mandatory gates, editable 7-criterion weighted preferences (20/20/15/15/10/10/10),
// soft preferences, anti-thesis exclusions, unknown criteria, and exploratory hypotheses.
// Includes document extractor (plain text/Markdown/PDF via unpdf) proposing criteria for confirmation,
// plus rubric version history & diffing stored in normalized domain_records.

import crypto from 'node:crypto';
import {
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '../platform/store';
import type { RequestPrincipal } from '../platform/types';
import { scoreCompanyWithRubric } from './financialLab';
import type {
  CurrencyCode,
  FundParameters,
  InvestmentRubric,
  MandateGate,
  RubricCriterion,
  RubricCriterionKey,
  RubricVersionDiff,
  ScoredCompanyRecord,
} from './v3Types';

export const DEFAULT_SEVEN_CRITERIA: RubricCriterion[] = [
  {
    key: 'RQ',
    label: 'Revenue Quality & Traction',
    weightPct: 20,
    description: 'Verified or filed net revenue, growth trajectory, profitability, and revenue quality (net vs GMV).',
    scoringGuide5: 'Audited/filed scaled revenue with strong domestic/core growth and verified margin quality.',
    scoringGuide1: 'Unverified/pre-revenue or heavily discounted GMV without filing corroboration.',
  },
  {
    key: 'MO',
    label: 'Market Opportunity & Scalability',
    weightPct: 20,
    description: 'Bottom-up addressable SAM, realistic leader SOM, expansion headroom, and category tailwinds.',
    scoringGuide5: 'Large verifiable SAM with clear multi-year compounding runway and pricing power.',
    scoringGuide1: 'Capped niche or shrinking segment with structural willingness-to-pay limits.',
  },
  {
    key: 'UE',
    label: 'Unit Economics & Repeat',
    weightPct: 15,
    description: 'Gross margin, pre-marketing contribution margin by channel, blended CAC, organic share, and repeat cohort retention.',
    scoringGuide5: 'Verified >55% GM, >35% owned contribution, >3x blended LTV:CAC, payback <9m.',
    scoringGuide1: 'Sub-40% GM, negative contribution after platform/ad costs, or unproven one-off purchase.',
  },
  {
    key: 'CA',
    label: 'Competitive Advantage & Defensibility',
    weightPct: 15,
    description: 'Compounding moats: granted patents/IP, trust, organic brand demand, owned customer data, switching costs.',
    scoringGuide5: 'Verifiable compounding moat (patents, organic demand, data lock-in, high copy cost).',
    scoringGuide1: 'Easily copied positioning/theme or pure commodity reselling.',
  },
  {
    key: 'FM',
    label: 'Founder-Market Fit',
    weightPct: 10,
    description: 'Verified domain tenure, prior execution track record, distribution/product insight, and team completeness.',
    scoringGuide5: 'Verified founder depth with direct category execution and complementary leadership.',
    scoringGuide1: 'Unverified generalist background with no demonstrated channel or product edge.',
  },
  {
    key: 'DA',
    label: 'Distribution Advantage',
    weightPct: 10,
    description: 'Multi-channel execution (owned, marketplace, quick-commerce, offline/enterprise), shelf/pipeline velocity, working capital discipline.',
    scoringGuide5: 'Proven multi-channel distribution with healthy cash conversion cycle and owned demand.',
    scoringGuide1: 'Single-channel ad dependence or unsustainable platform fee/working capital drag.',
  },
  {
    key: 'VF',
    label: 'Valuation & Fund Fit',
    weightPct: 10,
    description: 'Entry post-money valuation, stage alignment, ownership math, and venture return potential for target fund size.',
    scoringGuide5: 'Entry valuation supports ≥3x probability-weighted MOIC and target ownership for initial cheque.',
    scoringGuide1: 'Stage or valuation outside mandate with insufficient ownership or exit math.',
  },
];

export function createDefaultFundParameters(overrides?: Partial<FundParameters>): FundParameters {
  const currency: CurrencyCode = overrides?.currency ?? 'INR_CR';
  const isInr = currency === 'INR_CR';
  return {
    fundName: overrides?.fundName ?? 'Early-Stage Consumer & Tech Fund',
    currency,
    currencySymbol: isInr ? '₹' : '$',
    unitLabel: isInr ? 'cr' : 'M',
    fxInrPerUsd: overrides?.fxInrPerUsd ?? 94,
    checkSize: overrides?.checkSize ?? (isInr ? 5 : 2),
    entryPostMoney: overrides?.entryPostMoney ?? (isInr ? 60 : 18),
    fundSize: overrides?.fundSize ?? (isInr ? 300 : 100),
    targetRevenueScale: overrides?.targetRevenueScale ?? (isInr ? 1000 : 100),
    horizonYears: overrides?.horizonYears ?? 8,
    stageFocus: overrides?.stageFocus ?? 'Pre-Seed to Seed',
    geographyFocus: overrides?.geographyFocus ?? (isInr ? 'India' : 'US & Global'),
  };
}

export function normalizeRubricCriteria(criteria: RubricCriterion[]): RubricCriterion[] {
  const clean = criteria.map((c) => ({
    ...c,
    weightPct: Math.max(0, Number.isFinite(c.weightPct) ? c.weightPct : 0),
  }));
  const sum = clean.reduce((acc, c) => acc + c.weightPct, 0);
  if (sum <= 0) {
    return DEFAULT_SEVEN_CRITERIA.map((c) => ({ ...c }));
  }
  // Normalize cleanly so weights sum strictly to 100
  let running = 0;
  return clean.map((c, idx) => {
    if (idx === clean.length - 1) {
      return { ...c, weightPct: Math.max(0, Number((100 - running).toFixed(1))) };
    }
    const w = Number(((c.weightPct / sum) * 100).toFixed(1));
    running += w;
    return { ...c, weightPct: w };
  });
}

export const DEFAULT_RUBRIC_THRESHOLDS = {
  shortlistThreshold: 68,
  safeBucketFloor: 45,
} as const;

export interface RubricDecisionThresholds {
  shortlistThreshold: number;
  safeBucketFloor: number;
}

export type ConfigurableInvestmentRubric = InvestmentRubric & {
  shortlistThreshold?: number;
  safeBucketFloor?: number;
};

export function resolveRubricThresholds(
  rubric?: { shortlistThreshold?: number; safeBucketFloor?: number } | null
): RubricDecisionThresholds {
  const rawShortlist =
    typeof rubric?.shortlistThreshold === 'number' && Number.isFinite(rubric.shortlistThreshold)
      ? Math.round(rubric.shortlistThreshold)
      : DEFAULT_RUBRIC_THRESHOLDS.shortlistThreshold;
  const shortlistThreshold = Math.max(20, Math.min(98, rawShortlist));

  const rawSafeFloor =
    typeof rubric?.safeBucketFloor === 'number' && Number.isFinite(rubric.safeBucketFloor)
      ? Math.round(rubric.safeBucketFloor)
      : DEFAULT_RUBRIC_THRESHOLDS.safeBucketFloor;
  const safeBucketFloor = Math.max(10, Math.min(shortlistThreshold - 1, rawSafeFloor));

  return { shortlistThreshold, safeBucketFloor };
}

export function createDefaultRubric(input?: {
  orgId?: string;
  name?: string;
  createdBy?: string;
  fundParameters?: Partial<FundParameters>;
  criteria?: RubricCriterion[];
  mandatoryGates?: MandateGate[];
  softPreferences?: MandateGate[];
  exclusions?: MandateGate[];
  unknownCriteria?: MandateGate[];
  exploratoryHypotheses?: MandateGate[];
  shortlistThreshold?: number;
  safeBucketFloor?: number;
}): ConfigurableInvestmentRubric {
  const now = new Date().toISOString();
  const fp = createDefaultFundParameters(input?.fundParameters);
  const thresholds = resolveRubricThresholds({
    shortlistThreshold: input?.shortlistThreshold,
    safeBucketFloor: input?.safeBucketFloor,
  });
  return {
    id: `rub_${crypto.randomBytes(5).toString('hex')}`,
    orgId: input?.orgId ?? 'default',
    name: input?.name?.trim() || 'Institutional 7-Criterion Investment Rubric',
    version: 1,
    description:
      'Separates mandatory scope gates, editable 7-criterion weighted scoring (20/20/15/15/10/10/10), soft preferences, anti-thesis exclusions, unknown criteria (widening uncertainty bounds instead of guessing), and exploratory hypotheses.',
    fundParameters: fp,
    criteria: normalizeRubricCriteria(input?.criteria ?? DEFAULT_SEVEN_CRITERIA),
    shortlistThreshold: thresholds.shortlistThreshold,
    safeBucketFloor: thresholds.safeBucketFloor,
    mandatoryGates: input?.mandatoryGates ?? [
      {
        id: 'gate_brand_ownership',
        label: 'Brand / IP / Product Ownership',
        ruleType: 'mandatory_gate',
        expression: 'Product-owning brand or software platform (not pure trader or low-margin contract maker)',
        rationale: 'Value accrues to design, retention, and demand ownership rather than commodity trading.',
      },
      {
        id: 'gate_gross_margin',
        label: 'Minimum Gross Margin Floor',
        ruleType: 'mandatory_gate',
        expression: 'Gross margin ≥ 50% (or sector-equivalent software margin ≥ 70%)',
        rationale: 'Required to absorb channel fees, fulfilment, returns, and acquisition costs.',
      },
    ],
    softPreferences: input?.softPreferences ?? [
      {
        id: 'pref_domestic_led',
        label: 'Core Geography Led, Export Optional',
        ruleType: 'soft_preference',
        expression: `Design for ${fp.geographyFocus} economics first; treat exports as optional upside`,
        rationale: 'Avoids disqualifying strong multi-market operators while prioritizing core mandate fit.',
      },
      {
        id: 'pref_stage_entry',
        label: 'Early-Stage Entry Discipline',
        ruleType: 'soft_preference',
        expression: `Prefer entry post-money aligned with ${fp.currencySymbol}${fp.checkSize} ${fp.unitLabel} initial cheque`,
        rationale: 'Valuation is scored in VF (10%) and gated on stage fit rather than blindly discarding benchmark leaders.',
      },
    ],
    exclusions: input?.exclusions ?? [
      {
        id: 'excl_traders',
        label: 'Pure White-Label Traders & Contract Makers',
        ruleType: 'exclusion',
        expression: 'Exclude 8–10% margin contract manufacturers and dropshipping resellers',
        rationale: 'No compounding brand equity or margin structure for venture returns.',
      },
      {
        id: 'excl_unbacked_hype',
        label: 'Paid-Ads-Only Vanity Growth Without Retention',
        ruleType: 'exclusion',
        expression: 'Exclude businesses reliant on deep discounting with zero repeat cohort proof',
        rationale: 'Negative contribution after marketing destroys venture capital efficiency.',
      },
    ],
    unknownCriteria: input?.unknownCriteria ?? [
      {
        id: 'unk_repeat_cac',
        label: 'Verified Cohort Repeat & Blended CAC',
        ruleType: 'unknown_criterion',
        expression: 'Leave UE scored as U until audited cohort/data-room disclosure is received',
        rationale: 'Unknowns widen min–max uncertainty bounds instead of being guessed.',
      },
      {
        id: 'unk_cap_table',
        label: 'Actual Round Valuation & Cap Table',
        ruleType: 'unknown_criterion',
        expression: 'Leave VF scored as U when no recent verified round valuation exists',
        rationale: 'Prevents false precision on entry price.',
      },
    ],
    exploratoryHypotheses: input?.exploratoryHypotheses ?? [
      {
        id: 'hyp_adjacent_expansion',
        label: 'Adjacent Category & Export Optionality',
        ruleType: 'exploratory_hypothesis',
        expression: 'Track adjacent consumables, subscriptions, or cross-border lanes separately from base TAM',
        rationale: 'Preserves upside optionality without inflating base-case underwriting.',
      },
    ],
    createdBy: input?.createdBy ?? 'system',
    createdAt: now,
    updatedAt: now,
  };
}

export function diffRubricVersions(
  prev: ConfigurableInvestmentRubric,
  next: ConfigurableInvestmentRubric
): RubricVersionDiff {
  const weightChanges: RubricVersionDiff['weightChanges'] = [];
  for (const nc of next.criteria) {
    const pc = prev.criteria.find((c) => c.key === nc.key);
    if (!pc || pc.weightPct !== nc.weightPct) {
      weightChanges.push({
        key: nc.key,
        label: nc.label,
        before: pc?.weightPct ?? 0,
        after: nc.weightPct,
      });
    }
  }

  const prevGateLabels = new Set([
    ...prev.mandatoryGates.map((g) => g.label),
    ...prev.softPreferences.map((g) => g.label),
    ...prev.exclusions.map((g) => g.label),
    ...prev.exploratoryHypotheses.map((g) => g.label),
  ]);
  const nextGateLabels = new Set([
    ...next.mandatoryGates.map((g) => g.label),
    ...next.softPreferences.map((g) => g.label),
    ...next.exclusions.map((g) => g.label),
    ...next.exploratoryHypotheses.map((g) => g.label),
  ]);

  const addedGates = [...nextGateLabels].filter((l) => !prevGateLabels.has(l));
  const removedGates = [...prevGateLabels].filter((l) => !nextGateLabels.has(l));

  const prevThresholds = resolveRubricThresholds(prev);
  const nextThresholds = resolveRubricThresholds(next);
  const thresholdNotes: string[] = [];
  if (prevThresholds.shortlistThreshold !== nextThresholds.shortlistThreshold) {
    thresholdNotes.push(
      `Shortlist threshold ${prevThresholds.shortlistThreshold}→${nextThresholds.shortlistThreshold}`
    );
  }
  if (prevThresholds.safeBucketFloor !== nextThresholds.safeBucketFloor) {
    thresholdNotes.push(
      `Safe Bucket floor ${prevThresholds.safeBucketFloor}→${nextThresholds.safeBucketFloor}`
    );
  }

  const parts: string[] = [];
  if (weightChanges.length > 0) {
    parts.push(
      `Weight updates: ${weightChanges.map((w) => `${w.key} ${w.before}%→${w.after}%`).join(', ')}`
    );
  }
  if (thresholdNotes.length > 0) parts.push(thresholdNotes.join(', '));
  if (addedGates.length > 0) parts.push(`+${addedGates.length} rule(s) added`);
  if (removedGates.length > 0) parts.push(`-${removedGates.length} rule(s) removed`);

  return {
    fromVersion: prev.version,
    toVersion: next.version,
    weightChanges,
    addedGates,
    removedGates,
    summary: parts.length > 0 ? parts.join(' | ') : `Saved rubric v${next.version}.`,
  };
}

/* -------------------------------------------------------------------------- */
/* Negation-Safe Anti-Thesis / Exclusion Rule Matching                        */
/* -------------------------------------------------------------------------- */

export interface ExclusionRuleMatchResult {
  matched: boolean;
  ruleType: 'negated_absence' | 'positive_prohibition' | 'compound_conditional';
  matchedClause?: string;
  reason: string;
}

const SHORT_DOMAIN_TOKENS = new Set([
  'ip',
  'ai',
  'ml',
  'vc',
  'gm',
  'b2b',
  'b2c',
  'd2c',
  'arr',
  'mrr',
  'gmv',
  'nrr',
  'cac',
  'ltv',
  'rto',
  'api',
  'sdk',
  'ad',
  'ads',
]);

const EXCLUSION_STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'of',
  'in',
  'on',
  'for',
  'to',
  'by',
  'with',
  'at',
  'from',
  'as',
  'into',
  'that',
  'which',
  'who',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'has',
  'have',
  'had',
  'do',
  'does',
  'did',
  'their',
  'its',
  'our',
  'your',
  'any',
  'all',
  'pure',
  'only',
  'very',
  'reliant',
  'relying',
  'dependent',
  'based',
  'real',
  'actual',
  'true',
  'clear',
  'strong',
  'proven',
  'verified',
  'proof',
  'evidence',
]);

const GENERIC_ENTITY_STEMS = new Set([
  'business',
  'company',
  'startup',
  'brand',
  'consumer',
  'd2c',
  'model',
  'product',
  'venture',
  'firm',
  'team',
  'operator',
  'seller',
  'store',
  'entity',
  'project',
  'offering',
  'one',
  'those',
]);

const STANDALONE_PROHIBITED_ANCHORS = new Set([
  'dropship',
  'crypto',
  'cryptocurrency',
  'memecoin',
  'web3',
  'gambl',
  'casino',
  'bet',
  'tobacco',
  'firearm',
  'weapon',
  'pornography',
  'wrapper',
  'agency',
]);

const POSITIVE_ATTRIBUTE_RE =
  /\b(repeat|refill|repurchase|retention|retain|recurring|subscription|ip\b|intellectual\s+property|patent|proprietary|brand\s+ownership|product\s+ownership|ip\s+ownership|ownership|moat|defensib\w+|organic|gross\s+margin|contribution\s+margin|margin\s+floor|profitab\w+|unit\s+economics|cohort|nrr\b|ltv\b|payback|switching\s+cost|network\s+effect|regulatory\s+approval|certification|compliance|licens\w+|differentiation|traction|revenue|demand|distribution\s+advantage|cash\s+flow|stickiness|lock[- ]in|clinical\s+proof|proof)\b/i;

const NEGATIVE_QUALIFIER_RE =
  /\b(negative|unprofitable|vanity|poor|weak|sub[-\s]?40|low\s+margin|deep\s+discount)\b/i;

const SINGLE_PURCHASE_ANTONYM_RE =
  /\b(one[-\s]off\s+(?:purchase|order|buy|product|sale|gifting|novelty)|one[-\s]time\s+(?:purchase|buy|order)|single[-\s]purchase\s+only|non[-\s]repeat(?:ing)?|zero\s+repeat)\b/i;

const NEGATION_TOKENS = new Set([
  'no',
  'not',
  'non',
  'never',
  'without',
  'zero',
  'lack',
  'lacks',
  'lacking',
  'lacked',
  'absent',
  'missing',
  'unproven',
  'neither',
  'nor',
  'unlike',
  'avoid',
  'avoids',
  'avoiding',
  'devoid',
  "doesn't",
  "don't",
  "isn't",
  "aren't",
  "won't",
  "can't",
  'cannot',
  'unable',
  '0',
  '0%',
  '0x',
]);

const DOUBLE_NEGATION_SECOND = new Set([
  'without',
  'lack',
  'lacks',
  'lacking',
  'lacked',
  'missing',
  'absent',
  'devoid',
]);

function stemExclusionToken(raw: string): string {
  const t = raw.toLowerCase().replace(/^'+|'+$/g, '');
  if (!t) return '';
  if (SHORT_DOMAIN_TOKENS.has(t)) return t === 'ads' ? 'ad' : t;
  if (/^(owns?|owned|owning|ownership)$/.test(t)) return 'own';
  if (/^refill(?:s|ed|ing)?$/.test(t)) return 'refill';
  if (/^repeat(?:s|ed|ing)?$/.test(t)) return 'repeat';
  if (/^repurchas(?:e|es|ed|ing)$/.test(t)) return 'repurchase';
  if (/^purchas(?:e|es|ed|ing)$/.test(t)) return 'purchase';
  if (/^retain(?:s|ed|ing)?$|^retention$/.test(t)) return 'retain';
  if (/^recurr(?:ing|ed|s)?$/.test(t)) return 'recurr';
  if (/^manufactur(?:er|ers|ing|ed|e|es)$/.test(t)) return 'manufactur';
  if (/^resell(?:er|ers|ing|s)?$|^resold$/.test(t)) return 'resell';
  if (/^dropship(?:per|pers|ping|ped|s)?$/.test(t)) return 'dropship';
  if (/^trad(?:er|ers|ing|e|es)$/.test(t)) return 'trader';
  if (/^discount(?:s|ed|ing)?$/.test(t)) return 'discount';
  if (/^patent(?:s|ed|ing)?$/.test(t)) return 'patent';
  if (/^gambl(?:e|es|ed|ing|er|ers)$/.test(t)) return 'gambl';
  if (/^bet(?:s|ting)?$/.test(t)) return 'bet';
  if (/^lend(?:er|ers|ing|s)?$/.test(t)) return 'lend';
  if (/^agenc(?:y|ies)$/.test(t)) return 'agency';
  if (/^compan(?:y|ies)$/.test(t)) return 'company';
  if (/^business(?:es)?$/.test(t)) return 'business';
  if (/^entit(?:y|ies)$/.test(t)) return 'entity';
  if (t.length >= 5 && t.endsWith('ies')) return `${t.slice(0, -3)}y`;
  if (
    t.length >= 4 &&
    t.endsWith('s') &&
    !t.endsWith('ss') &&
    !t.endsWith('us') &&
    !t.endsWith('is') &&
    !t.endsWith('ics')
  ) {
    return t.slice(0, -1);
  }
  return t;
}

function tokenizeClauseRaw(text: string): string[] {
  const normalized = text.replace(/[’‘]/g, "'").toLowerCase();
  const matches = normalized.match(/[a-z0-9%']+/g);
  return matches ? matches.filter(Boolean) : [];
}

function splitIntoClauses(text: string): string[] {
  return text
    .replace(/[’‘]/g, "'")
    .split(
      /(?:[.!?\n;—–]+|\s*,\s*|\s+\b(?:but|however|although|though|whereas|while|yet)\b\s+)/i
    )
    .map((c) => c.trim())
    .filter(Boolean);
}

function extractConceptTokens(phrase: string, stripGenericEntities = true): string[] {
  // Remove numeric percentage margin prefixes like "8-10% margin" before tokenizing
  const cleaned = phrase
    .replace(/\b\d+(?:\.\d+)?\s*(?:[-–—to]+\s*\d+(?:\.\d+)?)?\s*%\s*(?:margin|gm)?\b/gi, ' ')
    .replace(/[’‘]/g, "'");
  const rawTokens = tokenizeClauseRaw(cleaned);
  const kept: string[] = [];
  for (const raw of rawTokens) {
    if (/^\d+(?:\.\d+)?%?$/.test(raw)) continue;
    if (EXCLUSION_STOP_WORDS.has(raw) || NEGATION_TOKENS.has(raw)) continue;
    const stem = stemExclusionToken(raw);
    if (!stem) continue;
    if (stem.length < 2 && !SHORT_DOMAIN_TOKENS.has(stem)) continue;
    if (EXCLUSION_STOP_WORDS.has(stem)) continue;
    if (!kept.includes(stem)) kept.push(stem);
  }
  if (stripGenericEntities) {
    const nonGeneric = kept.filter((t) => !GENERIC_ENTITY_STEMS.has(t));
    if (nonGeneric.length > 0) return nonGeneric;
  }
  return kept;
}

function findTokenMatchIndex(
  conceptStem: string,
  stemmedClause: string[],
  rawClause: string[]
): number {
  const direct = stemmedClause.indexOf(conceptStem);
  if (direct >= 0) return direct;

  if (conceptStem === 'ip') {
    const patIdx = stemmedClause.indexOf('patent');
    if (patIdx >= 0) return patIdx;
    for (let i = 0; i < stemmedClause.length - 1; i += 1) {
      if (rawClause[i] === 'intellectual' && rawClause[i + 1] === 'property') return i;
    }
  }
  if (conceptStem === 'own') {
    for (const alt of ['proprietary', 'patent', 'granted']) {
      const idx = stemmedClause.indexOf(alt);
      if (idx >= 0) return idx;
    }
  }
  if (conceptStem === 'repeat') {
    for (const alt of ['repurchase', 'recurr', 'retain']) {
      const idx = stemmedClause.indexOf(alt);
      if (idx >= 0) return idx;
    }
  }
  if (conceptStem === 'refill') {
    const idx = stemmedClause.indexOf('replenish');
    if (idx >= 0) return idx;
  }
  return -1;
}

function isLocallyNegatedInClause(
  rawClause: string[],
  minMatchIdx: number,
  maxMatchIdx: number
): boolean {
  const preStart = Math.max(0, minMatchIdx - 5);
  const preWindow = rawClause.slice(preStart, minMatchIdx);

  let negCount = 0;
  let lastNegIdx = -1;
  for (let i = 0; i < preWindow.length; i += 1) {
    const tok = preWindow[i];
    const nextTok = preWindow[i + 1];
    const isFreeOf = tok === 'free' && nextTok === 'of';
    const isFailTo = (tok === 'fail' || tok === 'fails' || tok === 'failed') && nextTok === 'to';
    if (NEGATION_TOKENS.has(tok) || isFreeOf || isFailTo) {
      // Handle explicit double negation like "not without" or "never lacks"
      if (
        negCount > 0 &&
        i === lastNegIdx + 1 &&
        DOUBLE_NEGATION_SECOND.has(tok)
      ) {
        negCount += 1;
      } else {
        negCount = 1;
      }
      lastNegIdx = i;
    }
  }
  if (negCount > 0) {
    return negCount % 2 === 1;
  }

  // Check post-concept predicate negation (e.g. "repeat refills are absent", "IP is not owned", "repeat refills are not offered")
  const postWindow = rawClause.slice(maxMatchIdx + 1, Math.min(rawClause.length, maxMatchIdx + 6));
  const postJoined = postWindow.join(' ');
  if (
    /^(?:is|are|was|were|remains?|seem|seems|appears?|do|does|has|have)\s+(?:not\s+(?!absent\b|missing\b|lacking\b|zero\b|without\b)[a-z]+|absent|missing|lacking|zero|non|unproven|unavailable|0%?)\b/.test(
      postJoined
    )
  ) {
    return true;
  }

  return false;
}

function evaluateConceptInClause(
  clause: string,
  conceptTokens: string[],
  allowStandaloneAnchor: boolean
): 'affirmed' | 'negated' | 'absent' {
  if (conceptTokens.length === 0) return 'absent';
  const rawClause = tokenizeClauseRaw(clause);
  if (rawClause.length === 0) return 'absent';
  const stemmedClause = rawClause.map(stemExclusionToken);

  // Special check for single-purchase / non-repeat explicit confirmation when concept targets repeat/refill
  const isRepeatConcept =
    conceptTokens.includes('repeat') ||
    conceptTokens.includes('refill') ||
    conceptTokens.includes('retain');

  const matchedIndices: number[] = [];
  for (const ct of conceptTokens) {
    const idx = findTokenMatchIndex(ct, stemmedClause, rawClause);
    if (idx >= 0) matchedIndices.push(idx);
  }

  let matched = false;
  if (conceptTokens.length === 1) {
    matched = matchedIndices.length === 1;
  } else if (conceptTokens.length === 2) {
    if (matchedIndices.length === 2) {
      matched = true;
    } else if (matchedIndices.length === 1) {
      // Allow single-token match ONLY for clear standalone anchors (e.g. "dropshipping" in "dropshipping resellers",
      // "crypto" in "crypto tokens") OR negated "ip" in "ip ownership" / negated "repeat" in "repeat refills"
      const matchedStem = conceptTokens.find(
        (ct) => findTokenMatchIndex(ct, stemmedClause, rawClause) >= 0
      );
      if (allowStandaloneAnchor && matchedStem && STANDALONE_PROHIBITED_ANCHORS.has(matchedStem)) {
        matched = true;
      } else if (matchedStem === 'ip' && conceptTokens.includes('own')) {
        const ipIdx = findTokenMatchIndex('ip', stemmedClause, rawClause);
        if (ipIdx >= 0 && isLocallyNegatedInClause(rawClause, ipIdx, ipIdx)) {
          return 'negated';
        }
      } else if (matchedStem === 'repeat' && (conceptTokens.includes('refill') || conceptTokens.includes('cohort'))) {
        const repIdx = findTokenMatchIndex('repeat', stemmedClause, rawClause);
        if (repIdx >= 0 && isLocallyNegatedInClause(rawClause, repIdx, repIdx)) {
          return 'negated';
        }
      }
    }
  } else {
    const needed = Math.ceil(conceptTokens.length * 0.67);
    if (matchedIndices.length >= needed) {
      matched = true;
    } else if (allowStandaloneAnchor) {
      const anchorToken = conceptTokens.find(
        (ct) =>
          STANDALONE_PROHIBITED_ANCHORS.has(ct) &&
          findTokenMatchIndex(ct, stemmedClause, rawClause) >= 0
      );
      if (anchorToken) {
        const anchorIdx = findTokenMatchIndex(anchorToken, stemmedClause, rawClause);
        return isLocallyNegatedInClause(rawClause, anchorIdx, anchorIdx) ? 'negated' : 'affirmed';
      }
    }
  }

  if (!matched) {
    if (isRepeatConcept) {
      const spMatch = clause.match(SINGLE_PURCHASE_ANTONYM_RE);
      if (spMatch) {
        const before = clause.slice(Math.max(0, (spMatch.index ?? 0) - 25), spMatch.index ?? 0);
        if (!/\b(not|no|never|unlike|beyond|rather\s+than|instead\s+of)\b/i.test(before)) {
          return 'negated';
        }
      }
    }
    return 'absent';
  }

  const minIdx = Math.min(...matchedIndices);
  const maxIdx = Math.max(...matchedIndices);
  return isLocallyNegatedInClause(rawClause, minIdx, maxIdx) ? 'negated' : 'affirmed';
}

function evaluateConceptAcrossClauses(
  clauses: string[],
  conceptTokens: string[],
  allowStandaloneAnchor: boolean
): {
  affirmedClause?: string;
  negatedClause?: string;
} {
  let affirmedClause: string | undefined;
  let negatedClause: string | undefined;
  for (const clause of clauses) {
    const polarity = evaluateConceptInClause(clause, conceptTokens, allowStandaloneAnchor);
    if (polarity === 'affirmed' && !affirmedClause) affirmedClause = clause;
    if (polarity === 'negated' && !negatedClause) negatedClause = clause;
  }
  return { affirmedClause, negatedClause };
}

/**
 * Negation-safe anti-thesis / exclusion rule evaluator.
 * Properly distinguishes:
 *  - Negated-absence rules (e.g., "without repeat refills", "no IP ownership"):
 *      * Compliant startups that affirmatively HAVE the attribute -> matched: false
 *      * Stealth/sparse startups that are SILENT on the attribute -> matched: false (unknown != excluded)
 *      * Startups that EXPLICITLY confirm lacking the attribute -> matched: true
 *  - Compound conditional rules (e.g., "White-label dropshipping without IP"):
 *      * Startups affirmatively possessing the protective attribute -> matched: false
 *      * Startups matching the prohibited core AND lacking the attribute -> matched: true
 *  - Positive-prohibition rules (e.g., "Exclude dropshipping resellers", "No crypto"):
 *      * Startups explicitly negating the prohibited concept ("not dropshipping") -> matched: false
 *      * Startups affirmatively exhibiting the prohibited concept -> matched: true
 */
export function evaluateExclusionRuleSafely(
  text: string,
  ruleExpression: string
): ExclusionRuleMatchResult {
  const cleanText = (text ?? '').trim();
  const cleanRule = (ruleExpression ?? '').trim();
  if (!cleanText || !cleanRule) {
    return {
      matched: false,
      ruleType: 'positive_prohibition',
      reason: 'Empty text or rule expression; no exclusion triggered.',
    };
  }

  const clauses = splitIntoClauses(cleanText);

  // Strip imperative framing verb ("Exclude ...", "Avoid ...", "Do not invest in ...", "Hard pass on ...")
  const strippedRule = cleanRule
    .replace(/[’‘]/g, "'")
    .replace(
      /^(?:hard\s+pass\s*(?:on)?|do\s+not\s+invest\s*(?:in)?|not\s+interested\s*(?:in)?|exclude|excluding|avoid|avoiding|ban|prohibit|filter\s+out|reject)\s+/i,
      ''
    )
    .trim();

  // 1. Detect explicit absence marker inside rule: "[prefix] without/with no/with zero/lacking/lacks/missing <required>"
  const absenceMatch = strippedRule.match(
    /^(.*?)\b(?:without|with\s+no|with\s+zero|lacking|lacks|missing|devoid\s+of|that\s+(?:lack|lacks|do\s+not\s+have|don't\s+have|have\s+no|has\s+no)|who\s+(?:lack|lacks|do\s+not\s+have|have\s+no))\s+(.+)$/i
  );

  if (absenceMatch) {
    const rawPrefix = (absenceMatch[1] ?? '').trim();
    const rawRequired = (absenceMatch[2] ?? '').trim();
    const reqTokens = extractConceptTokens(rawRequired, true);
    const prefixTokens = extractConceptTokens(rawPrefix, false);
    const substantivePrefixTokens = prefixTokens.filter((t) => !GENERIC_ENTITY_STEMS.has(t));

    // Pure negated-absence rule (e.g., "without repeat refills", "exclude consumer brands without IP ownership")
    if (substantivePrefixTokens.length === 0) {
      const reqEval = evaluateConceptAcrossClauses(clauses, reqTokens, false);
      if (reqEval.affirmedClause) {
        return {
          matched: false,
          ruleType: 'negated_absence',
          reason: `Compliant: startup affirmatively demonstrates "${rawRequired}" ("${reqEval.affirmedClause.slice(0, 90)}").`,
        };
      }
      if (reqEval.negatedClause) {
        return {
          matched: true,
          ruleType: 'negated_absence',
          matchedClause: reqEval.negatedClause,
          reason: `Excluded: confirmed absence of "${rawRequired}" in "${reqEval.negatedClause.slice(0, 90)}".`,
        };
      }
      return {
        matched: false,
        ruleType: 'negated_absence',
        reason: `Unverified/silent on "${rawRequired}"; sparse data is never treated as a confirmed exclusion.`,
      };
    }

    // Compound conditional rule (e.g., "White-label dropshipping without IP",
    // "businesses reliant on deep discounting with zero repeat cohort proof")
    const reqEval = evaluateConceptAcrossClauses(clauses, reqTokens, false);
    if (reqEval.affirmedClause) {
      return {
        matched: false,
        ruleType: 'compound_conditional',
        reason: `Protected: startup affirmatively exhibits "${rawRequired}" ("${reqEval.affirmedClause.slice(0, 90)}"), so "${cleanRule}" does not apply.`,
      };
    }

    const coreEval = evaluateConceptAcrossClauses(clauses, substantivePrefixTokens, true);
    if (coreEval.affirmedClause && reqEval.negatedClause) {
      return {
        matched: true,
        ruleType: 'compound_conditional',
        matchedClause: `${coreEval.affirmedClause}; ${reqEval.negatedClause}`,
        reason: `Excluded: matched "${rawPrefix}" and confirmed absence of "${rawRequired}".`,
      };
    }

    const hasStandaloneProhibitedCore = substantivePrefixTokens.some((t) =>
      STANDALONE_PROHIBITED_ANCHORS.has(t)
    );
    if (coreEval.affirmedClause && hasStandaloneProhibitedCore && !reqEval.affirmedClause) {
      return {
        matched: true,
        ruleType: 'compound_conditional',
        matchedClause: coreEval.affirmedClause,
        reason: `Excluded: affirmatively matched prohibited model "${rawPrefix}" without countervailing "${rawRequired}".`,
      };
    }

    return {
      matched: false,
      ruleType: 'compound_conditional',
      reason: `Did not satisfy compound exclusion "${cleanRule}" with confirmed evidence.`,
    };
  }

  // 2. Detect leading "no <phrase>" / "zero <phrase>" / "non-<phrase>"
  const leadingNegMatch = strippedRule.match(/^(no|zero|non[-\s])\s*(.+)$/i);
  if (leadingNegMatch) {
    const marker = leadingNegMatch[1].toLowerCase().trim();
    const targetPhrase = leadingNegMatch[2].trim();
    const isDesiredAttribute =
      marker === 'zero' ||
      (POSITIVE_ATTRIBUTE_RE.test(targetPhrase) && !NEGATIVE_QUALIFIER_RE.test(targetPhrase));

    if (isDesiredAttribute) {
      const reqTokens = extractConceptTokens(targetPhrase, true);
      const reqEval = evaluateConceptAcrossClauses(clauses, reqTokens, false);
      if (reqEval.affirmedClause) {
        return {
          matched: false,
          ruleType: 'negated_absence',
          reason: `Compliant: startup affirmatively demonstrates "${targetPhrase}" ("${reqEval.affirmedClause.slice(0, 90)}").`,
        };
      }
      if (reqEval.negatedClause) {
        return {
          matched: true,
          ruleType: 'negated_absence',
          matchedClause: reqEval.negatedClause,
          reason: `Excluded: confirmed absence of "${targetPhrase}" in "${reqEval.negatedClause.slice(0, 90)}".`,
        };
      }
      return {
        matched: false,
        ruleType: 'negated_absence',
        reason: `Unverified/silent on "${targetPhrase}"; sparse data is never treated as a confirmed exclusion.`,
      };
    }

    // Leading "no <prohibited category>" (e.g., "no crypto", "no dropshipping", "no white-label traders")
    return evaluatePositiveProhibitionItems(clauses, targetPhrase);
  }

  // 3. Standard positive prohibition rule (may contain comma/and/or separated prohibited items)
  return evaluatePositiveProhibitionItems(clauses, strippedRule);
}

function evaluatePositiveProhibitionItems(
  clauses: string[],
  prohibitedListExpr: string
): ExclusionRuleMatchResult {
  const items = prohibitedListExpr
    .split(/(?:\s*[,;/]\s*|\s+\band\b\s+|\s+\bor\b\s+)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  for (const item of items) {
    const conceptTokens = extractConceptTokens(item, true);
    if (conceptTokens.length === 0) continue;
    const evalRes = evaluateConceptAcrossClauses(clauses, conceptTokens, true);
    if (evalRes.affirmedClause) {
      return {
        matched: true,
        ruleType: 'positive_prohibition',
        matchedClause: evalRes.affirmedClause,
        reason: `Excluded: affirmatively matched prohibited pattern "${item}" in "${evalRes.affirmedClause.slice(0, 90)}".`,
      };
    }
  }

  return {
    matched: false,
    ruleType: 'positive_prohibition',
    reason: 'No prohibited anti-thesis pattern affirmatively matched.',
  };
}

/**
 * Boolean convenience wrapper for negation-safe exclusion matching.
 * Guarantees rules like "no repeat refills" or "without IP ownership" NEVER produce
 * false-positive rejections on compliant startups or silent/stealth profiles.
 */
export function matchesExclusionRuleSafely(text: string, ruleExpression: string): boolean {
  return evaluateExclusionRuleSafely(text, ruleExpression).matched;
}

/* -------------------------------------------------------------------------- */
/* Stealth-Protected Rubric Re-Ranking With Per-Company Rank-Shift Reasoning  */
/* -------------------------------------------------------------------------- */

export interface RerankedCompanyRecord extends ScoredCompanyRecord {
  previousRank: number;
  newRank: number;
  rankDelta: number; // positive = moved UP in rank
  previousCentreScore: number;
  scoreDelta: number;
  rankShiftExplanation: string;
  stealthProtected: boolean;
  stealthProtectionNote?: string;
}

export function rerankCompaniesWithRubric(
  companies: ScoredCompanyRecord[],
  criteria: RubricCriterion[],
  options?: {
    exclusions?: MandateGate[];
    shortlistThreshold?: number;
    safeBucketFloor?: number;
  }
): RerankedCompanyRecord[] {
  const normalized = normalizeRubricCriteria(criteria);
  const thresholds = resolveRubricThresholds(options);

  // Capture baseline ranks cleanly from prior ordering/scores without mutating input array
  const baselineIndex = new Map<string, number>();
  companies.forEach((c, idx) => baselineIndex.set(c.id, idx));
  const baselineSorted = [...companies].sort((a, b) => {
    if (b.centreScore !== a.centreScore) return b.centreScore - a.centreScore;
    if (b.knownWeightPct !== a.knownWeightPct) return b.knownWeightPct - a.knownWeightPct;
    return (baselineIndex.get(a.id) ?? 0) - (baselineIndex.get(b.id) ?? 0);
  });
  const prevRankById = new Map<string, number>();
  baselineSorted.forEach((c, idx) => prevRankById.set(c.id, idx + 1));

  // Rescore strictly from KNOWN criteria only — identical stealth/unknown protection to V4!
  const rescored = companies.map((comp) => {
    const res = scoreCompanyWithRubric(comp.scores, normalized);
    // Preserve stealth protection identically to V4: unknown ('U') criteria NEVER drag down centreScore,
    // and any company with sparseDataProtected or <50% known weight retains explicit stealth protection.
    const stealthProtected = Boolean(comp.sparseDataProtected || res.knownWeightPct < 50);
    const stealthProtectionNote = stealthProtected
      ? `Stealth / sparse-data protection active (${res.knownWeightPct}% rubric weight observed): unknown criteria (U) are excluded from centre score (${res.centreScore}) and widen uncertainty bounds [${res.minScore}–${res.maxScore}] instead of penalizing quality.`
      : undefined;

    // Optional negation-safe exclusion check when custom exclusions are passed
    let exclusionHitReason: string | undefined;
    if (options?.exclusions?.length) {
      const companyText = [comp.companyName, comp.subCategory, comp.revenueSummary, comp.fundingSummary]
        .filter(Boolean)
        .join('. ');
      for (const rule of options.exclusions) {
        const evalExcl = evaluateExclusionRuleSafely(companyText, rule.expression);
        if (evalExcl.matched) {
          exclusionHitReason = `${rule.label}: ${evalExcl.reason}`;
          break;
        }
      }
    }

    return {
      comp,
      previousRank: prevRankById.get(comp.id) ?? 1,
      previousCentreScore: comp.centreScore,
      res,
      stealthProtected,
      stealthProtectionNote,
      exclusionHitReason,
    };
  });

  rescored.sort((a, b) => {
    if (b.res.centreScore !== a.res.centreScore) return b.res.centreScore - a.res.centreScore;
    if (b.res.knownWeightPct !== a.res.knownWeightPct) {
      return b.res.knownWeightPct - a.res.knownWeightPct;
    }
    return a.comp.companyName.localeCompare(b.comp.companyName);
  });

  return rescored.map((entry, idx) => {
    const newRank = idx + 1;
    const rankDelta = entry.previousRank - newRank;
    const scoreDelta = entry.res.centreScore - entry.previousCentreScore;

    // Identify top known rubric drivers (highest weighted contributions) and unknown criteria
    const knownDrivers = normalized
      .filter((c) => typeof entry.comp.scores[c.key] === 'number' && c.weightPct > 0)
      .sort((a, b) => {
        const contribA = Number(entry.comp.scores[a.key]) * a.weightPct;
        const contribB = Number(entry.comp.scores[b.key]) * b.weightPct;
        return contribB - contribA;
      })
      .slice(0, 2)
      .map((c) => `${c.key}=${entry.comp.scores[c.key]}/5 (${c.weightPct}% wt)`);

    const unknownKeys = normalized
      .filter((c) => entry.comp.scores[c.key] === 'U' || entry.comp.scores[c.key] === undefined)
      .map((c) => c.key);

    const movePhrase =
      rankDelta > 0
        ? `Moved up ${rankDelta} spot(s) (#${entry.previousRank}→#${newRank})`
        : rankDelta < 0
          ? `Moved down ${Math.abs(rankDelta)} spot(s) (#${entry.previousRank}→#${newRank})`
          : `Held rank #${newRank}`;

    const scorePhrase =
      scoreDelta > 0
        ? `centre score +${scoreDelta} pts (${entry.previousCentreScore}→${entry.res.centreScore})`
        : scoreDelta < 0
          ? `centre score ${scoreDelta} pts (${entry.previousCentreScore}→${entry.res.centreScore})`
          : `centre score steady at ${entry.res.centreScore}`;

    const driverPhrase =
      knownDrivers.length > 0
        ? `driven by ${knownDrivers.join(' & ')}`
        : 'with 0% known rubric weight (unrated pending primary diligence)';

    const protectionPhrase = entry.stealthProtected
      ? `; stealth/unknown protection preserved (${unknownKeys.length > 0 ? `${unknownKeys.join(', ')} kept as U` : `${entry.res.knownWeightPct}% coverage`}, band [${entry.res.minScore}–${entry.res.maxScore}])`
      : '';

    const bandContext =
      entry.res.centreScore >= thresholds.shortlistThreshold
        ? ` [>=${thresholds.shortlistThreshold} shortlist bar]`
        : entry.res.centreScore >= thresholds.safeBucketFloor
          ? ` [borderline ${thresholds.safeBucketFloor}–${thresholds.shortlistThreshold - 1} band]`
          : '';

    const exclSuffix = entry.exclusionHitReason ? ` | Exclusion hit: ${entry.exclusionHitReason}` : '';

    const rankShiftExplanation = `${movePhrase}; ${scorePhrase} ${driverPhrase}${protectionPhrase}${bandContext}${exclSuffix}.`;

    return {
      ...entry.comp,
      centreScore: entry.res.centreScore,
      minScore: entry.res.minScore,
      maxScore: entry.res.maxScore,
      knownWeightPct: entry.res.knownWeightPct,
      sparseDataProtected: entry.stealthProtected,
      previousRank: entry.previousRank,
      newRank,
      rankDelta,
      previousCentreScore: entry.previousCentreScore,
      scoreDelta,
      rankShiftExplanation,
      stealthProtected: entry.stealthProtected,
      stealthProtectionNote: entry.stealthProtectionNote,
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Mandate Document Extractor (Plain Text / Markdown / PDF via unpdf)         */
/* Proposes structured criteria for explicit user confirmation — never silent */
/* -------------------------------------------------------------------------- */

export interface ProposedMandateExtraction {
  sourceFilename: string;
  extractedChars: number;
  proposedFundParameters: Partial<FundParameters>;
  proposedMandatoryGates: MandateGate[];
  proposedSoftPreferences: MandateGate[];
  proposedExclusions: MandateGate[];
  proposedExploratoryHypotheses: MandateGate[];
  proposedUnknownCriteria: MandateGate[];
  proposedWeightHints: Partial<Record<RubricCriterionKey, number>>;
  requiresHumanConfirmation: true;
  extractionNotes: string[];
}

export async function extractTextFromUploadedBuffer(
  buffer: Buffer,
  filename: string
): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) {
    const { extractText } = await import('unpdf');
    const uint8 = new Uint8Array(buffer);
    const extracted = await extractText(uint8, { mergePages: true });
    const rawText = (extracted as { text?: string | string[] }).text;
    return typeof rawText === 'string'
      ? rawText
      : Array.isArray(rawText)
        ? rawText.join('\n')
        : '';
  }
  return buffer.toString('utf-8');
}

export function extractMandateProposalFromText(
  rawText: string,
  sourceFilename = 'pasted-mandate.txt'
): ProposedMandateExtraction {
  const text = rawText.trim();
  const notes: string[] = [];

  const isInr = /₹|\binr\b|\bcr\b|\bcrore/i.test(text);
  const currency: CurrencyCode = isInr ? 'INR_CR' : 'USD_M';
  const proposedFundParameters: Partial<FundParameters> = {
    currency,
    currencySymbol: isInr ? '₹' : '$',
    unitLabel: isInr ? 'cr' : 'M',
  };

  // Detect check size
  const inrCheck = text.match(/(?:cheque|check|ticket)[^.\n]{0,40}?₹\s*(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?\s*cr/i);
  const usdCheck = text.match(/(?:cheque|check|ticket)[^.\n]{0,40}?\$\s*(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?\s*m/i);
  if (inrCheck) {
    proposedFundParameters.checkSize = Number(inrCheck[2] || inrCheck[1]);
    notes.push(`Detected target check size: ₹${proposedFundParameters.checkSize} cr.`);
  } else if (usdCheck) {
    proposedFundParameters.checkSize = Number(usdCheck[2] || usdCheck[1]);
    notes.push(`Detected target check size: $${proposedFundParameters.checkSize}M.`);
  }

  // Detect valuation ceiling / entry post-money
  const valMatch = text.match(/(?:valuation|post[- ]money|under|below|cap)[^.\n]{0,35}?(?:₹|\$)\s*(\d+(?:\.\d+)?)\s*(?:cr|m)/i);
  if (valMatch) {
    proposedFundParameters.entryPostMoney = Number(valMatch[1]);
    notes.push(`Detected valuation reference: ${isInr ? '₹' : '$'}${valMatch[1]} ${isInr ? 'cr' : 'M'}.`);
  }

  // Detect target revenue scale
  const scaleMatch = text.match(/(?:path to|scale to|reach|target)[^.\n]{0,30}?(?:₹|\$)\s*(\d[\d,]*)\s*(?:cr|m)/i);
  if (scaleMatch) {
    proposedFundParameters.targetRevenueScale = Number(scaleMatch[1].replace(/,/g, ''));
    notes.push(`Detected target revenue scale: ${isInr ? '₹' : '$'}${proposedFundParameters.targetRevenueScale} ${isInr ? 'cr' : 'M'}.`);
  }

  // Detect stage & geography
  const stageMatches: string[] = [];
  if (/\bpre[-\s]?seed\b/i.test(text)) stageMatches.push('Pre-Seed');
  if (/\b(?<!pre[-\s])seed\b/i.test(text)) stageMatches.push('Seed');
  if (/\bseries\s*a\b/i.test(text)) stageMatches.push('Series A');
  if (stageMatches.length > 0) proposedFundParameters.stageFocus = stageMatches.join(' / ');

  const geoMatches: string[] = [];
  if (/\bindia\b/i.test(text)) geoMatches.push('India');
  if (/\b(us|u\.s\.|united states|north america)\b/i.test(text)) geoMatches.push('US');
  if (/\b(europe|uk|eu)\b/i.test(text)) geoMatches.push('Europe');
  if (/\b(southeast asia|sea|singapore)\b/i.test(text)) geoMatches.push('Southeast Asia');
  if (geoMatches.length > 0) proposedFundParameters.geographyFocus = geoMatches.join(', ');

  const proposedMandatoryGates: MandateGate[] = [];
  const proposedSoftPreferences: MandateGate[] = [];
  const proposedExclusions: MandateGate[] = [];
  const proposedExploratoryHypotheses: MandateGate[] = [];
  const proposedUnknownCriteria: MandateGate[] = [];

  const sentences = text
    .split(/(?:[.!?\n;]+)/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  let idx = 1;
  for (const sentence of sentences) {
    const lower = sentence.toLowerCase();
    // Anti-thesis / Exclusion rules (handles both direct exclusions and negated-absence clauses cleanly!)
    if (
      /\b(exclude|excluding|no\s+(?:traders|makers|crypto|b2b|hardware|dropshipping|agencies|gambling|white[- ]label|resellers|repeat\s+refills?|ip\s+ownership)|without\s+(?:repeat\s+refills?|ip\s+ownership|proprietary\s+ip|retention)|avoid|hard\s+pass|do\s+not\s+invest|not\s+interested)\b/i.test(
        lower
      )
    ) {
      proposedExclusions.push({
        id: `prop_excl_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'exclusion',
        expression: sentence.slice(0, 180),
        rationale: `Extracted exclusion clause from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(hypothesis|exploratory|contrarian|option|optional|experiment|test\s+whether)\b/i.test(lower)) {
      proposedExploratoryHypotheses.push({
        id: `prop_hyp_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'exploratory_hypothesis',
        expression: sentence.slice(0, 180),
        rationale: `Extracted exploratory hypothesis from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(unknown|unverified|confirm|verify\s+in\s+diligence|not\s+disclosed|missing\s+data)\b/i.test(lower)) {
      proposedUnknownCriteria.push({
        id: `prop_unk_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'unknown_criterion',
        expression: sentence.slice(0, 180),
        rationale: `Extracted diligence unknown from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(must|mandatory|minimum|at\s+least|require|gross\s+margin|payback|repeat|ltv)\b/i.test(lower)) {
      proposedMandatoryGates.push({
        id: `prop_gate_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'mandatory_gate',
        expression: sentence.slice(0, 180),
        rationale: `Extracted mandatory requirement from ${sourceFilename}.`,
        source: sourceFilename,
      });
      continue;
    }

    if (/\b(prefer|ideally|favor|favour|bonus|india[- ]led|export[- ]optional|early[- ]stage)\b/i.test(lower)) {
      proposedSoftPreferences.push({
        id: `prop_pref_${idx++}`,
        label: sentence.slice(0, 56),
        ruleType: 'soft_preference',
        expression: sentence.slice(0, 180),
        rationale: `Extracted soft preference from ${sourceFilename}.`,
        source: sourceFilename,
      });
    }
  }

  // Weight hints based on thematic emphasis in the document
  const proposedWeightHints: Partial<Record<RubricCriterionKey, number>> = {
    RQ: 20,
    MO: 20,
    UE: /unit\s+economics|repeat|ltv|cac|margin|retention/i.test(text) ? 20 : 15,
    CA: /moat|defensibility|patent|ip|switching\s+cost/i.test(text) ? 15 : 15,
    FM: /founder/i.test(text) ? 10 : 10,
    DA: /distribution|quick\s+commerce|offline|channel|gtm/i.test(text) ? 10 : 10,
    VF: /valuation|entry\s+price|fund\s+fit|cheque/i.test(text) ? 10 : 10,
  };

  if (proposedMandatoryGates.length === 0 && proposedExclusions.length === 0) {
    notes.push('Document contained few explicit hard-gate keywords; review and add mandatory gates before confirming.');
  } else {
    notes.push(
      `Proposed ${proposedMandatoryGates.length} mandatory gate(s), ${proposedSoftPreferences.length} soft preference(s), ${proposedExclusions.length} exclusion(s), and ${proposedExploratoryHypotheses.length} exploratory hypothesis(es).`
    );
  }

  return {
    sourceFilename,
    extractedChars: text.length,
    proposedFundParameters,
    proposedMandatoryGates: proposedMandatoryGates.slice(0, 8),
    proposedSoftPreferences: proposedSoftPreferences.slice(0, 8),
    proposedExclusions: proposedExclusions.slice(0, 8),
    proposedExploratoryHypotheses: proposedExploratoryHypotheses.slice(0, 6),
    proposedUnknownCriteria: proposedUnknownCriteria.slice(0, 6),
    proposedWeightHints,
    requiresHumanConfirmation: true,
    extractionNotes: notes,
  };
}

/* -------------------------------------------------------------------------- */
/* Persistent Per-Org Rubric CRUD via Normalized domain_records               */
/* -------------------------------------------------------------------------- */

const RUBRIC_RECORD_TYPE = 'investment_rubric';

export async function listOrgRubrics(principal: RequestPrincipal): Promise<ConfigurableInvestmentRubric[]> {
  const rows = await listDomainRecords<ConfigurableInvestmentRubric>(principal, RUBRIC_RECORD_TYPE);
  return rows.map((r) => {
    const thresholds = resolveRubricThresholds(r.payload);
    return {
      ...r.payload,
      shortlistThreshold: thresholds.shortlistThreshold,
      safeBucketFloor: thresholds.safeBucketFloor,
    };
  });
}

export async function getOrgRubric(
  principal: RequestPrincipal,
  rubricId: string
): Promise<ConfigurableInvestmentRubric | null> {
  const row = await getDomainRecord<ConfigurableInvestmentRubric>(principal, RUBRIC_RECORD_TYPE, rubricId);
  if (!row?.payload) return null;
  const thresholds = resolveRubricThresholds(row.payload);
  return {
    ...row.payload,
    shortlistThreshold: thresholds.shortlistThreshold,
    safeBucketFloor: thresholds.safeBucketFloor,
  };
}

export async function saveOrgRubric(
  principal: RequestPrincipal,
  input: Partial<ConfigurableInvestmentRubric> & { name: string }
): Promise<ConfigurableInvestmentRubric> {
  const now = new Date().toISOString();
  const existing = input.id ? await getOrgRubric(principal, input.id) : null;

  const base = existing ?? createDefaultRubric({ orgId: principal.orgId, createdBy: principal.email });
  const nextVersion = existing ? existing.version + 1 : 1;
  const thresholds = resolveRubricThresholds({
    shortlistThreshold: input.shortlistThreshold ?? base.shortlistThreshold,
    safeBucketFloor: input.safeBucketFloor ?? base.safeBucketFloor,
  });

  const nextRubric: ConfigurableInvestmentRubric = {
    ...base,
    ...input,
    id: existing?.id ?? input.id ?? `rub_${crypto.randomBytes(5).toString('hex')}`,
    orgId: principal.orgId,
    name: input.name.trim() || base.name,
    version: nextVersion,
    fundParameters: createDefaultFundParameters({
      ...base.fundParameters,
      ...(input.fundParameters ?? {}),
    }),
    criteria: normalizeRubricCriteria(input.criteria ?? base.criteria),
    shortlistThreshold: thresholds.shortlistThreshold,
    safeBucketFloor: thresholds.safeBucketFloor,
    mandatoryGates: input.mandatoryGates ?? base.mandatoryGates,
    softPreferences: input.softPreferences ?? base.softPreferences,
    exclusions: input.exclusions ?? base.exclusions,
    unknownCriteria: input.unknownCriteria ?? base.unknownCriteria,
    exploratoryHypotheses: input.exploratoryHypotheses ?? base.exploratoryHypotheses,
    createdBy: existing?.createdBy ?? principal.email,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  if (existing) {
    nextRubric.diffFromPrevious = diffRubricVersions(existing, nextRubric);
  }

  await upsertDomainRecord(principal, RUBRIC_RECORD_TYPE, nextRubric.id, nextRubric);
  return nextRubric;
}
