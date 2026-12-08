// ThesisRadar V4 — Autonomous Institutional Investment Thesis Engine
// Registers 7 REAL executable multi-step handlers in src/lib/platform/controlPlane.ts:
//   1. tr.plan_research            (Dynamic Industry-Adaptive Research Planner + 3 modes)
//   2. tr.harvest_industry_sources (Research Engine 2.0 bounded loop, 23 source categories,
//                                   tech-only GitHub/HN guard, syndication deduplication)
//   3. tr.discover_startups        (Startup Discovery 2.0, living company_profiles, zero fabrication)
//   4. tr.build_financial_models   (Evidence-to-Model Compiler — ZERO hardcoded market sizes or
//                                   unit economics; missing inputs remain explicitly 'unknown')
//   5. tr.score_and_rank           (Evidence Scoring 2.0 — 5 axes, zero GitHub-star/keyword shortcuts,
//                                   stealth protection, statistical rank-overlap guards + Monte Carlo)
//   6. tr.red_team_adversarial     (Thesis Assassination Engine capable of 'not_investable' +
//                                   24-question IC red-team + Information Value VOI prioritization)
//   7. tr.synthesize_thesis        (25-section ThesisDocument + Evidence Graph seeding + IC Prep Pack)

import crypto from 'node:crypto';
import {
  createControlPlaneRun,
  executeRunWithLease,
  loadAgentRunForPrincipal,
  registerStepHandler,
  type StepExecutionContext,
  type StepExecutionResult,
  type StepLifecycleEvent,
} from '../platform/controlPlane';
import {
  deleteDomainRecord,
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '../platform/store';
import * as modelGateway from '../platform/modelGateway';
import { isGeminiDirectConfigured } from '../platform/geminiDirect';
import { isOpenRouterConfigured } from '../platform/openrouter';
import { getPerfCacheStats } from '../platform/perfCache';
import type { RequestPrincipal } from '../platform/types';
import {
  buildDevilsAdvocateReviewV5,
  enrichDevilsAdvocateWithGeminiV5,
  runThesisAssassination,
} from './assassinationEngine';
import {
  compileEvidenceToModel,
  persistCompiledModel,
} from './evidenceModelCompiler';
import {
  evaluateCompanyUniverseV4,
  mapV4ScoreToLegacyCompanyRecord,
  persistStartupRankingsV4,
} from './evidenceScoringV4';
import {
  applyExitCompsToThesisDocument,
  triangulateExitCompsV5,
} from './exitCompsEngineV5';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
} from './financialLab';
import { getActiveFundDnaMandate } from './fundDnaStore';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import { computeInformationValuePlan } from './informationValueEngine';
import {
  applyMandateAndDevilsAdvocateVerdictGate,
  evaluateMandateAlignmentV5,
} from './mandateAlignmentV5';
import {
  buildResearchDepthBriefV5,
  enrichResearchDepthWithGeminiV5,
} from './researchDepthV5';
import { evaluateResearchQualityGateV5 } from './researchQualityGateV5';
import {
  buildDynamicResearchPlan,
  executeResearchLoopV4,
  extractObservationsFromSources,
  normalizeResearchModeV4,
  RESEARCH_MODE_BUDGETS_V4,
} from './researchEngineV4';
import {
  classifyIndustryVerticalV4,
  deduplicateSyndicatedSources,
  queryLicensedProviderIfConfigured,
  scoreAndFilterSourcesV5,
  scrapeUrlWithFirecrawl,
} from './sourceRouterV4';
import {
  createDefaultFundParameters,
  createDefaultRubric,
  normalizeRubricCriteria,
  rerankCompaniesWithRubric,
} from './rubricStudio';
import {
  buildScoringSubjectFromProfile,
  discoverStartupsV4,
  type CompanyIntelligenceProfileV4,
} from './startupDiscoveryV4';
import { seedThesisEvidenceGraph } from './thesisEvolutionV4';
import { getToysReferenceCase, TOYS_REFERENCE_CASE_ID } from './toysReferenceCase';
import type {
  BusinessModelArchetype,
  ChannelWaterfallRow,
  CriterionScoreValue,
  CurrencyCode,
  DeepInvestmentMemo,
  EvidenceRegisterItem,
  EvidenceTag,
  FundParameters,
  InvestmentRubric,
  MarketSizingInput,
  MarketSizingModel,
  PrimaryResearchEntry,
  RedTeamQuestion,
  RubricCriterion,
  RubricCriterionKey,
  ScalingModel,
  ScoredCompanyRecord,
  ThesisDocument,
  UnitEconomicsInput,
  UnitEconomicsModel,
  VentureReturnInput,
  VentureReturnModel,
  WorkingCapitalRow,
} from './v3Types';
import type {
  CompiledFinancialModelBundleV4,
  DevilsAdvocateReviewV5,
  DynamicResearchPlanV4,
  FundDnaMandateV4,
  InformationValuePlanV4,
  InvestabilityVerdictV4,
  MandateAlignmentReportV5,
  PipelineTelemetryV5,
  ResearchDepthBriefV5,
  ResearchExecutionResultV4,
  ResearchModeV4,
  RetrievedSourceItemV4,
  ThesisAssassinationReportV4,
  UniverseScoringReportV4,
  UserModelInputOverrideV4,
} from './v4Types';

export const THESIS_RECORD_TYPE = 'investment_thesis';

export const THESIS_PIPELINE_STEPS = [
  {
    stepIndex: 0,
    stepId: 'tr_plan',
    handlerKey: 'tr.plan_research',
    agentId: 'tr_thesis_architect',
    label: '1. Research Planner',
    detail: 'Classifying industry vertical, regulatory map, 23-category source routing & research mode budgets.',
  },
  {
    stepIndex: 1,
    stepId: 'tr_harvest',
    handlerKey: 'tr.harvest_industry_sources',
    agentId: 'tr_multi_source_scout',
    label: '2. Multi-Source Harvester',
    detail: 'Running bounded multi-source research loop with syndication deduplication & tech-only guards.',
  },
  {
    stepIndex: 2,
    stepId: 'tr_discover',
    handlerKey: 'tr.discover_startups',
    agentId: 'tr_multi_source_scout',
    label: '3. Startup Discovery',
    detail: 'Resolving real startup entities into living company_profiles with zero fabricated companies.',
  },
  {
    stepIndex: 3,
    stepId: 'tr_finance',
    handlerKey: 'tr.build_financial_models',
    agentId: 'tr_financial_lab',
    label: '4. Deterministic Financial Compiler',
    detail: 'Compiling evidenced inputs into TypeScript financial models while preserving unknown metrics explicitly.',
  },
  {
    stepIndex: 4,
    stepId: 'tr_score',
    handlerKey: 'tr.score_and_rank',
    agentId: 'tr_financial_lab',
    label: '5. Evidence Scoring & Robustness',
    detail: 'Running 5-axis evidence scoring, stealth protection, rank-overlap guards & seeded Monte Carlo.',
  },
  {
    stepIndex: 5,
    stepId: 'tr_redteam',
    handlerKey: 'tr.red_team_adversarial',
    agentId: 'tr_red_team_ic',
    label: '6. Independent Thesis Critic',
    detail: 'Executing Thesis Assassination downside stress tests, 24 red-team IC questions & VOI diligence plan.',
  },
  {
    stepIndex: 6,
    stepId: 'tr_synth',
    handlerKey: 'tr.synthesize_thesis',
    agentId: 'tr_thesis_architect',
    label: '7. IC Thesis Synthesis',
    detail: 'Synthesising 25-section IC thesis, Safe-Bucket triggers, Evidence Graph & Analyst IC Prep Pack.',
  },
] as const;

export type ThesisProgressEvent =
  | {
      type: 'start';
      runId: string;
      industry: string;
      geography: string;
      researchMode: ResearchModeV4;
      totalSteps: number;
      steps: Array<{ stepIndex: number; stepId: string; label: string; detail: string }>;
      timestamp: string;
    }
  | {
      type: 'step_started';
      runId: string;
      stepIndex: number;
      stepId: string;
      label: string;
      detail: string;
      timestamp: string;
    }
  | {
      type: 'step_completed';
      runId: string;
      stepIndex: number;
      stepId: string;
      label: string;
      summary: string;
      status: 'completed' | 'failed' | 'blocked' | 'skipped';
      durationMs: number;
      metrics: Record<string, string | number | boolean | null>;
      timestamp: string;
    }
  | {
      type: 'complete';
      thesis: ThesisDocument;
      runId: string;
      runState: string;
      timestamp: string;
    }
  | {
      type: 'error';
      error: string;
      runId?: string;
      timestamp: string;
    };

export interface GenerateThesisOptions {
  onProgress?: (event: ThesisProgressEvent) => void;
  deadlineAtMs?: number;
}

const RECENT_THESIS_CACHE_MAX = 20;
const RECENT_THESIS_CACHE_TTL_MS = 5 * 60_000;
const recentPersistedTheses = new Map<
  string,
  { thesis: ThesisDocument; savedAt: number; restrictedRoomId?: string }
>();

function cacheRecentPersistedThesis(
  orgId: string,
  thesis: ThesisDocument,
  restrictedRoomId?: string
): void {
  const now = Date.now();
  for (const [k, v] of recentPersistedTheses.entries()) {
    if (now - v.savedAt > RECENT_THESIS_CACHE_TTL_MS) {
      recentPersistedTheses.delete(k);
    }
  }
  const key = `${orgId}::${thesis.id}`;
  recentPersistedTheses.delete(key);
  recentPersistedTheses.set(key, { thesis: structuredClone(thesis), savedAt: now, restrictedRoomId });
  while (recentPersistedTheses.size > RECENT_THESIS_CACHE_MAX) {
    const oldestKey = recentPersistedTheses.keys().next().value;
    if (oldestKey === undefined) break;
    recentPersistedTheses.delete(oldestKey);
  }
}

function getRecentPersistedThesis(
  principal: RequestPrincipal,
  thesisId: string
): ThesisDocument | null {
  const key = `${principal.orgId}::${thesisId}`;
  const entry = recentPersistedTheses.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > RECENT_THESIS_CACHE_TTL_MS) {
    recentPersistedTheses.delete(key);
    return null;
  }
  if (entry.thesis.orgId !== principal.orgId) return null;
  if (
    entry.restrictedRoomId &&
    principal.role !== 'admin' &&
    principal.role !== 'partner' &&
    !principal.restrictedRoomIds.includes(entry.restrictedRoomId)
  ) {
    return null;
  }
  return structuredClone(entry.thesis);
}

function invalidateRecentPersistedThesis(orgId: string, thesisId: string): void {
  recentPersistedTheses.delete(`${orgId}::${thesisId}`);
}

export interface GenerateThesisInput {
  industry: string;
  subSector?: string;
  geography?: string;
  businessModelArchetype?: BusinessModelArchetype;
  currency?: CurrencyCode;
  researchMode?: ResearchModeV4;
  fundParameters?: Partial<FundParameters>;
  fundDna?: FundDnaMandateV4;
  fundDnaMandate?: FundDnaMandateV4;
  rubric?: InvestmentRubric;
  targetUrls?: string[];
  rssFeedUrls?: string[];
  seedCompaniesCsv?: string;
  seedCompaniesJson?: Array<Record<string, unknown>>;
  userAssumptions?: UserModelInputOverrideV4[];
  explicitScenarioAssumptions?: UserModelInputOverrideV4[];
  enableLivePublicDiscovery?: boolean;
  disableLiveNetwork?: boolean;
  primaryContextNotes?: string;
  disableLiveLlm?: boolean;
  seed?: number;
  onProgress?: (event: ThesisProgressEvent) => void;
}

/* -------------------------------------------------------------------------- */
/* Structural Sector Archetype Templates (Formulas & Qualitative Structure    */
/* ONLY — ZERO Hardcoded Factual Market Sizes, AOVs, CACs, or Margins!)       */
/* -------------------------------------------------------------------------- */

interface SectorStructuralTemplate {
  archetype: BusinessModelArchetype;
  frameworkName: string;
  frameworkGates: Array<{ code: string; label: string; revisedGate: string; basis: string }>;
  channelWaterfalls: ChannelWaterfallRow[];
  workingCapitalRows: WorkingCapitalRow[];
  channelDeepDiveTitle: string;
  channelDeepDiveRows: Array<{ question: string; answer: string; status: string }>;
  repeatMechanisms: Array<{ mechanism: string; findings: string; verdict: string }>;
  moatMatrix: Array<{ sourceOfAdvantage: string; copyTimeAndCost: string; defensibility: string; comment: string }>;
  exitComparables: ThesisDocument['exitComparables'];
  nonConsensusHeadline: string;
  nonConsensusBody: string;
}

export function detectBusinessModelArchetype(
  industry: string,
  subSector = '',
  explicit?: BusinessModelArchetype
): BusinessModelArchetype {
  if (explicit) return explicit;
  const text = `${industry} ${subSector}`.toLowerCase();
  if (/\b(saas|software|b2b|devtools|developer|cloud|api|agent|cybersecurity|erp|crm|infra|workflow|ai)\b/.test(text)) {
    return 'b2b_saas';
  }
  if (/\b(fintech|payments?|banking|lending|insurance|insurtech|wealth|credit|treasury)\b/.test(text)) {
    return 'fintech_infra';
  }
  if (/\b(health|clinic|pharma|biotech|diagnostic|medtech|hospital|telemedicine)\b/.test(text)) {
    return 'healthcare_bio';
  }
  if (/\b(marketplace|aggregator|classifieds|booking|logistics network|freight)\b/.test(text)) {
    return 'marketplace';
  }
  if (/\b(robotics|semiconductor|hardware|battery|ev|climate|solar|drone|manufacturing|deep tech)\b/.test(text)) {
    return 'deep_tech_hardware';
  }
  if (/\b(pet|jewel|diamond|gold|snack|beverage|food|nutrition|fmcg|beauty|skincare|personal care|d2c|consumer|apparel|coffee|tea|supplement|baby|wellness)\b/.test(text)) {
    return 'consumer_repeat_cpg';
  }
  return 'general_venture';
}

function buildSectorStructuralTemplate(params: {
  industry: string;
  subSector: string;
  geography: string;
  archetype: BusinessModelArchetype;
  plan: DynamicResearchPlanV4;
}): SectorStructuralTemplate {
  const { industry, archetype, plan } = params;
  const lowerInd = `${industry} ${params.subSector}`.toLowerCase();

  if (archetype === 'b2b_saas') {
    return {
      archetype,
      frameworkName: `S.C.A.L.E. Enterprise Gates (${industry})`,
      frameworkGates: [
        { code: 'S', label: 'System-of-Record Switching Cost', revisedGate: 'Embedded in daily operational workflow with high migration friction (verify gross logo churn in data room)', basis: 'Structural B2B software gate formula' },
        { code: 'C', label: 'Gross & Contribution Margin Floor', revisedGate: 'Software gross margin net of cloud/AI inference COGS clears Fund DNA floor (verify audited COGS)', basis: 'Evidence-to-Model Compiler gate' },
        { code: 'A', label: 'Blended CAC Payback', revisedGate: 'Verify fully loaded sales & marketing payback and >= 3.5x multi-year LTV:CAC on audited cohorts', basis: 'Deterministic unit-economics validation rule' },
        { code: 'L', label: 'Land & Expand (NRR)', revisedGate: 'Verify multi-seat or usage-metered expansion offsets logo churn (NRR audit required)', basis: 'Enterprise retention diagnostic' },
        { code: 'E', label: 'Capital Efficiency & Burn Multiple', revisedGate: 'Audit net new ARR per unit of net burn across last 4 quarters', basis: 'Fund DNA capital discipline' },
      ],
      channelWaterfalls: [
        { channel: 'Product-Led / Inbound Self-Serve', contributionBeforeMarketingPct: 0, costDetail: 'Formula: Net ACV - Cloud/Inference COGS - Payment/Billing - Onboarding Support (values unknown until audited).', paymentAndInventory: 'Upfront card/annual prepay (verify DSO)', customerDataOwner: 'Vendor owns', evidenceClass: 'U' },
        { channel: 'Mid-Market / Enterprise Direct', contributionBeforeMarketingPct: 0, costDetail: 'Formula: Net ACV - Cloud/Inference - Solutions Eng/CS (sales comp sits in CAC; values unknown until audited).', paymentAndInventory: 'Net-30 to Net-60 invoicing (verify contracts)', customerDataOwner: 'Vendor owns', evidenceClass: 'U' },
        { channel: 'Cloud Marketplaces & SI Partners', contributionBeforeMarketingPct: 0, costDetail: 'Formula: Net ACV - COGS - Partner/Marketplace take-rate (verify live fee schedules).', paymentAndInventory: 'Partner settlement terms (verify)', customerDataOwner: 'Shared', evidenceClass: 'U' },
      ],
      workingCapitalRows: [
        { channel: 'Self-Serve / Annual Prepay', inventoryDays: 0, receivablesDays: 0, payablesDays: 0, cashConversionCycleDays: 0 },
        { channel: 'Enterprise Direct (verify DSO)', inventoryDays: 0, receivablesDays: 0, payablesDays: 0, cashConversionCycleDays: 0 },
      ],
      channelDeepDiveTitle: `GTM & Inference-Margin Structure in ${industry}`,
      channelDeepDiveRows: [
        { question: 'Cloud / AI inference COGS compression', answer: 'Must audit hosting and model-inference COGS per account before applying SaaS exit multiples.', status: 'Unknown — verify audited P&L' },
        { question: 'Enterprise procurement & security cycle', answer: `Procurement gates (${plan.regulatoryMap.governingBodies.slice(0, 2).join(', ')}) dictate sales cycle length and CAC payback.`, status: 'Verify via customer interviews' },
        { question: 'Expansion vs logo churn balance', answer: 'Requires cohort-level NRR and gross churn CSV from company billing ledger.', status: 'Unknown — Item #1 data request' },
      ],
      repeatMechanisms: [
        { mechanism: 'Workflow system-of-record lock-in', findings: 'Evaluate daily user dependency and integration depth.', verdict: 'Verify via customer retention cohorts' },
        { mechanism: 'Usage-based / seat expansion', findings: 'Assess whether expansion is structural or one-time deployment.', verdict: 'Verify via cohort NRR' },
        { mechanism: 'Multi-module platform attach', findings: 'Check cross-sell attach rates across active enterprise logos.', verdict: 'Verify in diligence' },
      ],
      moatMatrix: [
        { sourceOfAdvantage: 'Proprietary workflow & outcome data loop', copyTimeAndCost: 'Multi-year customer deployment', defensibility: 'High if empirically proven', comment: 'Verify measurable accuracy/ROI compounding.' },
        { sourceOfAdvantage: 'Deep core-system integrations', copyTimeAndCost: '6–18 months engineering', defensibility: 'Medium to high', comment: 'Raises switching cost for regulated accounts.' },
        { sourceOfAdvantage: 'Thin LLM/UI feature wrapper', copyTimeAndCost: 'Weeks', defensibility: 'Low', comment: 'Vulnerable to incumbent bundling.' },
      ],
      exitComparables: [
        { transaction: `${industry} M&A & public peer benchmarks`, figure: 'Unknown — verify live peer EV/ARR multiples from audited filings or licensed PitchBook/Tracxn feeds', evidenceClass: 'Unknown until live comparables verified', adjustment: 'Never apply unadjusted peak-cycle multiples; anchor on Rule-of-40 profitable peers.', tag: 'U' },
      ],
      nonConsensusHeadline: `In ${industry}, durable venture outcomes accrue to audited system-of-record platforms with verified net retention, not thin feature wrappers`,
      nonConsensusBody: `Surface features are rapidly replicated by incumbents. Underwriting in ${industry} requires verified gross margins net of cloud/inference COGS, audited NRR, and disciplined entry pricing.`,
    };
  }

  const isPet = plan.vertical === 'pet_nutrition' || /\bpet\b/.test(lowerInd);
  const isJewellery = plan.vertical === 'jewellery_luxury' || /\bjewel/.test(lowerInd);
  const isBeverage = /\b(beverage|drink|coffee|tea|hydration|kombucha)\b/.test(lowerInd);
  const isSnack = /\b(snack|food|nutrition|protein|millet|health food)\b/.test(lowerInd);

  const frameworkName = isPet
    ? 'F.O.R.M. Pet Nutrition Gates'
    : isJewellery
      ? 'P.U.R.E. Jewellery & Trust Gates'
      : isBeverage
        ? 'P.O.U.R. Functional Beverage Gates'
        : isSnack
          ? 'B.I.T.E. Clean-Label Snack Gates'
          : `C.O.R.E. ${industry} Gates`;

  return {
    archetype,
    frameworkName,
    frameworkGates: [
      { code: 'G1', label: 'Product / Formulation Gross Margin Floor', revisedGate: 'Audited gross margin must clear Fund DNA floor after landed COGS, packaging, and wastage/certification', basis: 'Evidence-to-Model Compiler validation rule' },
      { code: 'G2', label: 'Habitual Full-Price Repeat Cadence', revisedGate: 'Audited 12m cohort repeat & blended CAC must clear >= 3.0x contribution LTV:CAC without perpetual couponing', basis: 'Deterministic unit-economics threshold' },
      { code: 'G3', label: 'Organic & Branded Demand Share', revisedGate: 'Verify organic/direct acquisition share and branded search pull vs paid performance ad dependency', basis: 'Separates real brand equity from paid-ad GMV' },
      { code: 'G4', label: 'Channel Contribution & Cash Cycle', revisedGate: 'Verify positive net contribution across direct, marketplace, quick-commerce, and retail channels plus working capital days', basis: 'Prevents unprofitable GMV & cash-conversion crunches' },
    ],
    channelWaterfalls: [
      { channel: 'Owned Direct / D2C', contributionBeforeMarketingPct: 0, costDetail: 'Formula: Net Realised Order Value - Landed COGS - Payment - Fulfilment - Returns (all values unknown until audited).', paymentAndInventory: 'Verify upfront/COD mix & inventory days', customerDataOwner: 'Brand owns', evidenceClass: 'U' },
      { channel: 'Marketplaces & Quick Commerce', contributionBeforeMarketingPct: 0, costDetail: 'Formula: Net Selling Price - Platform Commission - Ad Wallets - Fulfilment - RTV/Expiry (verify live channel P&L).', paymentAndInventory: 'Verify settlement cycle & RTV liability', customerDataOwner: 'Platform owns', evidenceClass: 'U' },
      { channel: 'Omnichannel / Specialty & Offline Retail', contributionBeforeMarketingPct: 0, costDetail: 'Formula: MRP - Retailer/Distributor Trade Margin Stack - Logistics - Listing Slabs (verify distributor contracts).', paymentAndInventory: 'Verify receivables days & working capital financing', customerDataOwner: 'Retailer / Shared', evidenceClass: 'U' },
    ],
    workingCapitalRows: [
      { channel: 'Owned Direct (verify balance sheet)', inventoryDays: 0, receivablesDays: 0, payablesDays: 0, cashConversionCycleDays: 0 },
      { channel: 'Marketplaces / Quick Commerce (verify)', inventoryDays: 0, receivablesDays: 0, payablesDays: 0, cashConversionCycleDays: 0 },
      { channel: 'Offline / Omnichannel Retail (verify)', inventoryDays: 0, receivablesDays: 0, payablesDays: 0, cashConversionCycleDays: 0 },
    ],
    channelDeepDiveTitle: `Channel Economics & Margin Structure in ${industry}`,
    channelDeepDiveRows: [
      { question: 'All-in channel take-rate & ad wallets', answer: 'Intermediary platforms charge commissions plus mandatory ad-wallet spend; verify exact brand invoice realisation.', status: 'Unknown — request channel P&L' },
      { question: 'Returns, spoilage, RTV or exchange liability', answer: `Verify actual return/RTV/exchange cost structure specific to ${industry} before underwriting contribution.`, status: 'Unknown — audit refund ledger' },
      { question: 'Working capital & inventory turns', answer: 'Offline/omnichannel expansion materially increases inventory and receivables days; verify cash conversion cycle.', status: 'Unknown — audit balance sheet' },
    ],
    repeatMechanisms: [
      { mechanism: 'Habitual replenishment / repeat lifecycle', findings: `Measure natural repurchase cadence in ${industry} without coupon subsidies.`, verdict: 'Verify via raw cohort order CSV' },
      { mechanism: 'Owned direct subscription / loyalty / upgrade loop', findings: 'Assess whether customers return directly rather than via paid retargeting.', verdict: 'Verify organic repeat share' },
      { mechanism: 'Multi-SKU basket expansion', findings: 'Check whether secondary SKUs lift net order value without inflating dead inventory.', verdict: 'Verify SKU velocity curve' },
    ],
    moatMatrix: [
      { sourceOfAdvantage: 'Proprietary formulation / design IP / trust heritage', copyTimeAndCost: 'Multi-year R&D & brand compounding', defensibility: 'High if repeat-verified', comment: 'Must prove buyers refuse cheaper incumbent substitutes.' },
      { sourceOfAdvantage: 'Generic contract-manufactured / white-label offering', copyTimeAndCost: 'Weeks; low barrier', defensibility: 'Low', comment: 'Quickly commoditized on marketplaces.' },
      { sourceOfAdvantage: 'Owned first-party customer relationship & organic demand', copyTimeAndCost: 'Years of consistent execution', defensibility: 'High when audited', comment: 'Measured by branded search share and direct repeat.' },
    ],
    exitComparables: [
      { transaction: `Strategic / M&A comparables in ${industry} (${params.geography})`, figure: 'Unknown — connect PitchBook/Tracxn or upload verified transaction comparables', evidenceClass: 'Unknown until comparable filings verified', adjustment: 'Apply conservative multiples anchored to profitable domestic peers rather than foreign peak comps.', tag: 'U' },
    ],
    nonConsensusHeadline: `In ${industry}, durable venture returns require empirically verified cohort repeat, healthy channel contribution, and disciplined entry pricing — never subsidized GMV`,
    nonConsensusBody: `Many emerging ${industry} challengers purchase top-line velocity through discounting and channel ad wallets that erase contribution margin. Underwriting conviction must wait for audited gross margins, verified organic share, and sustainable cash conversion.`,
  };
}

function buildUnknownPlaceholderMarketSizing(
  fp: FundParameters,
  industry: string,
  subSector: string,
  geography: string
): MarketSizingModel {
  const baseYear = new Date().getUTCFullYear();
  const input: MarketSizingInput = {
    currency: fp.currency,
    baseYear,
    horizonYear: baseYear + fp.horizonYears,
    baseMarketRetailValue: 0,
    baseMarketSourceNote: `UNKNOWN — no verified retail/category TAM extracted for ${industry} (${geography}). Supply researched figure or explicit user scenario assumption; zero hardcoded defaults inserted.`,
    targetBrandNetRevenue: fp.targetRevenueScale,
    segmentName: `${subSector || industry} addressable segment`,
    totalPopulationM: 0,
    populationUnitLabel: 'unknown — requires verified buyer/household population count',
    tiers: [],
    scenarios: [
      { label: 'Conservative', cagrPct: 0, segmentShareStartPct: 0, segmentShareEndPct: 0, addressableHouseholdsPct: 0, accessibleChannelsPct: 0, leaderSomSharePct: 0, brandNetRealisationPct: 50 },
      { label: 'Base', cagrPct: 0, segmentShareStartPct: 0, segmentShareEndPct: 0, addressableHouseholdsPct: 0, accessibleChannelsPct: 0, leaderSomSharePct: 0, brandNetRealisationPct: 50 },
      { label: 'Aggressive', cagrPct: 0, segmentShareStartPct: 0, segmentShareEndPct: 0, addressableHouseholdsPct: 0, accessibleChannelsPct: 0, leaderSomSharePct: 0, brandNetRealisationPct: 50 },
    ],
    comparatorNote: `Market sizing remains unpopulated until verified primary/secondary evidence or explicit user scenario assumptions are provided for ${industry}.`,
  };
  return computeMarketSizingModel(input);
}

function buildUnknownPlaceholderUnitEconomics(
  fp: FundParameters,
  industry: string,
  archetype: BusinessModelArchetype
): UnitEconomicsModel {
  const input: UnitEconomicsInput = {
    currencySymbol: fp.currencySymbol,
    unitName: archetype === 'b2b_saas' ? 'annual account' : 'order',
    netOrderValue: 0,
    grossMarginPct: 0,
    paymentFeePct: 0,
    fulfilmentPct: 0,
    returnsRtoPct: 0,
    platformFeePct: 0,
    paidCac: 0,
    organicSharePct: 0,
    ordersPerCustomer12m: 0,
    targetLtvCacRatio: archetype === 'b2b_saas' ? 3.5 : 3.0,
    assumptionDisclosure: `UNKNOWN — unit economics for ${industry} are NOT hardcoded. Provide researched/audited AOV/ACV, gross margin %, paid CAC, and 12m repeat orders (or explicit scenario assumptions) to compute deterministic waterfalls.`,
  };
  return computeUnitEconomicsModel(input);
}

function buildUnknownPlaceholderScalingModel(
  fp: FundParameters,
  industry: string
): ScalingModel {
  const zeros = Array.from({ length: Math.max(1, fp.horizonYears) }, () => 0);
  const blank = (label: 'Conservative' | 'Base' | 'Aggressive') => ({
    label,
    yearlyRevenue: [...zeros],
    yearEndOnlineRevenue: 0,
    yearEndQuickCommerceOrPartnerRevenue: 0,
    yearEndOfflineOrEnterpriseRevenue: 0,
    activeCustomersM: 0,
    ordersM: 0,
    onlineOrderValue: 0,
    activeSkusOrModules: 0,
    outletsOrAccounts: 0,
    revenuePerOutletLakhOrK: 0,
    ebitda: 0,
    ebitdaMarginPct: 0,
    peakCumulativeCashNeed: 0,
    retainedPct: 0,
    returningOrdersPerCustomer: 0,
  });
  return {
    horizonYears: fp.horizonYears,
    currencySymbol: fp.currencySymbol,
    unitLabel: fp.unitLabel,
    scenarios: [blank('Conservative'), blank('Base'), blank('Aggressive')],
    whatMustBeTrue: [
      { dimension: 'Empirical unit baseline', requirement: `Replace unknown ${industry} AOV/ACV, gross margin, and repeat inputs with audited company data before projecting multi-year revenue.` },
      { dimension: 'Channel contribution discipline', requirement: 'Verify positive post-commission channel contribution before scaling paid acquisition or offline working capital.' },
      { dimension: 'Capital & dilution discipline', requirement: 'Model institutional round dilution explicitly against Fund DNA check size and entry post-money cap.' },
    ],
    assumptionNote: `Scaling trajectories are intentionally left at 0 (UNKNOWN) until researched/user-supplied unit economics and market inputs are entered — zero fabricated scaling forecasts.`,
  };
}

function build24RedTeamQuestions(params: {
  industry: string;
  geography: string;
  plan: DynamicResearchPlanV4;
  compiledModel: CompiledFinancialModelBundleV4;
  assassination: ThesisAssassinationReportV4;
  somBase: number | null;
  targetRev: number;
  expectedMoic: number;
  entryPostMoney: number;
  sym: string;
  unit: string;
  independentSourceCount: number;
  companiesCount: number;
}): RedTeamQuestion[] {
  const {
    industry,
    geography,
    plan,
    compiledModel,
    assassination,
    somBase,
    targetRev,
    expectedMoic,
    entryPostMoney,
    sym,
    unit,
    independentSourceCount,
    companiesCount,
  } = params;
  const somLabel = somBase !== null && somBase > 0 ? `${sym}${somBase.toLocaleString()} ${unit}` : 'UNKNOWN (unverified)';
  const regShort = plan.regulatoryMap.title.split('(')[0].trim();

  const templates: Array<Omit<RedTeamQuestion, 'id' | 'number'>> = [
    { area: 'Market', question: `Is the ${industry} addressable SAM in ${geography} large enough to support a ${sym}${targetRev.toLocaleString()} ${unit} leader?`, strongestCounter: `Compiled base SOM is currently ${somLabel}; ${compiledModel.sectionReadiness.marketSizing.missingVariables.length} market sizing input(s) remain unverified.`, response: 'Zero hardcoded market sizes are assumed; underwriting waits for bottom-up buyer triangulation across 4 explicit denominators.', uncertainty: 'High', researchNeeded: `Primary buyer count & spend survey in ${industry}.` },
    { area: 'Market', question: 'Do secondary vendor reports inflate the category by mixing retail GMV with brand net revenue?', strongestCounter: 'Headline retail TAM routinely overstates brand net revenue pools by ~2x when trade margins are ignored.', response: 'Evidence-to-Model Compiler explicitly separates brand_net_realisation_pct from retail TAM.', uncertainty: 'Medium', researchNeeded: 'Reconcile segment definitions against statutory peer filings.' },
    { area: 'Market', question: `Will ${geography} category penetration in ${industry} actually inflect within our fund horizon?`, strongestCounter: 'Affordability ceilings and incumbent habits frequently stall projected S-curves.', response: 'Growth rate remains unknown/scenario-bounded until corroborated by >= 2 independent sources.', uncertainty: 'High', researchNeeded: 'Audit multi-year statutory revenue growth of public/private category peers.' },
    { area: 'Geography', question: `Can a ${geography}-led ${industry} leader scale profitably without premature international expansion?`, strongestCounter: 'Domestic ticket sizes may limit payback unless cross-border revenue subsidizes unit economics.', response: 'Evaluate domestic contribution standalone first; treat international expansion as explicit option value.', uncertainty: 'Medium', researchNeeded: 'Domestic vs international margin bridge from founders.' },
    { area: 'Willingness to pay', question: `Will ${industry} buyers pay a durable full-price premium over established incumbents?`, strongestCounter: 'Price-sensitive buyers churn rapidly once introductory discounts end.', response: 'Buyer spend and WTP remain tagged unknown_until_researched until primary pricing tests run.', uncertainty: 'High', researchNeeded: 'Van Westendorp / Conjoint willingness-to-pay survey.' },
    { area: 'Retention', question: `What is audited 12-month full-price repeat / NRR in ${industry}?`, strongestCounter: 'Headline repeat rates frequently include heavily discounted coupon reorders.', response: 'Full-price cohort repeat is #1 in our Information Value (VOI) diligence plan.', uncertainty: 'High', researchNeeded: 'Raw anonymized order/subscription cohort CSV.' },
    { area: 'Retention', question: 'Does initial trial mask sharp Month-3 cohort decay?', strongestCounter: 'Novelty trial collapses after first purchase in crowded categories.', response: 'Month-3 and Month-6 cohort curves are hard pre-term-sheet gates.', uncertainty: 'High', researchNeeded: 'Monthly cohort retention matrix.' },
    { area: 'Unit economics', question: `Why are ${compiledModel.sectionReadiness.unitEconomics.missingVariables.length} unit-economics inputs still unknown?`, strongestCounter: 'Investing without audited gross margin, fulfilment, and CAC invites catastrophic negative contribution.', response: 'Ascension V4 refuses to fabricate placeholder unit economics; all missing inputs stay explicitly unknown.', uncertainty: 'High', researchNeeded: 'Audited SKU/account-level contribution P&L.' },
    { area: 'Unit economics', question: 'Does discounting compress contribution faster than CAC savings compensate?', strongestCounter: 'Landed COGS stays fixed in currency units while discounts directly strip net profit.', response: 'Deterministic Financial Lab models Discount × CAC holding landed COGS fixed.', uncertainty: 'Medium', researchNeeded: 'Gross-to-net revenue bridge and promo spend log.' },
    { area: 'Unit economics', question: 'Can blended CAC survive paid performance ad inflation?', strongestCounter: 'Auction CPCs and platform ad wallets rise sharply as startups scale.', response: 'Downside assassination stress tests +40% CAC and flags unit-economics breaks automatically.', uncertainty: 'High', researchNeeded: 'Organic vs paid customer acquisition attribution split.' },
    { area: 'Distribution', question: 'Do marketplaces, quick commerce, or channel partners absorb the entire gross margin?', strongestCounter: 'Intermediary take-rates, ad wallets, and RTV chargebacks often wipe out positive gross margins.', response: 'Channel contribution is separated by channel and left unassumed until invoice settlements are audited.', uncertainty: 'Medium', researchNeeded: 'Channel-wise contribution P&L and debit-note audit.' },
    { area: 'Distribution', question: 'Does omnichannel / offline / enterprise expansion trigger a working-capital cash crunch?', strongestCounter: 'Receivables and inventory days expand sharply when scaling beyond direct upfront channels.', response: 'Cash conversion cycle is a mandatory pre-IC audit item.', uncertainty: 'Medium', researchNeeded: 'Distributor credit terms, inventory aging & DSO schedule.' },
    { area: 'Defensibility', question: `What prevents well-funded incumbents in ${industry} from cloning a breakout startup within 12 months?`, strongestCounter: 'Positioning, packaging, and thin UI layers are replicated rapidly.', response: 'Moat matrix demands verifiable organic share, proprietary formulation/IP, or switching costs.', uncertainty: 'Medium', researchNeeded: 'IP/patent search, branded search share, and incumbent overlap audit.' },
    { area: 'Regulatory', question: `Could ${regShort} tighten and compress startup margins or block distribution?`, strongestCounter: 'Enforcement notices, recalls, or licensing delays disproportionately damage early-stage entrants.', response: 'Regulatory compliance is modeled as an operating cost & risk vector, never a permanent moat.', uncertainty: 'Medium', researchNeeded: `Review ${plan.regulatoryMap.governingBodies.slice(0, 2).join(' / ')} enforcement records.` },
    { area: 'Competition', question: `How do incumbent leaders in ${industry} retaliate once a challenger gains visibility?`, strongestCounter: 'Incumbents slash prices, lock shelf/procurement access, or bundle competing products.', response: 'Requires structural wedge advantage where incumbents face legacy margin or channel conflict.', uncertainty: 'Medium', researchNeeded: 'Competitor price-pack and channel-conflict mapping.' },
    { area: 'Sourcing coverage', question: `Discovery yielded ${companiesCount} real candidate(s) and ${independentSourceCount} deduplicated independent source(s) — what private stealth companies are missed?`, strongestCounter: 'Public adapters under-sample offline/stealth companies when licensed registries are unconnected.', response: `Unconnected providers (${plan.sourcePlan.unconnectedLicensedProviders.map((u) => u.providerKey).slice(0, 4).join(', ') || 'none'}) are honestly disclosed; zero startups are fabricated.`, uncertainty: 'High', researchNeeded: 'Connect licensed databases or ingest curated operator referral lists.' },
    { area: 'Scoring bias', question: 'Does scoring unfairly penalize stealth startups or inflate developer-visible hype?', strongestCounter: 'Legacy keyword/GitHub-star heuristics mis-score non-tech brands and penalize sparse stealth teams.', response: 'Evidence Scoring 2.0 eliminates GitHub-star shortcuts, protects stealth Opportunity Quality, and flags rank overlap.', uncertainty: 'Medium', researchNeeded: 'Equalize primary data requests across all overlapping top candidates.' },
    { area: 'Founders', question: 'Have we independently verified founder-market fit and execution integrity?', strongestCounter: 'Public bios omit team friction and past operational failures.', response: 'FM remains strictly Unknown (U) until interviews and >= 4 back-channel references run.', uncertainty: 'High', researchNeeded: 'Structured founder diligence & off-list reference calls.' },
    { area: 'Valuation', question: `Does live market pricing match our ${sym}${entryPostMoney} ${unit} Fund DNA entry reference?`, strongestCounter: 'Hot rounds routinely clear 1.5x–2x above disciplined entry caps.', response: 'Assassination stress tests +40% entry valuation inflation to expose MOIC compression.', uncertainty: 'High', researchNeeded: 'Verify live round terms and fully diluted cap table.' },
    { area: 'Fund returns', question: `Does ${expectedMoic.toFixed(2)}x base weighted MOIC (stressed ${assassination.financialDownsideStress.stressedExpectedMoic ?? 'n/a'}x) clear our Fund DNA hurdle?`, strongestCounter: 'Downside multiple compression and dilution rapidly drag expected MOIC below institutional bars.', response: `Assassination verdict is currently "${assassination.investabilityVerdict}"; entry price cap is non-negotiable.`, uncertainty: 'High', researchNeeded: 'Confirm reserve ratio policy and hard valuation walk-away price.' },
    { area: 'Capital need', question: 'Can capital-intensive inventory or GTM cycles be financed without punitive down-rounds?', strongestCounter: 'Tight funding markets punish high burn multiples and slow cash cycles.', response: 'Require 18-month runway plan reconciled against unit contribution and working capital.', uncertainty: 'High', researchNeeded: 'Audit historical burn multiple and monthly cash flow statement.' },
    { area: 'Exit', question: `Who are verified strategic acquirers or IPO precedents in ${industry} (${geography})?`, strongestCounter: 'Thin local M&A depth traps minority seed investors in illiquid holdings.', response: 'Exit comparables remain tagged Unknown until verified domestic transaction records are attached.', uncertainty: 'High', researchNeeded: 'Compile verified sector M&A and secondary exit database.' },
    { area: 'Evidence quality', question: 'How many independent corroborated sources back this thesis vs syndicated press reprints?', strongestCounter: 'Syndicated press releases create false consensus if counted multiple times.', response: `Press-release syndication deduplicator guarantees ${independentSourceCount} independent source(s); every claim carries a 9-tier epistemic class.`, uncertainty: 'High', researchNeeded: 'Execute prioritized Information Value (VOI) diligence plan.' },
    { area: 'Walk-away verdict', question: `Under what exact conditions does ThesisRadar conclude DO NOT INVEST ('not_investable')?`, strongestCounter: 'Confirmation bias causes analysts to rationalize broken economics.', response: `Assassination Engine verdict: "${assassination.investabilityVerdict}" (${assassination.doNotInvest ? 'DO NOT INVEST TRIGGERED' : 'conditional on closing fatal falsification gates'}).`, uncertainty: 'Low', researchNeeded: 'Lock explicit falsification gates before partner outreach.' },
  ];

  return templates.map((t, i) => ({
    id: `rt_${String(i + 1).padStart(2, '0')}`,
    number: i + 1,
    ...t,
  }));
}

function epistemicToLegacyTag(cls: string): EvidenceTag {
  switch (cls) {
    case 'independently_verified_fact':
    case 'primary_source_statement':
      return 'V';
    case 'company_reported_information':
    case 'founder_reported_information':
      return 'F';
    case 'secondary_estimate':
      return 'S';
    case 'analytical_inference':
      return 'I';
    case 'user_provided_assumption':
    case 'hypothetical_scenario':
      return 'A';
    default:
      return 'U';
  }
}

/* -------------------------------------------------------------------------- */
/* Real Executable Control Plane Step Handlers (tr.*) — Ascension V4          */
/* -------------------------------------------------------------------------- */

let handlersRegistered = false;

function buildStepPrincipal(ctx: StepExecutionContext): RequestPrincipal {
  return {
    authenticated: true,
    authMode: 'session-cookie',
    userId: ctx.run.createdBy,
    email: ctx.run.createdBy,
    displayName: ctx.run.createdBy,
    orgId: ctx.run.orgId,
    orgName: ctx.run.orgId,
    orgSlug: ctx.run.orgId,
    role: 'analyst',
    restrictedRoomIds: ctx.run.restrictedRoomId ? [ctx.run.restrictedRoomId] : [],
    availableOrgs: [],
  };
}

interface GatewayUsageSnapshotLike {
  llmCallsCount?: number;
  totalCalls?: number;
  llmFallbackCount?: number;
  fallbackCount?: number;
  promptTokens?: number;
  completionTokens?: number;
  estimatedCostUsd?: number;
  gatewayMode?: 'openrouter_google_only' | 'deterministic_local';
  modelsUsed?: string[];
}

interface TelemetryBaselineSnapshot {
  startedAtMs: number;
  cacheHits: number;
  cacheMisses: number;
  deduplicated: number;
  gatewayCalls: number;
  gatewayFallbacks: number;
  gatewayPromptTokens: number;
  gatewayCompletionTokens: number;
  gatewayCostUsd: number;
}

function readGatewayUsageSnapshotSafely(): GatewayUsageSnapshotLike | null {
  const fn = (modelGateway as { getGatewayUsageSnapshot?: () => unknown }).getGatewayUsageSnapshot;
  if (typeof fn !== 'function') return null;
  try {
    const raw = fn();
    if (raw && typeof raw === 'object') {
      return raw as GatewayUsageSnapshotLike;
    }
  } catch {
    // Non-fatal telemetry guard
  }
  return null;
}

function captureTelemetryBaseline(): TelemetryBaselineSnapshot {
  let cacheHits = 0;
  let cacheMisses = 0;
  let deduplicated = 0;
  try {
    const stats = getPerfCacheStats();
    cacheHits = stats.hits;
    cacheMisses = stats.misses;
    deduplicated = stats.deduplicated;
  } catch {
    // Non-fatal cache telemetry guard
  }

  const gw = readGatewayUsageSnapshotSafely();
  return {
    startedAtMs: Date.now(),
    cacheHits,
    cacheMisses,
    deduplicated,
    gatewayCalls: Number(gw?.llmCallsCount ?? gw?.totalCalls ?? 0) || 0,
    gatewayFallbacks: Number(gw?.llmFallbackCount ?? gw?.fallbackCount ?? 0) || 0,
    gatewayPromptTokens: Number(gw?.promptTokens ?? 0) || 0,
    gatewayCompletionTokens: Number(gw?.completionTokens ?? 0) || 0,
    gatewayCostUsd: Number(gw?.estimatedCostUsd ?? 0) || 0,
  };
}

function resolveFundParametersWithMandate(
  input: GenerateThesisInput,
  targetGeography: string,
  activeFundDna: FundDnaMandateV4 | null
): { currency: CurrencyCode; fundParameters: FundParameters } {
  const dna = activeFundDna?.parameters;
  const dnaCurrency: CurrencyCode | undefined = dna
    ? dna.currency === 'INR'
      ? 'INR_CR'
      : 'USD_M'
    : undefined;

  const currency: CurrencyCode =
    input.currency ??
    input.fundParameters?.currency ??
    dnaCurrency ??
    input.rubric?.fundParameters.currency ??
    (/\bindia\b/i.test(targetGeography) ? 'INR_CR' : 'USD_M');

  const dnaCheckSize =
    dna && (dna.targetCheckMin > 0 || dna.targetCheckMax > 0)
      ? dna.targetCheckMin > 0 && dna.targetCheckMax > 0
        ? Number(((dna.targetCheckMin + dna.targetCheckMax) / 2).toFixed(2))
        : dna.targetCheckMax || dna.targetCheckMin
      : undefined;

  // Preserve the fund's own geographic mandate instead of overwriting it with targetGeography
  const fundGeoFocus =
    input.fundParameters?.geographyFocus ??
    (dna?.geographyFocus?.length ? dna.geographyFocus.join(', ') : undefined) ??
    input.rubric?.fundParameters.geographyFocus ??
    targetGeography;

  const dnaOverrides: Partial<FundParameters> = dna
    ? {
        fundName: dna.fundName || activeFundDna?.name,
        fundSize: dna.fundSize,
        checkSize: dnaCheckSize,
        entryPostMoney: dna.entryValuationCap > 0 ? dna.entryValuationCap : undefined,
        horizonYears: dna.fundHorizonYears > 0 ? dna.fundHorizonYears : undefined,
        stageFocus: dna.stageFocus.length > 0 ? dna.stageFocus.join(' / ') : undefined,
        geographyFocus: dna.geographyFocus.length > 0 ? dna.geographyFocus.join(', ') : undefined,
      }
    : {};

  const fundParameters = createDefaultFundParameters({
    ...(input.rubric?.fundParameters ?? {}),
    ...dnaOverrides,
    ...(input.fundParameters ?? {}),
    currency,
    geographyFocus: fundGeoFocus,
  });

  return { currency, fundParameters };
}

function withHardTimeout<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  if (timeoutMs <= 0) {
    promise.catch(() => {});
    return Promise.resolve(fallback);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(fallback);
      }
    }, timeoutMs);
    if (timer && typeof (timer as { unref?: () => void }).unref === 'function') {
      (timer as { unref: () => void }).unref();
    }
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    );
  }).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

interface LiveSynthesisUsageAccumulator {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  modelsUsed: Set<string>;
}

function collectPipelineTelemetryV5(params: {
  ctx: StepExecutionContext;
  synthStartPerfMs: number;
  disableLiveLlm: boolean;
  baseline?: TelemetryBaselineSnapshot;
  liveSynthesisUsage?: LiveSynthesisUsageAccumulator;
}): PipelineTelemetryV5 {
  const { ctx, synthStartPerfMs, disableLiveLlm, baseline, liveSynthesisUsage } = params;
  const stepDurationsMs: Record<string, number> = {};
  let stepsPromptTokens = 0;
  let stepsCompletionTokens = 0;
  let stepsCostUsd = 0;
  const modelsSet = new Set<string>();

  for (const s of ctx.run.steps) {
    if (s.stepId === ctx.step.stepId) continue;
    stepDurationsMs[s.stepId] = Math.max(0, Math.round(s.durationMs || 0));
    if (typeof s.telemetry?.tokensInput === 'number') stepsPromptTokens += s.telemetry.tokensInput;
    if (typeof s.telemetry?.tokensOutput === 'number') stepsCompletionTokens += s.telemetry.tokensOutput;
    if (typeof s.telemetry?.costUsd === 'number') stepsCostUsd += s.telemetry.costUsd;
    if (typeof s.telemetry?.modelUsed === 'string' && s.telemetry.modelUsed.trim()) {
      modelsSet.add(s.telemetry.modelUsed.trim());
    }
  }

  const synthDurationMs = Math.max(1, Math.round(performance.now() - synthStartPerfMs));
  stepDurationsMs[ctx.step.stepId] = synthDurationMs;

  const sumStepMs = Object.values(stepDurationsMs).reduce((acc, d) => acc + d, 0);
  const wallElapsedMs = baseline
    ? Math.max(1, Math.round(Date.now() - baseline.startedAtMs))
    : Math.max(1, Math.round(Date.now() - Date.parse(ctx.run.createdAt)));
  const totalElapsedMs = Math.max(1, sumStepMs, wallElapsedMs);

  const planStep = ctx.run.steps.find((s) => s.stepId === 'tr_plan');
  const firstInsightRaw =
    planStep?.completedAt && baseline
      ? Math.round(Date.parse(planStep.completedAt) - baseline.startedAtMs)
      : stepDurationsMs['tr_plan'] ?? 1;
  const timeToFirstInsightMs = Math.max(1, Math.min(totalElapsedMs, firstInsightRaw > 0 ? firstInsightRaw : 1));

  let cacheHits = 0;
  let cacheMisses = 0;
  let deduplicatedRequests = 0;
  try {
    const current = getPerfCacheStats();
    cacheHits = Math.max(0, current.hits - (baseline?.cacheHits ?? 0));
    cacheMisses = Math.max(0, current.misses - (baseline?.cacheMisses ?? 0));
    deduplicatedRequests = Math.max(0, current.deduplicated - (baseline?.deduplicated ?? 0));
  } catch {
    // Non-fatal cache telemetry guard
  }

  const gw = readGatewayUsageSnapshotSafely();
  const liveDirectCalls = liveSynthesisUsage?.calls ?? 0;
  const llmCallsCount =
    Math.max(
      0,
      (Number(gw?.llmCallsCount ?? gw?.totalCalls ?? 0) || 0) - (baseline?.gatewayCalls ?? 0)
    ) + liveDirectCalls;
  const llmFallbackCount = Math.max(
    0,
    (Number(gw?.llmFallbackCount ?? gw?.fallbackCount ?? 0) || 0) - (baseline?.gatewayFallbacks ?? 0)
  );
  const gwPromptDelta = Math.max(
    0,
    (Number(gw?.promptTokens ?? 0) || 0) - (baseline?.gatewayPromptTokens ?? 0)
  );
  const gwCompletionDelta = Math.max(
    0,
    (Number(gw?.completionTokens ?? 0) || 0) - (baseline?.gatewayCompletionTokens ?? 0)
  );
  const gwCostDelta = Math.max(
    0,
    (Number(gw?.estimatedCostUsd ?? 0) || 0) - (baseline?.gatewayCostUsd ?? 0)
  );

  if (Array.isArray(gw?.modelsUsed)) {
    for (const m of gw.modelsUsed) {
      if (typeof m === 'string' && m.trim()) modelsSet.add(m.trim());
    }
  }
  if (liveSynthesisUsage) {
    for (const m of liveSynthesisUsage.modelsUsed) {
      if (m.trim()) modelsSet.add(m.trim());
    }
  }
  const modelsUsed = modelsSet.size > 0 ? [...modelsSet] : ['deterministic-local-v5'];

  const gatewayMode: PipelineTelemetryV5['gatewayMode'] =
    !disableLiveLlm && isGeminiDirectConfigured()
      ? 'gemini_direct_primary'
      : gw?.gatewayMode === 'openrouter_google_only' ||
          liveDirectCalls > 0 ||
          (!disableLiveLlm && isOpenRouterConfigured())
        ? 'openrouter_google_only'
        : 'deterministic_local';

  return {
    totalElapsedMs,
    timeToFirstInsightMs,
    stepDurationsMs,
    cacheHits,
    cacheMisses,
    deduplicatedRequests,
    llmCallsCount,
    llmFallbackCount,
    promptTokens: Math.max(stepsPromptTokens, gwPromptDelta) + (liveSynthesisUsage?.promptTokens ?? 0),
    completionTokens:
      Math.max(stepsCompletionTokens, gwCompletionDelta) + (liveSynthesisUsage?.completionTokens ?? 0),
    estimatedCostUsd: Number(Math.max(stepsCostUsd, gwCostDelta).toFixed(6)),
    gatewayMode,
    modelsUsed,
  };
}

async function handlePlanResearch(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const telemetryBaseline = captureTelemetryBaseline();
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const industry = (input.industry || ctx.run.objective || 'General Venture').trim();
  const subSector = (input.subSector || '').trim();
  const geography = (input.geography || input.rubric?.fundParameters.geographyFocus || 'India').trim();
  const researchMode = normalizeResearchModeV4(input.researchMode);
  const archetype = detectBusinessModelArchetype(industry, subSector, input.businessModelArchetype);

  let activeFundDna: FundDnaMandateV4 | null = input.fundDnaMandate ?? input.fundDna ?? null;
  if (!activeFundDna) {
    try {
      activeFundDna = await getActiveFundDnaMandate(buildStepPrincipal(ctx));
    } catch {
      activeFundDna = null;
    }
  }

  const { currency, fundParameters: fp } = resolveFundParametersWithMandate(
    input,
    geography,
    activeFundDna
  );

  const v4Plan = buildDynamicResearchPlan({
    industry,
    subSector,
    geography,
    researchMode,
    fundDna: activeFundDna ?? undefined,
    archetypeHint: input.businessModelArchetype,
  });

  const allQueries = [
    ...v4Plan.queriesByPhase.discoveryQueries,
    ...v4Plan.queriesByPhase.financialMetricQueries,
    ...v4Plan.queriesByPhase.counterEvidenceQueries,
  ];

  return {
    status: 'completed',
    summary: `Planned ${researchMode} (${v4Plan.vertical}) research strategy for "${industry}" (${geography}, ${currency}) under ${fp.fundName}: ${v4Plan.sourcePlan.primaryCategories.length + v4Plan.sourcePlan.secondaryCategories.length} categories, ${v4Plan.researchQuestions.length} research questions, GitHub/HN=${v4Plan.sourcePlan.isTechVertical ? 'permitted (tech vertical)' : 'BLOCKED (non-tech guard)'}.`,
    output: {
      industry,
      subSector,
      geography,
      archetype,
      currency,
      researchMode,
      fundParameters: fp,
      activeFundDna,
      telemetryBaseline,
      v4Plan,
      searchQueries: allQueries,
      targetUrls: input.targetUrls ?? [],
    },
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleHarvestIndustrySources(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const industry = String(planOut.industry || input.industry || 'Technology');
  const geography = String(planOut.geography || input.geography || 'Global');
  const currency: 'INR' | 'USD' = planOut.currency === 'INR_CR' ? 'INR' : 'USD';
  const enableLive =
    input.enableLivePublicDiscovery !== false && input.disableLiveNetwork !== true;
  const targetUrls = Array.isArray(input.targetUrls)
    ? input.targetUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];
  const rssFeedUrls = Array.isArray(input.rssFeedUrls)
    ? input.rssFeedUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];

  const primaryQuery =
    v4Plan.queriesByPhase.discoveryQueries[0] || `${industry} ${geography}`;
  const runExtraExa =
    enableLive &&
    Boolean(process.env.EXA_API_KEY?.trim()) &&
    v4Plan.researchMode !== 'ic_grade' &&
    v4Plan.researchMode !== 'quick_scan';
  const firecrawlUrls =
    enableLive && Boolean(process.env.FIRECRAWL_API_KEY?.trim())
      ? targetUrls.slice(0, 2)
      : [];

  const [baseExecution, extraExaSettled, firecrawlSettled] = await Promise.all([
    executeResearchLoopV4({
      plan: v4Plan,
      principal: buildStepPrincipal(ctx),
      enableLiveNetwork: enableLive,
      targetUrls,
      rssFeedUrls,
      primaryContextNotes: input.primaryContextNotes,
      currency,
    }),
    runExtraExa
      ? Promise.allSettled([
          withHardTimeout(
            queryLicensedProviderIfConfigured('exa', primaryQuery, {
              limit: 4,
              timeoutMs: 3_500,
            }),
            3_500,
            {
              items: [],
              status: 'degraded' as const,
              note: 'Exa search timed out after 3500ms.',
            }
          ),
        ])
      : Promise.resolve(null),
    firecrawlUrls.length > 0
      ? Promise.allSettled(
          firecrawlUrls.map((u) =>
            withHardTimeout(
              scrapeUrlWithFirecrawl(u, { timeoutMs: 3_500 }),
              3_500,
              {
                ok: false,
                status: 'error' as const,
                sourceUrl: u,
                notice: 'Firecrawl scrape timed out after 3500ms.',
              }
            )
          )
        )
      : Promise.resolve(null),
  ]);

  let execution = baseExecution;
  const extraLiveSources: RetrievedSourceItemV4[] = [];
  const extraLogs: ResearchExecutionResultV4['adapterLogs'] = [];

  if (extraExaSettled && extraExaSettled[0]) {
    const res = extraExaSettled[0];
    if (res.status === 'fulfilled') {
      extraLiveSources.push(...res.value.items);
      extraLogs.push({
        adapter: 'exa_search',
        category: 'market_research_reports',
        status: res.value.status,
        itemsCount: res.value.items.length,
        note: res.value.note,
      });
    } else {
      extraLogs.push({
        adapter: 'exa_search',
        category: 'market_research_reports',
        status: 'degraded',
        itemsCount: 0,
        note: `Exa error: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
      });
    }
  }

  if (firecrawlSettled && firecrawlUrls.length > 0) {
    const now = new Date().toISOString();
    for (let i = 0; i < firecrawlSettled.length; i += 1) {
      const targetUrl = firecrawlUrls[i];
      const res = firecrawlSettled[i];
      if (res.status === 'fulfilled' && res.value.ok) {
        const scraped = res.value;
        const host = (() => {
          try {
            return new URL(scraped.sourceUrl).hostname.replace(/^www\./, '');
          } catch {
            return 'Firecrawl Source';
          }
        })();
        const contentHash = crypto
          .createHash('sha256')
          .update(`firecrawl|${scraped.sourceUrl}|${(scraped.excerpt || '').slice(0, 200)}`)
          .digest('hex')
          .slice(0, 24);
        extraLiveSources.push({
          id: `src_fc_${contentHash.slice(0, 10)}`,
          category: 'company_websites_catalogues',
          adapterKey: 'firecrawl',
          title: scraped.title || host,
          url: scraped.sourceUrl,
          publisher: host,
          publishedDate: now.slice(0, 10),
          retrievedAt: now,
          excerpt: (scraped.excerpt || scraped.markdown || host).slice(0, 1200),
          epistemicClass: 'company_reported_information',
          verificationStatus: 'self_reported_unverified',
          reliabilityScore: 76,
          contentHash,
          metadata: { markdownCharCount: scraped.markdown?.length ?? 0 },
        });
        extraLogs.push({
          adapter: `firecrawl:${targetUrl}`,
          category: 'company_websites_catalogues',
          status: 'ok',
          itemsCount: 1,
          note: scraped.notice || `Firecrawl scraped ${host}.`,
        });
      } else if (res.status === 'fulfilled') {
        extraLogs.push({
          adapter: `firecrawl:${targetUrl}`,
          category: 'company_websites_catalogues',
          status:
            res.value.status === 'blocked_ssrf'
              ? 'blocked_ssrf'
              : res.value.status === 'unconnected'
                ? 'unconnected'
                : 'degraded',
          itemsCount: 0,
          note: res.value.notice || `Firecrawl returned ${res.value.status}.`,
        });
      }
    }
  }

  if (extraLiveSources.length > 0 || extraLogs.length > 0) {
    const rawMergedDedup = deduplicateSyndicatedSources([
      ...baseExecution.deduplication.allItemsTagged,
      ...extraLiveSources,
    ]);
    const scoredMerged = scoreAndFilterSourcesV5(rawMergedDedup.canonicalItems, {
      industry: v4Plan.industry,
      subSector: v4Plan.subSector,
      geography: v4Plan.geography,
      vertical: v4Plan.vertical,
    });
    const mergedDedup = {
      ...rawMergedDedup,
      canonicalItems: scoredMerged.rankedItems,
      independentSourceCount: scoredMerged.rankedItems.length,
    };
    const mergedObservations = extractObservationsFromSources(
      mergedDedup.canonicalItems,
      currency,
      v4Plan.geography
    );
    execution = {
      ...baseExecution,
      adapterLogs: [...baseExecution.adapterLogs, ...extraLogs],
      deduplication: mergedDedup,
      independentSourceCount: mergedDedup.independentSourceCount,
      observations: mergedObservations,
    };
  }

  const evidenceItems: EvidenceRegisterItem[] = [];
  const recordedIds: string[] = [];

  const canonicalItems = execution.deduplication.canonicalItems;
  const evPayloads = canonicalItems.map((item) => {
    const legacyClass: 'verified_fact' | 'reported_claim' | 'user_provided' | 'secondary_estimate' =
      item.epistemicClass === 'independently_verified_fact' ||
      item.epistemicClass === 'primary_source_statement'
        ? 'verified_fact'
        : item.epistemicClass === 'company_reported_information' ||
            item.epistemicClass === 'founder_reported_information'
          ? 'reported_claim'
          : item.epistemicClass === 'user_provided_assumption'
            ? 'user_provided'
            : 'secondary_estimate';
    return {
      claim: `${item.title}: ${item.excerpt}`.slice(0, 420),
      classification: legacyClass,
      sourceUrl: item.url,
      documentRef: item.publisher,
      excerpt: item.excerpt.slice(0, 500),
      sourceType: (item.category === 'developer_code_ecosystems'
        ? 'github_api'
        : item.category === 'tech_launch_communities'
          ? 'hn_api'
          : item.category === 'primary_fieldwork_uploads'
            ? 'user_input'
            : 'live_web') as 'github_api' | 'hn_api' | 'user_input' | 'live_web',
      sourceReliability: item.reliabilityScore,
      extractionMethod: item.adapterKey,
    };
  });

  let savedEvRecords: Array<{ id: string; claim: string }> | null = null;
  try {
    savedEvRecords = ctx.recordEvidenceBatch
      ? await ctx.recordEvidenceBatch(evPayloads)
      : await Promise.all(evPayloads.map((p) => ctx.recordEvidence(p)));
  } catch {
    // Non-fatal safeguard: if secondary evidence_ledger persistence hiccups,
    // construct honest in-memory EvidenceRegisterItem[] so Step 2 never aborts thesis creation.
    savedEvRecords = null;
  }

  for (let i = 0; i < canonicalItems.length; i += 1) {
    const item = canonicalItems[i];
    const ev = savedEvRecords?.[i];
    const evId = ev?.id || `ev_mem_${item.id}`;
    const evClaim =
      ev?.claim || evPayloads[i]?.claim || `${item.title}: ${item.excerpt}`.slice(0, 420);
    if (ev?.id) {
      recordedIds.push(ev.id);
    }
    evidenceItems.push({
      id: evId,
      claim: evClaim,
      tag: epistemicToLegacyTag(item.epistemicClass),
      source: item.publisher,
      period: item.publishedDate.slice(0, 10),
      url: item.url,
      reliability: item.reliabilityScore,
      freshnessTier: item.freshnessTier,
      topicalRelevanceScore: item.topicalRelevanceScore,
      geoAlignmentScore: item.geoAlignmentScore,
      claimRelationship:
        item.metadata?.claimRelationship === 'global_comparator'
          ? 'global_comparator'
          : 'supports',
    });
  }

  const sourceLogs = execution.adapterLogs.map((l) => ({
    source: `${l.adapter} (${l.category})`,
    status: l.status,
    items: l.itemsCount,
    note: l.note,
  }));

  return {
    status: 'completed',
    summary: `Research Engine 2.0 (${v4Plan.researchMode}): ${execution.iterationsRun} iteration(s), ${execution.independentSourceCount} independent source(s) (${execution.deduplication.collapsedDuplicateCount} syndicated duplicate(s) collapsed), ${execution.observations.length} numeric observation(s) for "${industry}" (${geography}).`,
    output: {
      v4Execution: execution,
      evidenceItems,
      recordedEvidenceIds: recordedIds,
      sourceLogs,
    },
    evidenceIds: recordedIds,
    claimsProduced: Math.max(1, evidenceItems.length),
    claimsSupported: evidenceItems.length,
    toolCallsExecuted: Math.max(1, execution.adapterLogs.length),
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleDiscoverStartups(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const industry = String(planOut.industry || input.industry || 'Technology');
  const geography = String(planOut.geography || input.geography || 'Global');
  const enableLive =
    input.enableLivePublicDiscovery !== false && input.disableLiveNetwork !== true;
  const fp = (planOut.fundParameters as FundParameters) || createDefaultFundParameters();
  const activeFundDna =
    (planOut.activeFundDna as FundDnaMandateV4 | null | undefined) ??
    input.fundDnaMandate ??
    input.fundDna ??
    null;
  const rubric: InvestmentRubric = input.rubric
    ? { ...input.rubric, criteria: normalizeRubricCriteria(input.rubric.criteria), fundParameters: fp }
    : createDefaultRubric({
        orgId: ctx.run.orgId,
        name: activeFundDna ? `${activeFundDna.name} Rubric` : `${industry} Investment Rubric`,
        fundParameters: fp,
        criteria: activeFundDna?.weightedCriteria,
        mandatoryGates: activeFundDna?.mandatoryGates,
        softPreferences: activeFundDna?.softPreferences,
        exclusions: activeFundDna?.exclusions,
        exploratoryHypotheses: activeFundDna?.exploratoryHypotheses,
      });

  const maxDiscoveryMs =
    v4Plan.researchMode === 'quick_scan'
      ? 3_000
      : v4Plan.researchMode === 'ic_grade'
        ? 5_000
        : 4_200;

  let profiles: CompanyIntelligenceProfileV4[] = [];
  let permittedAdaptersUsed: string[] = [];
  let coverageDisclosure = '';

  try {
    const discovery = await discoverStartupsV4(buildStepPrincipal(ctx), {
      industry,
      subSector: String(planOut.subSector || ''),
      geography,
      rubric,
      fundDna: activeFundDna ?? undefined,
      enableLivePublicDiscovery: enableLive,
      maxDiscoveryMs,
      seedCompaniesCsv: input.seedCompaniesCsv,
      seedCompaniesJson: input.seedCompaniesJson,
      targetCompanyUrls: input.targetUrls,
    });
    profiles = discovery.profiles;
    permittedAdaptersUsed = discovery.permittedAdaptersUsed;
    coverageDisclosure = discovery.coverageDisclosure;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    profiles = [];
    permittedAdaptersUsed = [];
    coverageDisclosure = `Startup discovery encountered an external/storage error (${errMsg}) and returned 0 profiles for "${industry}" (${geography}). ZERO fabricated startups were invented.`;
  }

  const watchlist = profiles
    .filter((p) => p.watchlistStatus === 'reconsideration_watchlist' || p.reconsiderationTriggers.length > 0)
    .map((p) => ({
      companyName: p.companyName,
      cutReason: p.watchlistStatus,
      bringBackTrigger:
        p.reconsiderationTriggers[0]?.threshold ||
        'Verify audited net revenue, gross margin, and 12m cohort repeat.',
    }));

  return {
    status: 'completed',
    summary: `Startup Discovery 2.0: resolved ${profiles.length} real company profile(s) (ZERO fabricated startups). Tech adapters: ${v4Plan.sourcePlan.isTechVertical ? 'used (software vertical)' : 'blocked (non-tech guard)'}.`,
    output: {
      rawSignalCount: profiles.reduce((s, p) => s + p.evidenceSources.length, 0),
      profiles,
      reconsiderationWatchlist: watchlist,
      coverageDisclosure,
      unconnectedLicensedSources: v4Plan.sourcePlan.unconnectedLicensedProviders,
      techAdaptersUsed: v4Plan.sourcePlan.isTechVertical,
      permittedAdaptersUsed,
      industry,
      geography,
    },
    claimsProduced: Math.max(1, profiles.length),
    claimsSupported: profiles.length,
    toolCallsExecuted: Math.max(1, permittedAdaptersUsed.length),
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleBuildFinancialModels(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const harvestOut = ctx.dependencyOutputs['tr_harvest'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(planOut.industry || 'General Sector');
  const subSector = String(planOut.subSector || '');
  const geography = String(planOut.geography || 'Global');
  const archetype = (planOut.archetype as BusinessModelArchetype) || 'general_venture';
  const fp = (planOut.fundParameters as FundParameters) || createDefaultFundParameters();
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const v4Execution = harvestOut.v4Execution as ResearchExecutionResultV4 | undefined;

  const structuralTemplate = buildSectorStructuralTemplate({
    industry,
    subSector,
    geography,
    archetype,
    plan: v4Plan,
  });

  // Compile strictly from researched evidence + explicit user/scenario assumptions (ZERO hardcoded market sizes/unit economics!)
  const compiled = compileEvidenceToModel({
    geography,
    archetype,
    fundParameters: fp,
    observations: v4Execution?.observations ?? [],
    userAssumptions: input.userAssumptions ?? [],
    explicitScenarioAssumptions: input.explicitScenarioAssumptions ?? [],
  });

  // Persist compiled financial observations into normalized financial_observations table (non-fatal safeguard)
  try {
    await persistCompiledModel(buildStepPrincipal(ctx), ctx.run.id, compiled.bundle);
  } catch {
    // Secondary table hiccup must never abort Step 4 financial modeling
  }

  // Use compiled deterministic models when computable; otherwise honest explicit-unknown zeroed models
  const marketSizing: MarketSizingModel =
    compiled.marketSizingModel ??
    buildUnknownPlaceholderMarketSizing(fp, industry, subSector, geography);
  const unitEconomics: UnitEconomicsModel =
    compiled.unitEconomicsModel ??
    buildUnknownPlaceholderUnitEconomics(fp, industry, archetype);
  const ventureReturns: VentureReturnModel = compiled.ventureReturnsModel;
  const scalingModel: ScalingModel = buildUnknownPlaceholderScalingModel(fp, industry);

  const somText = compiled.marketSizingModel
    ? `${fp.currencySymbol}${compiled.marketSizingModel.scenarios[1].somBrandNetRevenue} ${fp.unitLabel}`
    : 'UNKNOWN (missing verified market inputs)';
  const cmText = compiled.unitEconomicsModel
    ? `${compiled.unitEconomicsModel.contributionMarginPct}%`
    : 'UNKNOWN (missing verified unit economics)';

  return {
    status: 'completed',
    summary: `Evidence-to-Model Compiler (${industry}): Base SOM ${somText}, CM ${cmText}, Expected MOIC ${ventureReturns.expectedMoic.toFixed(2)}x. Unknown variables: ${compiled.bundle.unknownVariables.length} (ZERO hardcoded factual defaults).`,
    output: {
      structuralTemplate,
      compiledModel: compiled.bundle,
      marketSizingModelCompiled: compiled.marketSizingModel,
      unitEconomicsModelCompiled: compiled.unitEconomicsModel,
      marketSizing,
      unitEconomics,
      ventureReturns,
      scalingModel,
    },
    claimsProduced: Math.max(1, compiled.bundle.inputs.length),
    claimsSupported: compiled.bundle.inputs.filter((i) => i.assumptionStatus !== 'unknown').length,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleScoreAndRank(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const discOut = ctx.dependencyOutputs['tr_discover'] ?? {};
  const finOut = ctx.dependencyOutputs['tr_finance'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(planOut.industry || 'General Sector');
  const fp = (planOut.fundParameters as FundParameters) || createDefaultFundParameters();
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const activeFundDna =
    (planOut.activeFundDna as FundDnaMandateV4 | null | undefined) ??
    input.fundDnaMandate ??
    input.fundDna ??
    null;

  const rubric: InvestmentRubric = input.rubric
    ? { ...input.rubric, criteria: normalizeRubricCriteria(input.rubric.criteria), fundParameters: fp }
    : createDefaultRubric({
        orgId: ctx.run.orgId,
        name: activeFundDna ? `${activeFundDna.name} Rubric` : `${industry} Investment Rubric`,
        fundParameters: fp,
        criteria: activeFundDna?.weightedCriteria,
        mandatoryGates: activeFundDna?.mandatoryGates,
        softPreferences: activeFundDna?.softPreferences,
        exclusions: activeFundDna?.exclusions,
        exploratoryHypotheses: activeFundDna?.exploratoryHypotheses,
      });

  const profiles = (discOut.profiles as CompanyIntelligenceProfileV4[] | undefined) ?? [];
  const subjects = profiles.map((p) => buildScoringSubjectFromProfile(p, industry));

  // Evidence-Based Investment Scoring 2.0 (ZERO GitHub-star or keyword shortcuts!)
  const v4Scoring = evaluateCompanyUniverseV4({
    subjects,
    rubric,
    fundDna: activeFundDna ?? undefined,
  });

  // Persist rankings into startup_rankings table (non-fatal safeguard)
  try {
    await persistStartupRankingsV4(buildStepPrincipal(ctx), ctx.run.id, v4Scoring);
  } catch {
    // Secondary table hiccup must never abort Step 5 scoring
  }

  // Map cleanly to backward-compatible ScoredCompanyRecord[] for V3 views/exports/tests
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const companies: ScoredCompanyRecord[] = v4Scoring.rankedCompanies
    .map((sc) => {
      const subject = subjectMap.get(sc.companyId);
      const profile = profileMap.get(sc.companyId);
      if (!subject) return null;
      return mapV4ScoreToLegacyCompanyRecord(
        subject,
        sc,
        (profile?.evidenceSources ?? []).map((e) => e.url).filter(Boolean)
      );
    })
    .filter((c): c is ScoredCompanyRecord => c !== null);

  const robustnessLab = runRobustnessLaboratory({
    companies,
    baseCriteria: rubric.criteria,
    unitEconomics: finOut.unitEconomics as ThesisDocument['unitEconomics'],
    ventureReturns: finOut.ventureReturns as ThesisDocument['ventureReturns'],
    marketSizing: finOut.marketSizing as ThesisDocument['marketSizing'],
    seed: input.seed ?? 20261202,
    iterations: RESEARCH_MODE_BUDGETS_V4[v4Plan.researchMode].monteCarloIterations,
  });

  return {
    status: 'completed',
    summary: `Evidence Scoring 2.0: scored ${companies.length} real company(ies) across 5 independent axes (zero GitHub-star/keyword shortcuts), ${v4Scoring.stealthProtectedCount} stealth-protected, ${v4Scoring.rankOverlapGuards.length} statistically overlapping pair(s), ${robustnessLab.iterations} Monte Carlo runs.`,
    output: {
      rubric,
      v4Scoring,
      companies,
      robustnessLab,
    },
    claimsProduced: Math.max(1, companies.length),
    claimsSupported: companies.length,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleRedTeamAdversarial(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const harvestOut = ctx.dependencyOutputs['tr_harvest'] ?? {};
  const finOut = ctx.dependencyOutputs['tr_finance'] ?? {};
  const scoreOut = ctx.dependencyOutputs['tr_score'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(planOut.industry || 'General Sector');
  const geography = String(planOut.geography || 'Global');
  const archetype = (planOut.archetype as BusinessModelArchetype) || 'general_venture';
  const fp = (planOut.fundParameters as FundParameters) || createDefaultFundParameters();
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const v4Execution = harvestOut.v4Execution as ResearchExecutionResultV4 | undefined;
  const compiledModel = finOut.compiledModel as CompiledFinancialModelBundleV4;
  const msCompiled = (finOut.marketSizingModelCompiled as MarketSizingModel | null | undefined) ?? null;
  const ueCompiled = (finOut.unitEconomicsModelCompiled as UnitEconomicsModel | null | undefined) ?? null;
  const v4Scoring = scoreOut.v4Scoring as UniverseScoringReportV4 | undefined;
  const rubric = scoreOut.rubric as InvestmentRubric | undefined;
  const companies = (scoreOut.companies as ScoredCompanyRecord[] | undefined) ?? [];
  const vr = finOut.ventureReturns as VentureReturnModel;

  let activeFundDna: FundDnaMandateV4 | null =
    (planOut.activeFundDna as FundDnaMandateV4 | null | undefined) ??
    input.fundDnaMandate ??
    input.fundDna ??
    null;
  if (!activeFundDna) {
    try {
      activeFundDna = await getActiveFundDnaMandate(buildStepPrincipal(ctx));
    } catch {
      activeFundDna = null;
    }
  }

  // 1. Evaluate Quantitative VC Fund Mandate Alignment (6 weighted dimensions + hard veto guard)
  const mandateAlignment = evaluateMandateAlignmentV5({
    industry,
    geography,
    vertical: v4Plan.vertical,
    archetype,
    fundParameters: fp,
    fundDnaMandate: activeFundDna,
    rubric: rubric ?? input.rubric ?? null,
    unitEconomics: ueCompiled,
    ventureReturns: vr,
    companies,
  });

  // 2. Run full Thesis Assassination Engine (explicitly able to conclude 'not_investable' / DO NOT INVEST!)
  const remainingMs = ctx.deadlineAtMs ? ctx.deadlineAtMs - Date.now() : 30_000;
  const redTeamModeCapMs =
    v4Plan.researchMode === 'quick_scan'
      ? 0
      : v4Plan.researchMode === 'ic_grade'
        ? 4_000
        : 3_500;
  const redTeamLlmTimeoutMs =
    redTeamModeCapMs > 0 && remainingMs > 18_000
      ? Math.min(redTeamModeCapMs, remainingMs - 14_000)
      : 0;
  const rawAssassination = await runThesisAssassination({
    industry,
    geography,
    researchMode: v4Plan.researchMode,
    researchPlan: v4Plan,
    compiledModel,
    marketSizing: msCompiled,
    unitEconomics: ueCompiled,
    ventureReturns: vr,
    fundParameters: fp,
    retrievedSources: v4Execution?.deduplication.canonicalItems ?? [],
    enableLiveCounterSearch:
      input.enableLivePublicDiscovery !== false &&
      input.disableLiveNetwork !== true &&
      v4Plan.modeBudget.runCounterEvidenceSearch,
    disableLiveLlm: input.disableLiveLlm,
    llmTimeoutMs: redTeamLlmTimeoutMs,
    principal: buildStepPrincipal(ctx),
    entityScopeId: ctx.run.id,
  });

  // 3. Compute Value-of-Information (VOI) Prioritization Plan (always guaranteed populated & non-empty)
  let infoValue = computeInformationValuePlan({
    industry,
    geography,
    researchPlan: v4Plan,
    compiledModel,
    scoringReport: v4Scoring,
    assassinationReport: rawAssassination,
  });
  if (infoValue.prioritizedQuestions.length === 0) {
    infoValue = computeInformationValuePlan({ industry, geography });
  }

  // 4. Execute Mandatory 7-Point Devil's Advocate Review BEFORE finalizing investabilityVerdict!
  const devilsAdvocate = buildDevilsAdvocateReviewV5({
    industry,
    geography,
    researchMode: v4Plan.researchMode,
    researchPlan: v4Plan,
    compiledModel,
    marketSizing: msCompiled,
    unitEconomics: ueCompiled,
    ventureReturns: vr,
    fundParameters: fp,
    retrievedSources: v4Execution?.deduplication.canonicalItems ?? [],
    assassination: rawAssassination,
    voiPlan: infoValue,
    companies,
    mandateAlignment,
  });

  // 5. Apply Mandate Alignment & Devil's Advocate Verdict Gate BEFORE finalizing investabilityVerdict
  const { effectiveVerdict, effectiveAssassination } = applyMandateAndDevilsAdvocateVerdictGate({
    assassination: rawAssassination,
    mandateAlignment,
    devilsAdvocate,
  });

  const somBase = compiledModel.deterministicOutputs.marketSizingSummary.baseLeaderSomNetRevenue;

  const questions = build24RedTeamQuestions({
    industry,
    geography,
    plan: v4Plan,
    compiledModel,
    assassination: effectiveAssassination,
    somBase,
    targetRev: fp.targetRevenueScale,
    expectedMoic: vr.expectedMoic,
    entryPostMoney: vr.input.entryPostMoney,
    sym: fp.currencySymbol,
    unit: fp.unitLabel,
    independentSourceCount: v4Execution?.independentSourceCount ?? 0,
    companiesCount: companies.length,
  });

  const convictionDowngrades = [
    `Investability Verdict: ${effectiveVerdict.toUpperCase()}${effectiveAssassination.doNotInvest ? ' (DO NOT INVEST)' : ''} — ${effectiveAssassination.verdictRationale}`,
    `Fund Mandate Fit (${mandateAlignment.fundName}): ${mandateAlignment.overallFitScore}/100 (${mandateAlignment.alignmentVerdict.replace(/_/g, ' ')}) -> ${mandateAlignment.recommendedAction}`,
    ...(mandateAlignment.verdictOverrideReason
      ? [`MANDATE VERDICT OVERRIDE: ${mandateAlignment.verdictOverrideReason}`]
      : []),
    `Devil's Advocate 7-Point Review: Skepticism ${devilsAdvocate.overallSkepticismScore}/100 (${devilsAdvocate.verdictImpact.replace(/_/g, ' ')}) — ${devilsAdvocate.executiveBearSummary}`,
    `Conviction Shift: ${effectiveAssassination.priorConviction} -> ${effectiveAssassination.revisedConviction}`,
    ...effectiveAssassination.fatalFlaws.map((f) => `FATAL FLAW: ${f}`),
    ...effectiveAssassination.challenges
      .filter((c) => c.severity === 'fatal' || c.severity === 'severe')
      .slice(0, 4)
      .map((c) => `[${c.severity.toUpperCase()} · ${c.pillar}] ${c.strongestCounterargument}`),
  ];

  return {
    status: 'completed',
    summary: `Assassination & Devil's Advocate (${v4Plan.researchMode}): verdict="${effectiveVerdict}", mandateFit=${mandateAlignment.overallFitScore}/100 (${mandateAlignment.alignmentVerdict}), skepticism=${devilsAdvocate.overallSkepticismScore}/100, ${effectiveAssassination.challenges.length} pillar challenge(s), ${infoValue.prioritizedQuestions.length} VOI-prioritized diligence question(s).`,
    output: {
      v4Assassination: effectiveAssassination,
      v4InformationValue: infoValue,
      v5MandateAlignment: mandateAlignment,
      v5DevilsAdvocate: devilsAdvocate,
      effectiveInvestabilityVerdict: effectiveVerdict,
      questions,
      convictionDowngrades,
      llmAdversarialNote: effectiveAssassination.llmCounterAnalysis,
    },
    claimsProduced: questions.length + effectiveAssassination.challenges.length + devilsAdvocate.sevenPointChallenge.length,
    claimsSupported: Math.max(1, v4Execution?.independentSourceCount ?? 0),
    toolCallsExecuted: Math.max(1, effectiveAssassination.iterationsRun),
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

function buildMemoForCompany(
  comp: ScoredCompanyRecord,
  rank: number,
  industry: string,
  fp: FundParameters,
  v4InfoValue?: InformationValuePlanV4
): DeepInvestmentMemo {
  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;
  const topFounderQ = v4InfoValue?.founderQuestions[0];

  return {
    companyId: comp.id,
    companyName: comp.companyName,
    subtitle: `${comp.subCategory} — Diligence Priority #${rank}`,
    priorityRank: rank,
    verdictBadge:
      comp.knownWeightPct >= 60
        ? 'Proceed to Diligence (Verify Financials & Repeat)'
        : 'Proceed to Initial Data Request (Sparse Public Evidence)',
    lines: [
      { item: 'Recommendation', content: `Proceed to structured founder diligence & data request. Centre score ${comp.centreScore} (range ${comp.minScore}–${comp.maxScore}, ${comp.knownWeightPct}% known).`, tag: 'I' },
      { item: 'Category & Stage', content: `${industry} / ${comp.subCategory} · ${comp.stage} · ${comp.geography}.`, tag: 'S' },
      { item: 'Public / Supplied Signal', content: comp.revenueSummary, tag: comp.evidenceTags[0] ?? 'S' },
      { item: 'Website / Repository', content: [comp.websiteUrl, comp.githubRepo ? `github.com/${comp.githubRepo}` : ''].filter(Boolean).join(' · ') || 'Not publicly indexed', tag: comp.websiteUrl || comp.githubRepo ? 'V' : 'U' },
      { item: 'Funding & Valuation', content: `${comp.fundingSummary} Arithmetic reference: ${sym}${fp.checkSize} ${unit} buys ${((fp.checkSize / fp.entryPostMoney) * 100).toFixed(1)}% at ${sym}${fp.entryPostMoney} ${unit} post.`, tag: 'U' },
      { item: 'Gross Margin, CAC & Repeat', content: 'Not audited in public records — mandatory Item #1 on founder data request.', tag: 'U' },
      { item: 'Top VOI Diligence Question', content: topFounderQ || comp.knownUnknowns.join('; '), tag: 'U' },
    ],
    investmentConditions: [
      `Verify audited / bank-reconciled net revenue and gross margin consistent with ${industry} gates.`,
      'Confirm 12-month cohort repeat / NRR and blended CAC payback within Fund DNA mandate.',
      `Confirm entry valuation aligned with ${sym}${fp.checkSize} ${unit} check and Fund DNA MOIC hurdle.`,
    ],
    rejectionTriggers: [
      'Net revenue materially below reported GMV/claims or gross margin below category floor.',
      'Retention / repeat cohort falls below deterministic break-even threshold.',
      'Entry valuation compresses expected weighted MOIC below fund hurdle.',
    ],
  };
}

async function handleSynthesizeThesis(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const synthStartPerfMs = performance.now();
  const planOut = ctx.dependencyOutputs['tr_plan'] ?? {};
  const harvestOut = ctx.dependencyOutputs['tr_harvest'] ?? {};
  const discOut = ctx.dependencyOutputs['tr_discover'] ?? {};
  const finOut = ctx.dependencyOutputs['tr_finance'] ?? {};
  const scoreOut = ctx.dependencyOutputs['tr_score'] ?? {};
  const redOut = ctx.dependencyOutputs['tr_redteam'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(planOut.industry || 'General Sector');
  const subSector = String(planOut.subSector || industry);
  const geography = String(planOut.geography || 'Global');
  const archetype = (planOut.archetype as BusinessModelArchetype) || 'general_venture';
  const fp = (planOut.fundParameters as FundParameters) || createDefaultFundParameters();
  const activeFundDna =
    (planOut.activeFundDna as FundDnaMandateV4 | null | undefined) ??
    input.fundDnaMandate ??
    input.fundDna ??
    null;
  const telemetryBaseline = planOut.telemetryBaseline as TelemetryBaselineSnapshot | undefined;
  const v4Plan = planOut.v4Plan as DynamicResearchPlanV4;
  const v4Execution = harvestOut.v4Execution as ResearchExecutionResultV4;
  const compiledModel = finOut.compiledModel as CompiledFinancialModelBundleV4;
  const structuralTemplate = finOut.structuralTemplate as SectorStructuralTemplate;
  const msCompiled = (finOut.marketSizingModelCompiled as MarketSizingModel | null | undefined) ?? null;
  const ueCompiled = (finOut.unitEconomicsModelCompiled as UnitEconomicsModel | null | undefined) ?? null;
  const marketSizing = finOut.marketSizing as MarketSizingModel;
  const unitEconomics = finOut.unitEconomics as UnitEconomicsModel;
  let ventureReturns = finOut.ventureReturns as VentureReturnModel;
  const scalingModel = finOut.scalingModel as ScalingModel;
  const rubric = scoreOut.rubric as InvestmentRubric;
  const v4Scoring = scoreOut.v4Scoring as UniverseScoringReportV4;
  const companies = (scoreOut.companies as ScoredCompanyRecord[] | undefined) ?? [];
  const robustnessLab = scoreOut.robustnessLab as ThesisDocument['robustnessLab'];
  const harvestedEvidence = (harvestOut.evidenceItems as EvidenceRegisterItem[] | undefined) ?? [];
  const sourceLogs = (harvestOut.sourceLogs as Array<{ source: string; status: string; items: number; note: string }> | undefined) ?? [];
  const rawV4Assassination = redOut.v4Assassination as ThesisAssassinationReportV4;
  let v4InformationValue = redOut.v4InformationValue as InformationValuePlanV4;
  if (!v4InformationValue || v4InformationValue.prioritizedQuestions.length === 0) {
    v4InformationValue = computeInformationValuePlan({
      industry,
      geography,
      researchPlan: v4Plan,
      compiledModel,
      scoringReport: v4Scoring,
      assassinationReport: rawV4Assassination,
    });
  }
  const v5MandateAlignment: MandateAlignmentReportV5 =
    (redOut.v5MandateAlignment as MandateAlignmentReportV5 | undefined) ??
    evaluateMandateAlignmentV5({
      industry,
      geography,
      vertical: v4Plan.vertical,
      archetype,
      fundParameters: fp,
      fundDnaMandate: activeFundDna,
      rubric,
      unitEconomics: ueCompiled,
      ventureReturns,
      companies,
    });
  let v5DevilsAdvocate: DevilsAdvocateReviewV5 =
    (redOut.v5DevilsAdvocate as DevilsAdvocateReviewV5 | undefined) ??
    buildDevilsAdvocateReviewV5({
      industry,
      geography,
      researchMode: v4Plan.researchMode,
      researchPlan: v4Plan,
      compiledModel,
      marketSizing: msCompiled,
      unitEconomics: ueCompiled,
      ventureReturns,
      fundParameters: fp,
      retrievedSources: v4Execution?.deduplication.canonicalItems ?? [],
      assassination: rawV4Assassination,
      voiPlan: v4InformationValue,
      companies,
      mandateAlignment: v5MandateAlignment,
    });
  const verdictGate = applyMandateAndDevilsAdvocateVerdictGate({
    assassination: rawV4Assassination,
    mandateAlignment: v5MandateAlignment,
    devilsAdvocate: v5DevilsAdvocate,
  });
  const effectiveInvestabilityVerdict: InvestabilityVerdictV4 =
    (redOut.effectiveInvestabilityVerdict as InvestabilityVerdictV4 | undefined) ??
    verdictGate.effectiveVerdict;
  const v4Assassination: ThesisAssassinationReportV4 =
    redOut.effectiveInvestabilityVerdict ? rawV4Assassination : verdictGate.effectiveAssassination;
  const questions = (redOut.questions as RedTeamQuestion[] | undefined) ?? [];
  let convictionDowngrades = [...((redOut.convictionDowngrades as string[] | undefined) ?? [])];
  const llmAdversarialNote = typeof redOut.llmAdversarialNote === 'string' ? redOut.llmAdversarialNote : undefined;
  const watchlist = (discOut.reconsiderationWatchlist as Array<{ companyName: string; cutReason: string; bringBackTrigger: string }> | undefined) ?? [];

  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;
  const baseScen = marketSizing.scenarios[1];
  const hasCompiledMarket = compiledModel.sectionReadiness.marketSizing.computable;
  const hasCompiledUe = compiledModel.sectionReadiness.unitEconomics.computable;
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const slugBase = industry
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const thesisId = `th_${slugBase || 'sector'}_${crypto.randomBytes(4).toString('hex')}`;

  // Combine real harvested evidence + typed Evidence-to-Model Compiler inputs
  const evidenceRegister: EvidenceRegisterItem[] = [
    ...harvestedEvidence,
    ...compiledModel.inputs.map((inp, idx) => ({
      id: `EV-CMP-${String(idx + 1).padStart(2, '0')}`,
      claim: `${inp.label}: ${
        inp.numericValue !== null
          ? `${inp.numericValue} ${inp.unit}`
          : 'UNKNOWN (not hardcoded)'
      } [${inp.assumptionStatus} · ${inp.epistemicClass}]`,
      tag: epistemicToLegacyTag(inp.epistemicClass),
      source: inp.source,
      period: inp.period,
      url: inp.sourceUrl,
      reliability: inp.confidence,
    })),
    {
      id: 'EV-UNK-PRIM',
      claim: `Primary buyer willingness-to-pay, brand-level audited repeat/NRR, blended CAC, and cap-table terms in ${industry}`,
      tag: 'U',
      source: 'Not yet collected — prioritized in VOI Diligence Plan',
      period: 'n/a',
    },
  ];

  const investmentMemos: DeepInvestmentMemo[] = companies
    .slice(0, 2)
    .map((c, idx) => buildMemoForCompany(c, idx + 1, industry, fp, v4InformationValue));

  const somDisplay = hasCompiledMarket
    ? `${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}`
    : 'UNKNOWN (supply verified TAM or scenario assumption)';
  const cmDisplay = hasCompiledUe
    ? `${unitEconomics.contributionMarginPct}% (${sym}${unitEconomics.contributionBeforeMarketing.toFixed(0)}/${unitEconomics.input.unitName})`
    : 'UNKNOWN (no hardcoded unit economics)';
  const samShareDisplay = hasCompiledMarket
    ? `${baseScen.shareSamLikeForLikePct}% (Base LFL)`
    : 'UNKNOWN';

  const totalPlannedCategories =
    v4Plan.sourcePlan.primaryCategories.length + v4Plan.sourcePlan.secondaryCategories.length;
  const fatalChallengesCount = v4Assassination.challenges.filter((c) => c.severity === 'fatal').length;
  const severeChallengesCount = v4Assassination.challenges.filter((c) => c.severity === 'severe').length;

  // Build industry-adaptive Value Chain Profit-Pool breakdown from v4Plan.industryBoundaries.valueChainLayers
  // (ZERO hardcoded factual market sizes or invented margin percentages!)
  const valueChainLayers = v4Plan.industryBoundaries.valueChainLayers ?? [];
  const valueAccrualTable: ThesisDocument['centralThesis']['valueAccrualTable'] = [
    ...valueChainLayers.map((layer, idx) => {
      const isUpstream = idx === 0;
      const isFinalLayer = idx === valueChainLayers.length - 1 && valueChainLayers.length > 1;
      return {
        layer,
        whoCapturesValue: isUpstream
          ? `Upstream supply / infrastructure layer in ${industry}: typically low pricing leverage unless IP-protected or supply-constrained; verify gross margin capture in filings.`
          : isFinalLayer
            ? `Distribution / channel & customer-access layer in ${industry}: captures platform take-rate, ad wallets, or trade margin stack unless brands build owned direct demand.`
            : `Core differentiated ${industry} product/platform layer: primary venture profit pool ONLY when audited gross margin and organic repeat/retention clear Fund DNA thresholds.`,
        evidenceAndClass: isUpstream || isFinalLayer
          ? 'Value-chain structural inference (verify exact margin split in primary diligence)'
          : hasCompiledUe
            ? 'Evidence-to-Model Compiler + value-chain profit-pool audit'
            : 'Structural profit-pool blueprint (unit margins unknown until audited)',
        tag: (isUpstream || isFinalLayer ? 'I' : hasCompiledUe ? 'I' : 'U') as EvidenceTag,
      };
    }),
    ...(valueChainLayers.length === 0
      ? [
          {
            layer: `Upstream commodity / contract supply (${industry})`,
            whoCapturesValue: 'Thin operating margins; value leaks to owners of IP, trust, and direct buyer demand.',
            evidenceAndClass: 'Structural profit-pool inference',
            tag: 'I' as EvidenceTag,
          },
          {
            layer: `Differentiated high-retention ${industry} category leaders`,
            whoCapturesValue: 'Captures durable profit pool ONLY if audited gross margin and organic repeat clear Fund DNA floors.',
            evidenceAndClass: hasCompiledUe ? 'Evidence-to-Model Compiler' : 'Unknown until audited',
            tag: (hasCompiledUe ? 'I' : 'U') as EvidenceTag,
          },
          {
            layer: `Distribution intermediaries & channel platforms (${geography})`,
            whoCapturesValue: 'Captures take-rate + ad wallets unless owned direct distribution scales.',
            evidenceAndClass: 'Channel waterfall template (values unknown until audited)',
            tag: 'U' as EvidenceTag,
          },
        ]
      : []),
  ];

  // Explicit Go / No-Go Investment Gates & Kill Conditions (zero hardcoded sector facts; Fund DNA anchored)
  const goNoGoFrameworkGates: ThesisDocument['sectorFramework']['gates'] = [
    ...structuralTemplate.frameworkGates,
    {
      code: 'GO-REG',
      label: `Regulatory & Compliance Gate (${v4Plan.regulatoryMap.governingBodies.slice(0, 2).join(' / ') || geography})`,
      revisedGate: `GO only with verified compliance across ${v4Plan.regulatoryMap.complianceRequirements[0] || 'mandatory statutory certifications'}; NO-GO on unresolved enforcement, recall, or licensing blocks.`,
      basis: `Regulatory map: ${v4Plan.regulatoryMap.title}`,
    },
    {
      code: 'GO-VAL',
      label: 'Entry Valuation & Fund Return Kill Gate',
      revisedGate: `GO only if entry post-money supports Fund DNA MOIC hurdle on ${sym}${fp.checkSize} ${unit} cheque (reference ${sym}${fp.entryPostMoney} ${unit} post; current weighted MOIC ${ventureReturns.expectedMoic.toFixed(2)}x); NO-GO if live round pricing compresses downside MOIC below hurdle.`,
      basis: 'Deterministic 6-outcome Venture Return & Assassination stress engine',
    },
  ];

  const explicitKillConditions = Array.from(
    new Set([
      ...(v5MandateAlignment.verdictOverrideReason
        ? [`MANDATE GATE OVERRIDE: ${v5MandateAlignment.verdictOverrideReason}`]
        : []),
      ...v4Assassination.falsificationConditions,
      `NO-GO KILL CONDITION (Unit Economics): Audited gross margin or post-channel contribution in ${industry} fails Fund DNA floor after accounting for all intermediary take-rates, ad wallets, and returns/churn.`,
      `NO-GO KILL CONDITION (Retention / Repeat): Audited 12-month full-price cohort repeat / NRR falls below sustainable LTV:CAC threshold without perpetual discounting.`,
      `NO-GO KILL CONDITION (Regulatory & Entry Price): Material adverse action from ${v4Plan.regulatoryMap.governingBodies[0] || 'governing regulator'} OR entry valuation exceeds disciplined ${sym}${fp.entryPostMoney} ${unit} return-adjusted ceiling.`,
    ])
  );

  // Explicit Safe-Bucket borderline eliminations — NEVER silently drop filtered/borderline/sparse companies,
  // while keeping [] when 0 real companies exist (ZERO fabricated companies!)
  const safeBucketMap = new Map<string, { companyName: string; cutAt: string; bringBackTrigger: string }>();
  for (const w of watchlist) {
    safeBucketMap.set(w.companyName.toLowerCase(), {
      companyName: w.companyName,
      cutAt: `Safe Bucket (${w.cutReason.replace(/_/g, ' ')})`,
      bringBackTrigger: w.bringBackTrigger,
    });
  }
  for (let idx = 0; idx < companies.length; idx++) {
    const c = companies[idx];
    const key = c.companyName.toLowerCase();
    if (safeBucketMap.has(key)) continue;
    const isBorderlineStatus =
      c.funnelStatus === 'safe_bucket' ||
      c.funnelStatus === 'eliminated_l1' ||
      c.funnelStatus === 'eliminated_l2' ||
      c.funnelStatus === 'eliminated_scope' ||
      c.funnelStatus === 'insufficient_data' ||
      c.funnelStatus === 'quality_benchmark';
    const isOutsideTop2 = idx >= 2;
    const isSparseBorderline = c.sparseDataProtected && companies.length > 1;
    if (isBorderlineStatus || isOutsideTop2 || isSparseBorderline) {
      safeBucketMap.set(key, {
        companyName: c.companyName,
        cutAt:
          c.eliminationStage ||
          (isBorderlineStatus
            ? `Safe Bucket (${c.funnelStatus.replace(/_/g, ' ')})`
            : isOutsideTop2
              ? `Diligence Priority Cut (Rank #${idx + 1} · Centre ${c.centreScore}, ${c.knownWeightPct}% known)`
              : `Sparse-Evidence Safe Bucket (${c.knownWeightPct}% known)`),
        bringBackTrigger:
          c.bringBackTrigger ||
          `Re-enter diligence priority upon audited ${industry} net revenue, verified gross margin clearing Fund DNA floor, and 12m cohort repeat/NRR (${c.knownUnknowns[0] || 'data-room financials'}).`,
      });
    }
  }
  const safeBucket = [...safeBucketMap.values()].slice(0, 8);

  // Structured Regulatory & Compliance Environment narrative
  const regulatoryEnvironmentDetail = [
    `Governing Bodies (${geography}): ${v4Plan.regulatoryMap.governingBodies.join('; ') || 'Sector-specific statutory authorities'}.`,
    `Compliance Requirements: ${v4Plan.regulatoryMap.complianceRequirements.join('; ')}.`,
    `Moat vs Cost Assessment: ${v4Plan.regulatoryMap.moatVsCostAssessment}`,
    `Compliance Kill Gate: Any unresolved licensing, safety, recall, or statutory filing deficiency triggers immediate NO-GO regardless of top-line growth.`,
  ].join(' ');

  // Build Flagship V5 Institutional Research Depth Brief
  let v5ResearchDepth: ResearchDepthBriefV5 = buildResearchDepthBriefV5({
    industry,
    subSector: subSector || undefined,
    geography,
    vertical: v4Plan.vertical,
    archetype,
    fundParameters: fp,
    evidenceRegister,
    researchPlan: v4Plan,
    compiledModel,
    marketSizing: msCompiled,
    unitEconomics: ueCompiled,
    ventureReturns,
    assassination: v4Assassination,
  });

  let exitComparables: ThesisDocument['exitComparables'] = structuralTemplate.exitComparables;
  const liveSynthesisUsage: LiveSynthesisUsageAccumulator = {
    calls: 0,
    promptTokens: 0,
    completionTokens: 0,
    modelsUsed: new Set<string>(),
  };
  const recordLiveUsage = (u: {
    provider: 'gemini_direct' | 'openrouter_google';
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  }) => {
    liveSynthesisUsage.calls += 1;
    liveSynthesisUsage.promptTokens += u.promptTokens;
    liveSynthesisUsage.completionTokens += u.completionTokens;
    if (u.modelUsed) liveSynthesisUsage.modelsUsed.add(u.modelUsed);
  };

  // Features #3 & #9: Optional live Gemini synthesis + real Exit Comps triangulation
  // Budget-aware: reserves 8_500ms guaranteed runway for DB persistence + graph seeding + stream flush!
  const disableLiveLlm = input.disableLiveLlm === true;
  const disableLiveNetwork =
    input.disableLiveNetwork === true || input.enableLivePublicDiscovery === false;
  const remainingMs = ctx.deadlineAtMs ? ctx.deadlineAtMs - Date.now() : 25_000;
  const modeSynthCapMs =
    v4Plan.researchMode === 'quick_scan'
      ? 4_000
      : v4Plan.researchMode === 'ic_grade'
        ? 6_500
        : 5_500;
  const liveSynthBudgetMs = Math.min(modeSynthCapMs, Math.max(0, remainingMs - 8_500));

  if (!disableLiveLlm && !disableLiveNetwork && liveSynthBudgetMs >= 2_500) {
    const perCallTimeoutMs = Math.max(2_000, liveSynthBudgetMs - 400);
    const [depthSettled, daSettled, compsSettled] = await withHardTimeout(
      Promise.allSettled([
        enrichResearchDepthWithGeminiV5(v5ResearchDepth, {
          industry,
          subSector: subSector || undefined,
          geography,
          evidenceRegister,
          fundParameters: fp,
          disableLiveLlm: false,
          timeoutMs: perCallTimeoutMs,
          onUsage: recordLiveUsage,
        }),
        enrichDevilsAdvocateWithGeminiV5(v5DevilsAdvocate, {
          industry,
          geography,
          assassination: v4Assassination,
          retrievedSources: v4Execution?.deduplication.canonicalItems ?? [],
          evidenceRegister,
          disableLiveLlm: false,
          timeoutMs: perCallTimeoutMs,
          onUsage: recordLiveUsage,
        }),
        triangulateExitCompsV5({
          industry,
          geography,
          archetype,
          currency: fp.currency,
          existingSources: v4Execution?.deduplication.canonicalItems ?? [],
          disableLiveNetwork: false,
          disableLiveLlm: false,
          timeoutMs: perCallTimeoutMs,
          onUsage: recordLiveUsage,
        }),
      ]),
      liveSynthBudgetMs,
      [
        { status: 'fulfilled' as const, value: v5ResearchDepth },
        { status: 'fulfilled' as const, value: v5DevilsAdvocate },
        { status: 'rejected' as const, reason: new Error('Exit comps live timeout reached') },
      ]
    );

    if (depthSettled.status === 'fulfilled' && depthSettled.value) {
      v5ResearchDepth = depthSettled.value;
    }
    if (daSettled.status === 'fulfilled' && daSettled.value) {
      v5DevilsAdvocate = daSettled.value;
      const daIdx = convictionDowngrades.findIndex((line) =>
        line.startsWith("Devil's Advocate 7-Point Review:")
      );
      if (daIdx !== -1) {
        convictionDowngrades[daIdx] = `Devil's Advocate 7-Point Review: Skepticism ${v5DevilsAdvocate.overallSkepticismScore}/100 (${v5DevilsAdvocate.verdictImpact.replace(/_/g, ' ')}) — ${v5DevilsAdvocate.executiveBearSummary}`;
      }
    }
    if (compsSettled.status === 'fulfilled' && compsSettled.value.comparables.length > 0) {
      const tempDoc = {
        version: 1,
        updatedAt: nowIso,
        exitComparables,
        evidenceRegister,
        ventureReturns,
        v5ResearchDepth,
        companies,
        marketSizing,
        versionHistory: [],
      } as unknown as ThesisDocument;
      const appliedComps = applyExitCompsToThesisDocument(tempDoc, compsSettled.value);
      exitComparables = appliedComps.thesis.exitComparables;
      evidenceRegister.splice(0, evidenceRegister.length, ...appliedComps.thesis.evidenceRegister);
      ventureReturns = appliedComps.thesis.ventureReturns;
      if (appliedComps.thesis.v5ResearchDepth) {
        v5ResearchDepth = appliedComps.thesis.v5ResearchDepth;
      }
    }
  }

  const v5Telemetry: PipelineTelemetryV5 = collectPipelineTelemetryV5({
    ctx,
    synthStartPerfMs,
    disableLiveLlm,
    baseline: telemetryBaseline,
    liveSynthesisUsage,
  });

  const mandateRestricted =
    v5MandateAlignment.excludedByMandate ||
    v5MandateAlignment.alignmentVerdict === 'outside_mandate' ||
    v5MandateAlignment.alignmentVerdict === 'weak_mandate_fit';

  const headlineVerdict = `[${effectiveInvestabilityVerdict.toUpperCase()} · ${v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ').toUpperCase()} (${v5MandateAlignment.overallFitScore}/100)] ${v5MandateAlignment.partnerHeadline}`;

  const executiveSummary: ThesisDocument['executiveSummary'] & { headlineVerdict: string } = {
    headlineVerdict,
    revisedAnswer:
      `[${effectiveInvestabilityVerdict.toUpperCase()}${effectiveInvestabilityVerdict === 'not_investable' ? ' — DO NOT INVEST' : ''}] ${v5MandateAlignment.partnerHeadline}${v5MandateAlignment.verdictOverrideReason ? ` ${v5MandateAlignment.verdictOverrideReason}` : ''} Ascension V4/V5 (${v4Plan.researchMode}) analysis for ${industry} (${geography}) under ${v5MandateAlignment.fundName} collected ${v4Execution.independentSourceCount} independent source(s) and discovered ${companies.length} real company profile(s) with ZERO hardcoded market sizes or unit economics. Base Leader SOM: ${somDisplay}. Pre-Marketing Contribution: ${cmDisplay}. On a ${sym}${fp.checkSize} ${unit} cheque at ${sym}${fp.entryPostMoney} ${unit} post-money, deterministic expected MOIC is ${ventureReturns.expectedMoic.toFixed(2)}x (stressed downside: ${v4Assassination.financialDownsideStress.stressedExpectedMoic ?? 'n/a'}x). ${v5DevilsAdvocate.executiveBearSummary}${llmAdversarialNote ? ` Adversarial Partner Note: ${llmAdversarialNote}` : ''}`,
    convictionLevel: `${effectiveInvestabilityVerdict.replace(/_/g, ' ')} · Mandate Fit: ${v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ')} (${v5MandateAlignment.overallFitScore}/100, ${v5MandateAlignment.recommendedAction.replace(/_/g, ' ')}) · Devil's Advocate Skepticism: ${v5DevilsAdvocate.overallSkepticismScore}/100`,
    headlineMetricSummary: [
      { label: `${marketSizing.input.horizonYear} Base Leader SOM`, value: somDisplay, tag: hasCompiledMarket ? 'I' : 'U' },
      { label: `Share of SAM for ${sym}${fp.targetRevenueScale.toLocaleString()} ${unit}`, value: samShareDisplay, tag: hasCompiledMarket ? 'I' : 'U' },
      { label: 'Pre-Marketing Contribution', value: cmDisplay, tag: hasCompiledUe ? 'I' : 'U' },
      {
        label: `Verdict · Mandate Fit · MOIC`,
        value: `${effectiveInvestabilityVerdict} · Fit ${v5MandateAlignment.overallFitScore}/100 · ${ventureReturns.expectedMoic.toFixed(2)}x`,
        tag: effectiveInvestabilityVerdict === 'not_investable' ? 'V' : 'A',
      },
    ],
    recommendations: [
      mandateRestricted
        ? `[${v5MandateAlignment.recommendedAction.toUpperCase()} · ${v5MandateAlignment.fundName}] ${v5MandateAlignment.verdictOverrideReason || v5MandateAlignment.partnerHeadline}`
        : `[${v5MandateAlignment.recommendedAction.toUpperCase()} · ${v5MandateAlignment.fundName} Fit ${v5MandateAlignment.overallFitScore}/100] ${v5MandateAlignment.tailoredIcFocusPoints[0]}`,
      ...v4InformationValue.prioritizedQuestions.slice(0, 2).map(
        (q) => `[VOI ${q.voiScore}] Resolve "${q.question}" via ${q.recommendedChannel} (${q.decisionImpactExplanation}).`
      ),
      companies.length > 0
        ? `Prioritize structured founder data requests for ${companies.slice(0, 2).map((c) => c.companyName).join(' and ')} (Evidence Scoring 2.0 rank overlap flags: ${v4Scoring.rankOverlapGuards.length}).`
        : `Zero startups verified from active public adapters for "${industry}". Supply candidate URLs/CSV or connect licensed databases (${v4Plan.sourcePlan.unconnectedLicensedProviders.map((u) => u.providerKey).slice(0, 4).join(', ')}).`,
      `Enforce Devil's Advocate walk-away discipline (Skepticism ${v5DevilsAdvocate.overallSkepticismScore}/100): ${fatalChallengesCount} fatal and ${severeChallengesCount} severe challenge(s) across ${v4Assassination.falsificationConditions.length} explicit falsification gates.`,
    ],
  };

  const thesis: ThesisDocument = {
    id: thesisId,
    slug: `${slugBase}-thesis-${today}`,
    orgId: ctx.run.orgId,
    title: `${industry} (${geography}) — Autonomous Investment Thesis`,
    subtitle: `ThesisRadar V5 (${v4Plan.researchMode}) · ${v5MandateAlignment.fundName} (${v5MandateAlignment.overallFitScore}/100 ${v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ')}) · Verdict: ${effectiveInvestabilityVerdict.replace(/_/g, ' ')}`,
    preparedDate: today,
    version: 1,
    provenance: 'Autonomous research run',
    provenanceDisclaimer:
      `Generated via ThesisRadar Ascension V4/V5 (${v4Plan.researchMode} mode, ${v4Execution.iterationsRun} bounded research iteration(s), ${v4Execution.independentSourceCount} independent source(s), ${v4Execution.deduplication.collapsedDuplicateCount} syndicated press duplicate(s) collapsed). Evaluated quantitatively against ${v5MandateAlignment.fundName} (Fit ${v5MandateAlignment.overallFitScore}/100) with mandatory 7-point Devil's Advocate review. Zero hardcoded market sizes, zero hardcoded unit economics, zero fabricated startups, and zero GitHub-star scoring shortcuts.`,
    isReferenceCase: false,
    readOnlyReference: false,
    industry,
    subSector: subSector || industry,
    geography,
    businessModelArchetype: archetype,
    currency: fp.currency,
    fxNote: fp.currency === 'INR_CR' ? `INR crore basis (FX reference ₹${fp.fxInrPerUsd}/USD).` : 'USD millions basis.',
    runId: ctx.run.id,
    rubricId: rubric.id,
    rubric,

    // V4 Extensions
    researchMode: v4Plan.researchMode,
    investabilityVerdict: effectiveInvestabilityVerdict,
    v4ResearchPlan: v4Plan,
    v4ResearchExecution: v4Execution,
    v4CompiledModel: compiledModel,
    v4Scoring,
    v4Assassination,
    v4InformationValue,

    // Flagship V5 Institutional Extensions
    v5ResearchDepth,
    v5MandateAlignment,
    v5DevilsAdvocate,
    v5Telemetry,

    executiveSummary,

    centralThesis: {
      whatIsChanging: [
        {
          shift: `Fund Mandate Alignment (${v5MandateAlignment.fundName}: ${v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ')}, ${v5MandateAlignment.overallFitScore}/100)`,
          evidence:
            v5MandateAlignment.verdictOverrideReason ||
            v5MandateAlignment.partnerHeadline,
          evidenceClass: 'Mandate Alignment Engine V5 (6-dimension quantitative audit)',
          tag: mandateRestricted ? 'V' : 'I',
        },
        { shift: `Industry-specific structural shifts in ${industry} (${geography})`, evidence: `${v4Execution.independentSourceCount} deduplicated independent source(s) across ${v4Execution.adapterLogs.length} source adapter checks (${v4Execution.deduplication.collapsedDuplicateCount} syndicated duplicate(s) collapsed)`, evidenceClass: 'Research Engine 2.0 live harvest', tag: v4Execution.independentSourceCount > 0 ? 'S' : 'U' },
        { shift: `Regulatory & compliance regime (${v4Plan.regulatoryMap.title})`, evidence: v4Plan.regulatoryMap.moatVsCostAssessment.slice(0, 220), evidenceClass: 'Dynamic Research Planner', tag: 'I' },
        { shift: `Evidence-to-Model verification boundary`, evidence: `${compiledModel.unknownVariables.length} financial model input(s) remain explicitly unknown pending primary data or explicit scenario input`, evidenceClass: 'Evidence-to-Model Compiler', tag: 'U' },
      ],
      whyNowAndHistory: `${mandateRestricted ? `MANDATE VERDICT IMPACT (${v5MandateAlignment.fundName}): ${v5MandateAlignment.verdictOverrideReason || v5MandateAlignment.partnerHeadline} ` : `Mandate Context (${v5MandateAlignment.fundName}, Fit ${v5MandateAlignment.overallFitScore}/100): ${v5MandateAlignment.partnerHeadline} `}Historical entrants in ${industry} (${geography}) frequently failed due to negative unit contribution, paid-ad dependency, or under-estimated regulatory/working-capital friction. ThesisRadar strips all fabricated market defaults and requires audited cohort retention before upgrading conviction.`,
      nonConsensusView: {
        headline: mandateRestricted
          ? `${v5MandateAlignment.fundName} should ${v5MandateAlignment.recommendedAction.replace(/_/g, ' ')} on ${industry}: ${v5MandateAlignment.verdictOverrideReason || structuralTemplate.nonConsensusHeadline}`
          : structuralTemplate.nonConsensusHeadline,
        explanation: mandateRestricted
          ? `${v5MandateAlignment.partnerHeadline} Sector-level reality: ${structuralTemplate.nonConsensusBody}`
          : structuralTemplate.nonConsensusBody,
        tag: 'H',
      },
      valueAccrualTable,
      falsificationConditions: explicitKillConditions,
    },

    geographyAnalysis: {
      title: `${geography} Market Structure vs International Expansion Optionality`,
      framingNote: `Evaluates whether ${industry} winners can compound domestically in ${geography} without relying on unverified foreign TAM analogies.`,
      factorTable: [
        { factor: 'Willingness to pay & ticket size', evidence: hasCompiledUe ? `Compiled net ${unitEconomics.input.unitName} value: ${sym}${unitEconomics.input.netOrderValue.toLocaleString()}.` : 'UNKNOWN — not hardcoded; requires primary buyer survey or founder ledger.', evidenceClass: hasCompiledUe ? 'Compiled model input' : 'Unknown until researched', reading: 'Must clear contribution floor after delivery/COGS.', tag: hasCompiledUe ? 'I' : 'U' },
        { factor: 'Addressable domestic pool', evidence: hasCompiledMarket ? `Base ${marketSizing.input.horizonYear} SAM: ${sym}${baseScen.samHorizonRetail.toLocaleString()} ${unit} (${somDisplay} base leader SOM).` : 'UNKNOWN — supply verified category TAM + buyer count.', evidenceClass: hasCompiledMarket ? 'Compiled bottom-up model' : 'Unknown until researched', reading: 'Verify whether single-geography pool clears fund scale requirements.', tag: hasCompiledMarket ? 'I' : 'U' },
        { factor: 'Channel & regulatory structure', evidence: `${v4Plan.regulatoryMap.governingBodies.join(', ')} · ${structuralTemplate.channelWaterfalls.length} channel structures mapped (margin values unassumed until audited).`, evidenceClass: 'Dynamic sector blueprint', reading: 'Profitable reach requires verified channel P&L.', tag: 'U' },
        { factor: 'Retention & repeat', evidence: 'Zero audited brand-level cohorts available from public discovery alone.', evidenceClass: 'Unknown', reading: 'Ranked #1 in Information Value (VOI) diligence plan.', tag: 'U' },
      ],
      conflictingFiguresNote:
        sourceLogs.length > 0
          ? `Research Engine 2.0 audit: ${sourceLogs.slice(0, 8).map((s) => `${s.source}=${s.status} (${s.items})`).join(' · ')}. Unconnected licensed sources: ${v4Plan.sourcePlan.unconnectedLicensedProviders.map((u) => u.providerKey).join(', ') || 'none'}.`
          : 'Live external fetch disabled in this run; supply primary documents or enable live adapters.',
      verdict: `Position as ${geography}-led, expansion-optional: prove audited domestic unit economics before underwriting cross-border expansion.`,
      domesticEnablingShifts: [
        `Target vertical classified as "${v4Plan.vertical}" with ${totalPlannedCategories} industry-appropriate source categories.`,
        `Regulatory oversight (${v4Plan.regulatoryMap.title}) audited as an operating cost & compliance gate.`,
        `Zero hardcoded TAM or unit economics assumed; all missing metrics remain transparently tracked as unknown.`,
      ],
    },

    marketSizing,

    distribution: {
      summary: `Channel waterfall formulas for ${industry} (${geography}) — numeric contribution figures remain UNKNOWN (0 / U) until verified channel P&Ls are supplied.`,
      channelWaterfalls: structuralTemplate.channelWaterfalls,
      channelDeepDiveTitle: structuralTemplate.channelDeepDiveTitle,
      channelDeepDiveRows: structuralTemplate.channelDeepDiveRows,
      channelConclusion: `Never equate platform GMV or social visibility with profitable contribution in ${industry}. Audit net invoice realisations and working capital days directly.`,
      workingCapitalRows: structuralTemplate.workingCapitalRows,
      workingCapitalNote: 'Working capital days are left at 0 (UNKNOWN) until audited balance sheets and distributor/enterprise contracts are supplied.',
    },

    consumerEvidence: {
      primaryResearchStatusBanner: `PRIMARY RESEARCH STATUS: ZERO PROPRIETARY BUYER SURVEYS OR INTERVIEWS RUN YET FOR ${industry.toUpperCase()}. Research Engine 2.0 (${v4Plan.researchMode}) collected ${v4Execution.independentSourceCount} independent source(s) (${v4Execution.deduplication.collapsedDuplicateCount} syndicated duplicate(s) removed).`,
      evidenceSourcesTable: [
        ...sourceLogs.map((s) => ({
          source: s.source,
          whatItTellsUs: `${s.note} (${s.items} item(s))`,
          evidenceClass: s.status === 'ok' ? 'Live public source check' : s.status === 'skipped_irrelevant_vertical' ? 'Blocked by industry guard' : s.status === 'unconnected' ? 'Unconnected licensed provider' : `Degraded / ${s.status}`,
          tag: (s.items > 0 ? 'S' : 'U') as 'S' | 'U',
        })),
        { source: `Own ${industry} buyer, channel & founder interviews`, whatItTellsUs: 'Nothing collected yet', evidenceClass: 'Not collected (Unknown)', tag: 'U' },
      ],
      signalVsDemandNote: v4Plan.sourcePlan.isTechVertical
        ? 'GitHub & Hacker News signals are permitted for this software/tech vertical as technical discovery signals — never as proof of enterprise revenue or NRR.'
        : 'STRICT TECH-ONLY GUARD ACTIVE: GitHub and Hacker News are EXCLUDED for this non-tech vertical and are NEVER used as consumer demand proxies.',
      segmentTableTitle: `${industry} Customer Segments & Buyer Structure`,
      segments: v4Plan.customerSegments.map((b) => ({
        segment: b.segment,
        sizeLabel: 'Unknown — quantify via buyer survey',
        decisionMaker: b.decisionMaker,
        expectedBehaviour: `${b.purchaseTrigger} (Validation: ${b.validationMethod})`,
        evidenceStatus: 'Hypothesis — requires primary research',
      })),
      unvalidatableWithoutPrimary: v4InformationValue.prioritizedQuestions
        .slice(0, 5)
        .map((q) => `[VOI ${q.voiScore}] ${q.question}`),
    },

    retentionAnalysis: {
      summary: `Retention mechanics in ${industry} determine whether acquisition spend compounds into enterprise value or destroys capital.`,
      primaryDriverAssessment: `Initial trial never proves durable LTV in ${industry}; audited full-price cohort repeat / NRR is mandatory.`,
      lifecycleLimitationTable: [
        { view: 'One-off / subsidized trial risk', reading: `Without verified organic replenishment or switching costs, cohorts collapse after first ${unitEconomics.input.unitName}.`, status: 'Unverified fatal risk' },
        { view: 'Compounding retention loop', reading: 'Verified only by raw cohort order/subscription ledger.', status: 'Item #1 VOI data request' },
      ],
      repeatMechanismsTable: structuralTemplate.repeatMechanisms,
    },

    unitEconomics,
    sectorFramework: {
      frameworkName: structuralTemplate.frameworkName,
      gates: goNoGoFrameworkGates,
      caveatNote: `Structural Go / No-Go gate definitions only — numeric thresholds evaluate dynamically against verified/user-supplied model inputs and Fund DNA parameters (zero fabricated factual benchmarks).`,
    },

    defensibility: {
      headline: `Separate easily copied ${industry} positioning from empirically verified moats.`,
      moatMatrix: structuralTemplate.moatMatrix,
      whatCompounds: 'Compounding advantages include verified organic brand demand, audited repeat trust, proprietary workflow/formulation data, high switching costs, and granted IP.',
      regulatoryTitle: v4Plan.regulatoryMap.title,
      regulatoryAnalysis: regulatoryEnvironmentDetail,
    },

    screeningFunnel: {
      funnelSummary: String(discOut.coverageDisclosure || `Screened ${companies.length} real company profile(s) with ZERO fabricated startups; ${safeBucket.length} borderline/watchlist company(ies) tracked in Safe Bucket with explicit re-entry triggers.`),
      stages: [
        { stage: 'Permitted Multi-Source Discovery', count: Number(discOut.rawSignalCount ?? companies.length), rule: `Real signals for "${industry}" (${v4Plan.vertical}); GitHub/HN=${v4Plan.sourcePlan.isTechVertical ? 'permitted' : 'blocked'}.` },
        { stage: 'Entity Resolution & Living Profiles', count: companies.length, rule: 'Deduplicated across website/domain/alias and persisted to company_profiles.' },
        { stage: 'Evidence Scoring 2.0 (5-Axis)', count: companies.length, rule: `Zero GitHub-star/keyword shortcuts; ${v4Scoring.stealthProtectedCount} stealth-protected; ${v4Scoring.rankOverlapGuards.length} rank-overlap pair(s).` },
        { stage: 'Diligence Priorities', count: Math.min(2, companies.length), rule: 'Top-ranked candidates carried forward with VOI founder questions.' },
        { stage: 'Safe-Bucket Borderline Retentions', count: safeBucket.length, rule: 'Filtered/borderline/sparse companies preserved with explicit quantitative re-entry triggers (zero silent drops).' },
      ],
      filterBiasAudit: [
        { filter: 'Industry-appropriate source routing', challenge: 'Using developer sites for consumer/CPG industries injects noise and bias.', resolution: v4Plan.sourcePlan.excludedCategories.map((e) => `${e.category}: ${e.reason}`).join(' | ') || 'Tech vertical permits developer signals alongside financial/regulatory sources.' },
        { filter: 'Stealth startup protection & rank overlap', challenge: 'Sparse-data stealth startups should not lose to noisy incumbents with thin evidence.', resolution: `5 independent axes separate Opportunity Quality from Evidence Confidence; ${v4Scoring.rankOverlapGuards.length} overlapping pair(s) flagged as statistically indistinguishable.` },
        { filter: 'Safe-Bucket borderline retention', challenge: 'Hard screening cuts silently drop early or stage-mismatched category winners.', resolution: `${safeBucket.length} borderline/watchlist candidate(s) retained in Safe Bucket with explicit metric bring-back triggers rather than silent elimination.` },
      ],
    },

    companies,
    rankingAnalysis: {
      frameworkNote: `Evidence Scoring 2.0: 5 separate axes (Opportunity Quality, Evidence Confidence, Fund Fit, Research Completeness, Investment Actionability) + 7-criterion rubric (${rubric.criteria.map((c) => `${c.key} ${c.weightPct}%`).join(', ')}). Zero GitHub-star/keyword shortcuts.`,
      interpretation:
        companies.length > 0
          ? `${v4Scoring.methodologyNote} Top candidate: ${companies[0].companyName} (Centre ${companies[0].centreScore}, range ${companies[0].minScore}–${companies[0].maxScore}, ${companies[0].knownWeightPct}% known). ${safeBucket.length} borderline/watchlist candidate(s) tracked in Safe Bucket with explicit re-entry triggers.`
          : `Zero real startups discovered for "${industry}" from currently connected sources. Supply candidate CSV/URLs or connect licensed databases (${v4Plan.sourcePlan.unconnectedLicensedProviders.map((u) => u.providerKey).slice(0, 4).join(', ')}). Zero fake startups invented.`,
      safeBucket,
    },

    investmentMemos,
    scalingModel,
    ventureReturns,
    exitComparables,
    robustnessLab,

    redTeamReview: {
      questions,
      convictionDowngrades,
    },

    evidenceRegister,
    unresolvedContradictions: [
      ...v4Execution.evidenceGaps.slice(0, 6),
      ...(v4Execution.independentSourceCount === 0
        ? [`Zero independent live external sources returned for "${industry}" — upload primary documents or enable live public/licensed adapters.`]
        : []),
      ...(compiledModel.unknownVariables.length > 0
        ? [`${compiledModel.unknownVariables.length} financial model variables remain explicitly UNKNOWN (${compiledModel.unknownVariables.slice(0, 6).join(', ')}).`]
        : []),
    ],

    revisionLog: [],
    scorecard: [
      { dimension: 'Market understanding', currentScore: hasCompiledMarket ? 6 : 3, note: hasCompiledMarket ? 'Compiled from researched/supplied inputs.' : 'Market inputs remain UNKNOWN pending evidence.' },
      { dimension: 'Originality', currentScore: 6 },
      { dimension: 'Primary research', currentScore: 1, note: 'Stays at 1/10 until surveys, interviews, and audited filings are ingested.' },
      { dimension: 'Company scouting', currentScore: companies.length >= 5 ? 6 : companies.length > 0 ? 4 : 2, note: `${companies.length} real entities; ${v4Plan.sourcePlan.unconnectedLicensedProviders.length} licensed providers unconnected.` },
      { dimension: 'Investment judgment', currentScore: 7, note: `Assassination verdict: ${v4Assassination.investabilityVerdict}` },
      { dimension: 'Financial modelling', currentScore: hasCompiledMarket && hasCompiledUe ? 8 : 5, note: 'Zero hardcoded factual defaults; 100% deterministic TypeScript arithmetic.' },
      { dimension: 'Defensibility analysis', currentScore: 6 },
      { dimension: 'Investment committee readiness', currentScore: v4Assassination.doNotInvest ? 7 : 4, note: v4Assassination.doNotInvest ? 'IC walk-away recommendation backed by assassination analysis.' : 'NOT term-sheet ready until VOI primary research closes.' },
    ],
    scorecardNote: 'Self-assessed methodological readiness (1–10); primary research remains strictly 1/10 until real primary evidence is uploaded.',

    primaryResearchPlan: {
      outstandingItems: v4InformationValue.prioritizedQuestions
        .slice(0, 6)
        .map((q) => `[VOI ${q.voiScore}] ${q.question} — ${q.recommendedChannel}`),
      fourWeekToolkit: [
        { week: 'Week 1', workstream: 'Required Data-Room Documents & Filings', deliverable: v4InformationValue.requiredDocuments.slice(0, 3).join('; '), exitGate: 'Verify net revenue reconciliation & gross margin floor.' },
        { week: 'Week 2', workstream: `Primary ${industry} Buyer Survey & Pricing Test`, deliverable: v4InformationValue.customerAndChannelInterviewPrompts.slice(0, 2).join(' | '), exitGate: 'Confirm full-price repeat willingness & buyer WTP.' },
        { week: 'Week 3', workstream: 'Founder Diligence & Channel Audits', deliverable: v4InformationValue.founderQuestions.slice(0, 2).join(' | '), exitGate: 'Confirm positive channel contribution & working capital.' },
        { week: 'Week 4', workstream: 'Assassination Re-Run & IC Decision', deliverable: 'Feed audited data into Evidence-to-Model Compiler and re-run Assassination Engine', exitGate: 'Confirm entry valuation clears Fund DNA MOIC hurdle and closes all fatal falsification risks.' },
      ],
    },

    primaryResearchEntries: [],
    analystIcPrepPack: {} as ThesisDocument['analystIcPrepPack'],
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedBy: ctx.run.createdBy,
        changeReason: `Ascension V4 (${v4Plan.researchMode}) 7-step thesis generation for ${industry} (${geography})`,
        topRankedCompanies: companies.slice(0, 5).map((c) => c.companyName),
        expectedMoic: ventureReturns.expectedMoic,
        somBaseRevenue: baseScen.somBrandNetRevenue,
        diffSummary: `Initial V4 v1 thesis compiled (verdict=${v4Assassination.investabilityVerdict}, ${v4Execution.independentSourceCount} independent sources, ${companies.length} real companies, ${compiledModel.unknownVariables.length} unknown inputs preserved).`,
      },
    ],
    createdBy: ctx.run.createdBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  thesis.analystIcPrepPack = buildAnalystIcPrepPack(thesis);
  // Chief Investment Research Reviewer Quality Gate: audit reliability, freshness, relevance, entity hygiene & consistency
  thesis.v5QualityAudit = evaluateResearchQualityGateV5(thesis);

  const stepPrincipal = buildStepPrincipal(ctx);

  // Persist thesis durably in normalized domain_records table (1-retry on transient DB error)
  const thesisPersistPrincipal = {
    orgId: ctx.run.orgId,
    userId: ctx.run.createdBy,
    role: 'analyst' as const,
    restrictedRoomIds: ctx.run.restrictedRoomId ? [ctx.run.restrictedRoomId] : [],
  };
  try {
    await upsertDomainRecord(
      thesisPersistPrincipal,
      THESIS_RECORD_TYPE,
      thesis.id,
      thesis,
      ctx.run.restrictedRoomId
    );
  } catch (firstErr) {
    const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    if (/\b(?:VERSION_)?CONFLICT\b|FORBIDDEN:/i.test(msg)) {
      throw firstErr;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    await upsertDomainRecord(
      thesisPersistPrincipal,
      THESIS_RECORD_TYPE,
      thesis.id,
      thesis,
      ctx.run.restrictedRoomId
    );
  }

  // Cache freshly persisted thesis in bounded module cache to avoid redundant DB reload
  cacheRecentPersistedThesis(ctx.run.orgId, thesis, ctx.run.restrictedRoomId);

  // Seed Living Evidence Graph & record episodic memory in parallel with non-fatal guards
  // so secondary graph/memory blips can NEVER abort an already-persisted thesis!
  await Promise.allSettled([
    seedThesisEvidenceGraph(stepPrincipal, thesis).catch(() => null),
    ctx
      .recordMemory({
        layer: 'episodic',
        title: `Generated V5 Thesis v1: ${thesis.title} [${effectiveInvestabilityVerdict} · Fit ${v5MandateAlignment.overallFitScore}/100]`,
        content: thesis.executiveSummary.revisedAnswer.slice(0, 350),
        tags: [
          'investment-thesis',
          'ascension-v4',
          'flagship-v5',
          v4Plan.researchMode,
          v4Plan.vertical,
          industry.toLowerCase(),
        ],
        sourceRef: `thesis:${thesis.id}`,
      })
      .catch(() => null),
  ]);

  return {
    status: 'completed',
    summary: `Synthesised & persisted V5 thesis "${thesis.title}" (${thesis.id}) · Mode=${v4Plan.researchMode} · Verdict=${effectiveInvestabilityVerdict} · MandateFit=${v5MandateAlignment.overallFitScore}/100 (${v5MandateAlignment.alignmentVerdict}).`,
    output: {
      thesisId: thesis.id,
      title: thesis.title,
      researchMode: v4Plan.researchMode,
      investabilityVerdict: effectiveInvestabilityVerdict,
      mandateFitScore: v5MandateAlignment.overallFitScore,
      mandateVerdict: v5MandateAlignment.alignmentVerdict,
      skepticismScore: v5DevilsAdvocate.overallSkepticismScore,
      companiesCount: companies.length,
      evidenceCount: evidenceRegister.length,
      independentSourceCount: v4Execution.independentSourceCount,
      somBaseRevenue: baseScen.somBrandNetRevenue,
      expectedMoic: ventureReturns.expectedMoic,
    },
    evidenceIds: ctx.run.evidenceIds,
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

export function ensureThesisHandlersRegistered(): void {
  if (handlersRegistered) return;
  registerStepHandler('tr.plan_research', handlePlanResearch);
  registerStepHandler('tr.harvest_industry_sources', handleHarvestIndustrySources);
  registerStepHandler('tr.discover_startups', handleDiscoverStartups);
  registerStepHandler('tr.build_financial_models', handleBuildFinancialModels);
  registerStepHandler('tr.score_and_rank', handleScoreAndRank);
  registerStepHandler('tr.red_team_adversarial', handleRedTeamAdversarial);
  registerStepHandler('tr.synthesize_thesis', handleSynthesizeThesis);
  handlersRegistered = true;
}

ensureThesisHandlersRegistered();

/* -------------------------------------------------------------------------- */
/* Public Thesis Orchestration, Cloning & Live Re-Evaluation API              */
/* -------------------------------------------------------------------------- */

function extractStepMetricsForStream(
  stepId: string,
  output: Record<string, unknown> | undefined
): Record<string, string | number | boolean | null> {
  const out = output ?? {};
  switch (stepId) {
    case 'tr_plan': {
      const plan = out.v4Plan as DynamicResearchPlanV4 | undefined;
      return {
        vertical: plan?.vertical ?? null,
        archetype: typeof out.archetype === 'string' ? out.archetype : null,
        categoriesPlanned: plan
          ? plan.sourcePlan.primaryCategories.length + plan.sourcePlan.secondaryCategories.length
          : 0,
        researchQuestions: plan?.researchQuestions.length ?? 0,
        isTechVertical: plan?.sourcePlan.isTechVertical ?? false,
      };
    }
    case 'tr_harvest': {
      const exec = out.v4Execution as ResearchExecutionResultV4 | undefined;
      return {
        iterationsRun: exec?.iterationsRun ?? 0,
        independentSourceCount: exec?.independentSourceCount ?? 0,
        collapsedDuplicates: exec?.deduplication.collapsedDuplicateCount ?? 0,
        observationsCount: exec?.observations.length ?? 0,
        evidenceItemsCount: Array.isArray(out.evidenceItems) ? out.evidenceItems.length : 0,
      };
    }
    case 'tr_discover':
      return {
        companiesDiscovered: Array.isArray(out.profiles) ? out.profiles.length : 0,
        rawSignalCount: typeof out.rawSignalCount === 'number' ? out.rawSignalCount : 0,
        watchlistCount: Array.isArray(out.reconsiderationWatchlist)
          ? out.reconsiderationWatchlist.length
          : 0,
        techAdaptersUsed: Boolean(out.techAdaptersUsed),
      };
    case 'tr_finance': {
      const compiled = out.compiledModel as CompiledFinancialModelBundleV4 | undefined;
      const vr = out.ventureReturns as VentureReturnModel | undefined;
      return {
        unknownVariablesCount: compiled?.unknownVariables.length ?? 0,
        marketSizingComputable: compiled?.sectionReadiness.marketSizing.computable ?? false,
        unitEconomicsComputable: compiled?.sectionReadiness.unitEconomics.computable ?? false,
        somBaseRevenue: compiled?.deterministicOutputs.marketSizingSummary.baseLeaderSomNetRevenue ?? null,
        expectedMoic: vr?.expectedMoic ?? null,
      };
    }
    case 'tr_score': {
      const scoring = out.v4Scoring as UniverseScoringReportV4 | undefined;
      const rob = out.robustnessLab as ThesisDocument['robustnessLab'] | undefined;
      return {
        companiesScored: Array.isArray(out.companies) ? out.companies.length : 0,
        stealthProtectedCount: scoring?.stealthProtectedCount ?? 0,
        rankOverlapPairs: scoring?.rankOverlapGuards.length ?? 0,
        monteCarloIterations: rob?.iterations ?? 0,
      };
    }
    case 'tr_redteam': {
      const assas = out.v4Assassination as ThesisAssassinationReportV4 | undefined;
      const voi = out.v4InformationValue as InformationValuePlanV4 | undefined;
      const mandate = out.v5MandateAlignment as MandateAlignmentReportV5 | undefined;
      const da = out.v5DevilsAdvocate as DevilsAdvocateReviewV5 | undefined;
      return {
        investabilityVerdict:
          (typeof out.effectiveInvestabilityVerdict === 'string'
            ? out.effectiveInvestabilityVerdict
            : assas?.investabilityVerdict) ?? null,
        doNotInvest: assas?.doNotInvest ?? false,
        mandateFitScore: mandate?.overallFitScore ?? null,
        mandateVerdict: mandate?.alignmentVerdict ?? null,
        skepticismScore: da?.overallSkepticismScore ?? null,
        challengesCount: assas?.challenges.length ?? 0,
        redTeamQuestionsCount: Array.isArray(out.questions) ? out.questions.length : 0,
        voiQuestionsCount: voi?.prioritizedQuestions.length ?? 0,
      };
    }
    case 'tr_synth':
      return {
        thesisId: typeof out.thesisId === 'string' ? out.thesisId : null,
        investabilityVerdict:
          typeof out.investabilityVerdict === 'string' ? out.investabilityVerdict : null,
        mandateFitScore: typeof out.mandateFitScore === 'number' ? out.mandateFitScore : null,
        mandateVerdict: typeof out.mandateVerdict === 'string' ? out.mandateVerdict : null,
        skepticismScore: typeof out.skepticismScore === 'number' ? out.skepticismScore : null,
        companiesCount: typeof out.companiesCount === 'number' ? out.companiesCount : 0,
        evidenceCount: typeof out.evidenceCount === 'number' ? out.evidenceCount : 0,
        expectedMoic: typeof out.expectedMoic === 'number' ? out.expectedMoic : null,
        somBaseRevenue: typeof out.somBaseRevenue === 'number' ? out.somBaseRevenue : null,
      };
    default:
      return {};
  }
}

function buildThesisStepEventForwarder(
  stepMetaById: Map<string, (typeof THESIS_PIPELINE_STEPS)[number]>,
  emitProgress: (event: ThesisProgressEvent) => void,
  emittedCompletedStepIds?: Set<string>
): (ev: StepLifecycleEvent) => void {
  return (ev: StepLifecycleEvent) => {
    const meta = stepMetaById.get(ev.step.stepId);
    const label = meta?.label ?? ev.step.name;
    const detail = meta?.detail ?? ev.step.name;
    if (ev.type === 'step_started') {
      emitProgress({
        type: 'step_started',
        runId: ev.runId,
        stepIndex: meta?.stepIndex ?? ev.stepIndex,
        stepId: ev.step.stepId,
        label,
        detail,
        timestamp: ev.step.startedAt || new Date().toISOString(),
      });
    } else if (ev.type === 'step_completed') {
      const status =
        ev.step.status === 'completed' ||
        ev.step.status === 'failed' ||
        ev.step.status === 'blocked' ||
        ev.step.status === 'skipped'
          ? ev.step.status
          : 'completed';
      if (status === 'completed' && emittedCompletedStepIds) {
        emittedCompletedStepIds.add(ev.step.stepId);
      }
      emitProgress({
        type: 'step_completed',
        runId: ev.runId,
        stepIndex: meta?.stepIndex ?? ev.stepIndex,
        stepId: ev.step.stepId,
        label,
        summary: ev.step.summary,
        status,
        durationMs: ev.step.durationMs,
        metrics: extractStepMetricsForStream(ev.step.stepId, ev.step.output),
        timestamp: ev.step.completedAt || new Date().toISOString(),
      });
    }
  };
}

export async function generateAutonomousThesis(
  principal: RequestPrincipal,
  input: GenerateThesisInput,
  options?: GenerateThesisOptions
): Promise<{ thesis: ThesisDocument; runId: string; runState: string }> {
  ensureThesisHandlersRegistered();
  const industry = input.industry.trim();
  if (!industry) throw new Error('Industry name is required to generate an investment thesis.');

  const onProgress = options?.onProgress ?? input.onProgress;
  const deadlineAtMs = options?.deadlineAtMs ?? Date.now() + 46_000;
  const { onProgress: _omitProgressFn, ...serializableInput } = input;
  const geography = (input.geography || input.rubric?.fundParameters.geographyFocus || 'India').trim();
  const researchMode = normalizeResearchModeV4(input.researchMode);
  const modeBudget = RESEARCH_MODE_BUDGETS_V4[researchMode];

  const emitProgress = (event: ThesisProgressEvent): void => {
    if (!onProgress) return;
    try {
      onProgress(event);
    } catch {
      // Progress subscriber errors must never abort thesis generation
    }
  };

  const stepMetaById = new Map<string, (typeof THESIS_PIPELINE_STEPS)[number]>(
    THESIS_PIPELINE_STEPS.map((s) => [s.stepId, s])
  );

  const created = await createControlPlaneRun(principal, {
    workflowType: 'autonomous_industry_thesis',
    loopType: 'A_research',
    trigger: 'manual',
    objective: `Generate Ascension V4 (${researchMode}) investment thesis for ${industry} (${geography})`,
    approvalRequired: false,
    inputRefs: { ...serializableInput, researchMode } as unknown as Record<string, unknown>,
    queueOnly: true,
    budget: {
      maxIterations: 8,
      maxElapsedMs: Math.max(90_000, modeBudget.maxElapsedMs + 45_000),
      maxToolCalls: Math.max(30, modeBudget.maxQueries * 4 + 15),
    },
    customSteps: [
      { stepId: 'tr_plan', handlerKey: 'tr.plan_research', agentId: 'tr_thesis_architect', name: `Plan Dynamic Research Strategy (${researchMode})`, dependsOn: [] },
      { stepId: 'tr_harvest', handlerKey: 'tr.harvest_industry_sources', agentId: 'tr_multi_source_scout', name: 'Research Engine 2.0 Multi-Source Harvest', dependsOn: ['tr_plan'] },
      { stepId: 'tr_discover', handlerKey: 'tr.discover_startups', agentId: 'tr_multi_source_scout', name: 'Startup Discovery 2.0 & Living Profiles', dependsOn: ['tr_plan', 'tr_harvest'] },
      { stepId: 'tr_finance', handlerKey: 'tr.build_financial_models', agentId: 'tr_financial_lab', name: 'Evidence-to-Model Compiler (Zero Hardcoded Facts)', dependsOn: ['tr_plan', 'tr_harvest'] },
      { stepId: 'tr_score', handlerKey: 'tr.score_and_rank', agentId: 'tr_financial_lab', name: 'Evidence Scoring 2.0 (5-Axis) & Monte Carlo', dependsOn: ['tr_plan', 'tr_discover', 'tr_finance'] },
      { stepId: 'tr_redteam', handlerKey: 'tr.red_team_adversarial', agentId: 'tr_red_team_ic', name: 'Thesis Assassination Engine & VOI Prioritization', dependsOn: ['tr_plan', 'tr_harvest', 'tr_finance', 'tr_score'] },
      { stepId: 'tr_synth', handlerKey: 'tr.synthesize_thesis', agentId: 'tr_thesis_architect', name: 'Synthesise V4 Thesis, Evidence Graph & IC Prep Pack', dependsOn: ['tr_plan', 'tr_harvest', 'tr_discover', 'tr_finance', 'tr_score', 'tr_redteam'] },
    ],
  });

  let run = created.run;

  if (onProgress) {
    emitProgress({
      type: 'start',
      runId: run.id,
      industry,
      geography,
      researchMode,
      totalSteps: THESIS_PIPELINE_STEPS.length,
      steps: THESIS_PIPELINE_STEPS.map((s) => ({
        stepIndex: s.stepIndex,
        stepId: s.stepId,
        label: s.label,
        detail: s.detail,
      })),
      timestamp: new Date().toISOString(),
    });
  }

  if (run.state !== 'completed') {
    const workerPrefix = onProgress ? 'stream' : 'inline';
    const workerId = `${workerPrefix}_${process.pid}_${crypto.randomBytes(2).toString('hex')}`;
    const executed = await executeRunWithLease(run.id, workerId, {
      deadlineAtMs,
      skipOrgContextLoad: true,
      onStepEvent: onProgress
        ? buildThesisStepEventForwarder(stepMetaById, emitProgress)
        : undefined,
    });
    if (executed) run = executed;
  }

  if (run.state !== 'completed') {
    const failedStep = run.steps.find((s) => s.status === 'failed' || s.status === 'blocked');
    const errMsg = `Thesis generation run ${run.id} ended in state "${run.state}": ${failedStep?.error || failedStep?.summary || 'Unknown step error'}`;
    emitProgress({
      type: 'error',
      error: errMsg,
      runId: run.id,
      timestamp: new Date().toISOString(),
    });
    throw new Error(errMsg);
  }

  const synthStep = run.steps.find((s) => s.stepId === 'tr_synth');
  const thesisId = String(synthStep?.output?.thesisId || '');
  if (!thesisId) {
    const errMsg = 'Thesis synthesis step completed without returning a thesisId.';
    emitProgress({ type: 'error', error: errMsg, runId: run.id, timestamp: new Date().toISOString() });
    throw new Error(errMsg);
  }

  const thesis =
    getRecentPersistedThesis(principal, thesisId) ?? (await getOrgThesis(principal, thesisId));
  if (!thesis) {
    const errMsg = `Generated thesis ${thesisId} could not be reloaded from storage.`;
    emitProgress({ type: 'error', error: errMsg, runId: run.id, timestamp: new Date().toISOString() });
    throw new Error(errMsg);
  }

  emitProgress({
    type: 'complete',
    thesis,
    runId: run.id,
    runState: run.state,
    timestamp: new Date().toISOString(),
  });

  return { thesis, runId: run.id, runState: run.state };
}

export async function resumeAutonomousThesis(
  principal: RequestPrincipal,
  runId: string,
  options?: GenerateThesisOptions
): Promise<{ thesis: ThesisDocument; runId: string; runState: string }> {
  ensureThesisHandlersRegistered();
  const trimmedRunId = (runId ?? '').trim();
  if (!trimmedRunId) {
    throw new Error('RUN_NOT_FOUND: runId is required to resume a research run.');
  }

  const existingRun = await loadAgentRunForPrincipal(principal, trimmedRunId);
  if (!existingRun) {
    throw new Error(`RUN_NOT_FOUND: Research run "${trimmedRunId}" was not found or access denied.`);
  }

  const onProgress = options?.onProgress;
  const emitProgress = (event: ThesisProgressEvent): void => {
    if (!onProgress) return;
    try {
      onProgress(event);
    } catch {
      // Progress subscriber errors must never abort thesis resumption
    }
  };

  const stepMetaById = new Map<string, (typeof THESIS_PIPELINE_STEPS)[number]>(
    THESIS_PIPELINE_STEPS.map((s) => [s.stepId, s])
  );

  const refs = (existingRun.inputRefs ?? {}) as Partial<GenerateThesisInput>;
  const industry =
    (typeof refs.industry === 'string' && refs.industry.trim()) ||
    existingRun.objective ||
    'Autonomous Thesis';
  const geography =
    (typeof refs.geography === 'string' && refs.geography.trim()) ||
    refs.rubric?.fundParameters?.geographyFocus ||
    'India';
  const researchMode = normalizeResearchModeV4(
    typeof refs.researchMode === 'string' ? refs.researchMode : undefined
  );

  emitProgress({
    type: 'start',
    runId: existingRun.id,
    industry,
    geography,
    researchMode,
    totalSteps: THESIS_PIPELINE_STEPS.length,
    steps: THESIS_PIPELINE_STEPS.map((s) => ({
      stepIndex: s.stepIndex,
      stepId: s.stepId,
      label: s.label,
      detail: s.detail,
    })),
    timestamp: new Date().toISOString(),
  });

  const emittedCompletedStepIds = new Set<string>();
  for (let idx = 0; idx < existingRun.steps.length; idx += 1) {
    const step = existingRun.steps[idx];
    if (step.status !== 'completed') continue;
    const meta = stepMetaById.get(step.stepId);
    emittedCompletedStepIds.add(step.stepId);
    emitProgress({
      type: 'step_completed',
      runId: existingRun.id,
      stepIndex: meta?.stepIndex ?? idx,
      stepId: step.stepId,
      label: meta?.label ?? step.name,
      summary: step.summary,
      status: 'completed',
      durationMs: Math.max(0, Math.round(Number(step.durationMs ?? 0))),
      metrics: extractStepMetricsForStream(step.stepId, step.output),
      timestamp: step.completedAt || existingRun.updatedAt || new Date().toISOString(),
    });
  }

  let run = existingRun;
  if (run.state !== 'completed') {
    const deadlineAtMs = options?.deadlineAtMs ?? Date.now() + 46_000;
    const resumeWorkerId = `resume_${process.pid}_${crypto.randomBytes(2).toString('hex')}`;
    const executed = await executeRunWithLease(existingRun.id, resumeWorkerId, {
      forceReclaim: true,
      deadlineAtMs,
      skipOrgContextLoad: true,
      onStepEvent: onProgress
        ? buildThesisStepEventForwarder(stepMetaById, emitProgress, emittedCompletedStepIds)
        : undefined,
    });
    if (executed) run = executed;
  }

  if (run.state !== 'completed') {
    const failedStep = run.steps.find((s) => s.status === 'failed' || s.status === 'blocked');
    const errMsg = `Resumed thesis run ${run.id} ended in state "${run.state}": ${failedStep?.error || failedStep?.summary || 'Unknown step error'}`;
    emitProgress({
      type: 'error',
      error: errMsg,
      runId: run.id,
      timestamp: new Date().toISOString(),
    });
    throw new Error(errMsg);
  }

  // Ensure any step that completed concurrently outside onStepEvent is still surfaced cleanly
  for (let idx = 0; idx < run.steps.length; idx += 1) {
    const step = run.steps[idx];
    if (step.status !== 'completed' || emittedCompletedStepIds.has(step.stepId)) continue;
    const meta = stepMetaById.get(step.stepId);
    emittedCompletedStepIds.add(step.stepId);
    emitProgress({
      type: 'step_completed',
      runId: run.id,
      stepIndex: meta?.stepIndex ?? idx,
      stepId: step.stepId,
      label: meta?.label ?? step.name,
      summary: step.summary,
      status: 'completed',
      durationMs: Math.max(0, Math.round(Number(step.durationMs ?? 0))),
      metrics: extractStepMetricsForStream(step.stepId, step.output),
      timestamp: step.completedAt || run.updatedAt || new Date().toISOString(),
    });
  }

  const synthStep = run.steps.find((s) => s.stepId === 'tr_synth');
  const thesisId = String(synthStep?.output?.thesisId || '');
  if (!thesisId) {
    const errMsg = 'Resumed thesis synthesis step completed without returning a thesisId.';
    emitProgress({ type: 'error', error: errMsg, runId: run.id, timestamp: new Date().toISOString() });
    throw new Error(errMsg);
  }

  const thesis =
    getRecentPersistedThesis(principal, thesisId) ?? (await getOrgThesis(principal, thesisId));
  if (!thesis) {
    const errMsg = `Resumed thesis ${thesisId} could not be reloaded from storage.`;
    emitProgress({ type: 'error', error: errMsg, runId: run.id, timestamp: new Date().toISOString() });
    throw new Error(errMsg);
  }

  emitProgress({
    type: 'complete',
    thesis,
    runId: run.id,
    runState: run.state,
    timestamp: new Date().toISOString(),
  });

  return { thesis, runId: run.id, runState: run.state };
}

export async function saveOrgThesis(
  principal: RequestPrincipal,
  thesis: ThesisDocument,
  opts?: { expectedVersion?: number }
): Promise<void> {
  await upsertDomainRecord(principal, THESIS_RECORD_TYPE, thesis.id, thesis, undefined, opts);
  cacheRecentPersistedThesis(principal.orgId, thesis);
}

export async function listOrgTheses(principal: RequestPrincipal): Promise<ThesisDocument[]> {
  const rows = await listDomainRecords<ThesisDocument>(principal, THESIS_RECORD_TYPE);
  return rows.map((r) => r.payload);
}

export async function getOrgThesis(
  principal: RequestPrincipal,
  thesisId: string
): Promise<ThesisDocument | null> {
  if (thesisId === TOYS_REFERENCE_CASE_ID) {
    return getToysReferenceCase();
  }
  const row = await getDomainRecord<ThesisDocument>(principal, THESIS_RECORD_TYPE, thesisId);
  return row?.payload ?? null;
}

export async function deleteOrgThesis(
  principal: RequestPrincipal,
  thesisId: string
): Promise<boolean> {
  if (thesisId === TOYS_REFERENCE_CASE_ID) {
    throw new Error('Cannot delete the isolated read-only Reference Case.');
  }
  invalidateRecentPersistedThesis(principal.orgId, thesisId);
  return deleteDomainRecord(principal, THESIS_RECORD_TYPE, thesisId);
}

export async function cloneReferenceCaseToOrg(
  principal: RequestPrincipal,
  customTitle?: string
): Promise<ThesisDocument> {
  const ref = getToysReferenceCase();
  const now = new Date().toISOString();
  const clonedId = `th_cloned_toys_${crypto.randomBytes(4).toString('hex')}`;
  const cloned: ThesisDocument = {
    ...ref,
    id: clonedId,
    slug: `cloned-toys-thesis-${now.slice(0, 10)}`,
    orgId: principal.orgId,
    title: customTitle?.trim() || `${ref.title} (Workspace Copy)`,
    provenance: 'User-cloned & edited',
    provenanceDisclaimer:
      'User-cloned editable copy derived from the imported Indian Kids’ Toys reference research case (2 Dec 2026). Sauce.vc did not commission or endorse this software.',
    isReferenceCase: false,
    readOnlyReference: false,
    createdBy: principal.email,
    createdAt: now,
    updatedAt: now,
    versionHistory: [
      ...ref.versionHistory,
      {
        version: ref.version + 1,
        updatedAt: now,
        updatedBy: principal.email,
        changeReason: 'Cloned reference research case into private workspace for live editing & re-evaluation',
        topRankedCompanies: ref.companies.slice(0, 5).map((c) => c.companyName),
        expectedMoic: ref.ventureReturns.expectedMoic,
        somBaseRevenue: ref.marketSizing.scenarios[1].somBrandNetRevenue,
        diffSummary: 'Cloned into private org workspace (editable).',
      },
    ],
    version: ref.version + 1,
  };
  await upsertDomainRecord(principal, THESIS_RECORD_TYPE, cloned.id, cloned);
  return cloned;
}

export interface ReevaluateThesisPatch {
  expectedVersion?: number;
  decisionStage?: number;
  rubricCriteria?: RubricCriterion[];
  marketSizingInput?: Partial<MarketSizingInput>;
  unitEconomicsInput?: Partial<UnitEconomicsInput>;
  ventureReturnsInput?: Partial<VentureReturnInput>;
  primaryResearchEntry?: Omit<PrimaryResearchEntry, 'id' | 'addedAt' | 'addedBy'>;
  companyScoreUpdate?: {
    companyId: string;
    scores: Partial<Record<RubricCriterionKey, CriterionScoreValue>>;
  };
  robustnessSeed?: number;
  changeReason?: string;
}

export async function reevaluateOrgThesis(
  principal: RequestPrincipal,
  thesisId: string,
  patch: ReevaluateThesisPatch
): Promise<ThesisDocument> {
  if (thesisId === TOYS_REFERENCE_CASE_ID) {
    throw new Error(
      'READ_ONLY_REFERENCE: Clone the Reference Case into your workspace before saving mutations.'
    );
  }
  const existingRow = await getDomainRecord<ThesisDocument>(principal, THESIS_RECORD_TYPE, thesisId);
  if (!existingRow) throw new Error('Thesis not found or access denied.');
  const existing = existingRow.payload;
  const dbRowVersion = existingRow.version;

  if (
    typeof patch.expectedVersion === 'number' &&
    Number.isFinite(patch.expectedVersion) &&
    existing.version !== patch.expectedVersion
  ) {
    throw new Error(
      `VERSION_CONFLICT: Thesis "${existing.title}" was updated by ${existing.lastEditedByName || existing.lastEditedBy || 'a teammate'} (expected v${patch.expectedVersion}, current v${existing.version}). Reload the latest version before applying changes.`
    );
  }

  const now = new Date().toISOString();
  const changes: string[] = [];

  // 1. Rubric criteria update
  let nextCriteria = existing.rubric.criteria;
  if (Array.isArray(patch.rubricCriteria) && patch.rubricCriteria.length > 0) {
    nextCriteria = normalizeRubricCriteria(patch.rubricCriteria);
    changes.push(
      `Updated rubric weights (${nextCriteria.map((c) => `${c.key}:${c.weightPct}%`).join(', ')})`
    );
  }
  const nextRubric: InvestmentRubric = {
    ...existing.rubric,
    criteria: nextCriteria,
    version: patch.rubricCriteria ? existing.rubric.version + 1 : existing.rubric.version,
    updatedAt: now,
  };

  // 2. Market Sizing recompute
  const nextMsInput: MarketSizingInput = patch.marketSizingInput
    ? {
        ...existing.marketSizing.input,
        ...patch.marketSizingInput,
        tiers: patch.marketSizingInput.tiers ?? existing.marketSizing.input.tiers,
        scenarios: patch.marketSizingInput.scenarios ?? existing.marketSizing.input.scenarios,
      }
    : existing.marketSizing.input;
  const nextMarketSizing = computeMarketSizingModel(nextMsInput);
  const msPop = nextMarketSizing.input.baseMarketRetailValue > 0;
  if (patch.marketSizingInput) {
    changes.push(
      msPop
        ? `Recomputed Market Sizing (Base SOM ${existing.marketSizing.scenarios[1].somBrandNetRevenue} → ${nextMarketSizing.scenarios[1].somBrandNetRevenue})`
        : 'Updated Market Sizing inputs (base TAM still unknown)'
    );
  }

  // 3. Unit Economics recompute — NEVER fabricate grossMarginPct: 100 when COGS/GM is missing!
  const wasUnpopulatedUe =
    existing.unitEconomics.input.netOrderValue === 0 &&
    existing.unitEconomics.input.grossMarginPct === 0;
  const partialUserUeWithoutGm =
    Boolean(patch.unitEconomicsInput) &&
    wasUnpopulatedUe &&
    (patch.unitEconomicsInput?.netOrderValue ?? 0) > 0 &&
    (patch.unitEconomicsInput?.grossMarginPct === undefined ||
      patch.unitEconomicsInput.grossMarginPct <= 0);

  const nextUeInput: UnitEconomicsInput = patch.unitEconomicsInput
    ? {
        ...existing.unitEconomics.input,
        ...patch.unitEconomicsInput,
        ...(partialUserUeWithoutGm
          ? {
              grossMarginPct: 0,
              assumptionDisclosure:
                'Gross margin % / COGS is still unknown (0%) — contribution margin remains uncomputed until audited grossMarginPct is provided; ltv12m reflects unadjusted 12m gross revenue ceiling only.',
            }
          : {}),
      }
    : existing.unitEconomics.input;

  const computedUe = computeUnitEconomicsModel(nextUeInput);
  const uePop =
    nextUeInput.netOrderValue > 0 && nextUeInput.grossMarginPct > 0;
  const nextUnitEconomics: UnitEconomicsModel =
    partialUserUeWithoutGm && nextUeInput.ordersPerCustomer12m > 0
      ? {
          ...computedUe,
          // Keep grossMarginPct=0, contributionBeforeMarketing=0, contributionMarginPct=0, LTV:CAC=0;
          // expose unadjusted 12m gross order value ceiling transparently so partial AOV+repeat updates remain measurable.
          ltv12m: Math.round(nextUeInput.netOrderValue * nextUeInput.ordersPerCustomer12m * 100) / 100,
        }
      : computedUe;

  if (patch.unitEconomicsInput) {
    changes.push(
      uePop
        ? `Recomputed Unit Economics (CM ${nextUnitEconomics.contributionMarginPct}%, LTV:CAC ${nextUnitEconomics.ltvToPaidCac.toFixed(1)}x)`
        : `Updated partial Unit Economics inputs (AOV ${nextUeInput.netOrderValue}, GM unknown — awaiting audited COGS)`
    );
  }

  // 4. Venture Returns recompute
  const nextVrInput: VentureReturnInput = patch.ventureReturnsInput
    ? {
        ...existing.ventureReturns.input,
        ...patch.ventureReturnsInput,
        outcomes: patch.ventureReturnsInput.outcomes ?? existing.ventureReturns.input.outcomes,
      }
    : existing.ventureReturns.input;
  const nextVentureReturns = computeVentureReturnModel(nextVrInput);
  if (patch.ventureReturnsInput) {
    changes.push(
      `Recomputed Venture Returns (Expected MOIC ${existing.ventureReturns.expectedMoic.toFixed(2)}x → ${nextVentureReturns.expectedMoic.toFixed(2)}x)`
    );
  }

  // 5. Company score mutation + live re-ranking
  let nextCompanies = existing.companies.map((c) => structuredClone(c));
  if (patch.companyScoreUpdate) {
    const target = nextCompanies.find((c) => c.id === patch.companyScoreUpdate!.companyId);
    if (target) {
      target.scores = { ...target.scores, ...patch.companyScoreUpdate.scores };
      changes.push(`Updated criterion scores for ${target.companyName}`);
    }
  }
  nextCompanies = rerankCompaniesWithRubric(nextCompanies, nextCriteria);

  // 6. Primary research ingestion -> updates Evidence Register & Primary Research Scorecard!
  // STRICT EPISTEMIC INTEGRITY: status === 'user_verified' ONLY when evidenceTag === 'V' (NEVER for 'F'/'S'/'A').
  const nextPrimaryEntries = [...existing.primaryResearchEntries];
  const nextEvidenceRegister = [...existing.evidenceRegister];
  const nextScorecard = existing.scorecard.map((s) => ({ ...s }));
  if (patch.primaryResearchEntry) {
    const entry: PrimaryResearchEntry = {
      ...patch.primaryResearchEntry,
      id: `pr_${crypto.randomBytes(4).toString('hex')}`,
      addedAt: now,
      addedBy: principal.email,
    };
    nextPrimaryEntries.unshift(entry);
    nextEvidenceRegister.unshift({
      id: `EV-PR-${nextPrimaryEntries.length}`,
      claim: `${entry.title}: ${entry.summary}`,
      tag: entry.evidenceTag,
      source: `Primary Research (${entry.sourceType.replace(/_/g, ' ')}) by ${principal.email}`,
      period: now.slice(0, 10),
      status: entry.evidenceTag === 'V' ? 'user_verified' : 'active',
    });
    const primDim = nextScorecard.find((d) => d.dimension.toLowerCase().includes('primary'));
    if (primDim) {
      primDim.currentScore = Math.min(9, Math.max(primDim.currentScore + 2, 3));
      primDim.note = `${nextPrimaryEntries.length} primary research entry(ies) ingested and audited.`;
    }
    changes.push(`Ingested primary research: "${entry.title}" (${entry.evidenceTag})`);
  }

  // 7. Synchronize compiled financial model bundle (if present) so inputs/unknowns/readiness never drift
  let nextCompiledModel = existing.v4CompiledModel;
  if (
    nextCompiledModel &&
    (patch.marketSizingInput || patch.unitEconomicsInput || patch.ventureReturnsInput)
  ) {
    const clonedBundle = structuredClone(nextCompiledModel);
    const applyCompiledVar = (varName: string, val: number | undefined, allowZero = false) => {
      if (typeof val !== 'number' || !Number.isFinite(val)) return;
      if (!allowZero && val <= 0) return;
      const target = clonedBundle.inputs.find((i) => i.variableName === varName);
      if (target) {
        target.numericValue = val;
        target.epistemicClass = 'user_provided_assumption';
        target.source = `Interactive Financial Lab update by ${principal.email || 'analyst'}`;
        target.assumptionStatus = 'user_provided';
        target.confidence = 70;
        target.lastUpdated = now;
        target.validationWarnings = [];
      }
    };
    if (patch.marketSizingInput) {
      applyCompiledVar('base_market_retail_value', patch.marketSizingInput.baseMarketRetailValue);
      applyCompiledVar('target_revenue_scale', patch.marketSizingInput.targetBrandNetRevenue);
      if (patch.marketSizingInput.scenarios?.[1]?.cagrPct) {
        applyCompiledVar('market_cagr_pct', patch.marketSizingInput.scenarios[1].cagrPct);
      }
    }
    if (patch.unitEconomicsInput) {
      applyCompiledVar('net_order_value', patch.unitEconomicsInput.netOrderValue);
      applyCompiledVar('gross_margin_pct', patch.unitEconomicsInput.grossMarginPct);
      applyCompiledVar('paid_cac', patch.unitEconomicsInput.paidCac);
      applyCompiledVar('organic_share_pct', patch.unitEconomicsInput.organicSharePct, true);
      applyCompiledVar('orders_per_customer_12m', patch.unitEconomicsInput.ordersPerCustomer12m);
    }
    if (patch.ventureReturnsInput) {
      applyCompiledVar('entry_post_money', patch.ventureReturnsInput.entryPostMoney);
      applyCompiledVar('check_size', patch.ventureReturnsInput.checkSize);
    }

    clonedBundle.compiledAt = now;
    clonedBundle.unknownVariables = clonedBundle.inputs
      .filter((i) => i.numericValue === null || i.assumptionStatus === 'unknown')
      .map((i) => i.variableName);
    clonedBundle.unknownVariablesCount = clonedBundle.unknownVariables.length;
    clonedBundle.researchedVariablesCount = clonedBundle.inputs.filter(
      (i) => i.assumptionStatus === 'researched'
    ).length;
    clonedBundle.userProvidedVariablesCount = clonedBundle.inputs.filter(
      (i) => i.assumptionStatus === 'user_provided'
    ).length;
    clonedBundle.explicitScenarioVariablesCount = clonedBundle.inputs.filter(
      (i) => i.assumptionStatus === 'explicit_scenario_assumption'
    ).length;

    const missingInSection = (sec: 'market_sizing' | 'unit_economics' | 'venture_returns') =>
      clonedBundle.inputs
        .filter((i) => i.modelSection === sec && (i.numericValue === null || i.assumptionStatus === 'unknown'))
        .map((i) => i.variableName);
    const msMissing = missingInSection('market_sizing');
    const ueMissing = missingInSection('unit_economics');
    const vrMissing = missingInSection('venture_returns');

    clonedBundle.sectionReadiness = {
      marketSizing: {
        computable: msPop,
        missingVariables: msMissing,
        warning: msMissing.length > 0 ? `${msMissing.length} market variable(s) still unverified.` : undefined,
      },
      unitEconomics: {
        computable: uePop,
        missingVariables: ueMissing,
        warning: ueMissing.length > 0 ? `${ueMissing.length} unit-economics variable(s) still unverified.` : undefined,
      },
      ventureReturns: {
        computable: nextVentureReturns.input.entryPostMoney > 0,
        missingVariables: vrMissing,
      },
    };
    clonedBundle.deterministicOutputs = {
      marketSizingSummary: {
        baseTamRetail: msPop ? nextMarketSizing.input.baseMarketRetailValue : null,
        horizonTamRetail: msPop ? nextMarketSizing.scenarios[1].tamHorizonRetail : null,
        horizonSamRetail: msPop ? nextMarketSizing.scenarios[1].samHorizonRetail : null,
        baseLeaderSomNetRevenue: msPop ? nextMarketSizing.scenarios[1].somBrandNetRevenue : null,
        shareSamLikeForLikePct: msPop ? nextMarketSizing.scenarios[1].shareSamLikeForLikePct : null,
      },
      unitEconomicsSummary: {
        contributionBeforeMarketing: uePop ? nextUnitEconomics.contributionBeforeMarketing : null,
        contributionMarginPct: uePop ? nextUnitEconomics.contributionMarginPct : null,
        blendedCac: uePop ? nextUnitEconomics.blendedCac : null,
        ltv12m: uePop ? nextUnitEconomics.ltv12m : null,
        ltvToPaidCac: uePop ? nextUnitEconomics.ltvToPaidCac : null,
        ltvToBlendedCac: uePop ? nextUnitEconomics.ltvToBlendedCac : null,
        breakEvenOrdersPaid: uePop ? nextUnitEconomics.breakEvenOrdersPaid : null,
        paybackMonthsBlended: uePop ? nextUnitEconomics.paybackMonthsBlended : null,
      },
      ventureReturnsSummary: {
        initialOwnershipPct: nextVentureReturns.initialOwnershipPct,
        expectedMoic: nextVentureReturns.expectedMoic,
        expectedProceeds: nextVentureReturns.expectedProceeds,
        probabilitySumPct: nextVentureReturns.probabilitySumPct,
        probabilityValid: nextVentureReturns.probabilityValid,
      },
    };
    nextCompiledModel = clonedBundle;
  }

  // 8. Robustness Lab recompute
  const nextRobustness = runRobustnessLaboratory({
    companies: nextCompanies,
    baseCriteria: nextCriteria,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    marketSizing: nextMarketSizing,
    seed: patch.robustnessSeed ?? existing.robustnessLab.seed,
    iterations: existing.robustnessLab.iterations,
  });

  // 9. Refresh V5 Mandate Alignment, Mandate-Gated Assassination/Verdict, Devil's Advocate & Quality Audit
  //    so tabs NEVER contradict each other after Financial Lab, rubric, or primary-research edits!
  const vertical =
    existing.v4ResearchPlan?.vertical ??
    existing.v5ResearchDepth?.vertical ??
    classifyIndustryVerticalV4(existing.industry, existing.subSector);
  const activeFundDna = await getActiveFundDnaMandate(principal).catch(() => null);

  const nextMandateAlignment = evaluateMandateAlignmentV5({
    industry: existing.industry,
    geography: existing.geography,
    vertical,
    archetype: existing.businessModelArchetype,
    fundParameters: nextRubric.fundParameters,
    fundDnaMandate: activeFundDna,
    rubric: nextRubric,
    unitEconomics: uePop ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    companies: nextCompanies,
  });

  const rawAssassination = await runThesisAssassination({
    industry: existing.industry,
    geography: existing.geography,
    researchMode: existing.researchMode ?? 'deep_research',
    priorConviction: existing.executiveSummary.convictionLevel,
    researchPlan: existing.v4ResearchPlan,
    compiledModel: nextCompiledModel,
    marketSizing: msPop ? nextMarketSizing : null,
    unitEconomics: uePop ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    fundParameters: nextRubric.fundParameters,
    retrievedSources: existing.v4ResearchExecution?.deduplication.canonicalItems ?? [],
    enableLiveCounterSearch: false,
    disableLiveLlm: true,
  });

  const nextDevilsAdvocate = buildDevilsAdvocateReviewV5({
    industry: existing.industry,
    geography: existing.geography,
    researchMode: existing.researchMode ?? 'deep_research',
    priorConviction: existing.executiveSummary.convictionLevel,
    researchPlan: existing.v4ResearchPlan,
    compiledModel: nextCompiledModel,
    marketSizing: msPop ? nextMarketSizing : null,
    unitEconomics: uePop ? nextUnitEconomics : null,
    ventureReturns: nextVentureReturns,
    fundParameters: nextRubric.fundParameters,
    retrievedSources: existing.v4ResearchExecution?.deduplication.canonicalItems ?? [],
    assassination: rawAssassination,
    voiPlan: existing.v4InformationValue,
    companies: nextCompanies,
    mandateAlignment: nextMandateAlignment,
  });

  const {
    effectiveVerdict: nextInvestabilityVerdict,
    effectiveAssassination: nextAssassination,
  } = applyMandateAndDevilsAdvocateVerdictGate({
    assassination: rawAssassination,
    mandateAlignment: nextMandateAlignment,
    devilsAdvocate: nextDevilsAdvocate,
  });

  // Refresh v5ResearchDepth epistemic breakdown if present (strictly tag === 'V' for verifiedFacts)
  const nextResearchDepth = existing.v5ResearchDepth
    ? {
        ...existing.v5ResearchDepth,
        epistemicBreakdown: (() => {
          let verifiedFacts = 0;
          let estimates = 0;
          let assumptions = 0;
          let opinions = 0;
          let unknowns = nextCompiledModel?.unknownVariables.length ?? 0;
          for (const ev of nextEvidenceRegister) {
            if (ev.tag === 'V') verifiedFacts += 1;
            else if (ev.tag === 'F' || ev.tag === 'S') estimates += 1;
            else if (ev.tag === 'A' || ev.tag === 'H') assumptions += 1;
            else if (ev.tag === 'I') opinions += 1;
            else unknowns += 1;
          }
          if (nextCompiledModel) {
            assumptions +=
              (nextCompiledModel.userProvidedVariablesCount ?? 0) +
              (nextCompiledModel.explicitScenarioVariablesCount ?? 0);
          }
          return { verifiedFacts, estimates, assumptions, opinions, unknowns };
        })(),
      }
    : undefined;

  const nextVersion = existing.version + 1;
  const diffSummary =
    changes.length > 0 ? changes.join(' | ') : patch.changeReason || `Re-evaluated thesis v${nextVersion}.`;
  const sym = nextRubric.fundParameters.currencySymbol;
  const unit = nextRubric.fundParameters.unitLabel;

  const updated: ThesisDocument = {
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
    primaryResearchEntries: nextPrimaryEntries,
    evidenceRegister: nextEvidenceRegister,
    scorecard: nextScorecard,
    v4CompiledModel: nextCompiledModel,
    v4Assassination: nextAssassination,
    v5MandateAlignment: nextMandateAlignment,
    v5DevilsAdvocate: nextDevilsAdvocate,
    v5ResearchDepth: nextResearchDepth,
    consumerEvidence:
      nextPrimaryEntries.length > 0
        ? {
            ...existing.consumerEvidence,
            primaryResearchStatusBanner: `PRIMARY RESEARCH ACTIVE: ${nextPrimaryEntries.length} primary research record(s) ingested and integrated into Thesis v${nextVersion}.`,
          }
        : existing.consumerEvidence,
    executiveSummary: {
      ...existing.executiveSummary,
      convictionLevel: nextAssassination.revisedConviction || existing.executiveSummary.convictionLevel,
      headlineMetricSummary: [
        {
          label: `${nextMarketSizing.input.horizonYear} Base Leader SOM`,
          value: msPop
            ? `${sym}${nextMarketSizing.scenarios[1].somBrandNetRevenue.toLocaleString()} ${unit}`
            : 'UNKNOWN',
          tag: msPop ? 'I' : 'U',
        },
        {
          label: `Share of SAM for ${sym}${nextMarketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit}`,
          value: msPop
            ? `${nextMarketSizing.scenarios[1].shareSamLikeForLikePct}% (Base LFL)`
            : 'UNKNOWN',
          tag: msPop ? 'I' : 'U',
        },
        {
          label: 'Pre-Marketing Contribution',
          value: uePop
            ? `${nextUnitEconomics.contributionMarginPct}% (${sym}${nextUnitEconomics.contributionBeforeMarketing.toFixed(0)})`
            : 'UNKNOWN',
          tag: uePop ? (nextPrimaryEntries.length > 0 ? 'F' : 'A') : 'U',
        },
        {
          label: `Weighted MOIC @ ${sym}${nextVentureReturns.input.entryPostMoney} ${unit}`,
          value: `${nextVentureReturns.expectedMoic.toFixed(2)}x`,
          tag: 'A',
        },
      ],
    },
    versionHistory: [
      ...existing.versionHistory,
      {
        version: nextVersion,
        updatedAt: now,
        updatedBy: principal.email,
        changeReason: patch.changeReason || diffSummary,
        topRankedCompanies: nextCompanies.slice(0, 5).map((c) => c.companyName),
        expectedMoic: nextVentureReturns.expectedMoic,
        somBaseRevenue: msPop ? nextMarketSizing.scenarios[1].somBrandNetRevenue : 0,
        diffSummary,
      },
    ],
    lastEditedBy: principal.email || principal.userId,
    lastEditedByName: principal.displayName || principal.email || 'Analyst',
    decisionStage:
      typeof patch.decisionStage === 'number' && patch.decisionStage >= 1 && patch.decisionStage <= 8
        ? Math.floor(patch.decisionStage)
        : existing.decisionStage,
  };

  updated.analystIcPrepPack = buildAnalystIcPrepPack(updated);
  updated.v5QualityAudit = evaluateResearchQualityGateV5(updated);

  await upsertDomainRecord(
    principal,
    THESIS_RECORD_TYPE,
    updated.id,
    updated,
    existingRow.restrictedRoomId,
    { expectedVersion: dbRowVersion }
  );
  cacheRecentPersistedThesis(principal.orgId, updated, existingRow.restrictedRoomId);
  return updated;
}
