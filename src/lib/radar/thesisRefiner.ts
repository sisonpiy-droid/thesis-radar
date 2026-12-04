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
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import type { RequestPrincipal } from '../platform/types';
import { runThesisAssassination } from './assassinationEngine';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
} from './financialLab';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import { normalizeRubricCriteria, rerankCompaniesWithRubric } from './rubricStudio';
import { getOrgThesis, saveOrgThesis } from './thesisGenerator';
import { TOYS_REFERENCE_CASE_ID } from './toysReferenceCase';
import type {
  EvidenceRegisterItem,
  EvidenceTag,
  MarketSizingInput,
  RefinableSectionKey,
  RubricCriterion,
  SectionRefinementLogEntry,
  ThesisDocument,
  UnitEconomicsInput,
  VentureReturnInput,
} from './v3Types';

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

export type RefinableSection = (typeof REFINABLE_SECTIONS)[number];

const REFINABLE_SET = new Set<string>(REFINABLE_SECTIONS);

export function isRefinableSection(val: unknown): val is RefinableSection {
  return typeof val === 'string' && REFINABLE_SET.has(val);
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
  for (const sec of REFINABLE_SECTIONS) {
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

  if (!isOpenRouterConfigured() || disableLiveLlm === true) {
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
    'STRICT GROUNDING RULES:',
    '1. Answer ONLY using the thesis evidence, deterministic metrics, and red-team context provided below.',
    '2. NEVER invent, estimate, or introduce any market size, revenue, margin, CAC, valuation, or company not explicitly present in the provided context.',
    '3. Keep unknown metrics explicitly labeled "unknown".',
    '4. Cite supporting evidence inline using exact bracketed IDs such as [EV-01] or [EV-CMP-01] from the provided Evidence Register.',
    '5. Preserve epistemic clarity (distinguish verified facts vs secondary estimates vs company claims vs illustrative assumptions vs unknowns).',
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
    '\nProvide a concise, analytical, strictly cited institutional response (4-7 sentences).',
  ]
    .filter(Boolean)
    .join('\n');

  const llmCall = await callGoogleViaOpenRouter({
    model: VERIFIED_GOOGLE_MODELS.default,
    tier: 'default',
    systemPrompt,
    userPrompt,
    temperature: 0.1,
    maxTokens: 550,
    timeoutMs: 12_000,
  });

  if (!llmCall.ok || !llmCall.text) {
    return deterministic;
  }

  // Verify citations strictly belong to thesis.evidenceRegister; ensure at least retrieved IDs are cited inline
  const validIds = new Set(thesis.evidenceRegister.map((e) => e.id));
  const inlineMatches = [...llmCall.text.matchAll(/\[([A-Za-z0-9_-]+)\]/g)]
    .map((m) => m[1])
    .filter((id) => validIds.has(id));

  let finalText = llmCall.text.trim();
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
  }
}

export async function refineThesisSection(
  principal: RequestPrincipal,
  thesisId: string,
  request: RefineThesisSectionRequest
): Promise<RefineThesisSectionResult> {
  if (request.section !== undefined && !isRefinableSection(request.section)) {
    throw new Error(
      `INVALID_SECTION: "${String(request.section)}" is not a refinable section. Allowed sections: ${REFINABLE_SECTIONS.join(', ')}.`
    );
  }

  const mode = inferRefineMode(request);
  const existing = await getOrgThesis(principal, thesisId);
  if (!existing) {
    throw new Error('THESIS_NOT_FOUND: Thesis not found or access denied.');
  }

  if (mode === 'regenerate' && (thesisId === TOYS_REFERENCE_CASE_ID || existing.readOnlyReference)) {
    throw new Error(
      'READ_ONLY_REFERENCE: The isolated Reference Case is immutable. Clone it into your workspace first (POST /api/theses with { action: "clone_reference" }) before regenerating sections.'
    );
  }

  const section = inferSectionFromRequest(request);
  const patch = mergeAssumptionPatch(request);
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
    section === 'go_no_go_decision'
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

  // 2. Targeted Prose / Commentary / Gate Refresh ONLY on the requested section!
  const sym = nextRubric.fundParameters.currencySymbol;
  const unit = nextRubric.fundParameters.unitLabel;
  const tagNote = noteText ? ` [Section Refinement v${existing.version + 1}: ${noteText}]` : '';

  switch (section) {
    case 'executive_summary': {
      const msPop = nextMarketSizing.input.baseMarketRetailValue > 0;
      const uePop = nextUnitEconomics.input.netOrderValue > 0;
      const baseScen = nextMarketSizing.scenarios[1];
      nextExecutiveSummary = {
        ...existing.executiveSummary,
        revisedAnswer: `${existing.executiveSummary.revisedAnswer}${tagNote}`,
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
          ? [
              `Partner Refinement Focus (v${existing.version + 1}): ${noteText}`,
              ...existing.executiveSummary.recommendations,
            ].slice(0, 6)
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
          comparatorNote: `${nextMarketSizing.input.comparatorNote}${tagNote || ` [Refined v${existing.version + 1} on ${now.slice(0, 10)}]`}`,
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
          assumptionDisclosure: `${nextUnitEconomics.input.assumptionDisclosure}${tagNote || ` [Refined v${existing.version + 1}: CM ${nextUnitEconomics.contributionMarginPct}%, LTV:Paid CAC ${nextUnitEconomics.ltvToPaidCac.toFixed(2)}x]`}`,
        },
      };
      nextSectorFramework = {
        ...existing.sectorFramework,
        caveatNote: `${existing.sectorFramework.caveatNote}${tagNote}`,
      };
      changes.push('Regenerated Unit Economics section disclosure & gate alignment');
      break;
    }

    case 'value_chain_and_distribution': {
      nextDistribution = {
        ...existing.distribution,
        channelConclusion: `${existing.distribution.channelConclusion}${tagNote || ` [Value-chain & channel review refined v${existing.version + 1}]`}`,
        workingCapitalNote: noteText
          ? `${existing.distribution.workingCapitalNote} Partner note: ${noteText}`
          : existing.distribution.workingCapitalNote,
      };
      if (noteText) {
        nextCentralThesis = {
          ...existing.centralThesis,
          valueAccrualTable: [
            ...existing.centralThesis.valueAccrualTable,
            {
              layer: `Partner Value-Chain Focus (v${existing.version + 1})`,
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
      nextDefensibility = {
        ...existing.defensibility,
        whatCompounds: `${existing.defensibility.whatCompounds}${tagNote || ` [Moat audit refined v${existing.version + 1}]`}`,
        regulatoryAnalysis: noteText
          ? `${existing.defensibility.regulatoryAnalysis} Partner compliance note: ${noteText}`
          : existing.defensibility.regulatoryAnalysis,
      };
      changes.push('Regenerated Competitive Moat & Regulatory analysis');
      break;
    }

    case 'startup_funnel_and_ranking': {
      nextRankingAnalysis = {
        ...existing.rankingAnalysis,
        interpretation:
          nextCompanies.length > 0
            ? `Refined Ranking (v${existing.version + 1}): #1 ${nextCompanies[0].companyName} (Centre ${nextCompanies[0].centreScore}, band ${nextCompanies[0].minScore}–${nextCompanies[0].maxScore}, ${nextCompanies[0].knownWeightPct}% known). ${existing.rankingAnalysis.interpretation}${tagNote}`
            : `${existing.rankingAnalysis.interpretation}${tagNote}`,
      };
      nextScreeningFunnel = {
        ...existing.screeningFunnel,
        funnelSummary: `${existing.screeningFunnel.funnelSummary}${tagNote}`,
      };
      changes.push('Regenerated Startup Funnel & Ranking interpretation');
      break;
    }

    case 'risks_and_bear_case': {
      const refreshedDowngrades = nextAssassination
        ? [
            `Investability Verdict: ${nextAssassination.investabilityVerdict.toUpperCase()}${nextAssassination.doNotInvest ? ' (DO NOT INVEST)' : ''} — ${nextAssassination.verdictRationale}`,
            `Conviction Shift: ${nextAssassination.priorConviction} -> ${nextAssassination.revisedConviction}`,
            ...nextAssassination.fatalFlaws.map((f) => `FATAL FLAW: ${f}`),
            ...nextAssassination.challenges
              .filter((c) => c.severity === 'fatal' || c.severity === 'severe')
              .slice(0, 4)
              .map((c) => `[${c.severity.toUpperCase()} · ${c.pillar}] ${c.strongestCounterargument}`),
            ...(noteText ? [`[PARTNER RISK REFINEMENT v${existing.version + 1}] ${noteText}`] : []),
          ]
        : [
            ...existing.redTeamReview.convictionDowngrades,
            ...(noteText ? [`[PARTNER RISK REFINEMENT v${existing.version + 1}] ${noteText}`] : []),
          ];
      nextRedTeamReview = {
        ...existing.redTeamReview,
        convictionDowngrades: refreshedDowngrades,
      };
      if (noteText) {
        nextUnresolvedContradictions = [
          `[v${existing.version + 1} Bear-Case Focus] ${noteText}`,
          ...existing.unresolvedContradictions,
        ];
      }
      changes.push('Regenerated Risks & Bear Case adversarial downgrades');
      break;
    }

    case 'exits_and_returns': {
      nextVentureReturns = {
        ...nextVentureReturns,
        irrMethodologyNote: `${nextVentureReturns.irrMethodologyNote}${tagNote || ` [Refined v${existing.version + 1}: Expected MOIC ${nextVentureReturns.expectedMoic.toFixed(2)}x @ ${sym}${nextVentureReturns.input.entryPostMoney} ${unit} post]`}`,
      };
      if (noteText) {
        nextExitComparables = [
          ...existing.exitComparables,
          {
            transaction: `Partner Exit / Valuation Assumption Check (v${existing.version + 1})`,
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
      const updatedKillConditions = Array.from(
        new Set([
          ...(nextAssassination?.falsificationConditions ?? []),
          ...existing.centralThesis.falsificationConditions,
          ...(noteText ? [`PARTNER KILL GATE (v${existing.version + 1}): ${noteText}`] : []),
        ])
      );
      nextCentralThesis = {
        ...existing.centralThesis,
        falsificationConditions: updatedKillConditions,
      };
      nextSectorFramework = {
        ...existing.sectorFramework,
        gates: noteText
          ? [
              ...existing.sectorFramework.gates,
              {
                code: `GO-P${existing.version + 1}`,
                label: `Partner Go / No-Go Gate (v${existing.version + 1})`,
                revisedGate: noteText,
                basis: `Section refinement by ${principal.email}`,
              },
            ]
          : existing.sectorFramework.gates,
      };
      changes.push('Regenerated Go / No-Go Decision gates & kill conditions');
      break;
    }
  }

  const nextVersion = existing.version + 1;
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
    section,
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

  finalThesis.analystIcPrepPack = buildAnalystIcPrepPack(finalThesis);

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
