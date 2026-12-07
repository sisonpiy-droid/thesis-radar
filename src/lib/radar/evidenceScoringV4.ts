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
import {
  evaluateExclusionRuleSafely,
  normalizeRubricCriteria,
  resolveRubricThresholds,
  type ConfigurableInvestmentRubric,
} from './rubricStudio';
import type {
  CriterionScoreValue,
  RubricCriterion,
  RubricCriterionKey,
  ScoredCompanyRecord,
} from './v3Types';
import type {
  CompanyDecisionRationaleV5,
  CompanyEvidenceScoreV4,
  CriterionEvidenceEvaluationV4,
  FundDnaMandateV4,
  RankOverlapGuardV4,
  TeamScoreOverrideV4,
  UniverseScoringReportV4,
} from './v4Types';

export type {
  CompanyDecisionRationaleV5,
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

const NON_DEV_TELEMETRY_CRITERIA = new Set<RubricCriterionKey>(['RQ', 'UE', 'CA']);

const PURE_VANITY_TELEMETRY_RE =
  /\b(github\s+stars?|gh\s+stars?|hacker\s*news\s+(?:points?|upvotes?)|hn\s+(?:points?|upvotes?)|social\s+followers?|twitter\s+followers?|instagram\s+followers?|product\s*hunt\s+upvotes?)\b/i;

const COMMERCIAL_OR_MOAT_EVIDENCE_RE =
  /\b(revenue|arr\b|mrr\b|audited|filing|statutory|ebitda|profit|gross\s+margin|contribution\s+margin|cohort|repeat|refill|nrr\b|cac\b|ltv\b|payback|patent|proprietary\s+ip|granted\s+ip|switching\s+cost|organic\s+share|contract\s+value|acv\b)\b/i;

const TEAM_DISAGREEMENT_SPREAD_THRESHOLD = 1.5;

function isUnknownFieldValue(val?: string | null): boolean {
  if (!val) return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  return /^(unknown|undisclosed|unverified|n\/a|na|tbd|none|stealth|not\s+disclosed)$/i.test(
    trimmed
  );
}

function parseStageOrdinal(stageText: string): number | null {
  const s = stageText.toLowerCase();
  if (/\b(pre[-\s]?seed|idea|inception)\b/.test(s)) return 0;
  if (/\b(pre[-\s]?series\s*a|late\s+seed|seed\+)\b/.test(s)) return 1.5;
  if (/\bseed\b/.test(s)) return 1;
  if (/\bseries\s*a\+?\b/.test(s)) return 2;
  if (/\bseries\s*b\+?\b/.test(s)) return 3;
  if (/\bseries\s*c\+?\b/.test(s)) return 4;
  if (/\b(series\s*[d-z]|growth|late\s+stage|pre[-\s]?ipo|public)\b/.test(s)) return 5;
  return null;
}

function parseTargetStageBounds(targetStages: string[]): [number, number] | null {
  const ordinals: number[] = [];
  for (const raw of targetStages) {
    const parts = raw.split(/\s*(?:to|\/|,|-|–|—|\band\b)\s*/i).filter(Boolean);
    const candidates = [raw, ...parts];
    for (const part of candidates) {
      const ord = parseStageOrdinal(part);
      if (ord !== null) ordinals.push(ord);
    }
  }
  if (ordinals.length === 0) return null;
  return [Math.min(...ordinals), Math.max(...ordinals)];
}

function isStageSlightlyStretched(subjectStage: string, targetStages: string[]): boolean {
  const subjectOrd = parseStageOrdinal(subjectStage);
  const bounds = parseTargetStageBounds(targetStages);
  if (subjectOrd === null || !bounds) return false;
  const [minOrd, maxOrd] = bounds;
  if (subjectOrd >= minOrd && subjectOrd <= maxOrd) return false;
  const distance = subjectOrd > maxOrd ? subjectOrd - maxOrd : minOrd - subjectOrd;
  return distance <= 1;
}

function diligenceActionTemplateForCriterion(
  crit: CriterionEvidenceEvaluationV4,
  geography: string
): string {
  const geo = isUnknownFieldValue(geography) ? 'target geography' : geography;
  const wt = `${crit.weightPct}% wt`;
  switch (crit.criterionKey) {
    case 'RQ':
      return `Filing & Bank Check (RQ, ${wt}): Reconcile statutory filings / bank statements to verify net revenue (separated from GMV) and trailing 12-month growth.`;
    case 'MO':
      return `Bottom-Up SAM & Buyer Check (MO, ${wt}): Run bottom-up addressable market triangulation and 8–10 buyer willingness-to-pay calls in ${geo}.`;
    case 'UE':
      return `Founder Data Room Check (UE, ${wt}): Audit SKU/account gross margin schedule, 12-month full-price cohort repeat/NRR, and paid vs organic blended CAC.`;
    case 'CA':
      return `IP & Channel Moat Check (CA, ${wt}): Inspect granted patents/formulations or switching-cost proof and validate organic demand share via channel checks.`;
    case 'FM':
      return `Back-Channel Reference Check (FM, ${wt}): Complete structured founder diligence interviews plus 4 independent operator/customer references.`;
    case 'DA':
      return `Channel Contribution Check (DA, ${wt}): Pull channel-level contribution P&L (net of take-rates, ad wallets, returns) and receivable/inventory cycle days.`;
    case 'VF':
      return `Cap Table & Round Terms Check (VF, ${wt}): Verify live entry post-money valuation, pro-forma ownership, and reserve math against fund return hurdle.`;
    default:
      return `Primary Diligence Check (${crit.criterionKey}, ${wt}): Obtain primary third-party documentation to narrow the [${crit.scoreRange[0]}–${crit.scoreRange[1]}] score band.`;
  }
}

function formatEpistemicTag(classes: EpistemicClassV4[]): string {
  const primary = classes[0] ?? 'unknown_information';
  const meta = EPISTEMIC_CLASS_META[primary];
  return meta ? `[${meta.shortCode}] ${meta.label.split(' (')[0]}` : `[${primary}]`;
}

function buildCompanyDecisionRationaleV5(params: {
  subject: CompanyScoringSubjectV4;
  opportunityQuality: number | null;
  evidenceConfidence: number;
  fundFit: number;
  knownWeightPct: number;
  scoreBandLow: number;
  scoreBandHigh: number;
  stealthProtected: boolean;
  criterionEvaluations: CriterionEvidenceEvaluationV4[];
  gateChecks: CompanyEvidenceScoreV4['gateChecks'];
  overrides: TeamScoreOverrideV4[];
  teamDisagreements: CompanyEvidenceScoreV4['teamDisagreements'];
  shortlistThreshold: number;
  safeBucketFloor: number;
  targetStages: string[];
  valCap: number;
  stretchedGateIds: Set<string>;
}): CompanyDecisionRationaleV5 {
  const {
    subject,
    opportunityQuality,
    evidenceConfidence,
    fundFit,
    knownWeightPct,
    scoreBandLow,
    scoreBandHigh,
    stealthProtected,
    criterionEvaluations,
    gateChecks,
    overrides,
    teamDisagreements,
    shortlistThreshold,
    safeBucketFloor,
    targetStages,
    valCap,
    stretchedGateIds,
  } = params;

  const diligenceFloor = Math.max(safeBucketFloor + 1, Math.min(58, shortlistThreshold - 10));
  const failedGates = gateChecks.filter((g) => g.status === 'failed');
  const unknownGates = gateChecks.filter((g) => g.status === 'unknown_unverified');
  const hardExclusionFailed = failedGates.some((g) => g.gateId === 'gate_exclusion');
  const hardNonStretchFailures = failedGates.filter((g) => !stretchedGateIds.has(g.gateId));
  const stretchedFailures = failedGates.filter((g) => stretchedGateIds.has(g.gateId));

  // 1. Determine disposition strictly honoring epistemic & stealth-protection rules
  let disposition: CompanyDecisionRationaleV5['disposition'];
  let bringBackTrigger: string | undefined;

  if (hardExclusionFailed || hardNonStretchFailures.length > 0) {
    // 'rejected' ONLY if an explicit exclusion or hard mandatory gate failed with verified evidence
    disposition = 'rejected';
  } else if (stretchedFailures.length > 0) {
    // Valuation or stage cap is slightly stretched without hard exclusion/margin/geo failure
    if (opportunityQuality !== null && opportunityQuality < safeBucketFloor) {
      disposition = 'rejected';
    } else {
      disposition = 'safe_bucket';
      const valStretched = stretchedFailures.some((g) => g.gateId === 'gate_entry_valuation');
      const stageStretched = stretchedFailures.some((g) => g.gateId === 'gate_stage');
      if (valStretched && stageStretched) {
        bringBackTrigger = `Re-engage if entry post-money resets to <= ${valCap} (currently ${subject.verifiedAttributes?.entryPostMoney}) and partners approve a ${subject.stage} stage-mandate exception.`;
      } else if (valStretched) {
        bringBackTrigger = `Re-engage if live round entry post-money resets to <= ${valCap} (currently ${subject.verifiedAttributes?.entryPostMoney}) or partners approve a valuation-cap exception.`;
      } else {
        bringBackTrigger = `Re-engage if ${subject.companyName} fits a mandate-aligned stage (${targetStages.join('/')}) or fund approves a ${subject.stage} co-invest / secondary entry.`;
      }
    }
  } else if (
    opportunityQuality !== null &&
    opportunityQuality >= shortlistThreshold &&
    fundFit >= 60
  ) {
    // Zero failed mandatory gates, strong attractiveness, strong fund fit -> shortlisted
    // (even when evidenceConfidence is moderate — diligence checks are noted explicitly!)
    disposition = 'shortlisted';
  } else if (
    ((opportunityQuality !== null && opportunityQuality >= diligenceFloor) ||
      stealthProtected) &&
    (evidenceConfidence < 55 || unknownGates.length > 0 || opportunityQuality === null)
  ) {
    // Promising attractiveness or stealth-protected with zero failed gates where missing primary data is the bottleneck
    disposition = 'diligence_flag';
  } else {
    // Borderline quality (e.g. 45–57, or 58–67 with high confidence, or low observed quality with zero failed gates)
    // NEVER rejected without a failed mandatory gate / exclusion!
    disposition = 'safe_bucket';
    const weakestKnown = criterionEvaluations
      .filter((c) => typeof c.score === 'number' && c.score <= 2)
      .sort((a, b) => Number(a.score) - Number(b.score) || b.weightPct - a.weightPct)[0];
    const topUnknowns = criterionEvaluations
      .filter((c) => c.score === 'U')
      .sort((a, b) => b.weightPct - a.weightPct)
      .slice(0, 2)
      .map((c) => c.criterionKey);

    if (weakestKnown) {
      bringBackTrigger = `Bring back to shortlist if verified primary evidence lifts ${weakestKnown.criterionKey} (${weakestKnown.criterionLabel}) from ${weakestKnown.score}/5 to >= 4/5 and raises Opportunity Quality from ${opportunityQuality ?? 'unrated'} to >= ${shortlistThreshold}/100.`;
    } else if (topUnknowns.length > 0) {
      bringBackTrigger = `Bring back to shortlist once founder data room verifies ${topUnknowns.join(' & ')} and confirms Opportunity Quality >= ${shortlistThreshold}/100 with audited unit economics.`;
    } else {
      bringBackTrigger = `Bring back to shortlist if verified traction, repeat retention, or margin inflection lifts Opportunity Quality from ${opportunityQuality ?? 'unrated'} to >= ${shortlistThreshold}/100 within mandate gates.`;
    }
  }

  // 2. Top cited evidence-backed strength factors (score >= 4) with epistemic provenance
  const strengthCriteria = criterionEvaluations
    .filter((c) => typeof c.score === 'number' && c.score >= 4)
    .sort(
      (a, b) =>
        Number(b.score) - Number(a.score) ||
        b.weightPct - a.weightPct ||
        b.confidence - a.confidence
    );

  const strengthFactors = strengthCriteria.slice(0, 4).map((c) => {
    const epTag = formatEpistemicTag(c.epistemicClassesUsed);
    const cite =
      c.supportingEvidenceIds.length > 0
        ? `, evidence: ${c.supportingEvidenceIds.join(', ')}`
        : c.overriddenByTeam
          ? ', team override'
          : '';
    return `${c.criterionKey} — ${c.criterionLabel} (${c.score}/5, ${epTag}${cite}): ${c.evidenceSummary.slice(0, 180)}`;
  });

  // 3. Explicit risk & gap factors (failed gates, score <= 2, team disagreements, unverified gates, top unknowns)
  const riskOrGapFactors: string[] = [];

  for (const g of failedGates) {
    riskOrGapFactors.push(`Failed gate — ${g.label}: ${g.note}`);
  }

  const weakCriteria = criterionEvaluations
    .filter((c) => typeof c.score === 'number' && c.score <= 2)
    .sort((a, b) => Number(a.score) - Number(b.score) || b.weightPct - a.weightPct);
  for (const c of weakCriteria) {
    const epTag = formatEpistemicTag(c.epistemicClassesUsed);
    riskOrGapFactors.push(
      `Low criterion score — ${c.criterionKey} (${c.criterionLabel}: ${c.score}/5, ${epTag}): ${c.evidenceSummary.slice(0, 160)}`
    );
  }

  for (const d of teamDisagreements) {
    riskOrGapFactors.push(d.note);
  }

  // Surface significant single-reviewer divergence from automated evidence score if not already covered
  for (const ov of overrides) {
    if (
      ov.disagreementFlag &&
      !teamDisagreements.some((d) => d.criterionKey === ov.criterionKey)
    ) {
      riskOrGapFactors.push(
        `Partner override divergence on ${ov.criterionKey} (automated ${ov.originalScore} → ${ov.overriddenScore} by ${ov.reviewerEmail}): ${ov.rationale}`
      );
    }
  }

  for (const g of unknownGates) {
    riskOrGapFactors.push(`Unverified gate — ${g.label}: ${g.note}`);
  }

  const unknownCriteriaSorted = criterionEvaluations
    .filter((c) => c.score === 'U')
    .sort((a, b) => b.weightPct - a.weightPct);
  for (const c of unknownCriteriaSorted.slice(0, 3)) {
    riskOrGapFactors.push(
      `Unknown criterion — ${c.criterionKey} (${c.criterionLabel}, ${c.weightPct}% weight): Scored U pending verified primary evidence.`
    );
  }

  // 4. Crisp attractiveness vs confidence separation note
  let attractivenessVsConfidenceNote: string;
  if (opportunityQuality === null) {
    attractivenessVsConfidenceNote = `Investment Attractiveness is unrated (0% rubric weight observed) while Evidence Confidence is ${evidenceConfidence}/100 (band ${scoreBandLow}–${scoreBandHigh}); sparse public coverage reflects missing disclosure rather than low quality, so ${subject.companyName} is protected from premature rejection pending primary diligence.`;
  } else if (stealthProtected && opportunityQuality >= 60 && evidenceConfidence < 55) {
    attractivenessVsConfidenceNote = `High Investment Attractiveness (${opportunityQuality}/100) is strictly separated from low Evidence Confidence (${evidenceConfidence}/100, ${knownWeightPct}% rubric weight observed): this early-stage/stealth startup demonstrates strong attractiveness despite low public coverage, with missing data reflected solely in the [${scoreBandLow}–${scoreBandHigh}] uncertainty band rather than penalizing quality.`;
  } else if (opportunityQuality >= shortlistThreshold && evidenceConfidence < 55) {
    attractivenessVsConfidenceNote = `Strong Investment Attractiveness (${opportunityQuality}/100) contrasts with moderate-to-low Evidence Confidence (${evidenceConfidence}/100 across ${knownWeightPct}% weighted criteria); independent primary verification is required to tighten the [${scoreBandLow}–${scoreBandHigh}] uncertainty band without discounting observed quality.`;
  } else if (opportunityQuality >= shortlistThreshold && evidenceConfidence >= 55) {
    attractivenessVsConfidenceNote = `Investment Attractiveness (${opportunityQuality}/100) is substantiated by solid Evidence Confidence (${evidenceConfidence}/100 across ${knownWeightPct}% weighted criteria), producing a tighter [${scoreBandLow}–${scoreBandHigh}] uncertainty band.`;
  } else if (opportunityQuality < shortlistThreshold && evidenceConfidence >= 55) {
    attractivenessVsConfidenceNote = `Evidence Confidence is solid (${evidenceConfidence}/100 across ${knownWeightPct}% weighted criteria), indicating that moderate/constrained Investment Attractiveness (${opportunityQuality}/100, band ${scoreBandLow}–${scoreBandHigh}) reflects verified fundamentals rather than sparse public coverage.`;
  } else {
    attractivenessVsConfidenceNote = `Investment Attractiveness (${opportunityQuality}/100) and Evidence Confidence (${evidenceConfidence}/100, ${knownWeightPct}% weighted criteria) reflect early partial visibility${stealthProtected ? ' under stealth/sparse-data protection' : ''}; wide [${scoreBandLow}–${scoreBandHigh}] bounds mean primary checks could materially shift conviction.`;
  }

  // 5. Top 2–3 concrete founder/filing/channel checks that narrow uncertainty bands most
  const actionCandidates: Array<{ priority: number; text: string; key: string }> = [];

  // Team disagreements demand immediate IC calibration checks
  for (const d of teamDisagreements) {
    const crit = criterionEvaluations.find((c) => c.criterionKey === d.criterionKey);
    actionCandidates.push({
      priority: 1000 + (crit?.weightPct ?? 10) * d.spread,
      key: `disagree_${d.criterionKey}`,
      text: `IC Disagreement Resolution (${d.criterionKey}, ${d.spread}-pt partner spread): Pull primary source documentation to reconcile divergent reviewer ratings before committee vote.`,
    });
  }

  // Rank criteria by band-width contribution: (scoreRange[1] - scoreRange[0]) * weightPct
  const criteriaByUncertainty = [...criterionEvaluations].sort((a, b) => {
    const spanA = (a.scoreRange[1] - a.scoreRange[0]) * a.weightPct;
    const spanB = (b.scoreRange[1] - b.scoreRange[0]) * b.weightPct;
    if (spanB !== spanA) return spanB - spanA;
    return b.weightPct - a.weightPct;
  });

  for (const crit of criteriaByUncertainty) {
    const span = crit.scoreRange[1] - crit.scoreRange[0];
    if (span <= 0 && actionCandidates.length >= 2) continue;
    const priority =
      span * crit.weightPct + (crit.score === 'U' ? 50 : 0) + (crit.confidence < 60 ? 15 : 0);
    actionCandidates.push({
      priority,
      key: crit.criterionKey,
      text: diligenceActionTemplateForCriterion(crit, subject.geography),
    });
  }

  actionCandidates.sort((a, b) => b.priority - a.priority);
  const nextDiligenceActions: string[] = [];
  const seenKeys = new Set<string>();
  for (const act of actionCandidates) {
    if (seenKeys.has(act.key)) continue;
    seenKeys.add(act.key);
    nextDiligenceActions.push(act.text);
    if (nextDiligenceActions.length >= 3) break;
  }
  while (nextDiligenceActions.length < 2) {
    nextDiligenceActions.push(
      nextDiligenceActions.length === 0
        ? 'Founder Data Room Check: Request audited P&L, cohort retention table, and cap table to independently verify core metrics.'
        : 'Independent Channel & Customer Check: Conduct 5–8 blind buyer/channel interviews to validate organic demand and net realization.'
    );
  }

  // 6. Crisp 1-sentence VC partner headlineReason
  let headlineReason: string;
  if (disposition === 'shortlisted') {
    const leadStrength = strengthCriteria[0]
      ? ` led by ${strengthCriteria[0].criterionKey} (${strengthCriteria[0].score}/5)`
      : '';
    const diligenceCaveat =
      evidenceConfidence < 65 || unknownGates.length > 0
        ? `; primary verification checks remain required (Evidence Confidence ${evidenceConfidence}/100)`
        : '';
    headlineReason = `Shortlisted for IC diligence with strong Investment Attractiveness (${opportunityQuality}/100) and Fund Fit (${fundFit}/100) across zero failed mandatory gates${leadStrength}${diligenceCaveat}.`;
  } else if (disposition === 'diligence_flag') {
    const qualLabel =
      opportunityQuality !== null ? `${opportunityQuality}/100` : 'unrated pending disclosure';
    headlineReason = `Flagged for primary diligence (not rejected) because ${stealthProtected ? 'stealth/early-stage ' : ''}attractiveness (${qualLabel}) is bottlenecked by sparse primary data (Evidence Confidence ${evidenceConfidence}/100, ${knownWeightPct}% coverage) rather than any failed mandate gate.`;
  } else if (disposition === 'safe_bucket') {
    if (stretchedFailures.length > 0) {
      const stretchLabels = stretchedFailures.map((g) => g.label).join(' & ');
      headlineReason = `Placed in Safe Bucket because ${stretchLabels} is slightly stretched despite viable fundamentals (${opportunityQuality !== null ? `${opportunityQuality}/100` : 'partial'} attractiveness), with a concrete bring-back trigger attached.`;
    } else {
      headlineReason = `Placed in Safe Bucket with borderline Investment Attractiveness (${opportunityQuality ?? 'unrated'}/100 vs ${shortlistThreshold} shortlist bar) and zero failed hard mandate gates, tracked under an explicit bring-back trigger.`;
    }
  } else {
    const failedLabels = failedGates.map((g) => g.label).join('; ');
    headlineReason = `Rejected after failing verified mandatory ${failedGates.length === 1 ? 'gate' : 'gates'} (${failedLabels}), overriding ${opportunityQuality !== null ? `${opportunityQuality}/100` : 'unrated'} attractiveness.`;
  }

  const passedGates = gateChecks.filter((g) => g.status === 'passed');
  const semanticTokens = Array.from(
    new Set(
      `${subject.sector} ${subject.subCategory || ''}`
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3)
    )
  );
  const descBlob = `${subject.companyName} ${subject.subCategory || ''} ${subject.businessSummary || ''}`.toLowerCase();
  const conceptHits = semanticTokens.filter((t) => descBlob.includes(t)).length;
  const conceptOverlapScore =
    semanticTokens.length > 0 ? Math.min(100, Math.round((conceptHits / Math.min(semanticTokens.length, 4)) * 75 + 25)) : 60;
  const thesisAlignmentScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        fundFit * 0.55 +
          conceptOverlapScore * 0.25 +
          (opportunityQuality ?? 55) * 0.2 -
          failedGates.length * 18
      )
    )
  );

  const whyItMatched: string[] = [];
  if (passedGates.length > 0) {
    whyItMatched.push(
      `Cleared ${passedGates.length} mandate gate(s): ${passedGates.slice(0, 3).map((g) => g.label).join('; ')}.`
    );
  }
  for (const sf of strengthFactors.slice(0, 2)) {
    whyItMatched.push(sf);
  }
  if (conceptHits > 0) {
    whyItMatched.push(
      `Direct sector & positioning alignment with "${subject.sector}" (${subject.geography}${subject.stage ? `, ${subject.stage}` : ''}).`
    );
  }
  if (whyItMatched.length === 0) {
    whyItMatched.push(
      `Matched sector discovery scope for "${subject.sector}" (${subject.geography}); primary diligence required to substantiate thesis fit.`
    );
  }

  const whyItDidNotMatch: string[] = [];
  for (const g of failedGates) {
    whyItDidNotMatch.push(`Mandate gate failed — ${g.label}: ${g.note}`);
  }
  for (const c of weakCriteria.slice(0, 2)) {
    whyItDidNotMatch.push(`Weak ${c.criterionKey} (${c.criterionLabel}: ${c.score}/5): ${c.evidenceSummary.slice(0, 140)}`);
  }
  if (whyItDidNotMatch.length === 0 && disposition !== 'shortlisted') {
    whyItDidNotMatch.push(
      disposition === 'diligence_flag'
        ? `Held pending primary verification — Evidence Confidence is ${evidenceConfidence}/100 across ${knownWeightPct}% weighted criteria.`
        : `Opportunity Quality (${opportunityQuality ?? 'unrated'}/100) sits below shortlist cutoff (${shortlistThreshold}/100).`
    );
  }

  const positiveSignals = [
    ...strengthFactors.slice(0, 3),
    ...passedGates.slice(0, 2).map((g) => `Mandate gate passed: ${g.label}`),
  ];
  const negativeSignals = [
    ...failedGates.map((g) => `Failed gate: ${g.label} (${g.note})`),
    ...weakCriteria.slice(0, 2).map((c) => `Low ${c.criterionKey} (${c.score}/5): ${c.criterionLabel}`),
  ];
  const missingInformation = Array.from(
    new Set(
      criterionEvaluations
        .flatMap((c) => c.missingInformation)
        .filter(Boolean)
    )
  ).slice(0, 6);
  const keyAssumptions = [
    ...(stealthProtected
      ? ['Sparse-data protection applied: unverified criteria are held as U with uncertainty bounds rather than penalized as zeroes.']
      : []),
    ...(unknownGates.length > 0
      ? [`${unknownGates.length} mandate gate(s) remain unverified pending primary disclosure (${unknownGates.slice(0, 3).map((g) => g.label).join(', ')}).`]
      : []),
    `Weighted across ${criterionEvaluations.length} configurable rubric criteria (shortlist >= ${shortlistThreshold}, safe bucket >= ${safeBucketFloor}).`,
  ];
  const confidenceLevel: 'High' | 'Medium' | 'Low' | 'Very low' =
    evidenceConfidence >= 75
      ? 'High'
      : evidenceConfidence >= 50
        ? 'Medium'
        : evidenceConfidence >= 25
          ? 'Low'
          : 'Very low';

  return {
    disposition,
    headlineReason,
    strengthFactors,
    riskOrGapFactors: riskOrGapFactors.slice(0, 8),
    attractivenessVsConfidenceNote,
    nextDiligenceActions,
    thesisAlignmentScore,
    whyItMatched: whyItMatched.slice(0, 4),
    whyItDidNotMatch: whyItDidNotMatch.slice(0, 4),
    positiveSignals: positiveSignals.slice(0, 5),
    negativeSignals: negativeSignals.slice(0, 5),
    missingInformation,
    keyAssumptions,
    confidenceLevel,
    ...(bringBackTrigger ? { bringBackTrigger } : {}),
  };
}

/**
 * Evaluates a single company across all rubric criteria using ONLY genuine evidence packets
 * (STRICTLY ZERO GitHub-star/HN-point/keyword shortcuts!) and computes the 5 independent V4 dimensions
 * plus the full explainable V5 partner decision rationale (`decisionRationaleV5`).
 */
export function evaluateCompanyEvidenceV4(params: {
  subject: CompanyScoringSubjectV4;
  rubric: ConfigurableInvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
}): CompanyEvidenceScoreV4 {
  const { subject, rubric, fundDna } = params;
  const criteria: RubricCriterion[] = normalizeRubricCriteria(
    fundDna?.weightedCriteria?.length ? fundDna.weightedCriteria : rubric.criteria
  );
  const thresholds = resolveRubricThresholds(rubric);
  const overrides = subject.teamOverrides ?? [];

  // Enforce non-empty recorded reason on every manual partner override
  for (const ov of overrides) {
    const reasonText = (
      ov.rationale ??
      (ov as TeamScoreOverrideV4 & { reason?: string }).reason ??
      ''
    ).trim();
    if (!reasonText) {
      throw new Error(
        `Manual partner score override on ${ov.criterionKey} by ${ov.reviewerEmail || 'unknown reviewer'} requires a non-empty recorded reason.`
      );
    }
  }

  const packetsByCrit = new Map<RubricCriterionKey, CompanyCriterionEvidencePacketV4[]>();
  for (const pkt of subject.evidencePackets) {
    // CRITICAL AUDIT GUARD: Developer telemetry / GitHub stars / HN points / social vanity
    // are NEVER allowed to boost RQ (Revenue Quality), UE (Unit Economics), or CA (Competitive Advantage)!
    if (NON_DEV_TELEMETRY_CRITERIA.has(pkt.criterionKey)) {
      if (pkt.isDeveloperTelemetryOnly) {
        continue;
      }
      if (
        PURE_VANITY_TELEMETRY_RE.test(pkt.summary) &&
        !COMMERCIAL_OR_MOAT_EVIDENCE_RE.test(pkt.summary)
      ) {
        continue;
      }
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

    // Check team disagreement whenever >= 2 distinct reviewers have numeric spread >= 1.5
    const latestByReviewer = new Map<string, { reviewerEmail: string; score: number }>();
    for (const o of critOverrides) {
      if (typeof o.overriddenScore === 'number') {
        latestByReviewer.set(o.reviewerEmail.trim().toLowerCase(), {
          reviewerEmail: o.reviewerEmail,
          score: Number(o.overriddenScore),
        });
      }
    }
    const distinctReviewerScores = Array.from(latestByReviewer.values());
    let reviewerBandRange: [number, number] | null = null;
    if (distinctReviewerScores.length >= 2) {
      const vals = distinctReviewerScores.map((r) => r.score);
      const minVal = Math.min(...vals);
      const maxVal = Math.max(...vals);
      const spread = roundTo(maxVal - minVal, 2);
      if (spread >= TEAM_DISAGREEMENT_SPREAD_THRESHOLD) {
        reviewerBandRange = [Math.max(1, minVal), Math.min(5, maxVal)];
        teamDisagreements.push({
          criterionKey: crit.key,
          scoresByReviewer: distinctReviewerScores.map((r) => ({
            reviewerEmail: r.reviewerEmail,
            score: r.score as CriterionScoreValue,
          })),
          spread,
          note: `Team disagreement on ${crit.label} (${spread}-point spread across ${distinctReviewerScores.length} reviewers) — escalate to IC debate.`,
        });
      }
    }

    const latestOverride = critOverrides.length > 0 ? critOverrides[critOverrides.length - 1] : undefined;
    const latestReason = latestOverride
      ? (
          latestOverride.rationale ??
          (latestOverride as TeamScoreOverrideV4 & { reason?: string }).reason ??
          ''
        ).trim()
      : '';

    if (pkts.length === 0 && !latestOverride) {
      // Strictly 'U' — NEVER guessed, NEVER boosted by GitHub stars, HN points, or keywords!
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

    // Compute evidence-weighted rating across packets (preserving original automated score even when overridden!)
    let automatedScore: CriterionScoreValue = 'U';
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
      automatedScore = Math.max(1, Math.min(5, Math.round(ratingAcc / ratingWeightSum))) as 1 | 2 | 3 | 4 | 5;
      // Multi-source corroboration slightly increases confidence (capped at 96)
      const corroborationBonus = pkts.length >= 2 ? Math.min(12, (pkts.length - 1) * 6) : 0;
      avgConfidence = Math.min(96, Math.round(confAcc / pkts.length + corroborationBonus));
      spread = pkts.length >= 2 ? Math.max(0.25, minSpread - 0.15) : minSpread;
      classesUsed = Array.from(new Set(pkts.map((p) => p.epistemicClass)));
      evidenceIds = pkts.map((p) => p.evidenceId);
      summary = pkts.map((p) => p.summary).join(' | ').slice(0, 320);
    } else {
      automatedScore = latestOverride?.originalScore ?? 'U';
      avgConfidence = 55;
      spread = 0.75;
      classesUsed = ['user_provided_assumption'];
      evidenceIds = [];
      summary = `Original automated score: ${automatedScore}`;
    }

    const finalScore: CriterionScoreValue = latestOverride
      ? latestOverride.overriddenScore
      : automatedScore;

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
        evidenceSummary: `Original automated score: ${automatedScore}; Team override by ${latestOverride?.reviewerEmail || 'partner'} reset ${crit.label} to Unknown (U): ${latestReason}`,
        missingInformation: missingInfoTemplateForCriterion(crit.key),
        scoreChangeConditions: scoreChangeConditionsForCriterion(crit.key),
        overriddenByTeam: true,
      };
    }

    let low = roundTo(Math.max(1, finalScore - spread), 2);
    let high = roundTo(Math.min(5, finalScore + spread), 2);
    if (reviewerBandRange) {
      low = roundTo(Math.min(low, reviewerBandRange[0]), 2);
      high = roundTo(Math.max(high, reviewerBandRange[1]), 2);
    }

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

    const overrideSuffix = latestOverride
      ? ` [Original automated score: ${automatedScore}; Team override by ${latestOverride.reviewerEmail} → ${finalScore}: ${latestReason}]`
      : '';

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
        ? pkts.length > 0
          ? `${summary}${overrideSuffix}`
          : `Original automated score: ${automatedScore}; Team override by ${latestOverride.reviewerEmail} → ${finalScore}: ${latestReason}`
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
    knownWeight > 0 ? Math.round(weightedConfidenceSum / denom) : 0;

  // Dimension 4: Research Completeness — % of rubric weight & criteria backed by evidence
  const criteriaRatioPct = Math.round((knownCriteriaCount / Math.max(1, criteria.length)) * 100);
  const researchCompleteness = Math.round(knownWeightPct * 0.7 + criteriaRatioPct * 0.3);

  // Dimension 3: Fund Fit — evaluate against Fund DNA / Rubric gates, stage, geography, negation-safe exclusions
  const gateChecks: CompanyEvidenceScoreV4['gateChecks'] = [];
  const stretchedGateIds = new Set<string>();
  const attrs = subject.verifiedAttributes ?? {};
  const targetStages = fundDna?.parameters.stageFocus ?? [rubric.fundParameters.stageFocus];
  const targetGeos = fundDna?.parameters.geographyFocus ?? [rubric.fundParameters.geographyFocus];
  const gmFloor = fundDna?.parameters.grossMarginFloorPct ?? 50;
  const valCap = fundDna?.parameters.entryValuationCap ?? rubric.fundParameters.entryPostMoney * 1.25;

  const stageUnknown = isUnknownFieldValue(subject.stage);
  const stageMatches =
    !stageUnknown &&
    targetStages.some(
      (st) =>
        subject.stage.toLowerCase().includes(st.toLowerCase().split(/\s+/)[0] || '') ||
        st.toLowerCase().includes(subject.stage.toLowerCase())
    );
  if (!stageUnknown && !stageMatches && isStageSlightlyStretched(subject.stage, targetStages)) {
    stretchedGateIds.add('gate_stage');
  }
  gateChecks.push({
    gateId: 'gate_stage',
    label: 'Stage Mandate Alignment',
    status: stageUnknown ? 'unknown_unverified' : stageMatches ? 'passed' : 'failed',
    note: stageUnknown
      ? 'Stage not disclosed — confirm during founder outreach.'
      : stageMatches
        ? `${subject.stage} aligns with mandate (${targetStages.join(', ')}).`
        : `${subject.stage} sits outside core stage focus (${targetStages.join(', ')}).`,
  });

  const geoUnknown = isUnknownFieldValue(subject.geography);
  const geoMatches =
    !geoUnknown &&
    targetGeos.some(
      (g) =>
        g.toLowerCase().includes('global') ||
        subject.geography.toLowerCase().includes(g.toLowerCase().split(/\s+/)[0] || '') ||
        g.toLowerCase().includes(subject.geography.toLowerCase().split(/\s+/)[0] || '')
    );
  gateChecks.push({
    gateId: 'gate_geography',
    label: 'Geography Mandate Alignment',
    status: geoUnknown ? 'unknown_unverified' : geoMatches ? 'passed' : 'failed',
    note: geoUnknown
      ? 'Primary operating geography not disclosed.'
      : geoMatches
        ? `${subject.geography} aligns with mandate (${targetGeos.join(', ')}).`
        : `${subject.geography} sits outside core geography focus (${targetGeos.join(', ')}).`,
  });

  // Negation-safe anti-thesis exclusion evaluation (explicit verified flag OR negation-safe rule matching)
  let excludedByRule = Boolean(attrs.isExcludedCategory);
  let exclusionNote = attrs.excludedCategoryReason || 'Triggered Fund DNA anti-thesis exclusion.';

  if (!excludedByRule && attrs.isExcludedCategory !== false) {
    const companyTextForExclusion = [
      subject.businessSummary,
      subject.subCategory,
      ...subject.evidencePackets.map((p) => p.summary),
    ]
      .filter(Boolean)
      .join('. ');

    const ruleExpressions: Array<{ label: string; expression: string }> = [
      ...(fundDna?.exclusions ?? []).map((e) => ({ label: e.label, expression: e.expression })),
      ...(rubric.exclusions ?? []).map((e) => ({ label: e.label, expression: e.expression })),
      ...(fundDna?.parameters.esgAndEthicalExclusions ?? []).map((e) => ({
        label: `ESG/Ethical Exclusion (${e})`,
        expression: `Exclude ${e}`,
      })),
    ];

    if (companyTextForExclusion.trim()) {
      for (const rule of ruleExpressions) {
        const res = evaluateExclusionRuleSafely(companyTextForExclusion, rule.expression);
        if (res.matched) {
          excludedByRule = true;
          exclusionNote = `${rule.label}: ${res.reason}`;
          break;
        }
      }
    }
  }

  if (excludedByRule) {
    gateChecks.push({
      gateId: 'gate_exclusion',
      label: 'Anti-Thesis Exclusion Guard',
      status: 'failed',
      note: exclusionNote,
    });
  } else {
    gateChecks.push({
      gateId: 'gate_exclusion',
      label: 'Anti-Thesis Exclusion Guard',
      status: 'passed',
      note: 'No hard anti-thesis exclusion triggered.',
    });
  }

  if (typeof attrs.ownsBrandOrIp === 'boolean') {
    gateChecks.push({
      gateId: 'gate_brand_ip_ownership',
      label: 'Brand / IP Ownership Gate',
      status: attrs.ownsBrandOrIp ? 'passed' : 'failed',
      note: attrs.ownsBrandOrIp
        ? 'Verified brand, product, or proprietary IP ownership.'
        : 'Verified lack of owned brand or proprietary IP (commodity/white-label exposure).',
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

  if (
    typeof attrs.entryPostMoney === 'number' &&
    attrs.entryPostMoney > valCap &&
    attrs.entryPostMoney <= valCap * 1.35
  ) {
    stretchedGateIds.add('gate_entry_valuation');
  }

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
  if (excludedByRule) {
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
  const investmentActionability = excludedByRule
    ? 5
    : Math.max(
        5,
        Math.min(
          100,
          Math.round(
            baseQual * 0.35 +
              fundFit * 0.3 +
              evidenceConfidence * 0.2 +
              researchCompleteness * 0.15 -
              disagreementPenalty
          )
        )
      );

  // Full Explainable Partner Decision Rationale (V5)
  const decisionRationaleV5 = buildCompanyDecisionRationaleV5({
    subject,
    opportunityQuality,
    evidenceConfidence,
    fundFit,
    knownWeightPct,
    scoreBandLow,
    scoreBandHigh,
    stealthProtected,
    criterionEvaluations,
    gateChecks,
    overrides,
    teamDisagreements,
    shortlistThreshold: thresholds.shortlistThreshold,
    safeBucketFloor: thresholds.safeBucketFloor,
    targetStages,
    valCap,
    stretchedGateIds,
  });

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
    decisionRationaleV5,
  };
}

/**
 * Evaluates & ranks a full startup universe with statistical rank-overlap guards.
 * Adjacent ranked companies whose [scoreBandLow, scoreBandHigh] bands overlap are explicitly
 * marked `statisticallyDistinguishable: false`.
 */
export function evaluateCompanyUniverseV4(params: {
  subjects: CompanyScoringSubjectV4[];
  rubric: ConfigurableInvestmentRubric;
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
    ...(v4Score.decisionRationaleV5?.bringBackTrigger
      ? { bringBackTrigger: v4Score.decisionRationaleV5.bringBackTrigger }
      : {}),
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

/**
 * Records a transparent manual partner override (strictly requiring a non-empty recorded reason),
 * preserves the original automated score alongside the overridden score, flags disagreements
 * whenever reviewer spread >= 1.5, and recomputes full V4 dimensions & V5 `decisionRationaleV5`.
 */
export function recordTeamScoreOverrideV4(params: {
  subject: CompanyScoringSubjectV4;
  rubric: ConfigurableInvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
  criterionKey: RubricCriterionKey;
  overriddenScore: CriterionScoreValue;
  reviewerEmail: string;
  reviewerRole?: string;
  reason?: string;
  rationale?: string;
}): {
  override: TeamScoreOverrideV4;
  updatedSubject: CompanyScoringSubjectV4;
  updatedScore: CompanyEvidenceScoreV4;
} {
  const recordedReason = (params.reason ?? params.rationale ?? '').trim();
  if (!recordedReason) {
    throw new Error(
      `Manual partner score override on ${params.criterionKey} requires a non-empty recorded reason.`
    );
  }
  const reviewerEmail = (params.reviewerEmail ?? '').trim();
  if (!reviewerEmail) {
    throw new Error('Manual partner score override requires a non-empty reviewerEmail.');
  }
  if (
    params.overriddenScore !== 'U' &&
    (typeof params.overriddenScore !== 'number' ||
      !Number.isFinite(params.overriddenScore) ||
      params.overriddenScore < 1 ||
      params.overriddenScore > 5)
  ) {
    throw new Error(
      `Invalid overriddenScore "${String(params.overriddenScore)}": expected 1..5 or 'U'.`
    );
  }

  // Always compute originalScore against the UN-OVERRIDDEN automated evidence baseline
  // so sequential partner overrides NEVER erase the original automated score!
  const automatedBaseline = evaluateCompanyEvidenceV4({
    subject: { ...params.subject, teamOverrides: [] },
    rubric: params.rubric,
    fundDna: params.fundDna,
  });
  const origEval = automatedBaseline.criterionEvaluations.find(
    (e) => e.criterionKey === params.criterionKey
  );
  const originalScore: CriterionScoreValue = origEval?.score ?? 'U';

  const priorOtherReviewerOverridesOnCrit = (params.subject.teamOverrides ?? []).filter(
    (o) =>
      o.criterionKey === params.criterionKey &&
      typeof o.overriddenScore === 'number' &&
      o.reviewerEmail.trim().toLowerCase() !== reviewerEmail.toLowerCase()
  );

  const disagreementFlag =
    typeof params.overriddenScore === 'number' &&
    ((typeof originalScore === 'number' &&
      Math.abs(params.overriddenScore - originalScore) >= TEAM_DISAGREEMENT_SPREAD_THRESHOLD) ||
      priorOtherReviewerOverridesOnCrit.some(
        (o) =>
          Math.abs((params.overriddenScore as number) - (o.overriddenScore as number)) >=
          TEAM_DISAGREEMENT_SPREAD_THRESHOLD
      ));

  const override: TeamScoreOverrideV4 = {
    id: `ov_${crypto.randomBytes(5).toString('hex')}`,
    companyId: params.subject.id,
    criterionKey: params.criterionKey,
    reviewerEmail,
    reviewerRole: (params.reviewerRole ?? 'partner').trim() || 'partner',
    originalScore,
    overriddenScore: params.overriddenScore,
    rationale: recordedReason,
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

/** Creates a transparent TeamScoreOverrideV4 and recomputes the company score without erasing original evidence. */
export function applyTeamOverrideAndRecompute(params: {
  subject: CompanyScoringSubjectV4;
  rubric: ConfigurableInvestmentRubric;
  fundDna?: FundDnaMandateV4 | null;
  criterionKey: RubricCriterionKey;
  overriddenScore: CriterionScoreValue;
  reviewerEmail: string;
  reviewerRole: string;
  rationale: string;
  reason?: string;
}): {
  override: TeamScoreOverrideV4;
  updatedSubject: CompanyScoringSubjectV4;
  updatedScore: CompanyEvidenceScoreV4;
} {
  return recordTeamScoreOverrideV4({
    subject: params.subject,
    rubric: params.rubric,
    fundDna: params.fundDna,
    criterionKey: params.criterionKey,
    overriddenScore: params.overriddenScore,
    reviewerEmail: params.reviewerEmail,
    reviewerRole: params.reviewerRole,
    reason: params.reason ?? params.rationale,
    rationale: params.rationale,
  });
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
