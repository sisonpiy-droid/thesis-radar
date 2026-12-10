// ThesisRadar V3 — Canonical TypeScript Contracts for Autonomous Investment Thesis OS
// Single validated schema shared by Toys Reference Case, Autonomous Thesis Generator,
// Deterministic Financial Lab, Rubric Studio, Backtesting Engine, Binary Exports & MeridianVC Handoff.

import type {
  BacktestV4Extensions,
  CompiledFinancialModelBundleV4,
  DevilsAdvocateReviewV5,
  DynamicResearchPlanV4,
  InformationValuePlanV4,
  InvestabilityVerdictV4,
  MandateAlignmentReportV5,
  PipelineTelemetryV5,
  ResearchDepthBriefV5,
  ResearchExecutionResultV4,
  ResearchModeV4,
  ResearchQualityAuditV5,
  ThesisAssassinationReportV4,
  UniverseScoringReportV4,
} from './v4Types';

export type EvidenceTag = 'V' | 'F' | 'S' | 'I' | 'A' | 'H' | 'U';

export const EVIDENCE_TAG_LABELS: Record<EvidenceTag, string> = {
  V: 'Verified fact',
  F: 'Company or founder reported',
  S: 'Secondary estimate',
  I: 'Analytical inference',
  A: 'Illustrative assumption',
  H: 'Unverified hypothesis',
  U: 'Unknown',
};

export type CurrencyCode = 'INR_CR' | 'USD_M';

export type BusinessModelArchetype =
  | 'consumer_repeat_cpg'
  | 'b2b_saas'
  | 'marketplace'
  | 'fintech_infra'
  | 'healthcare_bio'
  | 'deep_tech_hardware'
  | 'general_venture';

export type ThesisProvenance =
  | 'Imported research case'
  | 'Autonomous research run'
  | 'User-cloned & edited';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low' | 'Very low';

export type CriterionScoreValue = 1 | 2 | 3 | 4 | 5 | 'U';

export type RubricCriterionKey = 'RQ' | 'MO' | 'UE' | 'CA' | 'FM' | 'DA' | 'VF';

export interface RubricCriterion {
  key: RubricCriterionKey;
  label: string;
  weightPct: number; // Sum across criteria = 100
  description: string;
  scoringGuide5: string;
  scoringGuide1: string;
}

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
    scoringGuide5: 'Entry valuation supports >=3x probability-weighted MOIC and target ownership for initial cheque.',
    scoringGuide1: 'Stage or valuation outside mandate with insufficient ownership or exit math.',
  },
];

export interface MandateGate {
  id: string;
  label: string;
  ruleType: 'mandatory_gate' | 'soft_preference' | 'exclusion' | 'unknown_criterion' | 'exploratory_hypothesis';
  expression: string;
  rationale: string;
  source?: string;
}

export interface FundParameters {
  fundName: string;
  currency: CurrencyCode;
  currencySymbol: '₹' | '$';
  unitLabel: 'cr' | 'M';
  fxInrPerUsd: number;
  checkSize: number; // e.g., 5 (₹5 cr) or 2 ($2M)
  entryPostMoney: number; // e.g., 60 (₹60 cr) or 20 ($20M)
  fundSize: number; // e.g., 300 (₹300 cr) or 100 ($100M)
  targetRevenueScale: number; // e.g., 1000 (₹1,000 cr) or 100 ($100M)
  horizonYears: number; // e.g., 8
  stageFocus: string;
  geographyFocus: string;
}

export interface InvestmentRubric {
  id: string;
  orgId: string;
  name: string;
  version: number;
  description: string;
  fundParameters: FundParameters;
  criteria: RubricCriterion[];
  mandatoryGates: MandateGate[];
  softPreferences: MandateGate[];
  exclusions: MandateGate[];
  unknownCriteria: MandateGate[];
  exploratoryHypotheses: MandateGate[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  diffFromPrevious?: RubricVersionDiff;
}

export interface RubricVersionDiff {
  fromVersion: number;
  toVersion: number;
  weightChanges: Array<{ key: string; label: string; before: number; after: number }>;
  addedGates: string[];
  removedGates: string[];
  summary: string;
}

/* -------------------------------------------------------------------------- */
/* Deterministic Financial Laboratory Contracts                               */
/* -------------------------------------------------------------------------- */

export interface DemographicTierRow {
  tier: string;
  sharePct: number;
  populationM: number;
  spendPerUnit: number; // In single currency units (₹ or $)
  totalSpend: number; // In ₹ cr or $M
  note?: string;
}

export interface MarketSizingScenarioInput {
  label: 'Conservative' | 'Base' | 'Aggressive';
  cagrPct: number; // e.g., 7.0, 9.53, 12.0
  segmentShareStartPct: number; // e.g., 18, 20, 22
  segmentShareEndPct: number; // e.g., 22, 27, 33
  addressableHouseholdsPct: number; // e.g., 78, 80, 83
  accessibleChannelsPct: number; // e.g., 55, 60, 66
  leaderSomSharePct: number; // e.g., 6, 10, 15
  brandNetRealisationPct: number; // e.g., 48, 52, 55
}

export interface MarketSizingInput {
  currency: CurrencyCode;
  baseYear: number;
  horizonYear: number;
  baseMarketRetailValue: number; // e.g., 18900 (₹ cr)
  baseMarketSourceNote: string;
  targetBrandNetRevenue: number; // e.g., 1000 (₹ cr)
  segmentName: string; // e.g., "Learning-led segment"
  totalPopulationM: number; // e.g., 298 (m children under 12)
  populationUnitLabel: string; // e.g., "children under 12" or "SMB buyers"
  tiers: Array<{ tier: string; sharePct: number; spendPerUnit: number; note?: string }>;
  scenarios: [MarketSizingScenarioInput, MarketSizingScenarioInput, MarketSizingScenarioInput];
  comparatorNote: string;
}

export interface MarketSizingScenarioOutput {
  label: 'Conservative' | 'Base' | 'Aggressive';
  cagrPct: number;
  tamHorizonRetail: number;
  segmentShareStartPct: number;
  segmentShareEndPct: number;
  segmentHorizonRetail: number;
  addressableHouseholdsPct: number;
  accessibleChannelsPct: number;
  samHorizonRetail: number;
  samBaseYearRetail: number;
  leaderSomSharePct: number;
  brandNetRealisationPct: number;
  somBrandNetRevenue: number;
  // Share needed for targetBrandNetRevenue across 4 denominators
  shareWholeNaivePct: number; // Brand revenue / Whole retail TAM (flagged denominator mismatch)
  shareWholeLikeForLikePct: number; // Retail-equivalent / Whole retail TAM
  shareSegmentLikeForLikePct: number; // Retail-equivalent / Segment retail
  shareSamLikeForLikePct: number; // Retail-equivalent / SAM retail
}

export interface MarketSizingModel {
  input: MarketSizingInput;
  definitions: Array<{ term: string; meaning: string; use: string }>;
  demographicTiers: DemographicTierRow[];
  blendedSpendPerUnit: number;
  bottomUpTotalRetail: number;
  scenarios: [MarketSizingScenarioOutput, MarketSizingScenarioOutput, MarketSizingScenarioOutput];
  denominatorAuditWarning: string;
}

export interface UnitEconomicsInput {
  currencySymbol: '₹' | '$';
  unitName: string; // e.g., "order" or "annual subscription"
  netOrderValue: number; // e.g., 900 (after discounts & tax)
  grossMarginPct: number; // e.g., 55
  paymentFeePct: number; // e.g., 2
  fulfilmentPct: number; // e.g., 11
  returnsRtoPct: number; // e.g., 4
  platformFeePct: number; // e.g., 0 on owned D2C
  paidCac: number; // e.g., 500
  organicSharePct: number; // e.g., 0 (or 50 for blended scenario)
  ordersPerCustomer12m: number; // e.g., 2.0
  targetLtvCacRatio: number; // e.g., 3.0
  assumptionDisclosure: string;
}

export interface SensitivityGrid2D {
  id: string;
  title: string;
  rowLabel: string;
  colLabel: string;
  rowValues: string[];
  colValues: string[];
  cells: Array<Array<{ value: number; formatted: string; status: 'strong' | 'marginal' | 'weak' }>>;
  footnote: string;
}

export interface UnitEconomicsModel {
  input: UnitEconomicsInput;
  waterfall: Array<{ line: string; amount: number; pctOfNet: number | null; note: string }>;
  cogsAmount: number;
  grossProfitAmount: number;
  paymentFeeAmount: number;
  fulfilmentAmount: number;
  returnsAmount: number;
  platformFeeAmount: number;
  contributionBeforeMarketing: number;
  contributionMarginPct: number;
  blendedCac: number;
  ltv12m: number;
  ltvToPaidCac: number;
  ltvToBlendedCac: number;
  breakEvenOrdersPaid: number;
  breakEvenOrdersBlended: number;
  paybackMonthsPaid: number;
  paybackMonthsBlended: number;
  sustainabilityTable: Array<{
    orders12m: number;
    maxCacForTargetRatio: number;
    ordersToRepayPaidCac: number;
  }>;
  sensitivityGrids: {
    aovByCac: SensitivityGrid2D;
    grossMarginByReturns: SensitivityGrid2D;
    discountByCac: SensitivityGrid2D;
    organicByOrders: SensitivityGrid2D;
  };
}

export interface ChannelWaterfallRow {
  channel: string;
  contributionBeforeMarketingPct: number;
  costDetail: string;
  paymentAndInventory: string;
  customerDataOwner: string;
  evidenceClass: EvidenceTag;
}

export interface WorkingCapitalRow {
  channel: string;
  inventoryDays: number;
  receivablesDays: number;
  payablesDays: number;
  cashConversionCycleDays: number;
}

export interface ScalingScenarioInput {
  label: 'Conservative' | 'Base' | 'Aggressive';
  yearlyRevenue: number[]; // Years 1..N
  yearEndOnlineRevenue: number;
  yearEndQuickCommerceOrPartnerRevenue: number;
  yearEndOfflineOrEnterpriseRevenue: number;
  activeCustomersM: number;
  ordersM: number;
  onlineOrderValue: number;
  activeSkusOrModules: number;
  outletsOrAccounts: number;
  revenuePerOutletLakhOrK: number;
  ebitda: number;
  ebitdaMarginPct: number;
  peakCumulativeCashNeed: number;
  retainedPct: number;
  returningOrdersPerCustomer: number;
}

export interface ScalingModel {
  horizonYears: number;
  currencySymbol: '₹' | '$';
  unitLabel: 'cr' | 'M';
  scenarios: [ScalingScenarioInput, ScalingScenarioInput, ScalingScenarioInput];
  whatMustBeTrue: Array<{ dimension: string; requirement: string }>;
  assumptionNote: string;
}

export interface VentureOutcomeInput {
  id: string;
  outcome: string;
  probabilityPct: number; // Must sum to 100 across all 6
  exitRevenue: number; // in ₹ cr or $M
  evMultiple: number;
  netDebt: number;
  cumulativeDilutionPct: number; // e.g., 25, 43.75, 49, 45.6, 51.07
  yearsToExit: number;
  liquidationPrefRecoveryFraction?: number; // Optional small recovery in distressed exit
  dilutionNote: string;
}

export interface VentureReturnInput {
  currencySymbol: '₹' | '$';
  unitLabel: 'cr' | 'M';
  checkSize: number; // e.g., 5
  entryPostMoney: number; // e.g., 60
  followOnCapital: number; // e.g., 0
  entryValSensitivities: number[]; // e.g., [30, 45, 60, 90]
  fundSizes: number[]; // e.g., [150, 300, 500, 1000]
  outcomes: VentureOutcomeInput[];
}

export interface VentureOutcomeComputed extends VentureOutcomeInput {
  enterpriseValue: number;
  equityValue: number;
  ownershipAtExitPct: number;
  proceeds: number;
  moic: number;
  scenarioIrrPct: number | null; // null on write-off; NEVER averaged as portfolio IRR!
}

export interface VentureReturnModel {
  input: VentureReturnInput;
  initialOwnershipPct: number;
  probabilitySumPct: number;
  probabilityValid: boolean;
  outcomes: VentureOutcomeComputed[];
  expectedProceeds: number;
  expectedMoic: number;
  irrMethodologyNote: string;
  entryPriceSensitivity: Array<{
    entryPostMoney: number;
    initialOwnershipPct: number;
    expectedProceeds: number;
    expectedMoic: number;
  }>;
  fundImpactMatrix: Array<{
    fundSize: number;
    strongExitPctOfFund: number;
    breakoutPctOfFund: number;
    expectedProceedsPctOfFund: number;
  }>;
  entryByDilutionGrid: SensitivityGrid2D;
}

export interface TornadoVariable {
  variable: string;
  metricImpacted: string;
  baseValueLabel: string;
  lowCaseLabel: string;
  highCaseLabel: string;
  lowMetric: number;
  baseMetric: number;
  highMetric: number;
  swingMagnitude: number;
  verdictFlipThreshold: string;
}

export interface RobustnessLabResult {
  seed: number;
  iterations: number;
  prng: 'mulberry32';
  rankProbabilities: Array<{
    companyId: string;
    companyName: string;
    rank1Pct: number;
    top2Pct: number;
    top3Pct: number;
    meanRank: number;
    baseCentreScore: number;
  }>;
  alternativeWeightSchemes: Array<{
    schemeName: string;
    weights: Record<RubricCriterionKey, number>;
    top5: Array<{ companyName: string; centreScore: number; range: string }>;
  }>;
  tornadoVariables: TornadoVariable[];
  summaryFindings: string[];
}

/* -------------------------------------------------------------------------- */
/* Scored Startup Universe & Investment Memos                                 */
/* -------------------------------------------------------------------------- */

export interface ScoredCompanyRecord {
  id: string;
  companyName: string;
  sector: string;
  subCategory: string;
  stage: string;
  geography: string;
  websiteUrl?: string;
  githubRepo?: string;
  funnelStatus: 'diligence_priority' | 'shortlist' | 'quality_benchmark' | 'safe_bucket' | 'eliminated_l1' | 'eliminated_l2' | 'eliminated_scope' | 'insufficient_data';
  eliminationStage?: string;
  eliminationReason?: string;
  bringBackTrigger?: string;
  scores: Record<RubricCriterionKey, CriterionScoreValue>;
  centreScore: number; // Weighted average of KNOWN criteria only (0-100)
  minScore: number; // Unknowns scored at 1 (20 pts)
  maxScore: number; // Unknowns scored at 5 (100 pts)
  knownWeightPct: number; // % of rubric weight with known scores
  evidenceConfidence: ConfidenceLevel;
  sparseDataProtected: boolean;
  revenueSummary: string;
  fundingSummary: string;
  evidenceTags: EvidenceTag[];
  knownUnknowns: string[];
  version1RankNote?: string;
  sourceUrls?: string[];
}

export interface InvestmentMemoLine {
  item: string;
  content: string;
  tag: EvidenceTag;
}

export interface DeepInvestmentMemo {
  companyId: string;
  companyName: string;
  subtitle: string;
  priorityRank: number;
  verdictBadge: string;
  lines: InvestmentMemoLine[];
  investmentConditions: string[];
  rejectionTriggers: string[];
}

export interface RedTeamQuestion {
  id: string;
  number: number;
  area: string;
  question: string;
  strongestCounter: string;
  response: string;
  uncertainty: 'High' | 'Medium' | 'Low';
  researchNeeded: string;
}

export interface EvidenceRegisterItem {
  id: string;
  claim: string;
  tag: EvidenceTag;
  source: string;
  period: string;
  url?: string;
  reliability?: number;
  status?: 'active' | 'contradicted' | 'user_verified';
  freshnessTier?: 'fresh' | 'aging' | 'stale' | 'unknown';
  topicalRelevanceScore?: number;
  geoAlignmentScore?: number;
  claimRelationship?: 'supports' | 'contextualizes' | 'contradicts' | 'global_comparator';
}

export interface RevisionLogEntry {
  wasWrong: string;
  how: string;
  now: string;
  evidence: string;
  impact: string;
  open: string;
}

export interface ScorecardDimension {
  dimension: string;
  v1Score?: number;
  currentScore: number;
  note?: string;
}

export interface PrimaryResearchEntry {
  id: string;
  addedAt: string;
  addedBy: string;
  sourceType: 'parent_or_customer_survey' | 'founder_data_room' | 'mca_or_filing' | 'channel_interview' | 'shelf_audit' | 'other';
  title: string;
  summary: string;
  evidenceTag: EvidenceTag;
  affectedCompanyId?: string;
  affectedMetric?: string;
  impactNote: string;
}

export interface AnalystIcPrepPack {
  generatedAt: string;
  thesisVersion: number;
  oneLineVerdict: string;
  numberDefenceCards: Array<{
    figure: string;
    origin: string;
    conciseAnswer: string;
    weaknessAndFallback: string;
  }>;
  fiveStrongestAttacks: Array<{
    attack: string;
    rebuttal: string;
    whatStaysTrue: string;
  }>;
  preMortemReasons: Array<{
    failureMode: string;
    mitigationAction: string;
  }>;
  weaknessTransparencyMatrix: Array<{
    weakPoint: string;
    severity: 'High' | 'Medium' | 'Low';
    transparentFraming: string;
  }>;
  pushbackDrills: Array<{
    pushback: string;
    concede: string;
    restate: string;
    offerTest: string;
  }>;
  keyFiguresQuickRef: Array<{ label: string; value: string }>;
}

export interface ThesisVersionSnapshot {
  version: number;
  updatedAt: string;
  updatedBy: string;
  changeReason: string;
  topRankedCompanies: string[];
  expectedMoic: number;
  somBaseRevenue: number;
  diffSummary: string;
}

export type RefinableSectionKey =
  | 'executive_summary'
  | 'market_sizing'
  | 'unit_economics'
  | 'value_chain_and_distribution'
  | 'competitive_moat'
  | 'startup_funnel_and_ranking'
  | 'risks_and_bear_case'
  | 'exits_and_returns'
  | 'go_no_go_decision';

export interface SectionRefinementLogEntry {
  id: string;
  section: RefinableSectionKey;
  mode: 'ask' | 'regenerate';
  question?: string;
  refinementInstruction?: string;
  customRefinementNote?: string;
  citedEvidenceIds: string[];
  diffSummary: string;
  refinedBy: string;
  refinedAt: string;
  thesisVersion: number;
}

/* -------------------------------------------------------------------------- */
/* Complete 25-Section ThesisDocument Contract                                */
/* -------------------------------------------------------------------------- */

export interface ThesisDocument {
  id: string;
  slug: string;
  orgId: string;
  title: string;
  subtitle: string;
  preparedDate: string;
  version: number;
  provenance: ThesisProvenance;
  provenanceDisclaimer: string;
  isReferenceCase: boolean;
  readOnlyReference: boolean;
  industry: string;
  subSector: string;
  geography: string;
  businessModelArchetype: BusinessModelArchetype;
  currency: CurrencyCode;
  fxNote: string;
  runId?: string;
  rubricId: string;
  rubric: InvestmentRubric;

  // Section 1: Executive Summary & v1->v2 comparison
  executiveSummary: {
    revisedAnswer: string;
    convictionLevel: string;
    headlineMetricSummary: Array<{ label: string; value: string; tag: EvidenceTag }>;
    versionComparisonTable?: Array<{ question: string; priorVersion: string; currentVersion: string }>;
    recommendations: string[];
  };

  // Section 2: Central Thesis Challenged
  centralThesis: {
    whatIsChanging: Array<{ shift: string; evidence: string; evidenceClass: string; tag: EvidenceTag }>;
    whyNowAndHistory: string;
    nonConsensusView: { headline: string; explanation: string; tag: EvidenceTag };
    valueAccrualTable: Array<{ layer: string; whoCapturesValue: string; evidenceAndClass: string; tag: EvidenceTag }>;
    falsificationConditions: string[];
  };

  // Section 3: Geography / Domestic vs Export / Market Structure
  geographyAnalysis: {
    title: string;
    framingNote: string;
    factorTable: Array<{ factor: string; evidence: string; evidenceClass: string; reading: string; tag: EvidenceTag }>;
    conflictingFiguresNote: string;
    verdict: string;
    domesticEnablingShifts: string[];
  };

  // Section 4: Market Sizing (Deterministic Model)
  marketSizing: MarketSizingModel;

  // Section 5: Distribution & Working Capital
  distribution: {
    summary: string;
    channelWaterfalls: ChannelWaterfallRow[];
    channelDeepDiveTitle: string;
    channelDeepDiveRows: Array<{ question: string; answer: string; status: string }>;
    channelConclusion: string;
    workingCapitalRows: WorkingCapitalRow[];
    workingCapitalNote: string;
  };

  // Section 6: Consumer / Buyer & Trade Evidence
  consumerEvidence: {
    primaryResearchStatusBanner: string;
    evidenceSourcesTable: Array<{ source: string; whatItTellsUs: string; evidenceClass: string; tag: EvidenceTag }>;
    signalVsDemandNote: string;
    segmentTableTitle: string;
    segments: Array<{
      segment: string;
      sizeLabel: string;
      decisionMaker: string;
      expectedBehaviour: string;
      evidenceStatus: string;
    }>;
    unvalidatableWithoutPrimary: string[];
  };

  // Section 7: Willingness to Pay & Repeat Purchase
  retentionAnalysis: {
    summary: string;
    primaryDriverAssessment: string;
    lifecycleLimitationTable: Array<{ view: string; reading: string; status: string }>;
    repeatMechanismsTable: Array<{ mechanism: string; findings: string; verdict: string }>;
  };

  // Section 8: Unit Economics & Financially Defensible Sector Framework
  unitEconomics: UnitEconomicsModel;
  sectorFramework: {
    frameworkName: string; // e.g., "Revised PLAY Gates" for Toys, "FORM Consumable Gates" for Pet Nutrition, "UNIT SaaS Gates" for B2B SaaS
    gates: Array<{
      code: string;
      label: string;
      originalRule?: string;
      revisedGate: string;
      basis: string;
    }>;
    caveatNote: string;
  };

  // Section 9: Differentiation vs Defensibility & Regulatory Analysis
  defensibility: {
    headline: string;
    moatMatrix: Array<{ sourceOfAdvantage: string; copyTimeAndCost: string; defensibility: string; comment: string }>;
    whatCompounds: string;
    regulatoryTitle: string;
    regulatoryAnalysis: string;
  };

  // Section 10: Screening Funnel & Confirmation Bias Audit
  screeningFunnel: {
    funnelSummary: string;
    stages: Array<{ stage: string; count: number; rule: string }>;
    filterBiasAudit: Array<{ filter: string; challenge: string; resolution: string }>;
  };

  // Section 11 & 12: Company Universe, Uncertainty-Bounded Scoring & Ranking Delta
  companies: ScoredCompanyRecord[];
  rankingAnalysis: {
    frameworkNote: string;
    rankingChanges?: Array<{ company: string; priorRank: string; currentRank: string; whatMovedIt: string }>;
    interpretation: string;
    safeBucket: Array<{ companyName: string; cutAt: string; bringBackTrigger: string }>;
  };

  // Sections 13, 14, 15: Deep Investment Memos + Quality Benchmark
  investmentMemos: DeepInvestmentMemo[];
  qualityBenchmark?: {
    companyName: string;
    score: number;
    whyBenchmark: string;
    whyExcludedFromInvestable: string;
    keyMetrics: Array<{ label: string; value: string; tag: EvidenceTag }>;
  };

  // Section 16: Bottom-Up Scaling Model
  scalingModel: ScalingModel;

  // Section 17: Venture Returns & Fund Economics + Adjusted Comps
  ventureReturns: VentureReturnModel;
  exitComparables: Array<{ transaction: string; figure: string; evidenceClass: string; adjustment: string; tag: EvidenceTag }>;

  // Section 18: Seeded Monte Carlo Robustness Lab
  robustnessLab: RobustnessLabResult;

  // Section 19: 24-Question Adversarial Red-Team IC Review
  redTeamReview: {
    questions: RedTeamQuestion[];
    convictionDowngrades: string[];
  };

  // Section 20: Evidence Register & Contradictions
  evidenceRegister: EvidenceRegisterItem[];
  unresolvedContradictions: string[];

  // Section 21: Revision Log & Scorecard
  revisionLog: RevisionLogEntry[];
  scorecard: ScorecardDimension[];
  scorecardNote: string;

  // Section 22: Outstanding Primary Research & 4-Week Diligence Plan
  primaryResearchPlan: {
    outstandingItems: string[];
    fourWeekToolkit: Array<{
      week: string;
      workstream: string;
      deliverable: string;
      exitGate: string;
    }>;
  };

  // Section 23: User-Added Primary Research Ingestion Ledger
  primaryResearchEntries: PrimaryResearchEntry[];

  // Section 24: Dynamically Generated Analyst IC Preparation Pack
  analystIcPrepPack: AnalystIcPrepPack;

  // Section 25: Version History & Governance Metadata
  versionHistory: ThesisVersionSnapshot[];
  sectionRefinementLog?: SectionRefinementLogEntry[];
  createdBy: string;
  createdByName?: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  /** 1..8 investment workflow stage progress (1=Industry Thesis .. 8=Investment Decision) */
  decisionStage?: number;
  createdAt: string;
  updatedAt: string;

  // Ascension V4 Intelligence Extensions (optional for full V3 backward compatibility)
  researchMode?: ResearchModeV4;
  investabilityVerdict?: InvestabilityVerdictV4;
  v4ResearchPlan?: DynamicResearchPlanV4;
  v4ResearchExecution?: ResearchExecutionResultV4;
  v4CompiledModel?: CompiledFinancialModelBundleV4;
  v4Scoring?: UniverseScoringReportV4;
  v4Assassination?: ThesisAssassinationReportV4;
  v4InformationValue?: InformationValuePlanV4;

  // Flagship V5 Institutional Extensions (additive, strictly backward-compatible)
  v5ResearchDepth?: ResearchDepthBriefV5;
  v5MandateAlignment?: MandateAlignmentReportV5;
  v5DevilsAdvocate?: DevilsAdvocateReviewV5;
  v5Telemetry?: PipelineTelemetryV5;
  /** Chief Investment Research Reviewer Quality Gate Audit */
  v5QualityAudit?: ResearchQualityAuditV5;

  /** Deep sector research: segments, tested hypotheses, ranked tailwinds, verified companies, fieldwork kit */
  sectorBrief?: import('./sectorBrief').SectorBrief;
}

/* -------------------------------------------------------------------------- */
/* Historical Backtesting Contracts                                           */
/* -------------------------------------------------------------------------- */

export interface HistoricalSignalPoint {
  date: string; // ISO YYYY-MM-DD
  channel: string;
  description: string;
  metricValue?: number;
}

export interface HistoricalCohortCompany {
  id: string;
  companyName: string;
  sector: string;
  stageAtAsOf: string;
  geography: string;
  foundedDate: string;
  knownOutcome: 'breakout' | 'strong_exit' | 'moderate' | 'stalled' | 'failed';
  actualBreakoutDate?: string; // ISO date of Series A/B or breakout event
  signals: HistoricalSignalPoint[];
  /** Point-in-time rubric scores observable BEFORE asOfDate */
  observableCriteria?: Partial<Record<RubricCriterionKey, CriterionScoreValue>>;
}

export interface BacktestRunInput extends BacktestV4Extensions {
  name: string;
  asOfDate: string; // Strict point-in-time cutoff ISO YYYY-MM-DD
  rubric: InvestmentRubric;
  cohort: HistoricalCohortCompany[];
  topKValues?: number[];
}

export interface BacktestRankedCompany {
  companyId: string;
  companyName: string;
  rank: number;
  centreScore: number;
  knownWeightPct: number;
  knownOutcome: HistoricalCohortCompany['knownOutcome'];
  isWinner: boolean;
  signalsBeforeCutoff: number;
  signalsStrippedLookAhead: number;
  discoveryLeadTimeDays: number | null;
  falsePositiveFlag: boolean;
  falseNegativeFlag?: boolean;
  historicalDecision?: 'invested' | 'passed' | 'watchlist';
}

export interface BacktestRunResult {
  id: string;
  orgId: string;
  name: string;
  asOfDate: string;
  executedAt: string;
  rubricName: string;
  rubricVersion: number;
  cohortSize: number;
  winnersCount: number;
  totalSignalsInput: number;
  lookAheadSignalsStripped: number;
  metricsByK: Array<{
    k: number;
    recallAtKPct: number;
    precisionAtKPct: number;
    winnersCaptured: number;
    falsePositivesInTopK: number;
  }>;
  meanDiscoveryLeadTimeDays: number | null;
  coveragePct: number;
  rankedCohort: BacktestRankedCompany[];
  falsePositives: Array<{
    companyName: string;
    rank: number;
    centreScore: number;
    actualOutcome: string;
    historicalDecision?: string;
  }>;
  falseNegatives?: Array<{
    companyId: string;
    companyName: string;
    rank: number;
    centreScore: number;
    actualOutcome: string;
    reason: 'ranked_below_top_k' | 'historically_passed';
    historicalDecision?: string;
  }>;
  historicalCoverage?: {
    totalPipelineCount: number;
    companiesWithPreCutoffSignals: number;
    signalCoveragePct: number;
    decisionCoveragePct: number;
    knownOutcomesMatchedCount: number;
    historicalThesesEvaluated: number;
    thesisOutcomeAlignmentPct: number | null;
    failedOrStalledCount: number;
    survivorshipBiasRisk: 'low' | 'moderate' | 'high';
    missingHistoricalFields: string[];
  };
  rubricComparison?: Array<{
    rubricId: string;
    rubricName: string;
    rubricVersion: number;
    primaryK: number;
    recallAtKPct: number;
    precisionAtKPct: number;
    falsePositivesCount: number;
    falseNegativesCount: number;
  }>;
  decisionAudit?: {
    totalDecisionsEvaluated: number;
    investedCount: number;
    investedWinnersCount: number;
    investedWinRatePct: number | null;
    passedCount: number;
    passedAntiPortfolioMissesCount: number;
    passedMisses: Array<{ companyName: string; actualOutcome: string; rationale?: string }>;
    rubricVsIcAgreementPct: number | null;
  };
  survivorshipBiasDisclosure: string;
  limitations: string[];
}
