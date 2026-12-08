// ThesisRadar V5 — Quantitative VC Fund Mandate Alignment Engine
// 100% pure deterministic TypeScript (zero node:* imports; safe in server & client bundles).
// Evaluates any industry thesis against a specific VC fund's Fund DNA / Rubric / Parameters across
// 6 weighted dimensions summing strictly to 100%:
//   1. sector (25%)
//   2. geography (20%)
//   3. stage (15%)
//   4. check_and_valuation (15%)
//   5. business_model (15%)
//   6. exclusions (10% — HARD VETO if triggered, with strict negated-clause handling)
// Never fabricates metrics or financials; adapts verdict, recommended action, partner headline,
// and tailored IC focus points strictly to the active VC mandate.

import type {
  BusinessModelArchetype,
  FundParameters,
  InvestmentRubric,
  ScoredCompanyRecord,
  UnitEconomicsModel,
  VentureReturnModel,
} from './v3Types';
import type {
  DevilsAdvocateReviewV5,
  FundDnaMandateV4,
  IndustryVerticalV4,
  InvestabilityVerdictV4,
  MandateAlignmentReportV5,
  MandateDimensionCheckV5,
  ThesisAssassinationReportV4,
} from './v4Types';

export type { MandateAlignmentReportV5, MandateDimensionCheckV5 };

export interface EvaluateMandateAlignmentParams {
  industry: string;
  geography: string;
  vertical: IndustryVerticalV4;
  archetype: BusinessModelArchetype;
  fundParameters: FundParameters;
  fundDnaMandate?: FundDnaMandateV4 | null;
  rubric?: InvestmentRubric | null;
  unitEconomics?: UnitEconomicsModel | null;
  ventureReturns?: VentureReturnModel | null;
  companies?: ScoredCompanyRecord[];
}

/* -------------------------------------------------------------------------- */
/* Canonical Taxonomy & Normalization Helpers                                 */
/* -------------------------------------------------------------------------- */

type SectorFamily =
  | 'consumer_cpg'
  | 'enterprise_saas'
  | 'fintech'
  | 'healthcare_bio'
  | 'marketplace'
  | 'deep_tech_hardware'
  | 'climate_industrial';

type GeoRegion = 'india' | 'us' | 'europe' | 'sea' | 'mena' | 'latam' | 'apac' | 'global';

const SECTOR_FAMILY_PATTERNS: Record<SectorFamily, RegExp> = {
  consumer_cpg:
    /\b(consumer|cpg|fmcg|d2c|direct[-\s]to[-\s]consumer|b2c|brand(?:s|ed)?|pet(?:\s+care|\s+food|\s+nutrition)?|food|beverage|snack|nutrition|beauty|skincare|personal\s+care|apparel|fashion|lifestyle|jewel(?:lery|ry)|diamond|luxury|toy(?:s)?|baby|wellness|supplement|coffee|tea|packaged\s+goods|retail\s+brand|consumables?)\b/i,
  enterprise_saas:
    /\b(saas|b2b\s+software|enterprise\s+software|enterprise\s+saas|software|cloud|devtools?|developer\s+tools?|cybersecurity|security|ai\s+infra|ai\s+agents?|agentic|vertical\s+ai|erp|crm|workflow|observability|infrastructure|api[-\s]first|b2b\s+tech|tech(?:nology)?)\b/i,
  fintech:
    /\b(fintech|payments?|banking|lending|credit|insurtech|insurance|wealth|treasury|regtech|financial\s+services|embedded\s+finance)\b/i,
  healthcare_bio:
    /\b(health(?:care|tech)?|bio(?:tech)?|pharma|medtech|clinical|diagnostics?|hospital|telemedicine|life\s+sciences|therapeutics)\b/i,
  marketplace:
    /\b(marketplace|aggregator|classifieds|booking|commerce\s+platform|logistics\s+network|quick[-\s]commerce|supply\s+chain\s+platform)\b/i,
  deep_tech_hardware:
    /\b(deep\s*tech|hardware|robotics|semiconductor|silicon|photonics|drone|aerospace|defense|defence|quantum|manufacturing|space\s*tech|iot\s+device)\b/i,
  climate_industrial:
    /\b(climate|energy|clean\s*tech|solar|battery|ev|electric\s+vehicle|grid|carbon|decarbonization|industrial|agritech)\b/i,
};

const GEO_REGION_PATTERNS: Array<{ region: GeoRegion; label: string; regex: RegExp }> = [
  {
    region: 'india',
    label: 'India',
    regex: /\b(india|indian|bharat|bengaluru|bangalore|mumbai|delhi|ncr|hyderabad|chennai|pune|tier[-\s]?1|metro\s+india)\b/i,
  },
  {
    region: 'us',
    label: 'US',
    regex: /\b(u\.?s\.?a?\.?|united\s+states|north\s+america|silicon\s+valley|san\s+francisco|new\s+york|american)\b/i,
  },
  {
    region: 'europe',
    label: 'Europe',
    regex: /\b(europe|european|\beu\b|\buk\b|u\.k\.|united\s+kingdom|britain|london|germany|berlin|france|paris|nordics|dach)\b/i,
  },
  {
    region: 'sea',
    label: 'Southeast Asia',
    regex: /\b(southeast\s+asia|south\s+east\s+asia|\bsea\b|asean|singapore|indonesia|vietnam|thailand|philippines|malaysia)\b/i,
  },
  {
    region: 'mena',
    label: 'MENA',
    regex: /\b(mena|middle\s+east|uae|dubai|abu\s+dhabi|saudi|riyadh|gcc|israel)\b/i,
  },
  {
    region: 'latam',
    label: 'Latin America',
    regex: /\b(latam|latin\s+america|brazil|mexico|colombia|chile|argentina)\b/i,
  },
  {
    region: 'apac',
    label: 'APAC',
    regex: /\b(apac|asia[-\s]?pacific|\basia\b)\b/i,
  },
  {
    region: 'global',
    label: 'Global',
    regex: /\b(global|worldwide|international|cross[-\s]?border|remote[-\s]?first|any\s+geography)\b/i,
  },
];

// Conditional / negated qualifier markers — clauses following these express missing quality traits
// (e.g., "without repeat refills", "with zero repeat cohort proof", "lacking owned IP") rather
// than a blanket categorical sector exclusion.
const CONDITIONAL_NEGATION_REGEX =
  /\b(without|with\s+zero|with\s+no|lacking|absent|missing|failing\s+to|no\s+proof\s+of|zero\s+proof\s+of|unproven|unless|except(?:\s+for)?|not\s+having|reliant\s+on\s+deep\s+discounting)\b/i;

// Strip negative/exclusion clauses before inferring POSITIVE sector preferences from prose
function stripExclusionClauses(text: string): string {
  return text
    .split(/[.!?\n;]+/)
    .map((clause) =>
      clause.replace(
        /\b(?:exclude|excluding|excluded|no\s+|never\s+|avoid\s+|anti[- ]thesis|hard\s+pass|do\s+not\s+invest|not\s+interested)[\s\S]*$/i,
        ''
      )
    )
    .join(' ')
    .trim();
}

function clamp(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function detectObservedSectorFamilies(
  industry: string,
  vertical: IndustryVerticalV4,
  archetype: BusinessModelArchetype
): Set<SectorFamily> {
  const families = new Set<SectorFamily>();

  switch (vertical) {
    case 'consumer_cpg':
    case 'pet_nutrition':
    case 'jewellery_luxury':
      families.add('consumer_cpg');
      break;
    case 'tech_software':
      families.add('enterprise_saas');
      break;
    case 'fintech':
      families.add('fintech');
      break;
    case 'healthcare_bio':
      families.add('healthcare_bio');
      break;
    case 'marketplace':
      families.add('marketplace');
      break;
    case 'deep_tech_hardware':
      families.add('deep_tech_hardware');
      break;
    case 'climate_industrial':
      families.add('climate_industrial');
      break;
    case 'general_venture':
    default:
      break;
  }

  switch (archetype) {
    case 'consumer_repeat_cpg':
      families.add('consumer_cpg');
      break;
    case 'b2b_saas':
      families.add('enterprise_saas');
      break;
    case 'fintech_infra':
      families.add('fintech');
      break;
    case 'healthcare_bio':
      families.add('healthcare_bio');
      break;
    case 'marketplace':
      families.add('marketplace');
      break;
    case 'deep_tech_hardware':
      families.add('deep_tech_hardware');
      break;
    default:
      break;
  }

  for (const [family, regex] of Object.entries(SECTOR_FAMILY_PATTERNS) as Array<[SectorFamily, RegExp]>) {
    if (regex.test(industry)) {
      families.add(family);
    }
  }

  return families;
}

function extractSectorFamiliesFromText(text: string): Set<SectorFamily> {
  const positiveText = stripExclusionClauses(text);
  const families = new Set<SectorFamily>();
  for (const [family, regex] of Object.entries(SECTOR_FAMILY_PATTERNS) as Array<[SectorFamily, RegExp]>) {
    if (regex.test(positiveText)) {
      families.add(family);
    }
  }
  return families;
}

function detectGeoRegions(text: string): Set<GeoRegion> {
  const found = new Set<GeoRegion>();
  for (const item of GEO_REGION_PATTERNS) {
    if (item.regex.test(text)) {
      found.add(item.region);
    }
  }
  return found;
}

function formatRegionSet(regions: Set<GeoRegion>): string {
  if (regions.size === 0) return 'Unspecified';
  const labels = GEO_REGION_PATTERNS.filter((g) => regions.has(g.region)).map((g) => g.label);
  return labels.join(', ');
}

/** Maps stage labels to ordered maturity indices: 0=Pre-Seed, 1=Seed, 2=Series A, 3=Series B, 4=Growth/Late. */
function parseStageIndices(stageTexts: string[], strategyType?: string): number[] {
  const joined = stageTexts.join(' | ').toLowerCase();
  const indices = new Set<number>();

  if (/\b(pre[-\s]?seed|idea|inception|angel|first[-\s]?cheque|first[-\s]?check)\b/i.test(joined)) {
    indices.add(0);
  }
  if (/\b(?<!pre[-\s])seed\b/i.test(joined) || /\blate\s+seed\b/i.test(joined)) {
    indices.add(1);
  }
  if (/\bseries\s*a\b/i.test(joined) || /\bearly\s+growth\b/i.test(joined)) {
    indices.add(2);
  }
  if (/\bseries\s*b\b/i.test(joined)) {
    indices.add(3);
  }
  if (/\b(series\s*[cdef]\+?|growth|late[-\s]?stage|pre[-\s]?ipo|buyout|scale[-\s]?up)\b/i.test(joined)) {
    indices.add(4);
  }

  // Handle explicit ranges like "Pre-Seed to Series A" or "Seed - Series B"
  if (indices.size >= 2) {
    const arr = [...indices].sort((a, b) => a - b);
    if (/\bto\b|[-–—]/i.test(joined)) {
      for (let i = arr[0]; i <= arr[arr.length - 1]; i += 1) {
        indices.add(i);
      }
    }
  }

  if (indices.size === 0) {
    if (strategyType === 'growth_vc') return [3, 4];
    if (strategyType === 'early_stage_vc' || strategyType === 'consumer_specialist') return [0, 1, 2];
    if (strategyType === 'multi_stage') return [1, 2, 3, 4];
    return [0, 1];
  }

  return [...indices].sort((a, b) => a - b);
}

function singleCompanyStageIndex(stage: string): number | null {
  const s = (stage || '').toLowerCase().trim();
  if (!s || /\b(unknown|unverified|n\/a|stealth)\b/.test(s)) return null;
  if (/\bpre[-\s]?seed\b|\bangel\b|\bidea\b/.test(s)) return 0;
  if (/\bseed\b/.test(s)) return 1;
  if (/\bseries\s*a\+?\b/.test(s)) return 2;
  if (/\bseries\s*b\+?\b/.test(s)) return 3;
  if (/\bseries\s*[cdef]\b|\bgrowth\b|\blate\b|\bpre[-\s]?ipo\b|\bpublic\b/.test(s)) return 4;
  return null;
}

function toApproxUsdM(amount: number, currency: string, fxInrPerUsd: number): number {
  const c = currency.toUpperCase();
  if (c === 'INR' || c === 'INR_CR') {
    // 1 INR crore = 10M INR -> USD millions = (amount * 10) / fxInrPerUsd
    return (amount * 10) / Math.max(40, fxInrPerUsd || 94);
  }
  if (c === 'EUR') return amount * 1.08;
  if (c === 'GBP') return amount * 1.26;
  return amount;
}

/* -------------------------------------------------------------------------- */
/* Negation-Aware Anti-Thesis Exclusion Evaluator                             */
/* -------------------------------------------------------------------------- */

interface ExclusionRuleSpec {
  id: string;
  label: string;
  rawText: string;
  source: 'fund_dna_exclusion' | 'fund_dna_esg' | 'rubric_exclusion';
}

interface CategoricalExclusionPattern {
  id: string;
  label: string;
  ruleRegex: RegExp;
  matchesIndustry: (ctx: {
    industryLower: string;
    vertical: IndustryVerticalV4;
    archetype: BusinessModelArchetype;
    observedFamilies: Set<SectorFamily>;
  }) => boolean;
}

const CATEGORICAL_EXCLUSION_PATTERNS: CategoricalExclusionPattern[] = [
  {
    id: 'consumer_cpg',
    label: 'Consumer CPG / D2C physical brands',
    ruleRegex:
      /\b(consumer\s*cpg|consumer\s+goods|consumer\s+brands?|consumer\s+packaged|\bcpg\b|\bfmcg\b|\bd2c\b|direct[-\s]to[-\s]consumer|b2c\s+(?:physical|retail|goods|brands?)|physical\s+retail|packaged\s+(?:food|goods)|consumer\s+products?)\b/i,
    matchesIndustry: ({ vertical, archetype, observedFamilies }) =>
      archetype === 'consumer_repeat_cpg' ||
      vertical === 'consumer_cpg' ||
      vertical === 'pet_nutrition' ||
      vertical === 'jewellery_luxury' ||
      observedFamilies.has('consumer_cpg'),
  },
  {
    id: 'b2b_saas',
    label: 'B2B / Enterprise SaaS',
    ruleRegex: /\b(b2b\s*saas|enterprise\s*saas|enterprise\s+software|b2b\s+software|pure\s+saas|\bsaas\b)\b/i,
    matchesIndustry: ({ vertical, archetype, observedFamilies }) =>
      archetype === 'b2b_saas' || vertical === 'tech_software' || observedFamilies.has('enterprise_saas'),
  },
  {
    id: 'deep_tech_hardware',
    label: 'Hardware / Capex-heavy Deep Tech',
    ruleRegex: /\b(deep\s*tech|hardware|semiconductors?|robotics|capex[-\s]heavy|physical\s+manufacturing)\b/i,
    matchesIndustry: ({ vertical, archetype, observedFamilies }) =>
      archetype === 'deep_tech_hardware' ||
      vertical === 'deep_tech_hardware' ||
      observedFamilies.has('deep_tech_hardware'),
  },
  {
    id: 'fintech',
    label: 'Fintech / Financial Services',
    ruleRegex: /\b(fintech|lending|banking|insurtech|payments?)\b/i,
    matchesIndustry: ({ vertical, archetype, observedFamilies }) =>
      archetype === 'fintech_infra' || vertical === 'fintech' || observedFamilies.has('fintech'),
  },
  {
    id: 'healthcare_bio',
    label: 'Healthcare / Biotech',
    ruleRegex: /\b(healthcare|biotech|pharma|medtech|therapeutics|clinical\s+trials?)\b/i,
    matchesIndustry: ({ vertical, archetype, observedFamilies }) =>
      archetype === 'healthcare_bio' || vertical === 'healthcare_bio' || observedFamilies.has('healthcare_bio'),
  },
  {
    id: 'marketplace',
    label: 'Marketplaces / Aggregators',
    ruleRegex: /\b(marketplaces?|aggregators?|classifieds)\b/i,
    matchesIndustry: ({ vertical, archetype }) => archetype === 'marketplace' || vertical === 'marketplace',
  },
  {
    id: 'crypto_web3',
    label: 'Crypto / Web3 / Tokens',
    ruleRegex: /\b(crypto(?:\s+tokens?)?|web3|blockchain|defi|memecoins?|tokenomics|\bnft\b)\b/i,
    matchesIndustry: ({ industryLower }) =>
      /\b(crypto|web3|blockchain|defi|memecoin|tokenomics|nft)\b/i.test(industryLower),
  },
  {
    id: 'gambling_adult',
    label: 'Gambling / Betting / Adult',
    ruleRegex: /\b(gambling|betting|casino|real[-\s]money\s+gaming|adult\s+content|pornography)\b/i,
    matchesIndustry: ({ industryLower }) =>
      /\b(gambling|betting|casino|real[-\s]money\s+gaming|sportsbook|adult\s+content)\b/i.test(industryLower),
  },
  {
    id: 'predatory_lending',
    label: 'Predatory / Payday Lending',
    ruleRegex: /\b(predatory\s+lending|payday\s+loans?)\b/i,
    matchesIndustry: ({ industryLower }) => /\b(predatory\s+lending|payday\s+loan)\b/i.test(industryLower),
  },
  {
    id: 'tobacco_alcohol_weapons',
    label: 'Tobacco / Alcohol / Weapons / Fossil Fuels',
    ruleRegex: /\b(tobacco|vaping|alcohol|liquor|weapons?|firearms?|ammunition|fossil\s+fuels?|coal\s+mining)\b/i,
    matchesIndustry: ({ industryLower }) =>
      /\b(tobacco|vaping|alcohol|liquor|weapons?|firearms?|ammunition|fossil\s+fuel|coal\s+mining)\b/i.test(
        industryLower
      ),
  },
  {
    id: 'dropshipping_traders',
    label: 'Pure White-Label Traders / Dropshipping / Contract Makers',
    ruleRegex: /\b(dropshipping|white[-\s]label\s+traders?|contract\s+manufacturers?|pure\s+resellers?|trading\s+only)\b/i,
    matchesIndustry: ({ industryLower }) =>
      /\b(dropshipping|white[-\s]label|contract\s+manufactur|pure\s+reseller|commodity\s+trading)\b/i.test(
        industryLower
      ),
  },
  {
    id: 'agencies_consulting',
    label: 'Services Agencies / Consulting Shops',
    ruleRegex: /\b(consulting\s+shops?|services?\s+agenc(?:y|ies)|staff\s+augmentation|dev\s+shops?|no[-\s]code\s+agenc)\b/i,
    matchesIndustry: ({ industryLower }) =>
      /\b(consulting\s+shop|services?\s+agency|staff\s+augmentation|dev\s+shop)\b/i.test(industryLower),
  },
];

function evaluateSingleExclusionRule(
  rule: ExclusionRuleSpec,
  ctx: {
    industryLower: string;
    vertical: IndustryVerticalV4;
    archetype: BusinessModelArchetype;
    observedFamilies: Set<SectorFamily>;
  }
): { triggered: boolean; categoryKey?: string; reason?: string } {
  const raw = rule.rawText.trim();
  if (!raw) return { triggered: false };

  // CRITICAL NEGATED-CLAUSE GUARD:
  // Rules such as "Exclude consumer products without repeat refills" or
  // "Exclude businesses reliant on deep discounting with zero repeat cohort proof"
  // are conditional company-quality filters — NOT categorical bans on the whole sector!
  // Never false-positive on phrases inside or guarded by a negated/conditional qualifier.
  if (CONDITIONAL_NEGATION_REGEX.test(raw)) {
    const condMatch = CONDITIONAL_NEGATION_REGEX.exec(raw);
    const beforeCondition = condMatch ? raw.slice(0, condMatch.index).trim() : '';
    const afterCondition = condMatch ? raw.slice(condMatch.index).trim() : '';

    // Only treat as triggered if the industry ITSELF explicitly describes the negative condition
    // (e.g., an industry literally titled "Unprofitable Dropshipping Without Repeat" or "Deep Discounting"),
    // NEVER because the positive trait after "without" (e.g. "repeat refills") appears in the sector!
    const negativeStem = beforeCondition
      .replace(/^\s*(?:exclude|excluding|no|avoid|never|hard\s+pass(?:\s+on)?|do\s+not\s+invest(?:\s+in)?)\s+/i, '')
      .trim()
      .toLowerCase();

    const explicitlyNegativeIndustry =
      (/\b(deep\s+discounting|vanity\s+growth|unprofitable\s+dropshipping|zero\s+repeat)\b/i.test(ctx.industryLower) &&
        /\b(deep\s+discounting|vanity\s+growth|dropshipping|zero\s+repeat)\b/i.test(raw)) ||
      (afterCondition.length > 0 &&
        /\bwithout\s+repeat\b/i.test(afterCondition) &&
        /\b(one[-\s]off|no\s+repeat|without\s+repeat|novelty\s+gadget)\b/i.test(ctx.industryLower));

    if (explicitlyNegativeIndustry) {
      return {
        triggered: true,
        reason: `Triggered conditional anti-thesis rule "${rule.label}" (matched negative profile "${negativeStem || raw.slice(0, 60)}").`,
      };
    }

    return { triggered: false };
  }

  // Strip leading exclusion verbs to inspect the actual excluded category
  const cleanedTarget = raw
    .replace(
      /^\s*(?:exclude|excluding|excluded|no|avoid|never|prohibit|hard\s+pass(?:\s+on)?|do\s+not\s+invest(?:\s+in)?|not\s+interested(?:\s+in)?)\s+/i,
      ''
    )
    .trim();

  // Check structured categorical patterns
  for (const pat of CATEGORICAL_EXCLUSION_PATTERNS) {
    if (pat.ruleRegex.test(cleanedTarget) && pat.matchesIndustry(ctx)) {
      return {
        triggered: true,
        categoryKey: pat.id,
        reason: `Explicit mandate exclusion "${rule.label}" prohibits ${pat.label}.`,
      };
    }
  }

  // Direct sub-phrase match for short explicit custom category exclusions (e.g. "Pet Care", "Pet Nutrition", "Jewellery")
  const customPhrases = cleanedTarget
    .split(/[,;/|\n]+|\band\b|\bor\b/i)
    .map((p) => p.trim().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, ''))
    .filter((p) => p.length >= 4 && p.length <= 42 && !/\b(margin|revenue|valuation|growth|proof|cohort|business|businesses|companies|startups|models?)\b/i.test(p));

  const verticalText = ctx.vertical.replace(/_/g, ' ').toLowerCase();
  for (const phrase of customPhrases) {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordRegex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (wordRegex.test(ctx.industryLower) || wordRegex.test(verticalText)) {
      return {
        triggered: true,
        categoryKey: `custom:${phrase.toLowerCase()}`,
        reason: `Explicit mandate exclusion "${rule.label}" directly excludes "${phrase}".`,
      };
    }
  }

  return { triggered: false };
}

/* -------------------------------------------------------------------------- */
/* Main Public Evaluator: evaluateMandateAlignmentV5                          */
/* -------------------------------------------------------------------------- */

export function evaluateMandateAlignmentV5(
  params: EvaluateMandateAlignmentParams
): MandateAlignmentReportV5 {
  const {
    industry,
    geography,
    vertical,
    archetype,
    fundParameters,
    fundDnaMandate,
    rubric,
    unitEconomics,
    ventureReturns,
    companies = [],
  } = params;

  const dnaParams = fundDnaMandate?.parameters;
  const fundName = (dnaParams?.fundName || fundDnaMandate?.name || fundParameters.fundName || 'Active VC Fund').trim();
  const currency = dnaParams?.currency ?? (fundParameters.currency === 'INR_CR' ? 'INR' : 'USD');
  const currencySymbol = currency === 'INR' ? '₹' : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';
  const unitLabel = dnaParams?.unitLabel ?? fundParameters.unitLabel;
  const fxInrPerUsd = fundParameters.fxInrPerUsd || 94;

  const industryLower = industry.toLowerCase();
  const observedFamilies = detectObservedSectorFamilies(industry, vertical, archetype);

  /* ------------------------------------------------------------------------ */
  /* Dimension 6 FIRST (10% — HARD VETO check so Sector can reflect veto too) */
  /* ------------------------------------------------------------------------ */
  const exclusionRules: ExclusionRuleSpec[] = [
    ...(fundDnaMandate?.exclusions ?? []).map((g, idx) => ({
      id: g.id || `dna_excl_${idx}`,
      label: g.label || g.expression.slice(0, 64),
      rawText: `${g.label} ${g.expression}`.trim(),
      source: 'fund_dna_exclusion' as const,
    })),
    ...(dnaParams?.esgAndEthicalExclusions ?? []).map((item, idx) => ({
      id: `dna_esg_${idx}`,
      label: item,
      rawText: item,
      source: 'fund_dna_esg' as const,
    })),
    ...(!fundDnaMandate
      ? (rubric?.exclusions ?? []).map((g, idx) => ({
          id: g.id || `rub_excl_${idx}`,
          label: g.label || g.expression.slice(0, 64),
          rawText: `${g.label} ${g.expression}`.trim(),
          source: 'rubric_exclusion' as const,
        }))
      : []),
  ];

  // Also inspect fund philosophy / rubric description for explicit "excluding X" clauses
  const proseExclSource = [fundDnaMandate?.philosophy ?? '', rubric?.description ?? ''].join(' ').trim();
  const proseExclMatches = proseExclSource.match(
    /\b(?:exclude|excluding|hard\s+pass\s+on|do\s+not\s+invest\s+in)\s+[^.!;\n]{3,90}/gi
  );
  if (proseExclMatches) {
    proseExclMatches.forEach((clause, idx) => {
      exclusionRules.push({
        id: `prose_excl_${idx}`,
        label: clause.slice(0, 64),
        rawText: clause,
        source: 'fund_dna_exclusion',
      });
    });
  }

  const exclusionReasons: string[] = [];
  const seenExclusionCategories = new Set<string>();
  for (const rule of exclusionRules) {
    const res = evaluateSingleExclusionRule(rule, {
      industryLower,
      vertical,
      archetype,
      observedFamilies,
    });
    if (res.triggered && res.reason) {
      const dedupKey = res.categoryKey ?? res.reason;
      if (!seenExclusionCategories.has(dedupKey)) {
        seenExclusionCategories.add(dedupKey);
        exclusionReasons.push(res.reason);
      }
    }
  }
  const excludedByMandate = exclusionReasons.length > 0;

  const exclusionsCheck: MandateDimensionCheckV5 = {
    dimension: 'exclusions',
    label: 'Anti-Thesis & ESG Exclusions',
    status: excludedByMandate ? 'excluded' : 'aligned',
    score: excludedByMandate ? 0 : 100,
    weightPct: 10,
    mandateRule:
      exclusionRules.length > 0
        ? `Exclusions (${exclusionRules.length}): ${exclusionRules.slice(0, 4).map((e) => e.label).join('; ')}`
        : 'No explicit categorical exclusions configured.',
    industryObserved: `${industry} (${vertical.replace(/_/g, ' ')}, ${archetype.replace(/_/g, ' ')})`,
    impactOnVerdict: excludedByMandate
      ? `HARD VETO TRIGGERED: ${exclusionReasons.join(' | ')} — forces outside_mandate / not_investable.`
      : 'Cleared all categorical anti-thesis and ESG exclusions (conditional quality rules deferred to company diligence).',
  };

  /* ------------------------------------------------------------------------ */
  /* Dimension 1: Sector Fit (25%)                                            */
  /* ------------------------------------------------------------------------ */
  const mandateSectorSources: string[] = [];
  if (dnaParams?.sectorMandates?.length) mandateSectorSources.push(...dnaParams.sectorMandates);
  if (dnaParams?.subSectorThemes?.length) mandateSectorSources.push(...dnaParams.subSectorThemes);
  if (fundDnaMandate?.name) mandateSectorSources.push(fundDnaMandate.name);
  if (fundDnaMandate?.philosophy) mandateSectorSources.push(fundDnaMandate.philosophy);
  if (fundParameters.fundName) mandateSectorSources.push(fundParameters.fundName);
  if (rubric?.name) mandateSectorSources.push(rubric.name);

  const mandateSectorFamilies = extractSectorFamiliesFromText(mandateSectorSources.join(' ; '));
  if (dnaParams?.strategyType === 'consumer_specialist') {
    mandateSectorFamilies.add('consumer_cpg');
  } else if (dnaParams?.strategyType === 'deep_tech') {
    mandateSectorFamilies.add('deep_tech_hardware');
    mandateSectorFamilies.add('climate_industrial');
  }

  const explicitSectorList = dnaParams?.sectorMandates?.length
    ? dnaParams.sectorMandates
    : [fundParameters.fundName || rubric?.name || 'General Venture'];

  const overlappingFamilies = [...observedFamilies].filter((f) => mandateSectorFamilies.has(f));
  const directTextHit = (dnaParams?.sectorMandates ?? [])
    .concat(dnaParams?.subSectorThemes ?? [])
    .some((m) => {
      const mLower = m.toLowerCase();
      return (
        (vertical === 'pet_nutrition' && /\b(pet|nutrition|consumable|food|consumer)\b/.test(mLower)) ||
        (vertical === 'jewellery_luxury' && /\b(jewel|luxury|consumer|brand)\b/.test(mLower)) ||
        (vertical === 'consumer_cpg' && /\b(consumer|cpg|fmcg|d2c|brand|food|beverage|beauty|toy)\b/.test(mLower)) ||
        (vertical === 'tech_software' && /\b(saas|software|cloud|devtools|ai|enterprise|security)\b/.test(mLower)) ||
        (vertical === 'fintech' && /\b(fintech|payments|banking|lending|finance)\b/.test(mLower)) ||
        (vertical === 'healthcare_bio' && /\b(health|bio|pharma|medtech|clinical)\b/.test(mLower)) ||
        (vertical === 'deep_tech_hardware' && /\b(deep\s*tech|hardware|robotics|semiconductor|industrial)\b/.test(mLower)) ||
        (vertical === 'climate_industrial' && /\b(climate|energy|clean|ev|industrial)\b/.test(mLower))
      );
    });

  let sectorScore: number;
  let sectorStatus: MandateDimensionCheckV5['status'];
  let sectorImpact: string;

  if (excludedByMandate) {
    sectorScore = 10;
    sectorStatus = 'excluded';
    sectorImpact = `Sector falls inside explicit mandate exclusion for ${fundName}; cannot pass sector screen.`;
  } else if (
    dnaParams?.strategyType === 'consumer_specialist' &&
    !observedFamilies.has('consumer_cpg') &&
    !observedFamilies.has('marketplace')
  ) {
    sectorScore = 20;
    sectorStatus = 'misaligned';
    sectorImpact = `${fundName} is a consumer-specialist mandate; "${industry}" sits outside core consumer brand focus.`;
  } else if (
    dnaParams?.strategyType === 'deep_tech' &&
    !observedFamilies.has('deep_tech_hardware') &&
    !observedFamilies.has('climate_industrial') &&
    !observedFamilies.has('healthcare_bio') &&
    !observedFamilies.has('enterprise_saas')
  ) {
    sectorScore = 20;
    sectorStatus = 'misaligned';
    sectorImpact = `${fundName} focuses on deep-tech/hard-science assets; "${industry}" sits outside mandate.`;
  } else if (directTextHit || (overlappingFamilies.length > 0 && mandateSectorFamilies.size <= 2)) {
    sectorScore = 95;
    sectorStatus = 'aligned';
    sectorImpact = `Direct sector match with ${fundName}'s core mandate (${explicitSectorList.slice(0, 3).join(', ')}).`;
  } else if (overlappingFamilies.length > 0) {
    sectorScore = 88;
    sectorStatus = 'aligned';
    sectorImpact = `Sector aligns within ${fundName}'s multi-vertical mandate (${explicitSectorList.slice(0, 3).join(', ')}).`;
  } else if (mandateSectorFamilies.size === 0) {
    sectorScore = 76;
    sectorStatus = 'aligned';
    sectorImpact = `Mandate is sector-flexible/generalist; "${industry}" is eligible subject to unit-economics gates.`;
  } else {
    // Check narrow adjacency (e.g., healthcare <-> preventive pet nutrition, marketplace <-> consumer)
    const adjacent =
      (mandateSectorFamilies.has('healthcare_bio') && vertical === 'pet_nutrition') ||
      (mandateSectorFamilies.has('marketplace') && observedFamilies.has('consumer_cpg')) ||
      (mandateSectorFamilies.has('fintech') && observedFamilies.has('enterprise_saas'));
    if (adjacent) {
      sectorScore = 56;
      sectorStatus = 'partial';
      sectorImpact = `"${industry}" is only tangentially adjacent to ${fundName}'s stated sectors (${explicitSectorList.slice(0, 3).join(', ')}); requires IC mandate exception.`;
    } else {
      sectorScore = 15;
      sectorStatus = 'misaligned';
      sectorImpact = `Direct sector mismatch: ${fundName} focuses on ${explicitSectorList.slice(0, 3).join(', ')}, not ${vertical.replace(/_/g, ' ')}.`;
    }
  }

  const sectorCheck: MandateDimensionCheckV5 = {
    dimension: 'sector',
    label: 'Sector & Vertical Mandate',
    status: sectorStatus,
    score: sectorScore,
    weightPct: 25,
    mandateRule: `${explicitSectorList.slice(0, 4).join(', ')}${dnaParams?.strategyType ? ` (${dnaParams.strategyType.replace(/_/g, ' ')})` : ''}`,
    industryObserved: `${industry} [${vertical.replace(/_/g, ' ')}]`,
    impactOnVerdict: sectorImpact,
  };

  /* ------------------------------------------------------------------------ */
  /* Dimension 2: Geography Fit (20%)                                         */
  /* ------------------------------------------------------------------------ */
  const mandateGeoList = dnaParams?.geographyFocus?.length
    ? dnaParams.geographyFocus
    : [fundParameters.geographyFocus || geography];
  const mandateGeoRegions = detectGeoRegions(mandateGeoList.join(' '));
  // Detect observed geography from BOTH geography param and industry name (e.g. "Indian Preventive Pet Nutrition")
  const observedGeoRegions = detectGeoRegions(`${geography} ${industry}`);

  const directGeoOverlap = [...observedGeoRegions].some(
    (r) => r !== 'global' && mandateGeoRegions.has(r)
  );
  const apacOverlap =
    (mandateGeoRegions.has('apac') && (observedGeoRegions.has('india') || observedGeoRegions.has('sea'))) ||
    (observedGeoRegions.has('apac') && (mandateGeoRegions.has('india') || mandateGeoRegions.has('sea')));

  let geoScore: number;
  let geoStatus: MandateDimensionCheckV5['status'];
  let geoImpact: string;

  if (directGeoOverlap) {
    geoScore = 95;
    geoStatus = 'aligned';
    geoImpact = `Target market (${formatRegionSet(observedGeoRegions)}) sits directly inside ${fundName}'s geography mandate (${mandateGeoList.join(', ')}).`;
  } else if (mandateGeoRegions.has('global')) {
    geoScore = 82;
    geoStatus = 'aligned';
    geoImpact = `${fundName} maintains a global geography mandate, covering ${geography}.`;
  } else if (apacOverlap) {
    geoScore = 78;
    geoStatus = 'aligned';
    geoImpact = `Regional APAC overlap covers ${geography} within ${fundName}'s geographic footprint.`;
  } else if (observedGeoRegions.has('global') || observedGeoRegions.size === 0 || mandateGeoRegions.size === 0) {
    geoScore = 66;
    geoStatus = 'partial';
    geoImpact = `Geographic overlap is partial/unspecified (${geography} vs ${mandateGeoList.join(', ')}); verify domestic revenue concentration.`;
  } else {
    // Explicit region mismatch (e.g., India vs US/Europe, US vs India, Europe vs SEA)
    geoScore = 10;
    geoStatus = 'misaligned';
    geoImpact = `Explicit geography mismatch: "${industry}" targets ${formatRegionSet(observedGeoRegions)} while ${fundName} mandates ${formatRegionSet(mandateGeoRegions)} (${mandateGeoList.join(', ')}).`;
  }

  const geographyCheck: MandateDimensionCheckV5 = {
    dimension: 'geography',
    label: 'Geography & Market Footprint',
    status: geoStatus,
    score: geoScore,
    weightPct: 20,
    mandateRule: mandateGeoList.join(', '),
    industryObserved: `${geography} (${formatRegionSet(observedGeoRegions)})`,
    impactOnVerdict: geoImpact,
  };

  /* ------------------------------------------------------------------------ */
  /* Dimension 3: Stage Fit (15%)                                             */
  /* ------------------------------------------------------------------------ */
  const mandateStageTexts = dnaParams?.stageFocus?.length
    ? dnaParams.stageFocus
    : [fundParameters.stageFocus || 'Pre-Seed / Seed'];
  const allowedStageIndices = parseStageIndices(mandateStageTexts, dnaParams?.strategyType);
  const minAllowedStage = Math.min(...allowedStageIndices);
  const maxAllowedStage = Math.max(...allowedStageIndices);

  const companyStageIndices = companies
    .map((c) => singleCompanyStageIndex(c.stage))
    .filter((idx): idx is number => idx !== null);

  let stageScore: number;
  let stageStatus: MandateDimensionCheckV5['status'];
  let stageObserved: string;
  let stageImpact: string;

  if (companyStageIndices.length > 0) {
    const exactMatches = companyStageIndices.filter((idx) => allowedStageIndices.includes(idx)).length;
    const adjacentMatches = companyStageIndices.filter(
      (idx) => !allowedStageIndices.includes(idx) && Math.min(...allowedStageIndices.map((a) => Math.abs(a - idx))) === 1
    ).length;
    const medianIdx = [...companyStageIndices].sort((a, b) => a - b)[Math.floor(companyStageIndices.length / 2)];
    const exactPct = exactMatches / companyStageIndices.length;
    const nearPct = (exactMatches + adjacentMatches) / companyStageIndices.length;
    const distinctStages = Array.from(new Set(companies.map((c) => c.stage).filter(Boolean))).slice(0, 4);
    stageObserved = `${companyStageIndices.length} startup(s) (${distinctStages.join(', ')})`;

    if (exactPct >= 0.5) {
      stageScore = 92;
      stageStatus = 'aligned';
      stageImpact = `${exactMatches}/${companyStageIndices.length} discovered startups sit directly in ${fundName}'s stage focus (${mandateStageTexts.join(' / ')}).`;
    } else if (minAllowedStage >= 3 && medianIdx <= 2) {
      // Series B / Growth mandate looking at Pre-Seed / Seed / Series A universe
      stageScore = 22;
      stageStatus = 'misaligned';
      stageImpact = `Stage mismatch: ${fundName} deploys at ${mandateStageTexts.join(' / ')}, whereas discovered startups are early-stage (${distinctStages.join(', ')}).`;
    } else if (maxAllowedStage <= 1 && medianIdx >= 3) {
      stageScore = 30;
      stageStatus = 'misaligned';
      stageImpact = `Stage mismatch: discovered universe is predominantly late/growth stage (${distinctStages.join(', ')}) vs ${fundName}'s ${mandateStageTexts.join(' / ')} focus.`;
    } else if (nearPct >= 0.5) {
      stageScore = 70;
      stageStatus = 'partial';
      stageImpact = `Discovered startups (${distinctStages.join(', ')}) sit adjacent to ${fundName}'s target stage window (${mandateStageTexts.join(' / ')}).`;
    } else {
      stageScore = 35;
      stageStatus = 'misaligned';
      stageImpact = `Limited stage overlap between discovered universe (${distinctStages.join(', ')}) and ${mandateStageTexts.join(' / ')}.`;
    }
  } else {
    // No stage-tagged startups discovered yet — assess category investability vs mandate stage
    const isGrowthOnly = minAllowedStage >= 3;
    const isEarlyStage = minAllowedStage <= 1;
    stageObserved = `Emerging category thesis (${companies.length} discovered companies; no audited growth-stage cohort yet)`;

    if (isEarlyStage) {
      stageScore = 88;
      stageStatus = 'aligned';
      stageImpact = `Early-stage mandate (${mandateStageTexts.join(' / ')}) aligns with underwriting emerging "${industry}" thesis opportunities.`;
    } else if (isGrowthOnly) {
      stageScore = 28;
      stageStatus = 'misaligned';
      stageImpact = `${fundName} mandates ${mandateStageTexts.join(' / ')} deployment requiring scaled, audited category leaders; emerging thesis lacks verified Series B/Growth targets.`;
    } else {
      stageScore = 72;
      stageStatus = 'partial';
      stageImpact = `Series A / multi-stage mandate (${mandateStageTexts.join(' / ')}) requires verifying scaled candidate traction before capital commitment.`;
    }
  }

  const stageCheck: MandateDimensionCheckV5 = {
    dimension: 'stage',
    label: 'Investment Stage Alignment',
    status: stageStatus,
    score: stageScore,
    weightPct: 15,
    mandateRule: mandateStageTexts.join(' / '),
    industryObserved: stageObserved,
    impactOnVerdict: stageImpact,
  };

  /* ------------------------------------------------------------------------ */
  /* Dimension 4: Check Size, Valuation Cap & Venture Return Math (15%)       */
  /* ------------------------------------------------------------------------ */
  const effectiveCheckSize = dnaParams
    ? dnaParams.targetCheckMin > 0 && dnaParams.targetCheckMax > 0
      ? Number(((dnaParams.targetCheckMin + dnaParams.targetCheckMax) / 2).toFixed(2))
      : dnaParams.targetCheckMax || dnaParams.targetCheckMin || fundParameters.checkSize
    : fundParameters.checkSize;
  const valCap = dnaParams?.entryValuationCap ?? fundParameters.entryPostMoney;
  const entryPost = ventureReturns?.input.entryPostMoney ?? fundParameters.entryPostMoney;
  const targetScale = fundParameters.targetRevenueScale;
  const checkUsdM = toApproxUsdM(effectiveCheckSize, currency, fxInrPerUsd);
  const valCapUsdM = toApproxUsdM(valCap, currency, fxInrPerUsd);
  const isIndiaConsumer =
    observedGeoRegions.has('india') &&
    (archetype === 'consumer_repeat_cpg' || vertical === 'pet_nutrition' || vertical === 'consumer_cpg' || vertical === 'jewellery_luxury');

  // Sub-score A: Check size & valuation scale coherence for geography/category
  let scaleSubScore = 88;
  const scaleNotes: string[] = [];

  if (isIndiaConsumer && checkUsdM >= 12) {
    // e.g. $25M USD growth check into an emerging Indian consumer/pet category
    scaleSubScore = 18;
    scaleNotes.push(
      `Check size (${currencySymbol}${effectiveCheckSize} ${unitLabel}, ~$${checkUsdM.toFixed(1)}M) is structurally oversized for early-stage Indian consumer brand rounds.`
    );
  } else if (minAllowedStage >= 3 && checkUsdM >= 10 && companyStageIndices.every((s) => s <= 2)) {
    scaleSubScore = 25;
    scaleNotes.push(
      `Growth cheque (${currencySymbol}${effectiveCheckSize} ${unitLabel}) exceeds typical round capacity of discovered candidates.`
    );
  } else if (valCap > 0 && entryPost > valCap * 1.25) {
    scaleSubScore = 40;
    scaleNotes.push(
      `Modeled entry valuation (${currencySymbol}${entryPost} ${unitLabel}) exceeds mandate valuation cap (${currencySymbol}${valCap} ${unitLabel}).`
    );
  } else if (targetScale > 0 && entryPost >= targetScale * 0.55) {
    scaleSubScore = 32;
    scaleNotes.push(
      `Entry valuation (${currencySymbol}${entryPost} ${unitLabel}) is too high relative to target exit revenue scale (${currencySymbol}${targetScale} ${unitLabel}).`
    );
  } else {
    scaleNotes.push(
      `Check size (${currencySymbol}${effectiveCheckSize} ${unitLabel}) and entry reference (${currencySymbol}${entryPost} ${unitLabel} vs ${currencySymbol}${valCap} ${unitLabel} cap) fit target ownership math.`
    );
  }

  // Sub-score B: Venture return math alignment
  let moicSubScore = 80;
  const moicHurdle = dnaParams?.targetFundReturnMultiple ?? 2.5;
  if (ventureReturns) {
    const moic = ventureReturns.expectedMoic;
    if (moic >= Math.min(moicHurdle, 2.2)) {
      moicSubScore = 94;
      scaleNotes.push(`Deterministic expected MOIC (${moic.toFixed(2)}x) clears institutional risk-adjusted venture bar.`);
    } else if (moic >= 1.5) {
      moicSubScore = 76;
      scaleNotes.push(`Deterministic expected MOIC (${moic.toFixed(2)}x vs ${moicHurdle}x fund target) is price-sensitive — enforce strict entry cap.`);
    } else if (moic >= 1.1) {
      moicSubScore = 46;
      scaleNotes.push(`Deterministic expected MOIC (${moic.toFixed(2)}x) falls well below ${moicHurdle}x fund hurdle.`);
    } else {
      moicSubScore = 18;
      scaleNotes.push(`Deterministic expected MOIC (${moic.toFixed(2)}x) fails capital-return threshold at ${currencySymbol}${entryPost} ${unitLabel} entry.`);
    }
  }

  const checkValScore = clamp(scaleSubScore * 0.6 + moicSubScore * 0.4);
  const checkValStatus: MandateDimensionCheckV5['status'] =
    checkValScore >= 75 ? 'aligned' : checkValScore >= 50 ? 'partial' : 'misaligned';

  const checkAndValCheck: MandateDimensionCheckV5 = {
    dimension: 'check_and_valuation',
    label: 'Check Size, Valuation Cap & Return Math',
    status: checkValStatus,
    score: checkValScore,
    weightPct: 15,
    mandateRule: `${currencySymbol}${effectiveCheckSize} ${unitLabel} check · Cap ${currencySymbol}${valCap} ${unitLabel} (~$${valCapUsdM.toFixed(1)}M) · Target ${moicHurdle}x`,
    industryObserved: ventureReturns
      ? `Entry ${currencySymbol}${entryPost} ${unitLabel} · Initial ${ventureReturns.initialOwnershipPct}% · Expected ${ventureReturns.expectedMoic.toFixed(2)}x MOIC`
      : `Entry ref ${currencySymbol}${entryPost} ${unitLabel} · Target scale ${currencySymbol}${targetScale} ${unitLabel}`,
    impactOnVerdict: scaleNotes.join(' '),
  };

  /* ------------------------------------------------------------------------ */
  /* Dimension 5: Business Model & Gross Margin Floor Fit (15%)               */
  /* ------------------------------------------------------------------------ */
  const bmPrefs = dnaParams?.businessModelPreferences ?? [];
  const gmFloor = dnaParams?.grossMarginFloorPct ?? (archetype === 'b2b_saas' ? 70 : 50);
  const bmText = [
    ...bmPrefs,
    dnaParams?.strategyType ?? '',
    fundParameters.fundName,
    ...(rubric?.mandatoryGates.map((g) => `${g.label} ${g.expression}`) ?? []),
  ].join(' | ');
  const positiveBmText = stripExclusionClauses(bmText);

  const prefersSaasModel = /\b(b2b\s*saas|enterprise\s*saas|enterprise\s+subscription|nrr|cloud\s+software|recurring\s+software|api\s+usage|software\s+margin)\b/i.test(
    positiveBmText
  );
  const prefersConsumerBrandModel = /\b(owned\s+brand|consumer\s+brand|consumable|repeat\s+purchase|repeat\s+consumable|d2c|omnichannel|high\s+repeat|formulation|sku)\b/i.test(
    positiveBmText
  );
  const prefersDeepTechModel = /\b(deep\s*tech|patent\s+ip|hardware|robotics|hard\s+science|device)\b/i.test(
    positiveBmText
  );

  let bmScore = 82;
  const bmReasons: string[] = [];

  if (archetype === 'consumer_repeat_cpg') {
    if (prefersConsumerBrandModel && !prefersSaasModel) {
      bmScore = 92;
      bmReasons.push('Consumer repeat brand/consumable model directly matches fund business-model preferences.');
    } else if (prefersConsumerBrandModel && prefersSaasModel) {
      bmScore = 84;
      bmReasons.push('Repeat consumable brand archetype fits diversified consumer/software preferences.');
    } else if (prefersSaasModel && !prefersConsumerBrandModel) {
      bmScore = 22;
      bmReasons.push('Mandate explicitly prioritizes recurring Enterprise SaaS / software models rather than physical consumer CPG.');
    } else if (prefersDeepTechModel && !prefersConsumerBrandModel) {
      bmScore = 26;
      bmReasons.push('Mandate prioritizes deep-tech hardware/IP rather than physical consumer CPG.');
    } else {
      bmScore = 80;
      bmReasons.push('Repeat consumable archetype is compatible subject to audited unit contribution.');
    }
  } else if (archetype === 'b2b_saas' || archetype === 'fintech_infra') {
    if (prefersSaasModel) {
      bmScore = 92;
      bmReasons.push('Recurring B2B software/infrastructure archetype directly matches fund preferences.');
    } else if (dnaParams?.strategyType === 'consumer_specialist' || (prefersConsumerBrandModel && !prefersSaasModel)) {
      bmScore = 25;
      bmReasons.push('Mandate focuses on consumer brands/consumables rather than enterprise B2B software.');
    } else {
      bmScore = 84;
      bmReasons.push('High-margin recurring software archetype fits institutional VC preferences.');
    }
  } else if (archetype === 'deep_tech_hardware') {
    if (prefersDeepTechModel) {
      bmScore = 90;
      bmReasons.push('Deep-tech hardware archetype directly matches mandate preferences.');
    } else if (prefersSaasModel || prefersConsumerBrandModel) {
      bmScore = 36;
      bmReasons.push('Hardware capex & margin profile diverges from software/consumer-brand business-model mandate.');
    } else {
      bmScore = 72;
      bmReasons.push('Hardware archetype requires IP and gross-margin verification.');
    }
  } else {
    bmScore = 76;
    bmReasons.push(`Archetype (${archetype.replace(/_/g, ' ')}) requires primary unit-economics verification against mandate.`);
  }

  // Gross margin floor evaluation (strictly zero fabrication if UE is uncomputed!)
  const hasObservedUe = Boolean(
    unitEconomics && unitEconomics.input.netOrderValue > 0 && unitEconomics.input.grossMarginPct > 0
  );
  if (hasObservedUe && unitEconomics) {
    const obsGm = unitEconomics.input.grossMarginPct;
    if (obsGm >= gmFloor) {
      bmScore = clamp(bmScore + 6);
      bmReasons.push(`Observed gross margin (${obsGm}%) clears fund floor (>= ${gmFloor}%).`);
    } else if (obsGm >= gmFloor - 8) {
      bmScore = clamp(bmScore - 10);
      bmReasons.push(`Observed gross margin (${obsGm}%) sits marginally below fund floor (${gmFloor}%).`);
    } else {
      bmScore = clamp(bmScore - 28);
      bmReasons.push(`Observed gross margin (${obsGm}%) breaches fund gross-margin floor (>= ${gmFloor}%).`);
    }
  } else {
    // Structural feasibility check against GM floor (without inventing any numeric GM)
    if (archetype === 'consumer_repeat_cpg' && gmFloor >= 70) {
      bmScore = clamp(bmScore - 14);
      bmReasons.push(
        `Fund requires >= ${gmFloor}% software-grade gross margin floor, which structurally conflicts with physical CPG COGS and packaging economics (actual GM unknown until audited).`
      );
    } else if (archetype === 'deep_tech_hardware' && gmFloor >= 65) {
      bmScore = clamp(bmScore - 12);
      bmReasons.push(
        `Fund requires >= ${gmFloor}% gross margin floor, creating structural friction for hardware BOM economics (actual GM unknown).`
      );
    } else {
      bmReasons.push(`Actual gross margin is currently unknown; must clear >= ${gmFloor}% mandate floor in data room.`);
    }
  }

  const bmStatus: MandateDimensionCheckV5['status'] =
    bmScore >= 75 ? 'aligned' : bmScore >= 50 ? 'partial' : 'misaligned';

  const businessModelCheck: MandateDimensionCheckV5 = {
    dimension: 'business_model',
    label: 'Business Model & Gross Margin Floor',
    status: bmStatus,
    score: bmScore,
    weightPct: 15,
    mandateRule: `${bmPrefs.length > 0 ? bmPrefs.slice(0, 3).join(', ') : 'Venture-grade compounding economics'} · GM floor >= ${gmFloor}%`,
    industryObserved: `${archetype.replace(/_/g, ' ')} · GM ${hasObservedUe && unitEconomics ? `${unitEconomics.input.grossMarginPct}%` : 'UNKNOWN (unverified)'}`,
    impactOnVerdict: bmReasons.join(' '),
  };

  /* ------------------------------------------------------------------------ */
  /* Aggregate Weighted Fit Score, Verdict & Fund-Specific IC Synthesis       */
  /* ------------------------------------------------------------------------ */
  const dimensionChecks: MandateDimensionCheckV5[] = [
    sectorCheck,
    geographyCheck,
    stageCheck,
    checkAndValCheck,
    businessModelCheck,
    exclusionsCheck,
  ];

  // Weights sum strictly to 100 (25 + 20 + 15 + 15 + 15 + 10 = 100)
  const rawWeightedScore = clamp(
    dimensionChecks.reduce((acc, d) => acc + d.score * (d.weightPct / 100), 0)
  );
  const overallFitScore = excludedByMandate ? Math.min(rawWeightedScore, 18) : rawWeightedScore;

  const alignmentVerdict: MandateAlignmentReportV5['alignmentVerdict'] =
    excludedByMandate || overallFitScore < 35
      ? 'outside_mandate'
      : overallFitScore >= 75
        ? 'strong_mandate_fit'
        : overallFitScore >= 55
          ? 'conditional_mandate_fit'
          : 'weak_mandate_fit';

  const recommendedAction: MandateAlignmentReportV5['recommendedAction'] =
    alignmentVerdict === 'strong_mandate_fit'
      ? 'lead_deep_diligence'
      : alignmentVerdict === 'conditional_mandate_fit'
        ? 'conditional_pilot_diligence'
        : alignmentVerdict === 'weak_mandate_fit'
          ? 'monitor_for_inflection'
          : 'pass_outside_mandate';

  const misalignedDims = dimensionChecks.filter(
    (d) => d.status === 'misaligned' || d.status === 'excluded'
  );

  let verdictOverrideReason: string | undefined;
  if (excludedByMandate) {
    verdictOverrideReason = `HARD MANDATE VETO (${fundName}): ${industry} triggers explicit fund exclusion (${exclusionReasons.join('; ')}). Investability verdict overridden to not_investable for this fund.`;
  } else if (alignmentVerdict === 'outside_mandate') {
    verdictOverrideReason = `OUTSIDE FUND MANDATE (${fundName}, Fit ${overallFitScore}/100): Severe misalignment across ${misalignedDims.map((d) => d.label).join(', ')}. Investability verdict overridden to not_investable for this fund.`;
  } else if (alignmentVerdict === 'weak_mandate_fit') {
    verdictOverrideReason = `WEAK MANDATE FIT (${fundName}, Fit ${overallFitScore}/100): Misalignment across ${misalignedDims.map((d) => d.label).join(', ')} caps investability verdict at monitor_only unless IC grants an explicit mandate exception.`;
  }

  let partnerHeadline: string;
  if (excludedByMandate) {
    partnerHeadline = `Pass — Excluded by Mandate (${overallFitScore}/100) for ${fundName}: ${industry} (${geography}) violates explicit anti-thesis exclusion (${exclusionReasons[0]}) and mismatches ${mandateGeoList.join('/')} · ${currencySymbol}${effectiveCheckSize} ${unitLabel} ${mandateStageTexts.join('/')} deployment.`;
  } else if (alignmentVerdict === 'outside_mandate') {
    partnerHeadline = `Pass — Outside Mandate (${overallFitScore}/100) for ${fundName}: ${industry} (${geography}) fails core fit across ${misalignedDims.slice(0, 3).map((d) => d.label).join(', ')} relative to ${currencySymbol}${effectiveCheckSize} ${unitLabel} ${mandateStageTexts.join('/')} mandate.`;
  } else if (alignmentVerdict === 'weak_mandate_fit') {
    partnerHeadline = `Monitor Only — Weak Mandate Fit (${overallFitScore}/100) for ${fundName}: ${industry} (${geography}) shows structural friction on ${misalignedDims.slice(0, 2).map((d) => d.label).join(' & ')} — hold unless IC approves an exception.`;
  } else if (alignmentVerdict === 'conditional_mandate_fit') {
    partnerHeadline = `Conditional Mandate Fit (${overallFitScore}/100) for ${fundName}: ${industry} (${geography}) fits ${mandateGeoList.join('/')} ${mandateStageTexts.join('/')} scope (${currencySymbol}${effectiveCheckSize} ${unitLabel} check), subject to resolving partial gaps on ${dimensionChecks.filter((d) => d.status !== 'aligned').slice(0, 2).map((d) => d.label).join(' & ') || 'unit economics'}.`;
  } else {
    partnerHeadline = `Strong Mandate Fit (${overallFitScore}/100) for ${fundName}: ${industry} (${geography}) aligns directly with ${mandateStageTexts.join('/')} ${mandateGeoList.join('/')} thesis (${currencySymbol}${effectiveCheckSize} ${unitLabel} check @ ${currencySymbol}${valCap} ${unitLabel} cap) — prioritize primary cohort & margin diligence.`;
  }

  // Generate 4 concrete, fund-specific IC focus points tailored to THIS mandate
  const tailoredIcFocusPoints: string[] = [];
  if (excludedByMandate || alignmentVerdict === 'outside_mandate') {
    tailoredIcFocusPoints.push(
      `LP Mandate Governance (${fundName}): ${excludedByMandate ? `Why allocate partner time to an explicitly excluded category (${exclusionReasons[0]})?` : `Does ${industry} violate ${fundName}'s LP-approved sector (${explicitSectorList.slice(0, 2).join(', ')}) and geography (${mandateGeoList.join(', ')}) mandate?`}`
    );
    tailoredIcFocusPoints.push(
      `Deployment & Scale Reality: Can ${industry} (${geography}) absorb a ${currencySymbol}${effectiveCheckSize} ${unitLabel} ${mandateStageTexts.join('/')} cheque at <= ${currencySymbol}${valCap} ${unitLabel} valuation and still return ${moicHurdle}x+ to a ${currencySymbol}${dnaParams?.fundSize ?? fundParameters.fundSize} ${unitLabel} fund?`
    );
    tailoredIcFocusPoints.push(
      `Margin & Business-Model Mismatch: How would ${archetype.replace(/_/g, ' ')} economics satisfy ${fundName}'s >= ${gmFloor}% gross-margin floor and preferred business model (${bmPrefs.slice(0, 2).join(', ') || 'core mandate model'})?`
    );
    tailoredIcFocusPoints.push(
      `Opportunity Cost Discipline: Should IC formally log "${industry}" as pass_outside_mandate and redirect diligence bandwidth to in-mandate ${explicitSectorList[0] || 'core'} opportunities in ${mandateGeoList[0] || 'core geography'}?`
    );
  } else {
    tailoredIcFocusPoints.push(
      `Entry Pricing & Ownership (${fundName}): Can lead candidates in ${industry} be priced at or below our ${currencySymbol}${valCap} ${unitLabel} entry cap for a ${currencySymbol}${effectiveCheckSize} ${unitLabel} ${mandateStageTexts.join('/')} cheque to clear ${moicHurdle}x+ target returns?`
    );
    tailoredIcFocusPoints.push(
      `Gross Margin Floor Verification: Do audited SKU/account P&Ls in ${industry} clear ${fundName}'s >= ${gmFloor}% gross-margin floor after channel commissions, fulfilment/inference COGS, and returns/churn?`
    );
    tailoredIcFocusPoints.push(
      `Domestic ${formatRegionSet(observedGeoRegions)} Repeat & Channel Economics: Does full-price 12-month cohort retention in ${geography} sustain >= 3.0x blended LTV:CAC without perpetual discounting or paid-ad dependence?`
    );
    tailoredIcFocusPoints.push(
      `Stage & Diligence Actionability: Across ${companies.length} discovered candidate(s), which team combines verified defensibility (IP, organic pull, or workflow lock-in) with immediate ${mandateStageTexts.join('/')} round readiness for ${fundName}?`
    );
  }

  return {
    evaluatedAt: new Date().toISOString(),
    fundName,
    currency,
    overallFitScore,
    alignmentVerdict,
    excludedByMandate,
    exclusionReasons,
    recommendedAction,
    partnerHeadline,
    dimensionChecks,
    tailoredIcFocusPoints: tailoredIcFocusPoints.slice(0, 4),
    verdictOverrideReason,
  };
}

/* -------------------------------------------------------------------------- */
/* Canonical Mandate + Devil's Advocate Investability Verdict Gate (V5)       */
/* Single source of truth shared across thesisGenerator, thesisRefiner,       */
/* primaryDocIngestV5, and /api/assassinate so mandate vetoes can NEVER be    */
/* bypassed or contradicted across tabs.                                      */
/* -------------------------------------------------------------------------- */

const VERDICT_SEVERITY_RANK: Record<InvestabilityVerdictV4, number> = {
  not_investable: 0,
  monitor_only: 1,
  investable_conditional: 2,
  investable_high_conviction: 3,
};

const RANK_TO_INVESTABILITY_VERDICT: InvestabilityVerdictV4[] = [
  'not_investable',
  'monitor_only',
  'investable_conditional',
  'investable_high_conviction',
];

export function applyMandateAndDevilsAdvocateVerdictGate(params: {
  assassination: ThesisAssassinationReportV4;
  mandateAlignment?: MandateAlignmentReportV5 | null;
  devilsAdvocate?: DevilsAdvocateReviewV5 | null;
}): {
  effectiveVerdict: InvestabilityVerdictV4;
  effectiveAssassination: ThesisAssassinationReportV4;
  downgradedByMandate: boolean;
} {
  const { assassination, mandateAlignment, devilsAdvocate } = params;
  const baseRank = VERDICT_SEVERITY_RANK[assassination.investabilityVerdict] ?? 2;
  let cappedRank = baseRank;

  // Devil's Advocate pre-finalization gate
  if (devilsAdvocate?.verdictImpact === 'downgraded_to_not_investable') {
    cappedRank = Math.min(cappedRank, 0);
  } else if (devilsAdvocate?.verdictImpact === 'capped_at_monitor_only') {
    cappedRank = Math.min(cappedRank, 1);
  } else if (devilsAdvocate?.verdictImpact === 'conditional_with_gates') {
    cappedRank = Math.min(cappedRank, 2);
  }

  // Mandate Alignment hard veto / cap gate
  if (mandateAlignment?.excludedByMandate || mandateAlignment?.alignmentVerdict === 'outside_mandate') {
    cappedRank = 0;
  } else if (mandateAlignment?.alignmentVerdict === 'weak_mandate_fit') {
    cappedRank = Math.min(cappedRank, 1);
  } else if (mandateAlignment?.alignmentVerdict === 'conditional_mandate_fit') {
    cappedRank = Math.min(cappedRank, 2);
  }

  const effectiveVerdict = RANK_TO_INVESTABILITY_VERDICT[cappedRank];
  const downgradedByMandate =
    cappedRank < baseRank ||
    Boolean(mandateAlignment?.excludedByMandate) ||
    mandateAlignment?.alignmentVerdict === 'outside_mandate';

  if (!downgradedByMandate) {
    return { effectiveVerdict, effectiveAssassination: assassination, downgradedByMandate: false };
  }

  const fundLabel = mandateAlignment?.fundName || 'Active VC Mandate';
  const overrideNote =
    mandateAlignment?.verdictOverrideReason ||
    (mandateAlignment
      ? `Mandate alignment (${mandateAlignment.alignmentVerdict}, ${mandateAlignment.overallFitScore}/100) for ${fundLabel} caps investability verdict at ${effectiveVerdict}.`
      : `Devil's Advocate skepticism (${devilsAdvocate?.overallSkepticismScore ?? 'n/a'}/100) caps investability verdict at ${effectiveVerdict}.`);

  const updatedFatalFlaws = mandateAlignment?.excludedByMandate
    ? Array.from(
        new Set([
          ...mandateAlignment.exclusionReasons.map((r) => `[mandate_exclusion] ${r}`),
          ...assassination.fatalFlaws,
        ])
      )
    : mandateAlignment?.alignmentVerdict === 'outside_mandate'
      ? Array.from(new Set([`[outside_mandate] ${overrideNote}`, ...assassination.fatalFlaws]))
      : assassination.fatalFlaws;

  const baseRationale = assassination.verdictRationale.includes('Prior sector assassination rationale:')
    ? assassination.verdictRationale.split('Prior sector assassination rationale:').pop()!.trim()
    : assassination.verdictRationale;

  const effectiveAssassination: ThesisAssassinationReportV4 = {
    ...assassination,
    investabilityVerdict: effectiveVerdict,
    doNotInvest: effectiveVerdict === 'not_investable',
    convictionDowngraded: true,
    revisedConviction:
      effectiveVerdict === 'not_investable'
        ? `DO NOT INVEST (Pass — ${
            mandateAlignment?.excludedByMandate
              ? `Excluded by Fund Mandate for ${fundLabel}`
              : mandateAlignment?.alignmentVerdict === 'outside_mandate'
                ? `Outside Fund Mandate for ${fundLabel}`
                : "Downgraded by Devil's Advocate Gate"
          })`
        : effectiveVerdict === 'monitor_only'
          ? `Monitor Only (Capped by ${
              mandateAlignment
                ? `Weak Mandate Fit — ${mandateAlignment.overallFitScore}/100 for ${fundLabel}`
                : "Devil's Advocate Gate"
            })`
          : assassination.revisedConviction,
    verdictRationale: `${overrideNote} Prior sector assassination rationale: ${baseRationale}`,
    fatalFlaws: updatedFatalFlaws,
  };

  return { effectiveVerdict, effectiveAssassination, downgradedByMandate: true };
}
