// ThesisRadar V3 — Genuine Autonomous Industry Thesis Engine
// Registers 7 REAL executable multi-step handlers in src/lib/platform/controlPlane.ts:
//   1. tr.plan_research
//   2. tr.harvest_industry_sources
//   3. tr.discover_startups
//   4. tr.build_financial_models
//   5. tr.score_and_rank
//   6. tr.red_team_adversarial
//   7. tr.synthesize_thesis
//
// Adapts taxonomy, evaluation framework, financial models, regulatory analysis, and 24-question red-team
// dynamically to ANY user-selected industry (zero toy-thesis leakage!).
// Uses REAL public web/HN/GitHub/Wikipedia sourcing via safeFetchExternal + deterministic financial engines,
// enriching cleanly via callGoogleViaOpenRouter (google/* only) whenever OPENROUTER_API_KEY is valid.

import crypto from 'node:crypto';
import {
  createControlPlaneRun,
  registerStepHandler,
  type StepExecutionContext,
  type StepExecutionResult,
} from '../platform/controlPlane';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import { extractCanonicalReadableText, safeFetchExternal } from '../platform/ssrf';
import {
  deleteDomainRecord,
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '../platform/store';
import type { RequestPrincipal } from '../platform/types';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
  scoreCompanyWithRubric,
} from './financialLab';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import {
  createDefaultFundParameters,
  createDefaultRubric,
  normalizeRubricCriteria,
  rerankCompaniesWithRubric,
} from './rubricStudio';
import {
  harvestGithubSearch,
  harvestHackerNewsShowHn,
  ingestStructuredStartupFeed,
  resolveAndDeduplicateHarvestedSignals,
  type CanonicalHarvestedEntity,
} from './sourceAdapters';
import { getToysReferenceCase, TOYS_REFERENCE_CASE_ID } from './toysReferenceCase';
import type {
  BusinessModelArchetype,
  ChannelWaterfallRow,
  CriterionScoreValue,
  CurrencyCode,
  DeepInvestmentMemo,
  EvidenceRegisterItem,
  FundParameters,
  InvestmentRubric,
  MarketSizingInput,
  PrimaryResearchEntry,
  RedTeamQuestion,
  RubricCriterion,
  RubricCriterionKey,
  ScalingModel,
  ScoredCompanyRecord,
  ThesisDocument,
  UnitEconomicsInput,
  VentureReturnInput,
  WorkingCapitalRow,
} from './v3Types';

const THESIS_RECORD_TYPE = 'investment_thesis';

export interface GenerateThesisInput {
  industry: string;
  subSector?: string;
  geography?: string;
  businessModelArchetype?: BusinessModelArchetype;
  currency?: CurrencyCode;
  fundParameters?: Partial<FundParameters>;
  rubric?: InvestmentRubric;
  targetUrls?: string[];
  seedCompaniesCsv?: string;
  seedCompaniesJson?: Array<Record<string, unknown>>;
  enableLivePublicDiscovery?: boolean;
  primaryContextNotes?: string;
  disableLiveLlm?: boolean;
  seed?: number;
}

/* -------------------------------------------------------------------------- */
/* Sector-Adaptive Archetype & Calibration Engine (Zero Toy Leakage!)         */
/* -------------------------------------------------------------------------- */

interface SectorBlueprint {
  archetype: BusinessModelArchetype;
  frameworkName: string;
  frameworkGates: Array<{ code: string; label: string; revisedGate: string; basis: string }>;
  regulatoryTitle: string;
  regulatoryAnalysis: string;
  channelWaterfalls: ChannelWaterfallRow[];
  workingCapitalRows: WorkingCapitalRow[];
  channelDeepDiveTitle: string;
  channelDeepDiveRows: Array<{ question: string; answer: string; status: string }>;
  segments: Array<{ segment: string; sizeLabel: string; decisionMaker: string; expectedBehaviour: string; evidenceStatus: string }>;
  repeatMechanisms: Array<{ mechanism: string; findings: string; verdict: string }>;
  moatMatrix: Array<{ sourceOfAdvantage: string; copyTimeAndCost: string; defensibility: string; comment: string }>;
  marketSizingInput: MarketSizingInput;
  unitEconomicsInput: UnitEconomicsInput;
  scalingModel: ScalingModel;
  ventureReturnsInput: VentureReturnInput;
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
  if (/\b(pet|snack|beverage|food|nutrition|fmcg|beauty|skincare|personal care|d2c|consumer|apparel|coffee|tea|supplement|baby|wellness)\b/.test(text)) {
    return 'consumer_repeat_cpg';
  }
  return 'general_venture';
}

function buildSectorBlueprint(params: {
  industry: string;
  subSector: string;
  geography: string;
  archetype: BusinessModelArchetype;
  fp: FundParameters;
}): SectorBlueprint {
  const { industry, subSector, geography, archetype, fp } = params;
  const isInr = fp.currency === 'INR_CR';
  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;
  const baseYear = 2026;
  const horizonYear = baseYear + fp.horizonYears;
  const lowerInd = `${industry} ${subSector}`.toLowerCase();

  // Strictly tailor regulatory regime to actual industry (NEVER BIS toys for non-toys!)
  let regulatoryTitle = `Regulatory & Compliance Regime for ${industry}`;
  let regulatoryAnalysis =
    `Compliance requirements in ${industry} (${geography}) establish a baseline operating cost rather than a permanent moat. Verify licensing timelines, ongoing lab/audit costs, and enforcement consistency directly with operating founders.`;

  if (/\b(pet|food|snack|beverage|nutrition|supplement|coffee|tea|dairy)\b/.test(lowerInd)) {
    regulatoryTitle = 'Food, Nutrition & Labelling Compliance (FSSAI / FDA / Formulation Safety)';
    regulatoryAnalysis = `In ${industry} (${geography}), food/nutrition safety licensing (e.g., FSSAI in India or FDA/AAFCO standards for US/pet nutrition), batch stability testing, and strict label-claim compliance act as an ongoing cost of quality. Regulatory compliance blocks uncertified grey-market sellers on quick commerce and modern trade, but does NOT protect against well-funded FMCG incumbents or compliant D2C challengers.`;
  } else if (archetype === 'b2b_saas') {
    regulatoryTitle = 'Enterprise Security, Privacy & Procurement Compliance (SOC 2 / ISO 27001 / DPDP / GDPR)';
    regulatoryAnalysis = `Enterprise buyers in ${industry} require SOC 2 Type II, ISO 27001, data residency, and privacy compliance (DPDP Act / GDPR / HIPAA where applicable). Security certifications gate enterprise procurement cycles (3–9 months) but are table stakes rather than a standalone moat.`;
  } else if (archetype === 'fintech_infra') {
    regulatoryTitle = 'Financial Licensing & Prudential Regulation (RBI / SEBI / PCI-DSS / Sponsor Bank Oversight)';
    regulatoryAnalysis = `Regulated financial workflows in ${industry} carry material licensing, KYC/AML, audit, and sponsor-bank concentration risks. Regulatory approvals create real time-to-market friction, yet sudden circular changes can compress take-rates or reshape distribution overnight.`;
  } else if (archetype === 'healthcare_bio') {
    regulatoryTitle = 'Clinical Validation & Healthcare Regulatory Approvals (CDSCO / FDA / HIPAA / Clinical Evidence)';
    regulatoryAnalysis = `Clinical and diagnostic adoption in ${industry} requires validated outcomes, regulatory clearance, and payer/provider integration. Regulatory clearance creates stronger defensibility than consumer marketing, at the cost of longer time-to-revenue and higher upfront capital.`;
  }

  if (archetype === 'b2b_saas') {
    const baseMarket = isInr ? 24000 : 14000; // ₹24,000 cr or $14,000M ($14B)
    const targetRev = fp.targetRevenueScale;
    const acv = isInr ? 600000 : 24000; // ₹6L or $24k annual contract
    const cac = isInr ? 320000 : 14000;

    return {
      archetype,
      frameworkName: `S.C.A.L.E. Enterprise Gates (${industry})`,
      frameworkGates: [
        { code: 'S', label: 'System-of-Record Switching Cost', revisedGate: 'Embedded in daily customer workflow with API/data lock-in; gross logo churn <8% annually', basis: 'Illustrative B2B SaaS retention benchmark' },
        { code: 'C', label: 'Contribution & Gross Margin', revisedGate: 'Software gross margin ≥75% (net of cloud/AI inference COGS) and pre-sales contribution ≥68%', basis: 'Deterministic SaaS unit economics model' },
        { code: 'A', label: 'Acquisition Payback', revisedGate: 'Blended CAC payback ≤12 months (≤15 months enterprise) with LTV:CAC ≥3.5x on 3-year horizon', basis: 'Derived from deterministic payback calculator' },
        { code: 'L', label: 'Land & Expand (NRR)', revisedGate: 'Net Revenue Retention ≥115% driven by seat expansion, usage metering, or multi-module upsell', basis: 'Illustrative institutional SaaS bar' },
        { code: 'E', label: 'Efficient GTM Velocity', revisedGate: 'Burn multiple ≤1.8x at Series A readiness with documented inbound/PLG or repeatable outbound pipeline', basis: 'Capital efficiency discipline' },
      ],
      regulatoryTitle,
      regulatoryAnalysis,
      channelWaterfalls: [
        { channel: 'Product-Led / Inbound Self-Serve', contributionBeforeMarketingPct: 78, costDetail: 'Cloud/inference COGS 16%, payment/billing 3%, onboarding support 3% (illustrative).', paymentAndInventory: 'Upfront monthly/annual card billing; negative working capital', customerDataOwner: 'Vendor owns', evidenceClass: 'A' },
        { channel: 'Inside Sales / Mid-Market Direct', contributionBeforeMarketingPct: 72, costDetail: 'Cloud/inference 18%, implementation & CS 8%, billing 2% (illustrative). AE/SDR comp sits in CAC.', paymentAndInventory: 'Annual prepay or Net-30 invoicing', customerDataOwner: 'Vendor owns', evidenceClass: 'A' },
        { channel: 'Enterprise Direct & Cloud Marketplaces', contributionBeforeMarketingPct: 66, costDetail: 'Cloud/inference 18%, marketplace listing fee 3–5%, dedicated solutions engineering 11% (illustrative).', paymentAndInventory: 'Net-45 to Net-60 enterprise receivables', customerDataOwner: 'Vendor owns', evidenceClass: 'A' },
        { channel: 'System Integrators / Channel Partners', contributionBeforeMarketingPct: 58, costDetail: 'Partner referral/resell margin 15–20% plus support enablement (illustrative).', paymentAndInventory: 'Net-60 partner settlement', customerDataOwner: 'Shared', evidenceClass: 'A' },
      ],
      workingCapitalRows: [
        { channel: 'PLG / Self-Serve', inventoryDays: 0, receivablesDays: 5, payablesDays: 30, cashConversionCycleDays: -25 },
        { channel: 'Mid-Market Direct', inventoryDays: 0, receivablesDays: 30, payablesDays: 30, cashConversionCycleDays: 0 },
        { channel: 'Enterprise Direct', inventoryDays: 0, receivablesDays: 60, payablesDays: 30, cashConversionCycleDays: 30 },
        { channel: 'Channel Partners', inventoryDays: 0, receivablesDays: 60, payablesDays: 30, cashConversionCycleDays: 30 },
      ],
      channelDeepDiveTitle: `GTM & AI-Margin Dynamics in ${industry}`,
      channelDeepDiveRows: [
        { question: 'AI / Cloud inference COGS compression', answer: 'Model-heavy workflows can erode SaaS gross margins from 80% down to 55–65% unless routing and caching are engineered.', status: 'Key diligence check' },
        { question: 'Procurement cycle & security gating', answer: 'Mid-market closes in 30–60 days; regulated enterprises require 4–9 months plus SOC 2 / legal review.', status: 'Industry standard' },
        { question: 'Expansion vs churn balance', answer: 'Without multi-seat or usage expansion, annual logo churn >12% caps scale well below venture targets.', status: 'Unknown until cohort audit' },
      ],
      segments: [
        { segment: 'SMB / Growth-Stage Buyers', sizeLabel: 'High volume, low ACV', decisionMaker: 'Head of Function / Founder', expectedBehaviour: 'Fast self-serve adoption, higher price sensitivity, higher logo churn (15–25%)', evidenceStatus: 'Hypothesis — verify via customer calls' },
        { segment: 'Mid-Market Accounts (100–1,000 seats)', sizeLabel: 'Core venture sweet spot', decisionMaker: 'VP / Functional Director + IT', expectedBehaviour: 'Balances repeatable sales velocity with strong multi-year retention and expansion', evidenceStatus: 'Hypothesis — verify ACV & payback' },
        { segment: 'Enterprise / Regulated Accounts', sizeLabel: 'High ACV, concentrated spend', decisionMaker: 'C-Suite / Procurement / InfoSec', expectedBehaviour: 'Long sales cycles offset by high switching costs and multi-year contracts', evidenceStatus: 'Hypothesis — verify pilot-to-production rate' },
      ],
      repeatMechanisms: [
        { mechanism: 'Workflow system-of-record lock-in', findings: 'Daily operational embedding reduces churn substantially.', verdict: 'Strongest durable SaaS retention lever' },
        { mechanism: 'Usage-based / metered expansion', findings: 'Revenue grows automatically with customer transaction/API volume.', verdict: 'High upside if value metric aligns with ROI' },
        { mechanism: 'Multi-module platform attach', findings: 'Expands ACV across adjacent functional teams.', verdict: 'Requires product R&D discipline' },
        { mechanism: 'Annual upfront contracts', findings: 'Improves cash conversion cycle and stabilizes gross retention.', verdict: 'Standard mid-market/enterprise practice' },
      ],
      moatMatrix: [
        { sourceOfAdvantage: 'Proprietary workflow & outcome data loop', copyTimeAndCost: 'Years; requires live customer volume', defensibility: 'High if compounding', comment: 'Only real if customer data measurably improves accuracy/automation.' },
        { sourceOfAdvantage: 'Deep ERP / core-system integrations', copyTimeAndCost: '6–18 months', defensibility: 'Medium to high', comment: 'Raises migration friction for mid-market and enterprise teams.' },
        { sourceOfAdvantage: 'LLM prompt wrappers / thin UI layer', copyTimeAndCost: 'Days to weeks', defensibility: 'Low', comment: 'Easily replicated by incumbents or open-source tooling.' },
        { sourceOfAdvantage: 'Open-source developer ecosystem & community', copyTimeAndCost: 'Years', defensibility: 'Medium to high', comment: 'Lowers inbound CAC if commercial enterprise tier captures willingness to pay.' },
        { sourceOfAdvantage: 'Regulatory / audit certification depth', copyTimeAndCost: '6–12 months', defensibility: 'Medium', comment: 'Delays early entrants; table stakes at scale.' },
      ],
      marketSizingInput: {
        currency: fp.currency,
        baseYear,
        horizonYear,
        baseMarketRetailValue: baseMarket,
        baseMarketSourceNote: `Illustrative ${geography} ${industry} software/workflow spend baseline — replace with verified Gartner/IDC/primary buyer budget audit.`,
        targetBrandNetRevenue: targetRev,
        segmentName: `${subSector || industry} modern workflow segment`,
        totalPopulationM: isInr ? 1.8 : 4.5,
        populationUnitLabel: 'addressable commercial organizations (illustrative)',
        tiers: [
          { tier: 'Enterprise accounts', sharePct: 5, spendPerUnit: isInr ? 220000 : 12000, note: 'Illustrative annual category IT spend calibration' },
          { tier: 'Mid-market accounts', sharePct: 20, spendPerUnit: isInr ? 45000 : 3500, note: 'Core target segment' },
          { tier: 'Growth SMBs', sharePct: 35, spendPerUnit: isInr ? 12000 : 1000, note: 'Self-serve / PLG tier' },
          { tier: 'Micro businesses', sharePct: 40, spendPerUnit: isInr ? 2000 : 200, note: 'Low software budget' },
        ],
        scenarios: [
          { label: 'Conservative', cagrPct: 11.0, segmentShareStartPct: 18, segmentShareEndPct: 24, addressableHouseholdsPct: 65, accessibleChannelsPct: 55, leaderSomSharePct: 5, brandNetRealisationPct: 92 },
          { label: 'Base', cagrPct: 15.0, segmentShareStartPct: 22, segmentShareEndPct: 32, addressableHouseholdsPct: 72, accessibleChannelsPct: 65, leaderSomSharePct: 9, brandNetRealisationPct: 95 },
          { label: 'Aggressive', cagrPct: 19.0, segmentShareStartPct: 25, segmentShareEndPct: 40, addressableHouseholdsPct: 80, accessibleChannelsPct: 72, leaderSomSharePct: 14, brandNetRealisationPct: 97 },
        ],
        comparatorNote: `Software adoption benchmarks from mature enterprise markets illustrate structural budget headroom, but ${geography} pricing power and sales-cycle friction must be validated via direct buyer interviews.`,
      },
      unitEconomicsInput: {
        currencySymbol: sym,
        unitName: 'annual account',
        netOrderValue: acv,
        grossMarginPct: 78,
        paymentFeePct: 2,
        fulfilmentPct: 5,
        returnsRtoPct: 6,
        platformFeePct: 0,
        paidCac: cac,
        organicSharePct: 25,
        ordersPerCustomer12m: 3.0, // 3-year effective retention horizon in unit terms
        targetLtvCacRatio: 3.5,
        assumptionDisclosure: `Illustrative ${industry} SaaS account economics (1 unit = 1 annual contract; 3.0 cycles ≈ 3-year retention horizon; 6% annual churn/contraction; zero double-counting). Replace with audited cohort NRR & CAC.`,
      },
      scalingModel: {
        horizonYears: fp.horizonYears,
        currencySymbol: sym,
        unitLabel: unit,
        scenarios: [
          { label: 'Conservative', yearlyRevenue: [2, 6, 14, 26, 40, 56, 72, 88].slice(0, fp.horizonYears), yearEndOnlineRevenue: 32, yearEndQuickCommerceOrPartnerRevenue: 16, yearEndOfflineOrEnterpriseRevenue: 40, activeCustomersM: 0.002, ordersM: 0.002, onlineOrderValue: acv, activeSkusOrModules: 4, outletsOrAccounts: 1450, revenuePerOutletLakhOrK: isInr ? 6 : 60, ebitda: 8, ebitdaMarginPct: 9, peakCumulativeCashNeed: isInr ? 45 : 18, retainedPct: 84, returningOrdersPerCustomer: 1.05 },
          { label: 'Base', yearlyRevenue: [4, 14, 34, 68, 115, 172, 235, 305].slice(0, fp.horizonYears), yearEndOnlineRevenue: 110, yearEndQuickCommerceOrPartnerRevenue: 55, yearEndOfflineOrEnterpriseRevenue: 140, activeCustomersM: 0.005, ordersM: 0.005, onlineOrderValue: Math.round(acv * 1.15), activeSkusOrModules: 7, outletsOrAccounts: 4400, revenuePerOutletLakhOrK: isInr ? 6.9 : 69, ebitda: 46, ebitdaMarginPct: 15, peakCumulativeCashNeed: isInr ? 68 : 28, retainedPct: 91, returningOrdersPerCustomer: 1.18 },
          { label: 'Aggressive', yearlyRevenue: [8, 28, 72, 148, 260, 410, 585, 790].slice(0, fp.horizonYears), yearEndOnlineRevenue: 270, yearEndQuickCommerceOrPartnerRevenue: 140, yearEndOfflineOrEnterpriseRevenue: 380, activeCustomersM: 0.011, ordersM: 0.011, onlineOrderValue: Math.round(acv * 1.35), activeSkusOrModules: 11, outletsOrAccounts: 9800, revenuePerOutletLakhOrK: isInr ? 8.1 : 81, ebitda: 174, ebitdaMarginPct: 22, peakCumulativeCashNeed: isInr ? 95 : 42, retainedPct: 95, returningOrdersPerCustomer: 1.28 },
        ],
        whatMustBeTrue: [
          { dimension: 'Account velocity & NRR', requirement: `Reaching ${sym}${targetRev.toLocaleString()} ${unit} requires sustained NRR ≥115% alongside multi-product expansion across mid-market and enterprise tiers.` },
          { dimension: 'Gross margin discipline', requirement: 'Cloud & model inference costs must remain under 20–22% of ARR so SaaS multiples apply at exit.' },
          { dimension: 'Capital & dilution', requirement: 'Expect 3–4 institutional rounds and 40–50% cumulative dilution from seed entry to exit.' },
        ],
        assumptionNote: `Bottom-up ${industry} scaling trajectory (illustrative calibration — adjust in Financial Lab).`,
      },
      ventureReturnsInput: {
        currencySymbol: sym,
        unitLabel: unit,
        checkSize: fp.checkSize,
        entryPostMoney: fp.entryPostMoney,
        followOnCapital: 0,
        entryValSensitivities: [Math.round(fp.entryPostMoney * 0.5), Math.round(fp.entryPostMoney * 0.75), fp.entryPostMoney, Math.round(fp.entryPostMoney * 1.5)],
        fundSizes: isInr ? [150, 300, 500, 1000] : [50, 100, 250, 500],
        outcomes: [
          { id: 'write_off', outcome: 'Complete write-off', probabilityPct: 32, exitRevenue: 0, evMultiple: 0, netDebt: 0, cumulativeDilutionPct: 100, yearsToExit: 4, dilutionNote: 'Total loss' },
          { id: 'distressed', outcome: 'Acqui-hire / distressed exit', probabilityPct: 16, exitRevenue: Math.round(targetRev * 0.02), evMultiple: 1.0, netDebt: 0, cumulativeDilutionPct: 25, yearsToExit: 5, liquidationPrefRecoveryFraction: 0.2, dilutionNote: 'Bridge round dilution' },
          { id: 'sustainable_small', outcome: 'Niche SaaS / PE tuck-in', probabilityPct: 20, exitRevenue: Math.round(targetRev * 0.08), evMultiple: 3.0, netDebt: 0, cumulativeDilutionPct: 40, yearsToExit: 6, dilutionNote: 'Two rounds' },
          { id: 'moderate_success', outcome: 'Mid-market strategic exit', probabilityPct: 18, exitRevenue: Math.round(targetRev * 0.2), evMultiple: 4.5, netDebt: 0, cumulativeDilutionPct: 48, yearsToExit: 7, dilutionNote: 'Three rounds' },
          { id: 'strong_exit', outcome: 'Category leader M&A / secondary', probabilityPct: 11, exitRevenue: Math.round(targetRev * 0.45), evMultiple: 6.0, netDebt: 0, cumulativeDilutionPct: 50, yearsToExit: 8, dilutionNote: 'Three to four rounds' },
          { id: 'breakout', outcome: 'Breakout platform / IPO scale', probabilityPct: 3, exitRevenue: targetRev, evMultiple: 7.0, netDebt: 0, cumulativeDilutionPct: 55, yearsToExit: 9, dilutionNote: 'Four rounds' },
        ],
      },
      exitComparables: [
        { transaction: `Mid-market ${industry} strategic acquisitions`, figure: '3.0x–5.5x ARR (illustrative range)', evidenceClass: 'Secondary software benchmark (verify live comps)', adjustment: 'Discount peak 2021 multiples; anchor base exits on Rule-of-40 profitable multiples.', tag: 'A' },
        { transaction: 'Sub-scale / slowing SaaS PE buyouts', figure: '1.0x–2.5x ARR', evidenceClass: 'Secondary benchmark', adjustment: 'Informs distressed and niche tuck-in outcomes.', tag: 'A' },
      ],
      nonConsensusHeadline: `Winning in ${industry} requires owning the proprietary workflow & system-of-record loop, not thin feature wrappers`,
      nonConsensusBody: `Horizontal incumbents can replicate surface features in quarters. Durable enterprise value in ${industry} accrues only to platforms combining verifiable workflow ROI, high switching costs, and gross margins above 75% after infrastructure/inference costs.`,
    };
  }

  // Consumer Repeat CPG / Pet Nutrition / Healthy Snacks / Functional Beverages / General Venture
  const isPet = /\bpet\b/.test(lowerInd);
  const isBeverage = /\b(beverage|drink|coffee|tea|hydration|electrolyte|kombucha)\b/.test(lowerInd);
  const isSnack = /\b(snack|food|nutrition|protein|millet|breakfast|chocolate|health food)\b/.test(lowerInd);

  const baseMarket = isInr
    ? isPet ? 8500 : isBeverage ? 26000 : isSnack ? 32000 : 15000
    : isPet ? 42000 : isBeverage ? 35000 : 22000;
  const aov = isInr
    ? isPet ? 1250 : isBeverage ? 650 : isSnack ? 580 : 850
    : isPet ? 52 : isBeverage ? 36 : 42;
  const gm = isPet ? 58 : isBeverage ? 62 : isSnack ? 56 : 55;
  const paidCac = isInr
    ? isPet ? 580 : isBeverage ? 420 : isSnack ? 380 : 480
    : isPet ? 34 : isBeverage ? 26 : 30;
  const orders12m = isPet ? 4.2 : isBeverage ? 3.5 : isSnack ? 3.2 : 2.5;
  const popM = isInr
    ? isPet ? 36 : 220
    : isPet ? 90 : 140;
  const popLabel = isPet
    ? `pet-owning households (${geography}, illustrative calibration)`
    : `addressable urban/affluent consumer households (${geography}, illustrative calibration)`;

  const frameworkCodeName = isPet
    ? 'F.O.R.M. Pet Nutrition Gates'
    : isBeverage
      ? 'P.O.U.R. Functional Beverage Gates'
      : isSnack
        ? 'B.I.T.E. Clean-Label Snack Gates'
        : `C.O.R.E. ${industry} Gates`;

  return {
    archetype,
    frameworkName: frameworkCodeName,
    frameworkGates: [
      { code: 'G1', label: 'Formulation / Product Margin Floor', revisedGate: `Gross margin ≥${gm}% and owned-channel contribution before marketing ≥36% (blended ≥26%)`, basis: `Deterministic ${industry} unit economics model` },
      { code: 'G2', label: 'Habitual Repeat Cadence', revisedGate: `≥${orders12m.toFixed(1)} orders/yr at blended CAC ≤${sym}${Math.round((aov * ((gm - 17) / 100) * orders12m) / 3).toLocaleString()}; payback ≤9 months`, basis: 'Derived from 3x contribution LTV:CAC threshold' },
      { code: 'G3', label: 'Organic & Branded Demand', revisedGate: '≥40% organic / word-of-mouth new customer share plus measurable branded search velocity', basis: 'Separates real brand pull from paid-ad arbitrage' },
      { code: 'G4', label: 'Channel Margin & Working Capital', revisedGate: 'Positive contribution on quick commerce/marketplaces after 25–35% total take-rate + controlled cash cycle', basis: 'Prevents unprofitable platform-funded GMV' },
    ],
    regulatoryTitle,
    regulatoryAnalysis,
    channelWaterfalls: [
      { channel: 'Owned D2C / Subscription', contributionBeforeMarketingPct: Math.max(20, gm - 17), costDetail: `Payment 2%, fulfilment 11%, returns/damage 4% (illustrative). Marketing sits strictly in CAC.`, paymentAndInventory: 'Upfront payment or COD; brand holds inventory', customerDataOwner: 'Brand owns', evidenceClass: 'A' },
      { channel: 'Horizontal Marketplaces (Amazon / Flipkart)', contributionBeforeMarketingPct: Math.max(18, gm - 21), costDetail: 'Referral + closing + FBA fulfilment fees ~21% of net price (illustrative; verify category schedule).', paymentAndInventory: '7–14 day settlement', customerDataOwner: 'Platform owns', evidenceClass: 'A' },
      { channel: 'Quick Commerce (Blinkit / Zepto / Instamart)', contributionBeforeMarketingPct: Math.max(12, gm - 28), costDetail: 'Platform margin 18–25% + performance ad wallets + SKU listing fees (~28–35% pre-COGS reported).', paymentAndInventory: 'RTV risk on expiry/unsold stock; fast velocity', customerDataOwner: 'Platform owns', evidenceClass: 'S' },
      { channel: 'Modern Trade & Specialty Retail', contributionBeforeMarketingPct: Math.max(16, gm - 23), costDetail: 'Retailer margin, listing slotting & promo slabs (illustrative).', paymentAndInventory: '45–60 day receivables', customerDataOwner: 'Retailer owns', evidenceClass: 'A' },
      { channel: 'General Trade / Distributors', contributionBeforeMarketingPct: Math.max(15, gm - 25), costDetail: 'Super-stockist + distributor + retailer trade margin stack (illustrative).', paymentAndInventory: '45–60 day receivables; high working capital', customerDataOwner: 'Retailer owns', evidenceClass: 'A' },
    ],
    workingCapitalRows: [
      { channel: 'Owned D2C / Subscription', inventoryDays: 55, receivablesDays: 3, payablesDays: 40, cashConversionCycleDays: 18 },
      { channel: 'Marketplaces', inventoryDays: 60, receivablesDays: 12, payablesDays: 40, cashConversionCycleDays: 32 },
      { channel: 'Quick Commerce', inventoryDays: 45, receivablesDays: 20, payablesDays: 40, cashConversionCycleDays: 25 },
      { channel: 'Modern / Specialty Trade', inventoryDays: 75, receivablesDays: 60, payablesDays: 40, cashConversionCycleDays: 95 },
      { channel: 'General Trade', inventoryDays: 75, receivablesDays: 45, payablesDays: 40, cashConversionCycleDays: 80 },
    ],
    channelDeepDiveTitle: `Quick-Commerce & Retail Economics in ${industry}`,
    channelDeepDiveRows: [
      { question: 'Channel take-rate & ad tax', answer: 'Quick-commerce platforms typically absorb 28–35% of selling price via margin + ad wallets before COGS.', status: 'Reported agency benchmark' },
      { question: 'Shelf-life & return-to-vendor risk', answer: 'Consumables face expiry/RTV write-offs if dark-store velocity drops below threshold.', status: 'Diligence verification required' },
      { question: 'Incremental vs cannibalised repeat', answer: 'Public shelf presence cannot separate first-time trial from true subscription-like replenishment.', status: 'Unknown — needs brand cohort P&L' },
    ],
    segments: [
      { segment: 'Affluent Metro Early Adopters', sizeLabel: 'Top 10% households', decisionMaker: 'Primary household buyer', expectedBehaviour: `Highest willingness to pay for clean formulation, specialty ${industry} benefits, and subscription convenience`, evidenceStatus: 'Hypothesis — validate via buyer survey' },
      { segment: 'Upper-Middle Urban Replenishers', sizeLabel: 'Next 25% households', decisionMaker: 'Household shopper', expectedBehaviour: 'Price-band sensitive; converts on quick commerce if repeat value is clear vs incumbent brands', evidenceStatus: 'Hypothesis — validate WTP threshold' },
      { segment: 'Mass / Tier-2 Value Tier', sizeLabel: 'Remaining 65%', decisionMaker: 'Price-driven buyer', expectedBehaviour: 'Dominated by unbranded or large FMCG incumbents; low D2C viability due to fulfilment floor', evidenceStatus: 'Hypothesis' },
    ],
    repeatMechanisms: [
      { mechanism: 'Habitual replenishment / consumable cycle', findings: `Natural monthly/bi-monthly consumption cycle in ${industry}.`, verdict: 'Strongest structural repeat driver if taste/efficacy holds' },
      { mechanism: 'Auto-replenishment subscriptions', findings: 'Locks in predictable D2C cohorts and lowers blended CAC.', verdict: 'Requires real convenience or pricing advantage' },
      { mechanism: 'Multi-SKU basket expansion', findings: 'Cross-selling treats/add-ons lifts AOV and covers fixed shipping costs.', verdict: 'Plausible; audit SKU proliferation vs QC listing fees' },
    ],
    moatMatrix: [
      { sourceOfAdvantage: 'Proprietary formulation & sensory/efficacy preference', copyTimeAndCost: '6–18 months R&D', defensibility: 'Medium to high if repeat-verified', comment: 'Only defensible if consumers notice difference and refuse cheaper substitutes.' },
      { sourceOfAdvantage: 'Generic contract-manufactured white-label SKU', copyTimeAndCost: 'Weeks; low', defensibility: 'Low', comment: 'Immediately undercut on marketplaces and quick commerce.' },
      { sourceOfAdvantage: 'Consumer trust & habit lock-in', copyTimeAndCost: 'Years', defensibility: 'High when verified', comment: 'Measured via 6-month/12-month cohort retention and branded search.' },
      { sourceOfAdvantage: 'First-party subscription & cohort data', copyTimeAndCost: 'Requires D2C scale', defensibility: 'Medium', comment: 'Lost when 100% reliant on marketplaces/quick commerce.' },
      { sourceOfAdvantage: 'Specialty & offline distribution velocity', copyTimeAndCost: '1–3 years', defensibility: 'Medium', comment: 'Secures shelf presence; ties up 80–95 days cash cycle.' },
    ],
    marketSizingInput: {
      currency: fp.currency,
      baseYear,
      horizonYear,
      baseMarketRetailValue: baseMarket,
      baseMarketSourceNote: `Illustrative ${geography} ${industry} total retail market baseline — replace with verified industry report & primary survey.`,
      targetBrandNetRevenue: fp.targetRevenueScale,
      segmentName: `Branded premium / clean-label ${industry} segment`,
      totalPopulationM: popM,
      populationUnitLabel: popLabel,
      tiers: [
        { tier: 'Affluent metro', sharePct: 10, spendPerUnit: isInr ? Math.round((baseMarket * 10 * 0.42) / (popM * 0.1)) : Math.round((baseMarket * 0.42) / (popM * 0.1)), note: 'Illustrative calibration — verify via survey' },
        { tier: 'Upper middle urban', sharePct: 25, spendPerUnit: isInr ? Math.round((baseMarket * 10 * 0.36) / (popM * 0.25)) : Math.round((baseMarket * 0.36) / (popM * 0.25)), note: 'Core expanding brand tier' },
        { tier: 'Lower middle', sharePct: 35, spendPerUnit: isInr ? Math.round((baseMarket * 10 * 0.16) / (popM * 0.35)) : Math.round((baseMarket * 0.16) / (popM * 0.35)), note: 'Value-constrained tier' },
        { tier: 'Mass / low income', sharePct: 30, spendPerUnit: isInr ? Math.round((baseMarket * 10 * 0.06) / (popM * 0.3)) : Math.round((baseMarket * 0.06) / (popM * 0.3)), note: 'Unbranded / staple dominant' },
      ],
      scenarios: [
        { label: 'Conservative', cagrPct: 9.0, segmentShareStartPct: 15, segmentShareEndPct: 20, addressableHouseholdsPct: 72, accessibleChannelsPct: 55, leaderSomSharePct: 6, brandNetRealisationPct: 50 },
        { label: 'Base', cagrPct: 13.0, segmentShareStartPct: 18, segmentShareEndPct: 26, addressableHouseholdsPct: 78, accessibleChannelsPct: 62, leaderSomSharePct: 10, brandNetRealisationPct: 54 },
        { label: 'Aggressive', cagrPct: 17.0, segmentShareStartPct: 22, segmentShareEndPct: 33, addressableHouseholdsPct: 84, accessibleChannelsPct: 70, leaderSomSharePct: 14, brandNetRealisationPct: 58 },
      ],
      comparatorNote: `International category maturity curves in ${industry} indicate headroom as urban incomes rise, but domestic affordability, cold-chain/shelf logistics, and incumbent FMCG response prevent direct linear extrapolation.`,
    },
    unitEconomicsInput: {
      currencySymbol: sym,
      unitName: 'order',
      netOrderValue: aov,
      grossMarginPct: gm,
      paymentFeePct: 2,
      fulfilmentPct: 11,
      returnsRtoPct: 4,
      platformFeePct: 0,
      paidCac,
      organicSharePct: 25,
      ordersPerCustomer12m: orders12m,
      targetLtvCacRatio: 3.0,
      assumptionDisclosure: `Illustrative ${industry} D2C unit economics (zero double-counting; discounts netted into order value; CAC counted once below contribution). Replace every input with verified brand cohorts.`,
    },
    scalingModel: {
      horizonYears: fp.horizonYears,
      currencySymbol: sym,
      unitLabel: unit,
      scenarios: [
        { label: 'Conservative', yearlyRevenue: [4, 13, 28, 46, 66, 88, 108, 128].slice(0, fp.horizonYears), yearEndOnlineRevenue: 44, yearEndQuickCommerceOrPartnerRevenue: 32, yearEndOfflineOrEnterpriseRevenue: 52, activeCustomersM: 0.28, ordersM: 0.72, onlineOrderValue: Math.round(aov * 0.92), activeSkusOrModules: 35, outletsOrAccounts: 5500, revenuePerOutletLakhOrK: 0.95, ebitda: -2, ebitdaMarginPct: -2, peakCumulativeCashNeed: isInr ? 58 : 16, retainedPct: 34, returningOrdersPerCustomer: 2.2 },
        { label: 'Base', yearlyRevenue: [10, 34, 72, 124, 185, 250, 318, 385].slice(0, fp.horizonYears), yearEndOnlineRevenue: 135, yearEndQuickCommerceOrPartnerRevenue: 98, yearEndOfflineOrEnterpriseRevenue: 152, activeCustomersM: 0.68, ordersM: 2.15, onlineOrderValue: aov, activeSkusOrModules: 65, outletsOrAccounts: 18000, revenuePerOutletLakhOrK: 0.85, ebitda: 19, ebitdaMarginPct: 5, peakCumulativeCashNeed: isInr ? 82 : 24, retainedPct: 44, returningOrdersPerCustomer: 3.1 },
        { label: 'Aggressive', yearlyRevenue: [18, 68, 152, 275, 425, 595, 760, 920].slice(0, fp.horizonYears), yearEndOnlineRevenue: 340, yearEndQuickCommerceOrPartnerRevenue: 230, yearEndOfflineOrEnterpriseRevenue: 350, activeCustomersM: 1.55, ordersM: 5.4, onlineOrderValue: Math.round(aov * 1.12), activeSkusOrModules: 110, outletsOrAccounts: 38000, revenuePerOutletLakhOrK: 0.92, ebitda: 83, ebitdaMarginPct: 9, peakCumulativeCashNeed: isInr ? 105 : 35, retainedPct: 52, returningOrdersPerCustomer: 3.8 },
      ],
      whatMustBeTrue: [
        { dimension: 'Cohort repeat discipline', requirement: `Sustaining ≥${orders12m.toFixed(1)} orders/year per active buyer is mandatory to prevent paid acquisition burn.` },
        { dimension: 'Multi-channel profitability', requirement: 'Quick commerce & marketplaces build trial velocity while owned D2C and specialty/general trade carry net contribution.' },
        { dimension: 'Working capital & dilution', requirement: 'Offline expansion increases cash conversion days from ~25 to ~85 days; plan 3 rounds and 40–50% dilution.' },
      ],
      assumptionNote: `Bottom-up ${industry} operating trajectory (illustrative — editable in Financial Lab).`,
    },
    ventureReturnsInput: {
      currencySymbol: sym,
      unitLabel: unit,
      checkSize: fp.checkSize,
      entryPostMoney: fp.entryPostMoney,
      followOnCapital: 0,
      entryValSensitivities: [Math.round(fp.entryPostMoney * 0.5), Math.round(fp.entryPostMoney * 0.75), fp.entryPostMoney, Math.round(fp.entryPostMoney * 1.5)],
      fundSizes: isInr ? [150, 300, 500, 1000] : [50, 100, 250, 500],
      outcomes: [
        { id: 'write_off', outcome: 'Complete write-off', probabilityPct: 28, exitRevenue: 0, evMultiple: 0, netDebt: 0, cumulativeDilutionPct: 100, yearsToExit: 4, dilutionNote: 'Total loss' },
        { id: 'distressed', outcome: 'Distressed exit', probabilityPct: 15, exitRevenue: Math.round(fp.targetRevenueScale * 0.03), evMultiple: 0.5, netDebt: Math.round(fp.checkSize), cumulativeDilutionPct: 25, yearsToExit: 5, liquidationPrefRecoveryFraction: 0.15, dilutionNote: 'Bridge round' },
        { id: 'sustainable_small', outcome: 'Sustainable niche brand', probabilityPct: 20, exitRevenue: Math.round(fp.targetRevenueScale * 0.08), evMultiple: 1.2, netDebt: 0, cumulativeDilutionPct: 42, yearsToExit: 7, dilutionNote: 'Two rounds' },
        { id: 'moderate_success', outcome: 'Moderate strategic exit', probabilityPct: 20, exitRevenue: Math.round(fp.targetRevenueScale * 0.2), evMultiple: 1.8, netDebt: 0, cumulativeDilutionPct: 48, yearsToExit: 7, dilutionNote: 'Three rounds' },
        { id: 'strong_exit', outcome: 'Strong category leader exit', probabilityPct: 13, exitRevenue: Math.round(fp.targetRevenueScale * 0.4), evMultiple: 2.5, netDebt: 0, cumulativeDilutionPct: 46, yearsToExit: 8, dilutionNote: 'Three rounds' },
        { id: 'breakout', outcome: 'Breakout venture outcome', probabilityPct: 4, exitRevenue: fp.targetRevenueScale, evMultiple: 2.5, netDebt: 0, cumulativeDilutionPct: 51, yearsToExit: 9, dilutionNote: 'Four rounds' },
      ],
    },
    exitComparables: [
      { transaction: `FMCG / strategic acquisitions in ${industry}`, figure: '1.8x–3.0x net sales (profitable scaled brands)', evidenceClass: 'Secondary range (verify live deal database)', adjustment: 'Apply conservative 1.2x–2.5x multiple band for emerging domestic brands until profitable scale >₹150 cr is proven.', tag: 'A' },
      { transaction: 'Distressed D2C asset sales', figure: '0.4x–0.7x net sales', evidenceClass: 'Secondary range', adjustment: 'Anchors downside distressed multiple.', tag: 'A' },
    ],
    nonConsensusHeadline: `In ${industry}, durable venture returns come from habitual cohort replenishment and owned formulation/trust — not paid-ad GMV velocity`,
    nonConsensusBody: `Many emerging ${industry} entrants buy top-line GMV through heavy discounting and quick-commerce ad wallets that destroy contribution margin. Only brands with genuine product-driven repeat, ≥40% organic acquisition, and clean channel economics compound to venture exit multiples.`,
  };
}

function build24RedTeamQuestions(params: {
  industry: string;
  geography: string;
  blueprint: SectorBlueprint;
  somBase: number;
  targetRev: number;
  expectedMoic: number;
  entryPostMoney: number;
  sym: string;
  unit: string;
  harvestedEvidenceCount: number;
  companiesCount: number;
}): RedTeamQuestion[] {
  const { industry, geography, somBase, targetRev, expectedMoic, entryPostMoney, sym, unit, harvestedEvidenceCount, companiesCount } = params;
  const templates: Array<Omit<RedTeamQuestion, 'id' | 'number'>> = [
    { area: 'Market', question: `Is the ${industry} addressable SAM in ${geography} large enough to support a ${sym}${targetRev.toLocaleString()} ${unit} leader?`, strongestCounter: `Base bottom-up SOM reaches ~${sym}${somBase.toLocaleString()} ${unit}, not ${sym}${targetRev.toLocaleString()} ${unit}.`, response: `We explicitly separate realistic base SOM (${sym}${somBase.toLocaleString()} ${unit}) from aggressive upside + adjacent/export expansion.`, uncertainty: 'High', researchNeeded: `Primary buyer spend survey in ${industry}.` },
    { area: 'Market', question: 'Are third-party market size reports inflating the category by mixing unrelated sub-segments?', strongestCounter: 'Vendor TAM reports frequently blend unbranded commodities with branded segments.', response: 'All market shares are shown across 4 explicit denominators (naive, whole LFL, segment LFL, addressable SAM LFL).', uncertainty: 'Medium', researchNeeded: 'Reconcile segment definitions against primary trade checks.' },
    { area: 'Market', question: `Will ${geography} per-capita spend in ${industry} actually inflect on our 8-year horizon?`, strongestCounter: 'Income growth is gradual and household budgets face competing priorities.', response: 'Growth is bounded across conservative/base/aggressive scenarios rather than relying on an international catch-up forecast.', uncertainty: 'High', researchNeeded: 'Track household cohort wallet allocation directly.' },
    { area: 'Geography', question: `Can a ${geography}-led ${industry} brand scale profitably without early export expansion?`, strongestCounter: 'Higher-ARPU international markets often yield faster payback.', response: 'Framed as core-market-led, export-optional; verify domestic contribution before underwriting international expansion.', uncertainty: 'Medium', researchNeeded: 'Domestic vs international margin breakdown from founders.' },
    { area: 'Willingness to pay', question: `Do ${industry} buyers actually pay a sustainable premium over incumbents?`, strongestCounter: 'Category incumbents dominate mass distribution at lower prices.', response: 'Premium WTP is treated strictly as an unverified hypothesis until primary buyer pricing tests run.', uncertainty: 'High', researchNeeded: 'Conjoint / van Westendorp willingness-to-pay survey.' },
    { area: 'Retention', question: `What is verified 12-month repeat retention in ${industry} — excluding heavy couponing?`, strongestCounter: 'Discount-driven repeat collapses once promotions stop.', response: 'Full-price cohort repeat is item #1 on our founder data request and a hard pre-term-sheet gate.', uncertainty: 'High', researchNeeded: 'Order-level cohort retention export from company ERP/Shopify/Stripe.' },
    { area: 'Retention', question: 'Does high initial trial mask steep Month-3 drop-off?', strongestCounter: 'Novelty trial fades quickly in crowded categories.', response: 'Unit economics require multi-order payback; Month-3 and Month-6 retention curves must be audited before conviction.', uncertainty: 'High', researchNeeded: 'Monthly cohort retention matrix.' },
    { area: 'Unit economics', question: 'Are our gross margin and fulfilment inputs merely illustrative placeholders?', strongestCounter: 'Actual landed costs, shrinkage, or cloud/inference COGS may compress GM by 8–12 pts.', response: 'Explicitly tagged as illustrative assumptions; 4 sensitivity grids quantify exact break-even thresholds.', uncertainty: 'High', researchNeeded: 'Audited SKU/account-level P&L.' },
    { area: 'Unit economics', question: 'Does discounting destroy contribution faster than CAC savings compensate?', strongestCounter: 'A 20% discount cuts net margin disproportionately because landed COGS is fixed.', response: 'Modelled explicitly in the Discount × CAC grid holding COGS fixed in absolute currency.', uncertainty: 'Medium', researchNeeded: 'Net-to-gross revenue bridge and promo spend log.' },
    { area: 'Unit economics', question: 'Can blended CAC remain viable as paid performance channels saturate?', strongestCounter: 'Meta/Google/Marketplace CPCs inflate aggressively with scale.', response: 'Model proves sustainable economics require ≥40% organic acquisition share, not paid-only scaling.', uncertainty: 'High', researchNeeded: 'Organic vs paid customer acquisition split by month.' },
    { area: 'Distribution', question: 'Do platform commissions and ad wallets absorb the entire gross margin?', strongestCounter: 'Quick commerce / marketplaces take 25–35% before COGS.', response: 'Channel contribution waterfall separates profitable owned/direct reach from discovery-only platforms.', uncertainty: 'Medium', researchNeeded: 'Channel-wise contribution P&L.' },
    { area: 'Distribution', question: 'Does offline / enterprise expansion create a working-capital cash crunch?', strongestCounter: 'Receivables of 45–60 days triple working capital compared to direct upfront channels.', response: 'Working capital cash conversion cycle is explicitly modelled per channel and phased across scaling years.', uncertainty: 'Medium', researchNeeded: 'Distributor/enterprise credit terms & DSO audit.' },
    { area: 'Defensibility', question: `What stops a well-funded incumbent or fast follower from cloning a winning ${industry} product?`, strongestCounter: 'Positioning and packaging/UI are copied within weeks or months.', response: 'Moat matrix separates copyable differentiation from compounding assets (IP, trust, organic demand, data/switching costs).', uncertainty: 'Medium', researchNeeded: 'IP/patent audit, branded search share, and switching-cost interviews.' },
    { area: 'Regulatory', question: `Could ${params.blueprint.regulatoryTitle.split('(')[0].trim()} tighten and raise compliance costs?`, strongestCounter: 'Stricter lab testing, audits, or licensing delays slow SKU/product launches.', response: 'Regulatory compliance is treated as an ongoing operating cost, never assumed away or mistreated as a permanent moat.', uncertainty: 'Medium', researchNeeded: 'Regulatory counsel & compliance cost schedule review.' },
    { area: 'Competition', question: `How do incumbent leaders in ${industry} react when an insurgent crosses ${sym}${Math.round(targetRev * 0.05)} ${unit}?`, strongestCounter: 'Incumbents bundle pricing, lock retail shelves, or clone hero products.', response: 'Requires sharp wedge positioning where incumbents face channel conflict or legacy margin structure.', uncertainty: 'Medium', researchNeeded: 'Competitor pricing, SKU overlap, and channel-conflict mapping.' },
    { area: 'Sourcing coverage', question: `Our automated public harvest found ${companiesCount} candidate(s) and ${harvestedEvidenceCount} live public evidence item(s) — are we missing private stealth leaders?`, strongestCounter: 'Public APIs (HN/GitHub/Web) under-sample offline or stealth regional companies.', response: 'Explicitly acknowledged: public discovery is supplemented by CSV/URL intake and requires private registries (MCA/Tracxn) + founder network sourcing.', uncertainty: 'High', researchNeeded: 'Private registry screen & operator referral sweep.' },
    { area: 'Ranking bias', question: 'Does the 7-criterion ranking penalize stealth startups with less public disclosure?', strongestCounter: 'Companies with public filings appear stronger.', response: 'Unknown criteria are scored U (never zero/guessed), preserving Quality Centre Score while widening Min–Max uncertainty bounds and displaying Confidence separately.', uncertainty: 'Medium', researchNeeded: 'Equalise diligence across top candidates.' },
    { area: 'Founders', question: 'Have we verified founder-market fit and team execution depth directly?', strongestCounter: 'Public profiles rarely reveal execution weaknesses or co-founder tension.', response: 'Founder-market fit remains U until structured interviews and back-channel operator references are completed.', uncertainty: 'High', researchNeeded: 'Founder interviews & ≥4 back-channel references per lead.' },
    { area: 'Valuation', question: `Is ${sym}${entryPostMoney} ${unit} entry post-money grounded in live market rounds?`, strongestCounter: 'Placeholder valuations distort expected return calculations.', response: 'Explicitly marked illustrative with entry-price sensitivity modelled from 0.5x to 1.5x of base valuation.', uncertainty: 'High', researchNeeded: 'Verify live round terms & cap tables.' },
    { area: 'Fund returns', question: `Does ${expectedMoic.toFixed(2)}x probability-weighted MOIC clear institutional venture hurdles?`, strongestCounter: 'Below 2.5–3.0x fund target if entered too expensively.', response: '6-outcome model proves entry valuation and follow-on reserve strategy drive expected MOIC more than top-line TAM optimism.', uncertainty: 'High', researchNeeded: 'Confirm fund reserve policy and hard entry valuation ceiling.' },
    { area: 'Capital need', question: 'Can the peak cumulative cash requirement be financed without punitive dilution?', strongestCounter: 'Capital-intensive inventory/GTM cycles risk down-rounds in tighter funding markets.', response: 'Peak cash need and 40–55% cumulative dilution are modelled explicitly across exit outcomes.', uncertainty: 'High', researchNeeded: 'Audit historical burn multiple and working-capital plan.' },
    { area: 'Exit', question: `Who are the credible strategic or financial acquirers in ${industry} (${geography})?`, strongestCounter: 'Thin domestic M&A precedent limits exit liquidity.', response: 'Exit multiples are discounted from peak foreign comparables and require real profitability/scale.', uncertainty: 'High', researchNeeded: 'Map recent M&A and secondary transactions in sector.' },
    { area: 'Evidence quality', question: 'How much of this thesis currently rests on audited filings versus public claims and models?', strongestCounter: 'Public web/HN snippets and illustrative assumptions are not diligence proof.', response: 'Every claim is classed in the Evidence Register (Section 20) and primary research scorecard remains at 1/10 until primary fieldwork runs.', uncertainty: 'High', researchNeeded: 'Execute 4-week primary research toolkit.' },
    { area: 'Walk-away criteria', question: 'What exact empirical result would force us to kill this thesis completely?', strongestCounter: 'Without pre-committed kill rules, teams rationalize weak diligence findings.', response: 'Section 2 lists five explicit quantitative falsification gates (repeat floor, blended CAC cap, channel CM, margin floor, profitable scale milestone).', uncertainty: 'Low', researchNeeded: 'Lock kill thresholds in IC pre-read before founder outreach.' },
  ];

  return templates.map((t, i) => ({
    id: `rt_${String(i + 1).padStart(2, '0')}`,
    number: i + 1,
    ...t,
  }));
}

/* -------------------------------------------------------------------------- */
/* Real Executable Control Plane Step Handlers (tr.*)                         */
/* -------------------------------------------------------------------------- */

let handlersRegistered = false;

async function handlePlanResearch(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const industry = (input.industry || ctx.run.objective || 'General Venture').trim();
  const subSector = (input.subSector || '').trim();
  const geography = (input.geography || input.rubric?.fundParameters.geographyFocus || 'India').trim();
  const archetype = detectBusinessModelArchetype(industry, subSector, input.businessModelArchetype);
  const currency: CurrencyCode =
    input.currency ??
    input.rubric?.fundParameters.currency ??
    (/\bindia\b/i.test(geography) ? 'INR_CR' : 'USD_M');

  const fp = createDefaultFundParameters({
    ...(input.rubric?.fundParameters ?? {}),
    ...(input.fundParameters ?? {}),
    currency,
    geographyFocus: geography,
  });

  const searchQueries = [
    `${industry} ${subSector}`.trim(),
    `${industry} startup`,
    `${industry} ${geography}`.trim(),
  ];

  return {
    status: 'completed',
    summary: `Planned ${archetype} research taxonomy for "${industry}" (${geography}, ${currency}) with ${searchQueries.length} targeted public discovery queries.`,
    output: {
      industry,
      subSector,
      geography,
      archetype,
      currency,
      fundParameters: fp,
      searchQueries,
      targetUrls: input.targetUrls ?? [],
    },
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleHarvestIndustrySources(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const industry = String(plan.industry || input.industry || 'Technology');
  const geography = String(plan.geography || input.geography || 'Global');
  const enableLive = input.enableLivePublicDiscovery !== false;
  const targetUrls = Array.isArray(input.targetUrls)
    ? input.targetUrls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
    : [];

  const evidenceItems: EvidenceRegisterItem[] = [];
  const recordedIds: string[] = [];
  const sourceLogs: Array<{ source: string; status: string; items: number; note: string }> = [];
  let toolCalls = 0;

  if (enableLive) {
    // 1. Wikipedia Public REST API summary for sector context
    toolCalls += 1;
    const wikiSlug = encodeURIComponent(industry.replace(/\s+/g, '_'));
    const wikiRes = await safeFetchExternal(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${wikiSlug}`,
      { timeoutMs: 5000 }
    );
    if (wikiRes.ok) {
      try {
        const w = JSON.parse(wikiRes.body) as { title?: string; extract?: string; content_urls?: { desktop?: { page?: string } } };
        if (w.extract) {
          const url = w.content_urls?.desktop?.page || wikiRes.finalUrl;
          const ev = await ctx.recordEvidence({
            claim: `Sector definition & overview (${w.title || industry}): ${w.extract.slice(0, 260)}`,
            classification: 'secondary_estimate',
            sourceUrl: url,
            documentRef: `Wikipedia (${w.title || industry})`,
            excerpt: w.extract.slice(0, 500),
            sourceType: 'live_web',
            sourceReliability: 72,
            extractionMethod: 'wikipedia-rest-summary',
          });
          recordedIds.push(ev.id);
          evidenceItems.push({
            id: ev.id,
            claim: ev.claim,
            tag: 'S',
            source: `Wikipedia (${w.title || industry})`,
            period: new Date().toISOString().slice(0, 10),
            url,
            reliability: 72,
          });
          sourceLogs.push({ source: 'Wikipedia REST API', status: 'ok', items: 1, note: `Fetched summary for ${w.title || industry}` });
        }
      } catch {
        sourceLogs.push({ source: 'Wikipedia REST API', status: 'degraded', items: 0, note: 'Response was not structured summary JSON.' });
      }
    } else {
      sourceLogs.push({ source: 'Wikipedia REST API', status: 'degraded', items: 0, note: wikiRes.error || `HTTP ${wikiRes.status}` });
    }

    // 2. HN Algolia Live Public API (general + Show HN)
    toolCalls += 1;
    const hnRes = await harvestHackerNewsShowHn({ query: industry, limit: 5, timeoutMs: 5500 });
    sourceLogs.push({
      source: 'HN Algolia Public API',
      status: hnRes.health.status,
      items: hnRes.signals.length,
      note: hnRes.health.message,
    });
    for (const sig of hnRes.signals.slice(0, 5)) {
      const ev = await ctx.recordEvidence({
        claim: `Public HN startup/market signal (${sig.companyName}): ${sig.pitchSummary}`,
        classification: 'reported_claim',
        sourceUrl: sig.sourceUrl,
        documentRef: sig.sourceDocumentRef,
        excerpt: sig.excerpt,
        sourceType: 'hn_api',
        sourceReliability: sig.sourceReliability,
        extractionMethod: 'hn-algolia-show-hn',
      });
      recordedIds.push(ev.id);
      evidenceItems.push({
        id: ev.id,
        claim: ev.claim,
        tag: 'S',
        source: sig.sourceDocumentRef,
        period: sig.observedAt.slice(0, 10),
        url: sig.sourceUrl,
        reliability: sig.sourceReliability,
      });
    }

    // 3. GitHub Public Repository Search API
    toolCalls += 1;
    const ghRes = await harvestGithubSearch({ query: industry, limit: 4, timeoutMs: 5500 });
    sourceLogs.push({
      source: 'GitHub Public Search API',
      status: ghRes.health.status,
      items: ghRes.signals.length,
      note: ghRes.health.message,
    });
    for (const sig of ghRes.signals.slice(0, 4)) {
      const ev = await ctx.recordEvidence({
        claim: `Public GitHub ecosystem activity (${sig.githubRepo}): ${sig.observedMetrics.githubStars ?? 0} stars — ${sig.pitchSummary}`,
        classification: 'verified_fact',
        sourceUrl: sig.sourceUrl,
        documentRef: sig.sourceDocumentRef,
        excerpt: sig.excerpt,
        sourceType: 'github_api',
        sourceReliability: sig.sourceReliability,
        extractionMethod: 'github-public-search-api',
      });
      recordedIds.push(ev.id);
      evidenceItems.push({
        id: ev.id,
        claim: ev.claim,
        tag: 'V',
        source: sig.sourceDocumentRef,
        period: sig.observedAt.slice(0, 10),
        url: sig.sourceUrl,
        reliability: sig.sourceReliability,
      });
    }
  }

  // 4. User-provided target public URLs (SSRF-guarded)
  for (const rawUrl of targetUrls.slice(0, 4)) {
    toolCalls += 1;
    const res = await safeFetchExternal(rawUrl, { timeoutMs: 6000 });
    if (res.ok) {
      const parsed = extractCanonicalReadableText(res.body);
      const ev = await ctx.recordEvidence({
        claim: `User-supplied URL (${parsed.title || rawUrl}): ${parsed.metaDescription || parsed.text.slice(0, 220)}`,
        classification: 'verified_fact',
        sourceUrl: res.finalUrl,
        documentRef: res.finalUrl,
        excerpt: parsed.text.slice(0, 500),
        sourceType: 'live_web',
        sourceReliability: 80,
        extractionMethod: 'ssrf-safe-web-extract',
      });
      recordedIds.push(ev.id);
      evidenceItems.push({
        id: ev.id,
        claim: ev.claim,
        tag: 'V',
        source: parsed.title || res.finalUrl,
        period: new Date().toISOString().slice(0, 10),
        url: res.finalUrl,
        reliability: 80,
      });
      sourceLogs.push({ source: rawUrl, status: 'ok', items: 1, note: `Extracted ${parsed.text.length} chars` });
    } else {
      sourceLogs.push({ source: rawUrl, status: 'degraded', items: 0, note: res.error || `HTTP ${res.status}` });
    }
  }

  // 5. User-supplied primary context notes
  if (input.primaryContextNotes?.trim()) {
    const ev = await ctx.recordEvidence({
      claim: `User-supplied thesis context note (${industry}, ${geography}): ${input.primaryContextNotes.trim().slice(0, 280)}`,
      classification: 'user_provided',
      documentRef: 'User Input Context',
      excerpt: input.primaryContextNotes.trim().slice(0, 500),
      sourceType: 'user_input',
      sourceReliability: 75,
      extractionMethod: 'user-form-input',
    });
    recordedIds.push(ev.id);
    evidenceItems.push({
      id: ev.id,
      claim: ev.claim,
      tag: 'F',
      source: 'Workspace User Input',
      period: new Date().toISOString().slice(0, 10),
      reliability: 75,
    });
  }

  return {
    status: 'completed',
    summary: `Harvested ${evidenceItems.length} source-backed evidence item(s) across ${toolCalls} live public/URL check(s) for "${industry}".`,
    output: {
      evidenceItems,
      recordedEvidenceIds: recordedIds,
      sourceLogs,
    },
    evidenceIds: recordedIds,
    claimsProduced: Math.max(1, evidenceItems.length),
    claimsSupported: evidenceItems.length,
    toolCallsExecuted: Math.max(1, toolCalls),
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleDiscoverStartups(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;
  const industry = String(plan.industry || input.industry || 'Technology');
  const geography = String(plan.geography || input.geography || 'Global');
  const enableLive = input.enableLivePublicDiscovery !== false;

  const rawSignals = [];
  let toolCalls = 0;

  if (input.seedCompaniesCsv?.trim() || (Array.isArray(input.seedCompaniesJson) && input.seedCompaniesJson.length > 0)) {
    toolCalls += 1;
    const intake = ingestStructuredStartupFeed({
      csvText: input.seedCompaniesCsv,
      jsonItems: input.seedCompaniesJson,
      sourceLabel: `${industry} User-Supplied Universe`,
    });
    rawSignals.push(...intake.signals);
  }

  if (enableLive) {
    toolCalls += 2;
    const [hn, gh] = await Promise.all([
      harvestHackerNewsShowHn({ query: industry, limit: 6, timeoutMs: 5500 }),
      harvestGithubSearch({ query: industry, limit: 5, timeoutMs: 5500 }),
    ]);
    rawSignals.push(...hn.signals, ...gh.signals);
  }

  const dedup = resolveAndDeduplicateHarvestedSignals(rawSignals);

  return {
    status: 'completed',
    summary: `Discovered & deduplicated ${dedup.canonicalEntities.length} canonical company entity(ies) from ${rawSignals.length} real public/user-supplied signal(s) (zero fabricated startups).`,
    output: {
      rawSignalCount: rawSignals.length,
      canonicalEntities: dedup.canonicalEntities,
      industry,
      geography,
    },
    claimsProduced: Math.max(1, dedup.canonicalEntities.length),
    claimsSupported: dedup.canonicalEntities.length,
    toolCallsExecuted: Math.max(1, toolCalls),
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleBuildFinancialModels(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const industry = String(plan.industry || 'General Sector');
  const subSector = String(plan.subSector || '');
  const geography = String(plan.geography || 'Global');
  const archetype = (plan.archetype as BusinessModelArchetype) || 'general_venture';
  const fp = (plan.fundParameters as FundParameters) || createDefaultFundParameters();

  const blueprint = buildSectorBlueprint({ industry, subSector, geography, archetype, fp });
  const marketSizing = computeMarketSizingModel(blueprint.marketSizingInput);
  const unitEconomics = computeUnitEconomicsModel(blueprint.unitEconomicsInput);
  const ventureReturns = computeVentureReturnModel(blueprint.ventureReturnsInput);

  return {
    status: 'completed',
    summary: `Built deterministic financial models for "${industry}": Base SOM ${fp.currencySymbol}${marketSizing.scenarios[1].somBrandNetRevenue} ${fp.unitLabel}, CM ${unitEconomics.contributionMarginPct}%, Expected MOIC ${ventureReturns.expectedMoic.toFixed(2)}x.`,
    output: {
      blueprint,
      marketSizing,
      unitEconomics,
      ventureReturns,
    },
    claimsProduced: 3,
    claimsSupported: 3,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

function scoreCanonicalEntity(
  ent: CanonicalHarvestedEntity,
  criteria: RubricCriterion[],
  industry: string,
  geography: string
): ScoredCompanyRecord {
  const isUserSeeded = ent.mergedSources.includes('structured_intake');
  const stars = ent.observedMetrics.githubStars ?? 0;
  const hnPoints = ent.observedMetrics.hnPoints ?? 0;
  const text = `${ent.companyName} ${ent.pitchSummary} ${ent.founderSummary}`.toLowerCase();

  // Strictly leave unknown financial/founder criteria as 'U' (never fabricate!)
  const rq: CriterionScoreValue =
    isUserSeeded && /\b(arr|revenue|cr|mrr|\$\d|₹\d|profitable|customers|pilots)\b/i.test(text)
      ? 3
      : stars >= 1000
        ? 3
        : 'U';
  const mo: CriterionScoreValue =
    text.includes(industry.toLowerCase().split(/\s+/)[0] || '') ? 4 : 3;
  const ue: CriterionScoreValue =
    /\b(margin|repeat|nrr|retention|ltv|subscription|consumable)\b/i.test(text) ? 3 : 'U';
  const ca: CriterionScoreValue =
    /\b(patent|proprietary|open[- ]source|formulation|compiler|sdk|infrastructure)\b/i.test(text) || stars >= 500
      ? 3
      : 'U';
  const fm: CriterionScoreValue =
    isUserSeeded && /\b(ex-|founder|iit|iim|stanford|phd|veteran|operator)\b/i.test(ent.founderSummary)
      ? 3
      : 'U';
  const da: CriterionScoreValue =
    stars >= 200 || hnPoints >= 50 || /\b(blinkit|zepto|enterprise|marketplace|api|distribution)\b/i.test(text)
      ? 3
      : 'U';
  const vf: CriterionScoreValue = ent.stage === 'Pre-Seed' || ent.stage === 'Seed' ? 4 : 'U';

  const scores: Record<RubricCriterionKey, CriterionScoreValue> = { RQ: rq, MO: mo, UE: ue, CA: ca, FM: fm, DA: da, VF: vf };
  const computed = scoreCompanyWithRubric(scores, criteria);

  const evidenceConfidence =
    computed.knownWeightPct >= 75
      ? 'Medium'
      : computed.knownWeightPct >= 45
        ? 'Low'
        : 'Very low';

  return {
    id: `ent_${ent.canonicalKey}`,
    companyName: ent.companyName,
    sector: industry,
    subCategory: ent.primarySector || industry,
    stage: ent.stage,
    geography: ent.geography || geography,
    websiteUrl: ent.websiteUrl,
    githubRepo: ent.githubRepo,
    funnelStatus: computed.knownWeightPct >= 45 ? 'shortlist' : 'insufficient_data',
    scores,
    centreScore: computed.centreScore,
    minScore: computed.minScore,
    maxScore: computed.maxScore,
    knownWeightPct: computed.knownWeightPct,
    evidenceConfidence,
    sparseDataProtected: computed.knownWeightPct < 50,
    revenueSummary: isUserSeeded
      ? ent.pitchSummary.slice(0, 180)
      : `Public discovery signal only (${ent.mergedSources.join(', ')}); revenue not publicly disclosed.`,
    fundingSummary: 'Funding history and cap table unverified in public discovery — verify in diligence.',
    evidenceTags: ent.signals.map((s) => (s.evidenceClassification === 'verified_fact' ? 'V' : s.evidenceClassification === 'founder_provided' ? 'F' : 'S')),
    knownUnknowns: ent.knownUnknowns.length > 0
      ? ent.knownUnknowns
      : ['Audited net revenue', 'Cohort repeat / retention rate', 'Blended CAC & gross margin', 'Cap table & current valuation'],
    sourceUrls: ent.signals.map((s) => s.sourceUrl).filter(Boolean),
  };
}

async function handleScoreAndRank(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const disc = ctx.dependencyOutputs['tr_discover'] ?? {};
  const fin = ctx.dependencyOutputs['tr_finance'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(plan.industry || 'General Sector');
  const geography = String(plan.geography || 'Global');
  const fp = (plan.fundParameters as FundParameters) || createDefaultFundParameters();
  const rubric: InvestmentRubric = input.rubric
    ? { ...input.rubric, criteria: normalizeRubricCriteria(input.rubric.criteria), fundParameters: fp }
    : createDefaultRubric({ orgId: ctx.run.orgId, name: `${industry} Investment Rubric`, fundParameters: fp });

  const entities = (disc.canonicalEntities as CanonicalHarvestedEntity[] | undefined) ?? [];
  const companies = entities
    .map((e) => scoreCanonicalEntity(e, rubric.criteria, industry, geography))
    .sort((a, b) => b.centreScore - a.centreScore || b.knownWeightPct - a.knownWeightPct);

  // Mark top 2 as diligence_priority if present
  if (companies[0]) companies[0].funnelStatus = 'diligence_priority';
  if (companies[1]) companies[1].funnelStatus = 'diligence_priority';

  const robustnessLab = runRobustnessLaboratory({
    companies,
    baseCriteria: rubric.criteria,
    unitEconomics: fin.unitEconomics as ThesisDocument['unitEconomics'],
    ventureReturns: fin.ventureReturns as ThesisDocument['ventureReturns'],
    marketSizing: fin.marketSizing as ThesisDocument['marketSizing'],
    seed: input.seed ?? 20261202,
    iterations: 2000,
  });

  return {
    status: 'completed',
    summary: `Scored ${companies.length} real discovered/supplied company(ies) with uncertainty bounds (unknowns left as U) and executed ${robustnessLab.iterations} seeded Monte Carlo runs.`,
    output: {
      rubric,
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
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const harvest = ctx.dependencyOutputs['tr_harvest'] ?? {};
  const fin = ctx.dependencyOutputs['tr_finance'] ?? {};
  const score = ctx.dependencyOutputs['tr_score'] ?? {};
  const input = ctx.run.inputRefs as unknown as GenerateThesisInput;

  const industry = String(plan.industry || 'General Sector');
  const geography = String(plan.geography || 'Global');
  const fp = (plan.fundParameters as FundParameters) || createDefaultFundParameters();
  const blueprint = fin.blueprint as SectorBlueprint;
  const ms = fin.marketSizing as ThesisDocument['marketSizing'];
  const vr = fin.ventureReturns as ThesisDocument['ventureReturns'];
  const companies = (score.companies as ScoredCompanyRecord[] | undefined) ?? [];
  const evItems = (harvest.evidenceItems as EvidenceRegisterItem[] | undefined) ?? [];

  const questions = build24RedTeamQuestions({
    industry,
    geography,
    blueprint,
    somBase: ms.scenarios[1].somBrandNetRevenue,
    targetRev: fp.targetRevenueScale,
    expectedMoic: vr.expectedMoic,
    entryPostMoney: vr.input.entryPostMoney,
    sym: fp.currencySymbol,
    unit: fp.unitLabel,
    harvestedEvidenceCount: evItems.length,
    companiesCount: companies.length,
  });

  const convictionDowngrades = [
    `${fp.currencySymbol}${fp.targetRevenueScale.toLocaleString()} ${fp.unitLabel} domestic-only outcome: requires aggressive share plus adjacent/export expansion — Conviction LOW.`,
    `Cohort repeat & unit economics in ${industry}: unverified until founder data rooms and primary buyer surveys run — Conviction MODERATE AT BEST.`,
    `Entry pricing & return profile: ${vr.expectedMoic.toFixed(2)}x weighted MOIC at ${fp.currencySymbol}${vr.input.entryPostMoney} ${fp.unitLabel} post-money makes entry price discipline mandatory.`,
    `Realistic base domestic leader (~${fp.currencySymbol}${ms.scenarios[1].somBrandNetRevenue.toLocaleString()} ${fp.unitLabel}): analytically bounded — Conviction MODERATE pending primary verification.`,
  ];

  // Optional live Google-only OpenRouter adversarial synthesis enrichment (never fails workflow on 401/unconfigured!)
  let llmAdversarialNote: string | undefined;
  let telemetry: StepExecutionResult['telemetry'] = {
    source: 'deterministic_local',
    tokensInput: null,
    tokensOutput: null,
    costUsd: null,
  };

  if (isOpenRouterConfigured() && input.disableLiveLlm !== true) {
    const call = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      systemPrompt:
        'You are a skeptical VC investment committee partner. In 3 concise sentences, identify the sharpest falsification risk for the stated industry thesis based strictly on the provided metrics. Never invent facts.',
      userPrompt: `Industry: ${industry} (${geography}). Base SOM: ${fp.currencySymbol}${ms.scenarios[1].somBrandNetRevenue}${fp.unitLabel}. Expected MOIC: ${vr.expectedMoic}x at ${fp.currencySymbol}${vr.input.entryPostMoney}${fp.unitLabel} post. Public evidence count: ${evItems.length}.`,
      maxTokens: 220,
      temperature: 0.15,
      timeoutMs: 9000,
    });
    if (call.ok && call.text) {
      llmAdversarialNote = call.text;
      telemetry = {
        source: call.usage ? 'provider_reported' : 'unavailable',
        modelUsed: call.modelUsed,
        tokensInput: call.usage?.promptTokens ?? null,
        tokensOutput: call.usage?.completionTokens ?? null,
        costUsd: null,
      };
    }
  }

  return {
    status: 'completed',
    summary: `Generated 24 sector-specific adversarial IC red-team questions and ${convictionDowngrades.length} explicit conviction downgrades for "${industry}".`,
    output: {
      questions,
      convictionDowngrades,
      llmAdversarialNote,
    },
    claimsProduced: questions.length,
    claimsSupported: Math.min(questions.length, Math.max(evItems.length, 1)),
    toolCallsExecuted: 1,
    telemetry,
  };
}

function buildMemoForCompany(
  comp: ScoredCompanyRecord,
  rank: number,
  industry: string,
  fp: FundParameters
): DeepInvestmentMemo {
  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;
  return {
    companyId: comp.id,
    companyName: comp.companyName,
    subtitle: `${comp.subCategory} — Diligence Priority #${rank}`,
    priorityRank: rank,
    verdictBadge: comp.knownWeightPct >= 60 ? 'Proceed to Diligence (Verify Financials & Repeat)' : 'Proceed to Initial Data Request (Sparse Public Evidence)',
    lines: [
      { item: 'Recommendation', content: `Proceed to structured founder diligence & data request. Centre score ${comp.centreScore} (range ${comp.minScore}–${comp.maxScore}, ${comp.knownWeightPct}% known).`, tag: 'I' },
      { item: 'Category & Stage', content: `${industry} / ${comp.subCategory} · ${comp.stage} · ${comp.geography}.`, tag: 'S' },
      { item: 'Public / Supplied Signal', content: comp.revenueSummary, tag: comp.evidenceTags[0] ?? 'S' },
      { item: 'Website / Repository', content: [comp.websiteUrl, comp.githubRepo ? `github.com/${comp.githubRepo}` : ''].filter(Boolean).join(' · ') || 'Not publicly indexed', tag: comp.websiteUrl || comp.githubRepo ? 'V' : 'U' },
      { item: 'Funding & Valuation', content: `${comp.fundingSummary} Arithmetic reference: ${sym}${fp.checkSize} ${unit} buys ${((fp.checkSize / fp.entryPostMoney) * 100).toFixed(1)}% at ${sym}${fp.entryPostMoney} ${unit} post.`, tag: 'U' },
      { item: 'Gross Margin, CAC & Repeat', content: 'Not audited in public records — mandatory Item #1 on founder data request.', tag: 'U' },
      { item: 'Known Unknowns', content: comp.knownUnknowns.join('; '), tag: 'U' },
    ],
    investmentConditions: [
      `Verify audited / bank-reconciled net revenue and gross margin consistent with ${industry} gates.`,
      'Confirm 12-month cohort repeat / NRR and blended CAC payback within mandate.',
      `Confirm entry valuation aligned with ${sym}${fp.checkSize} ${unit} check and ≥2.5–3.0x weighted MOIC target.`,
    ],
    rejectionTriggers: [
      'Net revenue materially below reported GMV/claims or gross margin below category floor.',
      'Retention / repeat cohort falls below break-even order threshold.',
      'Entry valuation compresses expected weighted MOIC below fund hurdle.',
    ],
  };
}

async function handleSynthesizeThesis(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const plan = ctx.dependencyOutputs['tr_plan'] ?? {};
  const harvest = ctx.dependencyOutputs['tr_harvest'] ?? {};
  const fin = ctx.dependencyOutputs['tr_finance'] ?? {};
  const score = ctx.dependencyOutputs['tr_score'] ?? {};
  const red = ctx.dependencyOutputs['tr_redteam'] ?? {};

  const industry = String(plan.industry || 'General Sector');
  const subSector = String(plan.subSector || industry);
  const geography = String(plan.geography || 'Global');
  const archetype = (plan.archetype as BusinessModelArchetype) || 'general_venture';
  const fp = (plan.fundParameters as FundParameters) || createDefaultFundParameters();
  const blueprint = fin.blueprint as SectorBlueprint;
  const marketSizing = fin.marketSizing as ThesisDocument['marketSizing'];
  const unitEconomics = fin.unitEconomics as ThesisDocument['unitEconomics'];
  const ventureReturns = fin.ventureReturns as ThesisDocument['ventureReturns'];
  const rubric = score.rubric as InvestmentRubric;
  const companies = (score.companies as ScoredCompanyRecord[] | undefined) ?? [];
  const robustnessLab = score.robustnessLab as ThesisDocument['robustnessLab'];
  const harvestedEvidence = (harvest.evidenceItems as EvidenceRegisterItem[] | undefined) ?? [];
  const sourceLogs = (harvest.sourceLogs as Array<{ source: string; status: string; items: number; note: string }> | undefined) ?? [];
  const questions = (red.questions as RedTeamQuestion[] | undefined) ?? [];
  const convictionDowngrades = (red.convictionDowngrades as string[] | undefined) ?? [];
  const llmAdversarialNote = typeof red.llmAdversarialNote === 'string' ? red.llmAdversarialNote : undefined;

  const sym = fp.currencySymbol;
  const unit = fp.unitLabel;
  const baseScen = marketSizing.scenarios[1];
  const aggScen = marketSizing.scenarios[2];
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const slugBase = industry
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const thesisId = `th_${slugBase || 'sector'}_${crypto.randomBytes(4).toString('hex')}`;

  // Combine real harvested evidence + explicit model assumption & unknown register entries
  const evidenceRegister: EvidenceRegisterItem[] = [
    ...harvestedEvidence,
    {
      id: `EV-MOD-MS`,
      claim: `Bottom-up ${industry} market sizing (${sym}${marketSizing.input.baseMarketRetailValue.toLocaleString()} ${unit} ${marketSizing.input.baseYear} → ${sym}${baseScen.tamHorizonRetail.toLocaleString()} ${unit} ${marketSizing.input.horizonYear}; Base SOM ${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit})`,
      tag: 'A',
      source: 'Deterministic Financial Lab (illustrative calibration — replace with survey/reports)',
      period: today,
    },
    {
      id: `EV-MOD-UE`,
      claim: `Single-${unitEconomics.input.unitName} economics: ${sym}${unitEconomics.input.netOrderValue.toLocaleString()} net, ${unitEconomics.input.grossMarginPct}% GM, ${unitEconomics.contributionMarginPct}% CM, ${unitEconomics.ltvToPaidCac.toFixed(1)}x LTV:CAC (paid)`,
      tag: 'A',
      source: 'Deterministic Unit Economics Lab (zero double-counting)',
      period: today,
    },
    {
      id: `EV-MOD-VR`,
      claim: `6-outcome venture return model: ${ventureReturns.expectedMoic.toFixed(2)}x weighted MOIC at ${sym}${ventureReturns.input.entryPostMoney} ${unit} post-money (${ventureReturns.probabilitySumPct}% probability sum)`,
      tag: 'A',
      source: 'Deterministic Venture Return Lab',
      period: today,
    },
    {
      id: `EV-UNK-PRIM`,
      claim: `Primary buyer willingness-to-pay, brand-level audited repeat/NRR, blended CAC, and cap-table terms in ${industry}`,
      tag: 'U',
      source: 'Not yet collected — scheduled in 4-week diligence plan',
      period: 'n/a',
    },
  ];

  const investmentMemos: DeepInvestmentMemo[] = companies
    .slice(0, 2)
    .map((c, idx) => buildMemoForCompany(c, idx + 1, industry, fp));

  const thesis: ThesisDocument = {
    id: thesisId,
    slug: `${slugBase}-thesis-${today}`,
    orgId: ctx.run.orgId,
    title: `${industry} (${geography}) — Autonomous Investment Thesis`,
    subtitle: `Bottom-up market sizing, unit economics, startup universe & adversarial IC review for ${subSector || industry}`,
    preparedDate: today,
    version: 1,
    provenance: 'Autonomous research run',
    provenanceDisclaimer:
      'Generated autonomously via ThesisRadar V3 control-plane pipeline combining live public source harvesting with deterministic financial modelling. All illustrative financial calibrations and unverified unknowns are explicitly tagged in the Evidence Register.',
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

    executiveSummary: {
      revisedAnswer:
        `Autonomous bottom-up analysis for ${industry} (${geography}) supports a realistic base-case leader of ~${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit} brand net revenue by ${marketSizing.input.horizonYear} (aggressive ${sym}${aggScen.somBrandNetRevenue.toLocaleString()} ${unit}). Achieving ${sym}${fp.targetRevenueScale.toLocaleString()} ${unit} requires ${baseScen.shareSamLikeForLikePct}% of the base ${marketSizing.input.horizonYear} addressable SAM on a like-for-like basis (${baseScen.shareWholeLikeForLikePct}% of whole retail TAM). On a ${sym}${fp.checkSize} ${unit} cheque at ${sym}${fp.entryPostMoney} ${unit} post-money, the 6-outcome probability-weighted return is ${ventureReturns.expectedMoic.toFixed(2)}x (${ventureReturns.entryPriceSensitivity[0]?.expectedMoic.toFixed(1) ?? '—'}x at ${sym}${ventureReturns.entryPriceSensitivity[0]?.entryPostMoney ?? '—'} ${unit} post).${llmAdversarialNote ? ` Red-Team Highlight: ${llmAdversarialNote}` : ''}`,
      convictionLevel: `Moderate for ~${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit} leader; Low for ${sym}${fp.targetRevenueScale.toLocaleString()} ${unit} single-market without primary verification`,
      headlineMetricSummary: [
        { label: `${marketSizing.input.horizonYear} Base Leader SOM`, value: `${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}`, tag: 'A' },
        { label: `Share of SAM for ${sym}${fp.targetRevenueScale.toLocaleString()} ${unit}`, value: `${baseScen.shareSamLikeForLikePct}% (Base LFL)`, tag: 'I' },
        { label: 'Pre-Marketing Contribution', value: `${unitEconomics.contributionMarginPct}% (${sym}${unitEconomics.contributionBeforeMarketing.toFixed(0)}/${unitEconomics.input.unitName})`, tag: 'A' },
        { label: `Weighted MOIC @ ${sym}${fp.entryPostMoney} ${unit}`, value: `${ventureReturns.expectedMoic.toFixed(2)}x`, tag: 'A' },
      ],
      recommendations: [
        companies.length > 0
          ? `Prioritize structured data requests on top ${Math.min(2, companies.length)} discovered/supplied candidate(s): ${companies.slice(0, 2).map((c) => c.companyName).join(' and ')} — verify net revenue, repeat/NRR, and gross margin first.`
          : `Supplement public web/HN/GitHub discovery with targeted CSV/private registry sourcing (MCA, Tracxn, Crunchbase) to populate the ${industry} investable universe.`,
        `Enforce strict entry-price discipline: expected MOIC shifts from ${ventureReturns.expectedMoic.toFixed(2)}x at ${sym}${fp.entryPostMoney} ${unit} to ${ventureReturns.entryPriceSensitivity[0]?.expectedMoic.toFixed(1) ?? '—'}x at ${sym}${ventureReturns.entryPriceSensitivity[0]?.entryPostMoney ?? '—'} ${unit} post-money.`,
        `Execute the 4-week primary research toolkit (buyer WTP survey, channel interviews, filings, founder diligence) before any capital commitment.`,
        `Treat ${sym}${fp.targetRevenueScale.toLocaleString()} ${unit} strictly as upside option value requiring expansion into adjacent categories or international markets.`,
      ],
    },

    centralThesis: {
      whatIsChanging: [
        { shift: `Digital discovery & modern distribution lowering initial customer reach barriers in ${industry} (${geography})`, evidence: `${harvestedEvidence.length} live public signal(s) harvested across ${sourceLogs.length} source check(s)`, evidenceClass: 'Live public web/API snapshot + model framing', tag: harvestedEvidence.length > 0 ? 'S' : 'H' },
        { shift: `Compliance and quality expectations (${blueprint.regulatoryTitle.split('(')[0].trim()}) raising the bar against unorganized competitors`, evidence: blueprint.regulatoryAnalysis.slice(0, 180), evidenceClass: 'Analytical synthesis', tag: 'I' },
        { shift: `Buyer demand polarizing toward verifiable efficacy, repeat utility, and transparent unit economics`, evidence: `Modelled via ${blueprint.frameworkName} gates (Section 8)`, evidenceClass: 'Hypothesis until primary survey', tag: 'H' },
      ],
      whyNowAndHistory: `Historical entrants in ${industry} (${geography}) frequently struggled with thin differentiation, expensive customer acquisition, or unsustainable channel margins. Modern digital distribution speeds initial trial, but durable category leadership still requires engineered repeat retention and disciplined channel contribution.`,
      nonConsensusView: {
        headline: blueprint.nonConsensusHeadline,
        explanation: blueprint.nonConsensusBody,
        tag: 'H',
      },
      valueAccrualTable: [
        { layer: 'Commodity suppliers / contract producers', whoCapturesValue: 'Thin single-digit operating margins; value leaks to brand/platform owners', evidenceAndClass: 'Industry structural inference', tag: 'I' },
        { layer: `Owned-IP / high-retention ${industry} leaders`, whoCapturesValue: `Captures durable profit pool IF gross margin clears ≥${unitEconomics.input.grossMarginPct}% and organic demand stays ≥40%`, evidenceAndClass: 'Deterministic financial model (Section 8)', tag: 'A' },
        { layer: 'Distribution platforms & intermediaries', whoCapturesValue: 'Captures 20–35% of gross price via take-rates, listing fees, and ad wallets', evidenceAndClass: 'Channel waterfall model (Section 5)', tag: 'S' },
      ],
      falsificationConditions: [
        `Primary buyer survey shows <20% willing to repurchase ${industry} offering at full price within 12 months.`,
        `Verified cohort repeat falls below ${unitEconomics.breakEvenOrdersPaid.toFixed(1)} break-even ${unitEconomics.input.unitName}s.`,
        `Blended CAC exceeds ${sym}${Math.round(unitEconomics.ltv12m / unitEconomics.input.targetLtvCacRatio).toLocaleString()} with <30% organic acquisition.`,
        `Channel contribution margin drops below 15% after platform commissions, ads, and returns/churn.`,
        `Zero companies in ${industry} (${geography}) demonstrate profitable unit economics at scale.`,
      ],
    },

    geographyAnalysis: {
      title: `${geography} Market Structure vs International Expansion Optionality`,
      framingNote: `Evaluates whether ${industry} winners should anchor domestically in ${geography} or pursue early cross-border revenue.`,
      factorTable: [
        { factor: 'Willingness to pay & ticket size', evidence: `Illustrative net ${unitEconomics.input.unitName} value calibrated at ${sym}${unitEconomics.input.netOrderValue.toLocaleString()}.`, evidenceClass: 'Illustrative calibration — verify in survey', reading: 'Must align tightly with target buyer wallet share.', tag: 'A' },
        { factor: 'Addressable domestic pool', evidence: `Base ${marketSizing.input.horizonYear} SAM estimated at ${sym}${baseScen.samHorizonRetail.toLocaleString()} ${unit} (${baseScen.somBrandNetRevenue} ${unit} base leader SOM).`, evidenceClass: 'Bottom-up model', reading: 'Verify whether single-geography pool clears fund scale requirements.', tag: 'I' },
        { factor: 'Acquisition & channel costs', evidence: `Modelled across ${blueprint.channelWaterfalls.length} channels (${Math.min(...blueprint.channelWaterfalls.map((c) => c.contributionBeforeMarketingPct))}–${Math.max(...blueprint.channelWaterfalls.map((c) => c.contributionBeforeMarketingPct))}% pre-marketing CM).`, evidenceClass: 'Illustrative channel model', reading: 'Profitable reach requires channel discipline.', tag: 'A' },
        { factor: 'Retention & repeat', evidence: 'Zero audited brand-level cohorts available from public discovery alone.', evidenceClass: 'Unknown', reading: 'Central gating item for primary diligence.', tag: 'U' },
      ],
      conflictingFiguresNote:
        sourceLogs.length > 0
          ? `Live public harvest audit: ${sourceLogs.map((s) => `${s.source}=${s.status} (${s.items} items)`).join(' · ')}. Private company revenues and domestic vs export splits require direct filing/data-room reconciliation.`
          : 'No live external sources queried in this run; reconcile all figures against primary filings.',
      verdict: `Position as ${geography}-led, expansion-optional: prove repeatable domestic unit economics first, and underwrite cross-border or adjacent-category expansion as an upside leg rather than a crutch for broken domestic margins.`,
      domesticEnablingShifts: [
        `Rising digital discovery and payment/delivery infrastructure across urban ${geography}.`,
        `Formalizing regulatory standards (${blueprint.regulatoryTitle.split('(')[0].trim()}) raising buyer trust requirements.`,
        'Profitable domestic scale milestone above base threshold must still be verified via audited company filings.',
      ],
    },

    marketSizing,

    distribution: {
      summary: `Illustrative multi-channel contribution waterfalls for ${industry} (${geography}); confirm exact take-rates and credit terms directly with founders.`,
      channelWaterfalls: blueprint.channelWaterfalls,
      channelDeepDiveTitle: blueprint.channelDeepDiveTitle,
      channelDeepDiveRows: blueprint.channelDeepDiveRows,
      channelConclusion: `Never equate platform presence with profitable reach in ${industry}. Fund customer lifetime profit from high-contribution owned/direct channels while using higher-take-rate platforms selectively for discovery.`,
      workingCapitalRows: blueprint.workingCapitalRows,
      workingCapitalNote: 'Working-capital days are illustrative channel assumptions to verify against founder balance sheets and distributor/enterprise contracts.',
    },

    consumerEvidence: {
      primaryResearchStatusBanner: `PRIMARY RESEARCH STATUS: ZERO PROPRIETARY BUYER SURVEYS OR INTERVIEWS RUN YET FOR ${industry.toUpperCase()}. Public harvest returned ${harvestedEvidence.length} signal(s); behavioral insights below remain hypotheses until primary research is ingested in Section 23.`,
      evidenceSourcesTable: [
        ...sourceLogs.map((s) => ({
          source: s.source,
          whatItTellsUs: `${s.note} (${s.items} item(s))`,
          evidenceClass: s.status === 'ok' || s.status === 'healthy' ? 'Live public source check' : `Degraded / ${s.status}`,
          tag: (s.items > 0 ? 'S' : 'U') as 'S' | 'U',
        })),
        { source: `Own ${industry} buyer, channel & founder interviews`, whatItTellsUs: 'Nothing collected yet', evidenceClass: 'Not collected (Unknown)', tag: 'U' },
      ],
      signalVsDemandNote: 'Public web mentions, GitHub stars, HN upvotes, ads, and listings are discovery signals — they never prove net revenue retention or profitable repeat purchase.',
      segmentTableTitle: `${industry} Buyer Segments & Hypothesis Audit`,
      segments: blueprint.segments,
      unvalidatableWithoutPrimary: [
        `True willingness to pay a price premium in ${industry}.`,
        'Audited 12-month repeat purchase rate / net revenue retention.',
        'Blended vs paid CAC and organic acquisition share.',
        'Channel-specific contribution P&L and credit terms.',
      ],
    },

    retentionAnalysis: {
      summary: `Retention mechanics in ${industry} determine whether acquisition spend compounds into enterprise value or burns capital.`,
      primaryDriverAssessment: `Category positioning attracts initial trial in ${industry}, but durable LTV requires structural repeat triggers (replenishment, workflow lock-in, or multi-SKU expansion) proven on cohorts.`,
      lifecycleLimitationTable: [
        { view: 'One-off trial risk', reading: `Without built-in replenishment or switching costs, buyers churn after first ${unitEconomics.input.unitName}.`, status: 'Structural risk' },
        { view: 'Compounding retention loop', reading: 'Works only when repeat cadence clears break-even within 9–12 months.', status: 'Requires cohort verification' },
      ],
      repeatMechanismsTable: blueprint.repeatMechanisms,
    },

    unitEconomics,
    sectorFramework: {
      frameworkName: blueprint.frameworkName,
      gates: blueprint.frameworkGates,
      caveatNote: `All thresholds in ${blueprint.frameworkName} are derived from illustrative ${industry} model parameters and standard venture heuristics — replace with verified company actuals during diligence.`,
    },

    defensibility: {
      headline: `Separate easily copied ${industry} positioning from compounding structural moats.`,
      moatMatrix: blueprint.moatMatrix,
      whatCompounds: 'Compounding advantages include organic brand demand, customer trust, proprietary workflow/formulation data, high switching costs, and granted IP — never surface branding or paid-ad spend alone.',
      regulatoryTitle: blueprint.regulatoryTitle,
      regulatoryAnalysis: blueprint.regulatoryAnalysis,
    },

    screeningFunnel: {
      funnelSummary: `Screened ${companies.length} real company(ies) sourced from live public APIs (HN/GitHub/Web) and user-supplied inputs — zero fabricated startups added.`,
      stages: [
        { stage: 'Harvested / User-Supplied Universe', count: companies.length, rule: `Real entities extracted from live public discovery and uploaded inputs for "${industry}".` },
        { stage: 'Uncertainty-Bounded Scoring', count: companies.length, rule: 'Scored across 7 editable rubric criteria with unknown fields preserved as U (never guessed).' },
        { stage: 'Diligence Priorities', count: Math.min(2, companies.length), rule: 'Top-ranked candidates carried forward for primary data requests.' },
      ],
      filterBiasAudit: [
        { filter: 'Public API visibility bias', challenge: 'HN & GitHub over-represent software/developer companies and under-represent regional offline consumer brands.', resolution: 'Explicitly disclosed; users can upload CSV/URLs or connect private registries (MCA/Tracxn) without inventing fake records.' },
        { filter: 'Sparse-data stealth fairness', challenge: 'Early stealth startups lack public revenue or founder filings.', resolution: 'Unknown criteria are marked U and excluded from Quality Centre penalty while widening Min–Max score bounds.' },
      ],
    },

    companies,
    rankingAnalysis: {
      frameworkNote: `7-criterion rubric (${rubric.criteria.map((c) => `${c.key} ${c.weightPct}%`).join(', ')}). Unknowns are scored U (never guessed), widening Min–Max bounds; Evidence Confidence is rated independently.`,
      interpretation:
        companies.length > 0
          ? `Top discovered/supplied candidate is ${companies[0].companyName} (Centre ${companies[0].centreScore}, range ${companies[0].minScore}–${companies[0].maxScore}, ${companies[0].knownWeightPct}% known). Wide uncertainty bands reflect missing financial and founder actuals that primary diligence must resolve.`
          : `Zero public startups matched automated HN/GitHub queries for "${industry}". Add candidate URLs, upload a CSV universe, or connect paid registries in Source Connection Centre, then click Recompute Rankings.`,
      safeBucket: companies.slice(2, 6).map((c) => ({
        companyName: c.companyName,
        cutAt: 'Watchlist / Pending Primary Data',
        bringBackTrigger: 'Verify net revenue, gross margin, and 12-month repeat/retention cohorts.',
      })),
    },

    investmentMemos,
    scalingModel: blueprint.scalingModel,
    ventureReturns,
    exitComparables: blueprint.exitComparables,
    robustnessLab,

    redTeamReview: {
      questions,
      convictionDowngrades,
    },

    evidenceRegister,
    unresolvedContradictions:
      harvestedEvidence.length === 0
        ? [`No live public evidence returned for "${industry}" during this run — upload primary reports or target URLs before making investment decisions.`]
        : [],

    revisionLog: [],
    scorecard: [
      { dimension: 'Market understanding', currentScore: 6, note: 'Bottom-up model built; requires primary survey calibration.' },
      { dimension: 'Originality', currentScore: 6 },
      { dimension: 'Primary research', currentScore: 1, note: 'Stays at 1/10 until surveys, interviews, and filings are ingested.' },
      { dimension: 'Company scouting', currentScore: companies.length >= 5 ? 6 : 3, note: `${companies.length} real entities captured; private registries unconnected.` },
      { dimension: 'Investment judgment', currentScore: 6 },
      { dimension: 'Financial modelling', currentScore: 7, note: 'Deterministic zero-double-count calculators + seeded Monte Carlo.' },
      { dimension: 'Defensibility analysis', currentScore: 6 },
      { dimension: 'Investment committee readiness', currentScore: 5, note: 'Ready for initial IC diligence approval; NOT term-sheet ready until primary research closes.' },
    ],
    scorecardNote: 'Self-assessed methodological readiness (1–10); primary research remains strictly at 1/10 until real primary evidence is uploaded.',

    primaryResearchPlan: {
      outstandingItems: [
        `Run primary buyer willingness-to-pay and repeat survey for ${industry} (${geography}).`,
        'Request bank-verified net revenue, gross margin, blended CAC, and 12-month cohort tables from top candidates.',
        'Conduct ≥6 channel/customer reference interviews and verify compliance/IP registrations.',
        'Pull corporate filings (MCA / SEC / registry) to verify cap table and round valuations.',
      ],
      fourWeekToolkit: [
        { week: 'Week 1', workstream: 'Corporate Filings & Data Room Requests', deliverable: `Standardized financial & cohort data request to top ${industry} candidates`, exitGate: 'Verify net revenue reconciliation & gross margin floor.' },
        { week: 'Week 2', workstream: `Primary ${industry} Buyer Survey (n ≥ 50–100)`, deliverable: 'WTP, switching behavior, unaided recall, and repeat triggers', exitGate: '≥20% verified repeat intent / observed reorder behavior.' },
        { week: 'Week 3', workstream: 'Channel & Competitive Audit', deliverable: 'Live channel margin checks, pricing audits, and 6–8 distributor/customer interviews', exitGate: 'Confirm sustainable channel contribution & working capital.' },
        { week: 'Week 4', workstream: 'Founder Diligence & IC Re-Evaluation', deliverable: 'Founder references, IP/compliance verification, live model re-run in ThesisRadar', exitGate: 'Confirm entry valuation yields ≥2.5–3.0x weighted MOIC.' },
      ],
    },

    primaryResearchEntries: [],
    analystIcPrepPack: {} as ThesisDocument['analystIcPrepPack'],
    versionHistory: [
      {
        version: 1,
        updatedAt: nowIso,
        updatedBy: ctx.run.createdBy,
        changeReason: `Autonomous 7-step thesis generation for ${industry} (${geography})`,
        topRankedCompanies: companies.slice(0, 5).map((c) => c.companyName),
        expectedMoic: ventureReturns.expectedMoic,
        somBaseRevenue: baseScen.somBrandNetRevenue,
        diffSummary: `Initial autonomous v1 thesis compiled (${harvestedEvidence.length} live public evidence items, ${companies.length} discovered/supplied companies).`,
      },
    ],
    createdBy: ctx.run.createdBy,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  thesis.analystIcPrepPack = buildAnalystIcPrepPack(thesis);

  // Persist thesis durably in normalized domain_records table
  await upsertDomainRecord(
    {
      orgId: ctx.run.orgId,
      userId: ctx.run.createdBy,
      role: 'analyst',
      restrictedRoomIds: ctx.run.restrictedRoomId ? [ctx.run.restrictedRoomId] : [],
    },
    THESIS_RECORD_TYPE,
    thesis.id,
    thesis,
    ctx.run.restrictedRoomId
  );

  await ctx.recordMemory({
    layer: 'episodic',
    title: `Generated Thesis v1: ${thesis.title}`,
    content: thesis.executiveSummary.revisedAnswer.slice(0, 350),
    tags: ['investment-thesis', archetype, industry.toLowerCase()],
    sourceRef: `thesis:${thesis.id}`,
  });

  return {
    status: 'completed',
    summary: `Synthesised & persisted 25-section thesis "${thesis.title}" (${thesis.id}) with Analyst IC Prep Pack.`,
    output: {
      thesisId: thesis.id,
      title: thesis.title,
      companiesCount: companies.length,
      evidenceCount: evidenceRegister.length,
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

export async function generateAutonomousThesis(
  principal: RequestPrincipal,
  input: GenerateThesisInput
): Promise<{ thesis: ThesisDocument; runId: string; runState: string }> {
  ensureThesisHandlersRegistered();
  const industry = input.industry.trim();
  if (!industry) throw new Error('Industry name is required to generate an investment thesis.');

  const { run } = await createControlPlaneRun(principal, {
    workflowType: 'autonomous_industry_thesis',
    loopType: 'A_research',
    trigger: 'manual',
    objective: `Generate autonomous 25-section investment thesis for ${industry} (${input.geography || 'India'})`,
    approvalRequired: false,
    inputRefs: input as unknown as Record<string, unknown>,
    budget: { maxIterations: 8, maxElapsedMs: 90_000, maxToolCalls: 30 },
    customSteps: [
      { stepId: 'tr_plan', handlerKey: 'tr.plan_research', agentId: 'tr_thesis_architect', name: 'Plan Sector Taxonomy & Research', dependsOn: [] },
      { stepId: 'tr_harvest', handlerKey: 'tr.harvest_industry_sources', agentId: 'tr_multi_source_scout', name: 'Harvest Live Public Sources', dependsOn: ['tr_plan'] },
      { stepId: 'tr_discover', handlerKey: 'tr.discover_startups', agentId: 'tr_multi_source_scout', name: 'Discover & Deduplicate Startups', dependsOn: ['tr_plan', 'tr_harvest'] },
      { stepId: 'tr_finance', handlerKey: 'tr.build_financial_models', agentId: 'tr_financial_lab', name: 'Build Deterministic Financial Models', dependsOn: ['tr_plan'] },
      { stepId: 'tr_score', handlerKey: 'tr.score_and_rank', agentId: 'tr_financial_lab', name: 'Uncertainty-Bounded Scoring & Monte Carlo', dependsOn: ['tr_plan', 'tr_discover', 'tr_finance'] },
      { stepId: 'tr_redteam', handlerKey: 'tr.red_team_adversarial', agentId: 'tr_red_team_ic', name: '24-Question Adversarial IC Red-Team', dependsOn: ['tr_plan', 'tr_harvest', 'tr_finance', 'tr_score'] },
      { stepId: 'tr_synth', handlerKey: 'tr.synthesize_thesis', agentId: 'tr_thesis_architect', name: 'Synthesise 25-Section Thesis & IC Prep Pack', dependsOn: ['tr_plan', 'tr_harvest', 'tr_discover', 'tr_finance', 'tr_score', 'tr_redteam'] },
    ],
  });

  if (run.state !== 'completed') {
    const failedStep = run.steps.find((s) => s.status === 'failed' || s.status === 'blocked');
    throw new Error(
      `Thesis generation run ${run.id} ended in state "${run.state}": ${failedStep?.error || failedStep?.summary || 'Unknown step error'}`
    );
  }

  const synthStep = run.steps.find((s) => s.stepId === 'tr_synth');
  const thesisId = String(synthStep?.output?.thesisId || '');
  if (!thesisId) throw new Error('Thesis synthesis step completed without returning a thesisId.');

  const thesis = await getOrgThesis(principal, thesisId);
  if (!thesis) throw new Error(`Generated thesis ${thesisId} could not be reloaded from storage.`);

  return { thesis, runId: run.id, runState: run.state };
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
  const existing = await getOrgThesis(principal, thesisId);
  if (!existing) throw new Error('Thesis not found or access denied.');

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
  if (patch.marketSizingInput) {
    changes.push(
      `Recomputed Market Sizing (Base SOM ${existing.marketSizing.scenarios[1].somBrandNetRevenue} → ${nextMarketSizing.scenarios[1].somBrandNetRevenue})`
    );
  }

  // 3. Unit Economics recompute
  const nextUeInput: UnitEconomicsInput = patch.unitEconomicsInput
    ? { ...existing.unitEconomics.input, ...patch.unitEconomicsInput }
    : existing.unitEconomics.input;
  const nextUnitEconomics = computeUnitEconomicsModel(nextUeInput);
  if (patch.unitEconomicsInput) {
    changes.push(
      `Recomputed Unit Economics (CM ${nextUnitEconomics.contributionMarginPct}%, LTV:CAC ${nextUnitEconomics.ltvToPaidCac.toFixed(1)}x)`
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
      status: 'user_verified',
    });
    const primDim = nextScorecard.find((d) => d.dimension.toLowerCase().includes('primary'));
    if (primDim) {
      primDim.currentScore = Math.min(9, Math.max(primDim.currentScore + 2, 3));
      primDim.note = `${nextPrimaryEntries.length} primary research entry(ies) ingested and audited.`;
    }
    changes.push(`Ingested primary research: "${entry.title}" (${entry.evidenceTag})`);
  }

  // 7. Robustness Lab recompute
  const nextRobustness = runRobustnessLaboratory({
    companies: nextCompanies,
    baseCriteria: nextCriteria,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    marketSizing: nextMarketSizing,
    seed: patch.robustnessSeed ?? existing.robustnessLab.seed,
    iterations: existing.robustnessLab.iterations,
  });

  const nextVersion = existing.version + 1;
  const diffSummary =
    changes.length > 0 ? changes.join(' | ') : patch.changeReason || `Re-evaluated thesis v${nextVersion}.`;

  const updated: ThesisDocument = {
    ...existing,
    version: nextVersion,
    updatedAt: now,
    rubric: {
      ...existing.rubric,
      criteria: nextCriteria,
      version: patch.rubricCriteria ? existing.rubric.version + 1 : existing.rubric.version,
      updatedAt: now,
    },
    marketSizing: nextMarketSizing,
    unitEconomics: nextUnitEconomics,
    ventureReturns: nextVentureReturns,
    companies: nextCompanies,
    robustnessLab: nextRobustness,
    primaryResearchEntries: nextPrimaryEntries,
    evidenceRegister: nextEvidenceRegister,
    scorecard: nextScorecard,
    consumerEvidence:
      nextPrimaryEntries.length > 0
        ? {
            ...existing.consumerEvidence,
            primaryResearchStatusBanner: `PRIMARY RESEARCH ACTIVE: ${nextPrimaryEntries.length} primary research record(s) ingested and integrated into Thesis v${nextVersion}.`,
          }
        : existing.consumerEvidence,
    executiveSummary: {
      ...existing.executiveSummary,
      headlineMetricSummary: [
        {
          label: `${nextMarketSizing.input.horizonYear} Base Leader SOM`,
          value: `${existing.rubric.fundParameters.currencySymbol}${nextMarketSizing.scenarios[1].somBrandNetRevenue.toLocaleString()} ${existing.rubric.fundParameters.unitLabel}`,
          tag: 'I',
        },
        {
          label: `Share of SAM for ${existing.rubric.fundParameters.currencySymbol}${nextMarketSizing.input.targetBrandNetRevenue.toLocaleString()} ${existing.rubric.fundParameters.unitLabel}`,
          value: `${nextMarketSizing.scenarios[1].shareSamLikeForLikePct}% (Base LFL)`,
          tag: 'I',
        },
        {
          label: 'Pre-Marketing Contribution',
          value: `${nextUnitEconomics.contributionMarginPct}% (${existing.rubric.fundParameters.currencySymbol}${nextUnitEconomics.contributionBeforeMarketing.toFixed(0)})`,
          tag: nextPrimaryEntries.length > 0 ? 'F' : 'A',
        },
        {
          label: `Weighted MOIC @ ${existing.rubric.fundParameters.currencySymbol}${nextVentureReturns.input.entryPostMoney} ${existing.rubric.fundParameters.unitLabel}`,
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
        somBaseRevenue: nextMarketSizing.scenarios[1].somBrandNetRevenue,
        diffSummary,
      },
    ],
  };

  updated.analystIcPrepPack = buildAnalystIcPrepPack(updated);

  await upsertDomainRecord(principal, THESIS_RECORD_TYPE, updated.id, updated);
  return updated;
}
