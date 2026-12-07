// Project Ascension V4 — Client-Safe ThesisRadar V4 Intelligence Type Contracts
// Strictly zero node:* imports so Next.js 15 client components can safely import any V4 type.

import type { EpistemicClassV4, VerificationStatus } from '../platform/evidenceGraph';
import type { LoopIterationTrace } from '../platform/agentContracts';
import type {
  BusinessModelArchetype,
  CriterionScoreValue,
  InvestmentRubric,
  MandateGate,
  RubricCriterion,
  RubricCriterionKey,
} from './v3Types';

/* -------------------------------------------------------------------------- */
/* 1. Research Modes & 23-Category Source Registry                            */
/* -------------------------------------------------------------------------- */

export type ResearchModeV4 = 'quick_scan' | 'deep_research' | 'ic_grade';

export type SourceCategoryIdV4 =
  | 'regulatory_filings'
  | 'public_company_disclosures'
  | 'government_statistics'
  | 'academic_research'
  | 'patents_ip'
  | 'industry_trade_associations'
  | 'market_research_reports'
  | 'company_websites_catalogues'
  | 'ecommerce_marketplaces'
  | 'quick_commerce_retail'
  | 'customer_reviews_sentiment'
  | 'app_store_telemetry'
  | 'social_community_signals'
  | 'developer_code_ecosystems'
  | 'tech_launch_communities'
  | 'private_market_databases'
  | 'news_trade_press'
  | 'press_releases_syndication'
  | 'job_postings_hiring'
  | 'supply_chain_import_export'
  | 'pricing_channel_checks'
  | 'litigation_enforcement_records'
  | 'primary_fieldwork_uploads';

export type IndustryVerticalV4 =
  | 'tech_software'
  | 'consumer_cpg'
  | 'pet_nutrition'
  | 'jewellery_luxury'
  | 'fintech'
  | 'healthcare_bio'
  | 'marketplace'
  | 'deep_tech_hardware'
  | 'climate_industrial'
  | 'general_venture';

export interface SourceCategorySpecV4 {
  id: SourceCategoryIdV4;
  label: string;
  description: string;
  defaultEpistemicClass: EpistemicClassV4;
  defaultReliability: number;
  accessType: 'public_open' | 'licensed_api' | 'user_primary_upload';
  techVerticalOnly: boolean;
  exampleProviders: string[];
  requiredEnvVars: string[];
  signalLimitations: string;
}

export interface SourceRoutingPlanV4 {
  industry: string;
  geography: string;
  vertical: IndustryVerticalV4;
  isTechVertical: boolean;
  primaryCategories: SourceCategoryIdV4[];
  secondaryCategories: SourceCategoryIdV4[];
  excludedCategories: Array<{
    category: SourceCategoryIdV4;
    reason: string;
  }>;
  plannedAdapters: string[];
  unconnectedLicensedProviders: Array<{
    providerKey: string;
    category: SourceCategoryIdV4;
    missingEnvVars: string[];
    honestNote: string;
  }>;
}

export interface RetrievedSourceItemV4 {
  id: string;
  category: SourceCategoryIdV4;
  adapterKey: string;
  title: string;
  url: string;
  publisher: string;
  publishedDate: string;
  retrievedAt: string;
  excerpt: string;
  epistemicClass: EpistemicClassV4;
  verificationStatus: VerificationStatus;
  reliabilityScore: number;
  contentHash: string;
  syndicationGroupId?: string;
  isSyndicatedCopy?: boolean;
  /** Data freshness classification relative to current date */
  freshnessTier?: 'fresh' | 'aging' | 'stale' | 'unknown';
  /** 0..100 topical alignment score against target industry & subsector */
  topicalRelevanceScore?: number;
  /** 0..100 geographic alignment score against target thesis geography */
  geoAlignmentScore?: number;
  /** Effective ranking score combining authority, freshness, topical & geo fit */
  effectiveAuthorityScore?: number;
  metadata?: Record<string, unknown>;
}

export interface SyndicationGroupV4 {
  groupId: string;
  canonicalSourceId: string;
  canonicalTitle: string;
  canonicalPublisher: string;
  duplicateCount: number;
  memberSourceIds: string[];
  wireOriginDetected?: string;
}

export interface SyndicationDeduplicationResultV4 {
  canonicalItems: RetrievedSourceItemV4[];
  allItemsTagged: RetrievedSourceItemV4[];
  syndicationGroups: SyndicationGroupV4[];
  totalRawCount: number;
  independentSourceCount: number;
  collapsedDuplicateCount: number;
}

/* -------------------------------------------------------------------------- */
/* 2. Dynamic Research Planner & Bounded Research Engine 2.0                  */
/* -------------------------------------------------------------------------- */

export interface ResearchModeBudgetV4 {
  mode: ResearchModeV4;
  label: string;
  description: string;
  maxIterations: number;
  maxQueries: number;
  maxSourcesPerCategory: number;
  maxUrlsToFetch: number;
  runCounterEvidenceSearch: boolean;
  runFullAssassination: boolean;
  verifyNumbersAcrossSources: boolean;
  minIndependentSourcesTarget: number;
  monteCarloIterations: number;
  maxElapsedMs: number;
}

export interface OperatingMetricDefinitionV4 {
  key: string;
  label: string;
  formula: string;
  unit: string;
  whyItMatters: string;
  requiredSourceCategories: SourceCategoryIdV4[];
}

export interface ResearchQuestionV4 {
  id: string;
  category:
    | 'market_structure'
    | 'unit_economics'
    | 'retention_repeat'
    | 'distribution_channel'
    | 'regulatory_compliance'
    | 'competitive_moat'
    | 'founder_execution'
    | 'exit_returns';
  question: string;
  targetVariables: string[];
  requiredSourceCategories: SourceCategoryIdV4[];
  priority: 'critical' | 'high' | 'medium';
}

export interface InitialHypothesisV4 {
  id: string;
  statement: string;
  falsificationCondition: string;
  requiredEvidence: string;
}

export interface DynamicResearchPlanV4 {
  planId: string;
  createdAt: string;
  industry: string;
  subSector: string;
  geography: string;
  vertical: IndustryVerticalV4;
  archetype: BusinessModelArchetype;
  researchMode: ResearchModeV4;
  modeBudget: ResearchModeBudgetV4;
  industryBoundaries: {
    includedSubsectors: string[];
    excludedAdjacencies: string[];
    valueChainLayers: string[];
  };
  customerSegments: Array<{
    segment: string;
    decisionMaker: string;
    purchaseTrigger: string;
    spendStatus: 'unknown_until_researched';
    validationMethod: string;
  }>;
  regulatoryMap: {
    title: string;
    governingBodies: string[];
    complianceRequirements: string[];
    moatVsCostAssessment: string;
  };
  operatingMetrics: OperatingMetricDefinitionV4[];
  sourcePlan: SourceRoutingPlanV4;
  queriesByPhase: {
    discoveryQueries: string[];
    financialMetricQueries: string[];
    counterEvidenceQueries: string[];
  };
  researchQuestions: ResearchQuestionV4[];
  initialHypotheses: InitialHypothesisV4[];
  hardcodedFactualDefaultsCount: 0;
}

export interface ExtractedNumericObservationV4 {
  variableName: string;
  numericValue: number;
  rangeLow?: number;
  rangeHigh?: number;
  unit: string;
  currency: string;
  period: string;
  geography: string;
  sourceId: string;
  sourceTitle: string;
  sourceUrl?: string;
  sourceDate?: string;
  epistemicClass: EpistemicClassV4;
  confidence: number;
  excerpt: string;
}

export interface ResearchExecutionResultV4 {
  plan: DynamicResearchPlanV4;
  researchMode: ResearchModeV4;
  converged: boolean;
  stopReason: 'information_satisfied' | 'max_iterations_reached' | 'blocked_missing_inputs' | 'quality_gate_passed';
  iterationsRun: number;
  loopTrace: LoopIterationTrace[];
  queriesExecuted: string[];
  adapterLogs: Array<{
    adapter: string;
    category: SourceCategoryIdV4;
    status: 'ok' | 'unconnected' | 'skipped_irrelevant_vertical' | 'degraded' | 'blocked_ssrf' | 'offline_disabled';
    itemsCount: number;
    note: string;
  }>;
  deduplication: SyndicationDeduplicationResultV4;
  independentSourceCount: number;
  observations: ExtractedNumericObservationV4[];
  unansweredQuestions: ResearchQuestionV4[];
  evidenceGaps: string[];
  unconnectedProviders: SourceRoutingPlanV4['unconnectedLicensedProviders'];
}

/* -------------------------------------------------------------------------- */
/* 3. Evidence-to-Model Compiler                                              */
/* -------------------------------------------------------------------------- */

export type AssumptionStatusV4 =
  | 'researched'
  | 'user_provided'
  | 'explicit_scenario_assumption'
  | 'unknown';

export interface CompiledModelInputV4 {
  variableName: string;
  label: string;
  modelSection: 'market_sizing' | 'unit_economics' | 'scaling' | 'venture_returns';
  formulaRole: string;
  numericValue: number | null;
  rangeLow: number | null;
  rangeHigh: number | null;
  unit: string;
  currency: string;
  period: string;
  geography: string;
  source: string;
  sourceUrl?: string;
  sourceDate?: string;
  epistemicClass: EpistemicClassV4;
  confidence: number; // 0-100
  assumptionStatus: AssumptionStatusV4;
  lastUpdated: string;
  validationWarnings: string[];
}

export interface UserModelInputOverrideV4 {
  variableName: string;
  numericValue: number;
  rangeLow?: number;
  rangeHigh?: number;
  unit?: string;
  currency?: string;
  period?: string;
  geography?: string;
  source?: string;
  assumptionStatus?: 'user_provided' | 'explicit_scenario_assumption';
}

export interface CompiledFinancialModelBundleV4 {
  compiledAt: string;
  archetype: BusinessModelArchetype;
  currency: string;
  geography: string;
  zeroLlmMathVerified: true;
  zeroHardcodedFactualDefaults: true;
  inputs: CompiledModelInputV4[];
  unknownVariables: string[];
  researchedVariablesCount: number;
  userProvidedVariablesCount: number;
  explicitScenarioVariablesCount: number;
  unknownVariablesCount: number;
  sectionReadiness: {
    marketSizing: { computable: boolean; missingVariables: string[]; warning?: string };
    unitEconomics: { computable: boolean; missingVariables: string[]; warning?: string };
    ventureReturns: { computable: boolean; missingVariables: string[]; warning?: string };
  };
  validationChecks: Array<{
    checkId: string;
    label: string;
    passed: boolean;
    severity: 'info' | 'warning' | 'error';
    detail: string;
  }>;
  deterministicOutputs: {
    marketSizingSummary: {
      baseTamRetail: number | null;
      horizonTamRetail: number | null;
      horizonSamRetail: number | null;
      baseLeaderSomNetRevenue: number | null;
      shareSamLikeForLikePct: number | null;
    };
    unitEconomicsSummary: {
      contributionBeforeMarketing: number | null;
      contributionMarginPct: number | null;
      blendedCac: number | null;
      ltv12m: number | null;
      ltvToPaidCac: number | null;
      ltvToBlendedCac: number | null;
      breakEvenOrdersPaid: number | null;
      paybackMonthsBlended: number | null;
    };
    ventureReturnsSummary: {
      initialOwnershipPct: number | null;
      expectedMoic: number | null;
      expectedProceeds: number | null;
      probabilitySumPct: number;
      probabilityValid: boolean;
    };
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Evidence-Based Investment Scoring 2.0                                   */
/* -------------------------------------------------------------------------- */

export interface CriterionEvidenceEvaluationV4 {
  criterionKey: RubricCriterionKey;
  criterionLabel: string;
  weightPct: number;
  score: CriterionScoreValue;
  scoreRange: [number, number]; // 1..5 band
  confidence: number; // 0-100
  epistemicClassesUsed: EpistemicClassV4[];
  supportingEvidenceIds: string[];
  evidenceSummary: string;
  missingInformation: string[];
  scoreChangeConditions: string[];
  overriddenByTeam?: boolean;
}

export interface TeamScoreOverrideV4 {
  id: string;
  companyId: string;
  criterionKey: RubricCriterionKey;
  reviewerEmail: string;
  reviewerRole: string;
  originalScore: CriterionScoreValue;
  overriddenScore: CriterionScoreValue;
  rationale: string;
  disagreementFlag: boolean;
  createdAt: string;
}

export interface CompanyEvidenceScoreV4 {
  companyId: string;
  companyName: string;
  rank: number;
  // Five strictly separate dimensions (0-100)
  dimensions: {
    opportunityQuality: number | null; // null if 0 known criteria
    evidenceConfidence: number;
    fundFit: number;
    researchCompleteness: number;
    investmentActionability: number;
  };
  scoreBandLow: number; // 0-100
  scoreBandHigh: number; // 0-100
  knownWeightPct: number;
  stealthProtected: boolean;
  stealthProtectionNote?: string;
  criterionEvaluations: CriterionEvidenceEvaluationV4[];
  gateChecks: Array<{
    gateId: string;
    label: string;
    status: 'passed' | 'failed' | 'unknown_unverified';
    note: string;
  }>;
  overrides: TeamScoreOverrideV4[];
  teamDisagreements: Array<{
    criterionKey: RubricCriterionKey;
    scoresByReviewer: Array<{ reviewerEmail: string; score: CriterionScoreValue }>;
    spread: number;
    note: string;
  }>;
  decisionRationaleV5?: CompanyDecisionRationaleV5;
}

export interface RankOverlapGuardV4 {
  companyAId: string;
  companyAName: string;
  companyBId: string;
  companyBName: string;
  bandA: [number, number];
  bandB: [number, number];
  overlapPoints: number;
  statisticallyDistinguishable: boolean;
  explanation: string;
}

export interface UniverseScoringReportV4 {
  scoredAt: string;
  rubricId: string;
  rubricVersion: number;
  zeroKeywordStarShortcuts: true;
  rankedCompanies: CompanyEvidenceScoreV4[];
  rankOverlapGuards: RankOverlapGuardV4[];
  stealthProtectedCount: number;
  methodologyNote: string;
}

/* -------------------------------------------------------------------------- */
/* 5. Thesis Assassination Engine                                             */
/* -------------------------------------------------------------------------- */

export type InvestabilityVerdictV4 =
  | 'investable_high_conviction'
  | 'investable_conditional'
  | 'monitor_only'
  | 'not_investable';

export interface AssassinationChallengeV4 {
  id: string;
  pillar:
    | 'market_size'
    | 'willingness_to_pay'
    | 'retention_repeat'
    | 'unit_economics'
    | 'distribution_margin'
    | 'defensibility'
    | 'regulatory_risk'
    | 'venture_returns'
    | 'evidence_quality';
  challengedClaim: string;
  strongestCounterargument: string;
  counterEvidence: Array<{
    summary: string;
    source: string;
    url?: string;
    epistemicClass: EpistemicClassV4;
  }>;
  financialImplication: string;
  falsificationCondition: string;
  severity: 'fatal' | 'severe' | 'moderate' | 'minor';
  nextResearch: string;
}

export interface ThesisAssassinationReportV4 {
  executedAt: string;
  industry: string;
  geography: string;
  researchMode: ResearchModeV4;
  investabilityVerdict: InvestabilityVerdictV4;
  doNotInvest: boolean;
  priorConviction: string;
  revisedConviction: string;
  convictionDowngraded: boolean;
  verdictRationale: string;
  fatalFlaws: string[];
  challenges: AssassinationChallengeV4[];
  financialDownsideStress: {
    stressedContributionMarginPct: number | null;
    stressedLtvToBlendedCac: number | null;
    stressedExpectedMoic: number | null;
    downsideBreaksUnitEconomics: boolean;
    downsideBreaksFundMath: boolean;
    stressAssumptionsUsed: string[];
  };
  falsificationConditions: string[];
  loopTrace: LoopIterationTrace[];
  iterationsRun: number;
  llmCounterAnalysis?: string;
}

/* -------------------------------------------------------------------------- */
/* 6. Information Value Engine                                                */
/* -------------------------------------------------------------------------- */

export interface InformationValueItemV4 {
  id: string;
  rank: number;
  question: string;
  category: string;
  targetVariables: string[];
  affectedHypotheses: string[];
  currentEpistemicClass: EpistemicClassV4;
  verdictFlipImpact: number; // 1..100
  uncertaintyScore: number; // 0..1
  verificationCost: number; // 1..10
  voiScore: number; // (verdictFlipImpact * uncertaintyScore) / verificationCost
  decisionImpactExplanation: string;
  recommendedChannel: 'founder_data_room' | 'regulatory_filing' | 'customer_interview' | 'channel_check' | 'primary_survey';
  founderQuestion: string;
  requiredDocument: string;
  interviewPrompt: string;
}

export interface InformationValuePlanV4 {
  generatedAt: string;
  industry: string;
  formula: 'VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost';
  prioritizedQuestions: InformationValueItemV4[];
  founderQuestions: string[];
  requiredDocuments: string[];
  customerAndChannelInterviewPrompts: string[];
  topDecisionBottleneck: string;
}

/* -------------------------------------------------------------------------- */
/* 7. Startup Discovery 2.0 & Living Company Intelligence Profiles            */
/* -------------------------------------------------------------------------- */

export type CompanyWatchlistStatusV4 =
  | 'active'
  | 'diligence_priority'
  | 'reconsideration_watchlist'
  | 'passed'
  | 'benchmark_only';

export interface ReconsiderationTriggerV4 {
  id: string;
  metric: string;
  threshold: string;
  rationale: string;
  status: 'watching' | 'triggered' | 'expired';
}

export interface CompanyProfileHistoryEntryV4 {
  timestamp: string;
  actor: string;
  eventType: 'discovered' | 'enriched' | 'scored' | 'watchlist_updated' | 'override_recorded';
  summary: string;
  watchlistStatus: CompanyWatchlistStatusV4;
}

export interface CompanyIntelligenceProfileV4 {
  id: string;
  orgId: string;
  canonicalKey: string;
  companyName: string;
  aliases: string[];
  websiteUrl?: string;
  githubRepo?: string;
  sector: string;
  subCategory: string;
  geography: string;
  stage: string;
  watchlistStatus: CompanyWatchlistStatusV4;
  reconsiderationTriggers: ReconsiderationTriggerV4[];
  businessSummary: string;
  founderSummary: string;
  evidenceSources: Array<{
    sourceId: string;
    adapter: string;
    category: SourceCategoryIdV4;
    url: string;
    title: string;
    observedAt: string;
    epistemicClass: EpistemicClassV4;
    excerpt: string;
  }>;
  observedMetrics: Record<string, unknown>;
  knownUnknowns: string[];
  signalsBreakdown?: {
    verifiedSignals: Array<{ category: 'funding' | 'hiring' | 'product' | 'distribution' | 'founder' | 'regulatory'; summary: string; sourceUrl?: string; epistemicClass: EpistemicClassV4 }>;
    unverifiedSignals: Array<{ category: 'funding' | 'hiring' | 'product' | 'distribution' | 'founder' | 'market_chatter'; summary: string; sourceUrl?: string; epistemicClass: EpistemicClassV4 }>;
  };
  latestScoreV4?: CompanyEvidenceScoreV4;
  history: CompanyProfileHistoryEntryV4[];
  createdAt: string;
  updatedAt: string;
}

export interface CompanyComparisonMatrixV4 {
  comparedAt: string;
  companies: Array<{
    id: string;
    companyName: string;
    stage: string;
    geography: string;
    watchlistStatus: CompanyWatchlistStatusV4;
    sourceCount: number;
    dimensions?: CompanyEvidenceScoreV4['dimensions'];
    scoreBand?: [number, number];
    knownWeightPct: number;
    stealthProtected: boolean;
    knownUnknownsCount: number;
    topUnknowns: string[];
  }>;
  criterionMatrix: Array<{
    criterionKey: RubricCriterionKey;
    criterionLabel: string;
    byCompany: Record<string, { score: CriterionScoreValue; range: [number, number]; confidence: number }>;
  }>;
  overlapWarnings: RankOverlapGuardV4[];
}

/* -------------------------------------------------------------------------- */
/* 8. Full 23-Parameter Fund DNA Workspace                                    */
/* -------------------------------------------------------------------------- */

export interface FundDnaParameters23 {
  fundName: string; // 1
  fundVintageYear: number; // 2
  fundSize: number; // 3
  currency: 'INR' | 'USD' | 'EUR' | 'GBP'; // 4
  unitLabel: 'cr' | 'M'; // paired display unit
  strategyType: 'early_stage_vc' | 'growth_vc' | 'consumer_specialist' | 'deep_tech' | 'multi_stage'; // 5
  stageFocus: string[]; // 6
  geographyFocus: string[]; // 7
  sectorMandates: string[]; // 8
  subSectorThemes: string[]; // 9
  targetCheckMin: number; // 10
  targetCheckMax: number; // 11
  entryValuationCap: number; // 12
  targetOwnershipPct: number; // 13
  reserveRatioPct: number; // 14
  fundHorizonYears: number; // 15
  targetFundReturnMultiple: number; // 16
  targetIrrPct: number; // 17
  leadOrCoInvestPreference: 'lead_only' | 'lead_preferred' | 'co_invest_flexible'; // 18
  boardSeatPolicy: 'required' | 'observer_or_seat' | 'flexible'; // 19
  businessModelPreferences: string[]; // 20
  grossMarginFloorPct: number; // 21
  esgAndEthicalExclusions: string[]; // 22
  portfolioConcentrationCapPct: number; // 23
}

export interface DataDependentConditionV4 {
  id: string;
  label: string;
  triggerMetric: string;
  operator: '>=' | '<=' | '>' | '<' | '==' | 'verified';
  thresholdValue: string;
  actionIfMet: string;
  actionIfFailed: string;
}

export interface FundDnaMandateV4 {
  id: string;
  orgId: string;
  fundId: string;
  rubricId: string;
  name: string;
  philosophy: string;
  version: number;
  status: 'draft' | 'active' | 'archived';
  confirmedBy?: string;
  confirmedAt?: string;
  parameters: FundDnaParameters23;
  weightedCriteria: RubricCriterion[];
  mandatoryGates: MandateGate[];
  softPreferences: MandateGate[];
  exploratoryHypotheses: MandateGate[];
  dataDependentConditions: DataDependentConditionV4[];
  exclusions: MandateGate[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FundDnaExtractionProposalV4 {
  draftMandateId: string;
  sourceFilename: string;
  extractedChars: number;
  status: 'draft_awaiting_confirmation';
  requiresHumanConfirmation: true;
  autoApplied: false;
  proposedParameters: Partial<FundDnaParameters23>;
  proposedMandatoryGates: MandateGate[];
  proposedSoftPreferences: MandateGate[];
  proposedExclusions: MandateGate[];
  proposedHypotheses: MandateGate[];
  proposedDataDependentConditions: DataDependentConditionV4[];
  proposedWeightHints: Partial<Record<RubricCriterionKey, number>>;
  extractionNotes: string[];
}

/* -------------------------------------------------------------------------- */
/* 9. Thesis Evolution Monitoring & Backtest V4 Extensions                    */
/* -------------------------------------------------------------------------- */

export interface ThesisEvolutionEventV4 {
  id: string;
  orgId: string;
  thesisId: string;
  sourceCategory: SourceCategoryIdV4 | string;
  whatWeBelieved: string;
  whatWeLearned: string;
  whatChanged: string;
  whyItChanged: string;
  decisionImplication: string;
  materiality: 'low' | 'medium' | 'high' | 'critical';
  affectedClaimIds: string[];
  revisionProposalId?: string;
  createdAt: string;
}

export interface HistoricalThesisArtifactV4 {
  id: string;
  title: string;
  authoredDate: string;
  sector: string;
  originalConviction: 'high' | 'moderate' | 'low' | 'pass';
  keyHypotheses: string[];
  actualSectorOutcome: 'outperformed' | 'mixed' | 'underperformed' | 'failed';
}

export interface HistoricalDecisionRecordV4 {
  companyId: string;
  companyName: string;
  decisionDate: string;
  decision: 'invested' | 'passed' | 'watchlist';
  entryValuation?: number;
  rationale?: string;
}

export interface HistoricalPipelineEntryV4 {
  companyId: string;
  companyName: string;
  sourcedDate: string;
  furthestStage: 'sourced' | 'first_meeting' | 'diligence' | 'ic' | 'invested' | 'passed';
  sourceChannel?: string;
}

export interface HistoricalOutcomeRecordV4 {
  companyId: string;
  companyName?: string;
  knownOutcome: 'breakout' | 'strong_exit' | 'moderate' | 'stalled' | 'failed';
  actualBreakoutDate?: string;
  realizedMoic?: number;
}

export interface BacktestV4Extensions {
  historicalTheses?: HistoricalThesisArtifactV4[];
  pastRubrics?: InvestmentRubric[];
  historicalDecisions?: HistoricalDecisionRecordV4[];
  dealPipeline?: HistoricalPipelineEntryV4[];
  knownOutcomes?: HistoricalOutcomeRecordV4[];
}

/* -------------------------------------------------------------------------- */
/* 10. Flagship V5 Intelligence Contracts (Devil's Advocate, Mandate Fit,     */
/*     Value-Chain Depth, Startup Explainability & Cost/Latency Telemetry)    */
/* -------------------------------------------------------------------------- */

export type EpistemicFourClassV5 = 'verified_fact' | 'estimate' | 'assumption' | 'investment_opinion';

export interface DevilsAdvocateQuestionV5 {
  id:
    | 'why_not_invest'
    | 'assumptions_wrong'
    | 'attractive_vs_large'
    | 'venture_scale_startups'
    | 'contradicting_evidence'
    | 'ic_grilling_questions'
    | 'missing_information';
  question: string;
  severity: 'fatal' | 'severe' | 'moderate' | 'watch';
  answer: string;
  epistemicClass: EpistemicFourClassV5;
  supportingEvidenceIds: string[];
  disconfirmationTrigger: string;
  mitigationOrDiligenceAction: string;
}

export interface DevilsAdvocateReviewV5 {
  generatedAt: string;
  industry: string;
  geography: string;
  overallSkepticismScore: number; // 0..100 (higher = stronger bear case)
  verdictImpact: 'downgraded_to_not_investable' | 'capped_at_monitor_only' | 'conditional_with_gates' | 'survived_challenge';
  sevenPointChallenge: DevilsAdvocateQuestionV5[];
  fatalFlawsCount: number;
  unresolvedContradictionsCount: number;
  executiveBearSummary: string;
}

export interface MandateDimensionCheckV5 {
  dimension: 'sector' | 'geography' | 'stage' | 'check_and_valuation' | 'business_model' | 'exclusions';
  label: string;
  status: 'aligned' | 'partial' | 'misaligned' | 'excluded';
  score: number; // 0..100
  weightPct: number;
  mandateRule: string;
  industryObserved: string;
  impactOnVerdict: string;
}

export interface MandateAlignmentReportV5 {
  evaluatedAt: string;
  fundName: string;
  currency: string;
  overallFitScore: number; // 0..100
  alignmentVerdict: 'strong_mandate_fit' | 'conditional_mandate_fit' | 'weak_mandate_fit' | 'outside_mandate';
  excludedByMandate: boolean;
  exclusionReasons: string[];
  recommendedAction: 'lead_deep_diligence' | 'conditional_pilot_diligence' | 'monitor_for_inflection' | 'pass_outside_mandate';
  partnerHeadline: string;
  dimensionChecks: MandateDimensionCheckV5[];
  tailoredIcFocusPoints: string[];
  verdictOverrideReason?: string;
}

export interface ValueChainLayerV5 {
  layer: string;
  role: string;
  typicalMarginStructure: string;
  marginTag: EpistemicFourClassV5;
  incumbentControl: 'high' | 'moderate' | 'fragmented';
  ventureCapturePotential: 'high' | 'selective' | 'low_trap';
  structuralInsight: string;
}

export interface NonObviousInsightV5 {
  id: string;
  headline: string;
  conventionalWisdom: string;
  nonObviousReality: string;
  epistemicClass: EpistemicFourClassV5;
  implicationForSelection: string;
  supportingEvidenceIds: string[];
}

export interface ResearchDepthBriefV5 {
  generatedAt: string;
  industry: string;
  geography: string;
  vertical: IndustryVerticalV4;
  thirtySecondBrief: {
    oneSentenceHypothesis: string;
    whyNowDrivers: Array<{ label: string; detail: string; epistemicClass: EpistemicFourClassV5 }>;
    structuralCatch: string;
    recommendedFirstMove: string;
  };
  valueChainLayers: ValueChainLayerV5[];
  nonObviousInsights: NonObviousInsightV5[];
  distributionAndBuyerBehavior: {
    buyerProfile: string;
    purchaseCadenceAndRepeatLever: string;
    pricingWallAnalysis: string;
    channelEconomicsSummary: string;
    epistemicClass: EpistemicFourClassV5;
  };
  regulatoryAndExitLandscape: {
    policyBarrierVsBrandMoat: string;
    strategicBuyerClasses: string[];
    exitMultipleBenchmarks: string;
    epistemicClass: EpistemicFourClassV5;
  };
  epistemicBreakdown: {
    verifiedFacts: number;
    estimates: number;
    assumptions: number;
    opinions: number;
    unknowns: number;
  };
}

export interface PipelineTelemetryV5 {
  totalElapsedMs: number;
  timeToFirstInsightMs: number;
  stepDurationsMs: Record<string, number>;
  cacheHits: number;
  cacheMisses: number;
  deduplicatedRequests: number;
  llmCallsCount: number;
  llmFallbackCount: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  gatewayMode: 'gemini_direct_primary' | 'openrouter_google_only' | 'deterministic_local';
  modelsUsed: string[];
}

export interface CompanyDecisionRationaleV5 {
  disposition: 'shortlisted' | 'diligence_flag' | 'safe_bucket' | 'rejected';
  headlineReason: string;
  strengthFactors: string[];
  riskOrGapFactors: string[];
  attractivenessVsConfidenceNote: string;
  nextDiligenceActions: string[];
  bringBackTrigger?: string;
  /** Semantic thesis-to-company alignment score (0..100) beyond raw keyword overlap */
  thesisAlignmentScore?: number;
  /** Explicit cited reasons explaining WHY this startup matches the thesis & fund mandate */
  whyItMatched?: string[];
  /** Explicit reasons explaining WHY it did not match, was demoted, or carries rejection risk */
  whyItDidNotMatch?: string[];
  /** Verified / structured positive investment signals */
  positiveSignals?: string[];
  /** Verified / structured negative or risk signals */
  negativeSignals?: string[];
  /** Explicit missing diligence information required to tighten score confidence */
  missingInformation?: string[];
  /** Explicit assumptions embedded in the current evaluation */
  keyAssumptions?: string[];
  /** Plain-language confidence classification derived from evidenceConfidence */
  confidenceLevel?: 'High' | 'Medium' | 'Low' | 'Very low';
}

export interface ResearchQualityCheckV5 {
  checkId:
    | 'source_reliability'
    | 'evidence_freshness'
    | 'topical_geo_relevance'
    | 'evidence_coverage'
    | 'entity_hygiene'
    | 'internal_consistency'
    | 'analytical_depth'
    | 'claim_verification';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  score: number; // 0..100
  detail: string;
}

export interface ClaimVerificationTargetV5 {
  id: string;
  area: string;
  claimOrGap: string;
  reasonFlagged: string;
  recommendedSource: string;
  priority: 'high' | 'medium';
}

export interface ResearchQualityAuditV5 {
  auditedAt: string;
  overallQualityScore: number; // 0..100
  readinessStatus: 'ic_ready' | 'needs_verification' | 'weak_research_flagged';
  reviewerSummary: string;
  freshSourcesPct: number;
  staleSourcesCount: number;
  primaryAuthorityPct: number;
  suspectedEntityIssuesCount: number;
  checks: ResearchQualityCheckV5[];
  flaggedWeaknesses: string[];
  claimsRequiringVerification: ClaimVerificationTargetV5[];
}
