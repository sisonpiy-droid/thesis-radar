// Project Ascension V4 — Dynamic Industry-Adaptive Research Engine 2.0
// Implements:
//  1. Dynamic Research Planning Engine (buildDynamicResearchPlan) adapting taxonomy,
//     customer segments, regulatory map, operating metric formulas, source routing,
//     falsifiable research questions, and initial hypotheses to ANY industry with ZERO
//     hardcoded factual market sizes or unit economics.
//  2. Three genuinely distinct Research Modes ('quick_scan', 'deep_research', 'ic_grade')
//     that control actual loop iterations, query budgets, source verification depth,
//     counter-evidence retrieval, and Monte Carlo sample sizes.
//  3. Bounded multi-iteration execution via runBoundedLoop (agentContracts.ts) with
//     press-release syndication deduplication and honest reporting of unconnected providers.

import { extractObservationsWithLlm } from './llmNumberExtractor';
import { getModelVariableSchemaForArchetype } from './evidenceModelCompiler';
import crypto from 'node:crypto';
import { runBoundedLoop } from '../platform/agentContracts';
import { getRelationalDb } from '../platform/db';
import { upsertEvidenceGraphBatch } from '../platform/evidenceGraph';
import type { RequestPrincipal } from '../platform/types';
import {
  classifyIndustryVerticalV4,
  deduplicateSyndicatedSources,
  fetchCompanyMetadataUrl,
  fetchPublicRssFeed,
  persistRetrievedSources,
  queryLicensedProviderIfConfigured,
  routeSourcesForIndustry,
  scoreAndFilterSourcesV5,
  searchCrossRef,
  searchGithubTechOnly,
  searchHackerNewsTechOnly,
  searchOpenAlex,
  searchSecEdgar,
} from './sourceRouterV4';
import type { BusinessModelArchetype } from './v3Types';
import type {
  DynamicResearchPlanV4,
  ExtractedNumericObservationV4,
  FundDnaMandateV4,
  IndustryVerticalV4,
  InitialHypothesisV4,
  OperatingMetricDefinitionV4,
  ResearchExecutionResultV4,
  ResearchModeBudgetV4,
  ResearchModeV4,
  ResearchQuestionV4,
  RetrievedSourceItemV4,
  SourceCategoryIdV4,
} from './v4Types';

export type {
  DynamicResearchPlanV4,
  ExtractedNumericObservationV4,
  ResearchExecutionResultV4,
  ResearchModeBudgetV4,
  ResearchModeV4,
};

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

/**
 * Deterministic bounded-concurrency batch runner using Promise.allSettled.
 * Caps in-flight async work to `concurrency` (4–6) while preserving exact input order.
 */
async function runBoundedBatch<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  if (items.length === 0) return [];
  const safeConcurrency = Math.max(1, Math.min(concurrency, items.length));
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  for (let start = 0; start < items.length; start += safeConcurrency) {
    const chunk = items.slice(start, start + safeConcurrency);
    const settled = await Promise.allSettled(
      chunk.map((item, offset) => worker(item, start + offset))
    );
    for (let i = 0; i < settled.length; i += 1) {
      results[start + i] = settled[i];
    }
  }
  return results;
}

export const LIVE_HARVEST_CAP_MS: Record<ResearchModeV4, number> = {
  quick_scan: 5_000,
  deep_research: 7_500,
  ic_grade: 9_500,
};

const PER_ADAPTER_TIMEOUT_BY_MODE_MS: Record<ResearchModeV4, number> = {
  quick_scan: 4_000,
  deep_research: 4_500,
  ic_grade: 4_500,
};

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  if (ms <= 0) {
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
    }, ms);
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

/* -------------------------------------------------------------------------- */
/* 1. Three Genuinely Distinct Research Modes                                 */
/* -------------------------------------------------------------------------- */

export const RESEARCH_MODE_BUDGETS_V4: Record<ResearchModeV4, ResearchModeBudgetV4> = {
  quick_scan: {
    mode: 'quick_scan',
    label: 'Quick Scan',
    description: 'Single-pass rapid orientation across primary public adapters; fast initial hypotheses & gap map.',
    maxIterations: 1,
    maxQueries: 4,
    maxSourcesPerCategory: 3,
    maxUrlsToFetch: 2,
    runCounterEvidenceSearch: false,
    runFullAssassination: false,
    verifyNumbersAcrossSources: false,
    minIndependentSourcesTarget: 3,
    monteCarloIterations: 500,
    maxElapsedMs: 20_000,
  },
  deep_research: {
    mode: 'deep_research',
    label: 'Deep Research',
    description: 'Multi-iteration gap-driven investigation with targeted financial-metric queries, syndication deduplication & full adversarial assassination.',
    maxIterations: 3,
    maxQueries: 10,
    maxSourcesPerCategory: 6,
    maxUrlsToFetch: 6,
    runCounterEvidenceSearch: true,
    runFullAssassination: true,
    verifyNumbersAcrossSources: true,
    minIndependentSourcesTarget: 8,
    monteCarloIterations: 2000,
    maxElapsedMs: 60_000,
  },
  ic_grade: {
    mode: 'ic_grade',
    label: 'IC-Grade Institutional Diligence',
    description: 'Exhaustive bounded 5-iteration loop with cross-source numeric triangulation, regulatory/recall counter-evidence checks, full thesis assassination & 5,000-run Monte Carlo.',
    maxIterations: 5,
    maxQueries: 18,
    maxSourcesPerCategory: 10,
    maxUrlsToFetch: 12,
    runCounterEvidenceSearch: true,
    runFullAssassination: true,
    verifyNumbersAcrossSources: true,
    minIndependentSourcesTarget: 15,
    monteCarloIterations: 5000,
    maxElapsedMs: 120_000,
  },
};

export function normalizeResearchModeV4(raw?: string): ResearchModeV4 {
  if (raw === 'quick_scan' || raw === 'deep_research' || raw === 'ic_grade') return raw;
  return 'deep_research';
}

export function mapVerticalToArchetypeV4(vertical: IndustryVerticalV4): BusinessModelArchetype {
  switch (vertical) {
    case 'tech_software':
      return 'b2b_saas';
    case 'fintech':
      return 'fintech_infra';
    case 'healthcare_bio':
      return 'healthcare_bio';
    case 'deep_tech_hardware':
    case 'climate_industrial':
      return 'deep_tech_hardware';
    case 'marketplace':
      return 'marketplace';
    case 'pet_nutrition':
    case 'jewellery_luxury':
    case 'consumer_cpg':
      return 'consumer_repeat_cpg';
    default:
      return 'general_venture';
  }
}

/* -------------------------------------------------------------------------- */
/* 2. Dynamic Industry-Adaptive Research Planning Engine                      */
/*    ZERO hardcoded factual TAMs, AOVs, CACs, or margins — ONLY structure!   */
/* -------------------------------------------------------------------------- */

function buildIndustrySpecificProfile(
  industry: string,
  subSector: string,
  geography: string,
  vertical: IndustryVerticalV4
): {
  industryBoundaries: DynamicResearchPlanV4['industryBoundaries'];
  customerSegments: DynamicResearchPlanV4['customerSegments'];
  regulatoryMap: DynamicResearchPlanV4['regulatoryMap'];
  operatingMetrics: OperatingMetricDefinitionV4[];
} {
  const isIndia = /\bindia\b/i.test(geography);

  if (vertical === 'pet_nutrition') {
    return {
      industryBoundaries: {
        includedSubsectors: [
          'Complete & balanced dry/wet dog and cat diets',
          'Fresh / gently cooked human-grade pet meals',
          'Functional supplements, veterinary diets & digestive/joint chews',
          'High-repeat daily treats & hydration toppers',
        ],
        excludedAdjacencies: [
          'One-off pet accessories, leashes, beds & discretionary apparel',
          'Pure veterinary hospital capex / real-estate chains (unless paired with nutrition private label)',
          'Livestock / agricultural animal feed',
        ],
        valueChainLayers: [
          'Ingredient sourcing & cold-chain / extrusion co-manufacturers',
          'Formulation IP, veterinary nutritionists & brand owners',
          'Owned D2C subscription, quick commerce, specialty pet retail & vet clinic channels',
        ],
      },
      customerSegments: [
        {
          segment: 'Urban Affluent Pet Parents (Metro & Tier-1)',
          decisionMaker: 'Primary household pet caregiver',
          purchaseTrigger: 'Digestive/allergy relief, vet recommendation, clean ingredient label, convenience',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Primary survey of >= 75 pet owners measuring monthly nutrition spend & switching barriers',
        },
        {
          segment: 'Value-Conscious Packaged Kibble Switchers',
          decisionMaker: 'Urban household upgrading from home-cooked scraps',
          purchaseTrigger: 'Price-per-feeding affordability, availability on quick commerce & local pet shops',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Retail price-per-kg audit across marketplaces and specialty pet stores',
        },
        {
          segment: 'Veterinary-Prescribed Therapeutic Diet Buyers',
          decisionMaker: 'Vet clinician + pet parent',
          purchaseTrigger: 'Clinical diagnosis (renal, dermatology, weight management)',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Interviews with >= 10 practicing veterinarians on prescription influence & margin split',
        },
      ],
      regulatoryMap: {
        title: `Pet Food Formulation, Safety & Labelling Regime (${geography})`,
        governingBodies: isIndia
          ? ['FSSAI (food safety alignment)', 'BIS Pet Food Standards (IS 11968)', 'Department of Animal Husbandry & Dairying (DAHD)', 'Legal Metrology Packaged Commodities Rules']
          : ['FDA Center for Veterinary Medicine (CVM)', 'AAFCO Nutritional Adequacy Standards', 'State Feed Control Officials'],
        complianceRequirements: [
          'Nutritional adequacy & guaranteed analysis testing (protein, fat, fiber, moisture, micronutrients)',
          'Microbial / aflatoxin batch contamination testing and shelf-life stability logs',
          'Import quarantine / cold-chain compliance for animal-origin proteins',
        ],
        moatVsCostAssessment:
          'Compliance filters uncertified grey-market kitchen operators from modern retail, but acts as an ongoing operating cost rather than a moat against Mars/Nestle Purina/Drools.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Net Order Value (AOV)', formula: 'Gross Basket - Discounts - GST/Tax', unit: 'currency/order', whyItMatters: 'Must absorb heavy physical parcel weight shipping costs', requiredSourceCategories: ['pricing_channel_checks', 'primary_fieldwork_uploads'] },
        { key: 'gross_margin_pct', label: 'Formulation Gross Margin %', formula: '(Net Revenue - Landed Ingredients - Co-Man - Packaging) / Net Revenue', unit: '%', whyItMatters: 'Fresh/meat-heavy recipes carry materially lower GM than extruded dry kibble or supplements', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: '12-Month Replenishment Cadence', formula: 'Total Cohort Orders in 12m / Cohort Customers Acquired', unit: 'orders/yr', whyItMatters: 'True pet-food advantage depends on habitual monthly replenishment without coupon addiction', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
        { key: 'paid_cac', label: 'Paid Acquisition Cost (CAC)', formula: 'Performance Marketing + Trial Sampling Spend / Paid New Customers', unit: 'currency/customer', whyItMatters: 'Palatability trial friction inflates CAC if dogs/cats reject initial pack', requiredSourceCategories: ['primary_fieldwork_uploads', 'quick_commerce_retail'] },
        { key: 'returns_rto_pct', label: 'Spoilage, Cold-Chain Damage & RTV %', formula: '(Damaged + Expired RTV + Failed Delivery Cost) / Net Revenue', unit: '%', whyItMatters: 'Perishable fresh diets and dark-store expiry chargebacks silently erode contribution', requiredSourceCategories: ['quick_commerce_retail', 'primary_fieldwork_uploads'] },
      ],
    };
  }

  if (vertical === 'jewellery_luxury') {
    return {
      industryBoundaries: {
        includedSubsectors: [
          'Fine lightweight daily-wear gold & studded diamond jewellery',
          'Lab-grown diamond (LGD) omnichannel brands',
          'Demi-fine / vermeil & silver design-led gifting jewellery',
          'Bridal / occasion omnichannel challengers',
        ],
        excludedAdjacencies: [
          'Pure bullion trading / raw gold coin arbitrage (zero design margin)',
          'Unbranded wholesale B2B diamond cutting & polishing without consumer brand',
          'Ultra-low-ticket fashion imitation trinkets with sub-30% trust retention',
        ],
        valueChainLayers: [
          'Bullion banks / gold metal leases & certified CVD/HPHT lab-grown diamond growers',
          'Design IP, CAD/CAM manufacturing, hallmarking & gemstone setting',
          'Omnichannel retail stores, D2C try-at-home & trust/buyback exchange programs',
        ],
      },
      customerSegments: [
        {
          segment: 'Urban Working Women (Self-Purchase Lightweight Daily Wear)',
          decisionMaker: 'Individual self-purchaser',
          purchaseTrigger: 'Design modernity, certified purity/transparency, accessible daily ticket price',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Primary buyer WTP survey comparing natural vs lab-grown diamond acceptance and buyback expectations',
        },
        {
          segment: 'Occasion, Wedding & Festive Family Buyers',
          decisionMaker: 'Household / family buyers',
          purchaseTrigger: 'Trust in purity, exchange/buyback policy, store experience, brand heritage',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Store footfall & conversion interviews across metro & Tier-1 retail clusters',
        },
        {
          segment: 'Gifting & Milestone Buyers (Anniversaries / Festivals)',
          decisionMaker: 'Gifter (often male/corporate/family)',
          purchaseTrigger: 'Packaging, certification, easy return/exchange, delivery SLA',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Audit marketplace & D2C return rates and repeat gifting frequency',
        },
      ],
      regulatoryMap: {
        title: `Jewellery Purity, Hallmarking, AML & Precious Metals Compliance (${geography})`,
        governingBodies: isIndia
          ? ['Bureau of Indian Standards (BIS Mandatory Gold Hallmarking & HUID)', 'Prevention of Money Laundering Act (PMLA / KYC cash thresholds)', 'Ministry of Finance (Gold Import Duty & GST)', 'Gemological Certification Bodies (IGI / GIA / SGL)']
          : ['FTC Jewelry Guides (Lab-Grown Disclosure)', 'Kimberley Process Certification', 'AML / Bank Secrecy Act Dealers in Precious Metals', 'GIA / IGI Grading Standards'],
        complianceRequirements: [
          'Mandatory 6-digit HUID gold hallmarking and strict LGD vs natural diamond disclosure',
          'KYC/PAN reporting on high-value cash/card transactions and customs duty tracking',
          'Transparent buyback / lifetime exchange liability accounting on balance sheet',
        ],
        moatVsCostAssessment:
          'Mandatory hallmarking and certification formalize the market away from unorganized jewellers, benefiting trusted national chains (Tanishq, Kalyan, CaratLane) first while creating compliance and inventory-financing overhead for startups.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Average Selling Price (ASP / Net Order Value)', formula: 'Net Realised Sales / Total Transactions (net of GST & exchange credits)', unit: 'currency/order', whyItMatters: 'Determines store payback and whether D2C high-trust conversion is viable online', requiredSourceCategories: ['public_company_disclosures', 'pricing_channel_checks'] },
        { key: 'gross_margin_pct', label: 'Blended Making-Charge & Studded Gross Margin %', formula: '(Net Sales - Metal Cost - Stone Cost - Making Cost) / Net Sales', unit: '%', whyItMatters: 'Plain gold carries ~10-14% GM while studded/LGD carries materially higher GM — product mix dictates profitability', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: 'Repeat & Upgrade Purchase Frequency (12-24m)', formula: 'Orders per Active Buyer over 12m (separate exchange vs fresh cash inflow)', unit: 'orders/yr', whyItMatters: 'High-ticket jewellery has lower annual order counts than consumables; repeat depends on gifting/daily wear', requiredSourceCategories: ['primary_fieldwork_uploads', 'public_company_disclosures'] },
        { key: 'paid_cac', label: 'Omnichannel Blended CAC', formula: '(Digital Ads + Store Marketing + Try-at-Home Cost) / New Transacting Buyers', unit: 'currency/buyer', whyItMatters: 'High consideration requires expensive trust-building & physical experience stores', requiredSourceCategories: ['primary_fieldwork_uploads', 'public_company_disclosures'] },
        { key: 'fulfilment_pct', label: 'Insured Logistics, Certification & Store Opex %', formula: '(Brinks/Insured Courier + IGI Cert + Packaging) / Net Sales', unit: '%', whyItMatters: 'Insured transit, hallmarking, and inventory working capital/gold-metal-loan hedging determine cash efficiency', requiredSourceCategories: ['pricing_channel_checks', 'supply_chain_import_export'] },
      ],
    };
  }

  if (vertical === 'tech_software') {
    const isHealthTechAdjacent = /\b(health|rcm|revenue\s+cycle|clinical|payer|ehr|emr|billing|patient|hospital|claims?)\b/i.test(
      `${industry} ${subSector}`
    );
    return {
      industryBoundaries: {
        includedSubsectors: [
          `System-of-record & audited workflow automation platforms for ${subSector || industry}`,
          'Developer infrastructure, core data planes, observability, security & API orchestration',
          'Vertical AI agents embedded directly in mission-critical enterprise operations with closed-loop outcome telemetry',
          isHealthTechAdjacent
            ? 'EHR-integrated revenue cycle, prior-authorization, clinical coding & denial-appeal automation'
            : 'Compliance-ready enterprise automation replacing fragmented legacy tools or manual back-office labor',
        ],
        excludedAdjacencies: [
          'IT services / body-shopping consulting agencies or manual BPO operations disguised as SaaS',
          'Thin LLM prompt wrappers lacking proprietary enterprise data loops, integration depth, or workflow switching costs',
          'Horizontal consumer AI novelty apps with high monthly churn and zero procurement budget owner',
        ],
        valueChainLayers: [
          'Choke Point 1 — Cloud Hyperscalers & Foundation Model Compute Providers (inference COGS & marketplace toll)',
          'Choke Point 2 — Core Enterprise Systems of Record (ERP / EHR / CRM API & integration queue gatekeepers)',
          'High-Capture Layer — Proprietary Orchestration, Audited Data Plane & Vertical Workflow Execution Platform',
          'Low-Margin Trap — Forward-Deployed Bespoke Implementation, Manual QA & Systems Integration (SI) Services',
          'Exit Acquirer Taxonomy — Horizontal Enterprise Software Suites, Cloud Hyperscalers, Vertical ERP/EHR Incumbents, Cybersecurity/Data Consolidators & Software PE Roll-Up Platforms',
        ],
      },
      customerSegments: [
        {
          segment: 'Mid-Market Functional & Commercial Teams',
          decisionMaker: 'VP / Functional Head + IT Security Reviewer',
          purchaseTrigger: 'Measurable operational ROI, fast integration with existing core stack, clean security posture',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Direct buyer budget, ACV ceiling & implementation-friction interviews (n >= 15)',
        },
        {
          segment: 'Regulated Enterprise & Multi-Site Organizations',
          decisionMaker: 'CIO / CISO / CFO / Procurement & Compliance Committee',
          purchaseTrigger: 'Auditability, deterministic SLA reliability, deep ERP/EHR integration, vendor consolidation ROI',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Procurement cycle duration, InfoSec/BAA bottleneck & pilot-to-production conversion audit',
        },
        {
          segment: 'Channel Partners, Cloud Marketplaces & Ecosystem Resellers',
          decisionMaker: 'Alliance / Solutions Engineering Lead',
          purchaseTrigger: 'Committed cloud-spend burn-down, repeatable deployment playbooks, joint account expansion',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Partner attach-rate & channel margin split reference calls',
        },
      ],
      regulatoryMap: {
        title: `Enterprise Security, Data Privacy, SOC 2 / ISO 27001 & AI Governance (${geography})`,
        governingBodies: isIndia
          ? [
              'MeitY (Digital Personal Data Protection / DPDP Act)',
              'CERT-In (Cybersecurity Incident Reporting Directions)',
              'SEBI (CSCRF Cybersecurity & Cyber Resilience Framework for Regulated Entities)',
              'RBI (Outsourcing & Data Localization Norms where financial-adjacent)',
              ...(isHealthTechAdjacent ? ['NHA / ABDM (Health Data Governance)', 'CDSCO (SaMD where clinical)'] : []),
            ]
          : [
              'AICPA (SOC 2 Type II Trust Services Criteria)',
              'ISO/IEC 27001 & ISO/IEC 42001 (Information Security & AI Management)',
              ...(isHealthTechAdjacent
                ? ['HHS OCR (HIPAA / HITECH & BAA Requirements)', 'CMS / ONC (Healthcare Interoperability & Claims Rules)', 'FDA (Clinical Decision Support / SaMD boundary)']
                : []),
              'EU GDPR & EU AI Act (Cross-Border Enterprise Governance)',
              'NIST / FedRAMP (Public-Sector & Regulated Enterprise Procurement)',
            ],
        complianceRequirements: [
          'SOC 2 Type II / ISO 27001 independent audit certification & vendor penetration testing',
          'Data residency, tenant isolation, role-based access control (RBAC) & zero-retention model training agreements',
          'Deterministic audit trails, hallucination/error-rate monitoring & human-override governance logs',
          ...(isHealthTechAdjacent ? ['Signed HIPAA Business Associate Agreements (BAA) / HITRUST readiness & PHI encryption'] : []),
        ],
        moatVsCostAssessment:
          'Security certifications and regulatory compliance gate enterprise procurement cycles (creating 3–12 month buyer friction) but function as table-stakes operating costs rather than a permanent moat against bundled incumbent suites.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Net Annual Contract Value (ACV)', formula: 'Contracted Annual Recurring Software Revenue (excl. one-time services) / Active Accounts', unit: 'currency/yr', whyItMatters: 'Dictates whether PLG, inside sales, or enterprise field GTM clears CAC payback hurdles', requiredSourceCategories: ['public_company_disclosures', 'pricing_channel_checks', 'primary_fieldwork_uploads'] },
        { key: 'gross_margin_pct', label: 'True Software Gross Margin % (net of cloud, LLM inference & implementation COGS)', formula: '(Recurring Software ARR - Cloud Hosting - Model Inference - Support/QA Labor) / Recurring ARR', unit: '%', whyItMatters: 'Hidden LLM inference costs and manual implementation/QA labor quietly compress SaaS exit multiples toward services valuations', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'paid_cac', label: 'Fully Loaded Sales, Marketing & Onboarding CAC', formula: '(S&M Comp + Paid Demand + Events + Unbilled Implementation Cost) / New Production Logos', unit: 'currency/account', whyItMatters: 'Enterprise procurement drag and pilot-to-production attrition inflate true CAC payback months', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: 'Effective Retention Horizon & Net Revenue Retention (NRR)', formula: '1 / Annual Gross Logo Churn (adjusted for Multi-Module / Usage Expansion)', unit: 'years', whyItMatters: 'Separates sticky systems-of-record from leaky point tools and thin AI wrappers', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
        { key: 'returns_rto_pct', label: 'Annual Gross Logo Churn & Implementation Services Drag %', formula: '(Churned ARR + Non-Recurring Services Cost Overrun) / Beginning ARR', unit: '%', whyItMatters: 'High SMB churn or unproductized onboarding permanently caps capital efficiency', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
      ],
    };
  }

  if (vertical === 'healthcare_bio') {
    return {
      industryBoundaries: {
        includedSubsectors: [
          `Clinically validated workflows, revenue-cycle automation, diagnostics & life-science platforms in ${subSector || industry}`,
          'Regulated Software as a Medical Device (SaMD), companion diagnostics & clinical decision systems',
          'Provider-enablement, prior-authorization, coding & reimbursement infrastructure with audited ROI',
        ],
        excludedAdjacencies: [
          'Unvalidated consumer wellness / lifestyle claims lacking clinical efficacy or regulatory rigor',
          'Manual medical-billing BPO / clinical staffing agencies lacking proprietary automation margin expansion',
          'Unreimbursed point-solution pilots unable to pass hospital CFO or payer budget committees',
        ],
        valueChainLayers: [
          'Choke Point 1 — Core EHR Systems & National Claims Clearinghouses (API integration queues & switching lock-in)',
          'Choke Point 2 — Regulatory Clearance, Clinical Validation & Payer Reimbursement Coding (FDA/CDSCO/CMS CPT approval gates)',
          'High-Capture Layer — Validated Clinical/Diagnostic IP, Autonomous Workflow Engine & Closed-Loop Payer-Outcome Intelligence',
          'Low-Margin Trap — Manual Medical Coding BPO, Custom Hospital IT Services & Unreimbursed Pilot Support',
          'Exit Acquirer Taxonomy — Core EHR Platform Vendors, National Claims Clearinghouses, Global MedTech & Diagnostics Primes, Managed Care Payers & Healthcare Software PE Consolidators',
        ],
      },
      customerSegments: [
        {
          segment: 'Health Systems, Hospitals & Multi-Site Provider Groups',
          decisionMaker: 'CFO / VP Revenue Cycle + CMIO / Medical Director + CISO / IT Committee',
          purchaseTrigger: 'Verified cash-collection lift, denial reduction, clinical accuracy, zero EHR workflow disruption',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Hospital CFO/CMIO procurement cycle, EHR integration queue & pilot-to-paid conversion interviews',
        },
        {
          segment: 'Commercial Payers, TPAs & National Diagnostic Chains',
          decisionMaker: 'Chief Medical Officer / VP Claims Operations / Procurement',
          purchaseTrigger: 'Medical-loss-ratio discipline, coding accuracy, turnaround speed, audit compliance',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Payer/diagnostic-chain contract structure, DSO & reimbursement policy reference calls',
        },
        {
          segment: 'Specialty Clinics, MSOs & Prescribing Physicians',
          decisionMaker: 'Managing Physician / Practice Administrator',
          purchaseTrigger: 'Faster deployment vs IDNs, immediate prior-auth/documentation burden relief, clear unit ROI',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Mid-market specialty group willingness-to-pay & daily clinician adherence study',
        },
      ],
      regulatoryMap: {
        title: `Clinical Clearance, FDA / HIPAA / CMS / CDSCO Reimbursement & Patient Data Compliance (${geography})`,
        governingBodies: isIndia
          ? [
              'CDSCO (Medical Device Rules 2017 & Clinical Trials)',
              'ICMR (Clinical Research & Ethical Guidelines)',
              'NABL / NABH (Laboratory & Hospital Accreditation)',
              'NHA / ABDM (Ayushman Bharat Digital Mission Interoperability)',
              'MeitY (DPDP Act Health Data Protection) & IRDAI (Payer / TPA Standards)',
            ]
          : [
              'US FDA (CDRH 510(k) / De Novo / PMA & SaMD / AI-ML Predetermined Change Control Plans)',
              'HHS OCR (HIPAA Privacy/Security Rules, HITECH & Business Associate Agreements)',
              'CMS (Medicare/Medicaid Reimbursement, CPT/ICD-10 Coding & Prior-Auth Interoperability Rules)',
              'CLIA / CAP (Clinical Laboratory Accreditation) & OSHA (Bloodborne Pathogen / Lab Safety)',
              'EMA / EU MDR (for European Clinical Expansion)',
            ],
        complianceRequirements: [
          'Clinical validation dossier, regulatory clearance pathway (FDA/CDSCO) & post-market pharmacovigilance/error monitoring',
          'HIPAA BAA / HITRUST / DPDP protected health information security, encryption & audit logging',
          'Validated CPT/ICD coding compliance, payer adjudication auditability & accredited lab/facility SOPs',
        ],
        moatVsCostAssessment:
          'Clinical trial dossiers, FDA/CDSCO clearances, and validated reimbursement codes build durable multi-year entry barriers, whereas baseline HIPAA/SOC 2 compliance acts as a mandatory procurement floor that lengthens sales cycles without stopping core EHR incumbents from bundling competing features.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Net Realised Revenue per Claim / Test / Hospital Contract', formula: 'Reimbursed + Contracted Net Cash Realisation (net of payer denials & GPO discounts)', unit: 'currency/unit', whyItMatters: 'Published list prices and gross billed charges routinely overstate net cash realization after denials and write-offs', requiredSourceCategories: ['regulatory_filings', 'public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'gross_margin_pct', label: 'Clinical / Platform Gross Margin % (net of reagents, QA coding labor & inference COGS)', formula: '(Net Revenue - Reagents/Consumables - Clinical/Coding QA Labor - Hosting/Inference) / Net Revenue', unit: '%', whyItMatters: 'Separates scalable software/assay platforms from human-in-the-loop tech-enabled BPO services', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'paid_cac', label: 'Enterprise Provider Acquisition & EHR Integration CAC', formula: '(Field Medical/Enterprise Sales + Security/BAA Audit + Unbilled EHR Onboarding) / Live Production Accounts', unit: 'currency/account', whyItMatters: '6–18 month hospital sales cycles and custom EHR onboarding severely extend CAC payback', requiredSourceCategories: ['primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: 'Annual Clinical Utilization & Multi-Site Net Retention', formula: 'Active Claims/Tests/Modules per Deployed Health System per Year', unit: 'units/yr', whyItMatters: 'Multi-department expansion after Pilot #1 proves workflow lock-in vs pilot purgatory', requiredSourceCategories: ['academic_research', 'primary_fieldwork_uploads'] },
        { key: 'returns_rto_pct', label: 'Claim Rework, Denial Rate & Reimbursement DSO Drag %', formula: '(Denied/Reworked Claims + Bad Debt Write-Offs) / Gross Billed Revenue', unit: '%', whyItMatters: 'High exception rates force manual labor intervention and stretch working capital beyond 90+ days', requiredSourceCategories: ['regulatory_filings', 'primary_fieldwork_uploads'] },
      ],
    };
  }

  if (vertical === 'deep_tech_hardware') {
    return {
      industryBoundaries: {
        includedSubsectors: [
          `Brownfield retrofit robotics, industrial automation, autonomous systems & core physical IP in ${subSector || industry}`,
          'Modular perception, vision-guided control software & edge autonomy stacks paired with standardized hardware',
          'Capital-efficient Hardware-as-a-Service / Robotics-as-a-Service (RaaS) backed by repeatable multi-site fleet software',
        ],
        excludedAdjacencies: [
          'Bespoke factory systems-integration (SI) consulting shops scaling linearly with custom field engineering headcount',
          'Commoditized off-the-shelf robotic arm/hardware resellers lacking proprietary software, sensing, or patent IP',
          'Pure grant-funded lab prototypes lacking industrial uptime reliability or sub-24-month plant payback path',
        ],
        valueChainLayers: [
          'Choke Point 1 — Precision Mechanical Components, Actuators, Semiconductors & Specialty Sensors (global OEM supply & lead-time risk)',
          'High-Capture Layer — Proprietary Autonomy/Perception Software, Modular Retrofit Interface IP & Fleet Uptime Telemetry',
          'Choke Point 2 & Low-Margin Trap — Factory Systems Integrators (SIs), Custom Fixturing, PLC Interfacing & Field Commissioning Services',
          'Operational Risk Layer — On-Site Maintenance, Remote Teleop Fallback, Spare-Parts Inventory & Warranty RMA SLAs',
          'Exit Acquirer Taxonomy — Global Industrial Robotics & PLC Automation OEMs, Factory Machinery Conglomerates, Warehouse/Logistics Automation Primes, Defense/Aerospace Contractors & Industrial Tech PE Platforms',
        ],
      },
      customerSegments: [
        {
          segment: 'Brownfield Manufacturing & Warehouse Operations Plants',
          decisionMaker: 'VP Operations / Plant Manager + Manufacturing Engineering + EHS Safety Officer',
          purchaseTrigger: 'Chronic shift-labor shortages, zero-downtime brownfield retrofit compatibility, crisp labor/throughput payback',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Plant manager interviews measuring payback threshold, downtime tolerance & Pilot-to-Plant-#5 rollout friction',
        },
        {
          segment: 'Tier-1 Industrial Systems Integrators & Machinery OEMs',
          decisionMaker: 'Head of Automation Partnerships / OEM Product Director',
          purchaseTrigger: 'Faster cell commissioning hours, modular retrofit upgrade margin for legacy installed machinery base',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Channel integrator margin-split & third-party installability validation calls',
        },
        {
          segment: 'Enterprise Fleet, Logistics & Regulated Industrial Asset Owners',
          decisionMaker: 'Chief Supply Chain Officer / CFO / Corporate Procurement',
          purchaseTrigger: 'Multi-site standardization, contractual uptime SLA guarantees, predictable OpEx/RaaS vs CapEx budgeting',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Enterprise CapEx vs RaaS financing committee & multi-site contract structure interviews',
        },
      ],
      regulatoryMap: {
        title: `Industrial Robotics Safety, OSHA / ISO / BIS Standards & Hardware Certification (${geography})`,
        governingBodies: isIndia
          ? [
              'BIS (Bureau of Indian Standards — Compulsory Machinery, Electrical & Electronics Safety Certification)',
              'DGFASLI / Ministry of Labour (Factories Act Industrial Machine Guarding & Workplace Safety)',
              'WPC / TEC (Wireless/RF Equipment Type Approval) & DGCA (where aerial/autonomous drones apply)',
              'SEBI / DPIIT / PLI Industrial Compliance & Customs Tariff Authorities',
            ]
          : [
              'OSHA (29 CFR 1910 General Industry Machine Guarding & Industrial Robotics Safety)',
              'ISO 10218-1/2 & ISO/TS 15066 (Industrial & Collaborative Robot Safety Standards)',
              'ANSI/RIA R15.06 (US Industrial Robot Systems Safety Requirements)',
              'UL / NRTL Electrical Safety, FCC RF Emissions & EU CE Machinery Regulation',
              'US Commerce BIS / Export Controls (EAR / ITAR where dual-use semiconductors or autonomy apply)',
            ],
        complianceRequirements: [
          'Site-level risk assessment, emergency-stop/force-limiting safety certification & EHS plant sign-off prior to live operation',
          'Electrical/RF hardware certifications (UL/FCC/CE/BIS) and deterministic fault-recovery testing under production speeds',
          'Contractual uptime SLA compliance, cyber-physical PLC network segmentation & component export-control screening',
        ],
        moatVsCostAssessment:
          'Industrial safety certifications (OSHA/ISO 10218/BIS) create meaningful engineering lead time against lightweight software startups, yet act primarily as a required floor — durable moats depend on granted patents, modular zero-downtime retrofit IP, edge-failure telemetry datasets, and multi-site fleet switching costs.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Hardware ASP / Annual RaaS Contract Value per Workcell', formula: 'Upfront Unit Sale + Annual Recurring Autonomy Software & Maintenance Fee per Deployed Cell', unit: 'currency/cell', whyItMatters: 'Determines unit payback against BOM, field commissioning cost, and customer shift-labor replacement ROI', requiredSourceCategories: ['pricing_channel_checks', 'public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'gross_margin_pct', label: 'Blended Hardware + Software Gross Margin % (net of BOM & field integration COGS)', formula: '(Total Cell Revenue - Landed BOM - Shipping - Field Commissioning Labor - Warranty Reserve) / Total Revenue', unit: '%', whyItMatters: 'Separates scalable software-rich retrofit platforms from low-margin custom systems integrators', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'paid_cac', label: 'Enterprise Sales & Pilot Commissioning CAC', formula: '(Field Engineering Sales + Proof-of-Concept Demo Cell Cost + Unbilled Integration Hours) / Multi-Site Accounts', unit: 'currency/account', whyItMatters: 'Expensive hand-tuned single-plant pilots destroy capital efficiency if multi-site fleet conversion stalls', requiredSourceCategories: ['primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: 'Multi-Site Fleet Expansion & Software Renewal Rate', formula: 'Active Deployed Units per Account Year 2 / Year 1 (plus Software Attach Renewal)', unit: 'units/yr', whyItMatters: 'Proves repeatability beyond Pilot #1 and drives software-like enterprise valuation multiples', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
        { key: 'returns_rto_pct', label: 'Warranty RMA, Field Downtime & Spare-Parts Leakage %', formula: '(Warranty Replacements + Unplanned Field Service Truck Rolls + SLA Credits) / Recurring Revenue', unit: '%', whyItMatters: 'High field failure rates rapidly turn nominal RaaS recurring revenue contribution-negative', requiredSourceCategories: ['primary_fieldwork_uploads', 'supply_chain_import_export'] },
      ],
    };
  }

  if (vertical === 'fintech') {
    return {
      industryBoundaries: {
        includedSubsectors: [`Regulated financial infrastructure, payments, credit, or treasury workflows in ${subSector || industry}`],
        excludedAdjacencies: ['Unlicensed shadow lending or unregulated speculative token schemes'],
        valueChainLayers: ['Sponsor banks / regulated balance sheets', 'Orchestration, underwriting & compliance layer', 'End merchants, SMEs, or retail borrowers'],
      },
      customerSegments: [
        { segment: 'SMEs & Mid-Market CFO/Finance Teams', decisionMaker: 'CFO / Finance Controller', purchaseTrigger: 'Working capital speed, reconciliation accuracy, compliance automation', spendStatus: 'unknown_until_researched', validationMethod: 'Finance buyer interviews & pricing audits' },
        { segment: 'Banks, NBFCs & Regulated Institutions', decisionMaker: 'Head of Risk / Compliance / Digital', purchaseTrigger: 'Loss-ratio reduction, regulatory audit readiness', spendStatus: 'unknown_until_researched', validationMethod: 'Bank risk-officer reference calls' },
      ],
      regulatoryMap: {
        title: `Prudential Financial Licensing & Compliance (${geography})`,
        governingBodies: isIndia ? ['RBI', 'SEBI', 'NPCI', 'IRDAI', 'FIU-IND'] : ['SEC', 'FINRA', 'OCC / Fed', 'CFPB', 'FinCEN'],
        complianceRequirements: ['Licensing / sponsor-bank oversight', 'KYC/AML & PCI-DSS compliance', 'Capital adequacy & default-loss guarantee limits'],
        moatVsCostAssessment: 'Licensing slows entrants, yet sudden regulatory circulars can compress take-rates or prohibit business models overnight.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Net Take-Rate Revenue per Active Account', formula: 'TPV * Net Take-Rate (after interchange/bank share) + SaaS Fee', unit: 'currency/account', whyItMatters: 'Gross TPV/GPV is vanity; only net take-rate after bank/network fees accrues to the company', requiredSourceCategories: ['regulatory_filings', 'public_company_disclosures'] },
        { key: 'gross_margin_pct', label: 'Net Contribution Margin % (after credit losses & network fees)', formula: '(Net Revenue - Payment Rails - Fraud/Credit Loss) / Net Revenue', unit: '%', whyItMatters: 'Unpriced credit loss or fraud wipes out fintech contribution across cycles', requiredSourceCategories: ['regulatory_filings', 'primary_fieldwork_uploads'] },
        { key: 'paid_cac', label: 'Merchant / Borrower Acquisition Cost', formula: 'Field/Digital S&M + Onboarding KYC Cost / Activated Accounts', unit: 'currency/account', whyItMatters: 'KYC drop-off and activation friction double effective CAC', requiredSourceCategories: ['primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: 'Active Account Retention & Cohort Tenure', formula: 'Cohort Net Revenue Retention across 12m cycles', unit: 'years', whyItMatters: 'Merchant churn or borrower single-loan usage caps LTV', requiredSourceCategories: ['primary_fieldwork_uploads'] },
      ],
    };
  }

  if (vertical === 'consumer_cpg') {
    const isFoodBev = /\b(foods?|beverages?|drinks?|snacks?|nutrition|nutraceuticals?|electrolytes?|hydration|kombucha|probiotics?|protein|dairy|coffee|tea|chocolates?|spices?|condiments?|packaged)\b/i.test(
      `${industry} ${subSector}`
    );
    return {
      industryBoundaries: {
        includedSubsectors: isFoodBev
          ? [
              `Clean-label / functional branded formulations in ${subSector || industry} (${geography})`,
              'Ambient or shelf-stable repeat consumption SKUs built for quick commerce & modern trade',
              'Owned brand IP with defensible taste/formulation repeat',
            ]
          : [
              `Branded high-repeat consumer challengers in ${subSector || industry} (${geography})`,
              'Category-defining SKUs with verified repeat replenishment and >50% gross margin headroom',
            ],
        excludedAdjacencies: [
          'Unbranded private-label / white-label trading with <40% gross margin',
          'Paid-ad dependent novelty D2C brands lacking verified 12-month full-price repeat',
          'Perishable cold-chain operations with unsustainable reverse logistics / expiry RTV drag',
        ],
        valueChainLayers: [
          'Upstream raw ingredients, flavours/actives & contract co-manufacturing (CMOs)',
          `Formulation IP, brand positioning & packaging architecture in ${industry}`,
          'Quick commerce (Blinkit/Zepto/Instamart), marketplaces, owned D2C & general trade distribution',
        ],
      },
      customerSegments: [
        {
          segment: `Urban Tier-1 & Metro Repeat Consumers (${geography})`,
          decisionMaker: 'Health- and quality-conscious household/individual buyer',
          purchaseTrigger: 'Clean ingredients, daily habit utility, instant 10-minute quick-commerce availability',
          spendStatus: 'unknown_until_researched',
          validationMethod: `Repeat-order cohort audit & blind taste/price-elasticity test in ${industry}`,
        },
        {
          segment: 'Value-Conscious Mainstream Upgraders (Tier-1/2)',
          decisionMaker: 'Household grocery shopper upgrading from legacy FMCG',
          purchaseTrigger: 'Accessible trial pack price point, visible trust certifications, retail shelf visibility',
          spendStatus: 'unknown_until_researched',
          validationMethod: 'Price-pack architecture check across Blinkit/Amazon/modern trade shelves',
        },
      ],
      regulatoryMap: {
        title: isFoodBev
          ? `Food Safety, Nutraceutical Claims & Packaged Goods Regime (${geography})`
          : `Consumer Safety, Quality Certification & Labelling Regime (${geography})`,
        governingBodies: isIndia
          ? isFoodBev
            ? [
                'FSSAI (Food Safety and Standards Authority of India — Nutraceuticals & Functional Foods Regulations)',
                'Legal Metrology (Packaged Commodities) Rules',
                'ASCI (Advertising Standards Council of India — Health & Nutrition Claim Guidelines)',
              ]
            : [
                'BIS (Bureau of Indian Standards — Mandatory QCO Product Certification)',
                'Legal Metrology (Packaged Commodities) Rules',
                'CCPA (Central Consumer Protection Authority)',
              ]
          : ['FDA / FTC Consumer Product Safety & Labelling Authorities'],
        complianceRequirements: isFoodBev
          ? [
              'FSSAI product approval / nutraceutical category licensing & batch lab COA testing',
              'Substantiated front-of-pack nutritional & clean-label claims (zero misleading sugar/protein claims)',
              'Shelf-life stability & dark-store expiry compliance (typically >=70% remaining shelf life at warehouse inwarding)',
            ]
          : [
              'Mandatory BIS / product safety certification & batch quality testing',
              'MRP, country-of-origin, and consumer labelling compliance under Legal Metrology',
            ],
        moatVsCostAssessment:
          'Regulatory compliance screens out uncertified kitchen/grey-market entrants from quick commerce and modern trade, but functions as an operating floor rather than a moat against Hindustan Unilever, Tata Consumer, Nestle, or ITC.',
      },
      operatingMetrics: [
        { key: 'net_order_value', label: 'Net Order Value / ASP', formula: 'MRP - Channel Discounts - GST', unit: 'currency/order', whyItMatters: 'Must absorb physical weight logistics, packaging & dark-store inwarding fees', requiredSourceCategories: ['pricing_channel_checks', 'primary_fieldwork_uploads'] },
        { key: 'gross_margin_pct', label: 'Brand Gross Margin %', formula: '(Net Revenue - Landed Ingredients/BOM - Co-Man - Primary Packaging) / Net Revenue', unit: '%', whyItMatters: 'Consumer brands below 50% GM struggle to stay contribution-positive after 25–35% quick-commerce take + ads', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
        { key: 'orders_per_customer_12m', label: '12-Month Full-Price Repeat Rate', formula: 'Total Full-Price Orders in 12m / Cohort New Buyers', unit: 'orders/yr', whyItMatters: 'Separates true daily-habit consumer brands from one-time curiosity trial', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
        { key: 'paid_cac', label: 'Blended & Paid CAC (incl. Q-Com Ads)', formula: '(Performance Ads + Quick-Commerce Search/Listing Spend) / Paid New Customers', unit: 'currency/customer', whyItMatters: 'Quick-commerce ad bidding inflates effective CAC unless organic brand pull compounds', requiredSourceCategories: ['quick_commerce_retail', 'primary_fieldwork_uploads'] },
      ],
    };
  }

  // Marketplace, Deep Tech, Climate, General Venture
  return {
    industryBoundaries: {
      includedSubsectors: [
        `Core branded / differentiated offerings in ${subSector || industry} (${geography})`,
        'High-retention repeat or workflow-anchored category wedges',
      ],
      excludedAdjacencies: [
        'Pure unbranded commodity trading / dropshipping resellers',
        'Low-margin contract manufacturing without brand/IP ownership',
      ],
      valueChainLayers: [
        'Upstream raw material / component / contract production',
        `Product design, IP & brand ownership in ${industry}`,
        'Direct, marketplace, retail, or enterprise distribution channels',
      ],
    },
    customerSegments: [
      { segment: `Core Early-Adopter ${industry} Buyers (${geography})`, decisionMaker: 'Primary category buyer', purchaseTrigger: 'Clear quality/efficacy/ROI advantage over incumbents', spendStatus: 'unknown_until_researched', validationMethod: `Primary buyer survey & pricing sensitivity test in ${industry}` },
      { segment: `Mainstream Urban / Commercial ${industry} Buyers`, decisionMaker: 'Value-conscious repeat buyer', purchaseTrigger: 'Accessible price band, broad distribution availability, trust', spendStatus: 'unknown_until_researched', validationMethod: 'Channel price-pack & retailer interviews' },
    ],
    regulatoryMap: {
      title: `Sector Standards, Consumer Protection & Licensing Regime for ${industry} (${geography})`,
      governingBodies: isIndia
        ? ['Relevant Indian sectoral regulator (FSSAI / BIS / MeitY / MCA as applicable)', 'Legal Metrology & Consumer Protection Authorities']
        : ['Applicable national product safety, labelling & trade regulators'],
      complianceRequirements: [
        'Mandatory product safety, labelling, and quality certification audits',
        'Tax, invoicing, warranty/returns, and channel compliance',
      ],
      moatVsCostAssessment: 'Compliance is a necessary operating floor rather than a standalone permanent moat against well-capitalized incumbents.',
    },
    operatingMetrics: [
      { key: 'net_order_value', label: 'Net Order / Transaction Value', formula: 'Gross Price - Discounts - Taxes', unit: 'currency/unit', whyItMatters: 'Determines absolute gross profit rupees/dollars available to cover logistics and CAC', requiredSourceCategories: ['pricing_channel_checks', 'primary_fieldwork_uploads'] },
      { key: 'gross_margin_pct', label: 'Gross Margin %', formula: '(Net Revenue - Landed COGS) / Net Revenue', unit: '%', whyItMatters: 'Sets ceiling on channel fees, fulfilment, returns, and marketing spend', requiredSourceCategories: ['public_company_disclosures', 'primary_fieldwork_uploads'] },
      { key: 'paid_cac', label: 'Paid Customer Acquisition Cost', formula: 'Paid Acquisition Spend / Paid New Customers', unit: 'currency/customer', whyItMatters: 'Paid performance channels saturate rapidly; organic share is decisive', requiredSourceCategories: ['primary_fieldwork_uploads'] },
      { key: 'orders_per_customer_12m', label: '12-Month Repeat Cadence / Retention', formula: 'Orders or Renewals per Customer over 12 Months', unit: 'units/yr', whyItMatters: 'One-off trial without repeat destroys venture capital efficiency', requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'] },
    ],
  };
}

export function buildDynamicResearchPlan(params: {
  industry: string;
  subSector?: string;
  geography?: string;
  researchMode?: ResearchModeV4;
  fundDna?: FundDnaMandateV4 | null;
  archetypeHint?: BusinessModelArchetype;
}): DynamicResearchPlanV4 {
  const industry = params.industry.trim();
  if (!industry) {
    throw new Error('Industry name is required to build a dynamic research plan.');
  }
  const subSector = (params.subSector || '').trim() || industry;
  const geography = (params.geography || params.fundDna?.parameters.geographyFocus?.[0] || 'India').trim();
  const researchMode = normalizeResearchModeV4(params.researchMode);
  const modeBudget = RESEARCH_MODE_BUDGETS_V4[researchMode];
  let vertical = classifyIndustryVerticalV4(industry, subSector);
  if (vertical === 'general_venture' && params.archetypeHint) {
    if (params.archetypeHint === 'consumer_repeat_cpg') vertical = 'consumer_cpg';
    else if (params.archetypeHint === 'b2b_saas') vertical = 'tech_software';
    else if (params.archetypeHint === 'fintech_infra') vertical = 'fintech';
    else if (params.archetypeHint === 'healthcare_bio') vertical = 'healthcare_bio';
    else if (params.archetypeHint === 'marketplace') vertical = 'marketplace';
    else if (params.archetypeHint === 'deep_tech_hardware') vertical = 'deep_tech_hardware';
  }
  const archetype = mapVerticalToArchetypeV4(vertical);
  const sourcePlan = routeSourcesForIndustry(industry, geography, subSector);
  const profile = buildIndustrySpecificProfile(industry, subSector, geography, vertical);

  const discoveryQueries = [
    `${industry} ${geography} market structure leading companies`,
    `${subSector} ${geography} emerging startups brands`,
    `${industry} ${geography} public company annual report revenue margin`,
    `${industry} ${geography} regulatory standards compliance`,
    `${industry} consumer behavior adoption study`,
  ].slice(0, Math.max(2, Math.ceil(modeBudget.maxQueries * 0.4)));

  const financialMetricQueries = [
    `${industry} ${geography} market size retail value CAGR`,
    `${industry} gross margin unit economics channel take rate`,
    `${industry} repeat purchase retention rate customer acquisition cost`,
    `${industry} ${geography} M&A acquisition valuation multiples`,
    `${industry} working capital inventory days distribution margin`,
  ].slice(0, Math.max(1, Math.ceil(modeBudget.maxQueries * 0.35)));

  const counterEvidenceQueries = modeBudget.runCounterEvidenceSearch
    ? [
        `${industry} ${geography} startup failures shutdowns challenges`,
        `${industry} ${geography} regulatory crackdown recall complaint`,
        `${industry} high CAC churn margin compression incumbent competition`,
        `${industry} discounting quick commerce profitability challenges`,
      ].slice(0, Math.max(2, Math.floor(modeBudget.maxQueries * 0.25)))
    : [];

  const researchQuestions: ResearchQuestionV4[] = [
    {
      id: 'rq_market_tam',
      category: 'market_structure',
      question: `What is the independently verified retail/gross market size, historical CAGR, and net-revenue realisation ratio for ${industry} in ${geography}?`,
      targetVariables: ['base_market_retail_value', 'market_cagr_pct', 'brand_net_realisation_pct'],
      requiredSourceCategories: ['regulatory_filings', 'government_statistics', 'public_company_disclosures', 'market_research_reports'],
      priority: 'critical',
    },
    {
      id: 'rq_segment_sam',
      category: 'market_structure',
      question: `What share of ${industry} spend in ${geography} is realistically addressable for differentiated challengers (${subSector}) vs entrenched mass/unorganized incumbents?`,
      targetVariables: ['target_segment_share_pct', 'addressable_buyers_pct', 'accessible_channels_pct', 'leader_som_share_pct'],
      requiredSourceCategories: ['government_statistics', 'industry_trade_associations', 'primary_fieldwork_uploads'],
      priority: 'critical',
    },
    {
      id: 'rq_unit_econ',
      category: 'unit_economics',
      question: `What are audited net order/contract values, landed gross margins, and variable fulfilment/returns costs in ${industry}?`,
      targetVariables: ['net_order_value', 'gross_margin_pct', 'fulfilment_pct', 'returns_rto_pct', 'payment_fee_pct'],
      requiredSourceCategories: ['public_company_disclosures', 'pricing_channel_checks', 'primary_fieldwork_uploads'],
      priority: 'critical',
    },
    {
      id: 'rq_repeat_cac',
      category: 'retention_repeat',
      question: `What is full-price 12-month cohort repeat/NRR and blended CAC (separating organic vs paid demand) for emerging ${industry} leaders?`,
      targetVariables: ['orders_per_customer_12m', 'paid_cac', 'organic_share_pct'],
      requiredSourceCategories: ['primary_fieldwork_uploads', 'customer_reviews_sentiment'],
      priority: 'critical',
    },
    {
      id: 'rq_channel_margin',
      category: 'distribution_channel',
      question: `How much of gross margin is captured by intermediary channels, marketplaces, or working capital days in ${industry} (${geography})?`,
      targetVariables: ['brand_net_realisation_pct', 'fulfilment_pct'],
      requiredSourceCategories: ['pricing_channel_checks', 'quick_commerce_retail', 'public_company_disclosures'],
      priority: 'high',
    },
    {
      id: 'rq_regulation',
      category: 'regulatory_compliance',
      question: `How do ${profile.regulatoryMap.governingBodies.slice(0, 2).join(' / ')} compliance rules affect time-to-market, cost structure, and enforcement risk in ${industry}?`,
      targetVariables: [],
      requiredSourceCategories: ['regulatory_filings', 'litigation_enforcement_records'],
      priority: 'high',
    },
    {
      id: 'rq_defensibility',
      category: 'competitive_moat',
      question: `What stops incumbent leaders or fast followers in ${industry} from replicating a breakout startup's positioning, formulation, or workflow?`,
      targetVariables: [],
      requiredSourceCategories: ['patents_ip', 'public_company_disclosures', 'customer_reviews_sentiment'],
      priority: 'high',
    },
    {
      id: 'rq_exit_returns',
      category: 'exit_returns',
      question: `What verified M&A or IPO multiples exist for profitable ${industry} companies in ${geography}, and what entry post-money cap is required to clear Fund DNA return hurdles?`,
      targetVariables: ['entry_post_money', 'target_revenue_scale'],
      requiredSourceCategories: ['public_company_disclosures', 'private_market_databases', 'news_trade_press'],
      priority: 'high',
    },
  ];

  const initialHypotheses: InitialHypothesisV4[] = [
    {
      id: 'hyp_01_sam',
      statement: `Addressable ${subSector} demand in ${geography} is large enough to support a venture-scale leader without requiring unrealistic (>20%) SAM share.`,
      falsificationCondition: `Verified bottom-up SAM implies required leader share >20% of addressable SAM to hit fund target revenue scale.`,
      requiredEvidence: 'Primary buyer count & spend triangulation + public peer revenue benchmarks.',
    },
    {
      id: 'hyp_02_unit_econ',
      statement: `Top-quartile ${industry} challengers achieve positive pre-marketing contribution margin and >= 3.0x blended 12m LTV:CAC without perpetual discounting.`,
      falsificationCondition: `Audited cohorts show <1.5x blended LTV:CAC or negative contribution after channel take-rates and returns.`,
      requiredEvidence: 'SKU/account-level contribution P&L and 12-month full-price cohort tables.',
    },
    {
      id: 'hyp_03_moat',
      statement: `Differentiated ${industry} startups can compound organic demand, trust, or switching costs faster than incumbents can copy the wedge.`,
      falsificationCondition: `Incumbents replicate hero offering at 20%+ lower price and capture shelf/buyer share within 12 months.`,
      requiredEvidence: 'Branded organic share, IP/formulation/switching-cost audit, and buyer interviews.',
    },
    {
      id: 'hyp_04_entry_math',
      statement: `Disciplined entry valuation within Fund DNA parameters yields >= 2.5x–3.0x probability-weighted MOIC after realistic write-off and dilution modeling.`,
      falsificationCondition: `Live entry round pricing pushes probability-weighted MOIC below 1.8x across reasonable exit multiples.`,
      requiredEvidence: 'Verified round comps, cap-table dilution model, and domestic strategic exit multiples.',
    },
  ];

  return {
    planId: `rplan_${crypto.randomBytes(5).toString('hex')}`,
    createdAt: new Date().toISOString(),
    industry,
    subSector,
    geography,
    vertical,
    archetype,
    researchMode,
    modeBudget,
    industryBoundaries: profile.industryBoundaries,
    customerSegments: profile.customerSegments,
    regulatoryMap: profile.regulatoryMap,
    operatingMetrics: profile.operatingMetrics,
    sourcePlan,
    queriesByPhase: {
      discoveryQueries,
      financialMetricQueries,
      counterEvidenceQueries,
    },
    researchQuestions,
    initialHypotheses,
    hardcodedFactualDefaultsCount: 0,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. Conservative Numeric Observation Extractor (Never Fabricates!)          */
/* -------------------------------------------------------------------------- */

export function extractObservationsFromSources(
  sources: RetrievedSourceItemV4[],
  currencyName: 'INR' | 'USD',
  geography: string
): ExtractedNumericObservationV4[] {
  const out: ExtractedNumericObservationV4[] = [];
  for (const s of sources) {
    if (s.isSyndicatedCopy) continue;
    const text = `${s.title} ${s.excerpt}`;

    // Market size pattern (e.g. "market size of ₹12,500 crore" or "market valued at $4.2 billion")
    const inrTamMatch = text.match(/market[^.]{0,55}?(?:₹|INR\s*)\s*([\d,]+(?:\.\d+)?)\s*(?:cr|crore)/i);
    const usdTamMatch = text.match(/market[^.]{0,55}?(?:\$|USD\s*)\s*([\d,]+(?:\.\d+)?)\s*(million|billion|m\b|b\b)/i);
    if (inrTamMatch) {
      const val = Number(inrTamMatch[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0) {
        out.push({
          variableName: 'base_market_retail_value',
          numericValue: val,
          unit: 'INR crore',
          currency: 'INR',
          period: s.publishedDate.slice(0, 4),
          geography,
          sourceId: s.id,
          sourceTitle: `${s.publisher}: ${s.title}`,
          sourceUrl: s.url,
          sourceDate: s.publishedDate,
          epistemicClass: s.epistemicClass,
          confidence: s.reliabilityScore,
          excerpt: s.excerpt.slice(0, 220),
        });
      }
    } else if (usdTamMatch) {
      const raw = Number(usdTamMatch[1].replace(/,/g, ''));
      const mult = /^b/i.test(usdTamMatch[2]) ? 1000 : 1;
      const val = Number((raw * mult).toFixed(2));
      if (Number.isFinite(val) && val > 0) {
        out.push({
          variableName: 'base_market_retail_value',
          numericValue: val,
          unit: 'USD million',
          currency: 'USD',
          period: s.publishedDate.slice(0, 4),
          geography,
          sourceId: s.id,
          sourceTitle: `${s.publisher}: ${s.title}`,
          sourceUrl: s.url,
          sourceDate: s.publishedDate,
          epistemicClass: s.epistemicClass,
          confidence: s.reliabilityScore,
          excerpt: s.excerpt.slice(0, 220),
        });
      }
    }

    // CAGR pattern (e.g. "CAGR of 14.5%")
    const cagrMatch = text.match(/(?:cagr|compound annual growth)[^.]{0,30}?(\d+(?:\.\d+)?)\s*%/i);
    if (cagrMatch) {
      const val = Number(cagrMatch[1]);
      if (Number.isFinite(val) && val > 0 && val <= 60) {
        out.push({
          variableName: 'market_cagr_pct',
          numericValue: val,
          unit: '%',
          currency: 'N/A',
          period: s.publishedDate.slice(0, 4),
          geography,
          sourceId: s.id,
          sourceTitle: `${s.publisher}: ${s.title}`,
          sourceUrl: s.url,
          sourceDate: s.publishedDate,
          epistemicClass: s.epistemicClass,
          confidence: s.reliabilityScore,
          excerpt: s.excerpt.slice(0, 220),
        });
      }
    }

    // Gross margin pattern (e.g. "gross margin of 62%")
    const gmMatch = text.match(/gross\s+margin[^.]{0,25}?(\d+(?:\.\d+)?)\s*%/i);
    if (gmMatch) {
      const val = Number(gmMatch[1]);
      if (Number.isFinite(val) && val >= 5 && val <= 96) {
        out.push({
          variableName: 'gross_margin_pct',
          numericValue: val,
          unit: '%',
          currency: 'N/A',
          period: s.publishedDate.slice(0, 4),
          geography,
          sourceId: s.id,
          sourceTitle: `${s.publisher}: ${s.title}`,
          sourceUrl: s.url,
          sourceDate: s.publishedDate,
          epistemicClass: s.epistemicClass,
          confidence: s.reliabilityScore,
          excerpt: s.excerpt.slice(0, 220),
        });
      }
    }

    // AOV / ACV pattern
    const aovMatch = text.match(/(?:aov|average\s+order\s+value|acv)[^.]{0,25}?(?:₹|\$)\s*([\d,]+(?:\.\d+)?)/i);
    if (aovMatch) {
      const val = Number(aovMatch[1].replace(/,/g, ''));
      const isInrText = /₹/.test(aovMatch[0]);
      if (Number.isFinite(val) && val > 0) {
        out.push({
          variableName: 'net_order_value',
          numericValue: val,
          unit: isInrText ? 'INR' : currencyName,
          currency: isInrText ? 'INR' : 'USD',
          period: s.publishedDate.slice(0, 4),
          geography,
          sourceId: s.id,
          sourceTitle: `${s.publisher}: ${s.title}`,
          sourceUrl: s.url,
          sourceDate: s.publishedDate,
          epistemicClass: s.epistemicClass,
          confidence: s.reliabilityScore,
          excerpt: s.excerpt.slice(0, 220),
        });
      }
    }
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* 4. Bounded Multi-Iteration Research Loop via runBoundedLoop                */
/* -------------------------------------------------------------------------- */

export async function executeResearchLoopV4(params: {
  plan: DynamicResearchPlanV4;
  principal?: RequestPrincipal;
  enableLiveNetwork?: boolean;
  targetUrls?: string[];
  rssFeedUrls?: string[];
  primaryContextNotes?: string;
  currency?: 'INR' | 'USD';
  fetchImpl?: FetchLike;
}): Promise<ResearchExecutionResultV4> {
  const { plan } = params;
  const budget = plan.modeBudget;
  const enableLive = params.enableLiveNetwork !== false;
  const currency = params.currency ?? (/\bindia\b/i.test(plan.geography) ? 'INR' : 'USD');

  interface LoopState {
    rawSources: RetrievedSourceItemV4[];
    adapterLogs: ResearchExecutionResultV4['adapterLogs'];
    queriesExecuted: string[];
    observations: ExtractedNumericObservationV4[];
  }

  type AdapterLogStatus = ResearchExecutionResultV4['adapterLogs'][number]['status'];
  type StandardAdapterResult = {
    items: RetrievedSourceItemV4[];
    status: AdapterLogStatus;
    note: string;
  };
  type UrlAdapterResult = {
    item: RetrievedSourceItemV4 | null;
    status: 'ok' | 'degraded' | 'blocked_ssrf';
    jsRenderRequired: boolean;
    note: string;
  };
  type FinBatchEntry = {
    q: string;
    oaRes: PromiseSettledResult<StandardAdapterResult>;
    tavRes: PromiseSettledResult<StandardAdapterResult>;
  };
  type CounterBatchEntry = {
    q: string;
    secRes: PromiseSettledResult<StandardAdapterResult>;
    tavRes: PromiseSettledResult<StandardAdapterResult>;
  };
  type ExtraIterEntry = {
    crRes: PromiseSettledResult<StandardAdapterResult>;
    exaRes: PromiseSettledResult<StandardAdapterResult>;
  };

  const maxIter = Math.max(1, Math.min(8, budget.maxIterations));
  const primaryQuery =
    plan.queriesByPhase.discoveryQueries[0] || `${plan.industry} ${plan.geography}`;
  const urlsToFetch = (params.targetUrls ?? []).slice(0, budget.maxUrlsToFetch);
  const feedsToFetch = (params.rssFeedUrls ?? []).slice(0, 3);
  const finQueries = plan.queriesByPhase.financialMetricQueries.slice(0, 2);
  const counterQueries = plan.queriesByPhase.counterEvidenceQueries.slice(0, 2);
  const extraQueryForIteration = (iter: number): string => {
    const extraIdx = iter - 2;
    return (
      plan.queriesByPhase.financialMetricQueries[extraIdx] ||
      plan.queriesByPhase.discoveryQueries[extraIdx] ||
      plan.queriesByPhase.counterEvidenceQueries[extraIdx - 1] ||
      `${plan.industry} ${plan.geography} audited filings profitability`
    );
  };

  const harvestCapMs = LIVE_HARVEST_CAP_MS[plan.researchMode] ?? 7_500;
  const perAdapterTimeoutMs = PER_ADAPTER_TIMEOUT_BY_MODE_MS[plan.researchMode] ?? 4_500;

  const degradedAdapter = (label: string): StandardAdapterResult => ({
    items: [],
    status: 'degraded',
    note: `${label} timed out after ${perAdapterTimeoutMs}ms.`,
  });
  const degradedUrl = (url: string): UrlAdapterResult => ({
    item: null,
    status: 'degraded',
    jsRenderRequired: false,
    note: `URL fetch timed out after ${perAdapterTimeoutMs}ms (${url}).`,
  });

  // Safe adapter runner: catches both sync throws and async rejections so external outages
  // can NEVER produce uncaught errors or unhandled rejections in executeResearchLoopV4.
  const runSafeAdapter = <T>(
    invoke: () => Promise<T>,
    fallback: T
  ): Promise<PromiseSettledResult<T>> => {
    let innerPromise: Promise<T>;
    try {
      innerPromise = Promise.resolve().then(invoke);
    } catch (syncErr) {
      return Promise.resolve({ status: 'rejected', reason: syncErr });
    }
    return withTimeout(innerPromise, perAdapterTimeoutMs, fallback).then(
      (value): PromiseSettledResult<T> => ({ status: 'fulfilled', value }),
      (reason): PromiseSettledResult<T> => ({ status: 'rejected', reason })
    );
  };

  // Pre-launch all permitted phase waves concurrently when live network is enabled,
  // preserving settled results per individual adapter slot under an overall live harvest cap.
  const prefetched: {
    coreSettled?: Array<PromiseSettledResult<StandardAdapterResult> | undefined>;
    techSettled?: Array<PromiseSettledResult<StandardAdapterResult> | undefined> | null;
    tavSettled?: Array<PromiseSettledResult<StandardAdapterResult> | undefined>;
    urlSettled?: Array<PromiseSettledResult<UrlAdapterResult> | undefined>;
    rssSettled?: Array<PromiseSettledResult<StandardAdapterResult> | undefined>;
    iter2?: PromiseSettledResult<FinBatchEntry>[];
    iter3?: PromiseSettledResult<CounterBatchEntry>[];
    iterExtra: Map<number, ExtraIterEntry>;
  } = {
    iterExtra: new Map<number, ExtraIterEntry>(),
  };

  if (enableLive) {
    try {
      const waveTasks: Array<Promise<unknown>> = [];

      // Wave 1: Primary discovery adapters — store each slot independently as soon as it settles
      const coreSlots: Array<PromiseSettledResult<StandardAdapterResult> | undefined> = [
        undefined,
        undefined,
        undefined,
      ];
      prefetched.coreSettled = coreSlots;
      waveTasks.push(
        runSafeAdapter(
          () =>
            searchOpenAlex(primaryQuery, {
              limit: budget.maxSourcesPerCategory,
              timeoutMs: perAdapterTimeoutMs,
              fetchImpl: params.fetchImpl,
            }),
          degradedAdapter('OpenAlex')
        ).then((res) => {
          coreSlots[0] = res;
        }),
        runSafeAdapter(
          () =>
            searchCrossRef(plan.industry, {
              limit: Math.min(4, budget.maxSourcesPerCategory),
              timeoutMs: perAdapterTimeoutMs,
              fetchImpl: params.fetchImpl,
            }),
          degradedAdapter('CrossRef')
        ).then((res) => {
          coreSlots[1] = res;
        }),
        runSafeAdapter(
          () =>
            searchSecEdgar(plan.industry, {
              limit: Math.min(4, budget.maxSourcesPerCategory),
              timeoutMs: perAdapterTimeoutMs,
              fetchImpl: params.fetchImpl,
            }),
          degradedAdapter('SEC EDGAR')
        ).then((res) => {
          coreSlots[2] = res;
        })
      );

      if (plan.sourcePlan.isTechVertical) {
        const techSlots: Array<PromiseSettledResult<StandardAdapterResult> | undefined> = [
          undefined,
          undefined,
        ];
        prefetched.techSettled = techSlots;
        waveTasks.push(
          runSafeAdapter(
            () =>
              searchGithubTechOnly(plan.industry, plan.vertical, {
                limit: Math.min(4, budget.maxSourcesPerCategory),
                timeoutMs: perAdapterTimeoutMs,
                fetchImpl: params.fetchImpl,
              }),
            degradedAdapter('GitHub')
          ).then((res) => {
            techSlots[0] = res;
          }),
          runSafeAdapter(
            () =>
              searchHackerNewsTechOnly(plan.industry, plan.vertical, {
                limit: Math.min(4, budget.maxSourcesPerCategory),
                timeoutMs: perAdapterTimeoutMs,
                fetchImpl: params.fetchImpl,
              }),
            degradedAdapter('Hacker News')
          ).then((res) => {
            techSlots[1] = res;
          })
        );
      } else {
        prefetched.techSettled = null;
      }

      const tavSlots: Array<PromiseSettledResult<StandardAdapterResult> | undefined> = [undefined];
      prefetched.tavSettled = tavSlots;
      waveTasks.push(
        runSafeAdapter(
          () =>
            queryLicensedProviderIfConfigured('tavily_search', primaryQuery, {
              limit: budget.maxSourcesPerCategory,
              timeoutMs: perAdapterTimeoutMs,
              fetchImpl: params.fetchImpl,
            }),
          degradedAdapter('Tavily')
        ).then((res) => {
          tavSlots[0] = res;
        })
      );

      if (urlsToFetch.length > 0) {
        const urlSlots: Array<PromiseSettledResult<UrlAdapterResult> | undefined> = new Array(
          urlsToFetch.length
        ).fill(undefined);
        prefetched.urlSettled = urlSlots;
        waveTasks.push(
          runBoundedBatch(urlsToFetch, 5, async (url, idx) => {
            const settled = await runSafeAdapter(
              () =>
                fetchCompanyMetadataUrl(url, {
                  timeoutMs: perAdapterTimeoutMs,
                  fetchImpl: params.fetchImpl,
                }),
              degradedUrl(url)
            );
            urlSlots[idx] = settled;
            return settled;
          })
        );
      } else {
        prefetched.urlSettled = [];
      }

      if (feedsToFetch.length > 0) {
        const rssSlots: Array<PromiseSettledResult<StandardAdapterResult> | undefined> = new Array(
          feedsToFetch.length
        ).fill(undefined);
        prefetched.rssSettled = rssSlots;
        waveTasks.push(
          runBoundedBatch(feedsToFetch, 4, async (feed, idx) => {
            const settled = await runSafeAdapter(
              () =>
                fetchPublicRssFeed(feed, {
                  limit: budget.maxSourcesPerCategory,
                  timeoutMs: perAdapterTimeoutMs,
                  fetchImpl: params.fetchImpl,
                }),
              degradedAdapter(`RSS:${feed}`)
            );
            rssSlots[idx] = settled;
            return settled;
          })
        );
      } else {
        prefetched.rssSettled = [];
      }

      // Wave 2 (deep_research & ic_grade): Gap-driven financial metric queries
      if (maxIter >= 2 && finQueries.length > 0) {
        waveTasks.push(
          runBoundedBatch(finQueries, 4, async (q): Promise<FinBatchEntry> => {
            const [oaRes, tavRes] = await Promise.all([
              runSafeAdapter(
                () =>
                  searchOpenAlex(q, {
                    limit: Math.min(3, budget.maxSourcesPerCategory),
                    timeoutMs: perAdapterTimeoutMs,
                    fetchImpl: params.fetchImpl,
                  }),
                degradedAdapter('OpenAlex gap')
              ),
              runSafeAdapter(
                () =>
                  queryLicensedProviderIfConfigured('tavily_search', q, {
                    limit: budget.maxSourcesPerCategory,
                    timeoutMs: perAdapterTimeoutMs,
                    fetchImpl: params.fetchImpl,
                  }),
                degradedAdapter('Tavily gap')
              ),
            ]);
            return { q, oaRes, tavRes };
          }).then((res) => {
            prefetched.iter2 = res;
          })
        );
      }

      // Wave 3 (deep_research & ic_grade): Counter-evidence & risk/recall queries
      if (maxIter >= 3 && counterQueries.length > 0) {
        waveTasks.push(
          runBoundedBatch(counterQueries, 4, async (q): Promise<CounterBatchEntry> => {
            const [secRes, tavRes] = await Promise.all([
              runSafeAdapter(
                () =>
                  searchSecEdgar(q, {
                    limit: 3,
                    timeoutMs: perAdapterTimeoutMs,
                    fetchImpl: params.fetchImpl,
                  }),
                degradedAdapter('SEC counter')
              ),
              runSafeAdapter(
                () =>
                  queryLicensedProviderIfConfigured('tavily_search', q, {
                    limit: budget.maxSourcesPerCategory,
                    timeoutMs: perAdapterTimeoutMs,
                    fetchImpl: params.fetchImpl,
                  }),
                degradedAdapter('Tavily counter')
              ),
            ]);
            return { q, secRes, tavRes };
          }).then((res) => {
            prefetched.iter3 = res;
          })
        );
      }

      // Waves 4–5 (ic_grade ONLY): Cross-source triangulation queries
      for (let iter = 4; iter <= maxIter; iter += 1) {
        const extraQuery = extraQueryForIteration(iter);
        waveTasks.push(
          Promise.all([
            runSafeAdapter(
              () =>
                searchCrossRef(extraQuery, {
                  limit: 3,
                  timeoutMs: perAdapterTimeoutMs,
                  fetchImpl: params.fetchImpl,
                }),
              degradedAdapter(`CrossRef iter${iter}`)
            ),
            runSafeAdapter(
              () =>
                queryLicensedProviderIfConfigured('exa_search', extraQuery, {
                  limit: 4,
                  timeoutMs: perAdapterTimeoutMs,
                  fetchImpl: params.fetchImpl,
                }),
              degradedAdapter(`Exa iter${iter}`)
            ),
          ]).then(([crRes, exaRes]) => {
            prefetched.iterExtra.set(iter, { crRes, exaRes });
          })
        );
      }

      await withTimeout(
        Promise.allSettled(waveTasks).then(() => true),
        harvestCapMs,
        false
      );
    } catch {
      // Unsettled slots will cleanly record status='degraded' in the bounded loop below
    }
  }

  const bounded = await runBoundedLoop<LoopState>({
    loopType: 'research_loop',
    maxIterations: budget.maxIterations,
    stepFn: async (iteration, prior) => {
      const state: LoopState = prior
        ? {
            rawSources: [...prior.rawSources],
            adapterLogs: [...prior.adapterLogs],
            queriesExecuted: [...prior.queriesExecuted],
            observations: [...prior.observations],
          }
        : { rawSources: [], adapterLogs: [], queriesExecuted: [], observations: [] };

      const inputsUsed: string[] = [];
      let newItemsCount = 0;

      // Iteration 1: Primary industry-routed public sources + user URLs + primary notes
      if (iteration === 1) {
        if (params.primaryContextNotes?.trim()) {
          const hash = crypto
            .createHash('sha256')
            .update(params.primaryContextNotes.trim())
            .digest('hex')
            .slice(0, 16);
          const now = new Date().toISOString();
          state.rawSources.push({
            id: `src_usr_${hash.slice(0, 10)}`,
            category: 'primary_fieldwork_uploads',
            adapterKey: 'user_primary_notes',
            title: `User Primary Context (${plan.industry}, ${plan.geography})`,
            url: '',
            publisher: 'Workspace Primary Input',
            publishedDate: now.slice(0, 10),
            retrievedAt: now,
            excerpt: params.primaryContextNotes.trim().slice(0, 500),
            epistemicClass: 'user_provided_assumption',
            verificationStatus: 'unverified_extracted',
            reliabilityScore: 76,
            contentHash: hash,
          });
          state.adapterLogs.push({
            adapter: 'user_primary_notes',
            category: 'primary_fieldwork_uploads',
            status: 'ok',
            itemsCount: 1,
            note: 'Ingested user-supplied primary context notes.',
          });
          newItemsCount += 1;
          inputsUsed.push('user_primary_notes');
        }

        state.queriesExecuted.push(primaryQuery);
        inputsUsed.push(primaryQuery);

        if (enableLive) {
          const coreMeta: Array<{ adapter: string; category: SourceCategoryIdV4 }> = [
            { adapter: 'openalex_academic', category: 'academic_research' },
            { adapter: 'crossref_scholarly', category: 'academic_research' },
            { adapter: 'sec_edgar_filings', category: 'regulatory_filings' },
          ];
          const coreSettled = prefetched.coreSettled;
          for (let i = 0; i < coreMeta.length; i += 1) {
            const res = coreSettled?.[i];
            const meta = coreMeta[i];
            if (res && res.status === 'fulfilled') {
              state.rawSources.push(...res.value.items);
              newItemsCount += res.value.items.length;
              state.adapterLogs.push({
                adapter: meta.adapter,
                category: meta.category,
                status: res.value.status,
                itemsCount: res.value.items.length,
                note: res.value.note,
              });
            } else if (res) {
              state.adapterLogs.push({
                adapter: meta.adapter,
                category: meta.category,
                status: 'degraded',
                itemsCount: 0,
                note: `Adapter error: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
              });
            } else {
              state.adapterLogs.push({
                adapter: meta.adapter,
                category: meta.category,
                status: 'degraded',
                itemsCount: 0,
                note: `Harvest cap (${harvestCapMs}ms) reached before adapter settled.`,
              });
            }
          }

          // Strictly enforce tech-only GitHub/HN routing!
          if (plan.sourcePlan.isTechVertical) {
            const techMeta: Array<{ adapter: string; category: SourceCategoryIdV4 }> = [
              { adapter: 'github_tech_only', category: 'developer_code_ecosystems' },
              { adapter: 'hn_tech_only', category: 'tech_launch_communities' },
            ];
            const techSettled = prefetched.techSettled;
            for (let i = 0; i < techMeta.length; i += 1) {
              const res = techSettled?.[i];
              const meta = techMeta[i];
              if (res && res.status === 'fulfilled') {
                state.rawSources.push(...res.value.items);
                newItemsCount += res.value.items.length;
                state.adapterLogs.push({
                  adapter: meta.adapter,
                  category: meta.category,
                  status: res.value.status,
                  itemsCount: res.value.items.length,
                  note: res.value.note,
                });
              } else if (res) {
                state.adapterLogs.push({
                  adapter: meta.adapter,
                  category: meta.category,
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Adapter error: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
                });
              } else {
                state.adapterLogs.push({
                  adapter: meta.adapter,
                  category: meta.category,
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Harvest cap (${harvestCapMs}ms) reached before tech adapter settled.`,
                });
              }
            }
          } else {
            state.adapterLogs.push(
              {
                adapter: 'github_tech_only',
                category: 'developer_code_ecosystems',
                status: 'skipped_irrelevant_vertical',
                itemsCount: 0,
                note: `Skipped for non-tech vertical "${plan.vertical}" (never used as consumer demand proxy).`,
              },
              {
                adapter: 'hn_tech_only',
                category: 'tech_launch_communities',
                status: 'skipped_irrelevant_vertical',
                itemsCount: 0,
                note: `Skipped for non-tech vertical "${plan.vertical}" (never used as consumer demand proxy).`,
              }
            );
          }

          // Optional configured Tavily search
          const tavRes = prefetched.tavSettled?.[0];
          if (tavRes && tavRes.status === 'fulfilled') {
            state.rawSources.push(...tavRes.value.items);
            newItemsCount += tavRes.value.items.length;
            state.adapterLogs.push({
              adapter: 'tavily_search',
              category: 'market_research_reports',
              status: tavRes.value.status,
              itemsCount: tavRes.value.items.length,
              note: tavRes.value.note,
            });
          } else if (tavRes) {
            state.adapterLogs.push({
              adapter: 'tavily_search',
              category: 'market_research_reports',
              status: 'degraded',
              itemsCount: 0,
              note: `Adapter error: ${tavRes.reason instanceof Error ? tavRes.reason.message : String(tavRes.reason)}`,
            });
          } else {
            state.adapterLogs.push({
              adapter: 'tavily_search',
              category: 'market_research_reports',
              status: 'degraded',
              itemsCount: 0,
              note: `Harvest cap (${harvestCapMs}ms) reached before Tavily settled.`,
            });
          }

          // User-provided URLs (SSRF-guarded, bounded parallel batch)
          const urlSettled = prefetched.urlSettled;
          for (let i = 0; i < urlsToFetch.length; i += 1) {
            const url = urlsToFetch[i];
            const res = urlSettled?.[i];
            if (res && res.status === 'fulfilled') {
              const meta = res.value;
              if (meta.item) {
                state.rawSources.push(meta.item);
                newItemsCount += 1;
              }
              state.adapterLogs.push({
                adapter: `ssrf_company_metadata:${url}`,
                category: 'company_websites_catalogues',
                status: meta.status,
                itemsCount: meta.item ? 1 : 0,
                note: meta.note,
              });
            } else if (res) {
              state.adapterLogs.push({
                adapter: `ssrf_company_metadata:${url}`,
                category: 'company_websites_catalogues',
                status: 'degraded',
                itemsCount: 0,
                note: `URL fetch error: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
              });
            } else {
              state.adapterLogs.push({
                adapter: `ssrf_company_metadata:${url}`,
                category: 'company_websites_catalogues',
                status: 'degraded',
                itemsCount: 0,
                note: `Harvest cap (${harvestCapMs}ms) reached before URL fetch settled.`,
              });
            }
          }

          // User-provided public RSS feeds (SSRF-guarded, bounded parallel batch)
          const rssSettled = prefetched.rssSettled;
          for (let i = 0; i < feedsToFetch.length; i += 1) {
            const feed = feedsToFetch[i];
            const res = rssSettled?.[i];
            if (res && res.status === 'fulfilled') {
              const rss = res.value;
              state.rawSources.push(...rss.items);
              newItemsCount += rss.items.length;
              state.adapterLogs.push({
                adapter: `public_rss_news:${feed}`,
                category: 'news_trade_press',
                status: rss.status,
                itemsCount: rss.items.length,
                note: rss.note,
              });
            } else if (res) {
              state.adapterLogs.push({
                adapter: `public_rss_news:${feed}`,
                category: 'news_trade_press',
                status: 'degraded',
                itemsCount: 0,
                note: `RSS fetch error: ${res.reason instanceof Error ? res.reason.message : String(res.reason)}`,
              });
            } else {
              state.adapterLogs.push({
                adapter: `public_rss_news:${feed}`,
                category: 'news_trade_press',
                status: 'degraded',
                itemsCount: 0,
                note: `Harvest cap (${harvestCapMs}ms) reached before RSS fetch settled.`,
              });
            }
          }
        } else {
          state.adapterLogs.push({
            adapter: 'public_live_network',
            category: 'academic_research',
            status: 'offline_disabled',
            itemsCount: 0,
            note: 'Live public network retrieval disabled for deterministic offline execution.',
          });
        }
      } else if (iteration === 2) {
        // Iteration 2 (deep_research & ic_grade): Gap-driven financial metric search (pre-fetched concurrently)
        for (const q of finQueries) {
          state.queriesExecuted.push(q);
          inputsUsed.push(q);
        }
        if (enableLive && finQueries.length > 0) {
          const finBatches = prefetched.iter2;
          if (finBatches) {
            for (const settled of finBatches) {
              if (settled.status !== 'fulfilled') continue;
              const { q, oaRes, tavRes } = settled.value;
              if (oaRes.status === 'fulfilled') {
                state.rawSources.push(...oaRes.value.items);
                newItemsCount += oaRes.value.items.length;
                state.adapterLogs.push({
                  adapter: 'openalex_gap_followup',
                  category: 'academic_research',
                  status: oaRes.value.status,
                  itemsCount: oaRes.value.items.length,
                  note: `Gap query: ${q}`,
                });
              } else {
                state.adapterLogs.push({
                  adapter: 'openalex_gap_followup',
                  category: 'academic_research',
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Gap query error (${q}): ${oaRes.reason instanceof Error ? oaRes.reason.message : String(oaRes.reason)}`,
                });
              }
              if (tavRes.status === 'fulfilled') {
                state.rawSources.push(...tavRes.value.items);
                newItemsCount += tavRes.value.items.length;
                state.adapterLogs.push({
                  adapter: 'tavily_gap_followup',
                  category: 'market_research_reports',
                  status: tavRes.value.status,
                  itemsCount: tavRes.value.items.length,
                  note: tavRes.value.note,
                });
              } else {
                state.adapterLogs.push({
                  adapter: 'tavily_gap_followup',
                  category: 'market_research_reports',
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Tavily gap query error (${q}): ${tavRes.reason instanceof Error ? tavRes.reason.message : String(tavRes.reason)}`,
                });
              }
            }
          } else {
            state.adapterLogs.push({
              adapter: 'financial_gap_wave',
              category: 'market_research_reports',
              status: 'degraded',
              itemsCount: 0,
              note: `Harvest cap (${harvestCapMs}ms) reached before financial gap wave settled.`,
            });
          }
        }
      } else if (iteration === 3) {
        // Iteration 3 (deep_research & ic_grade): Counter-evidence & risk/recall search (pre-fetched concurrently)
        for (const q of counterQueries) {
          state.queriesExecuted.push(q);
          inputsUsed.push(q);
        }
        if (enableLive && counterQueries.length > 0) {
          const counterBatches = prefetched.iter3;
          if (counterBatches) {
            for (const settled of counterBatches) {
              if (settled.status !== 'fulfilled') continue;
              const { q, secRes, tavRes } = settled.value;
              if (secRes.status === 'fulfilled') {
                state.rawSources.push(...secRes.value.items);
                newItemsCount += secRes.value.items.length;
                state.adapterLogs.push({
                  adapter: 'sec_counter_evidence',
                  category: 'litigation_enforcement_records',
                  status: secRes.value.status,
                  itemsCount: secRes.value.items.length,
                  note: `Counter query: ${q}`,
                });
              } else {
                state.adapterLogs.push({
                  adapter: 'sec_counter_evidence',
                  category: 'litigation_enforcement_records',
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Counter query error (${q}): ${secRes.reason instanceof Error ? secRes.reason.message : String(secRes.reason)}`,
                });
              }
              if (tavRes.status === 'fulfilled') {
                state.rawSources.push(...tavRes.value.items);
                newItemsCount += tavRes.value.items.length;
                state.adapterLogs.push({
                  adapter: 'tavily_counter_evidence',
                  category: 'litigation_enforcement_records',
                  status: tavRes.value.status,
                  itemsCount: tavRes.value.items.length,
                  note: tavRes.value.note,
                });
              } else {
                state.adapterLogs.push({
                  adapter: 'tavily_counter_evidence',
                  category: 'litigation_enforcement_records',
                  status: 'degraded',
                  itemsCount: 0,
                  note: `Tavily counter query error (${q}): ${tavRes.reason instanceof Error ? tavRes.reason.message : String(tavRes.reason)}`,
                });
              }
            }
          } else {
            state.adapterLogs.push({
              adapter: 'counter_evidence_wave',
              category: 'litigation_enforcement_records',
              status: 'degraded',
              itemsCount: 0,
              note: `Harvest cap (${harvestCapMs}ms) reached before counter-evidence wave settled.`,
            });
          }
        }
      } else {
        // Iterations 4–5 (ic_grade ONLY): Cross-source triangulation & remaining query expansion (pre-fetched concurrently)
        const extraQuery = extraQueryForIteration(iteration);
        state.queriesExecuted.push(extraQuery);
        inputsUsed.push(extraQuery);
        if (enableLive) {
          const entry = prefetched.iterExtra.get(iteration);
          if (entry) {
            const { crRes, exaRes } = entry;
            if (crRes.status === 'fulfilled') {
              state.rawSources.push(...crRes.value.items);
              newItemsCount += crRes.value.items.length;
              state.adapterLogs.push({
                adapter: `crossref_ic_triangulation_iter${iteration}`,
                category: 'academic_research',
                status: crRes.value.status,
                itemsCount: crRes.value.items.length,
                note: `IC triangulation query: ${extraQuery}`,
              });
            } else {
              state.adapterLogs.push({
                adapter: `crossref_ic_triangulation_iter${iteration}`,
                category: 'academic_research',
                status: 'degraded',
                itemsCount: 0,
                note: `CrossRef triangulation error: ${crRes.reason instanceof Error ? crRes.reason.message : String(crRes.reason)}`,
              });
            }
            if (exaRes.status === 'fulfilled') {
              state.rawSources.push(...exaRes.value.items);
              newItemsCount += exaRes.value.items.length;
              state.adapterLogs.push({
                adapter: `exa_ic_triangulation_iter${iteration}`,
                category: 'academic_research',
                status: exaRes.value.status,
                itemsCount: exaRes.value.items.length,
                note: exaRes.value.note,
              });
            } else {
              state.adapterLogs.push({
                adapter: `exa_ic_triangulation_iter${iteration}`,
                category: 'academic_research',
                status: 'degraded',
                itemsCount: 0,
                note: `Exa triangulation error: ${exaRes.reason instanceof Error ? exaRes.reason.message : String(exaRes.reason)}`,
              });
            }
          } else {
            state.adapterLogs.push({
              adapter: `ic_triangulation_wave_iter${iteration}`,
              category: 'academic_research',
              status: 'degraded',
              itemsCount: 0,
              note: `Harvest cap (${harvestCapMs}ms) reached before IC triangulation wave settled.`,
            });
          }
        }
      }

      const dedup = deduplicateSyndicatedSources(state.rawSources);
      state.observations = extractObservationsFromSources(dedup.canonicalItems, currency, plan.geography);
      const observedVars = new Set(state.observations.map((o) => o.variableName));
      const remainingGaps = plan.researchQuestions.filter(
        (rq) => rq.targetVariables.length > 0 && !rq.targetVariables.some((v) => observedVars.has(v))
      ).length;

      // Mode-appropriate convergence:
      // - quick_scan runs max 1 iteration
      // - deep_research & ic_grade run their full verification phases unless independent target + 0 gaps are both met
      const satisfied =
        dedup.independentSourceCount >= budget.minIndependentSourcesTarget &&
        remainingGaps === 0 &&
        (!budget.runCounterEvidenceSearch || iteration >= 3);

      const phaseNames = [
        'initial_industry_routed_harvest',
        'gap_driven_financial_followup',
        'adversarial_counter_evidence_probe',
        'ic_cross_source_triangulation',
        'ic_deep_verification_sweep',
      ];

      return {
        state,
        phase: phaseNames[iteration - 1] || `research_iteration_${iteration}`,
        inputsUsed,
        findingsCount: newItemsCount,
        gapsRemaining: remainingGaps,
        satisfied,
      };
    },
  });

  const rawDedup = deduplicateSyndicatedSources(bounded.result.rawSources);
  const scoredSources = scoreAndFilterSourcesV5(rawDedup.canonicalItems, {
    industry: plan.industry,
    subSector: plan.subSector,
    geography: plan.geography,
    vertical: plan.vertical,
  });
  const deduplication = {
    ...rawDedup,
    canonicalItems: scoredSources.rankedItems,
    independentSourceCount: scoredSources.rankedItems.length,
  };
  const regexObservations = extractObservationsFromSources(deduplication.canonicalItems, currency, plan.geography);
  const llmObservations = await extractObservationsWithLlm({
    sources: deduplication.canonicalItems,
    schema: getModelVariableSchemaForArchetype(plan.archetype, currency === 'INR' ? 'INR_CR' : 'USD_M'),
    geography: plan.geography,
    industry: plan.industry,
  }).catch(() => []);
  // Regex hits win ties (listed first); LLM figures fill the variables regex could not read.
  const observations = [...regexObservations, ...llmObservations];
  const observedVars = new Set(observations.map((o) => o.variableName));

  const unansweredQuestions = plan.researchQuestions.filter(
    (rq) => rq.targetVariables.length === 0 || !rq.targetVariables.every((v) => observedVars.has(v))
  );

  const evidenceGaps: string[] = [];
  if (deduplication.independentSourceCount < budget.minIndependentSourcesTarget) {
    evidenceGaps.push(
      `Retrieved ${deduplication.independentSourceCount} independent source(s) vs ${budget.mode} target of ${budget.minIndependentSourcesTarget}.`
    );
  }
  if (!observedVars.has('base_market_retail_value')) {
    evidenceGaps.push(`Verified retail/category TAM for "${plan.industry}" (${plan.geography}) was not extracted — remains explicitly unknown.`);
  }
  if (!observedVars.has('gross_margin_pct') || !observedVars.has('net_order_value')) {
    evidenceGaps.push(`Unit economics actuals (AOV/ACV, gross margin, CAC, repeat) require founder data rooms or primary fieldwork.`);
  }
  if (plan.sourcePlan.unconnectedLicensedProviders.length > 0) {
    evidenceGaps.push(
      `Unconnected licensed research databases: ${plan.sourcePlan.unconnectedLicensedProviders.map((p) => p.providerKey).join(', ')}.`
    );
  }

  // Persist into V4 relational tables when authenticated principal is passed
  if (params.principal) {
    try {
      const db = await getRelationalDb();
      const now = new Date().toISOString();
      await db.query(
        `INSERT INTO research_projects (
          id, org_id, industry, geography, research_mode, status, plan_json, created_by, created_at, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
        [
          plan.planId,
          params.principal.orgId,
          plan.industry,
          plan.geography,
          plan.researchMode,
          'completed',
          JSON.stringify(plan),
          params.principal.email,
          now,
          now,
        ]
      );
      await persistRetrievedSources(params.principal, deduplication.allItemsTagged);
      const canonicalSourceNodes = deduplication.canonicalItems.slice(0, 20).map((src) => ({
        id: `egn_${src.id}`,
        entityScopeId: plan.planId,
        nodeType: 'source' as const,
        label: src.title.slice(0, 140),
        content: src.excerpt,
        epistemicClass: src.epistemicClass,
        verificationStatus: src.verificationStatus,
        sourceId: src.id,
        sourceDate: src.publishedDate,
        reliabilityScore: src.reliabilityScore,
        metadata: { url: src.url, category: src.category, publisher: src.publisher },
      }));
      if (canonicalSourceNodes.length > 0) {
        await upsertEvidenceGraphBatch(params.principal, canonicalSourceNodes, []);
      }
    } catch {
      // Non-fatal persistence safeguard when running pure in-memory unit checks
    }
  }

  return {
    plan,
    researchMode: plan.researchMode,
    converged: bounded.converged,
    stopReason: bounded.stopReason,
    iterationsRun: bounded.iterationsRun,
    loopTrace: bounded.trace,
    queriesExecuted: bounded.result.queriesExecuted,
    adapterLogs: bounded.result.adapterLogs,
    deduplication,
    independentSourceCount: deduplication.independentSourceCount,
    observations,
    unansweredQuestions,
    evidenceGaps,
    unconnectedProviders: plan.sourcePlan.unconnectedLicensedProviders,
  };
}
