// ThesisRadar V3 — Isolated Authorised Reference Research Case
// Title: "Indian Kids' Toys — Reference Investment Thesis, 2 December 2026"
// Provenance: "Imported research case" (stored separately from live customer workspaces; read-only unless explicitly cloned).
// Disclaimer: Imported independent research case for methodological reference only.
// Sauce.vc did NOT commission, approve, endorse, or validate ThesisRadar software.
// All financial models, uncertainty-bounded company scores, Monte Carlo robustness runs,
// and the Analyst IC Preparation Pack are independently computed via deterministic TypeScript engines.

import { buildDevilsAdvocateReviewV5 } from './assassinationEngine';
import {
  computeMarketSizingModel,
  computeUnitEconomicsModel,
  computeVentureReturnModel,
  runRobustnessLaboratory,
  scoreCompanyWithRubric,
} from './financialLab';
import { buildAnalystIcPrepPack } from './icPrepGenerator';
import { computeInformationValuePlan } from './informationValueEngine';
import { evaluateMandateAlignmentV5 } from './mandateAlignmentV5';
import { buildResearchDepthBriefV5 } from './researchDepthV5';
import { evaluateResearchQualityGateV5 } from './researchQualityGateV5';
import { createDefaultRubric, DEFAULT_SEVEN_CRITERIA } from './rubricStudio';
import type {
  ConfidenceLevel,
  CriterionScoreValue,
  DeepInvestmentMemo,
  EvidenceRegisterItem,
  EvidenceTag,
  MarketSizingInput,
  MarketSizingModel,
  RedTeamQuestion,
  RevisionLogEntry,
  RubricCriterionKey,
  ScalingModel,
  ScoredCompanyRecord,
  ThesisDocument,
  UnitEconomicsInput,
  UnitEconomicsModel,
  VentureReturnInput,
  VentureReturnModel,
} from './v3Types';
import type {
  CompiledFinancialModelBundleV4,
  CompiledModelInputV4,
  InformationValuePlanV4,
  ThesisAssassinationReportV4,
} from './v4Types';

export const TOYS_REFERENCE_CASE_ID = 'ref_indian_kids_toys_2026_12_02';
export const TOYS_REFERENCE_CASE_TITLE =
  "Indian Kids' Toys — Reference Investment Thesis, 2 December 2026";

interface RawCompanySeed {
  id: string;
  companyName: string;
  subCategory: string;
  stage: string;
  funnelStatus: ScoredCompanyRecord['funnelStatus'];
  eliminationStage?: string;
  eliminationReason?: string;
  bringBackTrigger?: string;
  scores: Record<RubricCriterionKey, CriterionScoreValue>;
  evidenceConfidence: ConfidenceLevel;
  revenueSummary: string;
  fundingSummary: string;
  evidenceTags: EvidenceTag[];
  knownUnknowns: string[];
  version1RankNote?: string;
}

const TOYS_32_COMPANY_SEEDS: RawCompanySeed[] = [
  {
    id: 'toy_skillmatics',
    companyName: 'Skillmatics',
    subCategory: 'Learning & activity kits (0–8+ yrs)',
    stage: 'Growth / Late Stage',
    funnelStatus: 'quality_benchmark',
    eliminationStage: 'Stage & Valuation Gate (Quality Benchmark)',
    eliminationReason: 'Exceeds early-stage check & valuation mandate; ~80% revenue outside India; kept as category quality benchmark.',
    scores: { RQ: 5, MO: 5, UE: 3, CA: 4, FM: 5, DA: 5, VF: 1 },
    evidenceConfidence: 'Medium',
    revenueSummary: 'Conflicting reports: ~₹500 cr (OPEN), ~$100M FY25 (guest post), ₹103 cr Indian entity operating rev with ₹2.5 cr net loss FY25 (Entrackr). Consolidated filing required.',
    fundingSummary: 'Growth-stage institutional backed; turned down $750k India-only offer early on.',
    evidenceTags: ['F', 'S', 'U'],
    knownUnknowns: ['Consolidated audited revenue split', 'India-specific CAC and gross margin', 'Cohort repeat rate'],
  },
  {
    id: 'toy_smartivity',
    companyName: 'Smartivity',
    subCategory: 'STEM & craft activity kits',
    stage: 'Growth / Series A-B (verify stage fit)',
    funnelStatus: 'diligence_priority',
    scores: { RQ: 4, MO: 4, UE: 3, CA: 4, FM: 'U', DA: 4, VF: 'U' },
    evidenceConfidence: 'Medium',
    revenueSummary: 'FY23 ₹30.7 cr, FY24 ₹36.1 cr, FY25 ₹52.7 cr (+46%); PAT ₹4.2 cr; est. EBITDA ₹6.9 cr (13%). Founder cites ~₹55 cr & ₹80 cr target. ~60% domestic, ~40% exports.',
    fundingSummary: '~$3.25M raised (reports up to $5.88M): S Chand (23.29% in 2019), AdvantEdge, ₹5 cr existing-backer round.',
    evidenceTags: ['S', 'F', 'U'],
    knownUnknowns: ['Current round valuation & stage fit', 'Domestic vs export gross margin split', 'Founder background verification', 'Repeat cohort rate & CAC'],
    version1RankNote: 'Moved from 2nd (66.3 in v1) to 1st (76; range 65–81) due to filed revenue, profitability, 46% growth, patent claims & offline reach.',
  },
  {
    id: 'toy_playshifu',
    companyName: 'PlayShifu',
    subCategory: 'AR / phygital educational toys',
    stage: 'Series B+ (Late Stage)',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope / Stage Gate',
    eliminationReason: 'Well-funded late-stage valuation outside early-stage cheque mandate; export-first (started Amazon US 2017).',
    scores: { RQ: 4, MO: 4, UE: 'U', CA: 'U', FM: 'U', DA: 3, VF: 1 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Scaled export-led phygital brand; current India domestic profitability unverified.',
    fundingSummary: 'Multiple institutional rounds; late-stage cap table.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Domestic margin & repeat', 'Current valuation & profitability'],
  },
  {
    id: 'toy_imagimake',
    companyName: 'Imagimake',
    subCategory: 'Art, craft & educational kits',
    stage: 'Series A (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Scope / Valuation Fit (Safe Bucket)',
    eliminationReason: 'Strong craft-kit brand; valuation inferred above early-stage target following Pidilite Ventures ₹34 cr round.',
    bringBackTrigger: 'Valuation & stage fit confirmed under fund mandate or secondary/follow-on flexibility.',
    scores: { RQ: 4, MO: 3, UE: 'U', CA: 'U', FM: 'U', DA: 4, VF: 2 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Established domestic craft & puzzle brand with offline/online distribution.',
    fundingSummary: 'Pidilite Ventures invested ₹34 cr (Entrepreneur India headline; implied valuation unverified).',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Verified post-money valuation', 'Cohort repeat & unit economics'],
  },
  {
    id: 'toy_playto_labs',
    companyName: 'Playto Labs',
    subCategory: 'Robotics & STEM kits',
    stage: 'Early Stage (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Level 2 — Insufficient Public Data (Safe Bucket)',
    eliminationReason: 'Older round with unconfirmed current operating status (<50% rubric criteria known).',
    bringBackTrigger: 'Confirm active operating status, verified net revenue, and organic acquisition share.',
    scores: { RQ: 'U', MO: 3, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'No recent filed or verified revenue found in public sources.',
    fundingSummary: 'Older early-stage round; current cap table unverified.',
    evidenceTags: ['U'],
    knownUnknowns: ['Current active revenue', 'Margin, repeat, distribution, founder availability'],
  },
  {
    id: 'toy_miko',
    companyName: 'Miko',
    subCategory: 'AI companion robots (₹15,000–25,000 + subscription)',
    stage: 'Growth / Late Stage',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope / Stage Gate',
    eliminationReason: 'High-ticket hardware (₹15,000–25,000) with growing losses; outside accessible price point & early-stage valuation.',
    scores: { RQ: 4, MO: 4, UE: 2, CA: 4, FM: 'U', DA: 3, VF: 1 },
    evidenceConfidence: 'Low',
    revenueSummary: '₹358 cr revenue with growing losses (OPEN); subscription + hardware model.',
    fundingSummary: 'Late-stage venture backed.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Subscription net retention & hardware payback', 'India vs US split'],
  },
  {
    id: 'toy_magic_crate',
    companyName: 'Magic Crate',
    subCategory: 'Activity subscription boxes',
    stage: 'Unconfirmed Status',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Level 2 — Insufficient Public Data',
    eliminationReason: 'Older rounds and unconfirmed standalone operating status (<50% rubric known).',
    scores: { RQ: 'U', MO: 3, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 3 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'No current standalone revenue figures available.',
    fundingSummary: 'Historical funding; current status unconfirmed.',
    evidenceTags: ['U'],
    knownUnknowns: ['Active operating status & standalone financials'],
  },
  {
    id: 'toy_pandas_box',
    companyName: "Panda's Box",
    subCategory: 'Cultural early-learning plush & musical mantra books (0–6)',
    stage: 'Seed',
    funnelStatus: 'diligence_priority',
    scores: { RQ: 3, MO: 3, UE: 'U', CA: 2, FM: 3, DA: 3, VF: 4 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Founder-stated ~₹1.5 cr/month in March 2026 (~₹18 cr run-rate; unclear if gross GMV or net). Launched April 2022; ~6,000 mantra books/mo claimed.',
    fundingSummary: '₹1.2 cr from Shark Tank India (valuation and investors not disclosed).',
    evidenceTags: ['F', 'S', 'U'],
    knownUnknowns: ['Filed/bank-verified net revenue vs GMV', '12-month cohort repeat rate', 'Blended CAC & discount reliance (50% flat discount observed)', 'BIS certification status'],
    version1RankNote: 'Moved from 1st (74.5 in v1) to 2nd (59; range 53–65): revenue is founder-stated, repeat/margin unknown, cultural theme copyable.',
  },
  {
    id: 'toy_gubbachhi',
    companyName: 'Gubbachhi',
    subCategory: 'Early-learning & activity kits',
    stage: 'Pre-Seed / Seed',
    funnelStatus: 'shortlist',
    scores: { RQ: 2, MO: 3, UE: 'U', CA: 3, FM: 'U', DA: 2, VF: 5 },
    evidenceConfidence: 'Low',
    revenueSummary: 'No filed revenue evidence publicly available; early traction signals only.',
    fundingSummary: 'Early-stage / accessible entry valuation.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Audited revenue', 'Repeat rate & CAC', 'Founder background'],
    version1RankNote: '3rd in v1 (64.6) -> statistical tie 3rd–4th (57; range 48–68) with LiLLBUD.',
  },
  {
    id: 'toy_lillbud',
    companyName: 'LiLLBUD',
    subCategory: 'Certified early-learning & activity toys',
    stage: 'Seed',
    funnelStatus: 'shortlist',
    scores: { RQ: 2, MO: 3, UE: 'U', CA: 3, FM: 'U', DA: 3, VF: 4 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Little verified traction or revenue evidence in public sources; recent round & certification claims.',
    fundingSummary: 'Recent early-stage funding round.',
    evidenceTags: ['F', 'U'],
    knownUnknowns: ['Net revenue scale', 'Unit economics & repeat', 'Founder-market depth'],
    version1RankNote: '4th in v1 (57.8) -> statistical tie 3rd–4th (57; range 48–68) with Gubbachhi.',
  },
  {
    id: 'toy_ariro',
    companyName: 'Ariro',
    subCategory: 'Montessori wooden toys (0–3)',
    stage: 'Pre-Seed / Seed (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Rescored (v1 Wood Cut Reversed -> Safe Bucket)',
    eliminationReason: 'Rescored rather than removed on category alone; grew 68.9% to ₹4.8 cr, stays mid-table in Safe Bucket.',
    bringBackTrigger: 'Expands beyond wooden niche into higher-repeat consumable/activity kits.',
    scores: { RQ: 3, MO: 2, UE: 'U', CA: 2, FM: 'U', DA: 2, VF: 5 },
    evidenceConfidence: 'Medium',
    revenueSummary: '₹4.8 cr revenue (+68.9% growth); accessible early valuation.',
    fundingSummary: 'Early-stage funded.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Gross margin & repeat beyond infancy wooden purchases'],
  },
  {
    id: 'toy_shumee',
    companyName: 'Shumee',
    subCategory: 'Wooden & eco-friendly developmental toys',
    stage: 'Seed (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Rescored (v1 Wood Cut Reversed -> Safe Bucket)',
    eliminationReason: 'Rescored mid-table; ₹9.6 cr after ~10 years reflects slow category scaling in premium wood.',
    bringBackTrigger: 'Growth accelerates above ~25–30% YoY via non-wood repeat categories.',
    scores: { RQ: 3, MO: 2, UE: 'U', CA: 2, FM: 'U', DA: 3, VF: 4 },
    evidenceConfidence: 'Medium',
    revenueSummary: '₹9.6 cr revenue after ~10 years of operations.',
    fundingSummary: 'Early-stage funded.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Current cohort repeat & contribution margin'],
  },
  {
    id: 'toy_snooplay',
    companyName: 'Snooplay',
    subCategory: 'Toy discovery marketplace & private label',
    stage: 'Seed (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Level 1 — Marketplace Model (Safe Bucket)',
    eliminationReason: 'Primarily marketplace rather than owned brand; mid-table score.',
    bringBackTrigger: 'Owned private-label brand spins out with >55% gross margin and repeat proof.',
    scores: { RQ: 3, MO: 2, UE: 'U', CA: 2, FM: 'U', DA: 3, VF: 4 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Marketplace GMV/revenue; private-label share unverified.',
    fundingSummary: 'Seed backed.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Owned-brand share of net revenue', 'Unit economics vs Amazon/FirstCry'],
  },
  {
    id: 'toy_the_elefant',
    companyName: 'The EleFant',
    subCategory: 'Toy rental subscription',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Marked Insufficient Information (Rental Model)',
    eliminationReason: 'Service/rental hygiene & reverse-logistics model; <50% criteria known (not rejected without data).',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Public revenue & rental churn metrics unavailable.',
    fundingSummary: 'Early-stage.',
    evidenceTags: ['U'],
    knownUnknowns: ['Rental reverse-logistics unit economics', 'Net revenue & subscriber churn'],
  },
  {
    id: 'toy_toyflix',
    companyName: 'Toyflix',
    subCategory: 'Toy rental service',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Marked Insufficient Information (Rental Model)',
    eliminationReason: 'Rental model with unverified reverse-logistics economics (<50% criteria known).',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'No public verified revenue.',
    fundingSummary: 'Undisclosed.',
    evidenceTags: ['U'],
    knownUnknowns: ['Subscriber retention & refurbishment cost per cycle'],
  },
  {
    id: 'toy_classmonitor',
    companyName: 'ClassMonitor',
    subCategory: 'Early-learning & institutional kits',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Marked Insufficient Information (Institutional Tilt)',
    eliminationReason: 'School/B2B tilt with insufficient recent public traction data (<50% known).',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'No recent verified consumer revenue data.',
    fundingSummary: 'Older seed round.',
    evidenceTags: ['U'],
    knownUnknowns: ['Consumer vs school revenue mix', 'Current run-rate'],
  },
  {
    id: 'toy_wiingy',
    companyName: 'Wiingy',
    subCategory: 'EdTech / institutional learning',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Marked Insufficient Information (Institutional / EdTech)',
    eliminationReason: 'EdTech/tutoring tilt rather than consumer toy brand (<50% known).',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'No toy-brand consumer revenue verified.',
    fundingSummary: 'Early-stage.',
    evidenceTags: ['U'],
    knownUnknowns: ['Consumer product mix'],
  },
  {
    id: 'toy_desi_toys',
    companyName: 'Desi Toys',
    subCategory: 'Traditional Indian wooden & heritage games',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Insufficient Data (Traditional / Wood)',
    eliminationReason: 'Traditional wood/heritage niche with <50% public criteria known.',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Not publicly disclosed.',
    fundingSummary: 'Bootstrapped / early.',
    evidenceTags: ['U'],
    knownUnknowns: ['Net revenue, growth rate, repeat behavior'],
  },
  {
    id: 'toy_varnam',
    companyName: 'Varnam',
    subCategory: 'Channapatna craft & wooden toys',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Insufficient Data (Craft / Wood)',
    eliminationReason: 'Artisanal wooden craft brand with <50% public criteria known.',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Not publicly disclosed.',
    fundingSummary: 'Undisclosed.',
    evidenceTags: ['U'],
    knownUnknowns: ['Scale capacity, revenue, repeat'],
  },
  {
    id: 'toy_butterfly_edufields',
    companyName: 'Butterfly Edufields',
    subCategory: 'School & STEM DIY kits',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Marked Insufficient Information (Institutional Kits)',
    eliminationReason: 'Heavy school/institutional orientation with <50% consumer criteria known.',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Recent verified consumer split unavailable.',
    fundingSummary: 'Older rounds.',
    evidenceTags: ['U'],
    knownUnknowns: ['Direct consumer vs B2B school split'],
  },
  {
    id: 'toy_bombay_toy_co',
    companyName: 'Bombay Toy Co',
    subCategory: 'Wooden & traditional toys',
    stage: 'Early Stage',
    funnelStatus: 'insufficient_data',
    eliminationStage: 'Insufficient Data (Wood / Traditional)',
    eliminationReason: 'Niche wooden catalog with <50% criteria known.',
    scores: { RQ: 'U', MO: 2, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Not publicly disclosed.',
    fundingSummary: 'Undisclosed.',
    evidenceTags: ['U'],
    knownUnknowns: ['Revenue, margins, repeat'],
  },
  {
    id: 'toy_aditi_toys',
    companyName: 'Aditi Toys',
    subCategory: 'General-trade domestic toy manufacturer',
    stage: 'Established Manufacturer',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope Gate — Maker Margin Structure',
    eliminationReason: 'Primarily volume manufacturer/distributor (8–10% maker margin profile); strong offline reach benchmark (180+ distributors, 15,000+ stores).',
    scores: { RQ: 4, MO: 2, UE: 1, CA: 2, FM: 'U', DA: 4, VF: 3 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Scaled offline toy maker; 180+ distributors serving 15,000+ stores (company claim).',
    fundingSummary: 'Established domestic operator.',
    evidenceTags: ['F', 'U'],
    knownUnknowns: ['Branded D2C margin vs manufacturing margin'],
  },
  {
    id: 'toy_wippi',
    companyName: 'Wippi',
    subCategory: 'Activity & learning vertical',
    stage: 'Pre-Seed',
    funnelStatus: 'shortlist',
    scores: { RQ: 1, MO: 4, UE: 'U', CA: 2, FM: 'U', DA: 2, VF: 4 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Weakest traction/revenue evidence among top 5; fits target vertical.',
    fundingSummary: 'Pre-seed / early.',
    evidenceTags: ['U'],
    knownUnknowns: ['Verified revenue, repeat, CAC, founder depth'],
    version1RankNote: '5th in v1 (44.9) -> remains 5th (51; range 43–63).',
  },
  {
    id: 'toy_jackinthebox',
    companyName: 'JackInTheBox',
    subCategory: 'Art & craft activity kits (multi-country)',
    stage: 'Seed (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Level 2 — Multi-Country / Scope Split (Safe Bucket)',
    eliminationReason: 'Sells across 14 countries and partly to adults; kept in Safe Bucket pending India share verification.',
    bringBackTrigger: 'Verify India domestic revenue share, gross margin, and repeat rate.',
    scores: { RQ: 2, MO: 3, UE: 'U', CA: 2, FM: 'U', DA: 2, VF: 4 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Multi-country craft kits; India domestic net revenue unverified.',
    fundingSummary: 'Early-stage.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['India vs export revenue split', 'Repeat cohort metrics'],
  },
  {
    id: 'toy_kido',
    companyName: 'Kido',
    subCategory: 'Early childhood / toys & preschool',
    stage: 'Growth / Late Stage',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope / Stage Gate',
    eliminationReason: 'Valuation and business scope outside early-stage Indian consumer toy brand mandate (<50% known).',
    scores: { RQ: 'U', MO: 3, UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 1 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Valuation above early-stage range; toy-brand revenue unverified.',
    fundingSummary: 'Growth-stage backed.',
    evidenceTags: ['U'],
    knownUnknowns: ['Standalone consumer toy P&L'],
  },
  {
    id: 'toy_legend_of_toys',
    companyName: 'Legend of Toys',
    subCategory: 'Collectibles / kidult toys',
    stage: 'Seed (Safe Bucket)',
    funnelStatus: 'safe_bucket',
    eliminationStage: 'Level 1 — Kidult Scope & Revenue Discrepancy (Safe Bucket)',
    eliminationReason: 'Adult collectibles focus plus wide discrepancy between claimed revenue and audited FY25 filing.',
    bringBackTrigger: 'Confirm 0–12 kids scope, reconcile filed net revenue, and confirm early-stage valuation.',
    scores: { RQ: 1, MO: 2, UE: 'U', CA: 3, FM: 'U', DA: 3, VF: 2 },
    evidenceConfidence: 'Medium',
    revenueSummary: 'Large gap between press/claimed scale and filed FY25 revenue; scope leans kidult.',
    fundingSummary: 'Early-stage.',
    evidenceTags: ['S', 'F'],
    knownUnknowns: ['0–12 kids share of revenue', 'Actual valuation'],
  },
  {
    id: 'toy_jammbo',
    companyName: 'Jammbo',
    subCategory: 'Ride-ons & plastic toys (B2B + B2C maker)',
    stage: 'Established Maker',
    funnelStatus: 'eliminated_l1',
    eliminationStage: 'Level 1 — Maker Margin Profile',
    eliminationReason: 'Largely a contract/OEM maker mixing B2B and B2C; maker margin profile below brand threshold.',
    scores: { RQ: 2, MO: 2, UE: 1, CA: 2, FM: 'U', DA: 3, VF: 3 },
    evidenceConfidence: 'Low',
    revenueSummary: 'Mixes B2B manufacturing and B2C ride-ons; brand-only net margin unverified.',
    fundingSummary: 'Operator-funded.',
    evidenceTags: ['S', 'U'],
    knownUnknowns: ['Standalone branded B2C gross margin'],
  },
  {
    id: 'toy_candytoy',
    companyName: 'Candytoy',
    subCategory: 'B2B confectionery & promotional toy maker',
    stage: 'B2B Manufacturer',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope Gate — B2B Maker',
    eliminationReason: 'B2B promotional toy manufacturer (8–10% maker margins), not a consumer brand.',
    scores: { RQ: 'U', MO: 2, UE: 1, CA: 1, FM: 'U', DA: 'U', VF: 3 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'B2B promotional manufacturing; outside consumer brand scope.',
    fundingSummary: 'Industrial operator.',
    evidenceTags: ['S'],
    knownUnknowns: ['N/A — outside mandate scope'],
  },
  {
    id: 'toy_toyshine',
    companyName: 'Toyshine',
    subCategory: 'Marketplace toy trader / importer',
    stage: 'Marketplace Trader',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope Gate — Trader Model',
    eliminationReason: 'Marketplace catalog trading without owned IP or brand-level gross margin.',
    scores: { RQ: 'U', MO: 2, UE: 1, CA: 1, FM: 'U', DA: 'U', VF: 3 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Marketplace SKU trading; no owned IP moat.',
    fundingSummary: 'Bootstrapped trader.',
    evidenceTags: ['S'],
    knownUnknowns: ['Gross margin after marketplace fees'],
  },
  {
    id: 'toy_webby',
    companyName: 'Webby',
    subCategory: 'Marketplace toy trader / private label',
    stage: 'Marketplace Trader',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope Gate — Trader Model',
    eliminationReason: 'Low-moat marketplace catalog trading without owned design defensibility.',
    scores: { RQ: 'U', MO: 2, UE: 1, CA: 1, FM: 'U', DA: 'U', VF: 3 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Marketplace seller; no verified brand repeat.',
    fundingSummary: 'Bootstrapped trader.',
    evidenceTags: ['S'],
    knownUnknowns: ['Branded search & repeat rate'],
  },
  {
    id: 'toy_bidso',
    companyName: 'Bidso',
    subCategory: 'B2B contract toy manufacturing platform',
    stage: 'B2B Supply Chain',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope Gate — B2B Maker',
    eliminationReason: 'B2B contract manufacturer (8–10% maker margin profile), not a consumer kids brand.',
    scores: { RQ: 'U', MO: 2, UE: 1, CA: 1, FM: 'U', DA: 'U', VF: 2 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'B2B manufacturing platform.',
    fundingSummary: 'Venture-backed B2B.',
    evidenceTags: ['S'],
    knownUnknowns: ['N/A — B2B supply chain'],
  },
  {
    id: 'toy_mirana',
    companyName: 'Mirana',
    subCategory: 'RC & app-enabled electronic toys',
    stage: 'Series A+ (Late / High Valuation)',
    funnelStatus: 'eliminated_scope',
    eliminationStage: 'Scope / Valuation Gate & Limited Data',
    eliminationReason: 'Valuation well above early-stage target (~₹315 cr reported) with only 10% rubric criteria known in public set.',
    scores: { RQ: 'U', MO: 'U', UE: 'U', CA: 'U', FM: 'U', DA: 'U', VF: 1 },
    evidenceConfidence: 'Very low',
    revenueSummary: 'Electronic/RC toys; audited domestic unit economics not in public set.',
    fundingSummary: 'Series A+ institutional funding.',
    evidenceTags: ['U'],
    knownUnknowns: ['Domestic net revenue, GM, repeat, CAC, defensibility'],
  },
];

const TOYS_MARKET_SIZING_INPUT: MarketSizingInput = {
  currency: 'INR_CR',
  baseYear: 2026,
  horizonYear: 2034,
  baseMarketRetailValue: 18900,
  baseMarketSourceNote:
    'Top-down ₹18,900 cr (US$2.0 bn @ ₹94/USD) sits inside published ranges of US$1.7–2.3 bn; IMARC gives US$2.09 bn (2025), US$2.30 bn (2026), US$4.74 bn (2034) at 9.53% CAGR.',
  targetBrandNetRevenue: 1000,
  segmentName: 'Learning-led segment',
  totalPopulationM: 298,
  populationUnitLabel: 'children under 12 (MoHFW 2022 projection + 0–2 cohort est.)',
  tiers: [
    { tier: 'Affluent', sharePct: 10, spendPerUnit: 2600, note: 'Illustrative calibration — replace with survey data' },
    { tier: 'Upper middle', sharePct: 25, spendPerUnit: 900, note: 'Top 35% of children represent ~76% of total spend' },
    { tier: 'Lower middle', sharePct: 35, spendPerUnit: 320, note: 'Price-sensitive mass tier' },
    { tier: 'Low income', sharePct: 30, spendPerUnit: 120, note: 'Minimal discretionary toy spend' },
  ],
  scenarios: [
    {
      label: 'Conservative',
      cagrPct: 7.0,
      segmentShareStartPct: 18,
      segmentShareEndPct: 22,
      addressableHouseholdsPct: 78,
      accessibleChannelsPct: 55,
      leaderSomSharePct: 6,
      brandNetRealisationPct: 48,
    },
    {
      label: 'Base',
      cagrPct: 9.53,
      segmentShareStartPct: 20,
      segmentShareEndPct: 27,
      addressableHouseholdsPct: 80,
      accessibleChannelsPct: 60,
      leaderSomSharePct: 10,
      brandNetRealisationPct: 52,
    },
    {
      label: 'Aggressive',
      cagrPct: 12.0,
      segmentShareStartPct: 22,
      segmentShareEndPct: 33,
      addressableHouseholdsPct: 83,
      accessibleChannelsPct: 66,
      leaderSomSharePct: 15,
      brandNetRealisationPct: 55,
    },
  ],
  comparatorNote:
    "China's toy spend per child reached ~$35 near $4,300 per-capita income (2010 reference), but China urbanised faster, concentrated spend on single children, and built domestic manufacturing & licensing early. Used solely to illustrate a spending gap, not to forecast an Indian path (even $20/child by 2034 requires ~15.5% annual growth, above the aggressive case).",
};

const TOYS_UNIT_ECONOMICS_INPUT: UnitEconomicsInput = {
  currencySymbol: '₹',
  unitName: 'order',
  netOrderValue: 900,
  grossMarginPct: 55,
  paymentFeePct: 2,
  fulfilmentPct: 11,
  returnsRtoPct: 4,
  platformFeePct: 0,
  paidCac: 500,
  organicSharePct: 0,
  ordersPerCustomer12m: 2.0,
  targetLtvCacRatio: 3.0,
  assumptionDisclosure:
    'Illustrative D2C single-order rebuild with zero cost double-counting (discounts netted into ₹900 order value; CAC counted once below contribution). Replace every input with founder-verified cohort actuals.',
};

const TOYS_SCALING_MODEL: ScalingModel = {
  horizonYears: 8,
  currencySymbol: '₹',
  unitLabel: 'cr',
  scenarios: [
    {
      label: 'Conservative',
      yearlyRevenue: [3, 11, 22, 33, 45, 56, 66, 77],
      yearEndOnlineRevenue: 21,
      yearEndQuickCommerceOrPartnerRevenue: 17,
      yearEndOfflineOrEnterpriseRevenue: 39,
      activeCustomersM: 0.2,
      ordersM: 0.25,
      onlineOrderValue: 820,
      activeSkusOrModules: 110,
      outletsOrAccounts: 6500,
      revenuePerOutletLakhOrK: 0.6,
      ebitda: -5,
      ebitdaMarginPct: -7,
      peakCumulativeCashNeed: 73,
      retainedPct: 22,
      returningOrdersPerCustomer: 1.5,
    },
    {
      label: 'Base',
      yearlyRevenue: [10, 34, 67, 108, 153, 201, 245, 281],
      yearEndOnlineRevenue: 93,
      yearEndQuickCommerceOrPartnerRevenue: 48,
      yearEndOfflineOrEnterpriseRevenue: 140,
      activeCustomersM: 0.72,
      ordersM: 0.97,
      onlineOrderValue: 950,
      activeSkusOrModules: 190,
      outletsOrAccounts: 20000,
      revenuePerOutletLakhOrK: 0.7,
      ebitda: 6,
      ebitdaMarginPct: 2,
      peakCumulativeCashNeed: 98,
      retainedPct: 30,
      returningOrdersPerCustomer: 1.8,
    },
    {
      label: 'Aggressive',
      yearlyRevenue: [16, 72, 155, 266, 404, 545, 674, 784],
      yearEndOnlineRevenue: 349,
      yearEndQuickCommerceOrPartnerRevenue: 99,
      yearEndOfflineOrEnterpriseRevenue: 336,
      activeCustomersM: 2.15,
      ordersM: 3.17,
      onlineOrderValue: 1100,
      activeSkusOrModules: 300,
      outletsOrAccounts: 42000,
      revenuePerOutletLakhOrK: 0.8,
      ebitda: 54,
      ebitdaMarginPct: 7,
      peakCumulativeCashNeed: 110,
      retainedPct: 36,
      returningOrdersPerCustomer: 2.1,
    },
  ],
  whatMustBeTrue: [
    {
      dimension: 'India alone (Aggressive Case)',
      requirement:
        '~2.2 million active customers, 3.2 million orders, 42,000 retail outlets, and 45 quick-commerce clusters by Year 8 reach ~₹784 cr (for context, established domestic maker Aditi serves ~15,000 stores today).',
    },
    {
      dimension: 'Close the gap to ₹1,000 cr',
      requirement:
        'Requires ~₹220 cr additional revenue from exports or adjacent categories (books, stationery, kids lifestyle — ideally 25–30% of revenue).',
    },
    {
      dimension: 'Funding & dilution',
      requirement:
        '~₹110 cr peak cumulative cash in the aggressive case and ~₹98 cr in the base case; expect ~3 funding rounds and 40–50% cumulative dilution.',
    },
    {
      dimension: 'Category benchmarks',
      requirement:
        "Skillmatics' Indian entity ₹103 cr (FY25, net loss ₹2.5 cr) and Smartivity ₹52.7 cr (FY25, profitable) are the true Indian references; Funskool's >₹300 cr turnover includes exports and took decades. Unrelated beauty/food D2C categories do not share toy repeat economics.",
    },
  ],
  assumptionNote:
    'Bottom-up India-only operating trajectory (not a top-down CAGR). Marketing declines from ~28% to ~16% of online revenue across scale; age-band revenue is not split because primary spend-by-age data has not been collected.',
};

const TOYS_VENTURE_RETURNS_INPUT: VentureReturnInput = {
  currencySymbol: '₹',
  unitLabel: 'cr',
  checkSize: 5,
  entryPostMoney: 60,
  followOnCapital: 0,
  entryValSensitivities: [30, 45, 60, 90],
  fundSizes: [150, 300, 500, 1000],
  outcomes: [
    {
      id: 'write_off',
      outcome: 'Complete write-off',
      probabilityPct: 30,
      exitRevenue: 0,
      evMultiple: 0.0,
      netDebt: 0,
      cumulativeDilutionPct: 100,
      yearsToExit: 4,
      dilutionNote: 'Total capital loss',
    },
    {
      id: 'distressed',
      outcome: 'Distressed exit',
      probabilityPct: 15,
      exitRevenue: 25,
      evMultiple: 0.4,
      netDebt: 5,
      cumulativeDilutionPct: 25,
      yearsToExit: 5,
      liquidationPrefRecoveryFraction: 0.15,
      dilutionNote: 'One down/bridge round (25%); includes modest 15% liquidation-preference recovery (~₹0.75–0.8 cr)',
    },
    {
      id: 'sustainable_small',
      outcome: 'Sustainable small business',
      probabilityPct: 20,
      exitRevenue: 60,
      evMultiple: 1.0,
      netDebt: 0,
      cumulativeDilutionPct: 43.75,
      yearsToExit: 7,
      dilutionNote: 'Two rounds before exit (~43.8% cumulative dilution)',
    },
    {
      id: 'moderate_success',
      outcome: 'Moderate success',
      probabilityPct: 20,
      exitRevenue: 150,
      evMultiple: 1.5,
      netDebt: 0,
      cumulativeDilutionPct: 49.0,
      yearsToExit: 7,
      dilutionNote: 'Three rounds before exit (~49.0% cumulative dilution)',
    },
    {
      id: 'strong_exit',
      outcome: 'Strong exit',
      probabilityPct: 12,
      exitRevenue: 300,
      evMultiple: 2.0,
      netDebt: 0,
      cumulativeDilutionPct: 45.6,
      yearsToExit: 8,
      dilutionNote: 'Three rounds before exit (~45.6% cumulative dilution)',
    },
    {
      id: 'breakout',
      outcome: 'Breakout venture outcome',
      probabilityPct: 3,
      exitRevenue: 1000,
      evMultiple: 2.0,
      netDebt: 0,
      cumulativeDilutionPct: 51.07,
      yearsToExit: 9,
      dilutionNote: 'Four rounds before exit (~51.1% cumulative dilution)',
    },
  ],
};

const TOYS_INVESTMENT_MEMOS: DeepInvestmentMemo[] = [
  {
    companyId: 'toy_smartivity',
    companyName: 'Smartivity',
    subtitle: 'STEM and craft kits — Diligence Priority #1',
    priorityRank: 1,
    verdictBadge: 'Proceed to Diligence Only (Confirm Stage & Valuation First)',
    lines: [
      { item: 'Recommendation', content: 'Proceed to diligence only. Not an investment recommendation until stage and valuation are confirmed.', tag: 'I' },
      { item: 'Founders', content: 'Ashwini Kumar speaks for the company in press. Full founder background and prior experience not verified.', tag: 'U' },
      { item: 'Product', content: 'STEM and craft kits; simple kits around ₹500; claims 100+ Indian and 7 US patents.', tag: 'F' },
      { item: 'Market', content: 'Learning-led kits (addressable pool modelled in Section 4). Founder cites US Amazon toys & games category >50x India.', tag: 'F' },
      { item: 'Business model', content: 'Sells through retail, distributors, institutions, exports, and online marketplaces.', tag: 'S' },
      { item: 'Revenue and growth', content: 'FY23 ₹30.7 cr, FY24 ₹36.1 cr, FY25 ₹52.7 cr (+46%); founder cites ~₹55 cr and an ₹80 cr target.', tag: 'S' },
      { item: 'Profit', content: 'FY25 profit after tax ₹4.2 cr; estimated EBITDA ₹6.9 cr (13%); FY24 small loss.', tag: 'S' },
      { item: 'Channel & geography', content: 'Nearly 40% exports (mainly US); ~60% domestic. Offline was ~90% of retail revenue in 2019; current channel split unknown.', tag: 'F' },
      { item: 'Gross margin, CAC, repeat', content: 'Not publicly disclosed.', tag: 'U' },
      { item: 'Funding', content: '~$3.25M raised (reports up to $5.88M): 2016 round led by S Chand & AdvantEdge, 2018 ~$2M, plus ₹5 cr existing-backer round. S Chand held 23.29% in 2019.', tag: 'S' },
      { item: 'Valuation & stake arithmetic', content: 'Unknown. Pure arithmetic: ₹5 cr buys 5.0% at ₹100 cr post and 3.3% at ₹150 cr post.', tag: 'U' },
      { item: 'Capital efficiency & working capital', content: 'Profitable with modest funding implies capital efficiency; heavy offline mix implies substantial working capital (unmeasured).', tag: 'I' },
      { item: 'Defensibility', content: 'Patent claims and range depth are the strongest moat evidence in the 32-company set; patent grants must be verified.', tag: 'F' },
      { item: 'Key risks', content: 'US tariffs (reported up to 50% in 2026; US prices raised 13–15%), valuation near or above ₹100 cr, offline credit cycle, older cap table.', tag: 'S' },
      { item: 'Exit path', content: 'Strategic buyers in education or toys; secondary sale to a consumer growth fund.', tag: 'I' },
    ],
    investmentConditions: [
      'Confirm stage alignment and entry valuation within fund return discipline.',
      'Verify filed gross margin ≥ 50% on domestic Indian sales.',
      'Confirm domestic revenue growth ≥ 30% YoY (not solely export-driven).',
      'Verify clear use of funds and cap-table alignment.',
    ],
    rejectionTriggers: [
      'Valuation exceeds fund return fit without structural preference protection.',
      'Domestic gross margin falls below 40%.',
      'Exports exceed 50% of revenue alongside declining domestic share.',
    ],
  },
  {
    companyId: 'toy_pandas_box',
    companyName: "Panda's Box",
    subtitle: 'Cultural early learning (ages 0–6) — Diligence Priority #2',
    priorityRank: 2,
    verdictBadge: 'Proceed to Data Request Only (Repeat-Gated)',
    lines: [
      { item: 'Recommendation', content: 'Proceed to data request only. The thesis depends on repeat purchase that has not yet been demonstrated.', tag: 'I' },
      { item: 'Founder', content: 'Sukriti Mendiratta; product originated from wanting her son to connect with Indian culture. Co-founders and team size not disclosed.', tag: 'F' },
      { item: 'Product', content: 'Mantra-chanting plush, musical mantra books, storytelling companions. ~6 months to source vendor for 200-piece first run.', tag: 'F' },
      { item: 'Market', content: 'Cultural and early-learning gifting for ages 0–6; a niche within the 0–2 and 2–5 bands.', tag: 'I' },
      { item: 'Business model', content: 'Premium plush and musical books across owned channels, marketplaces, and quick commerce (exact split not stated in interview).', tag: 'F' },
      { item: 'Revenue', content: 'Founder-stated ~₹1.5 cr/month in March 2026 (~₹18 cr run-rate); unclear whether gross GMV or net revenue.', tag: 'F' },
      { item: 'Growth history', content: 'Launched April 2022; founder cites ~6,000 mantra books in nearly a month and "over 2 lakh children".', tag: 'F' },
      { item: 'Funding', content: '₹1.2 cr from Shark Tank India; valuation and investors not disclosed.', tag: 'F' },
      { item: 'Margins, CAC, repeat', content: 'Not disclosed. Earlier shelf/site check observed a flat 50% discount, raising reliance-on-discounting risk.', tag: 'U' },
      { item: 'Discovery signals (30 Nov 2026)', content: '~270 live ads, 108.7K followers, branded search near zero. Discovery signals are NOT demand or repeat proof.', tag: 'S' },
      { item: 'Valuation & stake arithmetic', content: 'Unknown. Pure arithmetic: ₹5 cr buys 8.3% at ₹60 cr post.', tag: 'U' },
      { item: 'Defensibility', content: 'Cultural/mythology theme is copyable in weeks; defensibility must come from original registered designs, trust, and verified repeat.', tag: 'I' },
      { item: 'Key risks', content: 'Stated revenue may be GMV; theme concentration; discount dependence; BIS compliance status unstated; quality control at small batch runs.', tag: 'I' },
      { item: 'Exit path', content: 'Strategic sale to a toy or publishing group; smaller niche ceiling limits standalone exit scale.', tag: 'I' },
    ],
    investmentConditions: [
      'Filed or bank-verified net revenue (reconciled against GMV).',
      'Verified 12-month repeat rate ≥ 30% of buyers.',
      'Blended CAC ≤ ₹300 with contribution margin before marketing > 30%.',
      'Entry valuation at or below ₹60 cr post-money (stronger at ₹30–45 cr).',
    ],
    rejectionTriggers: [
      'Verified net revenue is below 60% of stated ₹18 cr run-rate.',
      'Verified 12-month repeat rate is under 15%.',
      'Paid acquisition exceeds 50% of new customers at > ₹400 paid CAC.',
    ],
  },
];

const TOYS_RED_TEAM_24: RedTeamQuestion[] = [
  { id: 'rt_01', number: 1, area: 'Market', question: 'Your learning-led share is a 20% guess. Why believe a ₹1,450 cr base-year SAM?', strongestCounter: 'Actual learning share could be 10% or 35%.', response: 'Across our scenarios a ₹1,000 cr brand needs 21–68% of the 2034 addressable SAM, so the cautious conclusion holds across any plausible share.', uncertainty: 'High', researchNeeded: 'Parent survey on spend split; segment data.' },
  { id: 'rt_02', number: 2, area: 'Market', question: 'Published Indian toy market sizes run from US$1.7 bn to US$6.5 bn. Which is right?', strongestCounter: 'Vendor definitions differ sharply (toys vs games vs hobby).', response: 'We anchor at US$2.0 bn (₹18,900 cr; IMARC gives US$2.09 bn 2025 / US$2.30 bn 2026) and stress-test across three CAGR bases.', uncertainty: 'Medium', researchNeeded: 'Reconcile category definitions directly with report vendors.' },
  { id: 'rt_03', number: 3, area: 'Market', question: 'The China per-child spend comparison is structurally irrelevant.', strongestCounter: 'China had faster urbanisation, one-child spend concentration, and early domestic licensing.', response: 'Agreed — we downgraded China from a forecast to an illustrative gap benchmark only.', uncertainty: 'High', researchNeeded: 'Track India per-child spend directly via primary parent cohorts.' },
  { id: 'rt_04', number: 4, area: 'India-first', question: 'The best Indian toy brands earn most revenue abroad. Why will an India-first model win?', strongestCounter: 'Skillmatics earns ~80% outside India.', response: 'We pivoted the thesis to India-led, export-optional. Smartivity proves ~₹52.7 cr profitable scale with ~60% domestic sales.', uncertainty: 'Medium', researchNeeded: 'Audit domestic contribution margins of Smartivity and Skillmatics.' },
  { id: 'rt_05', number: 5, area: 'India-first', question: "Skillmatics' Indian entity lost ₹2.5 cr on ₹103 cr operating revenue in FY25.", strongestCounter: 'Indicates domestic India scale may not be profitable.', response: 'Acknowledged: single Indian entity is a partial view (39% growth), yet the ₹100 cr profitable domestic threshold remains unproven.', uncertainty: 'High', researchNeeded: 'Obtain consolidated multi-entity filings.' },
  { id: 'rt_06', number: 6, area: 'Willingness to pay', question: 'Prior consumer feedback found parents do not care about toy brands. Why will they pay a premium?', strongestCounter: 'Low unaided brand recall and price sensitivity.', response: 'Learning is treated strictly as a reason to try, not a proven pricing-premium driver; conviction downgraded accordingly.', uncertainty: 'High', researchNeeded: 'Willingness-to-pay & unaided recall parent survey.' },
  { id: 'rt_07', number: 7, area: 'Retention', question: 'Play life is 1–2 months. What is actual repeat purchase?', strongestCounter: 'Short play life is a structural category drag.', response: 'Consumable kits and age ladders are the only plausible mechanisms, but zero brands disclose audited repeat rates.', uncertainty: 'High', researchNeeded: 'Order-level cohort data from founder data rooms.' },
  { id: 'rt_08', number: 8, area: 'Retention', question: 'Once an activity kit is finished and discarded, why buy the same brand again?', strongestCounter: 'Completion ends demand or triggers brand switching.', response: 'Next-age staging (0–2 → 2–5 → 5–8) is the proposed bridge, currently an unverified hypothesis.', uncertainty: 'High', researchNeeded: 'Customer order-sequence cohort audit.' },
  { id: 'rt_09', number: 9, area: 'Distribution', question: 'Quick commerce takes 30–35% of selling price and reportedly requires ~70% gross margin.', strongestCounter: 'Toys at 50–55% GM lose money on quick commerce.', response: 'Agreed — we removed "reach is solved" and frame quick commerce strictly for discovery/gifting, not primary profit.', uncertainty: 'Medium', researchNeeded: 'Brand-level quick-commerce contribution P&L.' },
  { id: 'rt_10', number: 10, area: 'Distribution', question: 'Offline was ~90% of retail revenue for Smartivity in 2019 — is an online-first model wrong?', strongestCounter: 'Offline ties up ~90–105 days cash conversion cycle.', response: 'Our bottom-up operating model phases offline expansion from Year 2 onwards while modelling the 3x higher working capital need.', uncertainty: 'Medium', researchNeeded: 'Distributor credit terms, return rates, and retailer interviews.' },
  { id: 'rt_11', number: 11, area: 'Defensibility', question: 'Anyone can copy a toy concept or theme in weeks.', strongestCounter: 'Low barrier to entry on look-alike kits.', response: 'Agreed — theme is differentiation only; real moat must compound via trust, organic demand, customer data, and granted patents.', uncertainty: 'Medium', researchNeeded: 'Branded search volume, organic traffic share, and repeat tracking.' },
  { id: 'rt_12', number: 12, area: 'Defensibility', question: 'Mythology is public domain and copyright enforcement is weak in India.', strongestCounter: 'Cultural IP is not ownable.', response: "Agreed — cultural IP was downgraded from moat to differentiation, which directly lowered Panda's Box's CA score.", uncertainty: 'Medium', researchNeeded: 'Verify registered designs and patent grants.' },
  { id: 'rt_13', number: 13, area: 'Founders', question: 'You have not interviewed any of the founders yet.', strongestCounter: 'Execution and founder-market fit are untested.', response: 'Founder-market fit is explicitly scored Unknown (U) for most companies, widening their uncertainty range until interviews run.', uncertainty: 'High', researchNeeded: 'Structured founder diligence calls.' },
  { id: 'rt_14', number: 14, area: 'Ranking', question: 'Smartivity leads only because it has more public filings (information bias).', strongestCounter: 'Older companies look stronger on public data.', response: 'Explicitly acknowledged: min–max ranges are shown for all 32 companies, and ranks 3–5 overlap statistically.', uncertainty: 'Medium', researchNeeded: 'Equalise primary diligence across shortlisted companies.' },
  { id: 'rt_15', number: 15, area: 'Ranking', question: 'Why exclude Skillmatics if it scores highest at 83/100?', strongestCounter: 'Clear category winner.', response: 'Skillmatics is scored transparently and kept as the Quality Benchmark, but fails early-stage check/valuation fit and is ~80% export.', uncertainty: 'Low', researchNeeded: 'None for investment selection; monitor Indian entity filings.' },
  { id: 'rt_16', number: 16, area: 'Valuation', question: '₹60 cr post-money is an invented placeholder.', strongestCounter: 'No actual term sheet price.', response: 'Correct — explicitly labelled illustrative, with full entry-price sensitivity modelled from ₹30 cr to ₹90 cr post.', uncertainty: 'High', researchNeeded: 'Actual round terms and cap tables.' },
  { id: 'rt_17', number: 17, area: 'Valuation', question: 'The ₹100 cr valuation cap was a working rule, not a hard written fund rule.', strongestCounter: 'Could introduce premature filtering bias.', response: 'We converted valuation from a hard exclusion cut into a 10% fund-fit rubric criterion so larger names stay scored and visible.', uncertainty: 'Medium', researchNeeded: 'Confirm exact valuation & stage mandate with partners.' },
  { id: 'rt_18', number: 18, area: 'Capital', question: 'The base operating model needs ₹98 cr of peak cumulative cash. Can this be funded?', strongestCounter: 'Requires 3 rounds and 40–50% dilution.', response: 'Explicitly modelled across 6 exit scenarios with 40–51% cumulative dilution; reserve requirements must be validated.', uncertainty: 'High', researchNeeded: 'Confirm fund size and follow-on reserve policy.' },
  { id: 'rt_19', number: 19, area: 'Exit', question: 'No Indian toy brand has exited above ₹500 cr. Who is the buyer?', strongestCounter: 'Lack of domestic strategic exit precedents.', response: 'We found zero Indian toy-brand exits above ₹500 cr and state that plainly; likely buyers are education/toy strategics or consumer growth funds.', uncertainty: 'High', researchNeeded: 'Transaction database verification & strategic acquirer mapping.' },
  { id: 'rt_20', number: 20, area: 'Fund returns', question: 'A 1.66x (~1.7x) probability-weighted MOIC is below venture return targets.', strongestCounter: 'Insufficient risk-adjusted return at ₹60 cr post.', response: 'Agreed at ₹60 cr post — which is why our recommendation hinges on entry discipline (2.2x at ₹45 cr, 3.3x at ₹30 cr post).', uncertainty: 'High', researchNeeded: 'Negotiate entry pricing and model follow-on allocation.' },
  { id: 'rt_21', number: 21, area: 'Fund returns', question: 'A ~3–4% exit stake from a single ₹5 cr cheque cannot return a ₹300 cr+ fund.', strongestCounter: 'Insufficient fund-level concentration.', response: 'Confirmed mathematically: breakout returns 27.2% of a ₹300 cr fund (16.3% of ₹500 cr) without follow-on; fund-returners require pro-rata follow-ons.', uncertainty: 'Medium', researchNeeded: 'Define follow-on reserve strategy.' },
  { id: 'rt_22', number: 22, area: 'Evidence', question: 'Most company revenue figures are founder-stated or press summaries.', strongestCounter: 'Unaudited claims can mix GMV and net revenue.', response: 'Every figure is tagged F or S in the Evidence Register and gated on MCA filings and bank statements before capital commitment.', uncertainty: 'High', researchNeeded: 'Pull MCA filings and bank-verified net revenue.' },
  { id: 'rt_23', number: 23, area: 'Unit economics', question: 'AOV (₹900), GM (55%), and CAC (₹500) are illustrative assumptions.', strongestCounter: 'Real brand unit economics could be materially worse.', response: 'Four 2D sensitivity grids quantify the exact impact of AOV, GM, returns, discounting, and organic share; actuals are item #1 on data request.', uncertainty: 'High', researchNeeded: 'Founder cohort & unit economics data room.' },
  { id: 'rt_24', number: 24, area: 'Why now', question: 'What actually changed structurally — is there a genuine inflection?', strongestCounter: 'BIS, online reach, and income rise are gradual.', response: 'Acknowledged: shifts are modest and gradual, not a sudden step-change. Conviction downgraded to moderate for a ₹250–300 cr leader and low for ₹1,000 cr.', uncertainty: 'Medium', researchNeeded: 'Longitudinal Indian per-child toy spend tracking.' },
];

const TOYS_EVIDENCE_REGISTER: EvidenceRegisterItem[] = [
  { id: 'EV-01', claim: 'India toy market US$2.09 bn (2025), US$2.30 bn (2026), US$4.74 bn (2034), CAGR 9.53%', tag: 'S', source: 'IMARC', period: '2025–2034' },
  { id: 'EV-02', claim: 'Online share 38% of toy sales; imports fell >70% from US$371 mn (FY19) to US$110 mn (FY22)', tag: 'S', source: 'IMARC', period: 'FY19–FY22' },
  { id: 'EV-03', claim: 'Children aged 3–5: 85.8M; aged 6–10: 116.9M; aged 11–13: 70.4M (2022 projection)', tag: 'V', source: 'MoHFW Expert Group', period: 'June 2020 (2022 proj.)' },
  { id: 'EV-04', claim: '183 million households with a member under 18', tag: 'S', source: 'GlobalData', period: '2021' },
  { id: 'EV-05', claim: 'Children 0–2 est. ~72M; ~150M households with child under 12; income tiers & per-child spend calibration', tag: 'A', source: 'Bottom-up calibration model', period: '2026' },
  { id: 'EV-06', claim: 'Toys QCO mandatory since 1 Jan 2021; IS 9873 Part 1:2025 runs alongside 2019; no new 2019 licences after 22 Mar 2027', tag: 'V', source: 'India Briefing (BIS rules)', period: '2020–2027' },
  { id: 'EV-07', claim: 'Skillmatics: ~80% revenue outside India; ~₹500 cr last fiscal (~₹331 cr prior)', tag: 'F', source: 'OPEN', period: 'FY25' },
  { id: 'EV-08', claim: 'Skillmatics: US ~60%, India ~20%; US CAC fell $6.80→$4.30 (2025); brand spend <1.5% rev; sweet spot ₹600–800; 120 designers', tag: 'F', source: 'NextUp India guest post (unverified)', period: '2021–2025' },
  { id: 'EV-09', claim: 'Skillmatics: US a $30 bn market; 18x US growth; packs ₹299–999', tag: 'F', source: 'Inc42', period: '20 Jul 2020' },
  { id: 'EV-10', claim: 'Skillmatics Indian entity FY25 operating revenue ₹103 cr (+39%), net loss ₹2.5 cr', tag: 'S', source: 'Entrackr', period: 'FY25' },
  { id: 'EV-11', claim: 'Smartivity FY23 ₹30.7 cr, FY24 ₹36.1 cr, FY25 ₹52.7 cr (+46%); PAT ₹4.2 cr; est. EBITDA ₹6.9 cr (13%)', tag: 'S', source: 'Indian Startup Times', period: 'Jul–Oct 2026' },
  { id: 'EV-12', claim: 'Smartivity: ~40% exports; ~₹55 cr FY25; ₹80 cr target; 13–15% US price hike; US tariffs up to 50%', tag: 'F', source: 'OPEN', period: '2025–2026' },
  { id: 'EV-13', claim: 'Smartivity: ~90% of retail revenue offline in 2019; S Chand held 23.29%', tag: 'S', source: 'Indian Startup Times', period: '2019' },
  { id: 'EV-14', claim: "Funskool turnover >₹300 cr; ~20% of India's toy exports; US ~40% of its export volume", tag: 'F', source: 'IndianTelevision', period: 'FY25' },
  { id: 'EV-15', claim: 'Quick commerce: commission 15–25%, listing fees up to ₹25,000/SKU/state, ad wallets ₹8–10L/qtr; combined 30–35% before COGS; ~70% GM needed', tag: 'S', source: 'StartupTalky', period: '5 Oct 2026' },
  { id: 'EV-16', claim: 'Quick commerce all-in channel costs run mid-teens to over a third of revenue', tag: 'S', source: 'Echai Ventures', period: 'Undated' },
  { id: 'EV-17', claim: 'Amazon India toy referral 9.5% (≤₹1,000) / 11%; closing fee ₹30 (₹501–1,000); sub-₹1,000 fee cuts announced Mar 2026 (re-check)', tag: 'S', source: 'Shiprocket / Amazon', period: 'Jan–Mar 2026' },
  { id: 'EV-18', claim: "Panda's Box: ~₹1.5 cr/mo (Mar 2026); launched Apr 2022; ₹1.2 cr Shark Tank India; 2 lakh children; 6,000 mantra books/mo", tag: 'F', source: 'StartupTalky', period: '12 Mar 2026' },
  { id: 'EV-19', claim: "Panda's Box ~270 live ads, 108.7K followers, branded search near zero; one-pincode Blinkit check (Gurugram 122002)", tag: 'S', source: 'Discovery proof pack (non-representative)', period: '30 Nov 2026' },
  { id: 'EV-20', claim: 'Reliance Brands acquired Hamleys for ~₹620 cr (retailer, not a brand)', tag: 'S', source: 'Business Standard', period: '10 May 2019' },
  { id: 'EV-21', claim: 'Pidilite Ventures invested ₹34 cr in Imagimake (minority stake; valuation unverified)', tag: 'S', source: 'Entrepreneur India', period: 'Date unconfirmed' },
  { id: 'EV-22', claim: 'Melissa & Doug acquired by Spin Master ~$950M (~1.9x sales); LeapFrog by VTech $72M (~0.5x sales)', tag: 'S', source: 'Secondary comparables (re-verify filings)', period: '2016–2024' },
  { id: 'EV-23', claim: 'Aditi Toys serves 15,000+ retail stores via 180+ distributors', tag: 'F', source: 'Company claims', period: '2026' },
  { id: 'EV-24', claim: 'Miko: ₹358 cr revenue with growing losses on ₹15,000–25,000 robots + subscription plans', tag: 'S', source: 'OPEN', period: 'FY25' },
  { id: 'EV-25', claim: 'Category mandate context: early-stage consumer brand observations (no accessible IP play, low recall, short play life, niche wood)', tag: 'V', source: 'Research brief / problem statement', period: '2026' },
  { id: 'EV-26', claim: 'Repeat rate, India CAC, brand-level gross margin, toy share of quick commerce, and unaided brand recall', tag: 'U', source: 'None found — requires primary research', period: 'n/a' },
];

const TOYS_REVISION_LOG: RevisionLogEntry[] = [
  { wasWrong: 'Market share quoted as 2.6% of 2034 toys', how: 'Divided brand net revenue by whole-market retail value', now: '4.9% whole retail LFL; 18.2% learning-led; 38% of base SAM; base SOM ~₹264 cr', evidence: 'Bottom-up model (Section 4)', impact: 'Headline ₹1,000 cr India-only claim fails', open: 'SAM tier & share inputs unvalidated' },
  { wasWrong: '"Reach is solved"', how: 'Platform availability mistaken for profitable distribution', now: 'Channel contribution waterfall (27–38%); quick commerce costs 30–35% before COGS', evidence: 'StartupTalky; Shiprocket', impact: 'Distribution reframed as margin & working-capital cost', open: 'Brand-level channel P&L' },
  { wasWrong: 'Two orders enough at ₹500 CAC', how: 'Contradicted 1.44x / 2.16x LTV:CAC math', now: '38% CM gives 1.4x at 2 orders/₹500 CAC; sustainable requires ~₹230 blended CAC (2 ord) or ₹285 (2.5 ord)', evidence: 'Zero-double-count model (Section 8)', impact: 'PLAY gates tightened materially', open: 'Actual CAC, repeat & organic share' },
  { wasWrong: 'India-first treated as given', how: 'Ignored why Skillmatics (~80% abroad) & PlayShifu scaled via US/Amazon', now: 'India-led, export-optional thesis', evidence: 'OPEN; Inc42; NextUp', impact: 'Strategic positioning revised', open: 'Consolidated multi-entity filings' },
  { wasWrong: 'Skillmatics ₹659 cr FY26 quoted', how: 'No verifiable primary source found', now: 'Removed; three conflicting figures disclosed transparently (₹103 cr, ₹500 cr, ~$100M)', evidence: 'Entrackr; OPEN', impact: 'Epistemic credibility preserved', open: 'Consolidated audited filing' },
  { wasWrong: 'Cultural IP treated as a moat', how: 'Differentiation confused with structural defensibility', now: '13-row moat matrix; BIS classified as ongoing cost with eroding edge', evidence: 'India Briefing; IP enforcement review', impact: "Panda's Box defensibility score lowered", open: 'Registered designs & patent grants' },
  { wasWrong: 'Ranking weighted on fit, timing & ad signals', how: 'Live ads and followers treated as demand proof', now: '7-criterion rubric with U for unknowns, min–max bounds, and separate confidence rating', evidence: 'Section 11 re-scoring', impact: 'Smartivity moves to #1; ranks 3–5 statistically tied', open: 'Founder diligence & unit actuals' },
  { wasWrong: '₹100 cr valuation ceiling as hard exclusion cut', how: 'Working rule applied as hard mandate cutoff', now: 'Converted to 10% VF criterion; large benchmarks scored then gated on stage', evidence: 'Mandate review', impact: 'Skillmatics & larger names kept visible', open: 'Confirm stage/price mandate' },
  { wasWrong: '₹700 cr treated as a downside & 15–20x headline', how: 'Single success case presented without failure distribution', now: '6-outcome venture model (30% write-off); 1.66x (~1.7x) expected MOIC at ₹60 cr post; 3.3x at ₹30 cr post', evidence: 'Section 17 return model', impact: 'Entry price discipline becomes decisive', open: 'Actual cap tables & reserve policy' },
  { wasWrong: 'No primary consumer/trade research', how: 'Age-band & WTP statements read like findings', now: 'Explicitly labelled hypotheses; 4-week primary research toolkit prepared (none executed yet)', evidence: 'Section 6 & 22', impact: 'Primary research scorecard stays honestly at 1/10', open: 'Run survey, interviews & filings' },
];

function buildToysReferenceAssassination(params: {
  marketSizing: MarketSizingModel;
  unitEconomics: UnitEconomicsModel;
  ventureReturns: VentureReturnModel;
  falsificationConditions: string[];
}): ThesisAssassinationReportV4 {
  const { marketSizing, unitEconomics, ventureReturns, falsificationConditions } = params;

  // Deterministic downside financial stress (zero LLM math):
  // -500 bps gross margin, +200 bps returns/RTO, +25% paid CAC, and ₹90 cr undisciplined entry valuation.
  const stressedUe = computeUnitEconomicsModel({
    ...unitEconomics.input,
    grossMarginPct: Math.max(5, unitEconomics.input.grossMarginPct - 5),
    returnsRtoPct: unitEconomics.input.returnsRtoPct + 2,
    paidCac: Math.round(unitEconomics.input.paidCac * 1.25),
  });
  const stressedVr = computeVentureReturnModel({
    ...ventureReturns.input,
    entryPostMoney: 90,
  });

  const baseSom = marketSizing.scenarios[1].somBrandNetRevenue;
  const baseSamShare = marketSizing.scenarios[1].shareSamLikeForLikePct;

  return {
    executedAt: '2026-12-02T12:00:00.000Z',
    industry: "Indian Kids' Toys",
    geography: 'India (India-led, export-optional)',
    researchMode: 'ic_grade',
    investabilityVerdict: 'investable_conditional',
    doNotInvest: false,
    priorConviction: 'High (Version 1 baseline prior to denominator, channel, and repeat audits)',
    revisedConviction: 'Moderate for a ₹250–300 cr domestic leader; Low for ₹1,000 cr India-only',
    convictionDowngraded: true,
    verdictRationale: `Adversarial red-team audit downgraded conviction from High to Moderate/Conditional. Like-for-like bottom-up sizing caps the domestic base-case leader at ₹${baseSom} cr (a ₹1,000 cr brand requires ${baseSamShare}% of 2034 addressable learning-led SAM), zero Indian toy brands disclose audited 12-month cohort repeat rates [EV-26], quick commerce extracts 30–35% before COGS [EV-15], and probability-weighted return sits at ${ventureReturns.expectedMoic.toFixed(2)}x at ₹60 cr post-money (falling to ${stressedVr.expectedMoic.toFixed(2)}x at ₹90 cr post). Proceed strictly conditionally on disciplined entry pricing (₹30–45 cr post) and primary repeat/margin proof.`,
    fatalFlaws: [],
    challenges: [
      {
        id: 'assn_toy_repeat',
        pillar: 'retention_repeat',
        challengedClaim: 'Consumable age-staged activity kits overcome durable toys’ 1–2 month play life and deliver >=2.0–2.5 full-price repeat orders within 12 months.',
        strongestCounterargument: 'Zero brands in the 32-company Indian toy universe publicly disclose audited 12-month cohort repeat rates; short play life may simply trigger brand switching rather than repeat purchase.',
        counterEvidence: [
          {
            summary: 'Repeat rate, India CAC, brand-level gross margin, and unaided brand recall are absent from all public sources.',
            source: 'Toys Reference Evidence Register [EV-26]',
            epistemicClass: 'unknown_information',
          },
          {
            summary: 'Category problem brief observations indicate parents were largely brand-indifferent with 1–2 month play life.',
            source: 'Research brief / problem statement [EV-25]',
            epistemicClass: 'primary_source_statement',
          },
        ],
        financialImplication: `Under downside unit stress (${stressedUe.contributionMarginPct}% CM, ₹${stressedUe.input.paidCac} paid CAC), 12m LTV:CAC drops to ${stressedUe.ltvToBlendedCac.toFixed(2)}x — breaking paid acquisition payback.`,
        falsificationCondition: 'Audited founder cohorts show <1.5 orders/customer in 12 months or parent survey shows <20% repeat buyers.',
        severity: 'severe',
        nextResearch: 'Extract 18-month anonymized order-level cohort CSV from Smartivity & Panda’s Box and run n>=60–100 parent survey.',
      },
      {
        id: 'assn_toy_returns',
        pillar: 'venture_returns',
        challengedClaim: 'A ₹5 cr early-stage cheque in Indian learning-led toys generates institutional venture returns (>=2.5–3.0x weighted MOIC).',
        strongestCounterargument: `At ₹60 cr post-money across 6 probability-weighted outcomes (including 30% write-off and 40–51% dilution), expected MOIC is only ${ventureReturns.expectedMoic.toFixed(2)}x — below venture hurdle rates — and zero Indian toy-brand exits >₹500 cr have been verified.`,
        counterEvidence: [
          {
            summary: 'Zero domestic Indian toy-brand exits above ₹500 cr verified; Hamleys (~₹620 cr) was a retailer and Pidilite/Imagimake (₹34 cr) was an undisclosed-valuation minority stake.',
            source: 'Business Standard [EV-20] & Entrepreneur India [EV-21]',
            epistemicClass: 'secondary_estimate',
          },
        ],
        financialImplication: `Raising entry valuation to ₹90 cr compresses weighted MOIC to ${stressedVr.expectedMoic.toFixed(2)}x, whereas enforcing ₹30–45 cr post lifts MOIC to 2.2–3.3x.`,
        falsificationCondition: 'Live entry round valuation exceeds ₹60 cr post without structural downside protection or proven export upside.',
        severity: 'severe',
        nextResearch: 'Verify live round pricing, cap tables, and follow-on reserve allocation before term-sheet issuance.',
      },
      {
        id: 'assn_toy_channel',
        pillar: 'distribution_margin',
        challengedClaim: 'Digital and quick-commerce channels provide profitable scalable distribution for Indian toy brands.',
        strongestCounterargument: 'Quick commerce charges 15–25% commission plus state SKU listing fees and ₹8–10L/qtr ad wallets (30–35% before COGS), requiring ~70% gross margin to stand alone — while offline retail ties up ~90–105 days cash conversion cycle.',
        counterEvidence: [
          {
            summary: 'Quick commerce all-in channel costs run 30–35% of selling price before COGS; ~70% gross margin cited for standalone profitability.',
            source: 'StartupTalky (5 Oct 2026) [EV-15] & Echai Ventures [EV-16]',
            epistemicClass: 'secondary_estimate',
          },
        ],
        financialImplication: 'Toys at 50–55% gross margin cannot scale profitably on quick commerce alone and face ~3x working-capital lockup when expanding offline.',
        falsificationCondition: 'Brand channel P&Ls show quick-commerce pre-marketing contribution <15% or blended contribution <25%.',
        severity: 'severe',
        nextResearch: 'Audit channel-by-channel contribution waterfalls and conduct 8–10 retailer/distributor credit-day interviews.',
      },
      {
        id: 'assn_toy_evidence',
        pillar: 'evidence_quality',
        challengedClaim: 'Headline founder-stated traction proves scalable, profitable ₹100 cr+ domestic consumer demand.',
        strongestCounterargument: "Skillmatics' Indian entity posted a ₹2.5 cr net loss on ₹103 cr FY25 operating revenue (with unreconciled global figures ranging from ₹500 cr to ~$100M), and Panda's Box's ₹1.5 cr/mo claim is unverified and may mix GMV with net revenue.",
        counterEvidence: [
          {
            summary: 'Skillmatics India entity FY25 operating revenue ₹103 cr (+39%), net loss ₹2.5 cr; ~80% revenue generated outside India.',
            source: 'Entrackr [EV-10] & OPEN [EV-07]',
            epistemicClass: 'secondary_estimate',
          },
          {
            summary: "Panda's Box founder-stated ~₹1.5 cr/mo (Mar 2026) without filed reconciliation; 270 live ads & 108.7K followers are discovery signals only.",
            source: 'StartupTalky [EV-18] & Discovery Proof Pack [EV-19]',
            epistemicClass: 'founder_reported_information',
          },
        ],
        financialImplication: 'Unreconciled GMV-vs-net revenue or export-subsidized P&Ls can overstate true domestic unit profitability by 30–50%.',
        falsificationCondition: 'MCA statutory filings and bank statements verify net revenue <60% of claimed run-rate or domestic gross margin <45%.',
        severity: 'severe',
        nextResearch: "Pull MCA audited filings and bank-verified gross-to-net revenue bridges for Smartivity and Panda's Box.",
      },
      {
        id: 'assn_toy_market',
        pillar: 'market_size',
        challengedClaim: 'India domestic learning-led toys alone can support a ₹1,000 cr brand net revenue winner.',
        strongestCounterargument: `Like-for-like bottom-up sizing places a base domestic leader at ₹${baseSom} cr by 2034; hitting ₹1,000 cr requires ${baseSamShare}% of realistic addressable SAM (nearly 4x a realistic category leader share).`,
        counterEvidence: [
          {
            summary: 'IMARC sizes total India toys at US$2.09 bn (2025) to US$4.74 bn (2034, 9.53% CAGR), with spend concentrated in top urban households.',
            source: 'IMARC [EV-01] & Bottom-up demographic calibration [EV-03, EV-05]',
            epistemicClass: 'secondary_estimate',
          },
        ],
        financialImplication: '₹1,000 cr cannot be underwritten as an India-only base case; it requires aggressive India execution plus exports or adjacent books/stationery.',
        falsificationCondition: 'Primary parent survey confirms per-child annual branded learning spend sits >30% below bottom-up calibration.',
        severity: 'moderate',
        nextResearch: 'Validate actual 90-day household toy spend and learning-kit wallet share via metro & Tier-1 parent survey.',
      },
      {
        id: 'assn_toy_moat',
        pillar: 'defensibility',
        challengedClaim: 'BIS Toys QCO compliance and cultural/mythological themes create a durable competitive moat.',
        strongestCounterargument: 'Cultural/mythology themes are public domain and copyable in weeks, while BIS QCO blocks uncertified imports without stopping certified domestic rivals (acting as an ongoing compliance cost).',
        counterEvidence: [
          {
            summary: 'Compulsory BIS QCO (Jan 2021; IS 9873 Part 1:2025 transition through 22 Mar 2027) applies equally across all certified domestic brands.',
            source: 'India Briefing (BIS rules) [EV-06]',
            epistemicClass: 'independently_verified_fact',
          },
        ],
        financialImplication: 'Weak defensibility forces perpetual paid customer acquisition, eroding long-term EBITDA margin toward commoditized toy levels.',
        falsificationCondition: 'Branded organic share sits <30% and patent/design filings fail independent registry verification.',
        severity: 'moderate',
        nextResearch: 'Verify Smartivity patent grants in IP India/USPTO registries and audit branded search share across shortlisted candidates.',
      },
    ],
    financialDownsideStress: {
      stressedContributionMarginPct: stressedUe.contributionMarginPct,
      stressedLtvToBlendedCac: stressedUe.ltvToBlendedCac,
      stressedExpectedMoic: stressedVr.expectedMoic,
      downsideBreaksUnitEconomics: stressedUe.ltvToBlendedCac < 1.5 || stressedUe.contributionMarginPct <= 0,
      downsideBreaksFundMath: stressedVr.expectedMoic < 1.5,
      stressAssumptionsUsed: [
        `Gross margin stressed -500 bps (${unitEconomics.input.grossMarginPct}% → ${stressedUe.input.grossMarginPct}%)`,
        `Returns/RTO stressed +200 bps (${unitEconomics.input.returnsRtoPct}% → ${stressedUe.input.returnsRtoPct}%)`,
        `Paid CAC stressed +25% (₹${unitEconomics.input.paidCac} → ₹${stressedUe.input.paidCac})`,
        `Entry valuation stressed from ₹${ventureReturns.input.entryPostMoney} cr to ₹90 cr post-money`,
      ],
    },
    falsificationConditions,
    loopTrace: [
      {
        iteration: 1,
        phase: 'structural_pillar_and_financial_stress',
        inputsUsed: ['marketSizing', 'unitEconomics', 'ventureReturns', 'TOYS_EVIDENCE_REGISTER'],
        findingsCount: 6,
        gapsRemaining: 6,
        elapsedMs: 1,
      },
      {
        iteration: 2,
        phase: 'evidence_contradiction_and_red_team_audit',
        inputsUsed: ['TOYS_RED_TEAM_24', 'TOYS_REVISION_LOG'],
        findingsCount: 24,
        gapsRemaining: 6,
        stoppedReason: 'quality_gate_passed',
        elapsedMs: 1,
      },
    ],
    iterationsRun: 2,
  };
}

function buildToysReferenceInformationValue(
  assassinationReport: ThesisAssassinationReportV4
): InformationValuePlanV4 {
  // Local VOI input summary reflecting Toys' genuinely unverified variables [EV-26]
  // (used strictly to rank VOI diligence gaps; never attached as a synthetic compiledModel).
  const now = '2026-12-02T12:00:00.000Z';
  const makeUnknownInput = (
    variableName: string,
    label: string,
    modelSection: CompiledModelInputV4['modelSection'],
    unit: string
  ): CompiledModelInputV4 => ({
    variableName,
    label,
    modelSection,
    formulaRole: 'primary_diligence_unknown',
    numericValue: null,
    rangeLow: null,
    rangeHigh: null,
    unit,
    currency: 'INR',
    period: '2026',
    geography: 'India',
    source: 'Unverified — Toys Reference Evidence Register [EV-26]',
    epistemicClass: 'unknown_information',
    confidence: 0,
    assumptionStatus: 'unknown',
    lastUpdated: now,
    validationWarnings: ['Requires primary fieldwork or founder data room verification.'],
  });

  const voiInputs: CompiledModelInputV4[] = [
    makeUnknownInput('orders_per_customer_12m', '12-Month Full-Price Cohort Repeat Rate', 'unit_economics', 'orders/yr'),
    makeUnknownInput('entry_post_money', 'Live Round Entry Post-Money Valuation', 'venture_returns', 'INR_CR'),
    makeUnknownInput('paid_cac', 'Verified India Paid & Blended CAC', 'unit_economics', 'INR'),
    makeUnknownInput('gross_margin_pct', 'Audited Domestic Brand Gross Margin %', 'unit_economics', '%'),
    makeUnknownInput('organic_share_pct', 'Organic / Branded-Search New Customer Share %', 'unit_economics', '%'),
    makeUnknownInput('brand_net_realisation_pct', 'Channel-Weighted Brand Net Realisation %', 'market_sizing', '%'),
  ];

  const voiCompiledShadow: CompiledFinancialModelBundleV4 = {
    compiledAt: now,
    archetype: 'consumer_repeat_cpg',
    currency: 'INR',
    geography: 'India',
    zeroLlmMathVerified: true,
    zeroHardcodedFactualDefaults: true,
    inputs: voiInputs,
    unknownVariables: voiInputs.map((i) => i.variableName),
    researchedVariablesCount: 0,
    userProvidedVariablesCount: 0,
    explicitScenarioVariablesCount: 0,
    unknownVariablesCount: voiInputs.length,
    sectionReadiness: {
      marketSizing: { computable: true, missingVariables: ['brand_net_realisation_pct'] },
      unitEconomics: { computable: false, missingVariables: ['orders_per_customer_12m', 'paid_cac', 'gross_margin_pct', 'organic_share_pct'] },
      ventureReturns: { computable: true, missingVariables: ['entry_post_money'] },
    },
    validationChecks: [],
    deterministicOutputs: {
      marketSizingSummary: {
        baseTamRetail: null,
        horizonTamRetail: null,
        horizonSamRetail: null,
        baseLeaderSomNetRevenue: null,
        shareSamLikeForLikePct: null,
      },
      unitEconomicsSummary: {
        contributionBeforeMarketing: null,
        contributionMarginPct: null,
        blendedCac: null,
        ltv12m: null,
        ltvToPaidCac: null,
        ltvToBlendedCac: null,
        breakEvenOrdersPaid: null,
        paybackMonthsBlended: null,
      },
      ventureReturnsSummary: {
        initialOwnershipPct: null,
        expectedMoic: null,
        expectedProceeds: null,
        probabilitySumPct: 100,
        probabilityValid: true,
      },
    },
  };

  return computeInformationValuePlan({
    industry: "Indian Kids' Toys",
    geography: 'India',
    compiledModel: voiCompiledShadow,
    assassinationReport,
  });
}

let cachedToysReferenceCase: ThesisDocument | null = null;

export function getToysReferenceCase(): ThesisDocument {
  if (cachedToysReferenceCase) {
    return structuredClone(cachedToysReferenceCase);
  }

  const rubric = createDefaultRubric({
    orgId: '__reference_case__',
    name: "Indian Kids' Toys Reference Rubric (v2 — 7-Criterion)",
    createdBy: 'imported-research-case',
    fundParameters: {
      fundName: 'Early-Stage Consumer Mandate (Reference Parameters)',
      currency: 'INR_CR',
      currencySymbol: '₹',
      unitLabel: 'cr',
      fxInrPerUsd: 94,
      checkSize: 5,
      entryPostMoney: 60,
      fundSize: 300,
      targetRevenueScale: 1000,
      horizonYears: 8,
      stageFocus: 'Pre-Seed to Seed (First cheques ~₹4–5 cr)',
      geographyFocus: 'India-led, export-optional',
    },
    criteria: DEFAULT_SEVEN_CRITERIA,
    mandatoryGates: [
      {
        id: 'toy_gate_brand',
        label: 'Owned Consumer Brand (Not Trader / Contract Maker)',
        ruleType: 'mandatory_gate',
        expression: 'Brand-owned design/product for ages 0–12 (exclude 8–10% margin makers & catalog traders)',
        rationale: 'Manufacturers earn 8–10% margins; profit pool accrues to design and repeat demand ownership.',
      },
      {
        id: 'toy_gate_bis',
        label: 'BIS Toys QCO Compliance Path',
        ruleType: 'mandatory_gate',
        expression: 'Compulsory ISI mark & IS 9873 Part 1:2025 compliance for under-14 toys (2019 licences end 22 Mar 2027)',
        rationale: 'Ongoing compliance cost required for legitimate domestic scale.',
      },
    ],
    softPreferences: [
      {
        id: 'toy_pref_india_led',
        label: 'India-Led, Export-Optional',
        ruleType: 'soft_preference',
        expression: 'Prove domestic economics at ₹300–800 price points; treat export as optional second growth leg',
        rationale: 'Export share lowers fit rather than automatically disqualifying strong companies.',
      },
      {
        id: 'toy_pref_entry_price',
        label: 'Entry Valuation Discipline (₹30–60 cr post)',
        ruleType: 'soft_preference',
        expression: 'Valuation scored as 10% VF criterion; entry price determines expected MOIC (3.3x at ₹30 cr vs 1.7x at ₹60 cr)',
        rationale: 'Converted from hard ₹100 cr cutoff to preserve benchmark visibility.',
      },
    ],
    exclusions: [
      {
        id: 'toy_excl_makers',
        label: 'Contract Manufacturers & Marketplace Traders',
        ruleType: 'exclusion',
        expression: 'Exclude pure makers/traders (Bidso, Aditi, Candytoy, Toyshine, Webby, Jammbo)',
        rationale: 'Supported by 8–10% manufacturing margin ceiling.',
      },
    ],
    unknownCriteria: [
      {
        id: 'toy_unk_repeat',
        label: 'Verified 12-Month Repeat Rate & Blended CAC',
        ruleType: 'unknown_criterion',
        expression: 'No brand in universe publicly discloses audited repeat or India CAC; UE scored U where missing',
        rationale: 'Unknowns widen min–max uncertainty range instead of receiving guessed scores.',
      },
      {
        id: 'toy_unk_founders',
        label: 'Direct Founder Diligence & Cap Tables',
        ruleType: 'unknown_criterion',
        expression: 'FM and VF scored U where founder history or round valuation is unverified',
        rationale: 'Prevents premature precision prior to primary interviews.',
      },
    ],
    exploratoryHypotheses: [
      {
        id: 'toy_hyp_next_kit',
        label: 'Consumable Next-Kit System Hypothesis',
        ruleType: 'exploratory_hypothesis',
        expression: 'Age-staged ₹300–800 consumable activity kits behave like children’s publishing/stationery rather than one-off toys',
        rationale: 'Central non-consensus hypothesis requiring parent survey & cohort proof.',
      },
      {
        id: 'toy_hyp_export_adj',
        label: '₹1,000 cr Option via Exports + Adjacent Categories',
        ruleType: 'exploratory_hypothesis',
        expression: 'Combine India aggressive scale (~₹784 cr) with ~₹220 cr exports or adjacent books/stationery',
        rationale: 'Underwritten strictly as an upside option, not base case.',
      },
    ],
  });
  rubric.id = 'rub_toys_reference_v2';
  rubric.version = 2;

  const marketSizing = computeMarketSizingModel(TOYS_MARKET_SIZING_INPUT);
  const unitEconomics = computeUnitEconomicsModel(TOYS_UNIT_ECONOMICS_INPUT);
  const ventureReturns = computeVentureReturnModel(TOYS_VENTURE_RETURNS_INPUT);

  const companies: ScoredCompanyRecord[] = TOYS_32_COMPANY_SEEDS.map((seed) => {
    const scored = scoreCompanyWithRubric(seed.scores, rubric.criteria);
    return {
      id: seed.id,
      companyName: seed.companyName,
      sector: "Indian Kids' Toys",
      subCategory: seed.subCategory,
      stage: seed.stage,
      geography: 'India',
      funnelStatus: seed.funnelStatus,
      eliminationStage: seed.eliminationStage,
      eliminationReason: seed.eliminationReason,
      bringBackTrigger: seed.bringBackTrigger,
      scores: seed.scores,
      centreScore: scored.centreScore,
      minScore: scored.minScore,
      maxScore: scored.maxScore,
      knownWeightPct: scored.knownWeightPct,
      evidenceConfidence: seed.evidenceConfidence,
      sparseDataProtected: scored.knownWeightPct < 50,
      revenueSummary: seed.revenueSummary,
      fundingSummary: seed.fundingSummary,
      evidenceTags: seed.evidenceTags,
      knownUnknowns: seed.knownUnknowns,
      version1RankNote: seed.version1RankNote,
    };
  }).sort((a, b) => b.centreScore - a.centreScore || b.knownWeightPct - a.knownWeightPct);

  const robustnessLab = runRobustnessLaboratory({
    companies,
    baseCriteria: rubric.criteria,
    unitEconomics,
    ventureReturns,
    marketSizing,
    seed: 20261202,
    iterations: 2000,
  });

  const baseDoc: ThesisDocument = {
    id: TOYS_REFERENCE_CASE_ID,
    slug: 'indian-kids-toys-reference-thesis-2026-12-02',
    orgId: '__reference_case__',
    title: TOYS_REFERENCE_CASE_TITLE,
    subtitle: "What survives, what changes, and under what conditions early-stage capital should underwrite Indian kids' toys",
    preparedDate: '2026-12-02',
    version: 2,
    provenance: 'Imported research case',
    provenanceDisclaimer:
      'Imported research case (2 December 2026) isolated from live customer workspaces for methodological benchmarking. Illustrative assumptions remain explicitly labelled as illustrative. Sauce.vc did not commission, approve, or validate ThesisRadar software.',
    isReferenceCase: true,
    readOnlyReference: true,
    industry: "Indian Kids' Toys",
    subSector: 'Learning-Led Activity Kits & Early Childhood Play (Ages 0–12)',
    geography: 'India (India-led, export-optional)',
    businessModelArchetype: 'consumer_repeat_cpg',
    currency: 'INR_CR',
    fxNote: 'Rupee figures converted at ₹94 per US dollar; every material claim is classed in the Evidence Register (Section 20).',
    rubricId: rubric.id,
    rubric,

    executiveSummary: {
      revisedAnswer:
        'There is room for a scaled, learning-led kids’ brand in India, but the evidence supports a domestic base-case leader of roughly ₹260–280 cr of brand net revenue in eight years (₹264 cr bottom-up SOM; ₹281 cr operating model), not ₹1,000 cr. A ₹1,000 cr outcome requires the aggressive India case (~₹784 cr) plus exports or adjacent categories (~₹220 cr). On a like-for-like bottom-up basis, ₹1,000 cr requires ~38% of the realistic 2034 addressable learning-led SAM (not the 2.6% naive whole-market share quoted in version 1). Probability-weighted return on a ₹5 cr cheque at ₹60 cr post is ~1.66x (~1.7x), so the investment case rests on entry price discipline and company selection, not market size.',
      convictionLevel: 'Moderate for a ₹250–300 cr domestic leader; Low for ₹1,000 cr India-only',
      headlineMetricSummary: [
        { label: '2034 Base Leader SOM (Net Rev)', value: `₹${marketSizing.scenarios[1].somBrandNetRevenue} cr`, tag: 'I' },
        { label: 'Share of 2034 SAM for ₹1,000 cr', value: `${marketSizing.scenarios[1].shareSamLikeForLikePct}% (Base LFL)`, tag: 'I' },
        { label: 'D2C Pre-Mkt Contribution', value: `${unitEconomics.contributionMarginPct}% (₹${unitEconomics.contributionBeforeMarketing}/order)`, tag: 'A' },
        { label: 'Weighted MOIC @ ₹60 cr Post', value: `${ventureReturns.expectedMoic.toFixed(2)}x (3.3x @ ₹30 cr)`, tag: 'A' },
      ],
      versionComparisonTable: [
        { question: 'How big is the prize', priorVersion: '₹1,000 cr is 2.6% of 2034 toy market', currentVersion: '₹1,000 cr is 4.9% of 2034 market at retail, 18.2% of learning-led segment, and 38% of addressable SAM (base). Base leader reaches ~₹264 cr.' },
        { question: 'Is India-first right', priorVersion: 'Yes; reach is solved, brand is open', currentVersion: 'Partly. Foreign markets offered a larger, faster-to-test pool; India has structural limits. Reframed as India-led, export-optional.' },
        { question: 'Distribution', priorVersion: 'Reach is solved', currentVersion: 'Reach is bought. Quick commerce costs 30–35% of selling price before COGS (reported); channel contribution runs 27–38%.' },
        { question: 'Unit economics', priorVersion: '₹500 CAC and 2 orders look fine', currentVersion: 'At ₹900 order & 38% CM, 2 orders give 1.4x LTV:CAC. Sustainable economics need blended CAC near ₹230 (2 ord) or ₹285 (2.5 ord).' },
        { question: 'Moat', priorVersion: 'Cultural IP', currentVersion: 'Cultural positioning is differentiation, not defensibility. Defensibility requires design ownership, trust, organic demand, patents, and data.' },
        { question: 'Ranking', priorVersion: "Panda's Box, Smartivity, Gubbachhi, LiLLBUD, Wippi", currentVersion: "Smartivity #1 (76; 65–81), Panda's Box #2 (59; 53–65), then statistical tie at 3–5. Skillmatics (83) is quality benchmark (fails stage/price)." },
        { question: 'Returns', priorVersion: '15–20x at ₹1,000 cr', currentVersion: '6 outcomes incl. 30% write-off; weighted 1.66x (~1.7x) at ₹60 cr post, 3.3x at ₹30 cr post. ₹700 cr no longer treated as downside.' },
        { question: 'Conviction', priorVersion: 'High', currentVersion: 'Moderate for a ₹250–300 cr leader; Low for ₹1,000 cr India-only.' },
      ],
      recommendations: [
        "Proceed to diligence on two companies, not a blanket category bet: Smartivity (confirm stage, valuation, and domestic margin first) and Panda's Box (strictly data-gated on repeat, blended CAC, and net contribution).",
        'Enforce entry-price discipline: at ₹60 cr post-money weighted return is 1.66x (~1.7x); at ₹30–45 cr post it rises to 2.2–3.3x. Entry price drives this investment more than any market CAGR assumption.',
        'Close primary evidence gaps before any term sheet: parent survey, retailer & distributor interviews, founder diligence, MCA filings, and audited cohort repeat read (none executed yet).',
        'Treat ₹1,000 cr strictly as upside option value, not the base case: it requires exports or adjacent categories and should be underwritten only if a founder proves a credible route to both.',
      ],
    },

    centralThesis: {
      whatIsChanging: [
        { shift: 'Cheap uncertified imports squeezed by mandatory BIS QCO (1 Jan 2021) & higher duties', evidence: 'Imports fell >70% from US$371 mn (FY19) to US$110 mn (FY22) per IMARC; BIS rules via India Briefing', evidenceClass: 'Verified rule; secondary estimate for trade data', tag: 'V' },
        { shift: '₹300–800 activity kit has become a normal gifting and self-purchase price point', evidence: 'Skillmatics range ₹179–1,200 (₹600–800 sweet spot); Smartivity simple kits ~₹500', evidenceClass: 'Company or founder reported', tag: 'F' },
        { shift: 'Online carries 38% of toy sales; quick commerce adds 10-minute impulse & birthday gifting', evidence: 'IMARC online share; no reliable toy-specific quick-commerce market size found', evidenceClass: 'Secondary estimate; toy QC share unknown', tag: 'S' },
        { shift: 'Per-child toy spend is low (~₹633 / ~$7) and concentrated in top ~35% of households', evidence: 'Bottom-up demographic calibration model (Section 4)', evidenceClass: 'Analytical inference', tag: 'I' },
      ],
      whyNowAndHistory:
        'Four structural historical barriers held Indian toy brands back: no accessible IP-led play, low brand recall, short 1–2 month play life, and premium wooden niches that failed to scale. Earlier brands sold a toy for a single occasion — each purchase was a one-off decision with no built-in trigger to return, so recall never compounded. BIS curtailed uncertified import undercutting and digital channels lowered discovery friction, but neither fixes short play life. Only a repeat-engineered product architecture closes that gap.',
      nonConsensusView: {
        headline: 'The scalable unit is the next kit, not the toy (Hypothesis)',
        explanation:
          'A consumable, age-staged, ₹300–800 activity system behaves more like children’s publishing or stationery than durable toys: the next purchase is triggered by finishing the first kit, age progression, and birthday gifting, with gross margin derived from owned design rather than manufacturing. If validated, the ceiling is set by the learning-led pool (~₹3,800 cr retail today), not ₹18,900 cr total toys, and profitability depends on repeat and organic demand rather than paid reach.',
        tag: 'H',
      },
      valueAccrualTable: [
        { layer: 'Contract manufacturers', whoCapturesValue: '8–10% operating margins; value leaks to owners of design and consumer demand', evidenceAndClass: 'Trade quotes / brief — unverified', tag: 'S' },
        { layer: 'Brands owning design & repeat', whoCapturesValue: 'Primary profit pool IF CAC stays low (Skillmatics cites US CAC falling $6.80→$4.30 & brand spend <1.5% rev)', evidenceAndClass: 'Guest post — unverified', tag: 'F' },
        { layer: 'Quick-commerce platforms', whoCapturesValue: '15–25% commission + ad wallets + per-SKU listing fees; 30–35% of selling price before COGS', evidenceAndClass: 'StartupTalky (5 Oct 2026) agency estimate', tag: 'S' },
        { layer: 'Horizontal marketplaces', whoCapturesValue: 'Referral (9.5% ≤₹1,000) + ₹30 closing fees; Amazon cut sub-₹1,000 fees in Mar 2026 (verify current schedule)', evidenceAndClass: 'Shiprocket Jan 2026 / Amazon Mar 2026', tag: 'S' },
        { layer: 'Distributors & retailers', whoCapturesValue: 'General & modern trade margins + 45–60 day receivables (Aditi: 180+ distributors, 15,000+ stores)', evidenceAndClass: 'Company claims / assumed terms', tag: 'F' },
      ],
      falsificationConditions: [
        'Parent survey shows fewer than 20% of learning-kit buyers purchase a second kit within 12 months.',
        'Verified cohort repeat falls below 1.5 orders per customer in 12 months for shortlisted brands.',
        'Blended CAC exceeds ₹350 with organic customer share below 30% in brand data rooms.',
        'Quick-commerce channel contribution drops below 15% after commission, ads, and returns.',
        "No Indian learning-led brand demonstrates a profitable domestic P&L at ₹100 cr+ (currently UNMET: Skillmatics' Indian entity posted ₹103 cr operating revenue with ₹2.5 cr net loss in FY25).",
      ],
    },

    geographyAnalysis: {
      title: 'India vs International: Why the Strongest Indian Toy Brands Scaled Abroad',
      framingNote: 'Factor-by-factor test challenging the v1 India-first assumption. Most figures are founder-reported or press summaries; none is audited consolidated data.',
      factorTable: [
        { factor: 'Willingness to pay & ASP', evidence: 'India packs ₹179–1,200 (sweet spot ₹600–800); US packs $4–15 (₹380–1,400)', evidenceClass: 'Founder / press (2020 & 2025)', reading: 'Rupee prices are comparable, incomes are not; India’s constraint is household income.', tag: 'F' },
        { factor: 'Market size & maturity', evidence: 'US ~$30 bn toy market (Skillmatics founder); Amazon US toys >50x Amazon India (Smartivity founder)', evidenceClass: 'Founder claims', reading: 'Foreign markets offered a much larger, faster-to-test demand pool.', tag: 'F' },
        { factor: 'Acquisition cost (CAC)', evidence: 'Skillmatics US CAC $4.30 (₹404) in 2025 vs $6.80 (2021); brand spend <1.5% rev. No India CAC disclosed.', evidenceClass: 'Guest post (unverified)', reading: 'Low US CAC stemmed from Amazon search intent & word of mouth; India CAC remains unknown.', tag: 'F' },
        { factor: 'Margins', evidence: 'D2C typical 35–40% GM cited in 2020; brand founders claim >50%. No audited India margin split.', evidenceClass: 'Founder claim', reading: 'Domestic net margin profile remains unverified.', tag: 'U' },
        { factor: 'Frequency & repeat', evidence: 'Zero brands publicly disclose 12-month cohort repeat rates.', evidenceClass: 'Unknown', reading: 'The single central unresolved unknown of the entire thesis.', tag: 'U' },
        { factor: 'Distribution mix', evidence: 'Skillmatics in 30,000+ global stores (Walmart, Target, Hamleys); Smartivity ~90% offline retail in 2019.', evidenceClass: 'Press & guest post', reading: 'Offline retail matters far more at scale than v1’s online-first story assumed.', tag: 'S' },
        { factor: 'Founder strategy', evidence: 'Skillmatics declined $750k from an India-only investor; Amazon Global Selling yielded more in 30 days than prior 300; PlayShifu launched Amazon US in 2017.', evidenceClass: 'Press & guest post', reading: 'Export expansion was a deliberate rational choice, not a domestic retreat.', tag: 'F' },
        { factor: 'Geographic revenue split', evidence: 'Skillmatics ~80% outside India; Smartivity ~40% exports (~60% India); Funskool US ~40% of exports.', evidenceClass: 'OPEN / IndianTelevision', reading: 'Skillmatics is the export outlier; Smartivity is predominantly domestic.', tag: 'F' },
      ],
      conflictingFiguresNote:
        "Reconciling Skillmatics: Three conflicting revenue figures appear in public sources — ~₹500 cr last fiscal (OPEN), ~$100 mn FY25 (guest post with inconsistent growth math), and ₹103 cr operating revenue / ₹2.5 cr net loss for the Indian entity in FY25 (Entrackr). The single Indian entity excludes overseas subsidiaries and cannot be used as consolidated share. Version 1's ₹659 cr FY26 figure lacked any primary source and has been removed.",
      verdict:
        'Both explanations hold: foreign markets provided larger pools, USD pricing, and fast Amazon testing, while India’s base-case addressable learning-led pool is ~₹1,450 cr retail today (~₹750 cr brand net revenue). The thesis therefore shifts from India-first to India-led, export-optional — prove domestic economics first, treat exports as an optional second leg (noting 2026 US tariff headwinds reported up to 50%, prompting Smartivity to raise US prices 13–15%).',
      domesticEnablingShifts: [
        'BIS enforcement curtailed uncertified cheap imports and raised barriers for small non-compliant sellers (while adding compliance cost for certified brands).',
        'Smartivity reported FY25 revenue of ₹52.7 cr (+46%) and PAT ₹4.2 cr with ~60% domestic sales — strongest evidence that ~₹50 cr domestic scale is viable profitably.',
        'No Indian learning-led brand has yet demonstrated a profitable domestic P&L above ₹100 cr — explicitly tracked as an unmet milestone.',
      ],
    },

    marketSizing,

    distribution: {
      summary: 'Platform availability is not profitable reach. Illustrative channel waterfalls anchored on reported platform fees; every line requires founder confirmation.',
      channelWaterfalls: [
        { channel: 'D2C website', contributionBeforeMarketingPct: 38, costDetail: 'Payment 2%, fulfilment 11%, returns 4% (assumed). Paid marketing sits strictly in CAC.', paymentAndInventory: 'Upfront cash or COD; inventory held by brand', customerDataOwner: 'Brand owns', evidenceClass: 'A' },
        { channel: 'Amazon / Flipkart', contributionBeforeMarketingPct: 35, costDetail: 'Referral 9.5% (≤₹1,000) + ₹30 closing fee (₹501–1,000, Shiprocket Jan 2026); re-check Mar 2026 zero-referral cuts.', paymentAndInventory: '7–14 day settlement (assumed); FBA inventory risk', customerDataOwner: 'Platform owns', evidenceClass: 'S' },
        { channel: 'FirstCry', contributionBeforeMarketingPct: 34, costDetail: 'No public fee schedule found; contribution assumed at 34%.', paymentAndInventory: 'Unknown settlement terms', customerDataOwner: 'Platform owns', evidenceClass: 'A' },
        { channel: 'Quick commerce (Blinkit/Zepto/Instamart)', contributionBeforeMarketingPct: 27, costDetail: 'Commission 15–25%, listing up to ₹25,000/SKU/state, ad wallets ₹8–10L/qtr; combined 30–35% of selling price before COGS (StartupTalky Oct 2026).', paymentAndInventory: 'Return-to-vendor on unsold stock; faster turnover than GT distributors', customerDataOwner: 'Platform owns', evidenceClass: 'S' },
        { channel: 'Modern trade', contributionBeforeMarketingPct: 32, costDetail: 'Retailer margin and in-store promotions assumed.', paymentAndInventory: '60-day receivables assumed', customerDataOwner: 'Retailer owns', evidenceClass: 'A' },
        { channel: 'General trade via distributors', contributionBeforeMarketingPct: 30, costDetail: 'Distributor + retailer margins assumed (Aditi serves 15,000+ stores via 180+ distributors).', paymentAndInventory: '45-day receivables assumed; heavy working capital', customerDataOwner: 'Retailer owns', evidenceClass: 'A' },
      ],
      channelDeepDiveTitle: 'Quick Commerce: Knowns vs Unknowns',
      channelDeepDiveRows: [
        { question: 'Actual toy category size on quick commerce', answer: 'No credible toy-specific market figure found.', status: 'Unknown' },
        { question: 'Best-selling categories & price bands', answer: 'Single-pincode Blinkit check (Gurugram 122002, 30 Nov 2026) showed activity kits in top 26; non-representative.', status: 'Discovery signal only' },
        { question: 'Incremental vs cannibalised demand', answer: 'Not measurable from public shelf checks.', status: 'Unknown — needs brand data' },
        { question: 'Dark-store & SKU economics', answer: 'Per-SKU state listing fees and quarterly ad wallets penalize wide SKU ranges, favouring tight hero-kit assortments.', status: 'Reported, unattributed' },
        { question: 'Can a QC-native toy brand scale profitably?', answer: 'Agency estimates cite ~70% GM needed for QC profitability; toys at 50–55% GM fail to clear commission + ads alone.', status: 'Industry warning' },
      ],
      channelConclusion:
        'Use quick commerce for discovery, urgent birthday gifting, and trial — fund durable profit from owned D2C and efficient marketplaces/offline. We explicitly removed version 1’s claim that "reach is solved."',
      workingCapitalRows: [
        { channel: 'D2C', inventoryDays: 75, receivablesDays: 3, payablesDays: 45, cashConversionCycleDays: 33 },
        { channel: 'Marketplace', inventoryDays: 75, receivablesDays: 10, payablesDays: 45, cashConversionCycleDays: 40 },
        { channel: 'Quick commerce', inventoryDays: 60, receivablesDays: 20, payablesDays: 45, cashConversionCycleDays: 35 },
        { channel: 'Modern trade', inventoryDays: 90, receivablesDays: 60, payablesDays: 45, cashConversionCycleDays: 105 },
        { channel: 'General trade', inventoryDays: 90, receivablesDays: 45, payablesDays: 45, cashConversionCycleDays: 90 },
      ],
      workingCapitalNote:
        'Illustrative working-capital days (to be tested with founders). Offline retail ties up ~3x more cash (90–105 days) than online channels (33–40 days), which is why the bottom-up operating model phases offline expansion in later years.',
    },

    consumerEvidence: {
      primaryResearchStatusBanner:
        'PRIMARY RESEARCH STATUS: ZERO SURVEYS OR INTERVIEWS EXECUTED YET. Nothing in this section comes from proprietary consumer interviews; all behavioral patterns below remain hypotheses until the 4-week primary toolkit is run.',
      evidenceSourcesTable: [
        { source: 'Category problem brief observations', whatItTellsUs: 'Parents were largely unconcerned with toy brands; play life is short (1–2 months)', evidenceClass: 'Reported secondary brief; raw interviews not seen directly', tag: 'S' },
        { source: 'Discovery proof pack (30 Nov 2026: Meta Ads, Google Trends, Blinkit 122002)', whatItTellsUs: 'Brands are actively advertising and listed; search presence exists', evidenceClass: 'Discovery signals — NOT demand or repeat proof', tag: 'S' },
        { source: 'Founder & press statements', whatItTellsUs: 'Price bands, claimed gifting share, stated monthly volume', evidenceClass: 'Company / founder reported', tag: 'F' },
        { source: 'Own parent, gift-buyer, retailer & distributor interviews', whatItTellsUs: 'Nothing collected yet', evidenceClass: 'Not collected (Unknown)', tag: 'U' },
      ],
      signalVsDemandNote:
        'Instagram followers, live Meta ads, creator views, marketplace listings, and Google Trends prove a brand is spending to be seen — they NEVER prove that buyers repurchase.',
      segmentTableTitle: 'Age Bands (0–12) & Hypothesis Audit',
      segments: [
        { segment: '0–2 years', sizeLabel: '~72M children (estimated)', decisionMaker: 'Parents & gifting relatives', expectedBehaviour: 'Safety & BIS certification gate purchase; rapid developmental shifts shorten play life; age-staged ladders', evidenceStatus: 'Hypothesis — brand BIS claims only' },
        { segment: '2–5 years', sizeLabel: '~86M children', decisionMaker: 'Parent decides, child asks', expectedBehaviour: 'Learning outcomes, craft & early-learning kits, birthday gifting, preschool influence', evidenceStatus: 'Hypothesis — Skillmatics 40% affluent birthday gift claim is unverified' },
        { segment: '5–8 years', sizeLabel: '~70M children', decisionMaker: 'Parent and child jointly', expectedBehaviour: 'STEM kits, puzzles, board games; rising price sensitivity with child preferences', evidenceStatus: 'Hypothesis' },
        { segment: '8–12 years', sizeLabel: '~70M children', decisionMaker: 'Child leads, parent pays', expectedBehaviour: 'Competes directly with screens and collectibles; child-led brand recognition required', evidenceStatus: 'Hypothesis — no evidence collected' },
      ],
      unvalidatableWithoutPrimary: [
        'Whether Indian parents actually pay a price premium for learning, safety, design, or brand trust.',
        'True 12-month repeat rate and inter-order interval by kit category.',
        'Gifting versus self-purchase split across each age band.',
        'Unaided brand recall for any Indian toy brand.',
        'Retailer sell-through velocity and shelf selection criteria.',
        'Distributor credit days, return rates, and trade margin slabs.',
      ],
    },

    retentionAnalysis: {
      summary: 'Whether "learning" drives willingness to pay or functions merely as marketing copy is not settled by available evidence.',
      primaryDriverAssessment:
        'Evidence for: NEP 2020 mandates play-based learning to age 8 (IMARC), Indian learning brands scaled abroad on learning positioning, and Skillmatics claims strong birthday-gift share. Evidence against: prior research found Indian parents largely brand-indifferent. Therefore, treat learning strictly as a reason to try, and architect repeat via kit completion and age staging.',
      lifecycleLimitationTable: [
        { view: 'Structural limitation', reading: 'Durable toys suffer 1–2 month play life before boredom sets in.', status: 'Supported category observation' },
        { view: 'Recurring purchase opening', reading: 'Works ONLY if product is consumed/completed (activity kits, craft refills, books).', status: 'Plausible; unproven in India' },
        { view: 'Brand switching risk', reading: 'A bored child asks for something novel, not automatically the same brand.', status: 'Unverified hypothesis' },
        { view: 'Age-staged ecosystem', reading: 'Mapping 0 months to 8+ years extends customer lifetime across birthdays (Skillmatics claim).', status: 'Founder claim; no repeat rate disclosed' },
      ],
      repeatMechanismsTable: [
        { mechanism: 'Consumable activity kits', findings: 'Skillmatics (~₹500 cr mostly abroad); Smartivity ₹52.7 cr FY25 profitable (~60% India).', verdict: 'Demonstrated abroad; domestic proof to ~₹50 cr' },
        { mechanism: 'Age-staged product ladders', findings: 'Skillmatics maps 0m–8+ yrs; Smartivity broad STEM catalog.', verdict: 'Plausible; audited repeat undisclosed' },
        { mechanism: 'Collectible / character series', findings: "Panda's Box claims ~6,000 mantra books/mo.", verdict: 'Early unverified signal only' },
        { mechanism: 'Hardware + subscriptions', findings: 'Miko: ₹358 cr revenue with widening losses at ₹15,000–25,000 price point.', verdict: 'Scaled with losses; outside accessible price' },
        { mechanism: 'Refill packs', findings: 'No scaled Indian toy precedent identified.', verdict: 'Speculative' },
        { mechanism: 'Complementary add-ons', findings: 'Common merchandising practice; zero disclosed retention metrics.', verdict: 'Speculative' },
      ],
    },

    unitEconomics,
    sectorFramework: {
      frameworkName: 'Revised PLAY Gates (Financially Defensible)',
      gates: [
        { code: 'P', label: 'Product', originalRule: 'Margin >50%, India-first', revisedGate: 'Gross margin ≥55%, pre-marketing contribution ≥35% on owned channels and ≥25% blended across channels', basis: 'Deterministic single-order & channel waterfall model (illustrative)' },
        { code: 'L', label: 'Learning', originalRule: 'Parent can state outcome', revisedGate: 'Parent can state outcome PLUS ≥30% of surveyed buyers cite learning outcome as a primary purchase driver', basis: 'Illustrative primary-survey threshold' },
        { code: 'A', label: 'Authentic IP', originalRule: 'Own design', revisedGate: 'Registered designs / copyrights / patents PLUS measurable branded search and ≥40% organic share of new customers', basis: 'Illustrative defensibility threshold' },
        { code: 'Y', label: 'Yearly Repeat', originalRule: '1.5 orders in 12 months', revisedGate: '≥2.0 orders at blended CAC ≤₹230 OR ≥2.5 orders at blended CAC ≤₹285; CAC payback within 9 months', basis: 'Derived directly from Section 8 LTV:CAC model (3x target)' },
      ],
      caveatNote:
        '3x LTV:CAC and 9–12 month payback are standard venture heuristics, not audited Indian toy benchmarks. Every threshold is derived from illustrative inputs and must be replaced with company actuals in diligence.',
    },

    defensibility: {
      headline: 'A culturally distinctive toy can still be copied by another vendor in weeks — separate differentiation from compounding defensibility.',
      moatMatrix: [
        { sourceOfAdvantage: 'Cultural positioning / mythology', copyTimeAndCost: 'Weeks; very low', defensibility: 'Low', comment: 'Differentiation only; public domain themes are weakly ownable.' },
        { sourceOfAdvantage: 'Proprietary original character designs', copyTimeAndCost: 'Months; legal friction', defensibility: 'Medium if original & registered', comment: 'Derivative mythological artwork remains weak.' },
        { sourceOfAdvantage: 'Copyright', copyTimeAndCost: 'Automatic; costly to enforce', defensibility: 'Low to medium', comment: 'Weak practical enforcement reported in Indian retail.' },
        { sourceOfAdvantage: 'Registered designs', copyTimeAndCost: 'Narrow, SKU-specific', defensibility: 'Medium', comment: 'Deters exact knock-offs; does not prevent adjacent variants.' },
        { sourceOfAdvantage: 'Granted patents', copyTimeAndCost: 'Years; costly', defensibility: 'Medium to high where granted', comment: 'Smartivity claims 100+ Indian & 7 US patents (verify actual grants).' },
        { sourceOfAdvantage: 'Exclusive licensed content', copyTimeAndCost: 'Contract-dependent', defensibility: 'Medium', comment: 'Expires with licence term; licensor captures renewal rent.' },
        { sourceOfAdvantage: 'Owned moulds / tooling', copyTimeAndCost: 'Capex; vendor-bound', defensibility: 'Low to medium', comment: 'Frequently leaks when switching contract vendors.' },
        { sourceOfAdvantage: 'Product innovation cadence', copyTimeAndCost: '6–12 month cycle', defensibility: 'Medium (decays without team)', comment: 'Requires sustained studio investment (Skillmatics cites 120 designers).' },
        { sourceOfAdvantage: 'Consumer parent trust', copyTimeAndCost: 'Years', defensibility: 'Medium to high', comment: 'Compounds slowly across gifting & repeat occasions.' },
        { sourceOfAdvantage: 'Organic brand demand', copyTimeAndCost: 'Years', defensibility: 'High if verified', comment: 'Auditable via branded search volume & organic new-customer share.' },
        { sourceOfAdvantage: 'Distribution relationships', copyTimeAndCost: '1–3 years', defensibility: 'Medium', comment: 'Creates shelf access, not consumer pull.' },
        { sourceOfAdvantage: 'First-party customer data', copyTimeAndCost: 'Requires D2C scale', defensibility: 'Medium', comment: 'Lost entirely on marketplaces and quick commerce.' },
        { sourceOfAdvantage: 'Manufacturing efficiency', copyTimeAndCost: 'Moderate', defensibility: 'Low to medium', comment: 'Contract makers earn only 8–10% margins.' },
      ],
      whatCompounds:
        'Trust, organic brand demand, owned first-party customer data, age-staged range depth, and granted patents compound over time. Cultural themes, moulds, and one-off designs do not. Any IC moat claim must name which compounding asset exists and cite the metric.',
      regulatoryTitle: 'BIS Toys Quality Control Order (QCO) — Barrier, Cost, or Moat?',
      regulatoryAnalysis:
        'Compulsory since 1 January 2021 for all toys intended for children under 14, requiring ISI mark, factory licence, lab testing, and ongoing surveillance (India Briefing). IS 9873 Part 1:2025 runs alongside the 2019 standard, with no new 2019 licences granted after 22 March 2027. BIS blocks uncertified imports and penalizes small non-compliant sellers, but does NOT stop certified domestic competitors. Conclusion: BIS is an ongoing operating cost offering a modest, eroding compliance advantage — neither a permanent moat nor a one-time fee (public testing cost/timeline schedules not verified).',
    },

    screeningFunnel: {
      funnelSummary: '32 Indian toy companies screened through a 4-stage funnel (32 → 21 → 8 → 5) with every prior filter audited for confirmation bias and unknown criteria left unscored (U) instead of guessed.',
      stages: [
        { stage: 'Initial Universe', count: 32, rule: 'Public databases, Shark Tank records, press, and category search across activity kits, STEM, early learning, wood, rentals, electronics, and domestic makers.' },
        { stage: 'Post Scope & Margin Gate', count: 21, rule: 'Retained consumer brands targeting ages 0–12 (excluded pure makers/traders and late-stage outliers for investable shortlist while keeping large names scored in full table).' },
        { stage: 'Post Vertical & Model Audit (L1)', count: 8, rule: 'Evaluated structural category scalability; rescored wood/traditional & marked rentals/institutional as insufficient data rather than arbitrary rejection.' },
        { stage: 'Shortlist & Diligence Priorities (L2/L3)', count: 5, rule: "Top 5 early-stage candidates ranked on 7-criterion rubric with uncertainty bounds; Smartivity (#1) and Panda's Box (#2) carried forward to diligence." },
      ],
      filterBiasAudit: [
        { filter: 'Valuation ceiling >₹100 cr', challenge: 'Was an internal working rule, not a written hard mandate limit.', resolution: 'Converted from hard exclusion into a 10% Valuation & Fund Fit (VF) criterion; large names are scored transparently then gated on stage.' },
        { filter: 'India-first hard cut', challenge: 'Contradicted by how the strongest Indian toy brands scaled abroad.', resolution: 'Reframed as soft preference ("India-led, export-optional"); export share lowers fit rather than disqualifying.' },
        { filter: 'Wood & traditional exclusion', challenge: 'Ariro grew 68.9% to ₹4.8 cr; blanket vertical cut risked bias.', resolution: 'Rescored Ariro and Shumee — both sit mid-table (53; 45–65) in the Safe Bucket.' },
        { filter: 'Rental, marketplace & institutional cuts', challenge: 'Several companies lacked public financial data.', resolution: 'Marked "Insufficient Information" (<50% rubric known) instead of rejected on merit.' },
        { filter: 'Maker & trader margin filter', challenge: 'Verified whether 8–10% maker margin rule still holds.', resolution: 'Retained — structurally supported by manufacturer margin evidence.' },
        { filter: 'Ads & followers as score input', challenge: 'Version 1 counted Meta ads and Instagram followers as demand proof.', resolution: 'Reclassified strictly as discovery signals; Revenue Quality (RQ) requires filed or audited revenue.' },
      ],
    },

    companies,

    rankingAnalysis: {
      frameworkNote:
        '7-criterion rubric: RQ 20%, MO 20%, UE 15%, CA 15%, FM 10%, DA 10%, VF 10%. Scores are 1–5 (linearly mapped 20–100) or U for unknown. Centre score averages known criteria only; Min–Max range scores all unknowns at 1 (20) and 5 (100). Companies below 50% known weight are not ranked in text. Evidence confidence is rated separately.',
      rankingChanges: [
        { company: 'Smartivity', priorRank: '2nd (66.3)', currentRank: '1st (76; 65–81)', whatMovedIt: 'Filed revenue ₹52.7 cr & PAT ₹4.2 cr, 46% growth, patent claims, offline reach. Valuation & founder depth unknown.' },
        { company: "Panda's Box", priorRank: '1st (74.5)', currentRank: '2nd (59; 53–65)', whatMovedIt: 'Revenue is founder-stated, repeat & margin unknown, cultural theme copyable. Early stage & small cheque fit still help.' },
        { company: 'Gubbachhi', priorRank: '3rd (64.6)', currentRank: '3rd–4th tie (57; 48–68)', whatMovedIt: 'No filed revenue evidence; attractive early entry fit.' },
        { company: 'LiLLBUD', priorRank: '4th (57.8)', currentRank: '3rd–4th tie (57; 48–68)', whatMovedIt: 'Recent round & certification claims, limited public traction evidence.' },
        { company: 'Wippi', priorRank: '5th (44.9)', currentRank: '5th (51; 43–63)', whatMovedIt: 'Weakest traction evidence; aligned vertical.' },
      ],
      interpretation:
        "Smartivity leads on verifiable traction, but its advantage over Panda's Box holds only if stage and valuation fit the fund mandate. Ranks 3–5 overlap statistically (Gubbachhi, LiLLBUD, and the lower bound of Panda's Box cannot be cleanly separated on public evidence). Skillmatics scores 83/100 as the Quality Benchmark but fails early-stage price and export mix. Importantly, Smartivity and Panda's Box also have the richest public records, creating information bias that primary diligence must equalise.",
      safeBucket: [
        { companyName: 'Imagimake', cutAt: 'Stage / Valuation Fit', bringBackTrigger: 'Fund relaxes valuation ceiling or round enters mandate range.' },
        { companyName: 'JackInTheBox', cutAt: 'Level 2 (Multi-Country Split)', bringBackTrigger: 'India domestic revenue share and cohort repeat verified.' },
        { companyName: 'Playto Labs', cutAt: 'Level 2 (Insufficient Data)', bringBackTrigger: 'Active operating status, net revenue, and organic acquisition confirmed.' },
        { companyName: 'Ariro', cutAt: 'Rescored Safe Bucket', bringBackTrigger: 'Expands beyond wooden niche into higher-repeat kits; lowest entry cost.' },
        { companyName: 'Shumee', cutAt: 'Rescored Safe Bucket', bringBackTrigger: 'Growth accelerates above ~25–30% YoY beyond slow wood baseline.' },
        { companyName: 'Legend of Toys', cutAt: 'Level 1 (Kidult / Filing Gap)', bringBackTrigger: 'Scope confirmed for ages 0–12, filings reconciled, valuation within fit.' },
        { companyName: 'Snooplay', cutAt: 'Level 1 (Marketplace)', bringBackTrigger: 'Owned private-label brand spun out with >55% gross margin.' },
      ],
    },

    investmentMemos: TOYS_INVESTMENT_MEMOS,

    qualityBenchmark: {
      companyName: 'Skillmatics',
      score: 83,
      whyBenchmark: 'Highest overall quality score (83/100; 100% criteria known) — proves an Indian-founded learning-kit brand can achieve ₹500 cr+ global scale across 30,000+ stores with 120 designers and low brand marketing spend (<1.5% reported).',
      whyExcludedFromInvestable: 'Fails early-stage check size and valuation fit (VF=1), generates ~80% of revenue outside India, and its Indian entity lost ₹2.5 cr on ₹103 cr operating revenue in FY25.',
      keyMetrics: [
        { label: 'Reported Global Scale', value: '~₹500 cr (OPEN) / ~$100M (guest post — unreconciled)', tag: 'F' },
        { label: 'India Entity FY25', value: '₹103 cr operating rev (+39%), ₹2.5 cr net loss (Entrackr)', tag: 'S' },
        { label: 'US CAC (Reported)', value: '$4.30 (₹404) in 2025, down from $6.80 in 2021', tag: 'F' },
        { label: 'Price Sweet Spot', value: '₹600–800 in India; $4–15 in US; 30,000+ global stores', tag: 'F' },
      ],
    },

    scalingModel: TOYS_SCALING_MODEL,
    ventureReturns,

    exitComparables: [
      { transaction: 'Melissa & Doug acquired by Spin Master (2024)', figure: 'US$950M (~1.9x sales)', evidenceClass: 'Secondary (re-verify filings)', adjustment: 'Scaled profitable US strategic asset — discount heavily for an early-stage Indian brand.', tag: 'S' },
      { transaction: 'LeapFrog acquired by VTech (2016)', figure: 'US$72M (~0.5x sales after revenue decline)', evidenceClass: 'Secondary / SEC filings', adjustment: 'Distressed hardware/learning exit — anchors our 0.4x distressed case.', tag: 'S' },
      { transaction: 'Reliance Brands acquired Hamleys (10 May 2019)', figure: '~₹620 cr', evidenceClass: 'Business Standard', adjustment: 'Toy retailer, not an owned product brand — no brand revenue multiple applied.', tag: 'S' },
      { transaction: 'Pidilite Ventures invested in Imagimake', figure: '₹34 cr minority investment', evidenceClass: 'Entrepreneur India headline', adjustment: 'Minority growth stake; implied valuation unverified. Zero Indian toy-brand exits >₹500 cr found; 1.0–2.0x EV/sales is illustrative.', tag: 'S' },
    ],

    robustnessLab,

    redTeamReview: {
      questions: TOYS_RED_TEAM_24,
      convictionDowngrades: [
        '₹1,000 cr from India alone: cannot be defended on bottom-up math — Conviction LOW.',
        'Repeat purchase & unit economics: unproven across every brand in set — Conviction MODERATE AT BEST.',
        'Exit certainty & fund returns: low-to-moderate until entry price (₹30–45 cr target) and follow-on reserve policy are verified.',
        '₹250–300 cr domestic learning-led leader: supported by bottom-up SAM/SOM and Smartivity’s profitable ₹52.7 cr milestone — Conviction MODERATE.',
      ],
    },

    evidenceRegister: TOYS_EVIDENCE_REGISTER,
    unresolvedContradictions: [
      "Skillmatics' revenue scale cannot be reconciled across ₹103 cr (India entity FY25), ~₹500 cr (OPEN), and ~$100M (unverified guest post) without consolidated audited filings.",
      "Smartivity's cumulative equity raised varies between ~$3.25M and ~$5.88M across secondary trackers; verify against MCA SH-7 / PAS-3 filings.",
    ],

    revisionLog: TOYS_REVISION_LOG,
    scorecard: [
      { dimension: 'Market understanding', v1Score: 5, currentScore: 7 },
      { dimension: 'Originality', v1Score: 4, currentScore: 6 },
      { dimension: 'Primary research', v1Score: 1, currentScore: 1, note: 'Remains honestly at 1/10 until survey and interviews are executed.' },
      { dimension: 'Company scouting', v1Score: 6, currentScore: 7 },
      { dimension: 'Investment judgment', v1Score: 4, currentScore: 6 },
      { dimension: 'Financial modelling', v1Score: 4, currentScore: 6 },
      { dimension: 'Defensibility analysis', v1Score: 3, currentScore: 6 },
      { dimension: 'Investment committee readiness', v1Score: 4, currentScore: 6 },
    ],
    scorecardNote:
      'Self-assessed methodological rubric (1–10) documenting v1→v2 progress; never quoted as external validation. Primary research stays at 1/10 until the toolkit is executed.',

    primaryResearchPlan: {
      outstandingItems: [
        'Execute parent willingness-to-pay survey (ages 0–12 across metros & Tier-1) and parent/gift-buyer interviews.',
        'Conduct toy retailer and general-trade distributor interviews on credit days, margins, and sell-through.',
        "Pull MCA filings for Smartivity and Panda's Box to verify net revenue, gross margin, cash cycle, and cap table.",
        'Collect multi-city quick-commerce shelf & pricing telemetry across Blinkit, Zepto, and Swiggy Instamart.',
        'Confirm exact fund stage, valuation discipline, fund size, and follow-on reserve policy.',
        'Verify Melissa & Doug and LeapFrog acquisition filings directly.',
      ],
      fourWeekToolkit: [
        { week: 'Week 1', workstream: 'MCA Filings & Founder Data Requests', deliverable: "Filing extraction + standardized data request to Smartivity & Panda's Box (net rev vs GMV, GM, CAC, 12m cohort repeat)", exitGate: 'Verify net revenue ≥60% of claimed & domestic GM ≥50%.' },
        { week: 'Week 2', workstream: 'Parent & Gift-Buyer Primary Survey (n ≥ 60–100)', deliverable: 'WTP, unaided recall, 90-day actual spend, gifting share, play life, and second-purchase trigger by age band', exitGate: '≥20% of learning-kit buyers report repeat within 12 months.' },
        { week: 'Week 3', workstream: 'Multi-City Quick-Commerce & Trade Channel Audit', deliverable: 'Blinkit/Zepto/Instamart SKU & discount audit in ≥3 cities + 8–10 retailer/distributor credit & return interviews', exitGate: 'Confirm sustainable channel CM & realistic offline working capital.' },
        { week: 'Week 4', workstream: 'Founder Interviews, IP Verification & IC Pricing Re-Run', deliverable: 'Patent/design registry check, founder calls, updated financial models & live rubric re-rank', exitGate: 'Confirm entry post-money supports ≥2.5–3.0x weighted MOIC.' },
      ],
    },

    primaryResearchEntries: [],
    analystIcPrepPack: {} as ThesisDocument['analystIcPrepPack'],
    versionHistory: [
      {
        version: 1,
        updatedAt: '2026-12-01T12:00:00.000Z',
        updatedBy: 'imported-research-case',
        changeReason: 'Version 1 baseline thesis (2.6% naive share, India-first, cultural IP moat, 15–20x headline)',
        topRankedCompanies: ["Panda's Box", 'Smartivity', 'Gubbachhi', 'LiLLBUD', 'Wippi'],
        expectedMoic: 2.7,
        somBaseRevenue: 1000,
        diffSummary: 'Initial baseline prior to denominator audit, channel waterfall rebuild, and 6-outcome venture return stress test.',
      },
      {
        version: 2,
        updatedAt: '2026-12-02T12:00:00.000Z',
        updatedBy: 'imported-research-case',
        changeReason: 'Version 2 rigorous revision: like-for-like SAM/SOM, zero-double-count unit economics, 6-outcome returns, uncertainty-bounded 32-company re-scoring',
        topRankedCompanies: ['Smartivity', "Panda's Box", 'Gubbachhi', 'LiLLBUD', 'Wippi'],
        expectedMoic: ventureReturns.expectedMoic,
        somBaseRevenue: marketSizing.scenarios[1].somBrandNetRevenue,
        diffSummary: 'v1 → v2: Base SOM revised to ₹264 cr; expected MOIC 1.66x at ₹60 cr post (3.3x at ₹30 cr); Smartivity #1 on filed revenue with min–max bounds.',
      },
    ],
    createdBy: 'imported-research-case',
    createdAt: '2026-12-02T09:00:00.000Z',
    updatedAt: '2026-12-02T12:00:00.000Z',
    researchMode: 'ic_grade',
    investabilityVerdict: 'investable_conditional',
  };

  const v4Assassination = buildToysReferenceAssassination({
    marketSizing,
    unitEconomics,
    ventureReturns,
    falsificationConditions: baseDoc.centralThesis.falsificationConditions,
  });
  const v4InformationValue = buildToysReferenceInformationValue(v4Assassination);
  const v5ResearchDepth = buildResearchDepthBriefV5({
    industry: baseDoc.industry,
    subSector: baseDoc.subSector,
    geography: baseDoc.geography,
    vertical: 'consumer_cpg',
    archetype: baseDoc.businessModelArchetype,
    fundParameters: rubric.fundParameters,
    evidenceRegister: TOYS_EVIDENCE_REGISTER,
    marketSizing,
    unitEconomics,
    ventureReturns,
    assassination: v4Assassination,
  });

  const v5MandateAlignment = evaluateMandateAlignmentV5({
    industry: baseDoc.industry,
    geography: baseDoc.geography,
    vertical: 'consumer_cpg',
    archetype: baseDoc.businessModelArchetype,
    fundParameters: rubric.fundParameters,
    rubric,
    unitEconomics,
    ventureReturns,
    companies: baseDoc.companies,
  });
  const v5DevilsAdvocate = buildDevilsAdvocateReviewV5({
    industry: baseDoc.industry,
    geography: baseDoc.geography,
    researchMode: 'ic_grade',
    priorConviction: baseDoc.executiveSummary.convictionLevel,
    marketSizing,
    unitEconomics,
    ventureReturns,
    fundParameters: rubric.fundParameters,
    assassination: v4Assassination,
    voiPlan: v4InformationValue,
    companies: baseDoc.companies,
    mandateAlignment: v5MandateAlignment,
  });

  baseDoc.v4Assassination = v4Assassination;
  baseDoc.v4InformationValue = v4InformationValue;
  baseDoc.v5ResearchDepth = v5ResearchDepth;
  baseDoc.v5MandateAlignment = v5MandateAlignment;
  baseDoc.v5DevilsAdvocate = v5DevilsAdvocate;
  baseDoc.analystIcPrepPack = buildAnalystIcPrepPack(baseDoc);
  baseDoc.v5QualityAudit = evaluateResearchQualityGateV5(baseDoc);
  cachedToysReferenceCase = baseDoc;
  return structuredClone(baseDoc);
}

export function getToysReferenceCaseSummary() {
  const ref = getToysReferenceCase();
  return {
    id: ref.id,
    slug: ref.slug,
    title: ref.title,
    subtitle: ref.subtitle,
    preparedDate: ref.preparedDate,
    version: ref.version,
    provenance: ref.provenance,
    provenanceDisclaimer: ref.provenanceDisclaimer,
    isReferenceCase: true,
    readOnlyReference: true,
    industry: ref.industry,
    geography: ref.geography,
    researchMode: ref.researchMode,
    investabilityVerdict: ref.investabilityVerdict,
    convictionLevel: ref.executiveSummary.convictionLevel,
    companiesCount: ref.companies.length,
    somBaseRevenue: ref.marketSizing.scenarios[1].somBrandNetRevenue,
    expectedMoic: ref.ventureReturns.expectedMoic,
    currencySymbol: ref.rubric.fundParameters.currencySymbol,
    unitLabel: ref.rubric.fundParameters.unitLabel,
  };
}
