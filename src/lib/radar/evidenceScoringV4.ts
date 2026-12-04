// Project Ascension V4 — Evidence-Based Investment Scoring 2.0
// Replaces ALL keyword & GitHub-star scoring shortcuts (ZERO stars >= 1000 boosting RQ!).
// Implements:
//  1. Five strictly separate dimensions: opportunityQuality, evidenceConfidence, fundFit,
//     researchCompleteness, and investmentActionability.
//  2. Criterion-level evidence evaluation returning score, scoreRange, confidence,
//     epistemicClassesUsed, missingInformation, and scoreChangeConditions.
//  3. Stealth startup protection: unknowns NEVER drag down opportunityQuality.
//  4. Rank uncertainty intervals & statistical overlap flagging (statisticallyDistinguishable).
//  5. Transparent team manual overrides & team disagreement flagging persisted in startup_rankings.

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import { EPISTEMIC_CLASS_META, type EpistemicClassV4 } from '../platform/evidenceGraph';
import type { RequestPrincipal } from '../platform/types';
import { normalizeRubricCriteria } from './rubricStudio';
import type {
  CriterionScoreValue,
  InvestmentRubric,
  RubricCriterion,
  RubricCriterionKey,
  ScoredCompanyRecord,
} from './v3Types';
import type {
  CompanyEvidenceScoreV4,
  CriterionEvidenceEvaluationV4,
  FundDnaMandateV4,
  RankOverlapGuardV4,
  TeamScoreOverrideV4,
  UniverseScoringReportV4,
} from './v4Types';

export type {
  CompanyEvidenceScoreV4,
  CriterionEvidenceEvaluationV4,
  RankOverlapGuardV4,
  TeamScoreOverrideV4,
  UniverseScoringReportV4,
};

export interface CompanyCriterionEvidencePacketV4 {
  criterionKey: RubricCriterionKey;
  evidenceId: string;
  epistemicClass: EpistemicClassV4;
  summary: string;
  /** Structured assessed rating 1..5 backed by actual diligence/filing evidence (NEVER GitHub stars for RQ!). */
  assessedRating: 1 | 2 | 3 | 4 | 5;
  sourceUrl?: string;
  isDeveloperTelemetryOnly?: boolean;
}

export interface CompanyScoringSubjectV4 {
  id: string;
  companyName: string;
  sector: string;
  subCategory?: string;
  stage: string;
  geography: string;
  websiteUrl?: string;
  githubRepo?: string;
  isStealth?: boolean;
  businessSummary?: string;
  founderSummary?: string;
  /** Explicit criterion-backed evidence items — criteria with NO evidence remain strictly 'U'! */
  evidencePackets: CompanyCriterionEvidencePacketV4[];
  /** Optional explicit known facts for Fund DNA gate checks */
  verifiedAttributes?: {
    ownsBrandOrIp?: boolean | null;
    grossMarginPct?: number | null;
    entryPostMoney?: number | null;
    annualRevenue?: number | null;
    isExcludedCategory?: boolean;
    excludedCategoryReason?: string;
  };
  /** Optional team overrides / disagreements */
  teamOverrides?: TeamScoreOverrideV4[];
}

function roundTo(val: number, decimals = 1): number {
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

function epistemicConfidenceWeight(cls: EpistemicClassV4): number {
  switch (cls) {
    case 'independently_verified_fact':
      return 95;
    case 'primary_source_statement':
      return 82;
    case 'company_reported_information':
      return 58;
    case 'founder_reported_information':
      return 50;
    case 'secondary_estimate':
      return 45;
    case 'analytical_inference':
      return 40;
    case 'user_provided_assumption':
      return 60;
    case 'hypothetical_scenario':
      return 25;
    case 'unknown_information':
    default:
      return 0;
  }
}

function epistemicScoreSpread(cls: EpistemicClassV4): number {
  const tier = EPISTEMIC_CLASS_META[cls]?.tier ?? 9;
  if (tier <= 1) return 0.25;
  if (tier === 2) return 0.5;
  if (tier <= 4) return 0.85;
  return 1.15;
}

function missingInfoTemplateForCriterion(key: RubricCriterionKey): string[] {
  switch (key) {
    case 'RQ':
      return ['Audited or statutory net revenue (separated from GMV)', 'Monthly net revenue growth & profitability reconciliation'];
    case 'MO':
      return ['Verified bottom-up addressable SAM in core geography', 'Customer willingness-to-pay validation'];
    case 'UE':
      return ['Audited SKU/account gross margin', '12-month full-price cohort repeat / NRR and blended CAC'];
    case 'CA':
      return ['Granted IP / proprietary data or formulation evidence', 'Organic vs paid customer demand split'];
    case 'FM':
      return ['Structured founder diligence interviews', 'At least 4 back-channel operator/customer references'];
    case 'DA':
      return ['Channel-level contribution P&L (after take-rates & ads)', 'Working capital & receivable days schedule'];
    case 'VF':
      return ['Verified cap table & live round entry post-money', 'Pro-forma ownership & reserve return check'];
    default:
      return ['Primary diligence evidence required'];
  }
}

function scoreChangeConditionsForCriterion(key: RubricCriterionKey): string[] {
  switch (key) {
    case 'RQ':
      return [
        'Upgrade to 4–5 if audited/bank-reconciled net revenue confirms sustained growth and healthy net realization.',
        'Downgrade to 1–2 if reported GMV masks heavy discounting or stalled net revenue.',
      ];
    case 'MO':
      return [
        'Upgrade to 4–5 if bottom-up SAM and primary WTP survey confirm multi-year runway.',
        'Downgrade to 1–2 if niche ceiling caps realistic leader SOM below fund scale.',
      ];
    case 'UE':
      return [
        'Upgrade to 4–5 if audited cohort repeat & gross margin deliver >= 3.0x blended LTV:CAC.',
        'Downgrade to 1–2 if contribution margin turns negative after fulfilment, returns, or platform fees.',
      ];
    case 'CA':
      return [
        'Upgrade to 4–5 if verified organic share >= 40% or patented/switching-cost lock-in is demonstrated.',
        'Downgrade to 1–2 if fast-followers replicate hero product within months.',
      ];
    case 'FM':
      return [
        'Upgrade to 4–5 upon strong domain operator references and verified execution depth.',
        'Downgrade to 1–2 if references flag execution gaps or team misalignment.',
      ];
    case 'DA':
      return [
        'Upgrade to 4–5 if multi-channel economics stay contribution-positive with disciplined cash cycle.',
        'Downgrade to 1–2 if dependent on a single paid ad or high-take-rate platform.',
      ];
    case 'VF':
      return [
        'Upgrade to 4–5 if entry post-money clears >= 3.0x probability-weighted MOIC at target check.',
        'Downgrade to 1–2 if entry valuation compresses expected MOIC below fund hurdle.',
      ];
    default:
      return ['Re-evaluate upon receipt of verified primary evidence.'];
  }
}

/**
 * Evaluates a single company across all rubric criteria using ONLY genuine evidence packets
 * (STRICTLY ZERO GitHub-star/keyword shortcuts!) and computes the 5 independent V4 dimensions.
 */
export function evaluateCompanyEvidenceV4(params: {
  subject: CompanyScoringSubjectV4;
  rubric: InvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
}): CompanyEvidenceScoreV4 {
  const { subject, rubric, fundDna } = params;
  const criteria: RubricCriterion[] = normalizeRubricCriteria(
    fundDna?.weightedCriteria?.length ? fundDna.weightedCriteria : rubric.criteria
  );
  const overrides = subject.teamOverrides ?? [];

  const packetsByCrit = new Map<RubricCriterionKey, CompanyCriterionEvidencePacketV4[]>();
  for (const pkt of subject.evidencePackets) {
    // CRITICAL AUDIT GUARD: Developer telemetry (GitHub stars / commits) is NEVER allowed to score RQ (Revenue Quality)!
    if (pkt.criterionKey === 'RQ' && pkt.isDeveloperTelemetryOnly) {
      continue;
    }
    const list = packetsByCrit.get(pkt.criterionKey) ?? [];
    list.push(pkt);
    packetsByCrit.set(pkt.criterionKey, list);
  }

  // Group overrides by criterion to detect team disagreements
  const overridesByCrit = new Map<RubricCriterionKey, TeamScoreOverrideV4[]>();
  for (const ov of overrides) {
    const list = overridesByCrit.get(ov.criterionKey) ?? [];
    list.push(ov);
    overridesByCrit.set(ov.criterionKey, list);
  }

  const teamDisagreements: CompanyEvidenceScoreV4['teamDisagreements'] = [];
  let knownWeight = 0;
  let totalWeight = 0;
  let weightedKnownQuality = 0;
  let weightedMinSum = 0;
  let weightedMaxSum = 0;
  let weightedConfidenceSum = 0;
  let knownCriteriaCount = 0;

  const criterionEvaluations: CriterionEvidenceEvaluationV4[] = criteria.map((crit) => {
    const w = Math.max(0, crit.weightPct);
    totalWeight += w;

    const pkts = packetsByCrit.get(crit.key) ?? [];
    const critOverrides = overridesByCrit.get(crit.key) ?? [];

    // Check team disagreement if >= 2 numeric overrides differ by >= 2 points
    const numericOverrides = critOverrides.filter((o) => typeof o.overriddenScore === 'number');
    if (numericOverrides.length >= 2) {
      const vals = numericOverrides.map((o) => Number(o.overriddenScore));
      const spread = Math.max(...vals) - Math.min(...vals);
      if (spread >= 2) {
        teamDisagreements.push({
          criterionKey: crit.key,
          scoresByReviewer: numericOverrides.map((o) => ({
            reviewerEmail: o.reviewerEmail,
            score: o.overriddenScore,
          })),
          spread,
          note: `Team disagreement on ${crit.label} (${spread}-point spread across ${numericOverrides.length} reviewers) — escalate to IC debate.`,
        });
      }
    }

    const latestOverride = critOverrides.length > 0 ? critOverrides[critOverrides.length - 1] : undefined;

    if (pkts.length === 0 && !latestOverride) {
      // Strictly 'U' — NEVER guessed, NEVER boosted by GitHub stars or keywords!
      weightedMinSum += 1 * w;
      weightedMaxSum += 5 * w;
      return {
        criterionKey: crit.key,
        criterionLabel: crit.label,
        weightPct: w,
        score: 'U',
        scoreRange: [1, 5],
        confidence: 0,
        epistemicClassesUsed: ['unknown_information'],
        supportingEvidenceIds: [],
        evidenceSummary: `No verified or primary evidence available yet for ${crit.label}; scored strictly as Unknown (U).`,
        missingInformation: missingInfoTemplateForCriterion(crit.key),
        scoreChangeConditions: scoreChangeConditionsForCriterion(crit.key),
        overriddenByTeam: false,
      };
    }

    // Compute evidence-weighted rating across packets
    let rawNumericScore: number;
    let avgConfidence: number;
    let spread: number;
    let classesUsed: EpistemicClassV4[];
    let evidenceIds: string[];
    let summary: string;

    if (pkts.length > 0) {
      let ratingWeightSum = 0;
      let ratingAcc = 0;
      let confAcc = 0;
      let minSpread = 1.5;

      for (const p of pkts) {
        const cw = Math.max(15, epistemicConfidenceWeight(p.epistemicClass));
        ratingAcc += p.assessedRating * cw;
        ratingWeightSum += cw;
        confAcc += cw;
        minSpread = Math.min(minSpread, epistemicScoreSpread(p.epistemicClass));
      }
      rawNumericScore = Math.max(1, Math.min(5, Math.round(ratingAcc / ratingWeightSum)));
      // Multi-source corroboration slightly increases confidence (capped at 96)
      const corroborationBonus = pkts.length >= 2 ? Math.min(12, (pkts.length - 1) * 6) : 0;
      avgConfidence = Math.min(96, Math.round(confAcc / pkts.length + corroborationBonus));
      spread = pkts.length >= 2 ? Math.max(0.25, minSpread - 0.15) : minSpread;
      classesUsed = Array.from(new Set(pkts.map((p) => p.epistemicClass)));
      evidenceIds = pkts.map((p) => p.evidenceId);
      summary = pkts.map((p) => p.summary).join(' | ').slice(0, 320);
    } else {
      rawNumericScore = typeof latestOverride!.overriddenScore === 'number' ? latestOverride!.overriddenScore : 3;
      avgConfidence = 55;
      spread = 0.75;
      classesUsed = ['user_provided_assumption'];
      evidenceIds = [];
      summary = `Team override by ${latestOverride!.reviewerEmail}: ${latestOverride!.rationale}`;
    }

    const finalScore: CriterionScoreValue = latestOverride
      ? latestOverride.overriddenScore
      : (rawNumericScore as 1 | 2 | 3 | 4 | 5);

    if (finalScore === 'U') {
      weightedMinSum += 1 * w;
      weightedMaxSum += 5 * w;
      return {
        criterionKey: crit.key,
        criterionLabel: crit.label,
        weightPct: w,
        score: 'U',
        scoreRange: [1, 5],
        confidence: 0,
        epistemicClassesUsed: classesUsed,
        supportingEvidenceIds: evidenceIds,
        evidenceSummary: `Team override reset ${crit.label} to Unknown (U): ${latestOverride?.rationale || ''}`,
        missingInformation: missingInfoTemplateForCriterion(crit.key),
        scoreChangeConditions: scoreChangeConditionsForCriterion(crit.key),
        overriddenByTeam: true,
      };
    }

    const low = roundTo(Math.max(1, finalScore - spread), 2);
    const high = roundTo(Math.min(5, finalScore + spread), 2);
    knownWeight += w;
    knownCriteriaCount += 1;
    weightedKnownQuality += finalScore * w;
    weightedMinSum += low * w;
    weightedMaxSum += high * w;
    weightedConfidenceSum += avgConfidence * w;

    const missingInfo =
      classesUsed.every((c) => c === 'independently_verified_fact')
        ? []
        : [`Independent third-party corroboration still needed for ${crit.label} (currently ${classesUsed.join(', ')}).`];

    return {
      criterionKey: crit.key,
      criterionLabel: crit.label,
      weightPct: w,
      score: finalScore,
      scoreRange: [low, high],
      confidence: avgConfidence,
      epistemicClassesUsed: classesUsed,
      supportingEvidenceIds: evidenceIds,
      evidenceSummary: latestOverride
        ? `${summary} [Team override by ${latestOverride.reviewerEmail}: ${latestOverride.rationale}]`
        : summary,
      missingInformation: missingInfo,
      scoreChangeConditions: scoreChangeConditionsForCriterion(crit.key),
      overriddenByTeam: Boolean(latestOverride),
    };
  });

  const denom = totalWeight || 100;
  const knownWeightPct = Math.round((knownWeight / denom) * 100);

  // Dimension 1: Opportunity Quality — strictly computed from KNOWN criteria only (stealth startups NOT penalized!)
  const opportunityQuality: number | null =
    knownWeight > 0 ? Math.round((weightedKnownQuality / knownWeight) * 20) : null;

  const scoreBandLow = Math.round((weightedMinSum / denom) * 20);
  const scoreBandHigh = Math.round((weightedMaxSum / denom) * 20);

  // Dimension 2: Evidence Confidence — epistemic quality weighted across full rubric
  const evidenceConfidence =
    knownWeight > 0 ? Math.round((weightedConfidenceSum / denom)) : 0;

  // Dimension 4: Research Completeness — % of rubric weight & criteria backed by evidence
  const criteriaRatioPct = Math.round((knownCriteriaCount / Math.max(1, criteria.length)) * 100);
  const researchCompleteness = Math.round(knownWeightPct * 0.7 + criteriaRatioPct * 0.3);

  // Dimension 3: Fund Fit — evaluate against Fund DNA / Rubric gates, stage, geography, exclusions
  const gateChecks: CompanyEvidenceScoreV4['gateChecks'] = [];
  const attrs = subject.verifiedAttributes ?? {};
  const targetStages = fundDna?.parameters.stageFocus ?? [rubric.fundParameters.stageFocus];
  const targetGeos = fundDna?.parameters.geographyFocus ?? [rubric.fundParameters.geographyFocus];
  const gmFloor = fundDna?.parameters.grossMarginFloorPct ?? 50;
  const valCap = fundDna?.parameters.entryValuationCap ?? rubric.fundParameters.entryPostMoney * 1.25;

  const stageMatches = targetStages.some((st) =>
    subject.stage.toLowerCase().includes(st.toLowerCase().split(/\s+/)[0] || '') ||
    st.toLowerCase().includes(subject.stage.toLowerCase())
  );
  gateChecks.push({
    gateId: 'gate_stage',
    label: 'Stage Mandate Alignment',
    status: subject.stage ? (stageMatches ? 'passed' : 'failed') : 'unknown_unverified',
    note: subject.stage
      ? stageMatches
        ? `${subject.stage} aligns with mandate (${targetStages.join(', ')}).`
        : `${subject.stage} sits outside core stage focus (${targetStages.join(', ')}).`
      : 'Stage not disclosed.',
  });

  const geoMatches = targetGeos.some(
    (g) =>
      g.toLowerCase().includes('global') ||
      subject.geography.toLowerCase().includes(g.toLowerCase().split(/\s+/)[0] || '') ||
      g.toLowerCase().includes(subject.geography.toLowerCase().split(/\s+/)[0] || '')
  );
  gateChecks.push({
    gateId: 'gate_geography',
    label: 'Geography Mandate Alignment',
    status: subject.geography ? (geoMatches ? 'passed' : 'failed') : 'unknown_unverified',
    note: geoMatches
      ? `${subject.geography} aligns with mandate (${targetGeos.join(', ')}).`
      : `${subject.geography} sits outside core geography focus (${targetGeos.join(', ')}).`,
  });

  if (attrs.isExcludedCategory) {
    gateChecks.push({
      gateId: 'gate_exclusion',
      label: 'Anti-Thesis Exclusion Guard',
      status: 'failed',
      note: attrs.excludedCategoryReason || 'Triggered Fund DNA anti-thesis exclusion.',
    });
  } else {
    gateChecks.push({
      gateId: 'gate_exclusion',
      label: 'Anti-Thesis Exclusion Guard',
      status: 'passed',
      note: 'No hard anti-thesis exclusion triggered.',
    });
  }

  gateChecks.push({
    gateId: 'gate_gross_margin_floor',
    label: `Gross Margin Floor (>= ${gmFloor}%)`,
    status:
      typeof attrs.grossMarginPct === 'number'
        ? attrs.grossMarginPct >= gmFloor
          ? 'passed'
          : 'failed'
        : 'unknown_unverified',
    note:
      typeof attrs.grossMarginPct === 'number'
        ? `Observed GM ${attrs.grossMarginPct}% vs ${gmFloor}% floor.`
        : `Gross margin unverified — gated on founder data room.`,
  });

  gateChecks.push({
    gateId: 'gate_entry_valuation',
    label: `Entry Valuation Ceiling (<= ${valCap})`,
    status:
      typeof attrs.entryPostMoney === 'number'
        ? attrs.entryPostMoney <= valCap
          ? 'passed'
          : 'failed'
        : 'unknown_unverified',
    note:
      typeof attrs.entryPostMoney === 'number'
        ? `Entry post-money ${attrs.entryPostMoney} vs ${valCap} ceiling.`
        : 'Current round valuation unverified.',
  });

  const failedGates = gateChecks.filter((g) => g.status === 'failed');
  const passedGates = gateChecks.filter((g) => g.status === 'passed');
  let fundFit = 50;
  if (attrs.isExcludedCategory) {
    fundFit = 5;
  } else {
    const decided = passedGates.length + failedGates.length;
    fundFit = decided > 0 ? Math.round((passedGates.length / decided) * 100) : 50;
    if (failedGates.length > 0) fundFit = Math.min(fundFit, 45);
  }

  // Stealth Startup Protection:
  // If a startup has sparse public disclosure (< 50% known weight or explicitly marked stealth),
  // preserve its Opportunity Quality (never penalize unknowns) and flag stealth protection!
  const stealthProtected = Boolean(subject.isStealth || knownWeightPct < 50);
  const stealthProtectionNote = stealthProtected
    ? `Stealth / sparse-data protection active (${knownWeightPct}% rubric weight observed): unknown criteria are NEVER scored as zero and do NOT reduce Opportunity Quality (${opportunityQuality ?? 'N/A'}); uncertainty is expressed strictly through Score Band [${scoreBandLow}–${scoreBandHigh}] and Research Completeness (${researchCompleteness}%).`
    : undefined;

  // Dimension 5: Investment Actionability — combines quality, fit, confidence & team alignment
  const baseQual = opportunityQuality ?? 40;
  const disagreementPenalty = teamDisagreements.length * 8;
  const investmentActionability = attrs.isExcludedCategory
    ? 5
    : Math.max(
        5,
        Math.min(
          100,
          Math.round(baseQual * 0.35 + fundFit * 0.3 + evidenceConfidence * 0.2 + researchCompleteness * 0.15 - disagreementPenalty)
        )
      );

  return {
    companyId: subject.id,
    companyName: subject.companyName,
    rank: 0, // assigned during universe ranking
    dimensions: {
      opportunityQuality,
      evidenceConfidence,
      fundFit,
      researchCompleteness,
      investmentActionability,
    },
    scoreBandLow,
    scoreBandHigh,
    knownWeightPct,
    stealthProtected,
    stealthProtectionNote,
    criterionEvaluations,
    gateChecks,
    overrides,
    teamDisagreements,
  };
}

/**
 * Evaluates & ranks a full startup universe with statistical rank-overlap guards.
 * Adjacent ranked companies whose [scoreBandLow, scoreBandHigh] bands overlap are explicitly
 * marked `statisticallyDistinguishable: false`.
 */
export function evaluateCompanyUniverseV4(params: {
  subjects: CompanyScoringSubjectV4[];
  rubric: InvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
}): UniverseScoringReportV4 {
  const scored = params.subjects.map((subject) =>
    evaluateCompanyEvidenceV4({
      subject,
      rubric: params.rubric,
      fundDna: params.fundDna,
    })
  );

  // Rank primarily by opportunityQuality (stealth-safe!), then fundFit, then evidenceConfidence
  scored.sort((a, b) => {
    const qA = a.dimensions.opportunityQuality ?? -1;
    const qB = b.dimensions.opportunityQuality ?? -1;
    if (qB !== qA) return qB - qA;
    if (b.dimensions.fundFit !== a.dimensions.fundFit) return b.dimensions.fundFit - a.dimensions.fundFit;
    if (b.dimensions.evidenceConfidence !== a.dimensions.evidenceConfidence) {
      return b.dimensions.evidenceConfidence - a.dimensions.evidenceConfidence;
    }
    return a.companyName.localeCompare(b.companyName);
  });

  scored.forEach((item, idx) => {
    item.rank = idx + 1;
  });

  // Statistical significance / rank-overlap guards across adjacent ranked pairs
  const rankOverlapGuards: RankOverlapGuardV4[] = [];
  for (let i = 0; i < scored.length - 1; i += 1) {
    const a = scored[i];
    const b = scored[i + 1];
    const overlapLow = Math.max(a.scoreBandLow, b.scoreBandLow);
    const overlapHigh = Math.min(a.scoreBandHigh, b.scoreBandHigh);
    const overlapPoints = Math.max(0, overlapHigh - overlapLow);
    const distinguishable = overlapPoints === 0 && a.scoreBandLow > b.scoreBandHigh;
    rankOverlapGuards.push({
      companyAId: a.companyId,
      companyAName: a.companyName,
      companyBId: b.companyId,
      companyBName: b.companyName,
      bandA: [a.scoreBandLow, a.scoreBandHigh],
      bandB: [b.scoreBandLow, b.scoreBandHigh],
      overlapPoints,
      statisticallyDistinguishable: distinguishable,
      explanation: distinguishable
        ? `${a.companyName} [${a.scoreBandLow}–${a.scoreBandHigh}] strictly dominates ${b.companyName} [${b.scoreBandLow}–${b.scoreBandHigh}] with zero band overlap.`
        : `RANK OVERLAP (${overlapPoints} pts): ${a.companyName} [${a.scoreBandLow}–${a.scoreBandHigh}] and ${b.companyName} [${b.scoreBandLow}–${b.scoreBandHigh}] are NOT statistically distinguishable until missing diligence criteria resolve.`,
    });
  }

  return {
    scoredAt: new Date().toISOString(),
    rubricId: params.rubric.id,
    rubricVersion: params.rubric.version,
    zeroKeywordStarShortcuts: true,
    rankedCompanies: scored,
    rankOverlapGuards,
    stealthProtectedCount: scored.filter((s) => s.stealthProtected).length,
    methodologyNote:
      'Evidence Scoring 2.0 separates Opportunity Quality, Evidence Confidence, Fund Fit, Research Completeness, and Investment Actionability. Unknown criteria remain U (never boosted by GitHub stars or keywords), stealth startups retain unbiased quality scores, and overlapping score bands are flagged as statistically indistinguishable.',
  };
}

/** Converts a V4 CompanyEvidenceScoreV4 cleanly into a backward-compatible V3 ScoredCompanyRecord. */
export function mapV4ScoreToLegacyCompanyRecord(
  subject: CompanyScoringSubjectV4,
  v4Score: CompanyEvidenceScoreV4,
  sourceUrls: string[] = []
): ScoredCompanyRecord {
  const scores = Object.fromEntries(
    v4Score.criterionEvaluations.map((e) => [e.criterionKey, e.score])
  ) as Record<RubricCriterionKey, CriterionScoreValue>;

  const conf =
    v4Score.dimensions.evidenceConfidence >= 75
      ? 'High'
      : v4Score.dimensions.evidenceConfidence >= 50
        ? 'Medium'
        : v4Score.dimensions.evidenceConfidence >= 25
          ? 'Low'
          : 'Very low';

  const funnelStatus: ScoredCompanyRecord['funnelStatus'] =
    v4Score.dimensions.fundFit <= 10
      ? 'eliminated_scope'
      : v4Score.knownWeightPct === 0
        ? 'insufficient_data'
        : v4Score.rank <= 2
          ? 'diligence_priority'
          : 'shortlist';

  return {
    id: subject.id,
    companyName: subject.companyName,
    sector: subject.sector,
    subCategory: subject.subCategory || subject.sector,
    stage: subject.stage,
    geography: subject.geography,
    websiteUrl: subject.websiteUrl,
    githubRepo: subject.githubRepo,
    funnelStatus,
    scores,
    centreScore: v4Score.dimensions.opportunityQuality ?? 50,
    minScore: v4Score.scoreBandLow,
    maxScore: v4Score.scoreBandHigh,
    knownWeightPct: v4Score.knownWeightPct,
    evidenceConfidence: conf,
    sparseDataProtected: v4Score.stealthProtected,
    revenueSummary:
      subject.businessSummary ||
      'Public/supplied discovery profile — audited net revenue requires founder data room verification.',
    fundingSummary: 'Cap table and round terms unverified — confirm directly with founders.',
    evidenceTags: Array.from(
      new Set(
        subject.evidencePackets.map((p) =>
          p.epistemicClass === 'independently_verified_fact'
            ? 'V'
            : p.epistemicClass === 'founder_reported_information' ||
                p.epistemicClass === 'company_reported_information'
              ? 'F'
              : 'S'
        )
      )
    ),
    knownUnknowns: Array.from(
      new Set(v4Score.criterionEvaluations.flatMap((c) => c.missingInformation))
    ).slice(0, 6),
    sourceUrls,
  };
}

/** Creates a transparent TeamScoreOverrideV4 and recomputes the company score without erasing original evidence. */
export function applyTeamOverrideAndRecompute(params: {
  subject: CompanyScoringSubjectV4;
  rubric: InvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
  criterionKey: RubricCriterionKey;
  overriddenScore: CriterionScoreValue;
  reviewerEmail: string;
  reviewerRole: string;
  rationale: string;
}): {
  override: TeamScoreOverrideV4;
  updatedSubject: CompanyScoringSubjectV4;
  updatedScore: CompanyEvidenceScoreV4;
} {
  const before = evaluateCompanyEvidenceV4({
    subject: params.subject,
    rubric: params.rubric,
    fundDna: params.fundDna,
  });
  const origEval = before.criterionEvaluations.find((e) => e.criterionKey === params.criterionKey);
  const originalScore: CriterionScoreValue = origEval?.score ?? 'U';

  const priorOverridesOnCrit = (params.subject.teamOverrides ?? []).filter(
    (o) => o.criterionKey === params.criterionKey && typeof o.overriddenScore === 'number'
  );
  const disagreementFlag =
    typeof params.overriddenScore === 'number' &&
    ((typeof originalScore === 'number' && Math.abs(params.overriddenScore - originalScore) >= 2) ||
      priorOverridesOnCrit.some(
        (o) => Math.abs(params.overriddenScore as number - (o.overriddenScore as number)) >= 2
      ));

  const override: TeamScoreOverrideV4 = {
    id: `ov_${crypto.randomBytes(5).toString('hex')}`,
    companyId: params.subject.id,
    criterionKey: params.criterionKey,
    reviewerEmail: params.reviewerEmail,
    reviewerRole: params.reviewerRole,
    originalScore,
    overriddenScore: params.overriddenScore,
    rationale: params.rationale.trim() || 'Manual partner judgment override',
    disagreementFlag,
    createdAt: new Date().toISOString(),
  };

  const updatedSubject: CompanyScoringSubjectV4 = {
    ...params.subject,
    teamOverrides: [...(params.subject.teamOverrides ?? []), override],
  };

  const updatedScore = evaluateCompanyEvidenceV4({
    subject: updatedSubject,
    rubric: params.rubric,
    fundDna: params.fundDna,
  });

  return { override, updatedSubject, updatedScore };
}

/** Persists V4 5-axis startup rankings into normalized `startup_rankings` table. */
export async function persistStartupRankingsV4(
  principal: RequestPrincipal,
  researchProjectId: string,
  report: UniverseScoringReportV4
): Promise<number> {
  if (report.rankedCompanies.length === 0) return 0;
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  let count = 0;

  const BATCH_SIZE = 8;
  for (let i = 0; i < report.rankedCompanies.length; i += BATCH_SIZE) {
    const batch = report.rankedCompanies.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map((row) => {
        const id = `srk_${crypto.randomBytes(6).toString('hex')}`;
        return db.query(
          `INSERT INTO startup_rankings (
            id, org_id, research_project_id, rubric_id, rubric_version, company_id,
            opportunity_quality, evidence_confidence, fund_fit, research_completeness,
            investment_actionability, score_band_low, score_band_high,
            criterion_evaluations_json, overrides_json, created_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [
            id,
            principal.orgId,
            researchProjectId,
            report.rubricId,
            report.rubricVersion,
            row.companyId,
            row.dimensions.opportunityQuality,
            row.dimensions.evidenceConfidence,
            row.dimensions.fundFit,
            row.dimensions.researchCompleteness,
            row.dimensions.investmentActionability,
            row.scoreBandLow,
            row.scoreBandHigh,
            JSON.stringify(row.criterionEvaluations),
            JSON.stringify(row.overrides),
            now,
          ]
        );
      })
    );
    count += batch.length;
  }
  return count;
}
