// ThesisRadar Flagship V5 — Institutional VC Research Depth Brief Engine
// 100% pure deterministic TypeScript (ZERO node:* imports — safe for server & client bundles).
// Generalizes the institutional benchmark structure (30-second partner brief, value-chain margin pools,
// non-obvious structural realities, buyer/distribution cadence, regulatory barrier vs moat, strategic
// exit classes, and epistemic accounting) across ALL 10 verticals and 5 geographies.
//
// NON-NEGOTIABLE EPISTEMIC RULES:
//  1. ZERO fabricated market sizes, unit economics, startups, funding rounds, or sources.
//  2. Every structural insight without an independently verified primary source (tag === 'V' in
//     evidenceRegister — NEVER company/founder-reported 'F' or non-'V' user_verified items) MUST
//     be explicitly tagged 'assumption', 'estimate', or 'investment_opinion', NEVER 'verified_fact'.
//  3. Zero cross-vertical contamination (e.g., toy terms never leak into non-toy industries).

import {
  callGeminiDirect,
  isGeminiDirectConfigured,
  VERIFIED_GEMINI_DIRECT_MODELS,
} from '../platform/geminiDirect';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import type {
  BusinessModelArchetype,
  EvidenceRegisterItem,
  FundParameters,
  MarketSizingModel,
  UnitEconomicsModel,
  VentureReturnModel,
} from './v3Types';
import type {
  CompiledFinancialModelBundleV4,
  DynamicResearchPlanV4,
  EpistemicFourClassV5,
  IndustryVerticalV4,
  NonObviousInsightV5,
  ResearchDepthBriefV5,
  ThesisAssassinationReportV4,
  ValueChainLayerV5,
} from './v4Types';

export interface BuildResearchDepthBriefV5Params {
  industry: string;
  subSector?: string;
  geography: string;
  vertical: IndustryVerticalV4;
  archetype: BusinessModelArchetype;
  fundParameters: FundParameters;
  evidenceRegister: EvidenceRegisterItem[];
  researchPlan?: DynamicResearchPlanV4;
  compiledModel?: CompiledFinancialModelBundleV4;
  marketSizing?: MarketSizingModel | null;
  unitEconomics?: UnitEconomicsModel | null;
  ventureReturns?: VentureReturnModel | null;
  assassination?: ThesisAssassinationReportV4 | null;
}

type GeoRegionV5 = 'india' | 'united_states' | 'europe' | 'southeast_asia' | 'global';

interface GeoContextV5 {
  region: GeoRegionV5;
  label: string;
  pricingWallSummary: string;
  distributionDynamics: string;
  workingCapitalNote: string;
  exitDepthNote: string;
  crossBorderTrap: string;
  regulatoryPosture: string;
}

function detectGeoRegion(geography: string): GeoRegionV5 {
  const g = (geography || '').toLowerCase();
  if (/\b(india|indian|bharat|bengaluru|mumbai|delhi|ncr|tier[- ]?1|metro\s*&\s*tier)\b/.test(g)) {
    return 'india';
  }
  if (/\b(us|u\.s\.|usa|united\s+states|north\s+america|silicon\s+valley|american)\b/.test(g)) {
    return 'united_states';
  }
  if (/\b(europe|eu\b|uk\b|united\s+kingdom|emea|dach|germany|france|nordics|london)\b/.test(g)) {
    return 'europe';
  }
  if (/\b(sea\b|southeast\s+asia|asean|singapore|indonesia|vietnam|thailand|malaysia|philippines)\b/.test(g)) {
    return 'southeast_asia';
  }
  return 'global';
}

function getGeoContext(geography: string): GeoContextV5 {
  const region = detectGeoRegion(geography);
  switch (region) {
    case 'india':
      return {
        region,
        label: geography || 'India',
        pricingWallSummary:
          'Household income concentration creates a sharp domestic psychological pricing wall: mass-affluent buyers scrutinize unit-price premiums closely while value alternatives dominate Tier-2/3 markets, capping domestic ARPU/AOV relative to Western benchmarks.',
        distributionDynamics:
          'Digital discovery scales quickly, yet reach is bought rather than free: quick commerce and horizontal marketplaces extract steep commission, ad-wallet, and listing costs while offline general/modern trade requires multi-tier distributor margins and heavy credit.',
        workingCapitalNote:
          'Offline general and modern trade channels typically tie up substantially longer inventory and receivable cycles than owned digital channels, forcing disciplined phasing of offline expansion.',
        exitDepthNote:
          'Domestic strategic M&A at high revenue multiples remains selective outside breakout category leaders; liquidity relies heavily on domestic IPO readiness (profitability-gated), consumer/tech conglomerates, or secondary sales to growth PE funds.',
        crossBorderTrap:
          'The domestic pricing wall creates a recurring "US/Export Pivot" tension: top Indian challengers often expand into USD markets for larger high-margin demand pools, diluting domestic focus while exposing P&Ls to tariff and cross-border freight shocks.',
        regulatoryPosture:
          'Indian sectoral rules (BIS, FSSAI, RBI, SEBI, CDSCO, DPDP) enforce minimum formalization floors that squeeze uncertified grey-market actors without stopping well-capitalized licensed domestic incumbents.',
      };
    case 'united_states':
      return {
        region,
        label: geography || 'United States',
        pricingWallSummary:
          'High buyer purchasing power and deep enterprise IT/consumer budgets support premium pricing, yet intense category saturation creates a sharp "ROI-justification wall" where paid acquisition and enterprise field-sales costs rapidly escalate.',
        distributionDynamics:
          'Channel economics are shaped by incumbent gatekeepers (Amazon/Walmart/Target retail slotting in consumer; EHR/ERP ecosystems, hyperscaler marketplaces, and procurement committees in enterprise) that capture meaningful value unless direct brand pull or workflow lock-in exists.',
        workingCapitalNote:
          'Enterprise net-60/90 payment terms, retail chargebacks, or hardware inventory/deployment cycles can silently widen cash conversion gaps even when headline gross margins look strong.',
        exitDepthNote:
          'Deepest strategic M&A and PE buyout pool globally, yet strategic acquirers penalize services-heavy gross margins, single-channel Amazon dependence, or weak net retention with steep valuation haircuts.',
        crossBorderTrap:
          'High US paid-media CPCs and enterprise sales-comp overhead punish under-capitalized wedges that lack organic pull, multi-year switching costs, or land-and-expand net retention.',
        regulatoryPosture:
          'Federal and state compliance regimes (FDA, HIPAA/CMS, OSHA, FTC, SEC/FINRA) lengthen sales and launch cycles; clearances build meaningful switching friction only when paired with proprietary workflow or clinical/IP assets.',
      };
    case 'europe':
      return {
        region,
        label: geography || 'Europe',
        pricingWallSummary:
          'Strong core purchasing power is tempered by multi-country VAT, localization, and budget-conservatism barriers; pan-European pricing rarely clears uniformly across DACH, UK, France, and Southern Europe.',
        distributionDynamics:
          'Fragmented national distributor networks, country-specific retail/enterprise procurement norms, and strict data-sovereignty expectations raise cross-border GTM cost per country entered.',
        workingCapitalNote:
          'Country-level inventory localization, statutory payment terms, and multi-entity compliance overhead increase working capital and fixed G&A during regional expansion.',
        exitDepthNote:
          'Strategic M&A leans heavily on industrial/enterprise incumbents, UK/EU PE roll-ups, and US strategic buyers acquiring category champions that have already proved cross-border repeatability.',
        crossBorderTrap:
          'Winning a single domestic European market often caps standalone venture scale, forcing early international expansion into the US or neighboring EU states before home-market unit economics have matured.',
        regulatoryPosture:
          'Strict statutory standards (GDPR, EU AI Act, CE/MDR, national healthcare/financial regulators) create high entry friction for non-EU entrants while imposing sustained legal and audit costs on startups.',
      };
    case 'southeast_asia':
      return {
        region,
        label: geography || 'Southeast Asia',
        pricingWallSummary:
          'Sharp income dispersion across Singapore versus mass-market Indonesia, Vietnam, and the Philippines creates low mass-market AOV ceilings and intense promotional elasticity outside Tier-1 urban pockets.',
        distributionDynamics:
          'Regional e-commerce marketplaces (Shopee/Lazada/TikTok Shop) dominate consumer discovery while escalating take-rates and campaign subsidies; enterprise B2B sales concentrate around large family conglomerates with long relationship cycles.',
        workingCapitalNote:
          'Archipelago logistics, high cash-on-delivery (COD) return-to-origin rates, and multi-currency settlement cycles strain contribution margin and cash velocity.',
        exitDepthNote:
          'Regional M&A liquidity is thin and skewed toward conglomerate strategic acquisitions or late-stage consolidation, placing a premium on capital efficiency and entry valuation discipline.',
        crossBorderTrap:
          'Country-by-country regulatory, language, and logistics fragmentation means regional expansion rarely behaves like a single unified market — each new country re-incurs CAC and compliance fixed costs.',
        regulatoryPosture:
          'Divergent national licensing regimes (MAS, HSA, BPOM, OJK, local data/import rules) prevent one-size-fits-all scaling and reward local compliance execution without guaranteeing consumer loyalty.',
      };
    default:
      return {
        region,
        label: geography || 'Global',
        pricingWallSummary:
          'Cross-border pricing must reconcile divergent regional purchasing power without triggering channel arbitrage or eroding landed contribution margin after localization and FX friction.',
        distributionDynamics:
          'Global digital reach lowers initial top-of-funnel barriers, yet durable scale still runs through entrenched regional marketplaces, distributors, or enterprise integration ecosystems.',
        workingCapitalNote:
          'Multi-region inventory buffers, customs clearance lead times, and cross-border receivables expand working capital needs whenever physical fulfillment or enterprise billing scales internationally.',
        exitDepthNote:
          'Global strategic buyers and cross-border PE platforms pay premium multiples only for defensible IP, audited net revenue quality, and proven multi-region repeatability.',
        crossBorderTrap:
          'Spreading early capital across multiple geographies before dominating a single repeatable wedge dilutes density, bloats CAC, and masks weak home-market retention.',
        regulatoryPosture:
          'Overlapping multi-jurisdictional standards (product safety, data residency, sector licensing) operate primarily as an ongoing compliance tax unless anchored by genuine clinical, technical, or patent IP.',
      };
  }
}

/* -------------------------------------------------------------------------- */
/* Epistemic Evidence Linking & Honest Classification Helpers                 */
/* -------------------------------------------------------------------------- */

function tagRank(tag: EvidenceRegisterItem['tag']): number {
  switch (tag) {
    case 'V':
      return 6;
    case 'S':
      return 5;
    case 'F':
      return 4;
    case 'A':
      return 3;
    case 'I':
      return 2;
    case 'H':
      return 1;
    default:
      return 0;
  }
}

function isVerifiedEvidenceItem(item: EvidenceRegisterItem): boolean {
  // STRICT EPISTEMIC INTEGRITY: NEVER promote company/founder-reported [F] or non-[V] user_verified items to verified_fact
  return item.tag === 'V';
}

function matchEvidenceIds(
  evidenceRegister: EvidenceRegisterItem[],
  pattern: RegExp,
  options?: { maxIds?: number; allowUnknownTag?: boolean }
): string[] {
  const maxIds = options?.maxIds ?? 3;
  const allowUnknown = options?.allowUnknownTag ?? false;
  const matched = evidenceRegister
    .filter((ev) => {
      if (!allowUnknown && ev.tag === 'U') return false;
      if (ev.freshnessTier === 'stale') return false;
      if (ev.topicalRelevanceScore !== undefined && ev.topicalRelevanceScore < 25) return false;
      return pattern.test(`${ev.claim} ${ev.source}`);
    })
    .sort((a, b) => tagRank(b.tag) - tagRank(a.tag));

  const seen = new Set<string>();
  const out: string[] = [];
  for (const ev of matched) {
    if (!seen.has(ev.id)) {
      seen.add(ev.id);
      out.push(ev.id);
    }
    if (out.length >= maxIds) break;
  }
  return out;
}

/**
 * Strictly enforces anti-fabrication epistemic discipline:
 * NEVER returns 'verified_fact' unless at least one matched item in evidenceRegister
 * is explicitly independently verified (tag === 'V'; NEVER 'F' or non-'V' user_verified)
 * AND allowVerifiedUpgrade is true.
 */
function resolveEpistemicClass(
  evidenceRegister: EvidenceRegisterItem[],
  matchedIds: string[],
  fallbackNonVerified: Exclude<EpistemicFourClassV5, 'verified_fact'>,
  allowVerifiedUpgrade = true
): EpistemicFourClassV5 {
  if (matchedIds.length === 0) {
    return fallbackNonVerified;
  }
  const byId = new Map(evidenceRegister.map((ev) => [ev.id, ev]));
  const items = matchedIds.map((id) => byId.get(id)).filter((x): x is EvidenceRegisterItem => Boolean(x));
  if (allowVerifiedUpgrade && items.some(isVerifiedEvidenceItem)) {
    return 'verified_fact';
  }
  if (items.some((ev) => ev.tag === 'S' || ev.tag === 'F')) {
    return fallbackNonVerified === 'investment_opinion' ? 'investment_opinion' : 'estimate';
  }
  return fallbackNonVerified;
}

function computeEpistemicBreakdown(
  evidenceRegister: EvidenceRegisterItem[],
  compiledModel?: CompiledFinancialModelBundleV4
): ResearchDepthBriefV5['epistemicBreakdown'] {
  let verifiedFacts = 0;
  let estimates = 0;
  let assumptions = 0;
  let opinions = 0;
  let unknowns = 0;

  for (const ev of evidenceRegister) {
    if (ev.tag === 'V') {
      verifiedFacts += 1;
    } else if (ev.tag === 'S' || ev.tag === 'F') {
      estimates += 1;
    } else if (ev.tag === 'A' || ev.tag === 'H') {
      assumptions += 1;
    } else if (ev.tag === 'I') {
      opinions += 1;
    } else if (ev.tag === 'U') {
      unknowns += 1;
    }
  }

  if (compiledModel) {
    const modelUnknowns =
      typeof compiledModel.unknownVariablesCount === 'number'
        ? compiledModel.unknownVariablesCount
        : compiledModel.unknownVariables.length;
    unknowns += modelUnknowns;
    assumptions +=
      (compiledModel.userProvidedVariablesCount ?? 0) +
      (compiledModel.explicitScenarioVariablesCount ?? 0);
  }

  return {
    verifiedFacts,
    estimates,
    assumptions,
    opinions,
    unknowns,
  };
}

function fmtMoney(fp: FundParameters, amount: number): string {
  return `${fp.currencySymbol}${amount.toLocaleString('en-US')} ${fp.unitLabel}`;
}

/* -------------------------------------------------------------------------- */
/* Vertical & Sub-Vertical Domain Blueprints (Zero Hardcoded Factual TAMs!)   */
/* -------------------------------------------------------------------------- */

interface VerticalBlueprintV5 {
  highCaptureLayerShort: string;
  lowTrapLayerShort: string;
  structuralCatch: string;
  recommendedFirstMoveSuffix: string;
  whyNowTemplates: Array<{
    label: string;
    detail: string;
    evidencePattern: RegExp;
    defaultClass: Exclude<EpistemicFourClassV5, 'verified_fact'>;
    allowVerified: boolean;
  }>;
  valueChainLayers: Array<{
    layer: string;
    role: string;
    typicalMarginStructure: string;
    evidencePattern: RegExp;
    defaultMarginTag: Exclude<EpistemicFourClassV5, 'verified_fact'>;
    incumbentControl: ValueChainLayerV5['incumbentControl'];
    ventureCapturePotential: ValueChainLayerV5['ventureCapturePotential'];
    structuralInsight: string;
  }>;
  nonObviousTemplates: Array<{
    id: string;
    headline: string;
    conventionalWisdom: string;
    nonObviousReality: string;
    implicationForSelection: string;
    evidencePattern: RegExp;
    defaultClass: Exclude<EpistemicFourClassV5, 'verified_fact'>;
    allowVerified: boolean;
  }>;
  buyerProfile: string;
  purchaseCadenceAndRepeatLever: string;
  pricingWallSpecific: string;
  channelEconomicsSpecific: string;
  policyBarrierVsBrandMoat: string;
  strategicBuyerClasses: string[];
  exitMultipleBenchmarks: string;
}

function buildVerticalBlueprint(params: {
  industry: string;
  subSector: string;
  geography: string;
  vertical: IndustryVerticalV4;
  geo: GeoContextV5;
  evidenceRegister: EvidenceRegisterItem[];
  researchPlan?: DynamicResearchPlanV4;
}): VerticalBlueprintV5 {
  const { industry, subSector, geography, vertical, geo, evidenceRegister, researchPlan } = params;
  const combinedText = `${industry} ${subSector}`.toLowerCase();
  const isToysSubdomain = vertical === 'consumer_cpg' && /\btoys?\b/.test(combinedText);
  const isIndiaToysReferenceEvidence =
    isToysSubdomain &&
    geo.region === 'india' &&
    evidenceRegister.some((e) => /\b(bis|qco|imarc|skillmatics|smartivity)\b/i.test(`${e.claim} ${e.source}`));
  const isHealthcareRcmSubdomain =
    (vertical === 'tech_software' || vertical === 'healthcare_bio') &&
    /\b(rcm|revenue\s+cycle|medical\s+billing|claims?|prior\s+auth|payer|coding|denial|ehr|emr|healthcare)\b/.test(combinedText);
  const isRoboticsRetrofitSubdomain =
    (vertical === 'deep_tech_hardware' || vertical === 'climate_industrial') &&
    /\b(robot|retrofit|automation|factory|warehouse|cnc|actuator|cobots?|manipulator)\b/.test(combinedText);

  const regBodies = researchPlan?.regulatoryMap?.governingBodies?.slice(0, 4).join(', ');

  /* ---- 1. Pet Nutrition ---- */
  if (vertical === 'pet_nutrition') {
    return {
      highCaptureLayerShort: 'vet-backed formulation IP & subscription replenishment',
      lowTrapLayerShort: 'toll-extrusion contract manufacturing & generic pet-accessory reselling',
      structuralCatch:
        geo.region === 'india'
          ? 'Palatability trial friction, heavy-parcel/cold-chain shipping drag, and entrenched multinational retail lock-in (global kibble leaders + specialty distributors) trap D2C pet brands in coupon-funded acquisition unless organic subscription replenishment clears 3x+ LTV:CAC.'
          : `Heavy physical shipping weight, perishable spoilage/RTV drag, and entrenched multinational pet-food incumbents force early-stage ${industry} brands into high paid-trial CAC traps unless habitual full-price replenishment compounds organically.`,
      recommendedFirstMoveSuffix:
        'Audit 12-month full-price cohort replenishment (separating couponed trial boxes from organic reorders), landed formulation gross margin net of cold-chain/weight freight, and veterinary channel sell-through before committing capital.',
      whyNowTemplates: [
        {
          label: 'Urban Pet Humanization & Preventive Spend Shift',
          detail: `Urban households in ${geography} increasingly shift from table scraps and commodity kibble toward preventive digestive, skin, and longevity nutrition — expanding addressable wallet share if price-per-feeding clears local income walls.`,
          evidencePattern: /\b(pet|urban|preventive|humaniz|growth|cagr|market)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Veterinary & Diagnostic Wedge Convergence',
          detail: 'Pairing clinical vet recommendations, telehealth, or diagnostic guidance with proprietary nutrition SKUs lowers trust barriers and creates a structured repeat trigger that standalone D2C snack brands lack.',
          evidencePattern: /\b(vet|veterinary|clinic|telehealth|diagnos|prescription)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          label: 'Formalization of Food-Safety & Labelling Oversight',
          detail: `${regBodies ? `Oversight across ${regBodies}` : 'Tightening pet-food labelling and batch-safety standards'} squeezes informal home-kitchen operators from modern channels while raising quality-assurance expectations for emerging brands.`,
          evidencePattern: /\b(fssai|bis|fda|aafco|dahd|regulation|safety|standard)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'Quick-Commerce & Subscription Replenishment Rails',
          detail: 'Habitual monthly consumption makes pet food structurally better suited to replenishment subscriptions than discretionary consumer categories — provided brands migrate trial buyers off high-take-rate marketplaces into owned channels.',
          evidencePattern: /\b(subscription|repeat|quick\s+commerce|retention|replenish|cohort)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Raw Protein / Micronutrient Suppliers & Toll Co-Manufacturers',
          role: 'Animal/plant protein procurement, extrusion, retort pouching, or freeze-drying production',
          typicalMarginStructure: 'Low-to-mid teens operating margin ceiling driven by commodity protein volatility and capacity utilization (structural assumption; verify against peer filings)',
          evidencePattern: /\b(co-?man|manufactur|extrusion|protein|ingredient|supplier)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Pure contract manufacturing is capital-intensive and price-taking; value leaks downstream to owners of clinical trust, formulation IP, and recurring household demand.',
        },
        {
          layer: 'Proprietary Formulation IP & Preventive Nutrition Brands',
          role: 'Veterinary nutritionist formulation, palatability R&D, brand trust, and lifecycle diet architecture',
          typicalMarginStructure: 'Highest category gross-margin pool in dry/supplement formats; materially lower in fresh/chilled meat recipes due to raw-input and cold-chain cost (structural assumption — verify SKU P&L)',
          evidencePattern: /\b(gross\s+margin|formulation|brand|supplement|fresh|kibble)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'high',
          ventureCapturePotential: 'high',
          structuralInsight: 'Venture-scale value accrues ONLY when a brand owns repeatable dietary trust across life stages (puppy → adult → senior/functional) with low organic churn.',
        },
        {
          layer: 'Veterinary Clinics & Clinical Prescriber Channel',
          role: 'Therapeutic diet recommendation, preventive checkups, and trust-anchored trial initiation',
          typicalMarginStructure: 'Meaningful trade/clinic margin split with strong influence over chronic condition switching (structural assumption; requires vet interviews)',
          evidencePattern: /\b(vet|clinic|doctor|prescrib|therapeutic)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Owning or deeply integrating with vet clinics creates a high-trust, lower-CAC acquisition funnel, though physical clinic roll-outs carry real-estate and clinician-retention drag.',
        },
        {
          layer: 'Horizontal Marketplaces & Quick-Commerce Dark Stores',
          role: 'On-demand replenishment, trial discovery, and urban metro convenience delivery',
          typicalMarginStructure: 'High platform take-rate (commission + performance ad wallets + dark-store expiry/RTV chargebacks) compressing brand contribution (structural estimate)',
          evidencePattern: /\b(quick\s+commerce|blinkit|zepto|amazon|marketplace|take[- ]?rate|commission)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Heavy bags and perishable expiry penalties make marketplace-only scaling margin-destructive unless brands capture direct repeat orders on owned subscription rails.',
        },
        {
          layer: 'Specialty Pet Retail & General Trade Distributors',
          role: 'Neighborhood pet shops, breeder networks, and regional wholesale distribution',
          typicalMarginStructure: 'Multi-tier distributor + retailer margin stack plus extended credit receivables (structural assumption)',
          evidencePattern: /\b(retail|distributor|offline|store|trade|credit)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Incumbent multinational pet-food giants dominate physical shelf rebates and breeder incentives; challengers need pull demand before absorbing offline working capital.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_pet_01',
          headline: 'Fresh/Human-Grade Positioning Often Erodes Venture Margin Quality',
          conventionalWisdom: 'Premium fresh or gently cooked pet meals command higher AOV and therefore superior venture unit economics.',
          nonObviousReality: 'Fresh recipes carry materially lower landed gross margin than functional supplements or dehydrated/extruded diets while adding cold-chain freight, spoilage, and return-to-vendor (RTV) leakage.',
          implicationForSelection: 'Demand audited landed contribution margin after cold-chain shipping and expiry write-offs; favor high-GM functional supplements, dehydrated formats, or hybrid subscription baskets.',
          evidencePattern: /\b(fresh|cold[- ]?chain|spoilage|gross\s+margin|supplement|kibble)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_pet_02',
          headline: 'Pet Palatability Creates Hidden Dual-Buyer CAC Friction',
          conventionalWisdom: 'Once a pet parent believes a clean-label pitch, subscription retention is automatic.',
          nonObviousReality: 'The human pays while the pet vetoes: palatability rejection or mild digestive transition upset causes silent Month-2 churn that bloats effective CAC on paid social funnels.',
          implicationForSelection: 'Reject headline trial growth; underwrite strictly on Month-3 and Month-12 full-price cohort retention and trial-to-subscriber conversion rates.',
          evidencePattern: /\b(repeat|retention|churn|cohort|cac|trial)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_pet_03',
          headline: 'Regulatory Safety Rules Filter Hobbyists, Not Multinational Incumbents',
          conventionalWisdom: 'Meeting food-safety and nutritional standards creates a durable regulatory moat for early movers.',
          nonObviousReality: 'Compliance raises fixed lab-testing overhead that knocks out informal kitchens, but global incumbents already amortize compliance across massive volumes and vet distribution.',
          implicationForSelection: 'Treat regulatory compliance as table stakes; underwrite compounding assets such as clinical efficacy data, vet-clinic distribution lock-in, and high organic reorder share.',
          evidencePattern: /\b(fssai|bis|fda|aafco|compliance|regulation|incumbent)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_pet_04',
          headline: 'Heavy-Parcel Shipping & Platform Ad Wallets Invert Headline AOV',
          conventionalWisdom: 'Larger bulk food bags automatically yield healthier order profitability.',
          nonObviousReality: 'Volumetric weight surcharges on large dry-food bags combined with marketplace ad wallets can turn low-margin bulk orders contribution-negative unless paired with high-margin toppers/supplements.',
          implicationForSelection: 'Audit SKU-mix contribution (base food vs functional add-ons) and verify >= 35% owned/organic share before assuming profitable scale.',
          evidencePattern: /\b(shipping|logistics|fulfilment|aov|quick\s+commerce|marketplace|margin)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Split buyer-user dynamic: urban pet caregivers hold the wallet (driven by preventive health guilt, ingredient transparency, and vet trust), while the pet controls repeat via palatability and digestive tolerance.',
      purchaseCadenceAndRepeatLever:
        'Natural monthly consumption cadence (structurally superior to discretionary durables); the strongest repeat lever is transitioning trial buyers into auto-replenishment diets paired with high-margin daily functional chews/supplements and vet check-ins.',
      pricingWallSpecific: `${geo.pricingWallSummary} Specifically in ${industry}, price-per-feeding against home-cooked food and mass extruded kibble sets a strict ceiling on sustained daily-diet adoption outside top-decile households (exact WTP unverified without primary survey).`,
      channelEconomicsSpecific: `${geo.distributionDynamics} In pet nutrition, bulky parcel weight and cold-chain/expiry RTV make owned subscriptions and vet-clinic channels far more margin-accretive than marketplace-only volume.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Rules under ${regBodies}` : 'Pet-food safety and guaranteed-analysis standards'} eliminate uncertified grey-market sellers, yet act as an operating cost rather than a permanent moat against multinational incumbents — real defensibility requires clinical trust, proprietary palatability/formulation data, and organic subscription lock-in.`,
      strategicBuyerClasses: [
        'Global FMCG & Pet-Care Conglomerates (multinational pet nutrition & confectionery/CPG majors expanding premium specialty portfolios)',
        'Domestic Scaled Consumer & Pet-Retail Consolidators (omnichannel pet chains seeking high-margin owned nutrition brands)',
        'Animal Health, Veterinary Pharma & Diagnostic Groups (integrating therapeutic diets with clinical care)',
        'Consumer Growth Equity & Roll-Up Funds (targeting profitable ₹200+ cr / $30M+ high-repeat consumable platforms)',
      ],
      exitMultipleBenchmarks:
        'Consumer pet-nutrition strategics typically underwrite scaled profitable brands on EV/Net Revenue or EV/EBITDA bands materially above low-repeat D2C categories ONLY when audited gross margins, organic repeat cohorts, and multi-channel profitability are proven; exact domestic exit multiples remain sparse and illustrative until verified against transaction filings.',
    };
  }

  /* ---- 2. Jewellery & Luxury ---- */
  if (vertical === 'jewellery_luxury') {
    return {
      highCaptureLayerShort: 'design-led studded/LGD brand equity & trust-anchored omnichannel retail',
      lowTrapLayerShort: 'plain bullion/gold-coin arbitrage & unbranded wholesale cutting',
      structuralCatch:
        'Plain-gold pass-through value inflates headline GMV while concealing thin making-charge gross margins — forcing jewellery startups into a physical-store CapEx, inventory working-capital, and high-CAC trust trap unless studded/LGD design margins and exchange retention carry the P&L.',
      recommendedFirstMoveSuffix:
        'Deconstruct net revenue vs pass-through metal value, verify studded/LGD making-charge gross margin net of buyback reserves, and audit store-level inventory turns + gold-metal-loan financing terms before term-sheet pricing.',
      whyNowTemplates: [
        {
          label: 'Mandatory Hallmarking & Formalization Tailwind',
          detail: `${regBodies ? `Compliance enforcement under ${regBodies}` : 'Mandatory purity hallmarking and disclosure rules'} accelerates consumer migration from unorganized family jewellers toward certified, transparent brands.`,
          evidencePattern: /\b(bis|hallmark|huid|ftc|igi|gia|formal|purity)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Self-Purchase Lightweight Daily-Wear Shift',
          detail: `Rising independent discretionary income among urban working consumers in ${geography} shifts demand from occasional bridal bullion toward modern, lightweight daily-wear and gifting jewellery.`,
          evidencePattern: /\b(daily|lightweight|self[- ]?purchase|women|gifting|urban)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Lab-Grown Diamond (LGD) Cost-Curve Reset',
          detail: 'Falling CVD/HPHT wholesale stone input costs unlock accessible price points and higher initial gross margins for design-led challengers — while creating resale-value skepticism that requires transparent buyback engineering.',
          evidencePattern: /\b(lab[- ]?grown|lgd|cvd|hpht|diamond|stone)\b/i,
          defaultClass: 'estimate',
          allowVerified: false,
        },
        {
          label: 'Omnichannel Try-At-Home & Asset-Light Store Formats',
          detail: 'Compact experience boutiques paired with digital discovery lower initial retail footprint CapEx compared to legacy flagship showrooms, though physical trust touchpoints remain essential above mid-ticket price walls.',
          evidencePattern: /\b(omnichannel|store|try[- ]?at[- ]?home|boutique|retail)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Bullion Banks, Rough Supply & Wholesale LGD Growers',
          role: 'Precious metal leasing/supply and commoditized CVD/HPHT diamond growing & cutting',
          typicalMarginStructure: 'Commodity spread / declining wholesale per-carat margins for LGD growers as capacity expands (structural assumption — verify supplier pricing)',
          evidencePattern: /\b(bullion|grower|wholesale|metal|cutting|carat)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Upstream LGD growing suffers rapid price deflation and overcapacity; pure bullion trading offers near-zero defensible venture margin.',
        },
        {
          layer: 'CAD/CAM Contract Manufacturing & Hallmarking Workshops',
          role: 'Casting, stone setting, polishing, and statutory hallmarking/certification',
          typicalMarginStructure: 'Fixed job-work / making-charge spread vulnerable to artisan labor inflation (structural assumption)',
          evidencePattern: /\b(casting|making|workshop|artisan|hallmark)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Contract manufacturing alone lacks consumer pricing power; value accrues to brands controlling proprietary design velocity and inventory turn.',
        },
        {
          layer: 'Design-Led Brand IP & Merchandising Architecture',
          role: 'Distinctive everyday/gifting design language, purity trust brand, and studded/LGD assortment mix',
          typicalMarginStructure: 'Studded & LGD design layers generate materially wider gross margin than plain gold, funding store opex and brand CAC (structural assumption; verify product-mix split)',
          evidencePattern: /\b(design|studded|brand|gross\s+margin|making\s+charge|mix)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'high',
          ventureCapturePotential: 'high',
          structuralInsight: 'Profitability hinges on studded/design-led share of revenue rather than top-line bullion GMV — plain gold dilutes margins and ties up working capital.',
        },
        {
          layer: 'Omnichannel Experience Stores & Try-At-Home Distribution',
          role: 'High-trust physical conversion, sizing/styling consultation, and lifetime exchange servicing',
          typicalMarginStructure: 'Store-level EBITDA depends tightly on sales per sq ft, inventory turns, and gold-metal-loan hedging cost (structural assumption)',
          evidencePattern: /\b(store|omnichannel|retail|inventory|working\s+capital|payback)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Pure online conversion hits a trust ceiling on high-ticket fine jewellery; disciplined capital-efficient store cohorts separate compounders from cash-burning showrooms.',
        },
        {
          layer: 'Horizontal Marketplaces & Imitation Aggregators',
          role: 'Mass low-ticket gifting discovery and fashion jewellery listing',
          typicalMarginStructure: 'Commission + high insured return/RTO risk compressing net realization (structural assumption)',
          evidencePattern: /\b(marketplace|commission|return|rto|courier)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'High-value fine jewellery suffers trust erosion and insured-transit friction on generic marketplaces; owned web + stores protect brand equity and buyer data.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_jew_01',
          headline: 'Top-Line Revenue Is Misleading Without Metal-vs-Making Decomposition',
          conventionalWisdom: 'Fast-growing fine jewellery revenue automatically proves strong consumer brand demand.',
          nonObviousReality: 'Gold price appreciation and plain-gold bullion sales can inflate nominal revenue while true value-added making-charge and studded gross profit barely cover store rent and CAC.',
          implicationForSelection: 'Underwrite on gross-profit dollars/rupees and studded mix %, never headline metal-inflated GMV; strip out gold-price tailwinds from historical growth.',
          evidencePattern: /\b(gold|bullion|gross\s+margin|studded|revenue|making)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_jew_02',
          headline: 'LGD Gross Margins Carry a Latent Buyback & Price-Deflation Liability',
          conventionalWisdom: 'Lab-grown diamonds deliver software-like gross margins with zero downside.',
          nonObviousReality: 'Wholesale LGD prices have compressed structurally; offering aggressive lifetime buyback/exchange guarantees without balance-sheet reserves creates hidden future margin liability and resale skepticism.',
          implicationForSelection: 'Inspect exact buyback/exchange accounting liabilities, wholesale stone sourcing exposure, and repeat buyer trust beyond first-time novelty gifting.',
          evidencePattern: /\b(lab[- ]?grown|lgd|buyback|exchange|liability|diamond)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_jew_03',
          headline: 'Mandatory Hallmarking Benefits National Incumbents First',
          conventionalWisdom: 'Purity regulations level the playing field for digital-first jewellery startups.',
          nonObviousReality: 'Mandatory hallmarking formalizes demand away from local unorganized stores, yet legacy national chains capture the largest immediate trust share due to store density and cheaper gold-metal-loan credit lines.',
          implicationForSelection: 'Back challengers with clear design whitespace (lightweight daily wear, modern gifting, distinct brand identity) rather than competing head-on in traditional bridal gold.',
          evidencePattern: /\b(bis|hallmark|huid|incumbent|chain|formal)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_jew_04',
          headline: 'Inventory Financing & Store Payback Dictate Venture Scalability More Than Digital Ads',
          conventionalWisdom: 'Jewellery is a digital D2C brand-building play driven primarily by performance marketing.',
          nonObviousReality: 'Above modest ticket sizes, buyers demand physical inspection — making inventory turns, gold-metal-loan access, insured logistics, and store-level payback the true bottlenecks to capital-efficient scaling.',
          implicationForSelection: 'Require store-cohort payback schedules, inventory-turn ratios, and fresh-cash vs exchange-credit revenue splits in diligence.',
          evidencePattern: /\b(inventory|store|working\s+capital|cac|omnichannel|loan)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Bifurcated buyer base: urban self-purchasing women buying lightweight design-led daily wear (speed, aesthetics, transparent certification) versus family/occasion buyers prioritizing purity trust, physical inspection, and lifetime exchange.',
      purchaseCadenceAndRepeatLever:
        'Lower annual order frequency than consumables; repeat is architected via gifting calendar touchpoints, lightweight stackable collections, piercing/styling services, and transparent upgrade/exchange ladders (separate fresh cash inflow from exchange credit).',
      pricingWallSpecific: `${geo.pricingWallSummary} In fine jewellery, online-only impulse conversion hits a sharp trust wall at mid-to-high ticket prices, requiring physical try-on or try-at-home reassurance.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Insured courier logistics, IGI/GIA certification fees, and store inventory working capital dominate channel economics; owned omnichannel stores retain buyer relationship and exchange equity.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Standards under ${regBodies}` : 'Mandatory hallmarking, LGD disclosure, and AML/KYC thresholds'} formalize the industry floor while favoring well-financed national chains; durable moat comes only from recognizable design IP, high-trust brand equity, and superior inventory-turn merchandising.`,
      strategicBuyerClasses: [
        'National Jewellery & Luxury Retail Conglomerates (acquiring modern daily-wear / omnichannel digital wedges)',
        'Global Luxury & Accessible-Luxury Houses (expanding regional design-led fine/demi-fine portfolios)',
        'Vertically Integrated Diamond/Bullion Groups Moving Downstream into Branded Retail',
        'Consumer Growth PE & Omnichannel Retail Roll-Up Platforms',
      ],
      exitMultipleBenchmarks:
        'Public and M&A valuations in jewellery bifurcate sharply between low-multiple bullion/retailers (priced on EV/EBITDA and ROCE) and higher-multiple branded omnichannel studded leaders; exact domestic multiples require verified transaction comps and ROCE/inventory-turn benchmarking.',
    };
  }

  /* ---- 3. Healthcare / Bio (including Healthcare RCM) ---- */
  if (vertical === 'healthcare_bio' || isHealthcareRcmSubdomain) {
    const rcmFocus = isHealthcareRcmSubdomain;
    return {
      highCaptureLayerShort: rcmFocus
        ? 'EHR-embedded autonomous claims/coding workflow & proprietary payer-rules intelligence'
        : 'clinically validated regulated IP, proprietary diagnostic/workflow platforms & reimbursed recurring utilization',
      lowTrapLayerShort: rcmFocus
        ? 'manual medical-billing BPO labor & unintegrated point-solution RPA wrappers'
        : 'unreimbursed consumer wellness apps & manual clinical-services staffing',
      structuralCatch: rcmFocus
        ? 'Payer/EHR integration lock-in and 9–18 month health-system procurement cycles trap Healthcare RCM startups in "pilot purgatory" — while human-in-the-loop coding QA and contingent % of collections drag gross margins toward tech-enabled BPO services multiples rather than pure SaaS.'
        : 'Multi-year clinical/regulatory clearance timelines, entrenched EHR/hospital procurement committees, and reimbursement-coding bottlenecks create severe working-capital and time-to-revenue traps unless clinical ROI is undeniable and switching costs compound.',
      recommendedFirstMoveSuffix: rcmFocus
        ? 'Verify true net software gross margin (stripping out human medical-coding/exception-handling labor and LLM inference COGS), audited EHR integration turnaround time, and pilot-to-paid health-system conversion cohorts.'
        : 'Verify regulatory clearance pathway & reimbursement CPT/payer status, audited gross margin net of clinical/lab labor, and hospital procurement cycle duration from pilot to production renewal.',
      whyNowTemplates: [
        {
          label: rcmFocus ? 'Escalating Payer Denials & Provider Margin Squeeze' : 'Hospital Margin Pressure & Clinical Throughput Bottlenecks',
          detail: rcmFocus
            ? `Rising prior-authorization friction, payer denial rates, and certified medical-coder shortages in ${geography} turn revenue-cycle automation from a nice-to-have IT tool into an urgent CFO cash-flow priority.`
            : `Provider labor shortages and rising operating costs in ${geography} force hospitals and diagnostic networks to adopt validated automation and clinical platforms that measurably improve throughput or reimbursement realization.`,
          evidencePattern: /\b(denial|prior\s+auth|rcm|billing|margin|shortage|hospital|provider|throughput)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: rcmFocus ? 'Multimodal Clinical Document Parsing Breakthroughs' : 'Regulatory & Digital Health Interoperability Rails',
          detail: rcmFocus
            ? 'Modern multimodal AI can parse unstructured clinical notes, operative charts, and payer policy PDFs against ICD/CPT rules at orders-of-magnitude higher speed than legacy rules-based RPA — provided hallucination and audit-trail controls pass compliance.'
            : `${regBodies ? `Evolving frameworks across ${regBodies}` : 'Digital health interoperability standards and clinical AI regulatory pathways'} open structured deployment rails while raising the bar on auditability and PHI governance.`,
          evidencePattern: /\b(ai|llm|fhir|hl7|abdm|ehr|interoperab|fda|hipaa|cms|cdsco)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'Shift From Fee-for-Service Labor to Outcome-Tied Automation',
          detail: rcmFocus
            ? 'Health systems are actively replacing opaque percentage-of-collections BPO contracts with auditable software workflows that prove first-pass clean-claim uplift and faster Days in A/R.'
            : 'Payers and health systems increasingly scrutinize clinical and economic ROI per episode, rewarding platforms with measurable outcome improvement over generic administrative tooling.',
          evidencePattern: /\b(outcome|roi|claim|reimbursement|clean[- ]?claim|bpo|collection)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          label: 'Incumbent Clearinghouse & Legacy Vendor Technical Debt',
          detail: rcmFocus
            ? 'Legacy clearinghouses and RCM outsourcers rely on brittle EDI rules and offshore headcount, creating an opening for AI-native challengers that integrate cleanly into Epic/Cerner/Athena workflows.'
            : 'Fragmented legacy clinical software and analog diagnostic workflows create high switching friction once a modern platform embeds inside daily physician or lab operations.',
          evidencePattern: /\b(clearinghouse|epic|cerner|legacy|incumbent|ehr|workflow)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: rcmFocus ? 'Core EHR Systems & National Claims Clearinghouses' : 'Core EHR / Clinical Infrastructure & Payer Rails',
          role: rcmFocus
            ? 'System-of-record clinical charting, EDI claim routing, and proprietary API/marketplace gatekeeping'
            : 'Hospital clinical data backbone, reimbursement adjudication rails, and regulated distribution access',
          typicalMarginStructure: 'Entrenched high software/network toll-booth margins with strong pricing power over ecosystem API access (structural assumption)',
          evidencePattern: /\b(ehr|emr|epic|clearinghouse|payer|infrastructure)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'EHR incumbents control workflow entry and integration fees; startups that build redundant features get bundled out, whereas deep cross-payer intelligence layers can build durable leverage.',
        },
        {
          layer: rcmFocus ? 'Autonomous Clinical Coding, Denial & Prior-Auth Intelligence Layer' : 'Validated Clinical / Diagnostic IP & Workflow Automation Platform',
          role: rcmFocus
            ? 'End-to-end chart-to-claim coding, automated prior-auth submission, payer-policy tracking, and denial appeal orchestration'
            : 'Regulated diagnostic assays, SaMD/clinical decision intelligence, and embedded provider workflow execution',
          typicalMarginStructure: 'High software/assay gross margin potential ONLY if human-in-the-loop QA labor and inference/reagent COGS stay tightly bounded (structural assumption — verify audited COGS)',
          evidencePattern: /\b(gross\s+margin|coding|prior\s+auth|denial|assay|clinical|automation)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'high',
          structuralInsight: 'Highest venture capture pool when the platform owns closed-loop payer-outcome data (every approved/denied claim trains a compounding rules engine) with auditable ROI.',
        },
        {
          layer: rcmFocus ? 'Tech-Enabled RCM BPO & Offshore Coding Outsourcing' : 'Contract Clinical / Lab Operations & Field Implementation Services',
          role: rcmFocus
            ? 'Manual exception handling, call-center payer follow-up, and human medical-coding labor pools'
            : 'Manual sample collection, bespoke hospital IT implementation, and linear headcount-bound clinical servicing',
          typicalMarginStructure: 'Services-compressed gross margins scaling linearly with headcount and wage inflation (structural assumption)',
          evidencePattern: /\b(bpo|outsourc|manual|labor|services|staffing|headcount)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Many "AI RCM" startups secretly run hidden human-coding teams behind an AI pitch; public/strategic buyers immediately re-rate services-heavy P&Ls down to low BPO multiples.',
        },
        {
          layer: 'Hospital Systems, Specialty Provider Groups & Diagnostic Chains',
          role: 'End enterprise buyers balancing clinical quality, cash collection velocity, and IT/compliance risk',
          typicalMarginStructure: 'Operating-margin constrained buyers highly sensitive to measurable cash-flow payback and zero workflow disruption (structural assumption)',
          evidencePattern: /\b(hospital|clinic|provider|health\s+system|cfo|procurement)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Provider committees impose long security/BAA reviews and multi-stakeholder approvals; winning mid-market specialty groups first often accelerates proof before enterprise IDNs.',
        },
        {
          layer: 'Commercial Payers, TPAs & Government Reimbursement Programs',
          role: 'Adjudication rule-setters (CMS/commercial plans/TPAs) governing medical necessity and payout timing',
          typicalMarginStructure: 'Strict medical-loss-ratio and policy controls creating an adversarial arms race with provider-side tools (structural assumption)',
          evidencePattern: /\b(cms|payer|insur|tpa|medicare|reimbursement|policy)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Payers deploy their own AI denial engines, turning RCM into a continuous bilateral arms race where static rules decay rapidly without continuous learning loops.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_hc_01',
          headline: rcmFocus ? 'The "AI-Washed BPO" Gross-Margin Trap' : 'Pilot Purgatory & Hidden Clinical-Services Margin Drag',
          conventionalWisdom: rcmFocus
            ? 'Vertical AI RCM startups earn pure SaaS gross margins immediately by automating medical coding and billing.'
            : 'Strong clinical pilot accuracy automatically converts into scalable hospital SaaS/assay margins.',
          nonObviousReality: rcmFocus
            ? 'Complex specialty edge cases, payer phone follow-ups, and QA sign-off frequently force startups to employ large hidden human-in-the-loop coding teams — compressing real gross margins toward BPO services levels.'
            : 'Custom EHR integrations, clinician onboarding, and manual exception QA routinely turn nominal software deals into unscalable services contracts that stall at 1–2 pilot departments.',
          implicationForSelection: 'Audit fully loaded gross margin including human QA/coding/implementation labor and LLM inference; back only architectures with proven straight-through automation rates rising over time.',
          evidencePattern: /\b(gross\s+margin|bpo|manual|pilot|integration|cogs|labor)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_hc_02',
          headline: 'EHR Integration Queue & BAA Procurement Are the True Sales Bottleneck',
          conventionalWisdom: 'Demonstrating clear ROI to a hospital CFO guarantees rapid 60-day enterprise rollout.',
          nonObviousReality: 'Even with CFO sponsorship, InfoSec/HIPAA BAA audits, Epic/Cerner integration queues, and compliance sign-offs stretch deployment to 6–18 months, stranding early-stage burn.',
          implicationForSelection: 'Prioritize teams with pre-built certified EHR/clearinghouse connectors, clean wedge entry via mid-market specialty groups/MSOs, and verified days-to-go-live metrics.',
          evidencePattern: /\b(ehr|epic|cerner|hipaa|baa|procurement|sales\s+cycle|integration)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_hc_03',
          headline: 'Compliance & Regulatory Clearance Are Entry Gates, Not Standalone Moats Against EHR Bundling',
          conventionalWisdom: 'HIPAA/HITRUST certification or initial clearance shields a healthcare startup from competition.',
          nonObviousReality: 'Security certifications are mandatory procurement table stakes, and EHR incumbents routinely bundle "good-enough" native modules — durable defense comes from cross-payer denial data moats, clinical outcome proof, or regulated IP.',
          implicationForSelection: 'Test every candidate against the "what if the core EHR ships this module natively in 18 months?" question; require cross-EHR/cross-payer data advantages.',
          evidencePattern: /\b(hipaa|hitrust|fda|cms|cdsco|compliance|ehr|incumbent|moat)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_hc_04',
          headline: rcmFocus ? 'Contingent % of Collections Pricing Misaligns Valuation & Cash Collection' : 'List Price Diverges Sharply From Net Reimbursed Realization',
          conventionalWisdom: rcmFocus
            ? 'Charging a percentage of recovered claims makes enterprise sales frictionless and maximizes upside.'
            : 'Published reimbursement or hospital list prices reflect realizable startup unit revenue.',
          nonObviousReality: rcmFocus
            ? 'Pure contingency fees suffer attribution disputes with hospital billing teams, lumpy cash collection, and BPO valuation multiples unless converted into recurring platform/per-claim SaaS contracts.'
            : 'Payer denials, hospital GPO discounts, and 90–150 day reimbursement DSO compress realized unit economics and create acute working-capital strain.',
          implicationForSelection: 'Verify contracted pricing structure (recurring platform/per-claim vs disputed contingency), Days Sales Outstanding (DSO), and net realized revenue per unit.',
          evidencePattern: /\b(pricing|reimbursement|dso|collection|denial|net\s+revenue|contract)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile: rcmFocus
        ? 'Multi-stakeholder enterprise healthcare committee: Hospital CFO / VP of Revenue Cycle champions cash-flow ROI, CIO/CISO gates EHR integration & HIPAA BAA security, and compliance/coding directors hold operational veto power.'
        : 'Split clinical-economic committee: Medical Directors/Clinicians validate clinical efficacy and workflow fit, Hospital Procurement/CFO enforce budget ROI, and Payers/Regulators control reimbursement.',
      purchaseCadenceAndRepeatLever: rcmFocus
        ? 'High-frequency daily claim/encounter volume creates recurring utilization; multi-module land-and-expand (eligibility → prior auth → coding → denial appeals across specialties and hospital sites) drives compounding NRR once embedded in EHR workflows.'
        : 'Recurring per-test, per-episode, or multi-year enterprise platform renewals; retention compounds via EHR workflow depth, longitudinal clinical data, and switching risk.',
      pricingWallSpecific: `${geo.pricingWallSummary} Healthcare buyers reject speculative seat licenses without audited ROI proof (e.g., net collection lift, clean-claim rate gain, or clinical throughput payback within 1–2 quarters).`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Enterprise direct sales cycles carry high upfront CAC and integration cost, requiring high multi-year retention and low gross churn to clear venture payback targets.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Oversight across ${regBodies}` : 'FDA/HIPAA/CMS/CDSCO/ABDM compliance'} creates genuine entry friction against casual entrants, yet HIPAA/SOC 2 alone is merely an operating floor — durable moat comes from cleared clinical/IP dossiers, certified multi-EHR integrations, and proprietary payer-adjudication outcome loops.`,
      strategicBuyerClasses: [
        'Core EHR & Health-IT Platform Incumbents (expanding native RCM, clinical AI, and provider workflow suites)',
        'National Claims Clearinghouses & Scaled RCM Consolidators (acquiring AI automation to replace manual coding labor)',
        'Managed Care Payers, Healthcare Services Conglomerates & Diagnostic/MedTech Primes',
        'Healthcare-Focused Enterprise Software Private Equity Platforms (buy-and-build consolidators)',
      ],
      exitMultipleBenchmarks:
        'Healthcare software and RCM exit valuations bifurcate steeply between true software gross-margin platforms (high EV/ARR multiples) and human-labor-heavy tech-enabled services (modest EV/Revenue or EV/EBITDA multiples); audited gross-margin composition and net dollar retention drive exit tier.',
    };
  }

  /* ---- 4. Deep-Tech Hardware & Industrial Robotics ---- */
  if (vertical === 'deep_tech_hardware' || isRoboticsRetrofitSubdomain) {
    const roboticsFocus = isRoboticsRetrofitSubdomain;
    return {
      highCaptureLayerShort: roboticsFocus
        ? 'proprietary perception/control autonomy software & modular retrofit kits with recurring fleet revenue'
        : 'defensible core technical IP (sensing/silicon/autonomy software) with high-margin recurring platform attach',
      lowTrapLayerShort: roboticsFocus
        ? 'bespoke factory systems-integration consulting & commoditized off-the-shelf robotic arm reselling'
        : 'low-margin contract hardware assembly & custom NRE engineering services',
      structuralCatch: roboticsFocus
        ? 'The CapEx & Systems-Integration Services Margin Trap: brownfield factories require bespoke cell engineering, safety re-certification, and downtime-free commissioning — dragging hardware startups into linear field-engineering labor, heavy inventory working capital, and 12–24 month multi-site expansion cycles.'
        : 'High upfront R&D/tooling CapEx, multi-quarter industrial qualification cycles, and bespoke customer integration engineering compress blended gross margins and stretch venture capital efficiency past early-stage fund horizons.',
      recommendedFirstMoveSuffix: roboticsFocus
        ? 'Audit fully loaded cell gross margin (separating hardware BOM, third-party arms, and field-integration engineering hours), time-to-commission on a live brownfield line, and multi-site fleet repeat orders beyond Pilot #1.'
        : 'Audit landed BOM + field-commissioning gross margin, non-recurring engineering (NRE) vs repeatable product revenue share, and signed production purchase orders beyond single-site grant/pilot contracts.',
      whyNowTemplates: [
        {
          label: roboticsFocus ? 'Structural Manufacturing Labor Shortages & Wage Inflation' : 'Reshoring & Industrial Productivity Imperative',
          detail: roboticsFocus
            ? `Chronic skilled factory/warehouse labor gaps and rising wage costs in ${geography} compress payback timelines for brownfield retrofit automation on dull, dirty, and hazardous tasks.`
            : `Supply-chain reshoring and industrial productivity mandates in ${geography} increase executive willingness to adopt high-ROI hardware/autonomy upgrades.`,
          evidencePattern: /\b(labor|shortage|wage|reshor|manufactur|factory|warehouse|productivity)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: roboticsFocus ? 'Brownfield Retrofit Economics vs Rip-and-Replace CapEx' : 'Edge Compute & Perception Cost-Curve Inflection',
          detail: roboticsFocus
            ? 'Retrofitting existing CNC, packaging, or material-handling lines avoids multi-million-dollar greenfield shutdowns, turning board-level CapEx decisions into plant-level OpEx/RaaS approvals when deployment stays non-invasive.'
            : 'Cheaper edge GPUs, commodity LiDAR/cameras, and foundation vision-language-action models reduce custom sensor BOM cost and enable adaptation across unstructured industrial environments.',
          evidencePattern: /\b(retrofit|brownfield|vision|perception|sensor|edge|bom|raas)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Software-Defined Control & Simulation-to-Real Transfer',
          detail: 'Physics simulation and vision-guided control reduce brittle hard-coded PLC programming, lowering deployment hours per SKU/workcell change if standardized cleanly.',
          evidencePattern: /\b(simulat|control|software|plc|autonom|ai|vision)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          label: 'Safety & Industrial Compliance Formalization',
          detail: `${regBodies ? `Standards under ${regBodies}` : 'Collaborative robot safety and machinery standards (OSHA/ISO 10218/BIS)'} establish clear engineering benchmarks for safe human-adjacent retrofit cells — raising the bar against unproven lab prototypes.`,
          evidencePattern: /\b(osha|iso|ansi|bis|safety|certif|ul\b|ce\b|compliance)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Commoditized Mechanical Components, Actuators & Standard Arms',
          role: 'Motors, reducers, industrial arms, commodity vision sensors, and contract PCB/chassis fabrication',
          typicalMarginStructure: 'Hardware-manufacturing margin profile facing intense Asian/global OEM price competition (structural assumption)',
          evidencePattern: /\b(actuator|arm|component|bom|oem|hardware|supplier)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Reinventing commoditized robotic arms burns venture capital against global OEMs (Fanuc/ABB/KUKA/Chinese suppliers); smart startups buy commodity hardware and capture software/retrofit value.',
        },
        {
          layer: 'Proprietary Autonomy, Perception & Modular Retrofit IP Layer',
          role: 'Vision-guided control software, proprietary end-effectors/sensing modules, fleet telemetry, and zero-code task retraining',
          typicalMarginStructure: 'High software/licensing attach margin ONLY when hardware BOM is standardized and software subscriptions renew across multi-site fleets (structural assumption — verify BOM vs SaaS split)',
          evidencePattern: /\b(software|autonom|ip|patent|saas|raas|gross\s+margin|fleet)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'high',
          structuralInsight: 'True venture compounding lives in repeatable retrofit software + modular hardware IP that deploys in days rather than months and scales across dozens of plants per enterprise customer.',
        },
        {
          layer: 'Factory Systems Integrators (SIs) & Field Commissioning Services',
          role: 'Bespoke mechanical fixturing, PLC line interfacing, safety guarding, and on-site factory acceptance testing',
          typicalMarginStructure: 'Project-based low-to-mid services margins scaling linearly with senior robotics engineer headcount (structural assumption)',
          evidencePattern: /\b(integrator|commissioning|installation|services|nre|field|engineer)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'The #1 deep-tech venture killer: startups unintentionally become disguised systems integrators doing bespoke NRE for every plant, stalling gross margins and scalability.',
        },
        {
          layer: 'Fleet Maintenance, Calibration & Uptime SLA Support',
          role: 'Remote teleoperation fallback, predictive maintenance, spare-parts logistics, and warranty RMA servicing',
          typicalMarginStructure: 'Recurring maintenance margin IF uptime is high; rapidly turns margin-negative if field failure/RMA rates require truck rolls (structural assumption)',
          evidencePattern: /\b(maintenance|uptime|sla|rma|warranty|teleop|support)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Industrial plants penalize unplanned line downtime mercilessly; remote diagnostics and sub-hour swap modularity protect margin and renewal.',
        },
        {
          layer: 'Enterprise Plant Operators & Industrial OEM Channel Partners',
          role: 'Manufacturing/warehouse asset owners controlling multi-site rollout budgets and OEM retrofit channels',
          typicalMarginStructure: 'CapEx-disciplined buyers requiring crisp sub-18-month labor/throughput payback (structural assumption)',
          evidencePattern: /\b(plant|factory|warehouse|enterprise|capex|payback|oem)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Channel partnerships with established OEMs or tier-1 integrators can collapse field-sales CAC, provided the startup preserves end-customer software lock-in.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_hw_01',
          headline: 'Hardware-as-a-Service (RaaS) Shifts CapEx Onto the Startup Balance Sheet',
          conventionalWisdom: 'Offering Robotics-as-a-Service removes customer CapEx friction and creates SaaS-like recurring revenue.',
          nonObviousReality: 'Without dedicated non-dilutive equipment debt financing, RaaS forces the startup to fund hardware BOM upfront using expensive venture equity — creating a cash-burn trap as deployments accelerate.',
          implicationForSelection: 'Verify upfront hardware payment or asset-backed debt facility coverage, payback period per deployed cell, and true cash-flow breakeven per unit.',
          evidencePattern: /\b(raas|capex|working\s+capital|cash|debt|financing|payback)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_hw_02',
          headline: 'Pilot #1 Success Rarely Predicts Multi-Site Fleet Repeatability',
          conventionalWisdom: 'Landing paid pilots with Fortune 500 factories proves product-market fit and imminent fleet rollout.',
          nonObviousReality: 'Single-plant pilots often succeed only because PhD engineers hand-tune the cell on-site; every new brownfield line introduces lighting, SKU, and PLC variance that exposes hidden systems-integration bottlenecks.',
          implicationForSelection: 'Weight diligence heavily on Plant #2 → Plant #5 deployment time compression, third-party integrator installability, and NRE % of total bookings.',
          evidencePattern: /\b(pilot|fleet|repeat|deployment|integrat|site|scale)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_hw_03',
          headline: 'Safety Certification & Downtime Liability Gate Industrial Adoption More Than Peak Lab Accuracy',
          conventionalWisdom: 'Superior benchmark lab dexterity or model accuracy wins factory contracts.',
          nonObviousReality: 'Plant managers prioritize 99.5%+ uptime, deterministic recovery from jams, and full OSHA/ISO/BIS safety sign-off over flashy lab demos — one safety incident or unplanned line stop terminates the vendor.',
          implicationForSelection: 'Audit Mean Time Between Interventions (MTBI), safety certification status, and contractual uptime SLA penalties in customer contracts.',
          evidencePattern: /\b(osha|iso|bis|safety|uptime|downtime|reliability|certif)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_hw_04',
          headline: 'Patented Retrofit Interface & Operational Edge Data Beat Pure Hardware Specs',
          conventionalWisdom: 'Custom proprietary robotics hardware builds a stronger moat than software on off-the-shelf hardware.',
          nonObviousReality: 'Proprietary hardware inflates BOM/R&D CapEx and supply-chain fragility; durable moats come from patented modular retrofit interfaces, zero-downtime PLC software, and proprietary industrial edge-failure datasets.',
          implicationForSelection: 'Prefer capital-efficient architectures leveraging commodity mechanical bases while owning high-margin perception/control IP and fleet software subscriptions.',
          evidencePattern: /\b(patent|ip|moat|software|data|hardware|bom|commodit)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Operations VP / Plant Manager evaluates line uptime, labor payback, and floor safety; Corporate Manufacturing Engineering & EHS vet OSHA/ISO/BIS compliance and PLC integration; CFO approves CapEx vs RaaS financing.',
      purchaseCadenceAndRepeatLever:
        'Lumpy initial site adoption transitioning into multi-line, multi-plant fleet expansion plus annual autonomy software & maintenance subscriptions; repeat depends strictly on proving rapid payback and low engineering touch on Plant #1.',
      pricingWallSpecific: `${geo.pricingWallSummary} Industrial buyers benchmark retrofit pricing ruthlessly against loaded shift-labor replacement cost and require clear payback inside 12–24 months without halting production lines.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Direct field engineering sales carry long cycles and high commissioning costs; leveraging vetted regional systems integrators or industrial OEMs is critical to scale without linear headcount bloat.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Industrial safety & standards under ${regBodies}` : 'OSHA, ISO 10218/15066, UL/CE, and BIS machinery standards'} impose real validation cycles that deter lightweight software-only entrants, while durable moats rest on granted patents, modular retrofit IP, fleet uptime telemetry, and multi-site switching costs.`,
      strategicBuyerClasses: [
        'Global Industrial Robotics & Factory Automation OEMs (acquiring AI perception/retrofit software stacks)',
        'Industrial Machinery, PLC & Material-Handling Conglomerates (adding brownfield autonomy upgrades to installed bases)',
        'Logistics, Warehouse Automation & Supply-Chain Systems Primes',
        'Defense, Aerospace & Industrial Technology Private Equity Consolidators',
      ],
      exitMultipleBenchmarks:
        'Strategic industrial acquirers pay premium software-blended EV/Revenue multiples for repeatable fleet-software + IP platforms, while discounting services-heavy custom integrators to low single-digit EV/EBITDA or ~1x revenue bands; verify live sector M&A comps directly.',
    };
  }

  /* ---- 5. Tech Software (B2B SaaS / Vertical AI / DevTools) ---- */
  if (vertical === 'tech_software') {
    return {
      highCaptureLayerShort: 'system-of-record workflow lock-in, proprietary enterprise data loops & mission-critical infrastructure',
      lowTrapLayerShort: 'thin LLM prompt wrappers & bespoke SI/consulting implementations disguised as SaaS',
      structuralCatch:
        'Thin-wrapper commoditization, foundation-model inference COGS drag, and incumbent suite bundling crush horizontal AI/SaaS startups that lack system-of-record switching costs — while high enterprise CAC payback and SMB churn silently break software compounding.',
      recommendedFirstMoveSuffix:
        'Audit true software gross margin net of cloud + LLM inference + forward-deployed implementation labor, verify 12-month Net Revenue Retention (NRR) & gross logo churn, and pressure-test defensibility against foundation-model & incumbent-suite bundling.',
      whyNowTemplates: [
        {
          label: 'Agentic Workflow Automation Moving From Copilots to Audited Execution',
          detail: `Enterprise buyers in ${geography} are shifting software budgets away from passive seat-based dashboards toward vertical agents that execute verifiable end-to-end operational tasks with measurable labor/error ROI.`,
          evidencePattern: /\b(ai|agent|workflow|automation|saas|software|enterprise|roi)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Legacy System-of-Record Fragmentation & Integration Debt',
          detail: 'Mid-market and regulated enterprises run decades-old ERPs and siloed tools that cannot easily consume modern AI natively — creating an entry wedge for orchestration layers that reconcile messy operational data.',
          evidencePattern: /\b(erp|legacy|integration|data|silo|api|infra|cloud)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Tightening Enterprise Security, Privacy & AI Governance Mandates',
          detail: `${regBodies ? `Governance requirements across ${regBodies}` : 'SOC 2, ISO 27001, DPDP/GDPR, and AI auditability mandates'} block shadow consumer AI tools inside enterprises, opening demand for governed, role-controlled platforms.`,
          evidencePattern: /\b(soc\s*2|iso|gdpr|dpdp|cert-in|sebi|security|privacy|governance)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'Consolidation of Bloated SaaS Stacks Toward Outcome-Proven Winners',
          detail: 'CFO scrutiny eliminates point tools with weak daily engagement while concentrating expansion budgets in mission-critical platforms that replace multiple legacy vendors or manual headcount.',
          evidencePattern: /\b(cfo|consolidat|budget|retention|nrr|churn|expansion)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Cloud Hyperscalers & Foundation Model Compute Providers',
          role: 'GPU compute, base foundation models, cloud hosting, and enterprise marketplace distribution',
          typicalMarginStructure: 'Scale-driven infrastructure margins capturing substantial inference toll from unoptimized AI applications (structural assumption)',
          evidencePattern: /\b(cloud|hyperscaler|model|inference|compute|aws|azure|gcp)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Competing directly on base models requires multi-billion-dollar CapEx; application startups must stay model-agnostic and manage inference COGS ruthlessly.',
        },
        {
          layer: 'Thin Prompt Wrappers & Horizontal Point Tools',
          role: 'Shallow UI overlays over generic foundation-model APIs lacking proprietary context or workflow authority',
          typicalMarginStructure: 'High early headline margin that erodes rapidly via price wars, churn, and zero switching cost (structural assumption)',
          evidencePattern: /\b(wrapper|prompt|commodit|churn|point\s+tool|copy)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Every major foundation-model release or incumbent suite update absorbs thin wrapper features — zero durable venture capture.',
        },
        {
          layer: 'System-of-Record, Proprietary Data Plane & Audited Workflow Orchestration',
          role: 'Deep ERP/core integrations, proprietary domain feedback loops, compliance audit logs, and automated execution',
          typicalMarginStructure: 'Target SaaS-grade gross margins (net of inference & hosting) with compounding multi-year Net Revenue Retention (structural assumption — verify audited COGS)',
          evidencePattern: /\b(gross\s+margin|arr|acv|nrr|system[- ]of[- ]record|workflow|retention)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'high',
          structuralInsight: 'Primary venture profit pool: switching costs compound as the platform accumulates audited operational history, permissions, and downstream integrations.',
        },
        {
          layer: 'Systems Integrators (SIs) & Forward-Deployed Implementation Services',
          role: 'Custom enterprise connectors, data migration, change management, and bespoke workflow consulting',
          typicalMarginStructure: 'Low-to-mid services margins that dilute SaaS valuation multiples if kept permanently on the startup P&L (structural assumption)',
          evidencePattern: /\b(services|consulting|implementation|integrator|onboarding)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Forward-deployed engineering helps land initial design partners, but startups that fail to productize onboarding become low-multiple IT consultancies.',
        },
        {
          layer: 'Enterprise Procurement, Cloud Marketplaces & Reseller Channels',
          role: 'Committed cloud-spend burn-down (AWS/Azure/GCP marketplaces), security vetting, and channel distribution',
          typicalMarginStructure: 'Modest marketplace referral take-rate offset by accelerated enterprise procurement velocity (structural assumption)',
          evidencePattern: /\b(marketplace|procurement|channel|partner|reseller|cac)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Cloud marketplace commit burn-down can shorten enterprise legal/procurement friction when ACV supports enterprise field motion.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_sw_01',
          headline: 'Developer/OSS Buzz & GitHub Stars Do Not Prove Commercial Revenue Quality',
          conventionalWisdom: 'Rapid GitHub stars, community upvotes, and waitlist signups guarantee enterprise ARR conversion.',
          nonObviousReality: 'Open-source adoption and developer hype are strictly top-of-funnel discovery signals; many starred projects struggle to monetize commercial enterprise tiers or get commoditized by managed cloud providers.',
          implicationForSelection: 'Separate discovery velocity from audited Revenue Quality; require verified paid pilot-to-production conversions, ACV expansion, and low logo churn.',
          evidencePattern: /\b(github|open[- ]?source|stars|waitlist|developer|conversion|arr)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_sw_02',
          headline: 'AI Inference & Forward-Deployed Services Can Quietly Compress SaaS Multiples',
          conventionalWisdom: 'Any recurring B2B AI contract deserves traditional 75–85% SaaS gross-margin multiples.',
          nonObviousReality: 'Heavy multimodal inference calls, unbilled implementation engineering, and human exception handling can push effective gross margin down to services territory — cutting exit multiples in half.',
          implicationForSelection: 'Demand fully loaded software gross margin (net of hosting, tokens/GPU, support, and implementation COGS) plus a verified path to declining cost per task.',
          evidencePattern: /\b(gross\s+margin|inference|cogs|llm|hosting|services|multiple)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_sw_03',
          headline: 'Seat-Based Pricing Faces Structural Erosion Under Autonomous AI',
          conventionalWisdom: 'Per-seat SaaS subscriptions remain the safest way to compound enterprise expansion.',
          nonObviousReality: 'When AI automation reduces the number of human operators required, per-seat contracts shrink with customer success; durable winners tie pricing to outcome volume, transactions processed, or core platform tiers.',
          implicationForSelection: 'Inspect pricing alignment with automation upside (usage/outcome/platform floor) and verify expansion mechanics inside existing logos.',
          evidencePattern: /\b(pricing|seat|usage|outcome|nrr|expansion|acv)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_sw_04',
          headline: 'Security Certifications Gate Deals Without Stopping Incumbent Bundling',
          conventionalWisdom: 'Achieving SOC 2/ISO/DPDP compliance establishes a defensible enterprise moat.',
          nonObviousReality: 'Security certifications are table stakes that merely get you onto the procurement shortlist; true defensibility requires proprietary cross-workflow data loops and deep integration switching costs.',
          implicationForSelection: 'Stress-test every candidate against incumbent suite bundling (ERP/CRM/cloud platforms) and audit daily workflow embed depth.',
          evidencePattern: /\b(soc\s*2|iso|compliance|security|incumbent|bundl|switching)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Mid-market functional VP/Head seeks rapid ROI and workflow relief; Enterprise CIO/CISO/Procurement gate security, data residency, SLA reliability, and budget consolidation.',
      purchaseCadenceAndRepeatLever:
        'Annual or multi-year recurring SaaS/usage contracts; durable retention compounds through multi-module expansion, deep API/data-plane integrations, and outcome-linked usage growth rather than fragile SMB monthly subscriptions.',
      pricingWallSpecific: `${geo.pricingWallSummary} Software ACV must align cleanly with GTM motion — sub-scale ACVs cannot support enterprise field sales CAC, while high enterprise ACVs require multi-quarter proof-of-value and security reviews.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Watch fully loaded sales & marketing CAC payback months and implementation-services drag; organic PLG or partner/cloud-marketplace channels materially lower blended CAC when product self-onboarding works.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Frameworks under ${regBodies}` : 'SOC 2 Type II, ISO 27001, DPDP/GDPR, and sectoral AI governance'} gate enterprise procurement without creating a permanent moat — lasting defensibility comes from system-of-record lock-in, proprietary enterprise data loops, and ecosystem integrations.`,
      strategicBuyerClasses: [
        'Horizontal Enterprise Software & Cloud Hyperscaler Suites (absorbing proven vertical/infra workflow layers)',
        'Vertical ERP & Legacy System-of-Record Incumbents (buying AI-native modernization wedges)',
        'Cybersecurity, Observability & Data-Infrastructure Platform Consolidators',
        'Enterprise Software Private Equity Buyout Funds (targeting Rule-of-40 / high-NRR vertical leaders)',
      ],
      exitMultipleBenchmarks:
        'Software exit multiples remain tightly governed by Net Revenue Retention, true software gross margin (post-inference/services COGS), and capital-efficient growth (Rule of 40); thin-margin AI wrappers face steep valuation compression relative to sticky systems of record.',
    };
  }

  /* ---- 6. Fintech ---- */
  if (vertical === 'fintech') {
    return {
      highCaptureLayerShort: 'regulated orchestration/underwriting IP & high-retention CFO/merchant workflow software',
      lowTrapLayerShort: 'zero-MDR commoditized payment pass-through & unpriced subprime balance-sheet lending',
      structuralCatch:
        'Gross-TPV vanity masks compressed net take-rates after interchange and sponsor-bank fees — while regulatory circulars can cap fees overnight and unseasoned credit cohorts hide cycle-level loss ratios until after venture capital is already deployed.',
      recommendedFirstMoveSuffix:
        'Reconcile Gross TPV/GPV down to audited Net Take-Rate Revenue (post-interchange & sponsor-bank splits), inspect vintage credit/fraud loss curves across full repayment cycles, and verify direct licensing vs sponsor-bank dependency.',
      whyNowTemplates: [
        {
          label: 'Real-Time Payment Rails & Open-Finance Data Infrastructure',
          detail: `Digital public/open-banking rails in ${geography} reduce raw transaction friction while shifting value upward from basic payment switching into treasury, reconciliation, underwriting, and compliance workflows.`,
          evidencePattern: /\b(upi|rails|payment|open\s+bank|treasury|infra|fintech)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Prudential Tightening Squeezing Unlicensed Grey Models',
          detail: `${regBodies ? `Enforcement by ${regBodies}` : 'Tighter central-bank & securities oversight on sponsor banks, KYC, and default-loss guarantees'} eliminates non-compliant arbitrageurs and rewards compliance-native architectures.`,
          evidencePattern: /\b(rbi|sebi|npci|sec|finra|occ|cfpb|license|kyc|aml|compliance)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'SME & Mid-Market CFO Automation Demand',
          detail: 'Embedded B2B invoicing, reconciliation, working-capital orchestration, and compliance automation attach higher-margin SaaS fees onto low-margin payment flows.',
          evidencePattern: /\b(sme|cfo|b2b|treasury|reconciliation|saas|working\s+capital)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Shift From Subsidized Consumer Acquisition to Risk-Adjusted Contribution',
          detail: 'Higher cost of capital forces fintech platforms to prove positive net contribution after credit/fraud losses and KYC onboarding drop-off rather than chasing headline TPV.',
          evidencePattern: /\b(credit|loss|fraud|contribution|margin|take[- ]?rate|tpv)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Regulated Sponsor Banks, Card Networks & Sovereign Payment Rails',
          role: 'Balance-sheet custody, clearing/settlement, interchange fee setting, and statutory license sponsorship',
          typicalMarginStructure: 'Network interchange/float rents plus rising sponsor-bank compliance oversight fees (structural assumption)',
          evidencePattern: /\b(bank|sponsor|network|interchange|rail|float|custody)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Sponsor banks hold ultimate kill-switch leverage over unlicensed middleware; concentration on a single sponsor bank is a material existential risk.',
        },
        {
          layer: 'Commoditized Payment Gateways & Zero-MDR Switching',
          role: 'Basic checkout processing, raw UPI/ACH routing, and unbundled merchant acquiring',
          typicalMarginStructure: 'Basis-point net take-rate squeezed continuously by regulatory caps and fierce price competition (structural assumption)',
          evidencePattern: /\b(gateway|mdr|tpv|gpv|take[- ]?rate|acquir)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Pure transaction switching rarely sustains venture economics without high-margin software, FX, treasury, or underwriting cross-sell.',
        },
        {
          layer: 'Proprietary Underwriting, Compliance & CFO/Merchant Workflow Layer',
          role: 'Automated risk/fraud scoring, regulatory compliance orchestration, treasury/ERP automation, and embedded credit intelligence',
          typicalMarginStructure: 'High blended SaaS + net risk-adjusted take-rate margin when credit losses and fraud stay disciplined (structural assumption — verify vintage loss curves)',
          evidencePattern: /\b(underwrit|compliance|workflow|saas|fraud|net\s+revenue|margin)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'high',
          structuralInsight: 'Venture-grade compounding accrues where proprietary transaction data drives structurally lower loss ratios or high-switching-cost financial workflows.',
        },
        {
          layer: 'Direct-to-Consumer Lead Aggregators & Subprime Balance-Sheet Lending',
          role: 'Paid-acquisition loan/card distribution and high-risk unsecured credit origination',
          typicalMarginStructure: 'High upfront origination yield that frequently evaporates in credit downturns alongside elevated CAC and KYC drop-off (structural assumption)',
          evidencePattern: /\b(lending|borrower|npa|default|subprime|aggregator|cac)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Equity-funded balance-sheet lending faces severe adverse selection and capital-adequacy drag; valuation multiples revert to Price-to-Book.',
        },
        {
          layer: 'Enterprise Merchants, SMEs & Regulated Financial Institutions',
          role: 'End buyers demanding instant reconciliation, lower fraud/credit loss, and audit-ready regulatory reporting',
          typicalMarginStructure: 'Price-sensitive on raw payment fees, willing to pay for verified fraud reduction, working-capital speed, and compliance automation (structural assumption)',
          evidencePattern: /\b(merchant|sme|enterprise|institution|bank|nbfc)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Multi-product merchant/CFO embedding raises switching costs dramatically compared to single-loan or single-gateway relationships.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_fin_01',
          headline: 'Gross TPV/GPV Is a Vanity Metric — Only Net Take-Rate After Losses Matters',
          conventionalWisdom: 'Billions in annualized payment or loan volume proves venture-scale market capture.',
          nonObviousReality: 'Interchange, sponsor-bank splits, zero-MDR mandates, and credit/fraud write-offs routinely strip 95–99%+ of gross volume, leaving tiny net revenue pools that cannot amortize KYC and field CAC.',
          implicationForSelection: 'Underwrite strictly on audited Net Revenue after payment rails, incentives, and normalized cycle credit losses — never Gross TPV.',
          evidencePattern: /\b(tpv|gpv|take[- ]?rate|net\s+revenue|interchange|loss|fraud)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_fin_02',
          headline: 'Regulatory Circulars Can Reprice Fintech Business Models Overnight',
          conventionalWisdom: 'Securing a fintech license or bank partnership creates a permanent protective moat.',
          nonObviousReality: 'While licensing deters casual entrants, prudential regulators routinely impose sudden caps on MDR, default-loss guarantees, or capital ratios that compress take-rates across the entire sector overnight.',
          implicationForSelection: 'Stress-test unit economics against regulatory fee caps and verify multi-sponsor redundancy and direct compliance architecture.',
          evidencePattern: /\b(rbi|sebi|sec|cfpb|regulator|circular|license|cap)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_fin_03',
          headline: 'KYC Onboarding Drop-Off Doubles Effective Acquisition Cost',
          conventionalWisdom: 'Low top-of-funnel app install or merchant signup cost translates into cheap fintech CAC.',
          nonObviousReality: 'Mandatory KYC, video verification, underwriting rejections, and bank-account linking routinely eliminate 50–70% of signups before first revenue-generating transaction.',
          implicationForSelection: 'Measure CAC strictly per *activated, transacting* account (including KYC/bureau vendor fees), never per top-of-funnel signup.',
          evidencePattern: /\b(kyc|onboarding|activation|cac|drop[- ]?off|bureau)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_fin_04',
          headline: 'Credit Vintage Seasoning Masks True Loss Ratios During Fast Growth',
          conventionalWisdom: 'Low headline NPA/default rates on a fast-growing portfolio prove superior AI underwriting.',
          nonObviousReality: 'Rapid origination growth inflates the denominator with unseasoned new loans, artificially depressing headline default % until growth slows and static vintage losses surface.',
          implicationForSelection: 'Require static monthly vintage cohort loss curves (30/60/90+ DPD) and separate software revenue from balance-sheet credit spread.',
          evidencePattern: /\b(vintage|cohort|default|npa|underwrit|credit|dpd)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'SME/Mid-Market CFOs & Finance Controllers prioritize cash-flow velocity and reconciliation accuracy; Banks/NBFCs/Enterprises prioritize risk-loss reduction, uptime, and clean regulatory audits.',
      purchaseCadenceAndRepeatLever:
        'Continuous transaction and monthly billing cadence; durable retention requires embedding into treasury/ERP/compliance workflows rather than relying on single-loan borrowers or price-shopping payment merchants.',
      pricingWallSpecific: `${geo.pricingWallSummary} Raw payment basis points face fierce downward pressure; pricing power lives in software fees, compliance automation, cross-border FX spreads, and demonstrable fraud/loss savings.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Onboarding KYC costs, bureau/API charges, and field merchant activation expand true CAC; partner/ERP-embedded distribution dramatically outperforms paid digital acquisition.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Prudential supervision by ${regBodies}` : 'Central-bank, securities, and AML/PCI-DSS supervision'} raises licensing barriers but carries acute policy-reversal risk; durable moats require proprietary risk-data loops, multi-product workflow lock-in, and low-cost institutional trust.`,
      strategicBuyerClasses: [
        'Tier-1 Commercial Banks & Non-Bank Financial Conglomerates (acquiring digital underwriting, treasury & SME rails)',
        'Global Payment Networks, Core Banking Vendors & Financial ERP Suites',
        'Scaled Fintech Super-Apps & Merchant Acquiring Consolidators',
        'Financial-Services Specialist Private Equity & Growth Buyout Funds',
      ],
      exitMultipleBenchmarks:
        'Exit multiples divide starkly between capital-light financial infrastructure/SaaS (valued on EV/Net Revenue & NRR) and balance-sheet lenders (valued conservatively on Price-to-Book / ROE); audited net revenue vs GMV and vintage loss discipline determine exit class.',
    };
  }

  /* ---- 7. Climate & Industrial ---- */
  if (vertical === 'climate_industrial') {
    return {
      highCaptureLayerShort: 'proprietary industrial software/controls, asset-light supply-chain orchestration & high-IP efficiency modules',
      lowTrapLayerShort: 'equity-funded heavy project CapEx, commodity EPC contracting & subsidy-dependent trading',
      structuralCatch:
        'The Project-Finance CapEx, Offtake-Concentration & Policy-Reversal Trap: industrial and climate businesses routinely confuse non-binding MOUs with bankable revenue while burning venture equity on physical asset CapEx and long utility/factory payment cycles.',
      recommendedFirstMoveSuffix:
        'Verify binding take-or-pay offtake contracts (separating MOUs from banked POs), project-level gross margin without government subsidies, and non-dilutive debt/project-finance availability before underwriting equity scale.',
      whyNowTemplates: [
        {
          label: 'Grid Electrification, Energy Cost Volatility & Industrial Decarbonization',
          detail: `Rising commercial power costs, supply-chain carbon accounting, and fleet electrification mandates in ${geography} create tangible OpEx-saving payback cases beyond voluntary ESG budgets.`,
          evidencePattern: /\b(energy|grid|solar|battery|ev\b|climate|carbon|industrial|power)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Supply-Chain Formalization & Freight/Manufacturing Digitization',
          detail: 'Fragmented industrial procurement, logistics, and plant telemetry suffer chronic utilization leakage — opening wedges for software-anchored control planes and managed industrial infrastructure.',
          evidencePattern: /\b(logistics|freight|supply\s+chain|manufactur|industrial|digitiz)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Industrial Policy Incentives & Local-Content Mandates',
          detail: `${regBodies ? `Standards and incentives overseen by ${regBodies}` : 'National clean-energy incentives, local-content rules, and industrial safety mandates'} accelerate initial deployment while introducing acute policy-change sensitivity.`,
          evidencePattern: /\b(policy|subsidy|pli|ira|incentive|tariff|regulation|standard)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'Falling Commodity Storage & Sensing Cost Curves',
          detail: 'Declining battery-cell, solar-module, and industrial IoT sensor prices improve project-level economics for asset-light orchestration and high-IP power-electronics layers.',
          evidencePattern: /\b(battery|storage|sensor|iot|cost|hardware|efficiency)\b/i,
          defaultClass: 'estimate',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Raw Commodities, Bulk Cells & Heavy Asset EPC Construction',
          role: 'Commodity minerals, standard solar/battery cells, civil installation, and turnkey EPC contracting',
          typicalMarginStructure: 'Cyclical, CapEx-heavy single-digit to low-teens EPC/commodity margins exposed to global oversupply (structural assumption)',
          evidencePattern: /\b(epc|commodity|cell|capex|construction|raw\s+material)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Venture equity cannot compete with sovereign-backed gigafactories or low-cost EPC balance sheets; heavy asset ownership destroys VC IRR unless financed via project debt.',
        },
        {
          layer: 'Proprietary Controls, Power Electronics & Industrial Optimization IP',
          role: 'Energy management software, predictive industrial controls, patented efficiency hardware, and grid-interconnect intelligence',
          typicalMarginStructure: 'High software/IP-anchored gross margin with recurring fleet/site SaaS attach (structural assumption — verify hardware vs software split)',
          evidencePattern: /\b(software|control|ip|patent|efficiency|optimization|gross\s+margin)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'high',
          structuralInsight: 'Highest venture capture when proprietary software/IP unlocks measurable kWh, fuel, or throughput savings on top of commoditized physical assets.',
        },
        {
          layer: 'Managed Industrial Supply-Chain & Freight/Energy Marketplaces',
          role: 'Multi-party procurement, freight matching, and quality-assured industrial aggregation',
          typicalMarginStructure: 'Thin gross take-rate vulnerable to off-platform disintermediation and working-capital credit risk (structural assumption)',
          evidencePattern: /\b(marketplace|freight|logistics|procurement|take[- ]?rate|working\s+capital)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Viable only when solving genuine quality assurance, financing, or scheduling complexity — pure trading brokerage earns low multiples and bleeds receivables.',
        },
        {
          layer: 'Asset Financing, Project-Debt SPVs & Fleet Operations',
          role: 'Structuring non-dilutive infrastructure debt, lease/PPA vehicles, and long-term O&M guarantees',
          typicalMarginStructure: 'Yield/spread economics governed by cost of debt and counterparty credit quality (structural assumption)',
          evidencePattern: /\b(debt|spv|ppa|lease|financing|project|o&m)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Separating asset-heavy SPV debt from the venture-backed tech operating company is mandatory to preserve equity capital efficiency.',
        },
        {
          layer: 'Utilities, Industrial Conglomerates & Commercial Offtakers',
          role: 'Large enterprise buyers demanding bankable performance warranties, zero downtime, and positive unsubsidized ROI',
          typicalMarginStructure: 'Extended 60–120 day receivables and strict liquidated-damages performance penalties (structural assumption)',
          evidencePattern: /\b(utility|offtake|enterprise|conglomerate|receivable|warranty)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'High buyer concentration creates severe counterparty and payment-cycle risk if top 2–3 industrial accounts dominate revenue.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_cli_01',
          headline: 'Non-Binding MOUs & "Green Premiums" Evaporate at Commercial Renewal',
          conventionalWisdom: 'Large signed MOUs and corporate net-zero pledges guarantee commercial adoption at a premium price.',
          nonObviousReality: 'Industrial procurement buyers consistently refuse sustained green premiums once pilot ESG budgets end; scalable winners beat incumbent alternatives purely on unit cost, uptime, or energy savings.',
          implicationForSelection: 'Discount non-binding MOUs to zero; require bankable unsubsidized unit-economics parity and binding commercial purchase orders.',
          evidencePattern: /\b(mou|offtake|premium|cost|payback|subsidy|roi)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_cli_02',
          headline: 'Funding Physical Infrastructure With Venture Equity Breaks Fund Math',
          conventionalWisdom: 'Owning energy or industrial assets directly boosts recurring revenue and customer stickiness.',
          nonObviousReality: 'Physical asset deployment demands massive upfront CapEx and long depreciation horizons that dilute early VC ownership heavily unless isolated inside non-dilutive project-debt SPVs.',
          implicationForSelection: 'Audit CapEx intensity, committed project-debt term sheets, and asset-light vs asset-heavy revenue decomposition.',
          evidencePattern: /\b(capex|debt|spv|asset|working\s+capital|dilution)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_cli_03',
          headline: 'Policy Subsidies Accelerate Early Pilots While Masking Fragile Core Economics',
          conventionalWisdom: 'Government clean-tech/industrial subsidies provide a durable multi-year profit tailwind.',
          nonObviousReality: 'Subsidy disbursements suffer severe timing delays (straining working capital) and abrupt political reversals; companies whose gross margin depends on incentives collapse when rules shift.',
          implicationForSelection: 'Model standalone unit economics with 100% subsidy removal; treat policy incentives strictly as upside timing accelerators.',
          evidencePattern: /\b(subsidy|policy|incentive|tariff|regulation|working\s+capital)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_cli_04',
          headline: 'Industrial B2B Trade Platforms Silently Accumulate Working-Capital Credit Risk',
          conventionalWisdom: 'High GMV throughput in industrial procurement or freight marketplaces signals rapid network-effect dominance.',
          nonObviousReality: 'Industrial suppliers demand fast cash while large buyers stretch payables to 60–120 days; platforms often subsidize that credit gap on-balance-sheet, mistaking credit-fueled trading for marketplace pull.',
          implicationForSelection: 'Inspect net take-rate after credit write-offs, receivables aging (DSO), and repeat transaction rate without trade-credit subsidies.',
          evidencePattern: /\b(gmv|receivable|credit|dso|working\s+capital|take[- ]?rate)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Plant/Operations/Supply-Chain VPs demand zero-downtime reliability and rapid OpEx payback; Industrial CFOs scrutinize CapEx/working-capital impact and performance warranty coverage.',
      purchaseCadenceAndRepeatLever:
        'Multi-year site contracts, recurring energy/logistics volume throughput, and multi-facility fleet rollouts; retention compounds when software/controls tie directly into plant SCADA/ERP uptime and cost savings.',
      pricingWallSpecific: `${geo.pricingWallSummary} Industrial buyers enforce strict cost-parity walls — solutions must clear unsubsidized ROI payback inside 12–36 months to scale beyond sustainability pilots.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Long industrial sales cycles and extended receivables (60–120 days) require disciplined project-finance separation and vetted EPC/OEM distribution channels.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Standards and licensing across ${regBodies}` : 'Grid interconnection, industrial safety, and trade-tariff policies'} shape timing and compliance floors but can reverse abruptly — durable moats rest on patented efficiency IP, software lock-in, and unsubsidized unit-cost advantage.`,
      strategicBuyerClasses: [
        'Global Energy, Electrical Equipment & Industrial Automation Majors',
        'Domestic Infrastructure, Power Utility & Manufacturing Conglomerates',
        'Global Logistics, Fleet & Supply-Chain Consolidators',
        'Infrastructure & Energy-Transition Private Equity Funds',
      ],
      exitMultipleBenchmarks:
        'Exit valuations separate sharply between high-multiple industrial software/IP providers (EV/ARR) and lower-multiple asset/EPC/trading operators (EV/EBITDA or asset yield); non-subsidized gross margin and balance-sheet lightness dictate exit tier.',
    };
  }

  /* ---- 8. Marketplace ---- */
  if (vertical === 'marketplace') {
    return {
      highCaptureLayerShort: 'managed workflow/trust-layer take-rate & compounding local/vertical liquidity density',
      lowTrapLayerShort: 'subsidized thin-listing lead generation & high-disintermediation brokerage',
      structuralCatch:
        'The Disintermediation, Multi-Homing & Subsidized-GMV Trap: marketplaces routinely mistake paid-discount GMV for organic liquidity, while buyers and suppliers take repeat transactions off-platform the moment trust is established.',
      recommendedFirstMoveSuffix:
        'Audit Net Take-Rate Revenue (net of coupons, subsidies, and refunds), verify organic unsubsidized buyer/supplier repeat cohorts on-platform, and measure leakage/disintermediation rates after Transaction #1.',
      whyNowTemplates: [
        {
          label: 'Fragmented Supply Digitization & Embedded Trust Infrastructure',
          detail: `Vertical categories in ${geography} with fragmented unorganized supply and opaque pricing still suffer severe discovery and fulfillment trust gaps that managed marketplaces can formalize.`,
          evidencePattern: /\b(fragment|supply|marketplace|trust|formal|unorganized)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Shift From Listing Classifieds to Full-Stack Managed Workflows',
          detail: 'Pure directory/lead-gen marketplaces face chronic take-rate erosion; modern winners embed escrow, QA, scheduling, or vertical SaaS workflows that justify higher net take-rates and lock in repeat transactions.',
          evidencePattern: /\b(managed|workflow|escrow|saas|take[- ]?rate|qa)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          label: 'Digital Payment & Identity Verification Rails Lowering Trust Costs',
          detail: 'Instant digital settlement, KYC verification, and standardized logistics APIs reduce manual dispute overhead compared to prior marketplace generations.',
          evidencePattern: /\b(payment|kyc|logistics|verification|settlement|api)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Capital Discipline Eliminating Irrational Subsidy Wars',
          detail: 'Tighter venture funding reduces irrational buyer-coupon wars, giving disciplined marketplaces with real supply liquidity a clearer path to positive contribution margin.',
          evidencePattern: /\b(subsidy|coupon|discount|contribution|cac|profitab)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Fragmented Independent Supply Base',
          role: 'SMB vendors, service providers, or asset owners seeking reliable utilization and verified payment',
          typicalMarginStructure: 'Retains bulk of Gross Merchandise Value (GMV); high churn if platform sends low-intent or unprofitable leads (structural assumption)',
          evidencePattern: /\b(supply|vendor|seller|merchant|utilization)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Supply-constrained niches create real platform leverage; commoditized oversupplied categories suffer constant multi-homing.',
        },
        {
          layer: 'Thin Classifieds / Unmanaged Lead-Gen Brokers',
          role: 'Basic search directory connecting buyers and sellers without controlling fulfillment or payment',
          typicalMarginStructure: 'Low ad/lead fee ceiling with chronic off-platform leakage after first match (structural assumption)',
          evidencePattern: /\b(classified|lead|listing|broker|disintermediat)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Unmanaged lead-gen cannot defend take-rates or capture repeat LTV once parties exchange phone numbers.',
        },
        {
          layer: 'Managed Marketplace Workflow, Escrow & Trust Layer',
          role: 'Quality standardization, escrow/settlement, embedded vertical SaaS, and algorithmic demand-supply matching',
          typicalMarginStructure: 'Defensible net take-rate + embedded fintech/SaaS attach yielding high contribution on net revenue once liquidity densifies (structural assumption — verify net take-rate)',
          evidencePattern: /\b(take[- ]?rate|net\s+revenue|managed|workflow|escrow|liquidity)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'high',
          structuralInsight: 'Primary venture value pool: keeping repeat orders on-platform through workflow tools, warranties, and payment guarantees compounds liquidity moats.',
        },
        {
          layer: 'Fulfillment, Inspection & Dispute Operations',
          role: 'Physical logistics, QA inspection, customer support, and refund/chargeback resolution',
          typicalMarginStructure: 'Variable operational cost drag that can invert thin take-rates if return/dispute rates spike (structural assumption)',
          evidencePattern: /\b(fulfilment|logistics|inspection|dispute|return|rto)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'moderate',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Operations must standardize rapidly; bespoke manual QA per transaction caps gross margin.',
        },
        {
          layer: 'Paid Search / Social Demand Aggregators',
          role: 'Top-of-funnel buyer acquisition channels capturing keyword and intent auctions',
          typicalMarginStructure: 'Auction-priced CPC rent that silently absorbs marketplace net take-rate whenever organic direct brand traffic is weak (structural assumption)',
          evidencePattern: /\b(cac|ads|cpc|google|meta|organic|traffic)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'If a marketplace must re-pay Google/Meta to acquire repeat buyers, value accrues to ad platforms rather than the marketplace.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_mkt_01',
          headline: 'GMV Growth Masks Net Take-Rate & Subsidy-Adjusted Reality',
          conventionalWisdom: 'Rapidly scaling GMV proves a marketplace is crossing the liquidity tipping point.',
          nonObviousReality: 'When buyer discounts, supplier incentives, and refunds are netted cleanly against gross commissions under GAAP/Ind-AS, many high-GMV marketplaces show tiny or negative net contribution.',
          implicationForSelection: 'Always underwrite on Net Revenue (post-contra-revenue incentives) and contribution margin per completed transaction — never headline GMV.',
          evidencePattern: /\b(gmv|net\s+revenue|take[- ]?rate|subsidy|coupon|contribution)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_mkt_02',
          headline: 'High-Ticket, Infrequent Categories Suffer Structural Off-Platform Disintermediation',
          conventionalWisdom: 'High average order values make marketplace take-rates lucrative.',
          nonObviousReality: 'Large ticket sizes give buyers and suppliers an overwhelming financial incentive to bypass the platform on Transaction #2 unless escrow, insurance, financing, or SaaS workflow locks them in.',
          implicationForSelection: 'Measure on-platform repeat cohort retention and audit explicit anti-disintermediation value (warranty, embedded credit, workflow lock-in).',
          evidencePattern: /\b(disintermediat|repeat|leakage|aov|ticket|escrow|retention)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_mkt_03',
          headline: 'National Rollout Before Local/Category Liquidity Density Destroys CAC',
          conventionalWisdom: 'Expanding across 20 cities quickly builds brand awareness and national scale.',
          nonObviousReality: 'Thin liquidity across many geographies degrades match rates and fulfillment SLAs simultaneously, spiking paid CAC and supplier churn everywhere.',
          implicationForSelection: 'Inspect liquidity metrics (search-to-fill rate, supplier utilization, organic demand share) strictly within core launch micro-markets before funding expansion.',
          evidencePattern: /\b(liquidity|density|city|fill\s+rate|cac|expansion|churn)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_mkt_04',
          headline: 'Multi-Homing Erodes Network Effects Unless Supply Is Exclusive or Workflow-Bound',
          conventionalWisdom: 'Two-sided marketplaces automatically build winner-take-all network effects.',
          nonObviousReality: 'When suppliers list effortlessly across 3–4 competing apps at zero cost, network effects remain weak and margins erode through ongoing promotional bidding.',
          implicationForSelection: 'Verify whether suppliers run their daily scheduling/ERP/billing inside the marketplace (high switching cost) vs casual multi-homed listing.',
          evidencePattern: /\b(multi[- ]?hom|network\s+effect|exclusive|switching|moat|supplier)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile:
        'Two-sided adoption balance: demand-side buyers demand verified trust, transparent pricing, and fast match fill-rates; supply-side vendors require consistent incremental utilization and fast settlement.',
      purchaseCadenceAndRepeatLever:
        'Venture-grade marketplaces require either high natural transaction frequency OR deep workflow/SaaS + fintech embedding that keeps repeat demand inside the platform without re-paying paid-search CAC.',
      pricingWallSpecific: `${geo.pricingWallSummary} Net take-rate hits a hard ceiling whenever platform fees exceed the perceived value of trust, convenience, and incremental demand over direct off-platform dealing.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Contribution margin hinges on net take-rate minus payment fees, QA/dispute ops, and promo subsidies; organic repeat share determines whether paid CAC ever repays.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Intermediary, consumer-protection, and tax rules under ${regBodies}` : 'E-commerce intermediary, marketplace tax/GST, and gig/licensing rules'} create compliance cost rather than moats; true defensibility stems from dense local/vertical liquidity, trust brand, and embedded supply workflow.`,
      strategicBuyerClasses: [
        'Scaled Horizontal E-Commerce, Classifieds & Super-App Ecosystems',
        'Vertical Industry Conglomerates Digitizing Legacy Distribution Channels',
        'Global Marketplace Consolidators & Private Equity Roll-Up Platforms',
        'Embedded Fintech / Logistics Platforms Adding Demand-Side Marketplaces',
      ],
      exitMultipleBenchmarks:
        'Marketplace acquirers value companies on EV/Net Revenue (NEVER EV/GMV) and EV/EBITDA, reserving top-decile multiples strictly for high-liquidity, low-leakage platforms with proven organic repeat and positive unit contribution.',
    };
  }

  /* ---- 9. Consumer CPG (including isolated Toys sub-domain when industry matches toys!) ---- */
  if (vertical === 'consumer_cpg') {
    if (isIndiaToysReferenceEvidence) {
      return {
        highCaptureLayerShort: 'owned design IP, consumable age-staged activity systems & organic brand demand',
        lowTrapLayerShort: 'contract toy manufacturing (8–10% margin ceiling) & horizontal marketplace reselling',
        structuralCatch:
          geo.region === 'india'
            ? 'The US-Pivot & Pricing-Wall Trap: low domestic per-child spend, 1–2 month durable-toy play life, and steep quick-commerce channel costs (30–35% before COGS) cap a realistic India-only leader near ~₹250–300 cr — forcing scaled Indian toy brands either into disciplined entry valuations or into export markets (exposed to US tariff shocks).'
            : 'Short 1–2 month toy play life, seasonal gifting concentration, and steep retail/marketplace channel fees create a one-off CAC trap unless consumable age-staged systems drive genuine multi-order repeat.',
        recommendedFirstMoveSuffix:
          'Execute primary parent WTP/repeat fieldwork alongside founder data-room verification (audited net revenue vs GMV, 12-month full-price cohort repeat, blended India CAC, and live entry valuation discipline before any term sheet).',
        whyNowTemplates: [
          {
            label: 'Mandatory BIS Quality Control Order Curbing Uncertified Imports',
            detail: 'Compulsory BIS Toys QCO (since Jan 2021; IS 9873 Part 1:2025 transition through Mar 2027) sharply curtailed cheap uncertified imports, formalizing shelf space for compliant brands while adding ongoing testing costs.',
            evidencePattern: /\b(bis|qco|import|9873|mandatory|india\s+briefing)\b/i,
            defaultClass: 'estimate',
            allowVerified: true,
          },
          {
            label: 'Accessible Activity-Kit Gifting & Self-Purchase Band',
            detail: 'Accessible activity and STEM learning kits have normalized around practical metro/Tier-1 birthday-gifting and self-purchase price bands, expanding trial velocity compared to expensive hardware or niche wooden toys.',
            evidencePattern: /\b(₹600|₹500|sweet\s+spot|kit|price|skillmatics|smartivity)\b/i,
            defaultClass: 'estimate',
            allowVerified: false,
          },
          {
            label: 'Digital & Quick-Commerce Discovery Reach (With Steep Margin Cost)',
            detail: 'Online channels carry a substantial share of category discovery and quick commerce adds 10-minute birthday gifting — yet channel take-rates and ad wallets make paid reach expensive rather than free.',
            evidencePattern: /\b(online\s+share|quick\s+commerce|blinkit|amazon|38%|30–35%)\b/i,
            defaultClass: 'estimate',
            allowVerified: false,
          },
          {
            label: 'Large Under-12 Child Base Concentrated in Top Income Tiers',
            detail: 'India holds a massive under-12 child demographic, yet discretionary branded toy spend remains heavily concentrated in affluent urban households — bounding realistic addressable SAM far below headline total-toy TAM.',
            evidencePattern: /\b(mohfw|children|households|bottom-up|demographic|183\s+million)\b/i,
            defaultClass: 'estimate',
            allowVerified: true,
          },
        ],
        valueChainLayers: [
          {
            layer: 'Contract Toy Manufacturers & Mould Vendors',
            role: 'Plastic injection moulding, wood fabrication, printing, packaging, and BIS factory-licensed assembly',
            typicalMarginStructure: 'Low ~8–10% operating margin ceiling with heavy tooling/working-capital exposure (secondary trade estimate; verify audited filings)',
            evidencePattern: /\b(maker|manufactur|8–10%|aditi|funskool)\b/i,
            defaultMarginTag: 'estimate',
            incumbentControl: 'fragmented',
            ventureCapturePotential: 'low_trap',
            structuralInsight: 'Policy barriers protect domestic factory volumes, yet profit pools leak downstream to owners of design IP and consumer pull.',
          },
          {
            layer: 'Owned-Design Activity-Kit & Learning Brands',
            role: 'Proprietary age-staged kit design, consumable play loops, IP/patent ownership, and direct parent trust',
            typicalMarginStructure: 'Primary brand profit pool (illustrative >=55% GM / ~38% D2C pre-marketing CM modelled; audited India brand GM remains unverified)',
            evidencePattern: /\b(smartivity|skillmatics|panda|gross\s+margin|ebitda|pat)\b/i,
            defaultMarginTag: 'assumption',
            incumbentControl: 'fragmented',
            ventureCapturePotential: 'high',
            structuralInsight: 'Venture-scale value accrues ONLY if a brand converts one-off toy gifting into an age-staged consumable next-kit system with low blended CAC and high organic share.',
          },
          {
            layer: 'Quick-Commerce Platforms (Blinkit / Zepto / Instamart)',
            role: '10-minute urgent birthday gifting and metro impulse discovery',
            typicalMarginStructure: 'Reported 15–25% commission + state SKU listing fees + quarterly ad wallets (~30–35% of selling price before COGS; secondary estimate)',
            evidencePattern: /\b(quick\s+commerce|startuptalky|echai|blinkit|30–35%)\b/i,
            defaultMarginTag: 'estimate',
            incumbentControl: 'high',
            ventureCapturePotential: 'low_trap',
            structuralInsight: 'Agency benchmarks cite ~70% GM needed for standalone QC profitability; toy brands at ~50–55% GM must use QC strictly for gifting trial, not core profit.',
          },
          {
            layer: 'Horizontal & Vertical E-Commerce Marketplaces',
            role: 'Search-intent capture (Amazon, Flipkart, FirstCry) and national long-tail fulfillment',
            typicalMarginStructure: 'Referral + closing fees + FBA/ad spend yielding mid-30s illustrative pre-marketing contribution (secondary fee schedule + assumptions)',
            evidencePattern: /\b(amazon|shiprocket|referral|closing\s+fee|marketplace)\b/i,
            defaultMarginTag: 'estimate',
            incumbentControl: 'high',
            ventureCapturePotential: 'selective',
            structuralInsight: 'Captures active gifting search intent efficiently if organic rank is strong, yet the platform owns customer data and can compress brand loyalty.',
          },
          {
            layer: 'Offline Modern Trade & General Trade Distributors',
            role: 'National toy retailers, bookstores, and multi-tier regional distributors serving 15,000+ neighborhood stores',
            typicalMarginStructure: 'Multi-tier trade margin stack plus heavy 45–60 day receivables (~90–105 day illustrative cash conversion cycle; assumption)',
            evidencePattern: /\b(offline|distributor|aditi|hamleys|15,000|90%)\b/i,
            defaultMarginTag: 'assumption',
            incumbentControl: 'moderate',
            ventureCapturePotential: 'selective',
            structuralInsight: 'Offline retail dominates scaled domestic toy volume (e.g., Smartivity historical offline mix), yet ties up ~3x more working capital than online channels.',
          },
        ],
        nonObviousTemplates: [
          {
            id: 'noi_toy_01',
            headline: 'Maker-vs-Brand Margin Trap & Policy Protects Makers More Than Brands',
            conventionalWisdom: 'BIS QCO import restrictions and Make-in-India manufacturing tailwinds create an automatic moat for Indian toy startups.',
            nonObviousReality: 'Contract toy makers earn capped 8–10% margins, and while BIS blocks uncertified imports, it does NOT stop certified domestic rivals — acting as an ongoing compliance cost rather than a permanent brand moat.',
            implicationForSelection: 'Exclude pure makers and catalog traders; back only design-led brands compounding organic demand, granted patents, and owned customer relationships.',
            evidencePattern: /\b(bis|qco|9873|maker|8–10%|import)\b/i,
            defaultClass: 'estimate',
            allowVerified: true,
          },
          {
            id: 'noi_toy_02',
            headline: 'Denominator Mismatch Shrinks the Domestic Venture Prize Sharply',
            conventionalWisdom: 'A ₹1,000 cr domestic toy brand needs just ~2.6% of India’s 2034 toy market.',
            nonObviousReality: 'Dividing brand net revenue by whole-market retail value commits a classic denominator error: on a like-for-like basis, ₹1,000 cr demands ~38% of realistic 2034 addressable learning-led SAM, while a realistic base domestic leader lands near ~₹260–280 cr.',
            implicationForSelection: 'Underwrite domestic base case at ₹250–300 cr (making entry post-money discipline ₹30–45 cr decisive) and treat ₹1,000 cr strictly as export/adjacency option value.',
            evidencePattern: /\b(imarc|market|2\.09|bottom-up|sam|som|183\s+million)\b/i,
            defaultClass: 'estimate',
            allowVerified: false,
          },
          {
            id: 'noi_toy_03',
            headline: 'The "US Pivot" Was Rational Economics, Not Domestic Failure',
            conventionalWisdom: 'Scaled Indian toy brands expanding abroad abandoned an easy domestic opportunity.',
            nonObviousReality: 'US toy pools offer dramatically higher household spend and fast Amazon search intent (Skillmatics ~80% abroad; Smartivity ~40% exports), whereas no Indian learning-led brand has yet proved a profitable domestic-only P&L above ₹100 cr.',
            implicationForSelection: 'Adopt an "India-led, export-optional" filter rather than a dogmatic India-only exclusion — verify domestic contribution first while treating exports as optional upside (stress-testing tariff exposure).',
            evidencePattern: /\b(skillmatics|smartivity|export|outside\s+india|tariff|103\s+cr)\b/i,
            defaultClass: 'estimate',
            allowVerified: false,
          },
          {
            id: 'noi_toy_04',
            headline: 'Reach Is Bought, Not Solved — The Scalable Unit Must Be the Next Kit',
            conventionalWisdom: 'Quick commerce and social ads solved toy distribution, and cultural themes provide defensible IP.',
            nonObviousReality: 'Quick commerce absorbs ~30–35% before COGS, cultural mythology is copyable in weeks, and durable toys suffer 1–2 month play life — making consumable age-staged next-kit repeat and >=40% organic share mandatory for 3x LTV:CAC.',
            implicationForSelection: 'Reject ad-follower vanity signals; gate investment on audited 12-month repeat (>=2.0–2.5 orders), blended CAC discipline, and verified organic branded search.',
            evidencePattern: /\b(quick\s+commerce|repeat|panda|ads|30–35%|play\s+life)\b/i,
            defaultClass: 'estimate',
            allowVerified: false,
          },
        ],
        buyerProfile:
          'Split parent-child dynamic across age bands: parents & gifting relatives decide on safety/learning outcomes for ages 0–5, joint parent-child selection occurs at 5–8, and child preference competes sharply with screens at 8–12 (unverified without primary parent survey).',
        purchaseCadenceAndRepeatLever:
          'Durable toys suffer structural 1–2 month play life and one-off gifting behavior; the only plausible venture repeat lever is an age-staged, consumable activity-kit system (0–2 → 2–5 → 5–8) behaving like children’s publishing/stationery — currently unproven by audited Indian cohort disclosures.',
        pricingWallSpecific: `${geo.pricingWallSummary} In Indian toys, mass-affluent gifting and self-purchase cluster tightly around ₹300–800 packs; high-ticket hardware robots (₹15,000–25,000) scale with widening losses outside accessible domestic wallets.`,
        channelEconomicsSpecific: `${geo.distributionDynamics} Quick commerce takes a reported 30–35% before COGS (requiring ~70% GM to stand alone), Amazon/Flipkart charge referral + closing fees, and offline retail (~90% of historical scaled volume) stretches working capital ~3x vs online channels.`,
        policyBarrierVsBrandMoat:
          'BIS Toys QCO (compulsory Jan 2021; IS 9873 Part 1:2025 transition through Mar 2027) blocks uncertified imports and penalizes informal sellers, yet acts as an ongoing operating cost rather than a permanent moat against certified domestic competitors. Durable defensibility requires granted patents, design velocity, parent trust, first-party data, and verified organic demand.',
        strategicBuyerClasses: [
          'Global Toy, Games & Children’s Entertainment Strategics (e.g., Spin Master, Hasbro, Mattel, VTech acquiring scalable learning-kit IP)',
          'Domestic Publishing, Education & Stationery Conglomerates (e.g., S Chand, Pidilite, Navneet leveraging school & retail distribution)',
          'Indian Retail & Consumer Conglomerates (e.g., Reliance Retail / Hamleys seeking higher-margin owned toy brands)',
          'Domestic Consumer Growth Equity & Multi-Brand D2C Roll-Up Funds',
        ],
        exitMultipleBenchmarks:
          'Zero Indian toy-brand exits above ₹500 cr have been verified; international precedents span ~1.9x sales for scaled profitable strategic assets (Melissa & Doug / Spin Master) down to ~0.5x sales for distressed hardware (LeapFrog / VTech), leaving illustrative domestic exit multiples heavily dependent on profitability and entry valuation discipline.',
      };
    }

    // General Consumer CPG (non-toy: beauty, food/beverage, wellness, personal care, home, apparel)
    return {
      highCaptureLayerShort: 'proprietary formulation/design IP, habitual repeat consumables & organic brand equity',
      lowTrapLayerShort: 'white-label contract manufacturing & paid-ad dropshipping / quick-commerce arbitrage',
      structuralCatch:
        geo.region === 'india'
          ? 'The Pricing-Wall, Paid-Reach & US-Pivot Trap: domestic household income concentration caps AOV while quick-commerce/marketplace take-rates (often 25–35%+ all-in) erase gross margin on low-repeat SKUs — trapping D2C consumer brands in endless performance-ad burn unless organic repeat clears 3x+ LTV:CAC.'
          : 'Escalating paid-social CAC, retail/marketplace take-rate compression, and zero switching cost trap undifferentiated consumer brands in low-margin promotional treadmills unless formulation/brand equity compounds organic replenishment.',
      recommendedFirstMoveSuffix:
        'Verify Gross-to-Net Revenue realization across every channel, audit 12-month full-price cohort repeat (stripping out deep-discount orders) & organic new-customer share, and confirm live entry valuation clears return math.',
      whyNowTemplates: [
        {
          label: 'Affluent Urban Upgrade & Ingredient/Efficacy Consciousness',
          detail: `Top-decile urban households in ${geography} increasingly trade up from mass legacy staples toward transparent, efficacy-led ${subSector || industry} formulations — though mainstream price elasticity remains steep.`,
          evidencePattern: /\b(urban|premium|efficacy|clean|growth|cagr|market)\b/i,
          defaultClass: 'estimate',
          allowVerified: true,
        },
        {
          label: 'Omnichannel & Quick-Commerce Discovery Velocity (With Margin Trade-Off)',
          detail: 'Instant-delivery and marketplace platforms compress time-to-trial for hero SKUs dramatically, yet force strict assortment discipline because listing fees, ad wallets, and return-to-vendor costs punish broad catalogs.',
          evidencePattern: /\b(quick\s+commerce|marketplace|online|omnichannel|channel|take[- ]?rate)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          label: 'Regulatory Safety & Labelling Formalization',
          detail: `${regBodies ? `Enforcement by ${regBodies}` : 'Tightening product-safety, labelling, and quality certification standards'} raises barriers against unorganized grey-market sellers without preventing well-funded FMCG incumbents from fast-following.`,
          evidencePattern: /\b(fssai|bis|fda|ftc|regulation|safety|labelling|compliance)\b/i,
          defaultClass: 'assumption',
          allowVerified: true,
        },
        {
          label: 'Shift From Growth-At-All-Costs D2C to Profitable Multi-Channel Scale',
          detail: 'Rising paid media CPMs expose ad-arbitrage brands while rewarding consumer businesses that build genuine branded search, high organic repeat, and disciplined offline expansion.',
          evidencePattern: /\b(cac|cpm|organic|repeat|retention|profitab|ebitda)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
      ],
      valueChainLayers: [
        {
          layer: 'Raw Inputs & Third-Party Contract Manufacturers (Co-Mans)',
          role: 'Ingredient/material sourcing, toll formulation, filling, and packaging assembly',
          typicalMarginStructure: 'Commoditized single-digit to low-teens operating margins exposed to raw input inflation (structural assumption)',
          evidencePattern: /\b(co-?man|manufactur|supplier|raw\s+material|factory)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'fragmented',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Contract manufacturing rarely yields venture returns; without proprietary IP or consumer pull, co-mans can clone successful SKUs for competing labels quickly.',
        },
        {
          layer: 'Differentiated Brand Owners With Architected Repeat',
          role: 'Proprietary formulation/design IP, consumer trust equity, hero-SKU merchandising, and first-party retention',
          typicalMarginStructure: 'Primary category gross-margin pool — sustainable venture returns require strong landed GM net of packaging/freight plus >=35–40% organic acquisition share (structural assumption — verify SKU P&L)',
          evidencePattern: /\b(brand|gross\s+margin|formulation|repeat|organic|ltv)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'high',
          ventureCapturePotential: 'high',
          structuralInsight: 'Margin accrues sustainably ONLY when consumers actively search for the brand by name and repurchase at full price without perpetual couponing.',
        },
        {
          layer: 'Quick-Commerce & Instant-Delivery Platforms',
          role: 'High-frequency impulse replenishment and urban trial visibility',
          typicalMarginStructure: 'Steep combined commission, ad-wallet, listing, and RTV chargeback take-rate before COGS (structural estimate)',
          evidencePattern: /\b(quick\s+commerce|blinkit|zepto|instamart|instacart|commission)\b/i,
          defaultMarginTag: 'estimate',
          incumbentControl: 'high',
          ventureCapturePotential: 'low_trap',
          structuralInsight: 'Quick commerce extracts disproportionate rent from sub-60% GM brands; treat it as a hero-SKU discovery/replenishment funnel rather than a standalone profit engine.',
        },
        {
          layer: 'Horizontal E-Commerce Marketplaces',
          role: 'Intent-based category search, national fulfillment, and reviews-led conversion',
          typicalMarginStructure: 'Referral + fulfillment + sponsored-ad bid inflation eroding net contribution over time (structural assumption)',
          evidencePattern: /\b(amazon|flipkart|marketplace|referral|fulfilment|fba)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Marketplaces own customer data and auction the top shelf back to brands via rising ad CPCs; viable only with strong branded search pull.',
        },
        {
          layer: 'Offline Modern Trade & General Trade Distributors',
          role: 'Physical retail shelf presence, distributor credit financing, and mass regional reach',
          typicalMarginStructure: 'Multi-tier trade margin stack + 45–90 day receivables requiring substantially higher working capital than D2C (structural assumption)',
          evidencePattern: /\b(offline|retail|distributor|modern\s+trade|general\s+trade|working\s+capital)\b/i,
          defaultMarginTag: 'assumption',
          incumbentControl: 'high',
          ventureCapturePotential: 'selective',
          structuralInsight: 'Offline retail is mandatory for deep consumer scale in most categories, yet premature expansion before consumer pull traps brands in unsold stock and receivable write-offs.',
        },
      ],
      nonObviousTemplates: [
        {
          id: 'noi_cpg_01',
          headline: 'Maker-vs-Brand Margin Trap: Quality & Compliance Are Table Stakes, Not Moats',
          conventionalWisdom: 'Superior ingredients, clean packaging, and regulatory certifications protect a new CPG brand from competition.',
          nonObviousReality: 'Contract manufacturers can replicate clean formulations in weeks, and regulatory compliance filters informal sellers without blocking FMCG incumbents — durable defense lives strictly in organic brand demand, trust, and verified repeat cohorts.',
          implicationForSelection: 'Reject "better quality / clean label" as a standalone moat; require measurable branded search volume, organic new-customer share, and patented/proprietary formulation advantage.',
          evidencePattern: /\b(quality|clean|moat|copy|organic|compliance|incumbent)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_cpg_02',
          headline: 'Top-Down Retail TAM Overstates Addressable Brand Net Revenue by 2–4x',
          conventionalWisdom: 'Capturing 2% of a large consumer category guarantees a venture-scale brand.',
          nonObviousReality: 'Brand net revenue sits at ~45–60% of end-customer retail value after GST/taxes, discounts, and channel margins — and only affluent urban tiers buy premium-priced challengers, shrinking true addressable SAM dramatically.',
          implicationForSelection: 'Always reconcile bottom-up household willingness-to-pay and like-for-like brand net revenue share against realistic SAM before underwriting target scale.',
          evidencePattern: /\b(tam|sam|som|retail|net\s+revenue|denominator|bottom-up)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
        {
          id: 'noi_cpg_03',
          headline: 'Social Followers & Paid Ad Reach Are Discovery Signals — Never Repeat Proof',
          conventionalWisdom: 'High Instagram engagement, viral reels, and heavy Meta/marketplace ad presence prove strong brand pull.',
          nonObviousReality: 'Paid media and creator campaigns prove a startup is spending capital to be seen; without full-price 12-month cohort repeat, paid acquisition creates a leaking bucket that collapses when ad spend slows.',
          implicationForSelection: 'Require raw order-level cohort retention tables separating full-price organic reorders from discounted/retargeted repeat purchases.',
          evidencePattern: /\b(ads|followers|social|repeat|cohort|cac|discount)\b/i,
          defaultClass: 'investment_opinion',
          allowVerified: false,
        },
        {
          id: 'noi_cpg_04',
          headline: 'Channel Mix Dictates Working Capital & True Cash Efficiency',
          conventionalWisdom: 'Rapid expansion across D2C, quick commerce, and offline retail simultaneously accelerates profitable scale.',
          nonObviousReality: 'Each channel carries a radically different contribution waterfall and cash conversion cycle: quick commerce taxes contribution margin upfront, while offline distributors tie up 2–3x more working capital in inventory and receivables.',
          implicationForSelection: 'Audit channel-by-channel pre-marketing contribution P&Ls and cash conversion cycle days before funding aggressive omnichannel expansion.',
          evidencePattern: /\b(channel|quick\s+commerce|offline|working\s+capital|contribution|cash)\b/i,
          defaultClass: 'assumption',
          allowVerified: false,
        },
      ],
      buyerProfile: `Primary household/individual category buyers in ${geography} balancing perceived efficacy/trust against entrenched value alternatives and habitual brand defaults (actual segment WTP requires primary survey).`,
      purchaseCadenceAndRepeatLever:
        'Venture capital efficiency depends on habitual replenishment (monthly/quarterly consumable cycle) or architected ecosystem cross-sell — one-off discretionary purchases cannot sustain paid consumer CAC.',
      pricingWallSpecific: `${geo.pricingWallSummary} Crossing local psychological price-pack thresholds triggers abrupt trial drop-off and forces chronic discounting.`,
      channelEconomicsSpecific: `${geo.distributionDynamics} Owned D2C retains buyer data and higher gross contribution (when organic share is strong), whereas marketplaces and quick commerce extract steep take-rates and offline trade expands working-capital lockup.`,
      policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Standards overseen by ${regBodies}` : 'Product-safety, labelling, and packaged-goods rules'} operate as a necessary compliance floor rather than a durable brand moat — compounding defense requires organic brand recall, repeat cohort depth, and retail sell-through velocity.`,
      strategicBuyerClasses: [
        'Multinational & Domestic FMCG / CPG Conglomerates (acquiring high-growth premium category wedges for existing distribution networks)',
        'Scaled Omnichannel Retail & Specialty Chain Platforms (verticalizing high-margin owned brands)',
        'Consumer-Specialist Growth Equity & Multi-Brand House-of-Brands Consolidators',
        'Public Equity Markets (strictly for profitable, multi-channel domestic leaders with audited governance)',
      ],
      exitMultipleBenchmarks:
        'Strategic CPG acquirers differentiate sharply between high-repeat, EBITDA-positive category leaders (commanding healthy EV/Net Revenue or EV/EBITDA multiples) and sub-scale, ad-dependent D2C brands (often clearing at distressed or ~1x revenue multiples); verify live peer M&A comps directly.',
    };
  }

  /* ---- 10. General Venture (Universal Fallback) ---- */
  return {
    highCaptureLayerShort: 'proprietary IP, high-switching-cost workflows & compounding direct customer relationships',
    lowTrapLayerShort: 'commoditized reselling, undifferentiated contract production & paid-ad arbitrage',
    structuralCatch:
      'The Top-Line Scale vs Net Contribution & Entry-Valuation Trap: large headline industry size masks thin addressable profit pools, incumbent distribution lock-in, and unverified retention — making entry valuation discipline and audited unit economics far more decisive than macro CAGR.',
    recommendedFirstMoveSuffix:
      'Close the highest-VOI empirical unknowns first — audited gross-to-net revenue bridge, landed contribution margin, 12-month cohort retention/repeat, and live round entry valuation — before committing partner conviction.',
    whyNowTemplates: [
      {
        label: 'Structural Workflow or Supply-Chain Modernization Wedge',
        detail: `Incumbent fragmentation and analog operating friction in ${industry} (${geography}) create room for focused challengers delivering measurable ROI or clear customer-experience step changes.`,
        evidencePattern: /\b(growth|cagr|market|moderniz|digital|adoption|shift)\b/i,
        defaultClass: 'estimate',
        allowVerified: true,
      },
      {
        label: 'Formalization & Compliance Raising Minimum Quality Floors',
        detail: `${regBodies ? `Standards overseen by ${regBodies}` : 'Evolving regulatory and quality-compliance rules'} squeeze informal unorganized actors while rewarding well-governed entrants.`,
        evidencePattern: /\b(regulation|compliance|standard|license|policy|formal)\b/i,
        defaultClass: 'assumption',
        allowVerified: true,
      },
      {
        label: 'Digital Distribution Lowering Initial Discovery Friction',
        detail: 'Modern digital acquisition and enterprise/channel APIs allow faster initial wedge validation — though sustainable scale still requires proving non-paid retention and channel contribution.',
        evidencePattern: /\b(digital|online|channel|distribution|api|platform)\b/i,
        defaultClass: 'assumption',
        allowVerified: false,
      },
      {
        label: 'Capital-Efficiency Reset Favoring Disciplined Unit Economics',
        detail: 'Heightened investor scrutiny penalizes subsidy-driven top-line vanity growth while giving capital-efficient operators stronger pricing discipline and talent access.',
        evidencePattern: /\b(margin|profitab|cac|unit\s+econ|efficiency|retention)\b/i,
        defaultClass: 'investment_opinion',
        allowVerified: false,
      },
    ],
    valueChainLayers: [
      {
        layer: 'Upstream Raw Inputs & Commoditized Contract Production',
        role: 'Base material supply, generic component production, or undifferentiated contract servicing',
        typicalMarginStructure: 'Price-taking, low-to-moderate operating margins vulnerable to input volatility (structural assumption)',
        evidencePattern: /\b(supplier|raw|manufactur|contract|input)\b/i,
        defaultMarginTag: 'assumption',
        incumbentControl: 'moderate',
        ventureCapturePotential: 'low_trap',
        structuralInsight: 'Pure upstream supply lacks pricing power unless backed by scarce proprietary IP or structural cost advantage.',
      },
      {
        layer: 'Proprietary Product / IP & Core Value-Creation Layer',
        role: `Differentiated design, workflow IP, brand trust, and customer retention engine in ${industry}`,
        typicalMarginStructure: 'Primary venture profit pool IF gross margins absorb channel, servicing, and acquisition costs (structural assumption — verify unit P&L)',
        evidencePattern: /\b(gross\s+margin|ip|brand|product|workflow|differenti)\b/i,
        defaultMarginTag: 'estimate',
        incumbentControl: 'moderate',
        ventureCapturePotential: 'high',
        structuralInsight: 'Venture-scale returns concentrate here ONLY when paired with verifiable repeat/retention and compounding switching costs.',
      },
      {
        layer: 'Intermediary Distribution, Aggregators & Channel Gatekeepers',
        role: 'Marketplaces, distributors, brokers, or enterprise channel partners controlling buyer access',
        typicalMarginStructure: 'Toll-booth commissions, trade rebates, and ad-wallet extraction compressing supplier net realization (structural assumption)',
        evidencePattern: /\b(distributor|marketplace|aggregator|channel|commission|take[- ]?rate)\b/i,
        defaultMarginTag: 'assumption',
        incumbentControl: 'high',
        ventureCapturePotential: 'low_trap',
        structuralInsight: 'Over-reliance on third-party gatekeepers strips away customer data ownership and exposes margins to unilateral fee hikes.',
      },
      {
        layer: 'Fulfillment, Implementation & Post-Sale Servicing',
        role: 'Physical delivery, onboarding, returns/RTO management, and customer support operations',
        typicalMarginStructure: 'Variable cost drag that silently turns nominal gross profit negative if returns, churn, or manual servicing spike (structural assumption)',
        evidencePattern: /\b(fulfilment|returns|rto|onboarding|support|working\s+capital)\b/i,
        defaultMarginTag: 'assumption',
        incumbentControl: 'fragmented',
        ventureCapturePotential: 'selective',
        structuralInsight: 'Operational discipline and working-capital turnover separate scalable platforms from cash-trapped operators.',
      },
      {
        layer: 'End Buyers & Enterprise / Household Decision-Makers',
        role: `Ultimate budget holders in ${geography} determining willingness to pay and repeat retention`,
        typicalMarginStructure: 'Enforces real-world pricing walls and switching thresholds (empirical WTP remains unverified until primary fieldwork)',
        evidencePattern: /\b(buyer|customer|willingness|pricing|retention|repeat)\b/i,
        defaultMarginTag: 'assumption',
        incumbentControl: 'fragmented',
        ventureCapturePotential: 'selective',
        structuralInsight: 'Direct primary buyer validation is mandatory to confirm that differentiation converts into sustained full-price retention.',
      },
    ],
    nonObviousTemplates: [
      {
        id: 'noi_gen_01',
        headline: 'A Large Industry Is Not Automatically a Venture-Attractive Profit Pool',
        conventionalWisdom: 'Massive top-down industry TAM guarantees room for multiple breakout venture winners.',
        nonObviousReality: 'Top-down vendor reports routinely lump unaddressable commodity/unorganized spend together and use retail GMV rather than brand net revenue — masking how small the truly defensible venture SAM is.',
        implicationForSelection: 'Demand bottom-up addressable SAM reconciliation on a like-for-like net-revenue denominator before underwriting venture scale.',
        evidencePattern: /\b(tam|sam|som|market|vendor|bottom-up|cagr)\b/i,
        defaultClass: 'investment_opinion',
        allowVerified: false,
      },
      {
        id: 'noi_gen_02',
        headline: 'Differentiation & Early Growth Do Not Equal Compounding Defensibility',
        conventionalWisdom: 'Better design, faster execution, or first-mover launch creates a lasting competitive edge.',
        nonObviousReality: 'Superficial product features are copied within months; only compounding assets (proprietary IP, switching costs, organic demand, data loops, or trusted distribution) protect long-run margins.',
        implicationForSelection: 'Require every candidate to name a measurable compounding asset and quantify copy time/cost for well-funded incumbents.',
        evidencePattern: /\b(moat|patent|ip|copy|incumbent|defensib|organic)\b/i,
        defaultClass: 'investment_opinion',
        allowVerified: false,
      },
      {
        id: 'noi_gen_03',
        headline: 'Regulatory Compliance Acts as an Operating Tax More Often Than a Moat',
        conventionalWisdom: 'Strict industry regulations shield early compliant startups from competition.',
        nonObviousReality: 'While standards eliminate informal grey-market operators, scaled incumbents amortize compliance across larger revenue bases — turning compliance into a fixed-cost floor rather than a startup advantage.',
        implicationForSelection: 'Verify compliance readiness as a mandatory hygiene gate while underwriting non-regulatory drivers of customer retention and margin.',
        evidencePattern: /\b(regulation|compliance|license|standard|policy|incumbent)\b/i,
        defaultClass: 'assumption',
        allowVerified: false,
      },
      {
        id: 'noi_gen_04',
        headline: 'Entry Valuation Discipline Dominates Market CAGR in Probability-Weighted Returns',
        conventionalWisdom: 'Backing a fast-growing market winner justifies paying up on early entry valuation.',
        nonObviousReality: 'Once realistic venture write-off rates and multi-round dilution are modeled across a full probability distribution, paying 2x higher entry post-money halves expected MOIC far more than plausible market CAGR swings.',
        implicationForSelection: 'Enforce strict entry post-money caps tied to deterministic probability-weighted MOIC sensitivity and clear follow-on reserve math.',
        evidencePattern: /\b(valuation|moic|dilution|exit|multiple|return|entry)\b/i,
        defaultClass: 'investment_opinion',
        allowVerified: false,
      },
    ],
    buyerProfile: `Core early-adopter and mainstream category buyers in ${geography} evaluating tangible quality/ROI gains against entrenched incumbent defaults (primary buyer interviews required to validate exact decision hierarchy).`,
    purchaseCadenceAndRepeatLever:
      'Sustainable venture economics require natural repeat/renewal cadence or architected multi-module/consumable retention; one-off transactions fail to amortize rising paid acquisition costs.',
    pricingWallSpecific: `${geo.pricingWallSummary} Exact willingness-to-pay thresholds in ${industry} remain unverified until primary customer pricing tests run.`,
    channelEconomicsSpecific: `${geo.distributionDynamics} ${geo.workingCapitalNote}`,
    policyBarrierVsBrandMoat: `${geo.regulatoryPosture} ${regBodies ? `Oversight under ${regBodies}` : 'Sector safety, licensing, and commercial compliance'} sets the minimum operating floor without building a permanent moat; lasting advantage must compound via proprietary IP, retention, and organic demand.`,
    strategicBuyerClasses: [
      `Scaled Domestic & Global Strategic Incumbents in ${industry}`,
      'Adjacent Distribution, Platform & Conglomerate Acquirers Adding High-Margin Offerings',
      'Sector-Focused Growth Equity & Private Equity Consolidators',
      'Domestic / International Public Markets (for audited, profitable category leaders)',
    ],
    exitMultipleBenchmarks:
      'Strategic and public exit valuations hinge on audited net revenue quality, sustainable gross/EBITDA margins, and repeatable retention; specific sector exit comps must be verified directly from transaction filings before underwriting aggressive multiples.',
  };
}

/* -------------------------------------------------------------------------- */
/* Main Exported Builder: buildResearchDepthBriefV5                           */
/* -------------------------------------------------------------------------- */

export function buildResearchDepthBriefV5(
  params: BuildResearchDepthBriefV5Params
): ResearchDepthBriefV5 {
  const industry = params.industry.trim();
  const subSector = (params.subSector || '').trim() || industry;
  const geography = params.geography.trim() || params.fundParameters.geographyFocus || 'Global';
  const vertical = params.vertical;
  const fp = params.fundParameters;
  const evidenceRegister = params.evidenceRegister ?? [];
  const geo = getGeoContext(geography);

  const bp = buildVerticalBlueprint({
    industry,
    subSector,
    geography,
    vertical,
    geo,
    evidenceRegister,
    researchPlan: params.researchPlan,
  });

  // Extract real (never fabricated!) computed signals from optional deterministic models
  const hasComputedMarket = Boolean(
    params.marketSizing &&
      params.marketSizing.input.baseMarketRetailValue > 0 &&
      params.marketSizing.scenarios[1]?.somBrandNetRevenue > 0
  );
  const baseSom = hasComputedMarket ? params.marketSizing!.scenarios[1].somBrandNetRevenue : null;
  const baseSamShare = hasComputedMarket ? params.marketSizing!.scenarios[1].shareSamLikeForLikePct : null;

  const hasComputedUe = Boolean(
    params.unitEconomics &&
      params.unitEconomics.input.netOrderValue > 0 &&
      params.unitEconomics.input.grossMarginPct > 0
  );
  const computedCmPct = hasComputedUe ? params.unitEconomics!.contributionMarginPct : null;
  const computedLtvCac =
    hasComputedUe && params.unitEconomics!.input.paidCac > 0
      ? params.unitEconomics!.ltvToBlendedCac
      : null;

  const hasComputedReturns = Boolean(
    params.ventureReturns && params.ventureReturns.expectedMoic > 0
  );
  const expectedMoic = hasComputedReturns ? params.ventureReturns!.expectedMoic : null;

  const unknownInputsCount =
    params.compiledModel?.unknownVariablesCount ??
    params.compiledModel?.unknownVariables.length ??
    evidenceRegister.filter((e) => e.tag === 'U').length;

  // 1. 30-Second Partner Brief
  const checkStr = fmtMoney(fp, fp.checkSize);
  const entryStr = fmtMoney(fp, fp.entryPostMoney);
  const targetScaleStr = fmtMoney(fp, fp.targetRevenueScale);
  const scaleQualifier =
    baseSom !== null && baseSamShare !== null
      ? ` (modeled base leader SOM ${fmtMoney(fp, baseSom)}; ${targetScaleStr} requires ${baseSamShare}% like-for-like SAM share)`
      : ` (targeting ${targetScaleStr} leader scale over ${fp.horizonYears}y, pending verified bottom-up SAM)`;

  const lowTrapPhrase = bp.lowTrapLayerShort.replace(/^commoditized\s+/i, '');
  const oneSentenceHypothesis = `In ${geography}, deploying ${checkStr} at <=${entryStr} post-money into ${industry}${subSector && subSector !== industry ? ` (${subSector})` : ''} clears ${fp.fundName} venture hurdles ONLY if a challenger captures the ${bp.highCaptureLayerShort} profit pool with verified cohort retention rather than subsidizing commoditized ${lowTrapPhrase}${scaleQualifier}.`;

  const whyNowDrivers: ResearchDepthBriefV5['thirtySecondBrief']['whyNowDrivers'] =
    bp.whyNowTemplates.map((tmpl) => {
      const matchedIds = matchEvidenceIds(evidenceRegister, tmpl.evidencePattern, { maxIds: 2 });
      const epistemicClass = resolveEpistemicClass(
        evidenceRegister,
        matchedIds,
        tmpl.defaultClass,
        tmpl.allowVerified
      );
      const citeSuffix = matchedIds.length > 0 ? ` [Evidence: ${matchedIds.join(', ')}]` : '';
      return {
        label: tmpl.label,
        detail: `${tmpl.detail}${citeSuffix}`,
        epistemicClass,
      };
    });

  // Enrich structural catch with actual assassination fatal flaws or low-MOIC reality when present
  let structuralCatch = bp.structuralCatch;
  if (params.assassination?.fatalFlaws && params.assassination.fatalFlaws.length > 0) {
    structuralCatch = `${structuralCatch} Adversarial review flagged active fatal constraint: ${params.assassination.fatalFlaws[0]}`;
  } else if (expectedMoic !== null && expectedMoic < 2.2) {
    structuralCatch = `${structuralCatch} At the modelled ${entryStr} post-money entry, probability-weighted return sits at ${expectedMoic.toFixed(2)}x MOIC — making entry-price discipline decisive.`;
  }

  const gapClause =
    unknownInputsCount > 0
      ? `Close ${unknownInputsCount} unverified model/evidence gap${unknownInputsCount === 1 ? '' : 's'} first: `
      : 'Prioritize primary diligence before term-sheet pricing: ';
  const recommendedFirstMove = `${gapClause}${bp.recommendedFirstMoveSuffix}`;

  // 2. Value-Chain Margin Pool Deconstruction (5 layers per vertical)
  const valueChainLayers: ValueChainLayerV5[] = bp.valueChainLayers.map((layerTmpl) => {
    const matchedIds = matchEvidenceIds(evidenceRegister, layerTmpl.evidencePattern, { maxIds: 2 });
    // Margin structures are never auto-upgraded to 'verified_fact' unless an audited 'V' source directly verifies margin
    const marginTag = resolveEpistemicClass(
      evidenceRegister,
      matchedIds,
      layerTmpl.defaultMarginTag,
      false
    );
    const evidenceRef = matchedIds.length > 0 ? ` [${matchedIds.join(', ')}]` : '';
    const ueContext =
      layerTmpl.ventureCapturePotential === 'high' && computedCmPct !== null
        ? ` Modeled brand pre-marketing contribution: ${computedCmPct}%.`
        : '';
    return {
      layer: layerTmpl.layer,
      role: layerTmpl.role,
      typicalMarginStructure: `${layerTmpl.typicalMarginStructure}${ueContext}${evidenceRef}`,
      marginTag,
      incumbentControl: layerTmpl.incumbentControl,
      ventureCapturePotential: layerTmpl.ventureCapturePotential,
      structuralInsight: layerTmpl.structuralInsight,
    };
  });

  // 3. Four Non-Obvious Insights with strict epistemic tagging & linked evidenceRegister IDs
  const nonObviousInsights: NonObviousInsightV5[] = bp.nonObviousTemplates.map((tmpl) => {
    const supportingEvidenceIds = matchEvidenceIds(evidenceRegister, tmpl.evidencePattern, {
      maxIds: 3,
    });
    const epistemicClass = resolveEpistemicClass(
      evidenceRegister,
      supportingEvidenceIds,
      tmpl.defaultClass,
      tmpl.allowVerified
    );
    return {
      id: tmpl.id,
      headline: tmpl.headline,
      conventionalWisdom: tmpl.conventionalWisdom,
      nonObviousReality: tmpl.nonObviousReality,
      epistemicClass,
      implicationForSelection: tmpl.implicationForSelection,
      supportingEvidenceIds,
    };
  });

  // 4. Distribution & Buyer Behavior
  const distEvidenceIds = matchEvidenceIds(
    evidenceRegister,
    /\b(channel|quick\s+commerce|marketplace|offline|distributor|pricing|cac|repeat|buyer|survey|procurement|sales\s+cycle)\b/i,
    { maxIds: 3 }
  );
  const distEpistemic = resolveEpistemicClass(
    evidenceRegister,
    distEvidenceIds,
    'assumption',
    false // Buyer behavior & channel waterfalls require primary fieldwork before ever becoming verified_fact
  );
  const ueSummaryNote =
    computedCmPct !== null
      ? ` Deterministic unit model currently reflects ${computedCmPct}% pre-marketing contribution${computedLtvCac !== null ? ` and ${computedLtvCac.toFixed(2)}x blended 12m LTV:CAC` : ''} (replace illustrative assumptions with audited actuals).`
      : ' Empirical unit-economics actuals (AOV/ACV, contribution margin, blended CAC, repeat) remain explicitly unknown pending primary data-room extraction.';

  const distributionAndBuyerBehavior: ResearchDepthBriefV5['distributionAndBuyerBehavior'] = {
    buyerProfile: bp.buyerProfile,
    purchaseCadenceAndRepeatLever: bp.purchaseCadenceAndRepeatLever,
    pricingWallAnalysis: bp.pricingWallSpecific,
    channelEconomicsSummary: `${bp.channelEconomicsSpecific}${ueSummaryNote}`,
    epistemicClass: distEpistemic,
  };

  // 5. Regulatory & Exit Landscape
  const regExitEvidenceIds = matchEvidenceIds(
    evidenceRegister,
    /\b(bis|qco|fssai|fda|hipaa|cms|osha|sebi|rbi|cdsco|acquired|acquisition|exit|multiple|ipo|m&a|pidilite|hamleys|melissa)\b/i,
    { maxIds: 3 }
  );
  const regExitEpistemic = resolveEpistemicClass(
    evidenceRegister,
    regExitEvidenceIds,
    'investment_opinion',
    false // Combined regulatory-vs-moat & exit-multiple assessment is analytical/estimate, not pure verified_fact
  );

  const planMoatNote = params.researchPlan?.regulatoryMap?.moatVsCostAssessment;
  const policyBarrierVsBrandMoat = planMoatNote
    ? `${bp.policyBarrierVsBrandMoat} Research-plan assessment: ${planMoatNote}`
    : bp.policyBarrierVsBrandMoat;

  const regulatoryAndExitLandscape: ResearchDepthBriefV5['regulatoryAndExitLandscape'] = {
    policyBarrierVsBrandMoat,
    strategicBuyerClasses: bp.strategicBuyerClasses,
    exitMultipleBenchmarks: `${bp.exitMultipleBenchmarks} ${geo.exitDepthNote}`,
    epistemicClass: regExitEpistemic,
  };

  // 6. Accurate Epistemic Breakdown directly from evidenceRegister + compiledModel
  const epistemicBreakdown = computeEpistemicBreakdown(evidenceRegister, params.compiledModel);

  return {
    generatedAt: new Date().toISOString(),
    industry,
    geography,
    vertical,
    thirtySecondBrief: {
      oneSentenceHypothesis,
      whyNowDrivers,
      structuralCatch,
      recommendedFirstMove,
    },
    valueChainLayers,
    nonObviousInsights,
    distributionAndBuyerBehavior,
    regulatoryAndExitLandscape,
    epistemicBreakdown,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature #3: Optional Live Gemini Synthesis Enrichment (Strictly Grounded)  */
/* -------------------------------------------------------------------------- */

export interface EnrichResearchDepthParamsV5 {
  industry: string;
  subSector?: string;
  geography: string;
  evidenceRegister: EvidenceRegisterItem[];
  fundParameters?: FundParameters;
  disableLiveLlm?: boolean;
  timeoutMs?: number;
  onUsage?: (usage: {
    provider: 'gemini_direct' | 'openrouter_google';
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  }) => void;
}

function extractBalancedJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1].trim() : trimmed;
  const start = body.indexOf('{');
  if (start === -1) return body;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i += 1) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  return body.slice(start);
}

/** Strips any inline [EV-...] / [ev_...] bracket citations whose ID is not present in validIds. */
function stripUngroundedInlineCitations(text: string, validIds: Set<string>): string {
  return text
    .replace(/\[((?:EV|ev|src)[-_A-Za-z0-9]+(?:\s*,\s*(?:EV|ev|src)[-_A-Za-z0-9]+)*)\]/g, (full, inner: string) => {
      const kept = inner
        .split(',')
        .map((t) => t.trim())
        .filter((id) => validIds.has(id));
      return kept.length > 0 ? `[${kept.join(', ')}]` : '';
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

/**
 * Optional live Google Gemini synthesis enrichment for ResearchDepthBriefV5.
 * Primary: Google AI Studio Direct (gemini-3.5-flash). Secondary fallback: Google-only OpenRouter.
 * Sharpens thirtySecondBrief.oneSentenceHypothesis, structuralCatch, and nonObviousInsights
 * strictly grounded in the provided evidenceRegister IDs (stripping any fabricated IDs).
 * Returns baseBrief untouched on offline mode, missing keys, timeout, or schema mismatch.
 */
export async function enrichResearchDepthWithGeminiV5(
  baseBrief: ResearchDepthBriefV5,
  params: EnrichResearchDepthParamsV5
): Promise<ResearchDepthBriefV5> {
  if (
    params.disableLiveLlm === true ||
    !Array.isArray(params.evidenceRegister) ||
    params.evidenceRegister.length === 0 ||
    (!isGeminiDirectConfigured() && !isOpenRouterConfigured())
  ) {
    return baseBrief;
  }

  const validEvidenceIds = new Set(params.evidenceRegister.map((e) => e.id));
  const prioritizedEvidence = [...params.evidenceRegister]
    .sort((a, b) => tagRank(b.tag) - tagRank(a.tag))
    .slice(0, 16);

  const evidenceBlock = prioritizedEvidence
    .map(
      (ev) =>
        `[${ev.id}] (tag=${ev.tag}, source=${ev.source}, period=${ev.period}): ${ev.claim.slice(0, 240)}`
    )
    .join('\n');

  const baseInsightsSummary = baseBrief.nonObviousInsights
    .map(
      (ins) =>
        `- id="${ins.id}" | headline="${ins.headline}" | conventionalWisdom="${ins.conventionalWisdom}" | nonObviousReality="${ins.nonObviousReality}" | implication="${ins.implicationForSelection}" | currentIds=${JSON.stringify(ins.supportingEvidenceIds)}`
    )
    .join('\n');

  const systemPrompt = [
    'You are an institutional Venture Capital Managing Partner sharpening a sector investment research brief.',
    'STRICT EPISTEMIC RULES:',
    '1. Ground EVERY sharpened claim strictly in the provided evidenceRegister entries and deterministic baseline.',
    '2. NEVER invent market sizes, percentages, valuations, multiples, startup names, funding rounds, or sources.',
    '3. ONLY cite supportingEvidenceIds that appear VERBATIM in the evidenceRegister IDs below. If no evidence ID applies, return [].',
    '4. Preserve every existing insight id verbatim.',
    'Return ONLY valid compact JSON matching:',
    '{"oneSentenceHypothesis": string, "structuralCatch": string, "nonObviousInsights": [{"id": string, "headline": string, "conventionalWisdom": string, "nonObviousReality": string, "implicationForSelection": string, "supportingEvidenceIds": string[]}]}',
  ].join('\n');

  const userPrompt = [
    `Industry: ${params.industry}${params.subSector ? ` (${params.subSector})` : ''} | Geography: ${params.geography}`,
    `Current oneSentenceHypothesis: ${baseBrief.thirtySecondBrief.oneSentenceHypothesis}`,
    `Current structuralCatch: ${baseBrief.thirtySecondBrief.structuralCatch}`,
    `Current nonObviousInsights:\n${baseInsightsSummary}`,
    `Allowed Evidence Register IDs (${prioritizedEvidence.map((e) => e.id).join(', ')}):\n${evidenceBlock}`,
  ].join('\n\n');

  const timeoutMs = Math.max(3_000, Math.min(15_000, params.timeoutMs ?? 12_000));
  let rawText: string | undefined;

  if (isGeminiDirectConfigured()) {
    const direct = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.default,
      tier: 'default',
      systemPrompt,
      userPrompt,
      temperature: 0.15,
      maxTokens: 1400,
      jsonMode: true,
      timeoutMs,
    });
    if (direct.ok && direct.text) {
      rawText = direct.text;
      if (params.onUsage && direct.usage) {
        params.onUsage({
          provider: 'gemini_direct',
          modelUsed: direct.modelUsed,
          promptTokens: direct.usage.promptTokens,
          completionTokens: direct.usage.completionTokens,
        });
      }
    }
  }

  if (!rawText && isOpenRouterConfigured()) {
    const orCall = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      tier: 'default',
      systemPrompt,
      userPrompt,
      temperature: 0.15,
      maxTokens: 1400,
      jsonMode: true,
      timeoutMs: Math.min(timeoutMs, 10_000),
    });
    if (orCall.ok && orCall.text) {
      rawText = orCall.text;
      if (params.onUsage && orCall.usage) {
        params.onUsage({
          provider: 'openrouter_google',
          modelUsed: orCall.modelUsed,
          promptTokens: orCall.usage.promptTokens,
          completionTokens: orCall.usage.completionTokens,
        });
      }
    }
  }

  if (!rawText) {
    return baseBrief;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractBalancedJsonObject(rawText));
  } catch {
    return baseBrief;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return baseBrief;
  }

  const obj = parsed as Record<string, unknown>;
  let anyUpdated = false;

  let nextHypothesis = baseBrief.thirtySecondBrief.oneSentenceHypothesis;
  if (typeof obj.oneSentenceHypothesis === 'string') {
    const clean = stripUngroundedInlineCitations(obj.oneSentenceHypothesis.trim(), validEvidenceIds);
    if (clean.length >= 30 && clean.length <= 650) {
      nextHypothesis = clean;
      anyUpdated = true;
    }
  }

  let nextCatch = baseBrief.thirtySecondBrief.structuralCatch;
  if (typeof obj.structuralCatch === 'string') {
    const clean = stripUngroundedInlineCitations(obj.structuralCatch.trim(), validEvidenceIds);
    if (clean.length >= 30 && clean.length <= 750) {
      nextCatch = clean;
      anyUpdated = true;
    }
  }

  let nextInsights = baseBrief.nonObviousInsights;
  if (Array.isArray(obj.nonObviousInsights) && obj.nonObviousInsights.length > 0) {
    const byId = new Map<string, Record<string, unknown>>();
    for (const entry of obj.nonObviousInsights) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const rec = entry as Record<string, unknown>;
        if (typeof rec.id === 'string' && rec.id.trim()) {
          byId.set(rec.id.trim(), rec);
        }
      }
    }

    nextInsights = baseBrief.nonObviousInsights.map((baseIns, idx) => {
      const match =
        byId.get(baseIns.id) ??
        (obj.nonObviousInsights &&
        Array.isArray(obj.nonObviousInsights) &&
        obj.nonObviousInsights.length === baseBrief.nonObviousInsights.length &&
        obj.nonObviousInsights[idx] &&
        typeof obj.nonObviousInsights[idx] === 'object'
          ? (obj.nonObviousInsights[idx] as Record<string, unknown>)
          : undefined);

      if (!match) return baseIns;

      const pickStr = (val: unknown, fallback: string, minLen: number, maxLen: number): string => {
        if (typeof val !== 'string') return fallback;
        const clean = stripUngroundedInlineCitations(val.trim(), validEvidenceIds);
        if (clean.length >= minLen && clean.length <= maxLen) {
          anyUpdated = true;
          return clean;
        }
        return fallback;
      };

      // Strictly strip any cited ID not present in evidenceRegister!
      const rawCited = Array.isArray(match.supportingEvidenceIds)
        ? match.supportingEvidenceIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter((id) => validEvidenceIds.has(id))
        : [];
      const dedupedCited = Array.from(new Set(rawCited)).slice(0, 4);
      const finalEvidenceIds =
        dedupedCited.length > 0
          ? dedupedCited
          : baseIns.supportingEvidenceIds.filter((id) => validEvidenceIds.has(id));

      const fallbackNonVerified: Exclude<EpistemicFourClassV5, 'verified_fact'> =
        baseIns.epistemicClass === 'verified_fact' ? 'estimate' : baseIns.epistemicClass;
      const nextEpistemicClass = resolveEpistemicClass(
        params.evidenceRegister,
        finalEvidenceIds,
        fallbackNonVerified,
        baseIns.epistemicClass === 'verified_fact'
      );

      return {
        ...baseIns,
        headline: pickStr(match.headline, baseIns.headline, 12, 180),
        conventionalWisdom: pickStr(match.conventionalWisdom, baseIns.conventionalWisdom, 18, 420),
        nonObviousReality: pickStr(match.nonObviousReality, baseIns.nonObviousReality, 25, 600),
        implicationForSelection: pickStr(
          match.implicationForSelection,
          baseIns.implicationForSelection,
          20,
          420
        ),
        supportingEvidenceIds: finalEvidenceIds,
        epistemicClass: nextEpistemicClass,
      };
    });
  }

  if (!anyUpdated) {
    return baseBrief;
  }

  return {
    ...baseBrief,
    thirtySecondBrief: {
      ...baseBrief.thirtySecondBrief,
      oneSentenceHypothesis: nextHypothesis,
      structuralCatch: nextCatch,
    },
    nonObviousInsights: nextInsights,
  };
}
