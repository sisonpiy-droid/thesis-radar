// Project Ascension V4 — 23-Category Source Registry, Industry-Aware Source Router,
// Lawful Public Research Adapters & Press-Release Syndication Deduplicator.
//
// Core Guarantees:
//  1. 23 explicit source categories with epistemic provenance & honest access declarations.
//  2. GitHub & Hacker News are STRICTLY restricted to software/AI/devtools/tech verticals —
//     NEVER routed as consumer demand proxies for pet nutrition, jewellery, CPG, or retail.
//  3. Lawful unauthenticated public adapters (OpenAlex, CrossRef, SEC EDGAR, public RSS,
//     SSRF-guarded HTML) plus credential-gated adapters (Tavily, Exa, Harmonic, Tracxn,
//     PitchBook, Dealroom) that honestly report 'unconnected' when keys are absent.
//  4. Press-release syndication deduplication collapses syndicated copies into 1 independent source.

import crypto from 'node:crypto';
import { getRelationalDb } from '../platform/db';
import { cachedDeduplicatedFetch } from '../platform/perfCache';
import {
  assertSafeExternalUrl,
  extractCanonicalReadableText,
  safeFetchExternal,
} from '../platform/ssrf';
import { ensureOrgExists } from '../platform/store';
import type { RequestPrincipal } from '../platform/types';
import { harvestGithubSearch, harvestHackerNewsShowHn } from './sourceAdapters';
import type {
  IndustryVerticalV4,
  RetrievedSourceItemV4,
  SourceCategoryIdV4,
  SourceCategorySpecV4,
  SourceRoutingPlanV4,
  SyndicationDeduplicationResultV4,
  SyndicationGroupV4,
} from './v4Types';

export type {
  IndustryVerticalV4,
  RetrievedSourceItemV4,
  SourceCategoryIdV4,
  SourceCategorySpecV4,
  SourceRoutingPlanV4,
  SyndicationDeduplicationResultV4,
  SyndicationGroupV4,
};

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/* -------------------------------------------------------------------------- */
/* 1. 23-Category Institutional Source Registry                               */
/* -------------------------------------------------------------------------- */

export const SOURCE_CATEGORIES_V4: SourceCategorySpecV4[] = [
  {
    id: 'regulatory_filings',
    label: 'Regulatory & Statutory Filings',
    description: 'Audited statutory filings (SEC EDGAR 10-K/S-1, MCA RoC, Companies House, regulatory registers).',
    defaultEpistemicClass: 'independently_verified_fact',
    defaultReliability: 95,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['SEC EDGAR EFTS', 'MCA RoC', 'Companies House'],
    requiredEnvVars: [],
    signalLimitations: 'Lagging by fiscal year; private early-stage companies may have delayed filings.',
  },
  {
    id: 'public_company_disclosures',
    label: 'Public Peer Disclosures & Earnings',
    description: 'Listed comparator annual reports, DRHPs, investor presentations, and quarterly earnings releases.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 90,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['SEC EDGAR', 'NSE/BSE Filings', 'IR Websites'],
    requiredEnvVars: [],
    signalLimitations: 'Public peers are typically more mature than seed-stage startups; adjust margins & multiples.',
  },
  {
    id: 'government_statistics',
    label: 'Government & Official Statistics',
    description: 'Official demographic, household consumption, trade, and macro datasets (Census, MOSPI, RBI, BLS).',
    defaultEpistemicClass: 'independently_verified_fact',
    defaultReliability: 92,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['MOSPI', 'RBI', 'US Census / BLS', 'World Bank'],
    requiredEnvVars: [],
    signalLimitations: 'Macro aggregations rarely isolate narrow sub-segments or premium brand penetration.',
  },
  {
    id: 'academic_research',
    label: 'Peer-Reviewed Academic & Scientific Literature',
    description: 'Open-access scientific, veterinary, clinical, economic, and engineering publications via OpenAlex & CrossRef.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 88,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['OpenAlex', 'CrossRef', 'PubMed', 'arXiv'],
    requiredEnvVars: [],
    signalLimitations: 'Measures scientific efficacy and macro behavior rather than commercial unit economics.',
  },
  {
    id: 'patents_ip',
    label: 'Patents & Intellectual Property Registers',
    description: 'Granted patents, published applications, and trademark filings (USPTO, WIPO, IP India).',
    defaultEpistemicClass: 'independently_verified_fact',
    defaultReliability: 91,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['USPTO PatentsView', 'WIPO', 'IP India'],
    requiredEnvVars: [],
    signalLimitations: 'Filing a patent does not guarantee enforceability or commercial customer demand.',
  },
  {
    id: 'industry_trade_associations',
    label: 'Industry & Trade Association Publications',
    description: 'Sector council whitepapers and standards bodies (GJEPC, AAFCO, NASSCOM, FICCI, IBEF).',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 74,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['GJEPC', 'NASSCOM', 'AAFCO', 'FICCI'],
    requiredEnvVars: [],
    signalLimitations: 'Trade bodies may publish optimistic growth projections to promote member interests.',
  },
  {
    id: 'market_research_reports',
    label: 'Secondary Market Research Reports',
    description: 'Analyst & consultancy market sizing summaries (Euromonitor, RedSeer, Bain, Gartner excerpts).',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 62,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tavily Web Search', 'Exa Search', 'Uploaded Report PDF'],
    requiredEnvVars: ['TAVILY_API_KEY'],
    signalLimitations: 'Often mix retail GMV with net revenue or blend unbranded commodities with branded segments.',
  },
  {
    id: 'company_websites_catalogues',
    label: 'Company Websites & Product Catalogues',
    description: 'SSRF-guarded direct inspection of company product lines, pricing pages, SKUs, and positioning.',
    defaultEpistemicClass: 'company_reported_information',
    defaultReliability: 72,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['SSRF-Guarded Direct HTTP', 'Firecrawl', 'Browserless'],
    requiredEnvVars: [],
    signalLimitations: 'Self-reported marketing positioning; never proves net revenue, margins, or cohort repeat.',
  },
  {
    id: 'ecommerce_marketplaces',
    label: 'E-Commerce Marketplaces & Category Listings',
    description: 'Public marketplace SKU pricing, pack sizes, category rankings, and assortment comparisons.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 65,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tavily Web Search', 'Exa Search', 'Authorized Export'],
    requiredEnvVars: ['TAVILY_API_KEY'],
    signalLimitations: 'Shows visible shelf pricing and SKU count; cannot prove profitable unit contribution.',
  },
  {
    id: 'quick_commerce_retail',
    label: 'Quick Commerce & Omnichannel Retail Checks',
    description: 'Dark-store availability, specialty retail distribution, and shelf price-pack architecture.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 64,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tavily Web Search', 'Primary Shelf Audit Upload'],
    requiredEnvVars: ['TAVILY_API_KEY'],
    signalLimitations: 'Presence on quick commerce never separates paid trial ads from organic replenishment.',
  },
  {
    id: 'customer_reviews_sentiment',
    label: 'Verified Buyer Reviews & Product Sentiment',
    description: 'Public consumer review patterns, complaint themes, B2B G2/Capterra reviews, and product defects.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 68,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tavily Web Search', 'Exa Search', 'Review Audit Upload'],
    requiredEnvVars: ['TAVILY_API_KEY'],
    signalLimitations: 'Susceptible to incentivized reviews; useful for failure-mode discovery, not retention math.',
  },
  {
    id: 'app_store_telemetry',
    label: 'Mobile App Store & Digital Usage Telemetry',
    description: 'App downloads, category rank trends, and active-user estimates from licensed telemetry vendors.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 66,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['SensorTower (Licensed)', 'Data.ai (Licensed)'],
    requiredEnvVars: ['APP_TELEMETRY_API_KEY'],
    signalLimitations: 'Downloads do not equal monetized retention; licensed API required.',
  },
  {
    id: 'social_community_signals',
    label: 'Niche Buyer Communities & Forums',
    description: 'Vertical buyer discussions (pet-owner forums, jewellery buyer communities, clinical forums).',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 55,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tavily Web Search', 'Exa Search'],
    requiredEnvVars: ['TAVILY_API_KEY'],
    signalLimitations: 'Vocal early-adopter bias; qualitative hypothesis signal only.',
  },
  {
    id: 'developer_code_ecosystems',
    label: 'Developer & Open-Source Code Ecosystems (Tech-Only)',
    description: 'GitHub repositories, commit cadence, package registries — STRICTLY tech/software/AI verticals ONLY.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 80,
    accessType: 'public_open',
    techVerticalOnly: true,
    exampleProviders: ['GitHub Public Search API'],
    requiredEnvVars: [],
    signalLimitations: 'Measures open-source developer interest ONLY; NEVER proves ARR or consumer demand.',
  },
  {
    id: 'tech_launch_communities',
    label: 'Tech Launch Communities (Tech-Only)',
    description: 'Hacker News Show HN / Launch HN — STRICTLY software/AI/devtools verticals ONLY.',
    defaultEpistemicClass: 'company_reported_information',
    defaultReliability: 62,
    accessType: 'public_open',
    techVerticalOnly: true,
    exampleProviders: ['HN Algolia Public API'],
    requiredEnvVars: [],
    signalLimitations: 'Tech-bubble launch visibility only; strictly excluded for consumer/offline verticals.',
  },
  {
    id: 'private_market_databases',
    label: 'Private Market & Startup Intelligence Databases',
    description: 'Licensed startup registries, funding rounds, investor maps, and exit comps.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 78,
    accessType: 'licensed_api',
    techVerticalOnly: false,
    exampleProviders: ['Tracxn', 'Harmonic', 'PitchBook', 'Dealroom'],
    requiredEnvVars: ['TRACXN_API_TOKEN', 'HARMONIC_API_KEY', 'PITCHBOOK_API_KEY', 'DEALROOM_API_KEY'],
    signalLimitations: 'Private valuations and revenue estimates require verification against statutory filings.',
  },
  {
    id: 'news_trade_press',
    label: 'Trade Press & Public RSS News Feeds',
    description: 'Sector news feeds, investigative journalism, and industry trade publications via public RSS/web.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 65,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['Public Sector RSS Feeds', 'Tavily News Search'],
    requiredEnvVars: [],
    signalLimitations: 'Frequently echoes unverified founder claims; cross-check against primary filings.',
  },
  {
    id: 'press_releases_syndication',
    label: 'Press Releases & Wire Syndications (Deduplicated)',
    description: 'Company PR wire distributions collapsed via syndication deduplication into 1 independent source.',
    defaultEpistemicClass: 'company_reported_information',
    defaultReliability: 45,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['PR Newswire / BusinessWire RSS', 'Syndication Deduplicator'],
    requiredEnvVars: [],
    signalLimitations: 'Self-reported PR; 20 syndicated reprints still count as strictly 1 company-reported source.',
  },
  {
    id: 'job_postings_hiring',
    label: 'Job Postings & Organisational Hiring Signals',
    description: 'Public careers pages revealing R&D, sales, store expansion, or supply-chain hiring shifts.',
    defaultEpistemicClass: 'company_reported_information',
    defaultReliability: 70,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['SSRF-Guarded Careers Pages', 'Harmonic (Licensed)'],
    requiredEnvVars: [],
    signalLimitations: 'Hiring intent can precede growth or reflect backfill/churn; verify headcount.',
  },
  {
    id: 'supply_chain_import_export',
    label: 'Supply Chain, Manufacturing & Trade Flows',
    description: 'Import/export customs flows, commodity input benchmarks (gold, whey, ingredients), contract makers.',
    defaultEpistemicClass: 'secondary_estimate',
    defaultReliability: 76,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['Trade Statistics', 'Public Commodity Benchmarks'],
    requiredEnvVars: [],
    signalLimitations: 'Macro input benchmarks do not capture brand-specific procurement scale or wastage.',
  },
  {
    id: 'pricing_channel_checks',
    label: 'Pricing Architecture & Margin-Stack Checks',
    description: 'Public MRP, discounting depth, distributor margin norms, and marketplace fee schedules.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 75,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['Public Fee Schedules', 'SSRF-Guarded Pricing Pages'],
    requiredEnvVars: [],
    signalLimitations: 'List prices exclude negotiated invoice rebates, promo co-funding, and RTV chargebacks.',
  },
  {
    id: 'litigation_enforcement_records',
    label: 'Regulatory Enforcement, Recalls & Litigation',
    description: 'Public product recalls, FDA/FSSAI notices, BIS compliance actions, and consumer court orders.',
    defaultEpistemicClass: 'independently_verified_fact',
    defaultReliability: 94,
    accessType: 'public_open',
    techVerticalOnly: false,
    exampleProviders: ['FDA/FSSAI Notices', 'SEC Enforcement', 'Public Court Notices'],
    requiredEnvVars: [],
    signalLimitations: 'High-signal downside counter-evidence; absence of records does not guarantee full compliance.',
  },
  {
    id: 'primary_fieldwork_uploads',
    label: 'Primary Fieldwork, Surveys & Founder Data Rooms',
    description: 'User-uploaded buyer surveys, channel interviews, audited financial statements, and cohort exports.',
    defaultEpistemicClass: 'primary_source_statement',
    defaultReliability: 88,
    accessType: 'user_primary_upload',
    techVerticalOnly: false,
    exampleProviders: ['Direct User Upload', 'Founder Data Portal'],
    requiredEnvVars: [],
    signalLimitations: 'Epistemic tier depends on document origin (audited filing vs founder spreadsheet).',
  },
];

export const SOURCE_CATEGORY_MAP_V4: Record<SourceCategoryIdV4, SourceCategorySpecV4> =
  Object.fromEntries(SOURCE_CATEGORIES_V4.map((c) => [c.id, c])) as Record<
    SourceCategoryIdV4,
    SourceCategorySpecV4
  >;

/* -------------------------------------------------------------------------- */
/* 2. Industry Classification & Industry-Aware Source Router                  */
/* -------------------------------------------------------------------------- */

export function classifyIndustryVerticalV4(industry: string, subSector = ''): IndustryVerticalV4 {
  const text = `${industry} ${subSector}`.toLowerCase();
  if (/\b(pet\b|dog\s+food|cat\s+food|veterinary|pet\s+nutrition|pet\s+care|kibble|pet\s+treats)\b/.test(text)) {
    return 'pet_nutrition';
  }
  if (/\b(jewel(?:lery|ry)|diamond|gold\s+retail|lab[- ]grown|bullion|fine\s+jewel|mangalsutra|carat|hallmark)\b/.test(text)) {
    return 'jewellery_luxury';
  }
  if (/\b(saas|software|b2b|devtools|developer|cloud|api|agent|cybersecurity|erp|crm|infra|workflow|ai\b|llm|open[- ]source)\b/.test(text)) {
    return 'tech_software';
  }
  if (/\b(fintech|payments?|banking|lending|insurtech|insurance|wealth|credit|treasury|upi|nbfc)\b/.test(text)) {
    return 'fintech';
  }
  if (/\b(health|clinic|pharma|biotech|diagnostic|medtech|hospital|telemedicine|medical\s+device)\b/.test(text)) {
    return 'healthcare_bio';
  }
  if (/\b(robotics|semiconductor|hardware|drone|photonics|aerospace|defense|deep\s*tech|quantum)\b/.test(text)) {
    return 'deep_tech_hardware';
  }
  if (/\b(climate|solar|battery|ev\b|electric\s+vehicle|grid|industrial|manufacturing|logistics|freight)\b/.test(text)) {
    return 'climate_industrial';
  }
  if (/\b(marketplace|aggregator|classifieds|booking|two[- ]sided)\b/.test(text)) {
    return 'marketplace';
  }
  if (/\b(snacks?|beverages?|drinks?|foods?|nutrition|nutraceuticals?|electrolytes?|hydration|kombucha|probiotics?|protein|dairy|chocolates?|condiments?|spices?|fmcg|beauty|skincare|hair\s*care|oral\s*care|home\s*care|cosmetics?|personal\s+care|d2c|consumer(?:\s+brands?)?|apparel|fashion|footwear|eyewear|athleisure|luggage|coffee|tea|supplements?|bab(?:y|ies)|wellness|toys?|kids?\s+play|home\s+decor|mattress(?:es)?|packaged)\b/.test(text)) {
    return 'consumer_cpg';
  }
  return 'general_venture';
}

export function isTechVerticalForDeveloperSources(vertical: IndustryVerticalV4): boolean {
  return vertical === 'tech_software' || vertical === 'deep_tech_hardware';
}

interface LicensedProviderSpec {
  providerKey: string;
  category: SourceCategoryIdV4;
  envVars: string[];
  label: string;
}

export const LICENSED_RESEARCH_PROVIDERS_V4: LicensedProviderSpec[] = [
  { providerKey: 'tavily_search', category: 'market_research_reports', envVars: ['TAVILY_API_KEY'], label: 'Tavily Web Research API' },
  { providerKey: 'exa_search', category: 'academic_research', envVars: ['EXA_API_KEY'], label: 'Exa Neural Research API' },
  { providerKey: 'firecrawl', category: 'company_websites_catalogues', envVars: ['FIRECRAWL_API_KEY'], label: 'Firecrawl Extraction API' },
  { providerKey: 'harmonic', category: 'private_market_databases', envVars: ['HARMONIC_API_KEY'], label: 'Harmonic Startup Intelligence' },
  { providerKey: 'tracxn', category: 'private_market_databases', envVars: ['TRACXN_API_TOKEN'], label: 'Tracxn Private Market API' },
  { providerKey: 'pitchbook', category: 'private_market_databases', envVars: ['PITCHBOOK_API_KEY'], label: 'PitchBook Data Feed' },
  { providerKey: 'dealroom', category: 'private_market_databases', envVars: ['DEALROOM_API_KEY'], label: 'Dealroom API' },
  { providerKey: 'app_store_telemetry', category: 'app_store_telemetry', envVars: ['APP_TELEMETRY_API_KEY'], label: 'App Store Telemetry (Licensed)' },
];

export function getLicensedAdapterStatuses(): Array<{
  providerKey: string;
  label: string;
  category: SourceCategoryIdV4;
  status: 'configured' | 'unconnected';
  missingEnvVars: string[];
  honestNote: string;
}> {
  return LICENSED_RESEARCH_PROVIDERS_V4.map((p) => {
    const missing = p.envVars.filter((v) => !process.env[v]?.trim());
    const configured = missing.length === 0;
    return {
      providerKey: p.providerKey,
      label: p.label,
      category: p.category,
      status: configured ? 'configured' : 'unconnected',
      missingEnvVars: missing,
      honestNote: configured
        ? `${p.label} credentials detected in environment.`
        : `Unconnected — set ${missing.join(', ')} to activate ${p.label}. Zero fabricated records returned.`,
    };
  });
}

export function routeSourcesForIndustry(
  industry: string,
  geography = 'Global',
  subSector = ''
): SourceRoutingPlanV4 {
  const vertical = classifyIndustryVerticalV4(industry, subSector);
  const isTech = isTechVerticalForDeveloperSources(vertical);

  const primaryByVertical: Record<IndustryVerticalV4, SourceCategoryIdV4[]> = {
    pet_nutrition: [
      'academic_research',
      'regulatory_filings',
      'public_company_disclosures',
      'company_websites_catalogues',
      'ecommerce_marketplaces',
      'quick_commerce_retail',
      'customer_reviews_sentiment',
      'pricing_channel_checks',
      'litigation_enforcement_records',
      'primary_fieldwork_uploads',
    ],
    jewellery_luxury: [
      'regulatory_filings',
      'public_company_disclosures',
      'industry_trade_associations',
      'supply_chain_import_export',
      'company_websites_catalogues',
      'pricing_channel_checks',
      'customer_reviews_sentiment',
      'government_statistics',
      'litigation_enforcement_records',
      'primary_fieldwork_uploads',
    ],
    consumer_cpg: [
      'public_company_disclosures',
      'regulatory_filings',
      'government_statistics',
      'company_websites_catalogues',
      'ecommerce_marketplaces',
      'quick_commerce_retail',
      'customer_reviews_sentiment',
      'pricing_channel_checks',
      'supply_chain_import_export',
      'primary_fieldwork_uploads',
    ],
    tech_software: [
      'public_company_disclosures',
      'regulatory_filings',
      'developer_code_ecosystems',
      'tech_launch_communities',
      'company_websites_catalogues',
      'customer_reviews_sentiment',
      'academic_research',
      'job_postings_hiring',
      'pricing_channel_checks',
      'primary_fieldwork_uploads',
    ],
    fintech: [
      'regulatory_filings',
      'government_statistics',
      'public_company_disclosures',
      'litigation_enforcement_records',
      'company_websites_catalogues',
      'pricing_channel_checks',
      'news_trade_press',
      'job_postings_hiring',
      'primary_fieldwork_uploads',
    ],
    healthcare_bio: [
      'academic_research',
      'regulatory_filings',
      'patents_ip',
      'litigation_enforcement_records',
      'public_company_disclosures',
      'company_websites_catalogues',
      'government_statistics',
      'primary_fieldwork_uploads',
    ],
    deep_tech_hardware: [
      'academic_research',
      'patents_ip',
      'developer_code_ecosystems',
      'regulatory_filings',
      'supply_chain_import_export',
      'public_company_disclosures',
      'company_websites_catalogues',
      'primary_fieldwork_uploads',
    ],
    marketplace: [
      'public_company_disclosures',
      'regulatory_filings',
      'company_websites_catalogues',
      'customer_reviews_sentiment',
      'pricing_channel_checks',
      'app_store_telemetry',
      'news_trade_press',
      'primary_fieldwork_uploads',
    ],
    climate_industrial: [
      'government_statistics',
      'regulatory_filings',
      'academic_research',
      'patents_ip',
      'supply_chain_import_export',
      'public_company_disclosures',
      'company_websites_catalogues',
      'primary_fieldwork_uploads',
    ],
    general_venture: [
      'regulatory_filings',
      'public_company_disclosures',
      'academic_research',
      'government_statistics',
      'company_websites_catalogues',
      'news_trade_press',
      'pricing_channel_checks',
      'primary_fieldwork_uploads',
    ],
  };

  const primaryCategories = primaryByVertical[vertical];
  const excludedCategories: SourceRoutingPlanV4['excludedCategories'] = [];

  if (!isTech) {
    excludedCategories.push(
      {
        category: 'developer_code_ecosystems',
        reason: `Strictly excluded for "${industry}" (${vertical}): GitHub stars/repos are developer telemetry, NEVER a consumer or non-tech demand proxy.`,
      },
      {
        category: 'tech_launch_communities',
        reason: `Strictly excluded for "${industry}" (${vertical}): Hacker News Show HN is a software launch community, NEVER a consumer or offline-trade demand proxy.`,
      }
    );
  }

  const excludedSet = new Set(excludedCategories.map((e) => e.category));
  const primarySet = new Set(primaryCategories);
  const secondaryCategories = SOURCE_CATEGORIES_V4.map((c) => c.id).filter(
    (id) => !primarySet.has(id) && !excludedSet.has(id)
  );

  const plannedAdapters: string[] = [
    'openalex_academic',
    'crossref_scholarly',
    'sec_edgar_filings',
    'public_rss_news',
    'ssrf_company_metadata',
  ];
  if (isTech) {
    plannedAdapters.push('github_tech_only', 'hn_tech_only');
  }
  if (process.env.TAVILY_API_KEY?.trim()) {
    plannedAdapters.push('tavily_search');
  }
  if (process.env.EXA_API_KEY?.trim()) {
    plannedAdapters.push('exa_search');
  }

  const unconnectedLicensedProviders = getLicensedAdapterStatuses()
    .filter((p) => p.status === 'unconnected')
    .map((p) => ({
      providerKey: p.providerKey,
      category: p.category,
      missingEnvVars: p.missingEnvVars,
      honestNote: p.honestNote,
    }));

  return {
    industry,
    geography,
    vertical,
    isTechVertical: isTech,
    primaryCategories,
    secondaryCategories,
    excludedCategories,
    plannedAdapters,
    unconnectedLicensedProviders,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Press-Release Syndication Deduplicator                                  */
/* -------------------------------------------------------------------------- */

const PR_WIRE_MARKERS = [
  'pr newswire',
  'prnewswire',
  'business wire',
  'businesswire',
  'globenewswire',
  'accesswire',
  'ein presswire',
  'ani news',
  'pti news',
  'yahoo finance',
  'marketwatch',
  'benzinga',
  'morningstar wire',
  'streetinsider',
  'prweb',
  'newswire',
];

function normalizeForShingling(text: string): string {
  return text
    .toLowerCase()
    .replace(/^(pr\s+newswire|business\s+wire|globenewswire|ani|pti)\s*[:–—-]\s*/i, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildTokenShingles(text: string, k = 3): Set<string> {
  const tokens = normalizeForShingling(text)
    .split(' ')
    .filter((t) => t.length >= 2);
  const shingles = new Set<string>();
  if (tokens.length === 0) return shingles;
  if (tokens.length < k) {
    shingles.add(tokens.join(' '));
    return shingles;
  }
  for (let i = 0; i <= tokens.length - k; i += 1) {
    shingles.add(tokens.slice(i, i + k).join(' '));
  }
  return shingles;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const x of a) {
    if (b.has(x)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function detectWireOrigin(item: RetrievedSourceItemV4): string | undefined {
  const hay = `${item.publisher} ${item.title} ${item.excerpt} ${item.url}`.toLowerCase();
  for (const marker of PR_WIRE_MARKERS) {
    if (hay.includes(marker)) return marker;
  }
  return undefined;
}

function daysApart(d1?: string, d2?: string): number {
  const t1 = d1 ? Date.parse(d1) : NaN;
  const t2 = d2 ? Date.parse(d2) : NaN;
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.abs(t1 - t2) / 86_400_000;
}

/**
 * Collapses syndicated press releases and duplicate wire reprints into a single
 * independent source group so 5 reprints of the same announcement NEVER inflate
 * corroboration or independent source counts.
 */
export function deduplicateSyndicatedSources(
  items: RetrievedSourceItemV4[]
): SyndicationDeduplicationResultV4 {
  if (items.length === 0) {
    return {
      canonicalItems: [],
      allItemsTagged: [],
      syndicationGroups: [],
      totalRawCount: 0,
      independentSourceCount: 0,
      collapsedDuplicateCount: 0,
    };
  }

  // Sort by highest reliability, then earliest publishedDate so canonical copy is the strongest primary one
  const sorted = [...items].sort((a, b) => {
    if (b.reliabilityScore !== a.reliabilityScore) return b.reliabilityScore - a.reliabilityScore;
    return a.publishedDate.localeCompare(b.publishedDate);
  });

  const groups: Array<{
    groupId: string;
    canonical: RetrievedSourceItemV4;
    canonicalTitleShingles: Set<string>;
    canonicalBodyShingles: Set<string>;
    canonicalNormalizedTitle: string;
    wireOrigin?: string;
    members: RetrievedSourceItemV4[];
  }> = [];

  for (const item of sorted) {
    const titleNorm = normalizeForShingling(item.title);
    const titleShingles = buildTokenShingles(item.title, 2);
    const bodyShingles = buildTokenShingles(`${item.title} ${item.excerpt.slice(0, 320)}`, 3);
    const itemWire = detectWireOrigin(item);

    let matchedGroup = groups.find((g) => {
      if (g.canonical.contentHash === item.contentHash) return true;
      if (g.canonical.url && item.url && g.canonical.url.toLowerCase() === item.url.toLowerCase()) return true;
      if (g.canonicalNormalizedTitle.length >= 16 && g.canonicalNormalizedTitle === titleNorm) return true;

      const titleSim = jaccardSimilarity(g.canonicalTitleShingles, titleShingles);
      const bodySim = jaccardSimilarity(g.canonicalBodyShingles, bodyShingles);
      const closeInTime = daysApart(g.canonical.publishedDate, item.publishedDate) <= 14;
      const eitherPrWire =
        Boolean(itemWire || g.wireOrigin) ||
        item.category === 'press_releases_syndication' ||
        g.canonical.category === 'press_releases_syndication';

      if (closeInTime && titleSim >= 0.62) return true;
      if (closeInTime && bodySim >= 0.45) return true;
      if (eitherPrWire && closeInTime && (titleSim >= 0.45 || bodySim >= 0.32)) return true;
      return false;
    });

    if (matchedGroup) {
      matchedGroup.members.push(item);
      if (!matchedGroup.wireOrigin && itemWire) {
        matchedGroup.wireOrigin = itemWire;
      }
    } else {
      const groupId = `syng_${crypto.createHash('sha256').update(`${titleNorm}|${item.contentHash}`).digest('hex').slice(0, 10)}`;
      groups.push({
        groupId,
        canonical: item,
        canonicalTitleShingles: titleShingles,
        canonicalBodyShingles: bodyShingles,
        canonicalNormalizedTitle: titleNorm,
        wireOrigin: itemWire,
        members: [item],
      });
    }
  }

  const canonicalItems: RetrievedSourceItemV4[] = [];
  const allItemsTagged: RetrievedSourceItemV4[] = [];
  const syndicationGroups: SyndicationGroupV4[] = [];

  for (const g of groups) {
    const canonicalTagged: RetrievedSourceItemV4 = {
      ...g.canonical,
      syndicationGroupId: g.groupId,
      isSyndicatedCopy: false,
    };
    canonicalItems.push(canonicalTagged);
    allItemsTagged.push(canonicalTagged);

    for (const member of g.members.slice(1)) {
      allItemsTagged.push({
        ...member,
        syndicationGroupId: g.groupId,
        isSyndicatedCopy: true,
      });
    }

    if (g.members.length > 1) {
      syndicationGroups.push({
        groupId: g.groupId,
        canonicalSourceId: g.canonical.id,
        canonicalTitle: g.canonical.title,
        canonicalPublisher: g.canonical.publisher,
        duplicateCount: g.members.length - 1,
        memberSourceIds: g.members.map((m) => m.id),
        wireOriginDetected: g.wireOrigin,
      });
    }
  }

  return {
    canonicalItems,
    allItemsTagged,
    syndicationGroups,
    totalRawCount: items.length,
    independentSourceCount: canonicalItems.length,
    collapsedDuplicateCount: items.length - canonicalItems.length,
  };
}

/* -------------------------------------------------------------------------- */
/* 4. Lawful Unauthenticated Public Adapters + Credentialed API Adapters      */
/* -------------------------------------------------------------------------- */

function hashContent(parts: string[]): string {
  return crypto.createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 24);
}

const DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS = 6_000;
const DEFAULT_LICENSED_ADAPTER_TIMEOUT_MS = 7_500;
const CACHE_TTL_ACADEMIC_MS = 15 * 60_000;
const CACHE_TTL_FILINGS_MS = 10 * 60_000;
const CACHE_TTL_RSS_MS = 5 * 60_000;
const CACHE_TTL_METADATA_MS = 10 * 60_000;
const CACHE_TTL_FIRECRAWL_MS = 10 * 60_000;
const CACHE_TTL_LICENSED_MS = 8 * 60_000;
const CACHE_TTL_TECH_MS = 10 * 60_000;

const fetchImplScopeIds = new WeakMap<FetchLike, number>();
let nextFetchImplScopeId = 1;

function getFetchScopeKey(fetchImpl?: FetchLike): string {
  if (!fetchImpl) return 'default';
  let id = fetchImplScopeIds.get(fetchImpl);
  if (!id) {
    id = nextFetchImplScopeId++;
    fetchImplScopeIds.set(fetchImpl, id);
  }
  return `custom_${id}`;
}

function normalizeCacheQuery(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

function createBoundedTimeoutSignal(timeoutMs: number): { signal: AbortSignal; cleanup: () => void } {
  const boundedMs = Math.max(500, Math.min(30_000, Math.round(timeoutMs)));
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return { signal: AbortSignal.timeout(boundedMs), cleanup: () => undefined };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), boundedMs);
  return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
}

async function fetchJsonWithGuard(
  url: string,
  options: { timeoutMs?: number; headers?: Record<string, string>; fetchImpl?: FetchLike } = {}
): Promise<{ ok: boolean; status: number; body: string; finalUrl: string; error?: string }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS;
  if (options.fetchImpl) {
    const { signal, cleanup } = createBoundedTimeoutSignal(timeoutMs);
    try {
      const res = await options.fetchImpl(url, {
        method: 'GET',
        headers: options.headers,
        signal,
      });
      const body = await res.text();
      return {
        ok: res.ok,
        status: res.status,
        body,
        finalUrl: res.url || url,
        error: res.ok ? undefined : `HTTP ${res.status}`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        body: '',
        finalUrl: url,
        error: err instanceof Error ? err.message : 'Network error',
      };
    } finally {
      cleanup();
    }
  }
  const res = await safeFetchExternal(url, {
    timeoutMs,
    headers: options.headers,
  });
  return {
    ok: res.ok,
    status: res.status,
    body: res.body,
    finalUrl: res.finalUrl,
    error: res.error,
  };
}

/** OpenAlex Public Academic Works API (unauthenticated, polite mailto header) */
export async function searchOpenAlex(
  query: string,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{ items: RetrievedSourceItemV4[]; status: 'ok' | 'degraded'; note: string }> {
  const limit = Math.max(1, Math.min(10, opts?.limit ?? 4));
  const cacheKey = `src:openalex:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_ACADEMIC_MS,
    async () => {
      const minPubYear = Math.max(2020, new Date().getUTCFullYear() - 5);
      const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=from_publication_date:${minPubYear}-01-01&per-page=${limit}&sort=relevance_score:desc`;
      const res = await fetchJsonWithGuard(url, {
        timeoutMs: opts?.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS,
        headers: {
          'User-Agent': 'ThesisRadar-AscensionV4/4.0 (mailto:research@ascension-vc.local)',
          Accept: 'application/json',
        },
        fetchImpl: opts?.fetchImpl,
      });
      if (!res.ok) {
        return { items: [], status: 'degraded' as const, note: `OpenAlex returned ${res.error || res.status}.` };
      }
      try {
        const data = JSON.parse(res.body) as {
          results?: Array<{
            id?: string;
            doi?: string;
            title?: string;
            display_name?: string;
            publication_year?: number;
            publication_date?: string;
            cited_by_count?: number;
            abstract_inverted_index?: Record<string, number[]>;
            primary_location?: { source?: { display_name?: string }; landing_page_url?: string };
          }>;
        };
        const now = new Date().toISOString();
        const decodeInvertedAbstract = (inv?: Record<string, number[]>): string => {
          if (!inv || typeof inv !== 'object') return '';
          const words: Array<[number, string]> = [];
          for (const [token, positions] of Object.entries(inv)) {
            if (!Array.isArray(positions)) continue;
            for (const pos of positions) {
              if (typeof pos === 'number' && Number.isFinite(pos)) words.push([pos, token]);
            }
          }
          words.sort((a, b) => a[0] - b[0]);
          return words.map((w) => w[1]).join(' ').slice(0, 600);
        };
        const items: RetrievedSourceItemV4[] = (data.results ?? [])
          .filter((w) => Boolean(w.display_name || w.title))
          .slice(0, limit)
          .map((w) => {
            const title = String(w.display_name || w.title).trim();
            const link = w.doi || w.primary_location?.landing_page_url || w.id || url;
            const publisher = w.primary_location?.source?.display_name || 'OpenAlex Indexed Publication';
            const publishedDate =
              w.publication_date || (w.publication_year ? `${w.publication_year}-01-01` : now.slice(0, 10));
            const citations = Number(w.cited_by_count ?? 0);
            const abstractText = decodeInvertedAbstract(w.abstract_inverted_index);
            const excerpt = abstractText
              ? `${abstractText} (${publisher}, ${publishedDate}, ${citations} citations).`
              : `Academic paper "${title}" (${publisher}, ${publishedDate}, ${citations} citations).`;
            const contentHash = hashContent(['openalex', title, link]);
            return {
              id: `src_oa_${contentHash.slice(0, 10)}`,
              category: 'academic_research',
              adapterKey: 'openalex_academic',
              title,
              url: link,
              publisher,
              publishedDate,
              retrievedAt: now,
              excerpt,
              epistemicClass: 'primary_source_statement',
              verificationStatus: 'unverified_extracted',
              reliabilityScore: citations >= 20 ? 88 : 80,
              contentHash,
              metadata: { citedByCount: citations, doi: w.doi },
            };
          });
        return { items, status: 'ok' as const, note: `OpenAlex returned ${items.length} academic work(s).` };
      } catch {
        return { items: [], status: 'degraded' as const, note: 'OpenAlex returned unparseable JSON.' };
      }
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** CrossRef Public Scholarly Citation API */
export async function searchCrossRef(
  query: string,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{ items: RetrievedSourceItemV4[]; status: 'ok' | 'degraded'; note: string }> {
  const limit = Math.max(1, Math.min(10, opts?.limit ?? 4));
  const cacheKey = `src:crossref:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_ACADEMIC_MS,
    async () => {
      const minPubYear = Math.max(2020, new Date().getUTCFullYear() - 5);
      const url = `https://api.crossref.org/works?query=${encodeURIComponent(query)}&filter=from-pub-date:${minPubYear}&rows=${limit}`;
      const res = await fetchJsonWithGuard(url, {
        timeoutMs: opts?.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS,
        headers: {
          'User-Agent': 'ThesisRadar-AscensionV4/4.0 (mailto:research@ascension-vc.local)',
          Accept: 'application/json',
        },
        fetchImpl: opts?.fetchImpl,
      });
      if (!res.ok) {
        return { items: [], status: 'degraded' as const, note: `CrossRef returned ${res.error || res.status}.` };
      }
      try {
        const data = JSON.parse(res.body) as {
          message?: {
            items?: Array<{
              DOI?: string;
              URL?: string;
              title?: string[];
              publisher?: string;
              published?: { 'date-parts'?: number[][] };
              'is-referenced-by-count'?: number;
            }>;
          };
        };
        const now = new Date().toISOString();
        const items: RetrievedSourceItemV4[] = (data.message?.items ?? [])
          .filter((it) => Array.isArray(it.title) && it.title.length > 0)
          .slice(0, limit)
          .map((it) => {
            const title = String(it.title![0]).trim();
            const link = it.URL || (it.DOI ? `https://doi.org/${it.DOI}` : url);
            const publisher = it.publisher || 'CrossRef Indexed Publisher';
            const dp = it.published?.['date-parts']?.[0];
            const publishedDate = dp
              ? `${dp[0]}-${String(dp[1] || 1).padStart(2, '0')}-${String(dp[2] || 1).padStart(2, '0')}`
              : now.slice(0, 10);
            const refs = Number(it['is-referenced-by-count'] ?? 0);
            const excerpt = `CrossRef scholarly record "${title}" (${publisher}, ${publishedDate}, ${refs} citations).`;
            const contentHash = hashContent(['crossref', title, link]);
            return {
              id: `src_cr_${contentHash.slice(0, 10)}`,
              category: 'academic_research',
              adapterKey: 'crossref_scholarly',
              title,
              url: link,
              publisher,
              publishedDate,
              retrievedAt: now,
              excerpt,
              epistemicClass: 'primary_source_statement',
              verificationStatus: 'unverified_extracted',
              reliabilityScore: refs >= 10 ? 86 : 78,
              contentHash,
              metadata: { doi: it.DOI, citationCount: refs },
            };
          });
        return { items, status: 'ok' as const, note: `CrossRef returned ${items.length} scholarly work(s).` };
      } catch {
        return { items: [], status: 'degraded' as const, note: 'CrossRef returned unparseable JSON.' };
      }
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** SEC EDGAR Full-Text Search (EFTS) — Lawful Public Statutory Filings */
export async function searchSecEdgar(
  query: string,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{ items: RetrievedSourceItemV4[]; status: 'ok' | 'degraded'; note: string }> {
  const limit = Math.max(1, Math.min(8, opts?.limit ?? 4));
  const cacheKey = `src:sec_edgar:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_FILINGS_MS,
    async () => {
      const url = `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${query}"`)}&forms=10-K,S-1,20-F`;
      const res = await fetchJsonWithGuard(url, {
        timeoutMs: opts?.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS,
        headers: {
          'User-Agent': 'ThesisRadar-AscensionV4 ResearchBot research@ascension-vc.local',
          Accept: 'application/json',
        },
        fetchImpl: opts?.fetchImpl,
      });
      if (!res.ok) {
        return { items: [], status: 'degraded' as const, note: `SEC EDGAR EFTS returned ${res.error || res.status}.` };
      }
      try {
        const data = JSON.parse(res.body) as {
          hits?: {
            hits?: Array<{
              _id?: string;
              _source?: {
                display_names?: string[];
                form?: string;
                file_date?: string;
                adsh?: string;
                ciks?: string[];
              };
            }>;
          };
        };
        const now = new Date().toISOString();
        const hits = data.hits?.hits ?? [];
        const items: RetrievedSourceItemV4[] = hits.slice(0, limit).map((h) => {
          const src = h._source ?? {};
          const entityName = src.display_names?.[0] || 'SEC Registrant';
          const form = src.form || '10-K';
          const fileDate = src.file_date || now.slice(0, 10);
          const cik = src.ciks?.[0] ? String(src.ciks[0]).replace(/^0+/, '') : '';
          const adshClean = (src.adsh || '').replace(/-/g, '');
          const filingUrl =
            cik && adshClean
              ? `https://www.sec.gov/Archives/edgar/data/${cik}/${adshClean}/`
              : `https://www.sec.gov/edgar/search/#/q=${encodeURIComponent(query)}`;
          const title = `${entityName} — SEC Form ${form} (${fileDate})`;
          const excerpt = `Statutory SEC Form ${form} filing by ${entityName} filed ${fileDate} matching "${query}".`;
          const contentHash = hashContent(['sec_edgar', entityName, form, fileDate, src.adsh || '']);
          return {
            id: `src_sec_${contentHash.slice(0, 10)}`,
            category: 'regulatory_filings',
            adapterKey: 'sec_edgar_filings',
            title,
            url: filingUrl,
            publisher: 'U.S. Securities and Exchange Commission (EDGAR)',
            publishedDate: fileDate,
            retrievedAt: now,
            excerpt,
            epistemicClass: 'independently_verified_fact',
            verificationStatus: 'independently_verified',
            reliabilityScore: 95,
            contentHash,
            metadata: { form, adsh: src.adsh, cik },
          };
        });
        return { items, status: 'ok' as const, note: `SEC EDGAR returned ${items.length} statutory filing(s).` };
      } catch {
        return { items: [], status: 'degraded' as const, note: 'SEC EDGAR response was not valid JSON.' };
      }
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** Public RSS / Atom Feed Adapter (SSRF-guarded XML parser) */
export async function fetchPublicRssFeed(
  feedUrl: string,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{ items: RetrievedSourceItemV4[]; status: 'ok' | 'degraded' | 'blocked_ssrf'; note: string }> {
  const limit = Math.max(1, Math.min(12, opts?.limit ?? 6));
  const cacheKey = `src:rss:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${feedUrl.trim()}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_RSS_MS,
    async () => {
      const res = await fetchJsonWithGuard(feedUrl, {
        timeoutMs: opts?.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS,
        headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
        fetchImpl: opts?.fetchImpl,
      });
      if (!res.ok) {
        const isSsrf = Boolean(res.error?.includes('SSRF_BLOCKED'));
        return {
          items: [],
          status: (isSsrf ? 'blocked_ssrf' : 'degraded') as 'blocked_ssrf' | 'degraded',
          note: res.error || `RSS feed returned HTTP ${res.status}`,
        };
      }

      const xml = res.body;
      const now = new Date().toISOString();
      const extractTag = (block: string, tag: string): string => {
        const m = block.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, 'i'));
        return (m?.[1] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      };

      const blocks = [
        ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? []),
        ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ?? []),
      ];

      const feedHost = (() => {
        try {
          return new URL(res.finalUrl || feedUrl).hostname.replace(/^www\./, '');
        } catch {
          return 'Public RSS Feed';
        }
      })();

      const items: RetrievedSourceItemV4[] = [];
      for (const blk of blocks.slice(0, limit)) {
        const title = extractTag(blk, 'title');
        if (!title) continue;
        const linkTag = extractTag(blk, 'link') || blk.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] || feedUrl;
        const pubRaw = extractTag(blk, 'pubDate') || extractTag(blk, 'published') || extractTag(blk, 'updated');
        const publishedDate =
          pubRaw && !Number.isNaN(Date.parse(pubRaw)) ? new Date(pubRaw).toISOString().slice(0, 10) : now.slice(0, 10);
        const desc = extractTag(blk, 'description') || extractTag(blk, 'summary') || title;
        const sourcePublisher = extractTag(blk, 'source') || feedHost;
        const isWire = PR_WIRE_MARKERS.some((m) => `${sourcePublisher} ${title} ${desc}`.toLowerCase().includes(m));
        const contentHash = hashContent(['rss', title, desc.slice(0, 180)]);
        items.push({
          id: `src_rss_${contentHash.slice(0, 10)}`,
          category: isWire ? 'press_releases_syndication' : 'news_trade_press',
          adapterKey: 'public_rss_news',
          title,
          url: linkTag,
          publisher: sourcePublisher,
          publishedDate,
          retrievedAt: now,
          excerpt: desc.slice(0, 420),
          epistemicClass: isWire ? 'company_reported_information' : 'secondary_estimate',
          verificationStatus: 'unverified_extracted',
          reliabilityScore: isWire ? 45 : 64,
          contentHash,
        });
      }

      return { items, status: 'ok' as const, note: `Parsed ${items.length} item(s) from RSS/Atom feed (${feedHost}).` };
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** SSRF-Guarded Company Website Metadata Adapter */
export async function fetchCompanyMetadataUrl(
  rawUrl: string,
  opts?: { timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{
  item: RetrievedSourceItemV4 | null;
  status: 'ok' | 'degraded' | 'blocked_ssrf';
  jsRenderRequired: boolean;
  note: string;
}> {
  const cacheKey = `src:company_meta:${getFetchScopeKey(opts?.fetchImpl)}:${rawUrl.trim()}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_METADATA_MS,
    async () => {
      const res = await fetchJsonWithGuard(rawUrl, {
        timeoutMs: opts?.timeoutMs ?? DEFAULT_PUBLIC_ADAPTER_TIMEOUT_MS,
        fetchImpl: opts?.fetchImpl,
      });
      if (!res.ok) {
        const isSsrf = Boolean(res.error?.includes('SSRF_BLOCKED'));
        return {
          item: null,
          status: (isSsrf ? 'blocked_ssrf' : 'degraded') as 'blocked_ssrf' | 'degraded',
          jsRenderRequired: false,
          note: res.error || `HTTP ${res.status}`,
        };
      }
      const parsed = extractCanonicalReadableText(res.body);
      const jsRenderRequired =
        parsed.text.length < 120 &&
        /__NEXT_DATA__|id=["']root["']|id=["']app["']|enable javascript/i.test(res.body);
      const host = (() => {
        try {
          return new URL(res.finalUrl || rawUrl).hostname.replace(/^www\./, '');
        } catch {
          return rawUrl;
        }
      })();
      const now = new Date().toISOString();
      const title = parsed.title || host;
      const excerpt = (parsed.metaDescription || parsed.text).slice(0, 480) || `HTTP 200 fetched from ${host}.`;
      const contentHash = hashContent(['company_meta', res.finalUrl, excerpt.slice(0, 200)]);

      return {
        item: {
          id: `src_web_${contentHash.slice(0, 10)}`,
          category: 'company_websites_catalogues' as const,
          adapterKey: 'ssrf_company_metadata',
          title,
          url: res.finalUrl || rawUrl,
          publisher: host,
          publishedDate: now.slice(0, 10),
          retrievedAt: now,
          excerpt,
          epistemicClass: 'company_reported_information' as const,
          verificationStatus: 'self_reported_unverified' as const,
          reliabilityScore: jsRenderRequired ? 45 : 70,
          contentHash,
          metadata: {
            jsRenderRequired,
            extractedCharCount: parsed.text.length,
            hasPricingSignal: /\b(price|pricing|mrp|₹|\$|subscribe|plan|pack)\b/i.test(parsed.text),
          },
        },
        status: 'ok' as const,
        jsRenderRequired,
        note: jsRenderRequired
          ? `Fetched ${host} but detected JS-only shell (js_render_required; Browserless unconnected).`
          : `Extracted ${parsed.text.length} chars of public metadata from ${host}.`,
      };
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** Tech-ONLY GitHub Adapter — Refuses execution for non-tech consumer/offline verticals! */
export async function searchGithubTechOnly(
  query: string,
  vertical: IndustryVerticalV4,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{
  items: RetrievedSourceItemV4[];
  status: 'ok' | 'degraded' | 'skipped_irrelevant_vertical';
  note: string;
}> {
  if (!isTechVerticalForDeveloperSources(vertical)) {
    return {
      items: [],
      status: 'skipped_irrelevant_vertical',
      note: `GitHub skipped for vertical "${vertical}": developer repositories are strictly tech-only and NEVER used as consumer demand proxies.`,
    };
  }
  const limit = opts?.limit ?? 4;
  const cacheKey = `src:github:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_TECH_MS,
    async () => {
      const gh = await harvestGithubSearch({
        query,
        limit,
        timeoutMs: opts?.timeoutMs ?? 5500,
        fetchImpl: opts?.fetchImpl,
      });
      const now = new Date().toISOString();
      const items: RetrievedSourceItemV4[] = gh.signals.map((s) => ({
        id: `src_gh_${s.fingerprint.slice(0, 10)}`,
        category: 'developer_code_ecosystems',
        adapterKey: 'github_tech_only',
        title: `${s.companyName} (${s.githubRepo || 'GitHub'})`,
        url: s.sourceUrl,
        publisher: 'GitHub Public API',
        publishedDate: s.observedAt.slice(0, 10),
        retrievedAt: now,
        excerpt: s.excerpt,
        epistemicClass: 'primary_source_statement',
        verificationStatus: 'independently_verified',
        reliabilityScore: 82,
        contentHash: s.fingerprint,
        metadata: {
          githubRepo: s.githubRepo,
          githubStars: s.observedMetrics.githubStars,
          companyName: s.companyName,
          websiteUrl: s.websiteUrl,
          note: 'Developer activity only — never commercial revenue proof.',
        },
      }));
      return {
        items,
        status: (gh.health.status === 'healthy' ? 'ok' : 'degraded') as 'ok' | 'degraded',
        note: gh.health.message,
      };
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

/** Tech-ONLY Hacker News Adapter — Refuses execution for non-tech verticals! */
export async function searchHackerNewsTechOnly(
  query: string,
  vertical: IndustryVerticalV4,
  opts?: { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{
  items: RetrievedSourceItemV4[];
  status: 'ok' | 'degraded' | 'skipped_irrelevant_vertical';
  note: string;
}> {
  if (!isTechVerticalForDeveloperSources(vertical)) {
    return {
      items: [],
      status: 'skipped_irrelevant_vertical',
      note: `Hacker News skipped for vertical "${vertical}": Show HN is strictly tech-only and NEVER used as a consumer demand proxy.`,
    };
  }
  const limit = opts?.limit ?? 4;
  const cacheKey = `src:hn:${getFetchScopeKey(opts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_TECH_MS,
    async () => {
      const hn = await harvestHackerNewsShowHn({
        query,
        limit,
        timeoutMs: opts?.timeoutMs ?? 5500,
        fetchImpl: opts?.fetchImpl,
      });
      const now = new Date().toISOString();
      const items: RetrievedSourceItemV4[] = hn.signals.map((s) => ({
        id: `src_hn_${s.fingerprint.slice(0, 10)}`,
        category: 'tech_launch_communities',
        adapterKey: 'hn_tech_only',
        title: s.companyName,
        url: s.sourceUrl,
        publisher: 'Hacker News (Algolia API)',
        publishedDate: s.observedAt.slice(0, 10),
        retrievedAt: now,
        excerpt: s.excerpt,
        epistemicClass: 'company_reported_information',
        verificationStatus: 'self_reported_unverified',
        reliabilityScore: 62,
        contentHash: s.fingerprint,
        metadata: {
          companyName: s.companyName,
          websiteUrl: s.websiteUrl,
          githubRepo: s.githubRepo,
          hnPoints: s.observedMetrics.hnPoints,
        },
      }));
      return {
        items,
        status: (hn.health.status === 'healthy' ? 'ok' : 'degraded') as 'ok' | 'degraded',
        note: hn.health.message,
      };
    },
    { shouldCache: (r) => r.status === 'ok' }
  );
}

export interface FirecrawlScrapeResultV4 {
  ok: boolean;
  status: 'ok' | 'unconnected' | 'blocked_ssrf' | 'error';
  title?: string;
  markdown?: string;
  excerpt?: string;
  sourceUrl: string;
  notice?: string;
}

/**
 * SSRF-guarded Firecrawl v1 markdown scrape helper.
 * Always enforces assertSafeExternalUrl(url) BEFORE checking credentials or calling Firecrawl.
 * Reads FIRECRAWL_API_KEY strictly from env; cached for 10m via cachedDeduplicatedFetch and bounded to 8s.
 */
export async function scrapeUrlWithFirecrawl(
  url: string,
  options?: { timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<FirecrawlScrapeResultV4> {
  let parsedUrl: URL;
  try {
    parsedUrl = await assertSafeExternalUrl(url);
  } catch (err) {
    return {
      ok: false,
      status: 'blocked_ssrf',
      sourceUrl: url,
      notice: err instanceof Error ? err.message : 'SSRF_BLOCKED: URL failed safety validation.',
    };
  }

  const canonicalUrl = parsedUrl.toString();
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 'unconnected',
      sourceUrl: canonicalUrl,
      notice: 'Firecrawl API is unconnected (missing FIRECRAWL_API_KEY).',
    };
  }

  const timeoutMs = Math.max(500, Math.min(20_000, Math.round(options?.timeoutMs ?? 8_000)));
  const fetchImpl = options?.fetchImpl ?? fetch;
  const cacheKey = `src:firecrawl:${getFetchScopeKey(options?.fetchImpl)}:${canonicalUrl}`;

  return cachedDeduplicatedFetch(
    cacheKey,
    CACHE_TTL_FIRECRAWL_MS,
    async () => {
      const { signal, cleanup } = createBoundedTimeoutSignal(timeoutMs);
      try {
        const res = await fetchImpl('https://api.firecrawl.dev/v1/scrape', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            url: canonicalUrl,
            formats: ['markdown'],
            onlyMainContent: true,
          }),
          signal,
        });

        if (!res.ok) {
          return {
            ok: false,
            status: 'error' as const,
            sourceUrl: canonicalUrl,
            notice: `Firecrawl API returned HTTP ${res.status}.`,
          };
        }

        const payload = (await res.json()) as {
          success?: boolean;
          data?: {
            markdown?: string;
            metadata?: {
              title?: string;
              description?: string;
              sourceURL?: string;
            };
          };
          error?: string;
        };

        const rawMarkdown =
          typeof payload.data?.markdown === 'string' ? payload.data.markdown.trim() : '';
        const rawDescription =
          typeof payload.data?.metadata?.description === 'string'
            ? payload.data.metadata.description.trim()
            : '';

        if (payload.success === false || (!rawMarkdown && !rawDescription)) {
          return {
            ok: false,
            status: 'error' as const,
            sourceUrl: canonicalUrl,
            notice: payload.error || 'Firecrawl returned empty markdown content.',
          };
        }

        const host = parsedUrl.hostname.replace(/^www\./, '');
        const title = payload.data?.metadata?.title?.trim() || host;
        const markdown = rawMarkdown.slice(0, 24_000);
        const excerpt = (
          rawDescription ||
          markdown
            .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/[#*_`>|]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        ).slice(0, 1200);

        return {
          ok: true,
          status: 'ok' as const,
          title,
          markdown,
          excerpt: excerpt || title,
          sourceUrl: canonicalUrl,
          notice: `Firecrawl scraped ${markdown.length} chars of markdown from ${host}.`,
        };
      } catch (err) {
        return {
          ok: false,
          status: 'error' as const,
          sourceUrl: canonicalUrl,
          notice: `Firecrawl scrape error: ${err instanceof Error ? err.message : 'network error'}`,
        };
      } finally {
        cleanup();
      }
    },
    { shouldCache: (r) => r.ok }
  );
}

/** Credential-gated licensed provider query — honestly returns 'unconnected' when key is absent! */
export async function queryLicensedProviderIfConfigured(
  providerKey:
    | 'tavily_search'
    | 'tavily'
    | 'exa_search'
    | 'exa'
    | 'tracxn'
    | 'harmonic'
    | 'pitchbook'
    | 'dealroom',
  query: string,
  opts?: number | { limit?: number; timeoutMs?: number; fetchImpl?: FetchLike }
): Promise<{
  items: RetrievedSourceItemV4[];
  status: 'ok' | 'unconnected' | 'degraded';
  note: string;
}> {
  const normalizedKey =
    providerKey === 'exa'
      ? 'exa_search'
      : providerKey === 'tavily'
        ? 'tavily_search'
        : providerKey;
  const normalizedOpts = typeof opts === 'number' ? { limit: opts } : opts;

  const spec = LICENSED_RESEARCH_PROVIDERS_V4.find((p) => p.providerKey === normalizedKey);
  if (!spec) {
    return { items: [], status: 'unconnected', note: `Unknown provider "${providerKey}".` };
  }
  const missing = spec.envVars.filter((v) => !process.env[v]?.trim());
  if (missing.length > 0) {
    return {
      items: [],
      status: 'unconnected',
      note: `${spec.label} is unconnected (missing ${missing.join(', ')}). Returned 0 items honestly.`,
    };
  }

  const limit = Math.max(1, Math.min(10, normalizedOpts?.limit ?? 5));
  const fetchImpl = normalizedOpts?.fetchImpl ?? fetch;
  const timeoutMs = normalizedOpts?.timeoutMs ?? DEFAULT_LICENSED_ADAPTER_TIMEOUT_MS;

  if (normalizedKey === 'tavily_search') {
    const cacheKey = `src:tavily:${getFetchScopeKey(normalizedOpts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
    return cachedDeduplicatedFetch(
      cacheKey,
      CACHE_TTL_LICENSED_MS,
      async () => {
        const now = new Date().toISOString();
        const { signal, cleanup } = createBoundedTimeoutSignal(timeoutMs);
        try {
          const res = await fetchImpl('https://api.tavily.com/search', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              api_key: process.env.TAVILY_API_KEY,
              query,
              max_results: limit,
              search_depth: 'basic',
            }),
            signal,
          });
          if (!res.ok) {
            return { items: [], status: 'degraded' as const, note: `Tavily API returned HTTP ${res.status}.` };
          }
          const data = (await res.json()) as {
            results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
          };
          const items: RetrievedSourceItemV4[] = (data.results ?? [])
            .filter((r) => Boolean(r.url && r.title))
            .map((r) => {
              const url = String(r.url);
              const title = String(r.title);
              const excerpt = String(r.content || title).slice(0, 1500);
              const host = (() => {
                try {
                  return new URL(url).hostname.replace(/^www\./, '');
                } catch {
                  return 'Web Source';
                }
              })();
              const isWire = PR_WIRE_MARKERS.some((m) => `${host} ${title} ${excerpt}`.toLowerCase().includes(m));
              const contentHash = hashContent(['tavily', url, title]);
              return {
                id: `src_tav_${contentHash.slice(0, 10)}`,
                category: isWire ? 'press_releases_syndication' : 'market_research_reports',
                adapterKey: 'tavily_search',
                title,
                url,
                publisher: host,
                publishedDate: r.published_date?.slice(0, 10) || now.slice(0, 10),
                retrievedAt: now,
                excerpt,
                epistemicClass: isWire ? 'company_reported_information' : 'secondary_estimate',
                verificationStatus: 'unverified_extracted',
                reliabilityScore: isWire ? 45 : 68,
                contentHash,
              };
            });
          return { items, status: 'ok' as const, note: `Tavily returned ${items.length} web research result(s).` };
        } catch (err) {
          return {
            items: [],
            status: 'degraded' as const,
            note: `Tavily query error: ${err instanceof Error ? err.message : 'network error'}`,
          };
        } finally {
          cleanup();
        }
      },
      { shouldCache: (r) => r.status === 'ok' }
    );
  }

  if (normalizedKey === 'exa_search') {
    const cacheKey = `src:exa:${getFetchScopeKey(normalizedOpts?.fetchImpl)}:${limit}:${normalizeCacheQuery(query)}`;
    return cachedDeduplicatedFetch(
      cacheKey,
      CACHE_TTL_LICENSED_MS,
      async () => {
        const now = new Date().toISOString();
        const { signal, cleanup } = createBoundedTimeoutSignal(timeoutMs);
        try {
          const res = await fetchImpl('https://api.exa.ai/search', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': process.env.EXA_API_KEY?.trim() || '',
            },
            body: JSON.stringify({
              query,
              type: 'auto',
              numResults: limit,
              contents: { text: { maxCharacters: 1200 } },
            }),
            signal,
          });
          if (!res.ok) {
            return { items: [], status: 'degraded' as const, note: `Exa API returned HTTP ${res.status}.` };
          }
          const data = (await res.json()) as {
            results?: Array<{ title?: string; url?: string; text?: string; publishedDate?: string }>;
          };
          const items: RetrievedSourceItemV4[] = (data.results ?? [])
            .filter((r) => Boolean(r.url))
            .map((r) => {
              const url = String(r.url).trim();
              const title = String(r.title || url).trim();
              const excerpt = String(r.text || title).replace(/\s+/g, ' ').trim().slice(0, 1200);
              const host = (() => {
                try {
                  return new URL(url).hostname.replace(/^www\./, '');
                } catch {
                  return 'Exa Web Source';
                }
              })();
              const isWire = PR_WIRE_MARKERS.some((m) => `${host} ${title} ${excerpt}`.toLowerCase().includes(m));
              const contentHash = hashContent(['exa', url, title]);
              return {
                id: `src_exa_${contentHash.slice(0, 10)}`,
                category: isWire ? 'press_releases_syndication' : 'market_research_reports',
                adapterKey: 'exa_search',
                title,
                url,
                publisher: host,
                publishedDate: r.publishedDate?.slice(0, 10) || now.slice(0, 10),
                retrievedAt: now,
                excerpt,
                epistemicClass: isWire ? 'company_reported_information' : 'secondary_estimate',
                verificationStatus: 'unverified_extracted',
                reliabilityScore: isWire ? 45 : 72,
                contentHash,
              };
            });
          return { items, status: 'ok' as const, note: `Exa returned ${items.length} neural research result(s).` };
        } catch (err) {
          return {
            items: [],
            status: 'degraded' as const,
            note: `Exa query error: ${err instanceof Error ? err.message : 'network error'}`,
          };
        } finally {
          cleanup();
        }
      },
      { shouldCache: (r) => r.status === 'ok' }
    );
  }

  return {
    items: [],
    status: 'unconnected',
    note: `${spec.label} enterprise adapter requires tenant-specific licensed contract & endpoint configuration.`,
  };
}

/**
 * Persists retrieved sources durably into V4 normalized `sources` table.
 * Uses deduplicated multi-row batched INSERT statements inside a single DB transaction
 * to collapse N individual upserts into 1–2 PostgreSQL/SQLite round-trips.
 */
export async function persistRetrievedSources(
  principal: RequestPrincipal,
  sources: RetrievedSourceItemV4[]
): Promise<number> {
  if (sources.length === 0) return 0;

  // Deduplicate by primary key `id` so a multi-row PostgreSQL ON CONFLICT DO UPDATE
  // never attempts to update the same row twice in a single statement.
  const dedupedById = new Map<string, RetrievedSourceItemV4>();
  for (const s of sources) {
    dedupedById.set(s.id, s);
  }
  const uniqueSources = [...dedupedById.values()];
  if (uniqueSources.length === 0) return 0;

  const db = await getRelationalDb();
  await ensureOrgExists(db, principal.orgId);

  const COLS_PER_ROW = 13;
  const CHUNK_SIZE = 25; // 25 * 13 = 325 bind parameters per statement (safe for PG & SQLite)

  await db.transaction(async (tx) => {
    for (let offset = 0; offset < uniqueSources.length; offset += CHUNK_SIZE) {
      const chunk = uniqueSources.slice(offset, offset + CHUNK_SIZE);
      const placeholders: string[] = [];
      const params: unknown[] = [];

      for (let i = 0; i < chunk.length; i += 1) {
        const s = chunk[i];
        const base = i * COLS_PER_ROW;
        placeholders.push(
          `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12},$${base + 13})`
        );
        params.push(
          s.id,
          principal.orgId,
          s.category,
          s.title,
          s.url || null,
          s.publisher,
          s.syndicationGroupId || null,
          s.publishedDate,
          s.retrievedAt,
          s.reliabilityScore,
          s.isSyndicatedCopy ? 'syndicated_duplicate' : 'retrieved',
          s.contentHash,
          JSON.stringify({
            adapterKey: s.adapterKey,
            epistemicClass: s.epistemicClass,
            verificationStatus: s.verificationStatus,
            ...(s.metadata ?? {}),
          })
        );
      }

      await tx.query(
        `INSERT INTO sources (
          id, org_id, category, title, url, publisher, syndication_group_id,
          published_date, retrieved_at, reliability_score, access_status, content_hash, metadata_json
        ) VALUES ${placeholders.join(',')}
        ON CONFLICT (id) DO UPDATE SET
          syndication_group_id = excluded.syndication_group_id,
          reliability_score = excluded.reliability_score,
          metadata_json = excluded.metadata_json`,
        params
      );
    }
  });

  return uniqueSources.length;
}

/* -------------------------------------------------------------------------- */
/* 5. Source Verification: Freshness, Topical Relevance & Geographic Ranking  */
/* -------------------------------------------------------------------------- */

const SOURCE_TOPIC_STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'india', 'indian',
  'united', 'states', 'global', 'market', 'industry', 'sector', 'thesis', 'investment',
  'autonomous', 'research', 'study', 'report', 'brand', 'brands', 'company', 'companies',
  'startup', 'startups', 'growth', 'size', 'share', 'analysis', 'clean', 'label', 'new',
]);

function extractMeaningfulTopicStems(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !SOURCE_TOPIC_STOP_WORDS.has(w))
        .map((w) => (w.length > 5 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
    )
  );
}

function parseSourceYear(dateStr?: string): number | null {
  if (!dateStr) return null;
  const m = dateStr.match(/\b(19|20)\d{2}\b/);
  return m ? Number(m[0]) : null;
}

/**
 * Scores every retrieved source for:
 *  - Data freshness (`fresh` <=2y, `aging` 3-5y, `stale` >5y)
 *  - Topical relevance (0..100 against target industry/subSector stems)
 *  - Geographic alignment (0..100; tags US SEC filings as global comparators on non-US theses)
 *  - Effective authority score combining primary reliability, recency, topical & geo fit.
 * Filters out clearly off-topic academic/web noise (e.g. unrelated 2012/2013 papers) while
 * preserving user-uploaded primary documents unconditionally.
 */
export function scoreAndFilterSourcesV5(
  items: RetrievedSourceItemV4[],
  ctx: {
    industry: string;
    subSector?: string;
    geography: string;
    vertical?: IndustryVerticalV4;
    referenceYear?: number;
  }
): {
  rankedItems: RetrievedSourceItemV4[];
  filteredOffTopicCount: number;
} {
  const refYear = ctx.referenceYear ?? new Date().getUTCFullYear();
  const stems = extractMeaningfulTopicStems(`${ctx.industry} ${ctx.subSector || ''}`);
  const geoLower = (ctx.geography || '').toLowerCase();
  const isIndiaGeo = /\bindia\b/.test(geoLower);
  const isUsGeo = /\b(united states|usa|\bus\b)\b/.test(geoLower);

  const annotated: RetrievedSourceItemV4[] = [];
  let filteredOffTopicCount = 0;

  for (const item of items) {
    const isUserPrimary = item.adapterKey === 'user_primary_upload' || item.category === 'primary_fieldwork_uploads';
    const year = parseSourceYear(item.publishedDate);
    const age = year ? Math.max(0, refYear - year) : null;
    const freshnessTier: RetrievedSourceItemV4['freshnessTier'] =
      age === null ? 'unknown' : age <= 2 ? 'fresh' : age <= 5 ? 'aging' : 'stale';

    const blob = `${item.title} ${item.excerpt} ${item.publisher}`.toLowerCase();
    const matchedStems = stems.filter((stem) => blob.includes(stem));
    const topicalRelevanceScore = isUserPrimary
      ? 100
      : stems.length === 0
        ? 70
        : Math.min(100, Math.round((matchedStems.length / Math.min(stems.length, 3)) * 85 + (matchedStems.length > 0 ? 15 : 0)));

    const isUsSecFiling =
      item.adapterKey === 'sec_edgar_filings' ||
      /securities and exchange commission/i.test(item.publisher);
    const mentionsIndia = /\b(india|indian|bharat|fssai|bis|rbi|nse|bse|sebi|blinkit|zepto|swiggy|flipkart|rupee|inr|crore)\b/i.test(blob);

    let geoAlignmentScore = 75;
    if (isUserPrimary) {
      geoAlignmentScore = 100;
    } else if (isIndiaGeo) {
      if (mentionsIndia) geoAlignmentScore = 100;
      else if (isUsSecFiling) geoAlignmentScore = 32;
      else geoAlignmentScore = 58;
    } else if (isUsGeo) {
      geoAlignmentScore = isUsSecFiling || /\b(u\.s\.|united states|american|fda|sec)\b/i.test(blob) ? 95 : 65;
    }

    // Filter out clearly off-topic academic/RSS noise (zero meaningful stem overlap on non-primary items)
    const isAcademicOrRss =
      item.adapterKey === 'openalex_academic' ||
      item.adapterKey === 'crossref_scholarly' ||
      item.adapterKey === 'public_rss_news';
    if (!isUserPrimary && stems.length >= 2 && isAcademicOrRss && matchedStems.length === 0) {
      filteredOffTopicCount += 1;
      continue;
    }
    // Also filter stale (>5y) academic works with weak single-stem overlap (e.g., 2013 "Edible insects" matching "food")
    if (!isUserPrimary && isAcademicOrRss && freshnessTier === 'stale' && topicalRelevanceScore < 65) {
      filteredOffTopicCount += 1;
      continue;
    }

    const isForeignComparator = isIndiaGeo && isUsSecFiling && !mentionsIndia;
    const freshnessBonus =
      freshnessTier === 'fresh' ? 14 : freshnessTier === 'aging' ? 0 : freshnessTier === 'stale' ? -36 : -6;
    const geoBonus = Math.round((geoAlignmentScore - 60) * 0.55);
    const topicBonus = Math.round((topicalRelevanceScore - 50) * 0.45);
    const rawEffective = Math.round(item.reliabilityScore + freshnessBonus + geoBonus + topicBonus);
    const effectiveAuthorityScore = Math.max(
      5,
      Math.min(isForeignComparator ? 78 : 100, rawEffective)
    );

    const nextMetadata: Record<string, unknown> = {
      ...(item.metadata ?? {}),
      freshnessTier,
      topicalRelevanceScore,
      geoAlignmentScore,
      effectiveAuthorityScore,
      ...(isForeignComparator ? { claimRelationship: 'global_comparator' } : {}),
    };

    annotated.push({
      ...item,
      freshnessTier,
      topicalRelevanceScore,
      geoAlignmentScore,
      effectiveAuthorityScore,
      metadata: nextMetadata,
    });
  }

  // Fallback safeguard: if aggressive filtering dropped everything, keep highest-reliability original items
  const finalList =
    annotated.length > 0
      ? annotated.sort(
          (a, b) =>
            (b.effectiveAuthorityScore ?? b.reliabilityScore) -
              (a.effectiveAuthorityScore ?? a.reliabilityScore) ||
            (b.geoAlignmentScore ?? 0) - (a.geoAlignmentScore ?? 0) ||
            (b.topicalRelevanceScore ?? 0) - (a.topicalRelevanceScore ?? 0)
        )
      : items;

  return {
    rankedItems: finalList,
    filteredOffTopicCount: annotated.length > 0 ? filteredOffTopicCount : 0,
  };
}
