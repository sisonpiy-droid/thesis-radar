# ThesisRadar — Dynamic Industry-Adaptive Research Engine 2.0

**Date:** 2026-12-03  
**Implementation:** `src/lib/radar/researchEngineV4.ts`, `src/lib/radar/sourceRouterV4.ts`, `src/app/api/research/plan/route.ts`, `src/components/NewThesisWizardView.tsx`, `src/components/LiveResearchWorkspaceView.tsx`  
**Section 42 Status:** **Implemented and locally verified** (planner, 23-category router, tech-only guard, syndication dedup, public adapters); **Implemented but awaiting external credentials** (Tavily, Exa, Firecrawl, Tracxn, Harmonic live APIs).

---

## 1. Dynamic Planning Before Retrieval (`buildDynamicResearchPlan`)

Before executing a single query, Research Engine 2.0 constructs a typed `DynamicResearchPlanV4` tailored to the target industry and geography:
- **Vertical Classification (`IndustryVerticalV4`):** Maps any sector string into `tech_software`, `consumer_cpg`, `pet_nutrition`, `jewellery_luxury`, `fintech`, `healthcare_bio`, `marketplace`, `deep_tech_hardware`, `climate_industrial`, or `general_venture`.
- **Industry Boundaries & Value Chain:** Defines included subsectors, excluded adjacencies, and value-chain layers.
- **Customer Segments:** Declares buyer/decision-maker structure with `spendStatus: 'unknown_until_researched'` (zero fabricated spend numbers).
- **Regulatory Map:** Identifies governing bodies, compliance requirements, and moat-vs-cost implications.
- **Operating Metrics:** Declares sector-native formulas, units, and required source categories.
- **Falsifiable Hypotheses & Priority Questions:** Defines explicit disproof conditions before evidence gathering starts.
- **Invariant:** `hardcodedFactualDefaultsCount === 0` (verified in `test/thesis-radar-v4.test.mjs` V4-2).

---

## 2. Three Genuinely Distinct Research Modes (`RESEARCH_MODE_BUDGETS_V4`)

| Mode | Max Iterations | Max Queries | Sources / Cat | Max URLs | Counter-Evidence | Full Assassination | Cross-Source Verify | Min Independent Sources | Monte Carlo Runs | Timeout |
|---|---:|---:|---:|---:|---|---|---|---|---:|---:|
| **`quick_scan`** | 1 | 4 | 3 | 2 | No | No | No | 3 | 500 | 20s |
| **`deep_research`** | 3 | 10 | 6 | 6 | Yes | Yes | Yes | 8 | 2,000 | 60s |
| **`ic_grade`** | 5 | 18 | 10 | 12 | Yes | Yes | Yes | 15 | 5,000 | 120s |

---

## 3. 23-Category Source Registry & Strict Vertical Routing (`sourceRouterV4.ts`)

1. **23 Distinct Source Categories:** Covers `regulatory_filings`, `public_company_disclosures`, `government_statistics`, `academic_research`, `patents_ip`, `industry_trade_associations`, `market_research_reports`, `company_websites_catalogues`, `ecommerce_marketplaces`, `quick_commerce_retail`, `customer_reviews_sentiment`, `app_store_telemetry`, `social_community_signals`, `developer_code_ecosystems`, `tech_launch_communities`, `private_market_databases`, `news_trade_press`, `press_releases_syndication`, `job_postings_hiring`, `supply_chain_import_export`, `pricing_channel_checks`, `litigation_enforcement_records`, and `primary_fieldwork_uploads`.
2. **Strict Tech-Only Guard on GitHub & Hacker News:** Both `routeSourcesForIndustry()` and direct adapter functions (`searchGithubTechOnly`, `searchHackerNewsTechOnly`) refuse to query developer ecosystems for non-tech consumer verticals (e.g., Pet Nutrition, Jewellery, Consumer CPG), logging `skipped_irrelevant_vertical` explicitly.
3. **Press-Release Syndication Deduplication:** `deduplicateSyndicatedSources()` detects wire syndication (`PR Newswire`, `Business Wire`, `GlobeNewswire`, `ANI`, etc.) and near-duplicate titles/excerpts, collapsing duplicates into canonical `SyndicationGroupV4` entries so 10 syndicated reprints count as **1** independent source.
4. **Honest Unconnected Provider Reporting:** Commercial licensed APIs (`tavily_search`, `exa_search`, `firecrawl`, `tracxn`, `harmonic`, `pitchbook`) return `status: 'unconnected'` with exact missing env vars whenever credentials are absent — never substituting synthetic snippets.
