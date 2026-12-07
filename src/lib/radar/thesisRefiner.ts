// ThesisRadar V5 — Section-Level Grounded Follow-Up Q&A & Targeted Section Regeneration Engine
// Enables VC partners to:
//   1. Ask evidence-grounded follow-up questions on ANY thesis (including the read-only Toys Reference Case)
//      with inline [EV-xx] citations, explicit epistemic labels, and ZERO fabricated numbers.
//   2. Regenerate ONLY a targeted section on editable org theses with live assumption edits
//      without restarting the full 7-agent research run — recomputing only the relevant deterministic
//      engines, keeping untouched sections intact, logging to sectionRefinementLog & versionHistory (v+1),
//      and persisting durably to PostgreSQL / SQLite.

import crypto from 'node:crypto';
import {
  callGeminiDirect,
  isGeminiDirectConfigured,
} from '../platform/geminiDirect';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import { buildResearchDepthBriefV5 } from './researchDepthV5';
import { evaluateResearchQualityGateV5 } from './researchQualityGateV5';
import type { RequestPrincipal } from '../platform/types';
import { runThesisAssassination } from './assassinationEngine';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
} from './financialLab';
import { getActiveFundDnaMandate } from './fundDnaStore';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import { normalizeRubricCriteria, rerankCompaniesWithRubric } from './rubricStudio';
import { getOrgThesis, saveOrgThesis } from './thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from './toysReferenceCase';
import type {
  EvidenceRegisterItem,
  EvidenceTag,
  InvestmentRubric,
  MarketSizingInput,
  MarketSizingModel,
  RefinableSectionKey,
  RubricCriterion,
  ScoredCompanyRecord,
  SectionRefinementLogEntry,
  ThesisDocument,
  UnitEconomicsInput,
  UnitEconomicsModel,
  VentureReturnInput,
  VentureReturnModel,
} from './v3Types';
import type {
  DevilsAdvocateQuestionV5,
  DevilsAdvocateReviewV5,
  EpistemicFourClassV5,
  FundDnaMandateV4,
  IndustryVerticalV4,
  MandateAlignmentReportV5,
  MandateDimensionCheckV5,
  NonObviousInsightV5,
  ResearchDepthBriefV5,
  ThesisAssassinationReportV4,
  ValueChainLayerV5,
} from './v4Types';

export const REFINABLE_SECTIONS = [
  'executive_summary',
  'market_sizing',
  'unit_economics',
  'value_chain_and_distribution',
  'competitive_moat',
  'startup_funnel_and_ranking',
  'risks_and_bear_case',
  'exits_and_returns',
  'go_no_go_decision',
] as const;

export const V5_REFINABLE_SECTIONS = [
  'v5DevilsAdvocate',
  'v5MandateAlignment',
  'v5ResearchDepth',
] as const;

export const ALL_REFINABLE_SECTIONS = [
  ...REFINABLE_SECTIONS,
  ...V5_REFINABLE_SECTIONS,
] as const;

export type CoreRefinableSection = (typeof REFINABLE_SECTIONS)[number];
export type V5RefinableSection = (typeof V5_REFINABLE_SECTIONS)[number];
export type RefinableSection = CoreRefinableSection | V5RefinableSection;

const ALL_REFINABLE_SET = new Set<string>(ALL_REFINABLE_SECTIONS);
const V5_REFINABLE_SET = new Set<string>(V5_REFINABLE_SECTIONS);

export function isV5RefinableSection(val: unknown): val is V5RefinableSection {
  return typeof val === 'string' && V5_REFINABLE_SET.has(val);
}

export function isRefinableSection(val: unknown): val is RefinableSection {
  return typeof val === 'string' && ALL_REFINABLE_SET.has(val);
}

export interface FollowUpAnswer {
  answer: string;
  citedEvidenceIds: string[];
  epistemicBasis: string[];
  relevantMetrics: Array<{ label: string; value: string; epistemicTag: EvidenceTag }>;
  suggestedAssumptionsToTest: string[];
  modelUsed: string;
  grounded: true;
}

export interface RefineAssumptionPatch {
  marketSizingInput?: Partial<MarketSizingInput>;
  unitEconomicsInput?: Partial<UnitEconomicsInput>;
  ventureReturnsInput?: Partial<VentureReturnInput>;
  rubricCriteria?: RubricCriterion[];
  customRefinementNote?: string;
}

export interface RefineThesisSectionRequest {
  section?: RefinableSection;
  mode?: 'ask' | 'regenerate';
  question?: string;
  refinementInstruction?: string;
  customRefinementNote?: string;
  assumptionPatch?: RefineAssumptionPatch;
  marketSizingInput?: Partial<MarketSizingInput>;
  unitEconomicsInput?: Partial<UnitEconomicsInput>;
  ventureReturnsInput?: Partial<VentureReturnInput>;
  rubricCriteria?: RubricCriterion[];
  disableLiveLlm?: boolean;
  changeReason?: string;
  /** Optimistic concurrency guard: reject regeneration with 409 VERSION_CONFLICT if version advanced */
  expectedVersion?: number;
  /** Optional guest-session snapshot fallback for ephemeral serverless preview environments */
  thesisSnapshot?: ThesisDocument;
}

export interface RefineThesisSectionResult {
  mode: 'ask' | 'regenerate';
  section: RefinableSection;
  thesis?: ThesisDocument;
  answer: FollowUpAnswer;
  regeneratedSection?: {
    section: RefinableSection;
    data: unknown;
    updatedAt: string;
  };
  diffSummary?: string;
}

const SECTION_KEYWORDS: Record<RefinableSection, string[]> = {
  executive_summary: ['summary', 'conviction', 'verdict', 'recommendation', 'thesis', 'headline', 'overview'],
  market_sizing: ['tam', 'sam', 'som', 'market', 'cagr', 'household', 'population', 'spend', 'share', 'size'],
  unit_economics: ['unit', 'aov', 'acv', 'cac', 'ltv', 'margin', 'contribution', 'repeat', 'order', 'cogs', 'discount', 'payback'],
  value_chain_and_distribution: ['channel', 'distribution', 'quick commerce', 'blinkit', 'zepto', 'amazon', 'marketplace', 'offline', 'retail', 'working capital', 'value chain', 'commission'],
  competitive_moat: ['moat', 'defensibility', 'patent', 'ip', 'regulatory', 'bis', 'fssai', 'compliance', 'competitor', 'copy', 'switching'],
  startup_funnel_and_ranking: ['company', 'startup', 'rank', 'score', 'funnel', 'safe bucket', 'shortlist', 'diligence', 'rubric', 'smartivity', 'skillmatics', 'panda'],
  risks_and_bear_case: ['risk', 'bear', 'red team', 'assassination', 'downside', 'contradiction', 'tariff', 'loss', 'failure', 'challenge'],
  exits_and_returns: ['exit', 'moic', 'return', 'valuation', 'dilution', 'comparable', 'multiple', 'acquired', 'fund', 'cheque', 'post-money', 'breakout'],
  go_no_go_decision: ['go', 'no-go', 'kill', 'gate', 'falsification', 'walk-away', 'decision', 'investable', 'hurdle', 'condition'],
  v5DevilsAdvocate: ["devil's advocate", 'devils advocate', 'seven-point', '7-point', 'skepticism', 'grilling', 'why not invest', 'disconfirmation'],
  v5MandateAlignment: ['mandate alignment', 'mandate fit', 'fund dna', 'outside mandate', 'valuation cap', 'gross margin floor', 'mandate exclusion'],
  v5ResearchDepth: ['research depth', '30-second brief', 'thirty-second', 'non-obvious insight', 'profit pool', 'epistemic breakdown', 'buyer behavior'],
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'what', 'which', 'when',
  'where', 'does', 'will', 'would', 'could', 'should', 'have', 'has', 'are', 'was', 'were',
  'about', 'how', 'why', 'our', 'their', 'they', 'your', 'only', 'more', 'most', 'very',
  'than', 'then', 'also', 'just', 'over', 'under', 'between', 'after', 'before',
]);

function tagToEpistemicLabel(tag: EvidenceTag): string {
  switch (tag) {
    case 'V':
      return 'verified';
    case 'F':
      return 'company_claim';
    case 'S':
      return 'secondary';
    case 'I':
      return 'inference';
    case 'A':
      return 'assumption';
    case 'H':
      return 'hypothesis';
    case 'U':
    default:
      return 'unknown';
  }
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9₹$%.-]+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function mergeAssumptionPatch(req: RefineThesisSectionRequest): RefineAssumptionPatch {
  const base = req.assumptionPatch ?? {};
  return {
    marketSizingInput: base.marketSizingInput ?? req.marketSizingInput,
    unitEconomicsInput: base.unitEconomicsInput ?? req.unitEconomicsInput,
    ventureReturnsInput: base.ventureReturnsInput ?? req.ventureReturnsInput,
    rubricCriteria: base.rubricCriteria ?? req.rubricCriteria,
    customRefinementNote: base.customRefinementNote ?? req.customRefinementNote,
  };
}

function hasMutationPayload(req: RefineThesisSectionRequest): boolean {
  const patch = mergeAssumptionPatch(req);
  return Boolean(
    req.refinementInstruction?.trim() ||
      patch.marketSizingInput ||
      patch.unitEconomicsInput ||
      patch.ventureReturnsInput ||
      (Array.isArray(patch.rubricCriteria) && patch.rubricCriteria.length > 0) ||
      patch.customRefinementNote?.trim()
  );
}

export function inferRefineMode(req: RefineThesisSectionRequest): 'ask' | 'regenerate' {
  if (req.mode === 'ask' || req.mode === 'regenerate') return req.mode;
  return hasMutationPayload(req) ? 'regenerate' : 'ask';
}

function inferSectionFromRequest(req: RefineThesisSectionRequest): RefinableSection {
  if (req.section && isRefinableSection(req.section)) return req.section;
  const patch = mergeAssumptionPatch(req);
  if (patch.unitEconomicsInput) return 'unit_economics';
  if (patch.marketSizingInput) return 'market_sizing';
  if (patch.ventureReturnsInput) return 'exits_and_returns';
  if (patch.rubricCriteria) return 'startup_funnel_and_ranking';

  const text = `${req.question ?? ''} ${req.refinementInstruction ?? ''} ${patch.customRefinementNote ?? ''}`.toLowerCase();
  let bestSection: RefinableSection = 'executive_summary';
  let bestHits = 0;
  for (const sec of ALL_REFINABLE_SECTIONS) {
    const hits = SECTION_KEYWORDS[sec].reduce((acc, kw) => acc + (text.includes(kw) ? 1 : 0), 0);
    if (hits > bestHits) {
      bestHits = hits;
      bestSection = sec;
    }
  }
  return bestSection;
}

function isMarketSizingPopulated(thesis: ThesisDocument): boolean {
  if (thesis.marketSizing.input.baseMarketRetailValue > 0) return true;
  return Boolean(thesis.v4CompiledModel?.sectionReadiness.marketSizing.computable);
}

function isUnitEconomicsPopulated(thesis: ThesisDocument): boolean {
  if (thesis.unitEconomics.input.netOrderValue > 0) return true;
  return Boolean(thesis.v4CompiledModel?.sectionReadiness.unitEconomics.computable);
}

interface RetrievedThesisContext {
  matchedEvidence: EvidenceRegisterItem[];
  relevantMetrics: Array<{ label: string; value: string; epistemicTag: EvidenceTag }>;
  matchedCompanies: ThesisDocument['companies'];
  matchedRedTeam: ThesisDocument['redTeamReview']['questions'];
  suggestedAssumptionsToTest: string[];
  sectionExcerpt: string;
}

function extractSectionSummaryText(thesis: ThesisDocument, section: RefinableSection): string {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPop = isMarketSizingPopulated(thesis);
  const uePop = isUnitEconomicsPopulated(thesis);
  const baseScen = thesis.marketSizing.scenarios[1];

  switch (section) {
    case 'executive_summary':
      return `Executive Summary: ${thesis.executiveSummary.revisedAnswer} Conviction: ${thesis.executiveSummary.convictionLevel}. Recommendations: ${thesis.executiveSummary.recommendations.join(' | ')}`;
    case 'market_sizing':
      return msPop
        ? `Market Sizing (${thesis.marketSizing.input.baseYear}–${thesis.marketSizing.input.horizonYear}): Base Retail TAM ${sym}${thesis.marketSizing.input.baseMarketRetailValue.toLocaleString()} ${unit}, Base CAGR ${baseScen.cagrPct}%, Horizon SAM ${sym}${baseScen.samHorizonRetail.toLocaleString()} ${unit}, Base Leader SOM ${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}, Like-for-Like Share of SAM for target ${sym}${thesis.marketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit} is ${baseScen.shareSamLikeForLikePct}%. Note: ${thesis.marketSizing.input.comparatorNote}`
        : `Market Sizing: UNKNOWN — base market retail value and category CAGR are unverified (${thesis.marketSizing.input.baseMarketSourceNote}). Zero hardcoded market sizes inserted.`;
    case 'unit_economics':
      return uePop
        ? `Unit Economics (${thesis.unitEconomics.input.unitName}): Net Value ${sym}${thesis.unitEconomics.input.netOrderValue.toLocaleString()}, Gross Margin ${thesis.unitEconomics.input.grossMarginPct}%, Pre-Marketing Contribution ${thesis.unitEconomics.contributionMarginPct}% (${sym}${thesis.unitEconomics.contributionBeforeMarketing.toFixed(1)}), Paid CAC ${sym}${thesis.unitEconomics.input.paidCac.toLocaleString()}, Blended CAC ${sym}${thesis.unitEconomics.blendedCac.toFixed(0)}, 12m Orders ${thesis.unitEconomics.input.ordersPerCustomer12m}, 12m LTV ${sym}${thesis.unitEconomics.ltv12m.toFixed(0)}, LTV:Paid CAC ${thesis.unitEconomics.ltvToPaidCac.toFixed(2)}x, LTV:Blended CAC ${thesis.unitEconomics.ltvToBlendedCac.toFixed(2)}x. Disclosure: ${thesis.unitEconomics.input.assumptionDisclosure}`
        : `Unit Economics: UNKNOWN — order value, gross margin, paid CAC, and repeat cadence are unverified (${thesis.unitEconomics.input.assumptionDisclosure}). Zero hardcoded unit economics inserted.`;
    case 'value_chain_and_distribution':
      return `Distribution & Value Chain: ${thesis.distribution.summary} Conclusion: ${thesis.distribution.channelConclusion} Value Chain Layers: ${thesis.centralThesis.valueAccrualTable.map((r) => `${r.layer}: ${r.whoCapturesValue} [${r.tag}]`).join(' | ')}. Working Capital Note: ${thesis.distribution.workingCapitalNote}`;
    case 'competitive_moat':
      return `Competitive Moat & Regulatory Environment: ${thesis.defensibility.headline} What compounds: ${thesis.defensibility.whatCompounds} Regulatory (${thesis.defensibility.regulatoryTitle}): ${thesis.defensibility.regulatoryAnalysis}`;
    case 'startup_funnel_and_ranking':
      return `Startup Funnel & Ranking (${thesis.companies.length} companies): ${thesis.screeningFunnel.funnelSummary} Interpretation: ${thesis.rankingAnalysis.interpretation} Safe Bucket (${thesis.rankingAnalysis.safeBucket.length}): ${thesis.rankingAnalysis.safeBucket.slice(0, 4).map((s) => `${s.companyName} (${s.cutAt}; re-entry: ${s.bringBackTrigger})`).join(' | ') || 'None'}`;
    case 'risks_and_bear_case': {
      const assas = thesis.v4Assassination;
      const assasSummary = assas
        ? `Assassination Verdict: ${assas.investabilityVerdict} (doNotInvest=${assas.doNotInvest}). Rationale: ${assas.verdictRationale}. Fatal flaws: ${assas.fatalFlaws.join('; ') || 'none'}. Stressed MOIC: ${assas.financialDownsideStress.stressedExpectedMoic ?? 'n/a'}x.`
        : `Conviction Downgrades: ${thesis.redTeamReview.convictionDowngrades.join(' | ')}`;
      return `Risks & Bear Case: ${assasSummary} Unresolved Contradictions: ${thesis.unresolvedContradictions.slice(0, 4).join(' | ')}`;
    }
    case 'exits_and_returns':
      return `Exits & Venture Returns: Cheque ${sym}${thesis.ventureReturns.input.checkSize} ${unit} at ${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit} post (${thesis.ventureReturns.initialOwnershipPct}% initial ownership), Probability-Weighted Expected MOIC ${thesis.ventureReturns.expectedMoic.toFixed(2)}x (Expected Proceeds ${sym}${thesis.ventureReturns.expectedProceeds.toFixed(1)} ${unit}). Entry sensitivity: ${thesis.ventureReturns.entryPriceSensitivity.map((e) => `${sym}${e.entryPostMoney}${unit}->${e.expectedMoic.toFixed(2)}x`).join(', ')}. Comparables: ${thesis.exitComparables.map((c) => `${c.transaction}: ${c.figure} [${c.tag}]`).join(' | ')}`;
    case 'go_no_go_decision':
      return `Go / No-Go Decision & Kill Conditions: Verdict=${thesis.investabilityVerdict ?? 'investable_conditional'}. Framework (${thesis.sectorFramework.frameworkName}): ${thesis.sectorFramework.gates.map((g) => `${g.code} ${g.label}: ${g.revisedGate}`).join(' | ')}. Kill Conditions: ${thesis.centralThesis.falsificationConditions.slice(0, 5).join(' | ')}`;
    case 'v5DevilsAdvocate': {
      const da = thesis.v5DevilsAdvocate;
      if (da) {
        return `Devil's Advocate 7-Point Review: Skepticism ${da.overallSkepticismScore}/100, Verdict Impact=${da.verdictImpact}, Fatal Flaws=${da.fatalFlawsCount}, Unresolved Contradictions=${da.unresolvedContradictionsCount}. Summary: ${da.executiveBearSummary} Top Challenges: ${da.sevenPointChallenge.slice(0, 3).map((q) => `[${q.severity.toUpperCase()}] ${q.question} -> ${q.answer}`).join(' | ')}`;
      }
      return `Devil's Advocate 7-Point Review (derived): Verdict=${thesis.investabilityVerdict ?? thesis.v4Assassination?.investabilityVerdict ?? 'investable_conditional'}, Fatal Flaws=${thesis.v4Assassination?.fatalFlaws.length ?? 0}, Unresolved Contradictions=${thesis.unresolvedContradictions.length}.`;
    }
    case 'v5MandateAlignment': {
      const ma = thesis.v5MandateAlignment;
      if (ma) {
        return `Mandate Alignment (${ma.fundName}): Fit Score ${ma.overallFitScore}/100, Verdict=${ma.alignmentVerdict}, Excluded=${ma.excludedByMandate}, Action=${ma.recommendedAction}. Headline: ${ma.partnerHeadline}. Checks: ${ma.dimensionChecks.map((d) => `${d.label}=${d.status}(${d.score})`).join(', ')}.`;
      }
      return `Mandate Alignment (${thesis.rubric.fundParameters.fundName}): Stage=${thesis.rubric.fundParameters.stageFocus}, Geography=${thesis.rubric.fundParameters.geographyFocus}, Cheque=${sym}${thesis.rubric.fundParameters.checkSize}${unit} @ ${sym}${thesis.rubric.fundParameters.entryPostMoney}${unit} post.`;
    }
    case 'v5ResearchDepth': {
      const rd = thesis.v5ResearchDepth;
      if (rd) {
        return `Research Depth Brief (${rd.vertical}): Hypothesis: ${rd.thirtySecondBrief.oneSentenceHypothesis} Structural Catch: ${rd.thirtySecondBrief.structuralCatch} First Move: ${rd.thirtySecondBrief.recommendedFirstMove}. Value Chain Layers (${rd.valueChainLayers.length}), Non-Obvious Insights (${rd.nonObviousInsights.length}), Epistemic Mix: ${rd.epistemicBreakdown.verifiedFacts} verified, ${rd.epistemicBreakdown.estimates} estimates, ${rd.epistemicBreakdown.assumptions} assumptions, ${rd.epistemicBreakdown.unknowns} unknowns.`;
      }
      return `Research Depth Brief: Non-Consensus View: ${thesis.centralThesis.nonConsensusView.headline} — ${thesis.centralThesis.nonConsensusView.explanation}. Value Chain Layers (${thesis.centralThesis.valueAccrualTable.length}).`;
    }
  }
}

function retrieveThesisContext(
  thesis: ThesisDocument,
  section: RefinableSection,
  queryText: string
): RetrievedThesisContext {
  const tokens = tokenize(`${queryText} ${SECTION_KEYWORDS[section].join(' ')}`);
  const queryTokens = tokenize(queryText);

  // Score Evidence Register entries by query + section relevance
  const scoredEvidence = thesis.evidenceRegister.map((item, idx) => {
    const hay = `${item.id} ${item.claim} ${item.source} ${item.period}`.toLowerCase();
    let score = 0;
    for (const qt of queryTokens) {
      if (hay.includes(qt)) score += 4;
    }
    for (const kw of SECTION_KEYWORDS[section]) {
      if (hay.includes(kw)) score += 2;
    }
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 1;
    }
    // Slight preference for verified/filing/primary items over pure unknowns when tied
    if (item.tag === 'V') score += 1.5;
    if (item.tag === 'F' || item.tag === 'S') score += 0.5;
    if (item.id.startsWith('EV-')) score += 0.3;
    return { item, score, idx };
  });

  scoredEvidence.sort((a, b) => b.score - a.score || a.idx - b.idx);
  const matchedEvidence = scoredEvidence.slice(0, Math.min(6, scoredEvidence.length)).map((x) => x.item);

  // Match companies mentioned in query or top ranked
  const lowerQ = queryText.toLowerCase();
  const explicitCompanies = thesis.companies.filter((c) =>
    lowerQ.includes(c.companyName.toLowerCase())
  );
  const matchedCompanies =
    explicitCompanies.length > 0 ? explicitCompanies.slice(0, 4) : thesis.companies.slice(0, 3);

  // Match Red Team questions
  const scoredRedTeam = thesis.redTeamReview.questions.map((q) => {
    const hay = `${q.area} ${q.question} ${q.strongestCounter} ${q.response}`.toLowerCase();
    let score = 0;
    for (const qt of queryTokens) {
      if (hay.includes(qt)) score += 3;
    }
    for (const kw of SECTION_KEYWORDS[section]) {
      if (hay.includes(kw)) score += 1.5;
    }
    return { q, score };
  });
  scoredRedTeam.sort((a, b) => b.score - a.score);
  const matchedRedTeam = scoredRedTeam.slice(0, 3).map((x) => x.q);

  // Relevant deterministic metrics (explicitly 'unknown' when unpopulated!)
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPop = isMarketSizingPopulated(thesis);
  const uePop = isUnitEconomicsPopulated(thesis);
  const baseScen = thesis.marketSizing.scenarios[1];

  const relevantMetrics: Array<{ label: string; value: string; epistemicTag: EvidenceTag }> = [
    {
      label: `${thesis.marketSizing.input.horizonYear} Base Leader SOM`,
      value: msPop ? `${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}` : 'unknown',
      epistemicTag: msPop ? 'I' : 'U',
    },
    {
      label: 'Like-for-Like Share of SAM for Target Scale',
      value: msPop ? `${baseScen.shareSamLikeForLikePct}%` : 'unknown',
      epistemicTag: msPop ? 'I' : 'U',
    },
    {
      label: 'Pre-Marketing Contribution Margin',
      value: uePop
        ? `${thesis.unitEconomics.contributionMarginPct}% (${sym}${thesis.unitEconomics.contributionBeforeMarketing.toFixed(0)}/${thesis.unitEconomics.input.unitName})`
        : 'unknown',
      epistemicTag: uePop ? (thesis.primaryResearchEntries.length > 0 ? 'F' : 'A') : 'U',
    },
    {
      label: '12m LTV:Paid CAC',
      value: uePop && thesis.unitEconomics.input.paidCac > 0
        ? `${thesis.unitEconomics.ltvToPaidCac.toFixed(2)}x`
        : 'unknown',
      epistemicTag: uePop && thesis.unitEconomics.input.paidCac > 0 ? 'A' : 'U',
    },
    {
      label: `Expected Weighted MOIC @ ${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit} Post`,
      value: `${thesis.ventureReturns.expectedMoic.toFixed(2)}x`,
      epistemicTag: 'A',
    },
    {
      label: 'Investability Verdict',
      value: thesis.investabilityVerdict ?? thesis.v4Assassination?.investabilityVerdict ?? 'investable_conditional',
      epistemicTag: thesis.v4Assassination?.doNotInvest ? 'V' : 'I',
    },
  ];

  // Suggested assumptions to test (sourced from VOI plan, primary research plan & matched red-team Qs)
  const suggestedPool: string[] = [];
  if (thesis.v4InformationValue?.prioritizedQuestions.length) {
    for (const q of thesis.v4InformationValue.prioritizedQuestions.slice(0, 3)) {
      suggestedPool.push(`[VOI ${q.voiScore}] ${q.question} (via ${q.recommendedChannel})`);
    }
  }
  for (const item of thesis.primaryResearchPlan.outstandingItems.slice(0, 3)) {
    if (!suggestedPool.includes(item)) suggestedPool.push(item);
  }
  for (const rt of matchedRedTeam.slice(0, 2)) {
    const candidate = `Test ${rt.area}: ${rt.researchNeeded}`;
    if (!suggestedPool.includes(candidate)) suggestedPool.push(candidate);
  }

  return {
    matchedEvidence,
    relevantMetrics,
    matchedCompanies,
    matchedRedTeam,
    suggestedAssumptionsToTest: suggestedPool.slice(0, 4),
    sectionExcerpt: extractSectionSummaryText(thesis, section),
  };
}

function buildDeterministicGroundedAnswer(
  thesis: ThesisDocument,
  section: RefinableSection,
  question: string,
  ctx: RetrievedThesisContext,
  regenerationDelta?: string
): FollowUpAnswer {
  const citedEvidenceIds = ctx.matchedEvidence.map((e) => e.id);
  const epistemicBasis = Array.from(
    new Set([
      ...ctx.matchedEvidence.map((e) => tagToEpistemicLabel(e.tag)),
      ...ctx.relevantMetrics.map((m) => tagToEpistemicLabel(m.epistemicTag)),
    ])
  );

  const evidenceCitationsText = ctx.matchedEvidence
    .slice(0, 4)
    .map((e) => `[${e.id}] (${tagToEpistemicLabel(e.tag)} · ${e.source}): ${e.claim}`)
    .join(' ');

  const redTeamCounter = ctx.matchedRedTeam[0]
    ? `Red-Team Counterpoint (${ctx.matchedRedTeam[0].area}): ${ctx.matchedRedTeam[0].strongestCounter} Current position: ${ctx.matchedRedTeam[0].response}`
    : '';

  const companyLine =
    ctx.matchedCompanies.length > 0
      ? `Relevant companies in universe: ${ctx.matchedCompanies
          .map(
            (c) =>
              `${c.companyName} (Centre ${c.centreScore}, band ${c.minScore}–${c.maxScore}, ${c.knownWeightPct}% known)`
          )
          .join('; ')}.`
      : 'No companies currently indexed in this thesis universe (zero fabricated startups).';

  const parts = [
    `Grounded VC Analysis for "${thesis.industry}" (${section.replace(/_/g, ' ')}):`,
    regenerationDelta ? `Section Regeneration Applied: ${regenerationDelta}.` : `Query: "${question}".`,
    ctx.sectionExcerpt,
    evidenceCitationsText
      ? `Cited Thesis Evidence: ${evidenceCitationsText}`
      : 'No matching evidence entries recorded yet — all unverified inputs remain explicitly unknown.',
    section === 'startup_funnel_and_ranking' || /company|startup|rank|smartivity|skillmatics|panda/i.test(question)
      ? companyLine
      : '',
    redTeamCounter,
  ].filter(Boolean);

  return {
    answer: parts.join(' '),
    citedEvidenceIds,
    epistemicBasis,
    relevantMetrics: ctx.relevantMetrics,
    suggestedAssumptionsToTest: ctx.suggestedAssumptionsToTest,
    modelUsed: 'deterministic-evidence-synthesizer-v5',
    grounded: true,
  };
}

function deduplicateSentences(text: string): string {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  const cleanedParagraphs: string[] = [];

  for (const para of paragraphs) {
    const sentences = para.split(/(?<=[.!?])\s+/);
    const kept: string[] = [];
    for (const s of sentences) {
      const trimmed = s.trim();
      if (!trimmed) continue;
      const norm = trimmed.toLowerCase().replace(/\s+/g, ' ');
      if (seen.has(norm)) continue;
      seen.add(norm);
      kept.push(trimmed);
    }
    if (kept.length > 0) {
      cleanedParagraphs.push(kept.join(' '));
    }
  }
  return cleanedParagraphs.join('\n\n');
}

function stripHallucinatedEvidenceIds(text: string, validIds: Set<string>): string {
  return text
    .replace(/\[((?:EV|ev)-[A-Za-z0-9_-]+)\]/g, (full, id: string) =>
      validIds.has(id) ? full : ''
    )
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .trim();
}

function applyNonRepeatingRefinementTag(
  baseText: string,
  nextVersion: number,
  noteText: string,
  fallbackTag?: string
): string {
  const stripped = baseText
    .replace(
      /\s*\[(?:Section Refinement|Refined|Value-chain & channel review refined|Moat audit refined)[^\]]*\]\s*$/gi,
      ''
    )
    .trim();
  const tag = noteText
    ? ` [Section Refinement v${nextVersion}: ${noteText}]`
    : fallbackTag
      ? ` ${fallbackTag}`
      : '';
  return `${stripped}${tag}`;
}

function normalizeListKey(item: string): string {
  return item
    .replace(/^\[[^\]]+\]\s*/g, '')
    .replace(/^Partner[^:]*:\s*/i, '')
    .replace(/^PARTNER KILL GATE[^:]*:\s*/i, '')
    .trim()
    .toLowerCase();
}

function dedupeStringList(items: string[], maxItems?: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = normalizeListKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (maxItems && out.length >= maxItems) break;
  }
  return out;
}

const VALID_RUBRIC_KEYS = new Set(['RQ', 'MO', 'UE', 'CA', 'FM', 'DA', 'VF']);

function assertFiniteRange(
  name: string,
  val: unknown,
  min: number,
  max: number
): void {
  if (val === undefined) return;
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`INVALID_PAYLOAD: ${name} must be a finite number.`);
  }
  if (val < min || val > max) {
    throw new Error(`INVALID_PAYLOAD: ${name} (${val}) must be between ${min} and ${max}.`);
  }
}

function validateRefineRequestPayload(
  request: RefineThesisSectionRequest,
  patch: RefineAssumptionPatch,
  existing: ThesisDocument
): void {
  if (request.mode !== undefined && request.mode !== 'ask' && request.mode !== 'regenerate') {
    throw new Error(
      `INVALID_REQUEST: mode must be "ask" or "regenerate" (received "${String(request.mode)}").`
    );
  }

  for (const [field, raw] of [
    ['question', request.question],
    ['refinementInstruction', request.refinementInstruction],
    ['customRefinementNote', patch.customRefinementNote],
    ['changeReason', request.changeReason],
  ] as const) {
    if (raw !== undefined) {
      if (typeof raw !== 'string') {
        throw new Error(`INVALID_PAYLOAD: ${field} must be a string.`);
      }
      if (raw.trim().length > 1200) {
        throw new Error(`INVALID_PAYLOAD: ${field} exceeds maximum length of 1200 characters.`);
      }
    }
  }

  if (patch.marketSizingInput !== undefined) {
    if (!patch.marketSizingInput || typeof patch.marketSizingInput !== 'object') {
      throw new Error('INVALID_PAYLOAD: marketSizingInput must be an object.');
    }
    const ms = patch.marketSizingInput;
    assertFiniteRange('marketSizingInput.baseMarketRetailValue', ms.baseMarketRetailValue, 0, 1e9);
    assertFiniteRange('marketSizingInput.targetBrandNetRevenue', ms.targetBrandNetRevenue, 0, 1e9);
    assertFiniteRange('marketSizingInput.totalPopulationM', ms.totalPopulationM, 0, 1e6);
    assertFiniteRange('marketSizingInput.baseYear', ms.baseYear, 1990, 2100);
    assertFiniteRange('marketSizingInput.horizonYear', ms.horizonYear, 1995, 2120);
    const effBaseYear = ms.baseYear ?? existing.marketSizing.input.baseYear;
    const effHorizonYear = ms.horizonYear ?? existing.marketSizing.input.horizonYear;
    if (effHorizonYear <= effBaseYear) {
      throw new Error(
        `INVALID_PAYLOAD: horizonYear (${effHorizonYear}) must be strictly greater than baseYear (${effBaseYear}).`
      );
    }
    if (ms.scenarios !== undefined) {
      if (!Array.isArray(ms.scenarios) || ms.scenarios.length !== 3) {
        throw new Error('INVALID_PAYLOAD: marketSizingInput.scenarios must contain exactly 3 scenarios.');
      }
      for (const sc of ms.scenarios) {
        assertFiniteRange('scenario.cagrPct', sc.cagrPct, -50, 200);
        assertFiniteRange('scenario.segmentShareStartPct', sc.segmentShareStartPct, 0, 100);
        assertFiniteRange('scenario.segmentShareEndPct', sc.segmentShareEndPct, 0, 100);
        assertFiniteRange('scenario.addressableHouseholdsPct', sc.addressableHouseholdsPct, 0, 100);
        assertFiniteRange('scenario.accessibleChannelsPct', sc.accessibleChannelsPct, 0, 100);
        assertFiniteRange('scenario.leaderSomSharePct', sc.leaderSomSharePct, 0, 100);
        assertFiniteRange('scenario.brandNetRealisationPct', sc.brandNetRealisationPct, 0, 100);
      }
    }
  }

  if (patch.unitEconomicsInput !== undefined) {
    if (!patch.unitEconomicsInput || typeof patch.unitEconomicsInput !== 'object') {
      throw new Error('INVALID_PAYLOAD: unitEconomicsInput must be an object.');
    }
    const ue = patch.unitEconomicsInput;
    assertFiniteRange('unitEconomicsInput.netOrderValue', ue.netOrderValue, 0, 1e9);
    assertFiniteRange('unitEconomicsInput.grossMarginPct', ue.grossMarginPct, 0, 100);
    assertFiniteRange('unitEconomicsInput.paymentFeePct', ue.paymentFeePct, 0, 100);
    assertFiniteRange('unitEconomicsInput.fulfilmentPct', ue.fulfilmentPct, 0, 100);
    assertFiniteRange('unitEconomicsInput.returnsRtoPct', ue.returnsRtoPct, 0, 100);
    assertFiniteRange('unitEconomicsInput.platformFeePct', ue.platformFeePct, 0, 100);
    assertFiniteRange('unitEconomicsInput.paidCac', ue.paidCac, 0, 1e9);
    assertFiniteRange('unitEconomicsInput.organicSharePct', ue.organicSharePct, 0, 99.9);
    assertFiniteRange('unitEconomicsInput.ordersPerCustomer12m', ue.ordersPerCustomer12m, 0, 1000);
    assertFiniteRange('unitEconomicsInput.targetLtvCacRatio', ue.targetLtvCacRatio, 0.1, 100);

    const effVariablePct =
      (ue.paymentFeePct ?? existing.unitEconomics.input.paymentFeePct) +
      (ue.fulfilmentPct ?? existing.unitEconomics.input.fulfilmentPct) +
      (ue.returnsRtoPct ?? existing.unitEconomics.input.returnsRtoPct) +
      (ue.platformFeePct ?? existing.unitEconomics.input.platformFeePct);
    if (effVariablePct > 100) {
      throw new Error(
        `INVALID_PAYLOAD: Combined variable cost percentages (${effVariablePct.toFixed(1)}%) exceed 100%.`
      );
    }
  }

  if (patch.ventureReturnsInput !== undefined) {
    if (!patch.ventureReturnsInput || typeof patch.ventureReturnsInput !== 'object') {
      throw new Error('INVALID_PAYLOAD: ventureReturnsInput must be an object.');
    }
    const vr = patch.ventureReturnsInput;
    assertFiniteRange('ventureReturnsInput.checkSize', vr.checkSize, 0.001, 1e9);
    assertFiniteRange('ventureReturnsInput.entryPostMoney', vr.entryPostMoney, 0.001, 1e9);
    assertFiniteRange('ventureReturnsInput.followOnCapital', vr.followOnCapital, 0, 1e9);
    const effCheck = vr.checkSize ?? existing.ventureReturns.input.checkSize;
    const effPost = vr.entryPostMoney ?? existing.ventureReturns.input.entryPostMoney;
    if (effCheck > effPost) {
      throw new Error(
        `INVALID_PAYLOAD: checkSize (${effCheck}) cannot exceed entryPostMoney (${effPost}).`
      );
    }
    if (vr.outcomes !== undefined) {
      if (!Array.isArray(vr.outcomes) || vr.outcomes.length === 0) {
        throw new Error('INVALID_PAYLOAD: ventureReturnsInput.outcomes must be a non-empty array.');
      }
      let probSum = 0;
      for (const o of vr.outcomes) {
        assertFiniteRange('outcome.probabilityPct', o.probabilityPct, 0, 100);
        assertFiniteRange('outcome.cumulativeDilutionPct', o.cumulativeDilutionPct, 0, 99.9);
        assertFiniteRange('outcome.yearsToExit', o.yearsToExit, 0.5, 30);
        probSum += o.probabilityPct;
      }
      if (Math.abs(probSum - 100) > 0.5) {
        throw new Error(
          `INVALID_PAYLOAD: Outcome probabilities must sum to 100% (received ${probSum.toFixed(1)}%).`
        );
      }
    }
  }

  if (patch.rubricCriteria !== undefined) {
    if (!Array.isArray(patch.rubricCriteria) || patch.rubricCriteria.length === 0) {
      throw new Error('INVALID_PAYLOAD: rubricCriteria must be a non-empty array.');
    }
    let weightSum = 0;
    for (const c of patch.rubricCriteria) {
      if (!c || typeof c !== 'object' || !VALID_RUBRIC_KEYS.has(String(c.key))) {
        throw new Error(`INVALID_PAYLOAD: Unknown rubric criterion key "${String(c?.key)}".`);
      }
      assertFiniteRange(`rubricCriteria.${c.key}.weightPct`, c.weightPct, 0, 100);
      weightSum += c.weightPct;
    }
    if (weightSum <= 0) {
      throw new Error('INVALID_PAYLOAD: Total rubric criterion weight must be greater than 0.');
    }
  }
}

async function generateGroundedFollowUpAnswer(
  thesis: ThesisDocument,
  section: RefinableSection,
  question: string,
  disableLiveLlm?: boolean,
  regenerationDelta?: string
): Promise<FollowUpAnswer> {
  const ctx = retrieveThesisContext(thesis, section, question);
  const deterministic = buildDeterministicGroundedAnswer(
    thesis,
    section,
    question,
    ctx,
    regenerationDelta
  );

  if ((!isGeminiDirectConfigured() && !isOpenRouterConfigured()) || disableLiveLlm === true) {
    return deterministic;
  }

  const evidenceBlock = ctx.matchedEvidence
    .map((e) => `[${e.id}] (tag=${e.tag}/${tagToEpistemicLabel(e.tag)}, source=${e.source}, period=${e.period}): ${e.claim}`)
    .join('\n');

  const metricsBlock = ctx.relevantMetrics
    .map((m) => `- ${m.label}: ${m.value} [${m.epistemicTag}/${tagToEpistemicLabel(m.epistemicTag)}]`)
    .join('\n');

  const redTeamBlock = ctx.matchedRedTeam
    .map((q) => `- [${q.area}] Q: ${q.question} | Counter: ${q.strongestCounter} | Response: ${q.response}`)
    .join('\n');

  const systemPrompt = [
    'You are an institutional VC investment committee partner assistant.',
    'STRICT GROUNDING & ANTI-CONTRADICTION RULES:',
    '1. Answer ONLY using the thesis evidence, deterministic metrics, and red-team context provided below.',
    '2. NEVER invent, estimate, or introduce any market size, revenue, margin, CAC, valuation, or company not explicitly present in the provided context.',
    '3. Keep unknown metrics explicitly labeled "unknown".',
    '4. Cite supporting evidence inline using exact bracketed IDs such as [EV-01] or [EV-CMP-01] from the provided Evidence Register. Never invent citation IDs.',
    '5. Preserve epistemic clarity (distinguish verified facts vs secondary estimates vs company claims vs illustrative assumptions vs unknowns).',
    '6. Never repeat sentences or contradict deterministic metrics; if the question implies a figure contradicting the deterministic model, flag the discrepancy plainly.',
  ].join('\n');

  const userPrompt = [
    `Thesis: ${thesis.title} (v${thesis.version}) | Industry: ${thesis.industry} | Geography: ${thesis.geography}`,
    `Target Section: ${section}`,
    regenerationDelta ? `Regeneration Delta Applied: ${regenerationDelta}` : '',
    `Partner Question: ${question}`,
    `\nSection Snapshot:\n${ctx.sectionExcerpt}`,
    `\nDeterministic Metrics:\n${metricsBlock}`,
    `\nEvidence Register Matches:\n${evidenceBlock || 'NONE'}`,
    `\nRed-Team Context:\n${redTeamBlock || 'NONE'}`,
    '\nProvide a concise, analytical, strictly cited institutional response (4-6 crisp sentences, zero repetition).',
  ]
    .filter(Boolean)
    .join('\n');

  const llmCall = isGeminiDirectConfigured()
    ? await callGeminiDirect({
        tier: 'default',
        systemPrompt,
        userPrompt,
        temperature: 0.1,
        maxTokens: 500,
        timeoutMs: 12_000,
      }).then(async (directRes) => {
        if (directRes.ok && directRes.text) return directRes;
        if (!isOpenRouterConfigured()) return directRes;
        return callGoogleViaOpenRouter({
          model: VERIFIED_GOOGLE_MODELS.default,
          tier: 'default',
          systemPrompt,
          userPrompt,
          temperature: 0.1,
          maxTokens: 500,
          timeoutMs: 12_000,
        });
      })
    : await callGoogleViaOpenRouter({
        model: VERIFIED_GOOGLE_MODELS.default,
        tier: 'default',
        systemPrompt,
        userPrompt,
        temperature: 0.1,
        maxTokens: 500,
        timeoutMs: 12_000,
      });

  if (!llmCall.ok || !llmCall.text) {
    return deterministic;
  }

  // Verify citations strictly belong to thesis.evidenceRegister, strip any hallucinated EV IDs, and deduplicate
  const validIds = new Set(thesis.evidenceRegister.map((e) => e.id));
  const sanitized = deduplicateSentences(stripHallucinatedEvidenceIds(llmCall.text.trim(), validIds));
  if (!sanitized) {
    return deterministic;
  }

  const inlineMatches = [...sanitized.matchAll(/\[([A-Za-z0-9_-]+)\]/g)]
    .map((m) => m[1])
    .filter((id) => validIds.has(id));

  let finalText = sanitized;
  const citedIds =
    inlineMatches.length > 0
      ? Array.from(new Set(inlineMatches))
      : deterministic.citedEvidenceIds;

  if (inlineMatches.length === 0 && citedIds.length > 0) {
    finalText = `${finalText} (Evidence Basis: ${citedIds.slice(0, 4).map((id) => `[${id}]`).join(', ')})`;
  }

  const citedItems = thesis.evidenceRegister.filter((e) => citedIds.includes(e.id));
  const epistemicBasis = Array.from(
    new Set([
      ...citedItems.map((e) => tagToEpistemicLabel(e.tag)),
      ...ctx.relevantMetrics.map((m) => tagToEpistemicLabel(m.epistemicTag)),
    ])
  );

  return {
    answer: finalText,
    citedEvidenceIds: citedIds,
    epistemicBasis,
    relevantMetrics: ctx.relevantMetrics,
    suggestedAssumptionsToTest: ctx.suggestedAssumptionsToTest,
    modelUsed: llmCall.modelUsed,
    grounded: true,
  };
}

function evidenceTagToV5Class(tag: EvidenceTag): EpistemicFourClassV5 {
  if (tag === 'V' || tag === 'F') return 'verified_fact';
  if (tag === 'S') return 'estimate';
  if (tag === 'A' || tag === 'H') return 'assumption';
  return 'investment_opinion';
}

function buildRegeneratedDevilsAdvocateV5(params: {
  thesis: ThesisDocument;
  assassination: ThesisAssassinationReportV4 | undefined;
  marketSizing: MarketSizingModel;
  unitEconomics: UnitEconomicsModel;
  ventureReturns: VentureReturnModel;
  companies: ScoredCompanyRecord[];
  noteText: string;
  now: string;
}): DevilsAdvocateReviewV5 {
  const { thesis, assassination, marketSizing, unitEconomics, ventureReturns, companies, noteText, now } = params;
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPop = marketSizing.input.baseMarketRetailValue > 0;
  const uePop = unitEconomics.input.netOrderValue > 0;
  const baseScen = marketSizing.scenarios[1];
  const topEvidenceIds = thesis.evidenceRegister.slice(0, 4).map((e) => e.id);
  const fatalCount = assassination?.fatalFlaws.length ?? 0;
  const severeCount = assassination?.challenges.filter((c) => c.severity === 'severe').length ?? 0;
  const unknownVarsCount = thesis.v4CompiledModel?.unknownVariablesCount ?? 0;
  const unresolvedCount = thesis.unresolvedContradictions.length;

  const verdict = assassination?.investabilityVerdict ?? thesis.investabilityVerdict ?? 'investable_conditional';
  const verdictImpact: DevilsAdvocateReviewV5['verdictImpact'] =
    verdict === 'not_investable'
      ? 'downgraded_to_not_investable'
      : verdict === 'monitor_only'
        ? 'capped_at_monitor_only'
        : verdict === 'investable_high_conviction'
          ? 'survived_challenge'
          : 'conditional_with_gates';

  const overallSkepticismScore = Math.min(
    100,
    Math.max(
      15,
      25 + fatalCount * 28 + severeCount * 12 + Math.min(20, unknownVarsCount * 2) + Math.min(15, unresolvedCount * 5)
    )
  );

  const strongestChallenge = assassination?.challenges[0];
  const topVoi = thesis.v4InformationValue?.prioritizedQuestions[0];
  const topCompany = companies[0];

  const sevenPointChallenge: DevilsAdvocateQuestionV5[] = [
    {
      id: 'why_not_invest',
      question: `Why should our Investment Committee NOT invest in ${thesis.industry} (${thesis.geography}) right now?`,
      severity: fatalCount > 0 ? 'fatal' : severeCount >= 2 ? 'severe' : 'moderate',
      answer:
        strongestChallenge?.strongestCounterargument ||
        assassination?.verdictRationale ||
        `Expected MOIC (${ventureReturns.expectedMoic.toFixed(2)}x at ${sym}${ventureReturns.input.entryPostMoney} ${unit} post) and ${unknownVarsCount} unverified model variables leave thin margin of safety.${noteText ? ` Partner stress focus: ${noteText}` : ''}`,
      epistemicClass: fatalCount > 0 ? 'verified_fact' : 'investment_opinion',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger:
        strongestChallenge?.falsificationCondition ||
        thesis.centralThesis.falsificationConditions[0] ||
        'Audited cohort contribution fails to sustain positive unit payback.',
      mitigationOrDiligenceAction:
        strongestChallenge?.nextResearch ||
        topVoi?.founderQuestion ||
        'Require audited cohort contribution and channel margin proof before term sheet.',
    },
    {
      id: 'assumptions_wrong',
      question: 'Which core model assumptions are most likely wrong and flip the verdict?',
      severity: !uePop || !msPop ? 'severe' : unitEconomics.ltvToPaidCac < 2.5 ? 'severe' : 'moderate',
      answer: uePop
        ? `Unit model depends on ${unitEconomics.input.grossMarginPct}% GM, ${unitEconomics.contributionMarginPct}% pre-marketing CM, ${unitEconomics.input.organicSharePct}% organic share, and ${unitEconomics.input.ordersPerCustomer12m}x 12m repeat (LTV:Paid CAC ${unitEconomics.ltvToPaidCac.toFixed(2)}x). Stressed MOIC is ${assassination?.financialDownsideStress.stressedExpectedMoic ?? 'unknown'}x.`
        : `Core unit economics inputs (AOV, gross margin, paid CAC, repeat cadence) remain explicitly unknown (${unknownVarsCount} unverified variables); relying on unverified founder projections risks mispricing.`,
      epistemicClass: uePop ? 'assumption' : 'investment_opinion',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'Audited blended CAC payback exceeds 12 months or channel fees compress CM below 25%.',
      mitigationOrDiligenceAction: 'Verify 12-month cohort retention & full channel fee waterfall from audited accounting exports.',
    },
    {
      id: 'attractive_vs_large',
      question: 'Is this sector genuinely venture-attractive, or merely a large low-margin profit pool?',
      severity: msPop && baseScen.shareSamLikeForLikePct > 25 ? 'severe' : 'moderate',
      answer: msPop
        ? `Reaching ${sym}${marketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit} net revenue requires ${baseScen.shareSamLikeForLikePct}% like-for-like share of horizon SAM (${sym}${baseScen.samHorizonRetail.toLocaleString()} ${unit} retail); value accrual concentrates in ${thesis.centralThesis.valueAccrualTable[0]?.layer || 'distribution channels'}.`
        : `Headline category TAM/SAM remains unknown; distribution channel take-rates (${thesis.distribution.channelConclusion.slice(0, 140)}) can absorb brand gross margin even in a large category.`,
      epistemicClass: msPop ? 'estimate' : 'investment_opinion',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'Platform take-rates + ad taxes consume >40% of net realisation across top channels.',
      mitigationOrDiligenceAction: 'Audit brand net realisation vs MRP across direct, marketplace, and offline channels.',
    },
    {
      id: 'venture_scale_startups',
      question: 'Do investable, venture-scale startups actually exist in the screened universe at disciplined entry prices?',
      severity: companies.length === 0 ? 'severe' : ventureReturns.expectedMoic < 2.0 ? 'severe' : 'moderate',
      answer:
        companies.length > 0 && topCompany
          ? `${companies.length} companies indexed; #1 ${topCompany.companyName} scores ${topCompany.centreScore} (band ${topCompany.minScore}–${topCompany.maxScore}, ${topCompany.knownWeightPct}% known). At ${sym}${ventureReturns.input.entryPostMoney} ${unit} post, expected MOIC is ${ventureReturns.expectedMoic.toFixed(2)}x.`
          : `Zero verified startups currently indexed in this thesis universe; venture-scale investability cannot be assumed without primary pipeline sourcing.`,
      epistemicClass: companies.length > 0 ? 'estimate' : 'verified_fact',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'No discoverable startup clears mandatory entry valuation and repeat retention gates.',
      mitigationOrDiligenceAction: 'Run founder pipeline checks and enforce entry valuation ceiling tied to >=2.5x expected MOIC.',
    },
    {
      id: 'contradicting_evidence',
      question: 'What contradicting evidence or trade-channel conflicts remain unresolved?',
      severity: unresolvedCount >= 3 ? 'severe' : unresolvedCount > 0 ? 'moderate' : 'watch',
      answer:
        unresolvedCount > 0
          ? `${unresolvedCount} unresolved contradiction(s): ${thesis.unresolvedContradictions.slice(0, 2).join(' | ')}`
          : 'No explicit source contradictions logged yet; absence of contradictions reflects limited primary fieldwork rather than confirmed consensus.',
      epistemicClass: unresolvedCount > 0 ? 'verified_fact' : 'investment_opinion',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'Independent regulatory/filing checks confirm the bear-case interpretation of conflicting figures.',
      mitigationOrDiligenceAction: 'Reconcile conflicting claims directly against statutory filings and channel buyer interviews.',
    },
    {
      id: 'ic_grilling_questions',
      question: 'What are the hardest Investment Committee grilling questions the deal team must answer cold?',
      severity: 'moderate',
      answer:
        thesis.redTeamReview.questions.length > 0
          ? thesis.redTeamReview.questions
              .slice(0, 2)
              .map((q) => `[${q.area}] ${q.question}`)
              .join(' | ')
          : `Defend why ${thesis.industry} avoids channel commoditization and how ${sym}${ventureReturns.input.entryPostMoney} ${unit} entry valuation clears fund-return hurdles.`,
      epistemicClass: 'investment_opinion',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'Deal team cannot substantiate unit payback or defensibility with non-founder primary proof.',
      mitigationOrDiligenceAction: 'Complete Analyst IC Prep Pack number-defence drills prior to partner vote.',
    },
    {
      id: 'missing_information',
      question: 'What highest-VOI missing information must be obtained before committing capital?',
      severity: unknownVarsCount >= 6 ? 'severe' : 'moderate',
      answer: topVoi
        ? `Top VOI bottleneck (score ${topVoi.voiScore}): ${topVoi.question} — obtain via ${topVoi.recommendedChannel} (${topVoi.requiredDocument}).`
        : thesis.primaryResearchPlan.outstandingItems.slice(0, 2).join(' | ') ||
          'Primary customer cohort retention, audited P&L, and channel margin waterfalls remain unverified.',
      epistemicClass: 'verified_fact',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
      disconfirmationTrigger: 'Founder refuses data-room disclosure of cohort retention or audited channel economics.',
      mitigationOrDiligenceAction:
        topVoi?.interviewPrompt || 'Execute Week 1–2 primary fieldwork checklist before issuing term sheet.',
    },
  ];

  const bearCore =
    assassination?.verdictRationale ||
    `Devil's Advocate review (${verdict}) flags ${fatalCount} fatal flaw(s), ${severeCount} severe risk(s), and ${unknownVarsCount} unknown model input(s).`;

  return {
    generatedAt: now,
    industry: thesis.industry,
    geography: thesis.geography,
    overallSkepticismScore,
    verdictImpact,
    sevenPointChallenge,
    fatalFlawsCount: fatalCount,
    unresolvedContradictionsCount: unresolvedCount,
    executiveBearSummary: noteText
      ? `${bearCore} Partner Devil's Advocate focus: ${noteText}`
      : bearCore,
  };
}

function buildRegeneratedMandateAlignmentV5(params: {
  thesis: ThesisDocument;
  rubric: InvestmentRubric;
  unitEconomics: UnitEconomicsModel;
  ventureReturns: VentureReturnModel;
  activeMandate: FundDnaMandateV4 | null;
  noteText: string;
  now: string;
}): MandateAlignmentReportV5 {
  const { thesis, rubric, unitEconomics, ventureReturns, activeMandate, noteText, now } = params;
  const fp = rubric.fundParameters;
  const fundName = activeMandate?.parameters.fundName || fp.fundName;
  const currency = activeMandate?.parameters.currency || (fp.currency === 'INR_CR' ? 'INR' : 'USD');
  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;

  const industryBlob = `${thesis.industry} ${thesis.subSector} ${thesis.title}`.toLowerCase();
  const geoBlob = thesis.geography.toLowerCase();

  // 1. Exclusions check
  const exclusionRules = [
    ...(activeMandate?.parameters.esgAndEthicalExclusions ?? []),
    ...(activeMandate?.exclusions.map((e) => e.label) ?? []),
    ...rubric.exclusions.map((e) => `${e.label} ${e.expression}`),
  ];
  const triggeredExclusions = exclusionRules.filter((rule) => {
    const tokens = rule
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !STOP_WORDS.has(t));
    return tokens.some((tok) => industryBlob.includes(tok));
  });
  const excludedByMandate = triggeredExclusions.length > 0;

  // 2. Sector check
  const sectorMandates = activeMandate?.parameters.sectorMandates ?? [];
  const sectorMatched =
    sectorMandates.length === 0 ||
    sectorMandates.some((s) =>
      s
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((t) => t.length >= 3)
        .some((tok) => industryBlob.includes(tok))
    );
  const sectorScore = excludedByMandate ? 0 : sectorMatched ? 85 : 55;

  // 3. Geography check
  const mandateGeos = activeMandate?.parameters.geographyFocus ?? [fp.geographyFocus];
  const geoMatched = mandateGeos.some((g) => {
    const gl = g.toLowerCase();
    return gl.includes('global') || geoBlob.includes(gl) || gl.includes(geoBlob.split('(')[0].trim());
  });
  const geoScore = geoMatched ? 90 : 45;

  // 4. Stage check
  const mandateStages = activeMandate?.parameters.stageFocus ?? [fp.stageFocus];
  const companyStages = thesis.companies.map((c) => c.stage.toLowerCase());
  const stageMatched =
    companyStages.length === 0 ||
    mandateStages.some((st) => companyStages.some((cs) => cs.includes(st.toLowerCase().split('/')[0].trim())));
  const stageScore = companyStages.length === 0 ? 65 : stageMatched ? 85 : 50;

  // 5. Check & Valuation cap check
  const entryCap = activeMandate?.parameters.entryValuationCap ?? fp.entryPostMoney;
  const checkMin = activeMandate?.parameters.targetCheckMin ?? fp.checkSize * 0.5;
  const checkMax = activeMandate?.parameters.targetCheckMax ?? fp.checkSize * 1.5;
  const entryValOk = ventureReturns.input.entryPostMoney <= entryCap;
  const checkOk =
    ventureReturns.input.checkSize >= checkMin && ventureReturns.input.checkSize <= checkMax;
  const valScore = entryValOk && checkOk ? 90 : entryValOk || checkOk ? 65 : 35;

  // 6. Business model & gross margin floor check
  const gmFloor = activeMandate?.parameters.grossMarginFloorPct ?? 50;
  const uePop = unitEconomics.input.netOrderValue > 0;
  const gmOk = uePop && unitEconomics.input.grossMarginPct >= gmFloor;
  const bmScore = !uePop ? 55 : gmOk ? 85 : 35;

  const dimensionChecks: MandateDimensionCheckV5[] = [
    {
      dimension: 'sector',
      label: 'Sector Mandate Fit',
      status: excludedByMandate ? 'excluded' : sectorMatched ? 'aligned' : 'partial',
      score: sectorScore,
      weightPct: 25,
      mandateRule: sectorMandates.length > 0 ? sectorMandates.join(', ') : `Open to ${thesis.industry}`,
      industryObserved: `${thesis.industry} (${thesis.subSector})`,
      impactOnVerdict: sectorMatched
        ? 'Within fund sector focus.'
        : 'Outside primary sector focus — requires partner exception.',
    },
    {
      dimension: 'geography',
      label: 'Geography Focus',
      status: geoMatched ? 'aligned' : 'misaligned',
      score: geoScore,
      weightPct: 15,
      mandateRule: mandateGeos.join(', '),
      industryObserved: thesis.geography,
      impactOnVerdict: geoMatched ? 'Matches fund geography.' : 'Geography mismatch against active mandate.',
    },
    {
      dimension: 'stage',
      label: 'Stage Discipline',
      status: companyStages.length === 0 ? 'partial' : stageMatched ? 'aligned' : 'partial',
      score: stageScore,
      weightPct: 15,
      mandateRule: mandateStages.join(', '),
      industryObserved:
        companyStages.length > 0 ? Array.from(new Set(thesis.companies.map((c) => c.stage))).join(', ') : 'Unverified (0 companies)',
      impactOnVerdict: stageMatched ? 'Stage profile aligns with fund strategy.' : 'Stage drift detected in target universe.',
    },
    {
      dimension: 'check_and_valuation',
      label: 'Cheque Size & Entry Valuation Cap',
      status: entryValOk && checkOk ? 'aligned' : entryValOk || checkOk ? 'partial' : 'misaligned',
      score: valScore,
      weightPct: 20,
      mandateRule: `Cheque ${sym}${checkMin}–${checkMax} ${unit}, Entry Cap <= ${sym}${entryCap} ${unit}`,
      industryObserved: `Modelled ${sym}${ventureReturns.input.checkSize} ${unit} @ ${sym}${ventureReturns.input.entryPostMoney} ${unit} post (${ventureReturns.expectedMoic.toFixed(2)}x MOIC)`,
      impactOnVerdict: entryValOk
        ? 'Entry post-money respects fund valuation cap.'
        : `Entry valuation (${sym}${ventureReturns.input.entryPostMoney} ${unit}) breaches cap (${sym}${entryCap} ${unit}).`,
    },
    {
      dimension: 'business_model',
      label: 'Business Model & Gross Margin Floor',
      status: !uePop ? 'partial' : gmOk ? 'aligned' : 'misaligned',
      score: bmScore,
      weightPct: 15,
      mandateRule: `Gross Margin >= ${gmFloor}% (${thesis.businessModelArchetype})`,
      industryObserved: uePop
        ? `${unitEconomics.input.grossMarginPct}% GM · ${unitEconomics.contributionMarginPct}% CM`
        : 'UNKNOWN (unit economics unverified)',
      impactOnVerdict: !uePop
        ? 'Cannot confirm gross margin floor until audited unit economics are provided.'
        : gmOk
          ? 'Clears fund gross margin floor.'
          : `Gross margin (${unitEconomics.input.grossMarginPct}%) falls below ${gmFloor}% floor.`,
    },
    {
      dimension: 'exclusions',
      label: 'Hard Mandate & ESG Exclusions',
      status: excludedByMandate ? 'excluded' : 'aligned',
      score: excludedByMandate ? 0 : 100,
      weightPct: 10,
      mandateRule: exclusionRules.length > 0 ? exclusionRules.slice(0, 3).join('; ') : 'Standard institutional exclusions',
      industryObserved: excludedByMandate ? `Triggered: ${triggeredExclusions.join('; ')}` : 'No exclusions triggered',
      impactOnVerdict: excludedByMandate ? 'Hard pass triggered by mandate exclusion.' : 'Clears all exclusion filters.',
    },
  ];

  const overallFitScore = excludedByMandate
    ? 0
    : Math.round(
        dimensionChecks.reduce((acc, d) => acc + (d.score * d.weightPct) / 100, 0)
      );

  const alignmentVerdict: MandateAlignmentReportV5['alignmentVerdict'] = excludedByMandate
    ? 'outside_mandate'
    : overallFitScore >= 78
      ? 'strong_mandate_fit'
      : overallFitScore >= 58
        ? 'conditional_mandate_fit'
        : 'weak_mandate_fit';

  const recommendedAction: MandateAlignmentReportV5['recommendedAction'] = excludedByMandate
    ? 'pass_outside_mandate'
    : alignmentVerdict === 'strong_mandate_fit' && thesis.investabilityVerdict !== 'not_investable'
      ? 'lead_deep_diligence'
      : alignmentVerdict === 'conditional_mandate_fit'
        ? 'conditional_pilot_diligence'
        : 'monitor_for_inflection';

  const tailoredIcFocusPoints = dedupeStringList(
    [
      ...(noteText ? [`Partner Mandate Focus: ${noteText}`] : []),
      !entryValOk
        ? `Negotiate entry post-money at or below ${sym}${entryCap} ${unit} cap.`
        : `Verify ${ventureReturns.expectedMoic.toFixed(2)}x expected MOIC holds under realistic follow-on dilution.`,
      !uePop
        ? `Validate gross margin >= ${gmFloor}% floor with audited COGS before IC vote.`
        : `Stress-test ${unitEconomics.contributionMarginPct}% contribution margin across marketplace & offline channels.`,
      `Confirm ${thesis.geography} distribution moat aligns with ${fundName} horizon (${fp.horizonYears}y).`,
    ],
    5
  );

  return {
    evaluatedAt: now,
    fundName,
    currency,
    overallFitScore,
    alignmentVerdict,
    excludedByMandate,
    exclusionReasons: triggeredExclusions,
    recommendedAction,
    partnerHeadline: excludedByMandate
      ? `Outside ${fundName} mandate due to hard exclusion (${triggeredExclusions[0]}).`
      : `${fundName} Mandate Fit: ${overallFitScore}/100 (${alignmentVerdict.replace(/_/g, ' ')}) for ${thesis.industry}.`,
    dimensionChecks,
    tailoredIcFocusPoints,
    verdictOverrideReason: excludedByMandate
      ? `Hard mandate exclusion overrides sector attractiveness (${triggeredExclusions.join('; ')}).`
      : thesis.investabilityVerdict === 'not_investable'
        ? 'Assassination verdict (not_investable) caps capital deployment regardless of mandate fit.'
        : undefined,
  };
}

function buildRegeneratedResearchDepthV5(params: {
  thesis: ThesisDocument;
  marketSizing: MarketSizingModel;
  unitEconomics: UnitEconomicsModel;
  assassination: ThesisAssassinationReportV4 | undefined;
  noteText: string;
  now: string;
}): ResearchDepthBriefV5 {
  const { thesis, marketSizing, unitEconomics, assassination, noteText, now } = params;
  const vertical: IndustryVerticalV4 =
    thesis.v4ResearchPlan?.vertical ?? thesis.v5ResearchDepth?.vertical ?? 'general_venture';
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPop = marketSizing.input.baseMarketRetailValue > 0;
  const uePop = unitEconomics.input.netOrderValue > 0;
  const topEvidenceIds = thesis.evidenceRegister.slice(0, 4).map((e) => e.id);

  const whyNowDrivers = thesis.centralThesis.whatIsChanging.slice(0, 4).map((w) => ({
    label: w.shift,
    detail: w.evidence,
    epistemicClass: evidenceTagToV5Class(w.tag),
  }));

  const baseBrief =
    thesis.v5ResearchDepth?.valueChainLayers && thesis.v5ResearchDepth.valueChainLayers.length >= 5
      ? null
      : buildResearchDepthBriefV5({
          industry: thesis.industry,
          subSector: thesis.subSector,
          geography: thesis.geography,
          vertical,
          archetype: thesis.businessModelArchetype,
          fundParameters: thesis.rubric.fundParameters,
          evidenceRegister: thesis.evidenceRegister,
          marketSizing,
          unitEconomics,
          ventureReturns: thesis.ventureReturns,
          compiledModel: thesis.v4CompiledModel,
          assassination,
        });

  const valueChainLayers: ValueChainLayerV5[] =
    thesis.v5ResearchDepth?.valueChainLayers && thesis.v5ResearchDepth.valueChainLayers.length >= 5
      ? thesis.v5ResearchDepth.valueChainLayers.map((layer) => ({ ...layer }))
      : baseBrief?.valueChainLayers ?? thesis.centralThesis.valueAccrualTable.map((row, idx) => ({
          layer: row.layer,
          role: row.evidenceAndClass,
          typicalMarginStructure:
            thesis.distribution.channelWaterfalls[idx]?.costDetail ||
            (uePop ? `Observed pre-marketing CM ${unitEconomics.contributionMarginPct}%` : 'Margin structure pending primary verification'),
          marginTag: evidenceTagToV5Class(row.tag),
          incumbentControl: idx === 0 ? 'high' : 'moderate',
          ventureCapturePotential: idx === thesis.centralThesis.valueAccrualTable.length - 1 ? 'high' : 'selective',
          structuralInsight: row.whoCapturesValue,
        }));

  const nonObviousInsights: NonObviousInsightV5[] = [
    {
      id: 'noi_1',
      headline: thesis.centralThesis.nonConsensusView.headline,
      conventionalWisdom: `Consensus treats ${thesis.industry} as a straightforward TAM-expansion play.`,
      nonObviousReality: thesis.centralThesis.nonConsensusView.explanation,
      epistemicClass: evidenceTagToV5Class(thesis.centralThesis.nonConsensusView.tag),
      implicationForSelection:
        thesis.executiveSummary.recommendations[0] ||
        'Back operators with verifiable repeat economics and controlled channel acquisition costs.',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
    },
    ...(thesis.redTeamReview.questions.slice(0, 2).map((q, i) => ({
      id: `noi_${i + 2}`,
      headline: `${q.area}: Structural Reality Check`,
      conventionalWisdom: q.question,
      nonObviousReality: `${q.strongestCounter} Current position: ${q.response}`,
      epistemicClass: 'investment_opinion' as const,
      implicationForSelection: q.researchNeeded,
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
    }))),
  ];

  if (noteText) {
    nonObviousInsights.push({
      id: 'noi_partner',
      headline: 'Partner Research Depth Refinement',
      conventionalWisdom: 'Baseline framing prior to partner section refinement.',
      nonObviousReality: noteText,
      epistemicClass: 'assumption',
      implicationForSelection: 'Validate explicitly during primary diligence interviews.',
      supportingEvidenceIds: topEvidenceIds.slice(0, 2),
    });
  }

  let verifiedFacts = 0;
  let estimates = 0;
  let assumptions = 0;
  let opinions = 0;
  let unknowns = thesis.v4CompiledModel?.unknownVariablesCount ?? 0;
  for (const ev of thesis.evidenceRegister) {
    if (ev.tag === 'V') verifiedFacts += 1;
    else if (ev.tag === 'S' || ev.tag === 'F') estimates += 1;
    else if (ev.tag === 'A' || ev.tag === 'H') assumptions += 1;
    else if (ev.tag === 'I') opinions += 1;
    else unknowns += 1;
  }

  const topVoi = thesis.v4InformationValue?.prioritizedQuestions[0];

  return {
    generatedAt: now,
    industry: thesis.industry,
    geography: thesis.geography,
    vertical,
    thirtySecondBrief: {
      oneSentenceHypothesis: thesis.executiveSummary.revisedAnswer.slice(0, 360),
      whyNowDrivers:
        whyNowDrivers.length > 0
          ? whyNowDrivers
          : [
              {
                label: 'Category Timing',
                detail: thesis.centralThesis.whyNowAndHistory.slice(0, 200),
                epistemicClass: 'investment_opinion',
              },
            ],
      structuralCatch:
        assassination?.fatalFlaws[0] ||
        assassination?.challenges[0]?.strongestCounterargument ||
        thesis.distribution.channelConclusion,
      recommendedFirstMove:
        noteText ||
        (topVoi
          ? `Close #1 VOI gap: ${topVoi.question} via ${topVoi.recommendedChannel}.`
          : thesis.primaryResearchPlan.outstandingItems[0] ||
            'Verify audited cohort retention and channel contribution margins.'),
    },
    valueChainLayers,
    nonObviousInsights,
    distributionAndBuyerBehavior: {
      buyerProfile:
        thesis.consumerEvidence.segments[0]
          ? `${thesis.consumerEvidence.segments[0].segment} (decision maker: ${thesis.consumerEvidence.segments[0].decisionMaker})`
          : `Target buyers in ${thesis.industry} (${thesis.geography})`,
      purchaseCadenceAndRepeatLever: thesis.retentionAnalysis.summary,
      pricingWallAnalysis: msPop
        ? `Horizon Base SAM ${sym}${marketSizing.scenarios[1].samHorizonRetail.toLocaleString()} ${unit}; target brand net revenue ${sym}${marketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit} (${marketSizing.scenarios[1].shareSamLikeForLikePct}% LFL SAM share).`
        : 'Willingness-to-pay ceiling and bottom-up TAM/SAM remain unknown until primary pricing checks complete.',
      channelEconomicsSummary: thesis.distribution.channelConclusion,
      epistemicClass: uePop ? 'estimate' : 'investment_opinion',
    },
    regulatoryAndExitLandscape: {
      policyBarrierVsBrandMoat: `${thesis.defensibility.regulatoryTitle}: ${thesis.defensibility.regulatoryAnalysis}`,
      strategicBuyerClasses:
        thesis.exitComparables.length > 0
          ? thesis.exitComparables.slice(0, 4).map((c) => c.transaction)
          : ['Category strategic acquirers', 'Regional PE roll-ups', 'Public market listings'],
      exitMultipleBenchmarks:
        thesis.exitComparables.length > 0
          ? thesis.exitComparables.slice(0, 3).map((c) => `${c.transaction} (${c.figure})`).join(' | ')
          : 'Exit multiple benchmarks pending verified comparable transactions.',
      epistemicClass: thesis.exitComparables.length > 0 ? 'estimate' : 'assumption',
    },
    epistemicBreakdown: {
      verifiedFacts,
      estimates,
      assumptions,
      opinions,
      unknowns,
    },
  };
}

function extractSectionPayload(thesis: ThesisDocument, section: RefinableSection): unknown {
  switch (section) {
    case 'executive_summary':
      return thesis.executiveSummary;
    case 'market_sizing':
      return thesis.marketSizing;
    case 'unit_economics':
      return { unitEconomics: thesis.unitEconomics, sectorFramework: thesis.sectorFramework };
    case 'value_chain_and_distribution':
      return {
        valueAccrualTable: thesis.centralThesis.valueAccrualTable,
        distribution: thesis.distribution,
      };
    case 'competitive_moat':
      return thesis.defensibility;
    case 'startup_funnel_and_ranking':
      return {
        screeningFunnel: thesis.screeningFunnel,
        companies: thesis.companies,
        rankingAnalysis: thesis.rankingAnalysis,
      };
    case 'risks_and_bear_case':
      return {
        redTeamReview: thesis.redTeamReview,
        v4Assassination: thesis.v4Assassination,
        unresolvedContradictions: thesis.unresolvedContradictions,
      };
    case 'exits_and_returns':
      return {
        ventureReturns: thesis.ventureReturns,
        exitComparables: thesis.exitComparables,
      };
    case 'go_no_go_decision':
      return {
        investabilityVerdict: thesis.investabilityVerdict,
        sectorFramework: thesis.sectorFramework,
        falsificationConditions: thesis.centralThesis.falsificationConditions,
        recommendations: thesis.executiveSummary.recommendations,
      };
    case 'v5DevilsAdvocate':
      return thesis.v5DevilsAdvocate;
    case 'v5MandateAlignment':
      return thesis.v5MandateAlignment;
    case 'v5ResearchDepth':
      return thesis.v5ResearchDepth;
  }
}

export async function refineThesisSection(
  principal: RequestPrincipal,
  thesisId: string,
  request: RefineThesisSectionRequest
): Promise<RefineThesisSectionResult> {
  if (!request || typeof request !== 'object') {
    throw new Error('INVALID_REQUEST: Request payload must be an object.');
  }
  if (request.section !== undefined && !isRefinableSection(request.section)) {
    throw new Error(
      `INVALID_SECTION: "${String(request.section)}" is not a refinable section. Allowed sections: ${ALL_REFINABLE_SECTIONS.join(', ')}.`
    );
  }

  const mode = inferRefineMode(request);
  let existing = await getOrgThesis(principal, thesisId);
  if (
    !existing &&
    !principal.authenticated &&
    request.thesisSnapshot &&
    request.thesisSnapshot.id === thesisId &&
    request.thesisSnapshot.orgId === principal.orgId &&
    thesisId !== TOYS_REFERENCE_CASE_ID
  ) {
    existing = request.thesisSnapshot;
  }
  if (!existing) {
    throw new Error('THESIS_NOT_FOUND: Thesis not found or access denied.');
  }

  if (mode === 'regenerate' && (thesisId === TOYS_REFERENCE_CASE_ID || existing.readOnlyReference)) {
    throw new Error(
      'READ_ONLY_REFERENCE: The isolated Reference Case is immutable. Clone it into your workspace first (POST /api/theses with { action: "clone_reference" }) before regenerating sections.'
    );
  }
  if (
    mode === 'regenerate' &&
    typeof request.expectedVersion === 'number' &&
    Number.isFinite(request.expectedVersion) &&
    existing.version !== request.expectedVersion
  ) {
    throw new Error(
      `VERSION_CONFLICT: Thesis "${existing.title}" was updated by ${existing.lastEditedByName || existing.lastEditedBy || 'a teammate'} (expected v${request.expectedVersion}, current v${existing.version}). Reload latest version before regenerating.`
    );
  }

  const section = inferSectionFromRequest(request);
  const patch = mergeAssumptionPatch(request);
  validateRefineRequestPayload(request, patch, existing);
  const noteText = (patch.customRefinementNote || request.refinementInstruction || '').trim();

  if (mode === 'ask') {
    const question = (request.question || request.refinementInstruction || '').trim();
    if (!question) {
      throw new Error('INVALID_REQUEST: question is required for read-only follow-up Q&A (mode: "ask").');
    }
    const answer = await generateGroundedFollowUpAnswer(
      existing,
      section,
      question,
      request.disableLiveLlm
    );
    return {
      mode: 'ask',
      section,
      answer,
    };
  }

  // Targeted Section Regeneration (editable org thesis only — NO full research restart!)
  const now = new Date().toISOString();
  const changes: string[] = [];

  // Deep-clone only what we may mutate; untouched sections remain identical by value
  let nextMarketSizing = existing.marketSizing;
  let nextUnitEconomics = existing.unitEconomics;
  let nextVentureReturns = existing.ventureReturns;
  let nextRubric = existing.rubric;
  let nextCompanies = existing.companies;
  let nextRobustness = existing.robustnessLab;
  let nextAssassination = existing.v4Assassination;
  let nextInvestabilityVerdict = existing.investabilityVerdict;
  let nextCompiledModel = existing.v4CompiledModel;
  let nextExecutiveSummary = existing.executiveSummary;
  let nextCentralThesis = existing.centralThesis;
  let nextDistribution = existing.distribution;
  let nextDefensibility = existing.defensibility;
  let nextSectorFramework = existing.sectorFramework;
  let nextScreeningFunnel = existing.screeningFunnel;
  let nextRankingAnalysis = existing.rankingAnalysis;
  let nextRedTeamReview = existing.redTeamReview;
  let nextExitComparables = existing.exitComparables;
  let nextUnresolvedContradictions = existing.unresolvedContradictions;
  let nextV5DevilsAdvocate = existing.v5DevilsAdvocate;
  let nextV5MandateAlignment = existing.v5MandateAlignment;
  let nextV5ResearchDepth = existing.v5ResearchDepth;

  let needRobustnessRecompute = false;
  let needAssassinationRecompute = false;

  // 1. Targeted Deterministic Recomputations (ONLY relevant engines!)
  if (patch.marketSizingInput) {
    const nextMsInput: MarketSizingInput = {
      ...existing.marketSizing.input,
      ...patch.marketSizingInput,
      tiers: patch.marketSizingInput.tiers ?? existing.marketSizing.input.tiers,
      scenarios: patch.marketSizingInput.scenarios ?? existing.marketSizing.input.scenarios,
    };
    nextMarketSizing = computeMarketSizingModel(nextMsInput);
    needRobustnessRecompute = true;
    needAssassinationRecompute = true;
    changes.push(
      `Market Sizing updated (Base SOM ${existing.marketSizing.scenarios[1].somBrandNetRevenue} -> ${nextMarketSizing.scenarios[1].somBrandNetRevenue})`
    );
    if (nextCompiledModel) {
      nextCompiledModel = {
        ...nextCompiledModel,
        sectionReadiness: {
          ...nextCompiledModel.sectionReadiness,
          marketSizing: {
            computable: nextMarketSizing.input.baseMarketRetailValue > 0,
            missingVariables:
              nextMarketSizing.input.baseMarketRetailValue > 0
                ? []
                : nextCompiledModel.sectionReadiness.marketSizing.missingVariables,
          },
        },
        deterministicOutputs: {
          ...nextCompiledModel.deterministicOutputs,
          marketSizingSummary: {
            baseTamRetail: nextMarketSizing.input.baseMarketRetailValue || null,
            horizonTamRetail: nextMarketSizing.scenarios[1].tamHorizonRetail || null,
            horizonSamRetail: nextMarketSizing.scenarios[1].samHorizonRetail || null,
            baseLeaderSomNetRevenue: nextMarketSizing.scenarios[1].somBrandNetRevenue || null,
            shareSamLikeForLikePct: nextMarketSizing.scenarios[1].shareSamLikeForLikePct || null,
          },
        },
      };
    }
  }

  if (patch.unitEconomicsInput) {
    const wasUnpopulatedUe =
      existing.unitEconomics.input.netOrderValue === 0 &&
      existing.unitEconomics.input.grossMarginPct === 0;
    const partialUserUeWithoutGm =
      wasUnpopulatedUe &&
      (patch.unitEconomicsInput.netOrderValue ?? 0) > 0 &&
      patch.unitEconomicsInput.grossMarginPct === undefined;

    const nextUeInput: UnitEconomicsInput = {
      ...existing.unitEconomics.input,
      ...patch.unitEconomicsInput,
      ...(partialUserUeWithoutGm
        ? {
            grossMarginPct: 100,
            assumptionDisclosure:
              'User entered order value / repeat before supplying COGS — showing unadjusted gross revenue basis (0% COGS deducted) until audited grossMarginPct is provided.',
          }
        : {}),
    };
    nextUnitEconomics = computeUnitEconomicsModel(nextUeInput);
    needRobustnessRecompute = true;
    needAssassinationRecompute = true;
    changes.push(
      `Unit Economics updated (CM ${nextUnitEconomics.contributionMarginPct}%, LTV:Paid CAC ${nextUnitEconomics.ltvToPaidCac.toFixed(2)}x)`
    );
    if (nextCompiledModel) {
      nextCompiledModel = {
        ...nextCompiledModel,
        sectionReadiness: {
          ...nextCompiledModel.sectionReadiness,
          unitEconomics: {
            computable: nextUnitEconomics.input.netOrderValue > 0,
            missingVariables:
              nextUnitEconomics.input.netOrderValue > 0
                ? []
                : nextCompiledModel.sectionReadiness.unitEconomics.missingVariables,
          },
        },
        deterministicOutputs: {
          ...nextCompiledModel.deterministicOutputs,
          unitEconomicsSummary: {
            contributionBeforeMarketing: nextUnitEconomics.contributionBeforeMarketing,
            contributionMarginPct: nextUnitEconomics.contributionMarginPct,
            blendedCac: nextUnitEconomics.blendedCac,
            ltv12m: nextUnitEconomics.ltv12m,
            ltvToPaidCac: nextUnitEconomics.ltvToPaidCac,
            ltvToBlendedCac: nextUnitEconomics.ltvToBlendedCac,
            breakEvenOrdersPaid: nextUnitEconomics.breakEvenOrdersPaid,
            paybackMonthsBlended: nextUnitEconomics.paybackMonthsBlended,
          },
        },
      };
    }
  }

  if (patch.ventureReturnsInput) {
    const nextVrInput: VentureReturnInput = {
      ...existing.ventureReturns.input,
      ...patch.ventureReturnsInput,
      outcomes: patch.ventureReturnsInput.outcomes ?? existing.ventureReturns.input.outcomes,
    };
    nextVentureReturns = computeVentureReturnModel(nextVrInput);
    needRobustnessRecompute = true;
    needAssassinationRecompute = true;
    changes.push(
      `Venture Returns updated (Expected MOIC ${existing.ventureReturns.expectedMoic.toFixed(2)}x -> ${nextVentureReturns.expectedMoic.toFixed(2)}x @ ${existing.rubric.fundParameters.currencySymbol}${nextVentureReturns.input.entryPostMoney} ${existing.rubric.fundParameters.unitLabel} post)`
    );
    if (nextCompiledModel) {
      nextCompiledModel = {
        ...nextCompiledModel,
        deterministicOutputs: {
          ...nextCompiledModel.deterministicOutputs,
          ventureReturnsSummary: {
            initialOwnershipPct: nextVentureReturns.initialOwnershipPct,
            expectedMoic: nextVentureReturns.expectedMoic,
            expectedProceeds: nextVentureReturns.expectedProceeds,
            probabilitySumPct: nextVentureReturns.probabilitySumPct,
            probabilityValid: nextVentureReturns.probabilityValid,
          },
        },
      };
    }
  }

  if (Array.isArray(patch.rubricCriteria) && patch.rubricCriteria.length > 0) {
    const normalized = normalizeRubricCriteria(patch.rubricCriteria);
    nextRubric = {
      ...existing.rubric,
      criteria: normalized,
      version: existing.rubric.version + 1,
      updatedAt: now,
    };
    nextCompanies = rerankCompaniesWithRubric(
      existing.companies.map((c) => structuredClone(c)),
      normalized
    );
    needRobustnessRecompute = true;
    changes.push(
      `Rubric reweighted (${normalized.map((c) => `${c.key}:${c.weightPct}%`).join(', ')}) & company universe re-ranked`
    );
  }

  if (needRobustnessRecompute) {
    nextRobustness = runRobustnessLaboratory({
      companies: nextCompanies,
      baseCriteria: nextRubric.criteria,
      unitEconomics: nextUnitEconomics,
      ventureReturns: nextVentureReturns,
      marketSizing: nextMarketSizing,
      seed: existing.robustnessLab.seed,
      iterations: existing.robustnessLab.iterations,
    });
  }

  if (
    needAssassinationRecompute ||
    section === 'risks_and_bear_case' ||
    section === 'go_no_go_decision' ||
    section === 'v5DevilsAdvocate'
  ) {
    const assas = await runThesisAssassination({
      industry: existing.industry,
      geography: existing.geography,
      researchMode: existing.researchMode ?? 'deep_research',
      researchPlan: existing.v4ResearchPlan,
      compiledModel: nextCompiledModel,
      marketSizing: nextMarketSizing.input.baseMarketRetailValue > 0 ? nextMarketSizing : null,
      unitEconomics: nextUnitEconomics.input.netOrderValue > 0 ? nextUnitEconomics : null,
      ventureReturns: nextVentureReturns,
      fundParameters: nextRubric.fundParameters,
      retrievedSources: existing.v4ResearchExecution?.deduplication.canonicalItems ?? [],
      enableLiveCounterSearch: false,
      disableLiveLlm: request.disableLiveLlm ?? true,
    });
    nextAssassination = assas;
    nextInvestabilityVerdict = assas.investabilityVerdict;
    changes.push(
      `Assassination stress refreshed (verdict=${assas.investabilityVerdict}, stressed MOIC=${assas.financialDownsideStress.stressedExpectedMoic ?? 'n/a'}x)`
    );
  }

  // 2. Targeted Prose / Commentary / Gate / V5 Section Refresh ONLY on the requested section!
  const sym = nextRubric.fundParameters.currencySymbol;
  const unit = nextRubric.fundParameters.unitLabel;
  const nextVersion = existing.version + 1;

  switch (section) {
    case 'executive_summary': {
      const msPop = nextMarketSizing.input.baseMarketRetailValue > 0;
      const uePop = nextUnitEconomics.input.netOrderValue > 0;
      const baseScen = nextMarketSizing.scenarios[1];
      const syncedConviction =
        nextAssassination?.revisedConviction || existing.executiveSummary.convictionLevel;
      nextExecutiveSummary = {
        ...existing.executiveSummary,
        revisedAnswer: applyNonRepeatingRefinementTag(
          existing.executiveSummary.revisedAnswer,
          nextVersion,
          noteText
        ),
        convictionLevel: syncedConviction,
        headlineMetricSummary: [
          {
            label: `${nextMarketSizing.input.horizonYear} Base Leader SOM`,
            value: msPop ? `${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}` : 'UNKNOWN (supply verified TAM or scenario assumption)',
            tag: msPop ? 'I' : 'U',
          },
          {
            label: `Share of SAM for ${sym}${nextMarketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit}`,
            value: msPop ? `${baseScen.shareSamLikeForLikePct}% (Base LFL)` : 'UNKNOWN',
            tag: msPop ? 'I' : 'U',
          },
          {
            label: 'Pre-Marketing Contribution',
            value: uePop ? `${nextUnitEconomics.contributionMarginPct}% (${sym}${nextUnitEconomics.contributionBeforeMarketing.toFixed(0)}/${nextUnitEconomics.input.unitName})` : 'UNKNOWN (no hardcoded unit economics)',
            tag: uePop ? 'A' : 'U',
          },
          {
            label: `Investability Verdict / MOIC`,
            value: `${nextInvestabilityVerdict ?? 'investable_conditional'} · ${nextVentureReturns.expectedMoic.toFixed(2)}x`,
            tag: nextAssassination?.doNotInvest ? 'V' : 'A',
          },
        ],
        recommendations: noteText
          ? dedupeStringList(
              [
                `Partner Refinement Focus (v${nextVersion}): ${noteText}`,
                ...existing.executiveSummary.recommendations,
              ],
              6
            )
          : existing.executiveSummary.recommendations,
      };
      changes.push('Regenerated Executive Summary commentary & headline metrics');
      break;
    }

    case 'market_sizing': {
      nextMarketSizing = {
        ...nextMarketSizing,
        input: {
          ...nextMarketSizing.input,
          comparatorNote: applyNonRepeatingRefinementTag(
            nextMarketSizing.input.comparatorNote,
            nextVersion,
            noteText,
            `[Refined v${nextVersion} on ${now.slice(0, 10)}]`
          ),
        },
      };
      changes.push('Regenerated Market Sizing section commentary');
      break;
    }

    case 'unit_economics': {
      nextUnitEconomics = {
        ...nextUnitEconomics,
        input: {
          ...nextUnitEconomics.input,
          assumptionDisclosure: applyNonRepeatingRefinementTag(
            nextUnitEconomics.input.assumptionDisclosure,
            nextVersion,
            noteText,
            `[Refined v${nextVersion}: CM ${nextUnitEconomics.contributionMarginPct}%, LTV:Paid CAC ${nextUnitEconomics.ltvToPaidCac.toFixed(2)}x]`
          ),
        },
      };
      nextSectorFramework = {
        ...existing.sectorFramework,
        caveatNote: applyNonRepeatingRefinementTag(
          existing.sectorFramework.caveatNote,
          nextVersion,
          noteText
        ),
      };
      changes.push('Regenerated Unit Economics section disclosure & gate alignment');
      break;
    }

    case 'value_chain_and_distribution': {
      const baseWcNote = existing.distribution.workingCapitalNote
        .replace(/\s*Partner note:.*$/i, '')
        .trim();
      nextDistribution = {
        ...existing.distribution,
        channelConclusion: applyNonRepeatingRefinementTag(
          existing.distribution.channelConclusion,
          nextVersion,
          noteText,
          `[Value-chain & channel review refined v${nextVersion}]`
        ),
        workingCapitalNote: noteText ? `${baseWcNote} Partner note: ${noteText}` : baseWcNote,
      };
      if (noteText) {
        const filteredRows = existing.centralThesis.valueAccrualTable.filter(
          (r) => r.whoCapturesValue.trim().toLowerCase() !== noteText.toLowerCase()
        );
        nextCentralThesis = {
          ...existing.centralThesis,
          valueAccrualTable: [
            ...filteredRows,
            {
              layer: `Partner Value-Chain Focus (v${nextVersion})`,
              whoCapturesValue: noteText,
              evidenceAndClass: 'Partner section refinement (verify empirically in diligence)',
              tag: 'A',
            },
          ],
        };
      }
      changes.push('Regenerated Value Chain & Distribution commentary');
      break;
    }

    case 'competitive_moat': {
      const baseReg = existing.defensibility.regulatoryAnalysis
        .replace(/\s*Partner compliance note:.*$/i, '')
        .trim();
      nextDefensibility = {
        ...existing.defensibility,
        whatCompounds: applyNonRepeatingRefinementTag(
          existing.defensibility.whatCompounds,
          nextVersion,
          noteText,
          `[Moat audit refined v${nextVersion}]`
        ),
        regulatoryAnalysis: noteText ? `${baseReg} Partner compliance note: ${noteText}` : baseReg,
      };
      changes.push('Regenerated Competitive Moat & Regulatory analysis');
      break;
    }

    case 'startup_funnel_and_ranking': {
      const cleanedInterpretation = existing.rankingAnalysis.interpretation
        .replace(/^Refined Ranking \(v\d+\):[^.]+\.\s*/i, '')
        .trim();
      nextRankingAnalysis = {
        ...existing.rankingAnalysis,
        interpretation:
          nextCompanies.length > 0
            ? applyNonRepeatingRefinementTag(
                `Refined Ranking (v${nextVersion}): #1 ${nextCompanies[0].companyName} (Centre ${nextCompanies[0].centreScore}, band ${nextCompanies[0].minScore}–${nextCompanies[0].maxScore}, ${nextCompanies[0].knownWeightPct}% known). ${cleanedInterpretation}`,
                nextVersion,
                noteText
              )
            : applyNonRepeatingRefinementTag(cleanedInterpretation, nextVersion, noteText),
      };
      nextScreeningFunnel = {
        ...existing.screeningFunnel,
        funnelSummary: applyNonRepeatingRefinementTag(
          existing.screeningFunnel.funnelSummary,
          nextVersion,
          noteText
        ),
      };
      changes.push('Regenerated Startup Funnel & Ranking interpretation');
      break;
    }

    case 'risks_and_bear_case': {
      const refreshedDowngrades = dedupeStringList(
        nextAssassination
          ? [
              `Investability Verdict: ${nextAssassination.investabilityVerdict.toUpperCase()}${nextAssassination.doNotInvest ? ' (DO NOT INVEST)' : ''} — ${nextAssassination.verdictRationale}`,
              `Conviction Shift: ${nextAssassination.priorConviction} -> ${nextAssassination.revisedConviction}`,
              ...nextAssassination.fatalFlaws.map((f) => `FATAL FLAW: ${f}`),
              ...nextAssassination.challenges
                .filter((c) => c.severity === 'fatal' || c.severity === 'severe')
                .slice(0, 4)
                .map((c) => `[${c.severity.toUpperCase()} · ${c.pillar}] ${c.strongestCounterargument}`),
              ...(noteText ? [`[PARTNER RISK REFINEMENT v${nextVersion}] ${noteText}`] : []),
            ]
          : [
              ...existing.redTeamReview.convictionDowngrades,
              ...(noteText ? [`[PARTNER RISK REFINEMENT v${nextVersion}] ${noteText}`] : []),
            ]
      );
      nextRedTeamReview = {
        ...existing.redTeamReview,
        convictionDowngrades: refreshedDowngrades,
      };
      if (noteText) {
        nextUnresolvedContradictions = dedupeStringList([
          `[v${nextVersion} Bear-Case Focus] ${noteText}`,
          ...existing.unresolvedContradictions,
        ]);
      }
      changes.push('Regenerated Risks & Bear Case adversarial downgrades');
      break;
    }

    case 'exits_and_returns': {
      nextVentureReturns = {
        ...nextVentureReturns,
        irrMethodologyNote: applyNonRepeatingRefinementTag(
          nextVentureReturns.irrMethodologyNote,
          nextVersion,
          noteText,
          `[Refined v${nextVersion}: Expected MOIC ${nextVentureReturns.expectedMoic.toFixed(2)}x @ ${sym}${nextVentureReturns.input.entryPostMoney} ${unit} post]`
        ),
      };
      if (noteText) {
        const filteredComps = existing.exitComparables.filter(
          (c) => c.adjustment.trim().toLowerCase() !== noteText.toLowerCase()
        );
        nextExitComparables = [
          ...filteredComps,
          {
            transaction: `Partner Exit / Valuation Assumption Check (v${nextVersion})`,
            figure: `Expected MOIC ${nextVentureReturns.expectedMoic.toFixed(2)}x @ ${sym}${nextVentureReturns.input.entryPostMoney} ${unit} post`,
            evidenceClass: 'Partner scenario refinement (illustrative assumption)',
            adjustment: noteText,
            tag: 'A',
          },
        ];
      }
      changes.push('Regenerated Exits & Venture Returns section commentary');
      break;
    }

    case 'go_no_go_decision': {
      const updatedKillConditions = dedupeStringList([
        ...(nextAssassination?.falsificationConditions ?? []),
        ...existing.centralThesis.falsificationConditions,
        ...(noteText ? [`PARTNER KILL GATE (v${nextVersion}): ${noteText}`] : []),
      ]);
      nextCentralThesis = {
        ...existing.centralThesis,
        falsificationConditions: updatedKillConditions,
      };
      if (noteText) {
        const existingHasGate = existing.sectorFramework.gates.some(
          (g) => g.revisedGate.trim().toLowerCase() === noteText.toLowerCase()
        );
        if (!existingHasGate) {
          nextSectorFramework = {
            ...existing.sectorFramework,
            gates: [
              ...existing.sectorFramework.gates,
              {
                code: `GO-P${nextVersion}`,
                label: `Partner Go / No-Go Gate (v${nextVersion})`,
                revisedGate: noteText,
                basis: `Section refinement by ${principal.email}`,
              },
            ],
          };
        }
      }
      changes.push('Regenerated Go / No-Go Decision gates & kill conditions');
      break;
    }

    case 'v5DevilsAdvocate': {
      nextV5DevilsAdvocate = buildRegeneratedDevilsAdvocateV5({
        thesis: existing,
        assassination: nextAssassination,
        marketSizing: nextMarketSizing,
        unitEconomics: nextUnitEconomics,
        ventureReturns: nextVentureReturns,
        companies: nextCompanies,
        noteText,
        now,
      });
      changes.push(
        `Regenerated V5 Devil's Advocate 7-Point Review (skepticism ${nextV5DevilsAdvocate.overallSkepticismScore}/100, impact=${nextV5DevilsAdvocate.verdictImpact})`
      );
      break;
    }

    case 'v5MandateAlignment': {
      const activeMandate = await getActiveFundDnaMandate(principal).catch(() => null);
      nextV5MandateAlignment = buildRegeneratedMandateAlignmentV5({
        thesis: existing,
        rubric: nextRubric,
        unitEconomics: nextUnitEconomics,
        ventureReturns: nextVentureReturns,
        activeMandate,
        noteText,
        now,
      });
      changes.push(
        `Regenerated V5 Mandate Alignment (${nextV5MandateAlignment.fundName}: ${nextV5MandateAlignment.overallFitScore}/100, ${nextV5MandateAlignment.alignmentVerdict})`
      );
      break;
    }

    case 'v5ResearchDepth': {
      nextV5ResearchDepth = buildRegeneratedResearchDepthV5({
        thesis: existing,
        marketSizing: nextMarketSizing,
        unitEconomics: nextUnitEconomics,
        assassination: nextAssassination,
        noteText,
        now,
      });
      changes.push(
        `Regenerated V5 Research Depth Brief (${nextV5ResearchDepth.valueChainLayers.length} value-chain layers, ${nextV5ResearchDepth.nonObviousInsights.length} non-obvious insights)`
      );
      break;
    }
  }

  const diffSummary =
    changes.length > 0
      ? changes.join(' | ')
      : request.changeReason || `Targeted section regeneration (${section}) v${nextVersion}.`;

  // Build grounded FollowUpAnswer against the updated thesis state
  const draftUpdated: ThesisDocument = {
    ...existing,
    version: nextVersion,
    updatedAt: now,
    investabilityVerdict: nextInvestabilityVerdict,
    rubric: nextRubric,
    marketSizing: nextMarketSizing,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    companies: nextCompanies,
    robustnessLab: nextRobustness,
    v4CompiledModel: nextCompiledModel,
    v4Assassination: nextAssassination,
    executiveSummary: nextExecutiveSummary,
    centralThesis: nextCentralThesis,
    distribution: nextDistribution,
    defensibility: nextDefensibility,
    sectorFramework: nextSectorFramework,
    screeningFunnel: nextScreeningFunnel,
    rankingAnalysis: nextRankingAnalysis,
    redTeamReview: nextRedTeamReview,
    exitComparables: nextExitComparables,
    unresolvedContradictions: nextUnresolvedContradictions,
    v5DevilsAdvocate: nextV5DevilsAdvocate,
    v5MandateAlignment: nextV5MandateAlignment,
    v5ResearchDepth: nextV5ResearchDepth,
  };

  const answerQuery =
    request.question?.trim() ||
    request.refinementInstruction?.trim() ||
    noteText ||
    `Summarize the updated ${section.replace(/_/g, ' ')} assumptions and deterministic impact.`;

  const answer = await generateGroundedFollowUpAnswer(
    draftUpdated,
    section,
    answerQuery,
    request.disableLiveLlm,
    diffSummary
  );

  const logEntry: SectionRefinementLogEntry = {
    id: `ref_${crypto.randomBytes(4).toString('hex')}`,
    section: section as RefinableSectionKey,
    mode: 'regenerate',
    question: request.question?.trim() || undefined,
    refinementInstruction: request.refinementInstruction?.trim() || undefined,
    customRefinementNote: patch.customRefinementNote?.trim() || undefined,
    citedEvidenceIds: answer.citedEvidenceIds,
    diffSummary,
    refinedBy: principal.email,
    refinedAt: now,
    thesisVersion: nextVersion,
  };

  const finalThesis: ThesisDocument = {
    ...draftUpdated,
    sectionRefinementLog: [...(existing.sectionRefinementLog ?? []), logEntry],
    versionHistory: [
      ...existing.versionHistory,
      {
        version: nextVersion,
        updatedAt: now,
        updatedBy: principal.email,
        changeReason: request.changeReason || `Targeted section regeneration (${section}): ${diffSummary}`,
        topRankedCompanies: nextCompanies.slice(0, 5).map((c) => c.companyName),
        expectedMoic: nextVentureReturns.expectedMoic,
        somBaseRevenue: nextMarketSizing.scenarios[1].somBrandNetRevenue,
        diffSummary,
      },
    ],
  };

  finalThesis.lastEditedBy = principal.email || principal.userId;
  finalThesis.lastEditedByName = principal.displayName || principal.email || 'Analyst';
  finalThesis.analystIcPrepPack = buildAnalystIcPrepPack(finalThesis);
  finalThesis.v5QualityAudit = evaluateResearchQualityGateV5(finalThesis);

  // Re-check latest version right before persisting after async LLM call to catch concurrent teammate edits
  if (typeof request.expectedVersion === 'number' && Number.isFinite(request.expectedVersion)) {
    const latestBeforeWrite = await getOrgThesis(principal, thesisId);
    if (latestBeforeWrite && latestBeforeWrite.version !== request.expectedVersion) {
      throw new Error(
        `VERSION_CONFLICT: Thesis was concurrently edited while regenerating (expected v${request.expectedVersion}, current v${latestBeforeWrite.version}). Reload the latest version before applying changes.`
      );
    }
  }

  await saveOrgThesis(principal, finalThesis);

  return {
    mode: 'regenerate',
    section,
    thesis: finalThesis,
    answer,
    regeneratedSection: {
      section,
      data: extractSectionPayload(finalThesis, section),
      updatedAt: now,
    },
    diffSummary,
  };
}
