// ThesisRadar V5 — Side-by-Side Institutional Thesis Comparison Engine
// 100% pure deterministic TypeScript — ZERO node:* imports so client components can safely
// import all comparison types and helpers alongside server API routes.
// Strictly preserves unknown financial metrics (null / 'unknown') and NEVER fabricates data.
// Output is explicitly labeled analytical decision support (never autonomous investment approval).

import type { BusinessModelArchetype, CurrencyCode, ThesisDocument } from './v3Types';
import type { InvestabilityVerdictV4, ResearchModeV4 } from './v4Types';

export interface ComparedTopCompany {
  companyId: string;
  companyName: string;
  centreScore: number;
  minScore: number;
  maxScore: number;
  uncertaintyBand: string;
  knownWeightPct: number;
  funnelStatus: string;
}

export interface ThesisComparisonColumn {
  thesisId: string;
  title: string;
  version: number;
  isReferenceCase: boolean;
  currency: CurrencyCode;
  currencySymbol: '₹' | '$';
  unitLabel: 'cr' | 'M';
  industry: string;
  geography: string;
  archetype: BusinessModelArchetype;
  researchMode: ResearchModeV4;
  investabilityVerdict: InvestabilityVerdictV4;
  convictionLevel: string;
  somBaseRevenue: number | null;
  somBaseRevenueDisplay: string;
  shareSamLikeForLikePct: number | null;
  contributionMarginPct: number | null;
  ltvToPaidCac: number | null;
  expectedMoic: number;
  downsideLossProbabilityPct: number;
  breakoutProbabilityPct: number;
  companiesScreened: number;
  topRankedCompanies: ComparedTopCompany[];
  evidenceCount: number;
  verifiedOrFilingEvidencePct: number;
  primaryResearchScore: number;
  fatalKillConditions: string[];
  openVoiGapsCount: number;
  unknownModelVariablesCount: number;
}

export interface ThesisComparisonMatrixRow {
  metricKey: string;
  label: string;
  category:
    | 'scope'
    | 'verdict'
    | 'market_and_unit_economics'
    | 'returns_and_risk'
    | 'pipeline_and_evidence';
  valuesByThesisId: Record<string, string | number | null>;
  epistemicNote: string;
}

export interface EvidenceAdjustedCapitalAllocationSummary {
  decisionSupportDisclaimer: string;
  scoringFormula: string;
  expectedReturnLeader: {
    thesisId: string;
    title: string;
    industry: string;
    expectedMoic: number;
    downsideLossProbabilityPct: number;
    rationale: string;
  };
  strongestEvidenceLeader: {
    thesisId: string;
    title: string;
    industry: string;
    evidenceCount: number;
    verifiedOrFilingEvidencePct: number;
    primaryResearchScore: number;
    evidenceCoverageScore: number;
    rationale: string;
  };
  evidenceAdjustedRanking: Array<{
    rank: number;
    thesisId: string;
    title: string;
    industry: string;
    investabilityVerdict: InvestabilityVerdictV4;
    expectedMoic: number;
    evidenceCoverageScore: number;
    evidenceAdjustedScore: number;
    unverifiedFinancialPenalty: number;
    doNotInvestPenalty: number;
    rationale: string;
  }>;
  rankFlippingVoiQuestion: {
    thesisId: string;
    industry: string;
    question: string;
    voiScore: number | null;
    recommendedChannel: string;
    whyItCouldFlipRank: string;
  };
}

export interface ThesisComparisonReport {
  comparedAt: string;
  thesisCount: number;
  columns: ThesisComparisonColumn[];
  matrixRows: ThesisComparisonMatrixRow[];
  capitalAllocationSummary: EvidenceAdjustedCapitalAllocationSummary;
}

function roundTo(val: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

function buildColumn(thesis: ThesisDocument): ThesisComparisonColumn {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  const hasMarketModel =
    thesis.marketSizing.input.baseMarketRetailValue > 0 &&
    (thesis.v4CompiledModel ? thesis.v4CompiledModel.sectionReadiness.marketSizing.computable || thesis.marketSizing.scenarios[1].somBrandNetRevenue > 0 : true);
  const baseScen = thesis.marketSizing.scenarios[1];
  const somBaseRevenue = hasMarketModel ? baseScen.somBrandNetRevenue : null;
  const shareSamLikeForLikePct =
    hasMarketModel && baseScen.samHorizonRetail > 0 ? baseScen.shareSamLikeForLikePct : null;

  const hasUnitEcon =
    thesis.unitEconomics.input.netOrderValue > 0 &&
    (thesis.v4CompiledModel ? thesis.v4CompiledModel.sectionReadiness.unitEconomics.computable || thesis.unitEconomics.input.grossMarginPct > 0 : true);
  const contributionMarginPct = hasUnitEcon ? thesis.unitEconomics.contributionMarginPct : null;
  const ltvToPaidCac =
    hasUnitEcon && thesis.unitEconomics.input.paidCac > 0
      ? roundTo(thesis.unitEconomics.ltvToPaidCac, 2)
      : null;

  const expectedMoic = roundTo(thesis.ventureReturns.expectedMoic, 2);
  const downsideLossProbabilityPct = roundTo(
    thesis.ventureReturns.outcomes
      .filter((o) => o.moic < 1)
      .reduce((acc, o) => acc + o.probabilityPct, 0),
    1
  );
  const breakoutProbabilityPct = roundTo(
    thesis.ventureReturns.outcomes
      .filter((o) => o.id === 'breakout' || /breakout/i.test(o.outcome))
      .reduce((acc, o) => acc + o.probabilityPct, 0),
    1
  );

  // Prefer investable/active candidates for top-3 ranked list; fall back to full scored list if needed
  const investableCandidates = thesis.companies.filter(
    (c) =>
      c.funnelStatus !== 'quality_benchmark' &&
      c.funnelStatus !== 'eliminated_l1' &&
      c.funnelStatus !== 'eliminated_l2' &&
      c.funnelStatus !== 'eliminated_scope'
  );
  const rankedPool = investableCandidates.length > 0 ? investableCandidates : thesis.companies;
  const topRankedCompanies: ComparedTopCompany[] = rankedPool.slice(0, 3).map((c) => ({
    companyId: c.id,
    companyName: c.companyName,
    centreScore: c.centreScore,
    minScore: c.minScore,
    maxScore: c.maxScore,
    uncertaintyBand: `${c.minScore}–${c.maxScore}`,
    knownWeightPct: c.knownWeightPct,
    funnelStatus: c.funnelStatus,
  }));

  const evidenceCount = thesis.evidenceRegister.length;
  const verifiedOrFilingCount = thesis.evidenceRegister.filter((ev) => {
    if (ev.tag === 'V' || ev.status === 'user_verified') return true;
    if (ev.tag === 'U' || ev.tag === 'A' || ev.tag === 'H') return false;
    return /\b(filing|mca|sec\s*edgar|audited|statutory)\b/i.test(`${ev.source} ${ev.claim}`);
  }).length;
  const verifiedOrFilingEvidencePct =
    evidenceCount > 0 ? roundTo((verifiedOrFilingCount / evidenceCount) * 100, 1) : 0;

  const primaryDim = thesis.scorecard.find((d) => /primary/i.test(d.dimension));
  const primaryResearchScore = primaryDim ? primaryDim.currentScore : 1;

  const fatalKillConditions = Array.from(
    new Set([
      ...(thesis.v4Assassination?.fatalFlaws ?? []),
      ...thesis.centralThesis.falsificationConditions,
    ])
  ).slice(0, 3);

  const openVoiGapsCount =
    thesis.v4InformationValue?.prioritizedQuestions.length ??
    thesis.primaryResearchPlan.outstandingItems.length;

  const unknownModelVariablesCount =
    thesis.v4CompiledModel?.unknownVariables.length ??
    thesis.evidenceRegister.filter((e) => e.tag === 'U').length;

  const investabilityVerdict: InvestabilityVerdictV4 =
    thesis.investabilityVerdict ??
    thesis.v4Assassination?.investabilityVerdict ??
    'investable_conditional';

  const researchMode: ResearchModeV4 =
    thesis.researchMode ?? (thesis.isReferenceCase ? 'ic_grade' : 'deep_research');

  return {
    thesisId: thesis.id,
    title: thesis.title,
    version: thesis.version,
    isReferenceCase: thesis.isReferenceCase,
    currency: thesis.currency,
    currencySymbol: sym,
    unitLabel: unit,
    industry: thesis.industry,
    geography: thesis.geography,
    archetype: thesis.businessModelArchetype,
    researchMode,
    investabilityVerdict,
    convictionLevel: thesis.executiveSummary.convictionLevel,
    somBaseRevenue,
    somBaseRevenueDisplay:
      somBaseRevenue !== null ? `${sym}${somBaseRevenue.toLocaleString()} ${unit}` : 'unknown',
    shareSamLikeForLikePct,
    contributionMarginPct,
    ltvToPaidCac,
    expectedMoic,
    downsideLossProbabilityPct,
    breakoutProbabilityPct,
    companiesScreened: thesis.companies.length,
    topRankedCompanies,
    evidenceCount,
    verifiedOrFilingEvidencePct,
    primaryResearchScore,
    fatalKillConditions,
    openVoiGapsCount,
    unknownModelVariablesCount,
  };
}

function computeEvidenceCoverageScore(col: ThesisComparisonColumn): number {
  const verifiedPart = col.verifiedOrFilingEvidencePct * 0.55;
  const breadthPart = Math.min(100, col.evidenceCount * 3.5) * 0.25;
  const primaryPart = Math.min(10, Math.max(0, col.primaryResearchScore)) * 10 * 0.2;
  return roundTo(verifiedPart + breadthPart + primaryPart, 1);
}

function pickRankFlippingVoiQuestion(
  theses: ThesisDocument[],
  ranking: EvidenceAdjustedCapitalAllocationSummary['evidenceAdjustedRanking'],
  columnsById: Map<string, ThesisComparisonColumn>
): EvidenceAdjustedCapitalAllocationSummary['rankFlippingVoiQuestion'] {
  // Prioritize the #2 contender (or #1 if tied/unverified) with the highest VOI gap that could alter allocation rank
  const candidateIds = ranking.length >= 2 ? [ranking[1].thesisId, ranking[0].thesisId] : [ranking[0].thesisId];
  const thesisById = new Map(theses.map((t) => [t.id, t]));

  let chosen: {
    thesisId: string;
    industry: string;
    question: string;
    voiScore: number | null;
    recommendedChannel: string;
    whyItCouldFlipRank: string;
  } | null = null;

  for (const tid of candidateIds) {
    const t = thesisById.get(tid);
    const col = columnsById.get(tid);
    if (!t || !col) continue;
    const topVoi = t.v4InformationValue?.prioritizedQuestions[0];
    if (topVoi) {
      if (!chosen || (topVoi.voiScore > (chosen.voiScore ?? -1))) {
        chosen = {
          thesisId: t.id,
          industry: t.industry,
          question: topVoi.question,
          voiScore: topVoi.voiScore,
          recommendedChannel: topVoi.recommendedChannel,
          whyItCouldFlipRank: `Resolving "${topVoi.question}" for ${t.industry} (${col.openVoiGapsCount} open VOI gaps, ${col.unknownModelVariablesCount} unknown model inputs) directly resolves ${topVoi.decisionImpactExplanation} and can shift evidence-adjusted capital-allocation rank.`,
        };
      }
    } else if (t.primaryResearchPlan.outstandingItems[0] && !chosen) {
      chosen = {
        thesisId: t.id,
        industry: t.industry,
        question: t.primaryResearchPlan.outstandingItems[0],
        voiScore: null,
        recommendedChannel: 'primary_survey',
        whyItCouldFlipRank: `Primary research score for ${t.industry} is ${col.primaryResearchScore}/10; closing this primary evidence gap directly changes evidence confidence and underwriting conviction.`,
      };
    }
  }

  if (chosen) return chosen;

  const fallback = ranking[0];
  return {
    thesisId: fallback.thesisId,
    industry: fallback.industry,
    question: `Verify audited 12-month cohort retention, gross margin, and live entry valuation for ${fallback.industry}.`,
    voiScore: null,
    recommendedChannel: 'founder_data_room',
    whyItCouldFlipRank: 'Empirical cohort retention and entry valuation sensitivity dominate expected MOIC and capital allocation order.',
  };
}

export function compareTheses(theses: ThesisDocument[]): ThesisComparisonReport {
  if (!Array.isArray(theses) || theses.length < 2) {
    throw new Error('At least 2 ThesisDocument objects are required for side-by-side comparison.');
  }
  if (theses.length > 4) {
    throw new Error('At most 4 ThesisDocument objects can be compared side-by-side.');
  }

  // Deduplicate defensively by thesis id
  const seen = new Set<string>();
  const uniqueTheses: ThesisDocument[] = [];
  for (const t of theses) {
    if (!seen.has(t.id)) {
      seen.add(t.id);
      uniqueTheses.push(t);
    }
  }
  if (uniqueTheses.length < 2) {
    throw new Error('At least 2 distinct ThesisDocument objects are required for comparison.');
  }

  const columns = uniqueTheses.map(buildColumn);
  const columnsById = new Map(columns.map((c) => [c.thesisId, c]));

  const row = (
    metricKey: string,
    label: string,
    category: ThesisComparisonMatrixRow['category'],
    getter: (c: ThesisComparisonColumn) => string | number | null,
    epistemicNote: string
  ): ThesisComparisonMatrixRow => ({
    metricKey,
    label,
    category,
    valuesByThesisId: Object.fromEntries(columns.map((c) => [c.thesisId, getter(c)])),
    epistemicNote,
  });

  const matrixRows: ThesisComparisonMatrixRow[] = [
    row('industry', 'Industry', 'scope', (c) => c.industry, 'Thesis scope'),
    row('geography', 'Geography', 'scope', (c) => c.geography, 'Target domestic/regional focus'),
    row('archetype', 'Business Model Archetype', 'scope', (c) => c.archetype, 'Structural model blueprint'),
    row('researchMode', 'Research Mode', 'scope', (c) => c.researchMode, 'Execution depth mode'),
    row('investabilityVerdict', 'Investability Verdict', 'verdict', (c) => c.investabilityVerdict, 'Adversarial assassination verdict'),
    row('convictionLevel', 'Conviction Level', 'verdict', (c) => c.convictionLevel, 'Analytical judgment'),
    row('somBaseRevenue', 'Base Leader SOM (Net Revenue)', 'market_and_unit_economics', (c) => c.somBaseRevenueDisplay, 'Null/unknown when market inputs are unverified'),
    row('shareSamLikeForLikePct', 'Share of SAM for Target Scale (%)', 'market_and_unit_economics', (c) => c.shareSamLikeForLikePct, 'Like-for-like retail-equivalent denominator'),
    row('contributionMarginPct', 'Pre-Marketing Contribution Margin (%)', 'market_and_unit_economics', (c) => c.contributionMarginPct, 'Null/unknown when unit economics are unverified'),
    row('ltvToPaidCac', '12m LTV : Paid CAC (x)', 'market_and_unit_economics', (c) => c.ltvToPaidCac, 'Null/unknown when paid CAC or AOV is unverified'),
    row('expectedMoic', 'Expected Weighted MOIC (x)', 'returns_and_risk', (c) => c.expectedMoic, 'Deterministic 6-outcome venture return model'),
    row('downsideLossProbabilityPct', 'Downside Loss Probability (<1x MOIC, %)', 'returns_and_risk', (c) => c.downsideLossProbabilityPct, 'Sum of write-off & sub-1x distressed probabilities'),
    row('breakoutProbabilityPct', 'Breakout Outcome Probability (%)', 'returns_and_risk', (c) => c.breakoutProbabilityPct, 'Fund-returner tail probability'),
    row('companiesScreened', 'Companies Screened', 'pipeline_and_evidence', (c) => c.companiesScreened, 'Real entities only — zero fabricated startups'),
    row('evidenceCount', 'Evidence Register Entries', 'pipeline_and_evidence', (c) => c.evidenceCount, 'Total tracked claims & compiled inputs'),
    row('verifiedOrFilingEvidencePct', 'Verified / Filing-Backed Evidence (%)', 'pipeline_and_evidence', (c) => c.verifiedOrFilingEvidencePct, 'Share tagged V, user-verified, or statutory filing'),
    row('primaryResearchScore', 'Primary Research Score (/10)', 'pipeline_and_evidence', (c) => c.primaryResearchScore, 'Stays 1/10 until real surveys/interviews/filings ingested'),
    row('openVoiGapsCount', 'Open VOI Diligence Gaps', 'pipeline_and_evidence', (c) => c.openVoiGapsCount, 'Prioritized unresolved diligence questions'),
  ];

  // Expected Return Leader (highest expectedMoic, tie-break lower downside loss, higher verified evidence)
  const sortedByReturn = [...columns].sort(
    (a, b) =>
      b.expectedMoic - a.expectedMoic ||
      a.downsideLossProbabilityPct - b.downsideLossProbabilityPct ||
      b.verifiedOrFilingEvidencePct - a.verifiedOrFilingEvidencePct
  );
  const retLead = sortedByReturn[0];

  // Strongest Evidence Coverage Leader
  const withCoverage = columns.map((c) => ({
    col: c,
    coverageScore: computeEvidenceCoverageScore(c),
  }));
  const sortedByEvidence = [...withCoverage].sort(
    (a, b) =>
      b.coverageScore - a.coverageScore ||
      b.col.verifiedOrFilingEvidencePct - a.col.verifiedOrFilingEvidencePct ||
      b.col.evidenceCount - a.col.evidenceCount
  );
  const evLead = sortedByEvidence[0];

  // Evidence-Adjusted Capital-Allocation Ranking (transparent deterministic formula)
  const evidenceAdjustedRanking = withCoverage
    .map(({ col, coverageScore }) => {
      const returnComponent = Math.min(100, Math.max(0, col.expectedMoic * 25));
      const unverifiedFinancialPenalty =
        (col.somBaseRevenue === null ? 6 : 0) + (col.contributionMarginPct === null ? 6 : 0);
      const doNotInvestPenalty = col.investabilityVerdict === 'not_investable' ? 40 : 0;
      const rawScore =
        returnComponent * 0.55 +
        coverageScore * 0.45 -
        unverifiedFinancialPenalty -
        doNotInvestPenalty;
      const evidenceAdjustedScore = roundTo(Math.max(0, rawScore), 1);

      const penaltyNotes: string[] = [];
      if (doNotInvestPenalty > 0) penaltyNotes.push('not_investable penalty (-40)');
      if (unverifiedFinancialPenalty > 0) {
        penaltyNotes.push(`unverified financial inputs penalty (-${unverifiedFinancialPenalty})`);
      }

      return {
        rank: 0,
        thesisId: col.thesisId,
        title: col.title,
        industry: col.industry,
        investabilityVerdict: col.investabilityVerdict,
        expectedMoic: col.expectedMoic,
        evidenceCoverageScore: coverageScore,
        evidenceAdjustedScore,
        unverifiedFinancialPenalty,
        doNotInvestPenalty,
        rationale: `${col.industry}: ${col.expectedMoic.toFixed(2)}x expected MOIC (downside loss ${col.downsideLossProbabilityPct}%), evidence coverage ${coverageScore}/100 (${col.verifiedOrFilingEvidencePct}% verified/filing, primary ${col.primaryResearchScore}/10)${penaltyNotes.length > 0 ? `; adjustments: ${penaltyNotes.join(', ')}` : ''}.`,
      };
    })
    .sort(
      (a, b) =>
        b.evidenceAdjustedScore - a.evidenceAdjustedScore ||
        b.evidenceCoverageScore - a.evidenceCoverageScore ||
        b.expectedMoic - a.expectedMoic
    )
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  const rankFlippingVoiQuestion = pickRankFlippingVoiQuestion(
    uniqueTheses,
    evidenceAdjustedRanking,
    columnsById
  );

  return {
    comparedAt: new Date().toISOString(),
    thesisCount: columns.length,
    columns,
    matrixRows,
    capitalAllocationSummary: {
      decisionSupportDisclaimer:
        'ANALYTICAL DECISION SUPPORT ONLY — NEVER AN AUTONOMOUS INVESTMENT APPROVAL. Final capital allocation requires Partner Investment Committee review, audited filings, cap-table verification, and execution of prioritized VOI primary research.',
      scoringFormula:
        'EvidenceAdjustedScore = max(0, 0.55 * min(100, expectedMoic * 25) + 0.45 * EvidenceCoverageScore - UnverifiedFinancialPenalty(6 per missing SOM/CM) - DoNotInvestPenalty(40 if not_investable)); EvidenceCoverageScore = 0.55 * verifiedOrFilingEvidencePct + 0.25 * min(100, evidenceCount * 3.5) + 0.20 * (primaryResearchScore * 10).',
      expectedReturnLeader: {
        thesisId: retLead.thesisId,
        title: retLead.title,
        industry: retLead.industry,
        expectedMoic: retLead.expectedMoic,
        downsideLossProbabilityPct: retLead.downsideLossProbabilityPct,
        rationale: `${retLead.industry} currently leads on deterministic probability-weighted expected MOIC (${retLead.expectedMoic.toFixed(2)}x; downside loss probability ${retLead.downsideLossProbabilityPct}%, breakout probability ${retLead.breakoutProbabilityPct}%).`,
      },
      strongestEvidenceLeader: {
        thesisId: evLead.col.thesisId,
        title: evLead.col.title,
        industry: evLead.col.industry,
        evidenceCount: evLead.col.evidenceCount,
        verifiedOrFilingEvidencePct: evLead.col.verifiedOrFilingEvidencePct,
        primaryResearchScore: evLead.col.primaryResearchScore,
        evidenceCoverageScore: evLead.coverageScore,
        rationale: `${evLead.col.industry} has the strongest current evidence coverage (${evLead.coverageScore}/100 across ${evLead.col.evidenceCount} register entries, ${evLead.col.verifiedOrFilingEvidencePct}% verified/filing-backed, primary research ${evLead.col.primaryResearchScore}/10).`,
      },
      evidenceAdjustedRanking,
      rankFlippingVoiQuestion,
    },
  };
}
