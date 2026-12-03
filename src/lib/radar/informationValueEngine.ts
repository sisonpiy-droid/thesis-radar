// Project Ascension V4 — Information Value (VOI) Prioritization Engine
// Ranks missing research questions & diligence unknowns strictly by:
//     VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost
// Emits prioritized founder questions, required data-room documents, and
// industry-adapted customer/channel interview prompts so partners focus ONLY on
// the highest-leverage information that can actually flip an investment decision.

import type { EpistemicClassV4 } from '../platform/evidenceGraph';
import type {
  CompiledFinancialModelBundleV4,
  DynamicResearchPlanV4,
  InformationValueItemV4,
  InformationValuePlanV4,
  ThesisAssassinationReportV4,
  UniverseScoringReportV4,
} from './v4Types';

export type { InformationValueItemV4, InformationValuePlanV4 };

function roundTo(val: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round((val + Number.EPSILON) * f) / f;
}

function epistemicUncertaintyScore(cls: EpistemicClassV4): number {
  switch (cls) {
    case 'unknown_information':
      return 1.0;
    case 'hypothetical_scenario':
      return 0.85;
    case 'analytical_inference':
      return 0.78;
    case 'secondary_estimate':
      return 0.7;
    case 'user_provided_assumption':
      return 0.6;
    case 'founder_reported_information':
      return 0.55;
    case 'company_reported_information':
      return 0.45;
    case 'primary_source_statement':
      return 0.25;
    case 'independently_verified_fact':
      return 0.1;
    default:
      return 0.8;
  }
}

interface VariableVoiMeta {
  verdictFlipImpact: number; // 1..100
  verificationCost: number; // 1..10 (lower = faster/cheaper to verify)
  channel: InformationValueItemV4['recommendedChannel'];
  question: (industry: string, geo: string) => string;
  explanation: string;
  founderQuestion: (industry: string) => string;
  requiredDocument: string;
  interviewPrompt: (industry: string) => string;
}

const VARIABLE_VOI_CATALOG: Record<string, VariableVoiMeta> = {
  gross_margin_pct: {
    verdictFlipImpact: 94,
    verificationCost: 2.5,
    channel: 'founder_data_room',
    question: (ind) => `What is the audited SKU/account-level landed gross margin in ${ind} after packaging, logistics/inference COGS, and wastage?`,
    explanation: 'A 10-point gross margin swing immediately flips contribution margin and LTV:CAC above or below investability.',
    founderQuestion: (ind) => `Walk us through your exact landed COGS waterfall for top ${ind} SKUs/plans — what separates gross revenue from true gross profit?`,
    requiredDocument: 'Audited SKU/Product-Line P&L and supplier/cloud invoice reconciliation (last 12 months)',
    interviewPrompt: (ind) => `Ask suppliers / former operators in ${ind}: what is realistic landed unit cost at sub-scale vs 10x volume?`,
  },
  orders_per_customer_12m: {
    verdictFlipImpact: 96,
    verificationCost: 3.0,
    channel: 'founder_data_room',
    question: (ind) => `What is verified full-price 12-month cohort repeat / net revenue retention in ${ind} (excluding coupon-driven orders)?`,
    explanation: 'Repeat cadence / NRR determines whether paid CAC repays within 12 months or creates a leaking bucket.',
    founderQuestion: (ind) => `Share your raw order-level monthly cohort table for ${ind} customers acquired 12+ months ago, split by full-price vs discounted repeat.`,
    requiredDocument: 'Raw anonymized order/subscription cohort CSV (ERP / Shopify / Stripe export, 18 months)',
    interviewPrompt: (ind) => `Ask existing ${ind} buyers: how often do you reorder at full price, and what made you stop buying competing brands?`,
  },
  paid_cac: {
    verdictFlipImpact: 92,
    verificationCost: 2.5,
    channel: 'founder_data_room',
    question: (ind) => `What is true fully loaded paid CAC vs blended CAC (and organic share %) across acquisition channels in ${ind}?`,
    explanation: 'Paid CAC inflation directly breaks unit economics unless organic/repeat share offsets performance ad costs.',
    founderQuestion: (ind) => `Break down last 12 months of new customers in ${ind} into paid performance, marketplace ads, organic branded search, and referral — with exact monthly spend.`,
    requiredDocument: 'Channel-wise marketing spend & new-customer attribution ledger (Meta/Google/Marketplace/Sales comp)',
    interviewPrompt: (ind) => `Ask performance marketers / distributors in ${ind}: how much have CPCs and platform ad wallets inflated over the last 12 months?`,
  },
  net_order_value: {
    verdictFlipImpact: 85,
    verificationCost: 2.0,
    channel: 'founder_data_room',
    question: (ind) => `What is true net realised order/contract value (after GST/tax, discounts, returns, and trade margin) in ${ind}?`,
    explanation: 'Gross MRP or GMV routinely overstates net realised unit revenue by 25–50%.',
    founderQuestion: () => 'Provide the exact Gross GMV → Discounts → Returns → Taxes → Net Realised Revenue bridge for the past 4 quarters.',
    requiredDocument: 'Gross-to-Net Revenue Bridge reconciled to bank statements & GST/tax filings',
    interviewPrompt: (ind) => `Audit live retail & marketplace checkout prices in ${ind} vs headline MRP to measure actual discounting depth.`,
  },
  base_market_retail_value: {
    verdictFlipImpact: 88,
    verificationCost: 5.0,
    channel: 'primary_survey',
    question: (ind, geo) => `What is the independently verified bottom-up retail/category TAM for ${ind} in ${geo} (excluding unrelated adjacencies)?`,
    explanation: 'Determines whether the category can support a fund-returning venture winner without impossible market share.',
    founderQuestion: (ind) => `How do you size the truly addressable paying buyer pool in ${ind} bottom-up (households/accounts × verified annual spend)?`,
    requiredDocument: 'Primary buyer count & annual spend triangulation + statutory filings of top 3 public/private category peers',
    interviewPrompt: (ind) => `Ask category buyers & trade distributors in ${ind}: what share of annual spend actually goes to branded/differentiated players vs unorganized options?`,
  },
  brand_net_realisation_pct: {
    verdictFlipImpact: 82,
    verificationCost: 3.0,
    channel: 'channel_check',
    question: (ind) => `What exact percentage of end-customer retail price is retained by the brand as net revenue across channels in ${ind}?`,
    explanation: 'Prevents the classic denominator error of dividing brand net revenue by retail TAM.',
    founderQuestion: () => 'Share exact invoice realisation % across owned D2C, marketplaces, quick commerce, and offline distributors after all debit notes.',
    requiredDocument: 'Channel fee schedules, distributor margin slabs & quick-commerce/marketplace settlement statements',
    interviewPrompt: (ind) => `Interview 4–6 category distributors or marketplace account managers in ${ind} on real all-in take-rates including ad wallets and RTV deductions.`,
  },
  entry_post_money: {
    verdictFlipImpact: 95,
    verificationCost: 1.5,
    channel: 'founder_data_room',
    question: () => 'What is the actual live round valuation, instrument terms, and fully diluted cap table for lead candidates?',
    explanation: 'Tornado sensitivity proves entry valuation is the #1 quantitative driver of probability-weighted fund MOIC.',
    founderQuestion: () => 'Share your fully diluted cap table, SAFEs/convertibles, current round target terms, and 18-month capital milestones.',
    requiredDocument: 'Fully diluted Cap Table + prior round SHA/SAFE agreements + current term expectations',
    interviewPrompt: () => 'Benchmark live Seed/Series A clearing valuations with 2–3 co-investors active in the vertical.',
  },
  target_segment_share_pct: {
    verdictFlipImpact: 76,
    verificationCost: 6.0,
    channel: 'primary_survey',
    question: (ind, geo) => `What share of ${ind} buyers in ${geo} are willing to pay a sustainable premium for the differentiated target sub-segment?`,
    explanation: 'Separates niche early-adopter hype from mainstream willingness-to-pay expansion.',
    founderQuestion: (ind) => `What evidence proves your ${ind} target segment extends beyond top 2% early adopters?`,
    requiredDocument: 'Primary willingness-to-pay (Van Westendorp / Conjoint) buyer survey (n >= 60)',
    interviewPrompt: (ind) => `Interview 15 target ${ind} buyers: at what price premium do you switch back to incumbent or unbranded options?`,
  },
  returns_rto_pct: {
    verdictFlipImpact: 72,
    verificationCost: 2.5,
    channel: 'founder_data_room',
    question: (ind) => `What are actual returns, RTO, spoilage/expiry RTV, or annual logo churn rates in ${ind}?`,
    explanation: 'Hidden reverse logistics or churn silently destroys positive nominal gross margins.',
    founderQuestion: () => 'Show monthly returns, RTO, expiry/RTV write-offs, or customer churn by acquisition channel for the past 12 months.',
    requiredDocument: 'Returns / RTV / Churn & refund ledger by channel',
    interviewPrompt: (ind) => `Ask channel partners and customers in ${ind}: what are the top 3 reasons buyers return products or cancel subscriptions?`,
  },
  organic_share_pct: {
    verdictFlipImpact: 84,
    verificationCost: 2.5,
    channel: 'founder_data_room',
    question: (ind) => `What percentage of new customers in ${ind} arrive organically via direct search or word-of-mouth vs paid ads?`,
    explanation: 'Clearing 3x LTV:CAC in crowded markets typically requires >= 35–40% organic acquisition share.',
    founderQuestion: () => 'Show branded search volume, direct traffic conversion, and unpaid referral share over the past 12 months.',
    requiredDocument: 'Analytics & attribution export (GA4 / Search Console / Shopify / CRM source breakdown)',
    interviewPrompt: (ind) => `Ask target ${ind} buyers unaided: name the top 3 brands you recall and trust in this category.`,
  },
};

export function computeInformationValuePlan(params: {
  industry: string;
  geography: string;
  compiledModel?: CompiledFinancialModelBundleV4;
  scoringReport?: UniverseScoringReportV4;
  assassinationReport?: ThesisAssassinationReportV4;
  researchPlan?: DynamicResearchPlanV4;
}): InformationValuePlanV4 {
  const candidates: Array<Omit<InformationValueItemV4, 'rank'>> = [];
  const seenVariables = new Set<string>();

  // 1. Score all unknown or low-confidence compiled financial model variables
  for (const inp of params.compiledModel?.inputs ?? []) {
    const uncertainty = epistemicUncertaintyScore(inp.epistemicClass);
    if (inp.assumptionStatus !== 'unknown' && uncertainty < 0.5) continue;
    const meta = VARIABLE_VOI_CATALOG[inp.variableName];
    if (!meta) continue;
    seenVariables.add(inp.variableName);

    const voiScore = roundTo((meta.verdictFlipImpact * uncertainty) / Math.max(0.5, meta.verificationCost), 2);
    candidates.push({
      id: `voi_var_${inp.variableName}`,
      question: meta.question(params.industry, params.geography),
      category: inp.modelSection,
      targetVariables: [inp.variableName],
      affectedHypotheses:
        params.researchPlan?.initialHypotheses
          .filter((h) => h.statement.toLowerCase().includes(inp.modelSection.split('_')[0]) || inp.modelSection === 'unit_economics')
          .slice(0, 2)
          .map((h) => h.id) ?? ['hyp_02_unit_econ'],
      currentEpistemicClass: inp.epistemicClass,
      verdictFlipImpact: meta.verdictFlipImpact,
      uncertaintyScore: uncertainty,
      verificationCost: meta.verificationCost,
      voiScore,
      decisionImpactExplanation: meta.explanation,
      recommendedChannel: meta.channel,
      founderQuestion: meta.founderQuestion(params.industry),
      requiredDocument: meta.requiredDocument,
      interviewPrompt: meta.interviewPrompt(params.industry),
    });
  }

  // 2. Add high-impact challenges from Thesis Assassination Engine (especially fatal / severe!)
  for (const ch of params.assassinationReport?.challenges ?? []) {
    if (ch.severity !== 'fatal' && ch.severity !== 'severe') continue;
    const impact = ch.severity === 'fatal' ? 98 : 86;
    const uncertainty = epistemicUncertaintyScore(ch.counterEvidence[0]?.epistemicClass ?? 'analytical_inference');
    const cost = ch.pillar === 'regulatory_risk' || ch.pillar === 'evidence_quality' ? 3.5 : 4.0;
    const voiScore = roundTo((impact * Math.max(0.65, uncertainty)) / cost, 2);

    candidates.push({
      id: `voi_assn_${ch.id}`,
      question: `Resolve ${ch.severity.toUpperCase()} adversarial risk (${ch.pillar}): ${ch.nextResearch}`,
      category: `assassination_${ch.pillar}`,
      targetVariables: ch.pillar === 'unit_economics' ? ['gross_margin_pct', 'paid_cac'] : [],
      affectedHypotheses: [ch.pillar],
      currentEpistemicClass: ch.counterEvidence[0]?.epistemicClass ?? 'analytical_inference',
      verdictFlipImpact: impact,
      uncertaintyScore: Math.max(0.65, uncertainty),
      verificationCost: cost,
      voiScore,
      decisionImpactExplanation: `${ch.strongestCounterargument} (${ch.financialImplication})`,
      recommendedChannel: ch.pillar === 'regulatory_risk' ? 'regulatory_filing' : 'founder_data_room',
      founderQuestion: `Directly address our core bear case on ${ch.pillar}: ${ch.falsificationCondition}`,
      requiredDocument: `Primary verification package resolving "${ch.pillar}" risk (${ch.nextResearch})`,
      interviewPrompt: `Ask independent ${params.industry} experts/customers to stress-test: ${ch.challengedClaim}`,
    });
  }

  // 3. Add unverified scoring criteria across top ranked candidates
  const topCompanies = (params.scoringReport?.rankedCompanies ?? []).slice(0, 3);
  const unknownCritCounts = new Map<string, number>();
  for (const comp of topCompanies) {
    for (const ev of comp.criterionEvaluations) {
      if (ev.score === 'U') {
        unknownCritCounts.set(ev.criterionKey, (unknownCritCounts.get(ev.criterionKey) ?? 0) + 1);
      }
    }
  }
  if ((unknownCritCounts.get('RQ') ?? 0) > 0 && !seenVariables.has('net_revenue_audited')) {
    const impact = 93;
    const uncertainty = 1.0;
    const cost = 2.0;
    candidates.push({
      id: 'voi_crit_RQ',
      question: `Verify audited / bank-reconciled net revenue (separated from GMV) for top ${topCompanies.length} ${params.industry} candidate(s).`,
      category: 'scoring_RQ',
      targetVariables: ['net_revenue_audited'],
      affectedHypotheses: ['hyp_02_unit_econ'],
      currentEpistemicClass: 'unknown_information',
      verdictFlipImpact: impact,
      uncertaintyScore: uncertainty,
      verificationCost: cost,
      voiScore: roundTo((impact * uncertainty) / cost, 2),
      decisionImpactExplanation: 'Revenue Quality carries 20%+ rubric weight and immediately resolves rank overlap among top candidates.',
      recommendedChannel: 'regulatory_filing',
      founderQuestion: 'Provide audited statutory filings (MCA/IRS/audited FS) and last 12 months bank-reconciled net revenue.',
      requiredDocument: 'Audited financial statements + 12-month bank statement summary / GST returns',
      interviewPrompt: `Cross-check top candidate scale and trade reputation with 3 industry buyers/distributors in ${params.industry}.`,
    });
  }
  if ((unknownCritCounts.get('FM') ?? 0) > 0) {
    const impact = 78;
    const uncertainty = 1.0;
    const cost = 3.0;
    candidates.push({
      id: 'voi_crit_FM',
      question: `Verify founder-market fit, prior execution track record, and back-channel references across top ${params.industry} leads.`,
      category: 'scoring_FM',
      targetVariables: ['founder_references'],
      affectedHypotheses: ['hyp_03_moat'],
      currentEpistemicClass: 'unknown_information',
      verdictFlipImpact: impact,
      uncertaintyScore: uncertainty,
      verificationCost: cost,
      voiScore: roundTo((impact * uncertainty) / cost, 2),
      decisionImpactExplanation: 'Resolves stealth/early-stage founder execution uncertainty that public scraping cannot measure.',
      recommendedChannel: 'customer_interview',
      founderQuestion: `Walk through the hardest operational failure you navigated in ${params.industry} and what changed in your execution playbook.`,
      requiredDocument: 'Founder reference list (2 former managers, 2 former reports, 2 customers) + off-list back-channel notes',
      interviewPrompt: 'Ask back-channel references: how did this founder handle margin pressure, channel conflict, and key hires?',
    });
  }

  // Fallback if caller passed minimal payload: include core high-VOI baseline variables
  if (candidates.length === 0) {
    for (const key of ['orders_per_customer_12m', 'gross_margin_pct', 'paid_cac', 'base_market_retail_value']) {
      const meta = VARIABLE_VOI_CATALOG[key];
      const voiScore = roundTo((meta.verdictFlipImpact * 1.0) / meta.verificationCost, 2);
      candidates.push({
        id: `voi_base_${key}`,
        question: meta.question(params.industry, params.geography),
        category: 'core_diligence',
        targetVariables: [key],
        affectedHypotheses: ['hyp_01_sam', 'hyp_02_unit_econ'],
        currentEpistemicClass: 'unknown_information',
        verdictFlipImpact: meta.verdictFlipImpact,
        uncertaintyScore: 1.0,
        verificationCost: meta.verificationCost,
        voiScore,
        decisionImpactExplanation: meta.explanation,
        recommendedChannel: meta.channel,
        founderQuestion: meta.founderQuestion(params.industry),
        requiredDocument: meta.requiredDocument,
        interviewPrompt: meta.interviewPrompt(params.industry),
      });
    }
  }

  // Strictly sort descending by VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost
  candidates.sort((a, b) => b.voiScore - a.voiScore || b.verdictFlipImpact - a.verdictFlipImpact);

  const prioritizedQuestions: InformationValueItemV4[] = candidates.map((c, idx) => ({
    ...c,
    rank: idx + 1,
  }));

  const founderQuestions = Array.from(new Set(prioritizedQuestions.map((p) => p.founderQuestion))).slice(0, 10);
  const requiredDocuments = Array.from(new Set(prioritizedQuestions.map((p) => p.requiredDocument))).slice(0, 10);
  const customerAndChannelInterviewPrompts = Array.from(
    new Set(prioritizedQuestions.map((p) => p.interviewPrompt))
  ).slice(0, 8);

  const top = prioritizedQuestions[0];
  const topDecisionBottleneck = top
    ? `#1 VOI Bottleneck (score ${top.voiScore}): ${top.question} — ${top.decisionImpactExplanation}`
    : 'All core variables verified.';

  return {
    generatedAt: new Date().toISOString(),
    industry: params.industry,
    formula: 'VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost',
    prioritizedQuestions,
    founderQuestions,
    requiredDocuments,
    customerAndChannelInterviewPrompts,
    topDecisionBottleneck,
  };
}
