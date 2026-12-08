// Project Ascension V4 — Institutional Venture Intelligence Acceptance Suite (Offline Deterministic)
// Verifies ALL 12 V4 capabilities end-to-end with isolated SQLite DB, zero fabricated defaults,
// zero GitHub-star/keyword shortcuts, strict tech-only GitHub/HN guard, syndication dedup,
// 5-axis scoring, Thesis Assassination (not_investable), VOI prioritization, Startup Discovery 2.0,
// 23-parameter Fund DNA confirmation gate & sandbox, Thesis Evolution propagation, V4 Backtesting,
// and Next.js V4 API Route handlers.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-radar-v4-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
process.env.AUTH_SECRET = 'v4-acceptance-secret-key-2026';
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;
delete process.env.TAVILY_API_KEY;
delete process.env.EXA_API_KEY;
delete process.env.FIRECRAWL_API_KEY;
delete process.env.TRACXN_API_KEY;
delete process.env.HARMONIC_API_KEY;

const { registerUserAndOrg, getSessionCookieName } = await import('../src/lib/platform/auth.ts');
const {
  SOURCE_CATEGORIES_V4,
  routeSourcesForIndustry,
  searchGithubTechOnly,
  searchHackerNewsTechOnly,
  deduplicateSyndicatedSources,
  queryLicensedProviderIfConfigured,
} = await import('../src/lib/radar/sourceRouterV4.ts');
const {
  RESEARCH_MODE_BUDGETS_V4,
  buildDynamicResearchPlan,
  executeResearchLoopV4,
} = await import('../src/lib/radar/researchEngineV4.ts');
const { compileEvidenceToModel, persistCompiledModel } = await import(
  '../src/lib/radar/evidenceModelCompiler.ts'
);
const {
  evaluateCompanyEvidenceV4,
  evaluateCompanyUniverseV4,
  applyTeamOverrideAndRecompute,
} = await import('../src/lib/radar/evidenceScoringV4.ts');
const { runThesisAssassination } = await import('../src/lib/radar/assassinationEngine.ts');
const { computeInformationValuePlan } = await import('../src/lib/radar/informationValueEngine.ts');
const {
  discoverStartupsV4,
  listCompanyProfiles,
  updateCompanyWatchlistStatus,
  compareCompanyProfiles,
  buildScoringSubjectFromProfile,
} = await import('../src/lib/radar/startupDiscoveryV4.ts');
const {
  FUND_DNA_23_PARAMETER_KEYS,
  saveFundDnaMandate,
  getActiveFundDnaMandate,
  extractFundDnaProposalFromDocument,
  confirmFundDnaMandate,
  runFundDnaSandbox,
} = await import('../src/lib/radar/fundDnaStore.ts');
const {
  seedThesisEvidenceGraph,
  recordThesisEvolutionSignal,
  listThesisEvolutionEvents,
} = await import('../src/lib/radar/thesisEvolutionV4.ts');
const { createDefaultFundParameters, createDefaultRubric } = await import(
  '../src/lib/radar/rubricStudio.ts'
);
const { generateAutonomousThesis } = await import('../src/lib/radar/thesisGenerator.ts');
const { runHistoricalBacktest } = await import('../src/lib/radar/backtestEngine.ts');

// Route handlers for API integration tests
const fundDnaRoute = await import('../src/app/api/fund-dna/route.ts');
const researchPlanRoute = await import('../src/app/api/research/plan/route.ts');
const assassinateRoute = await import('../src/app/api/assassinate/route.ts');
const infoValueRoute = await import('../src/app/api/info-value/route.ts');
const companyProfilesRoute = await import('../src/app/api/companies/profiles/route.ts');
const monitoringEvolutionRoute = await import('../src/app/api/monitoring/evolution/route.ts');

test.after(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows node:sqlite holds DB lock until process exit
  }
});

function makeJsonRequest(url, method, body, cookieHeader) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (cookieHeader) headers.set('cookie', cookieHeader); headers.set('sec-fetch-site', 'same-origin');
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('V4-1. 23-Category Source Registry, Strict Tech-Only GitHub/HN Guard, Honest Unconnected Licensed Providers & Press-Release Syndication Deduplication', async () => {
  const categories = Object.values(SOURCE_CATEGORIES_V4);
  assert.equal(categories.length, 23, 'Source registry MUST define exactly 23 categories');

  // Non-tech verticals MUST exclude GitHub & Hacker News!
  const petRouting = routeSourcesForIndustry('Indian Pet Nutrition', 'India');
  assert.equal(petRouting.isTechVertical, false);
  assert.equal(petRouting.vertical, 'pet_nutrition');
  assert.ok(!petRouting.primaryCategories.includes('developer_code_ecosystems'));
  assert.ok(!petRouting.primaryCategories.includes('tech_launch_communities'));
  assert.ok(petRouting.excludedCategories.some((e) => e.category === 'developer_code_ecosystems'));
  assert.ok(petRouting.excludedCategories.some((e) => e.category === 'tech_launch_communities'));

  const jewelleryRouting = routeSourcesForIndustry('Lab-Grown Diamond Jewellery', 'India');
  assert.equal(jewelleryRouting.isTechVertical, false);
  assert.equal(jewelleryRouting.vertical, 'jewellery_luxury');
  assert.ok(jewelleryRouting.excludedCategories.some((e) => e.category === 'developer_code_ecosystems'));

  // Calling GitHub/HN adapters directly on non-tech vertical MUST refuse cleanly!
  const ghBlocked = await searchGithubTechOnly('Indian Pet Nutrition', petRouting.vertical);
  const hnBlocked = await searchHackerNewsTechOnly('Indian Pet Nutrition', petRouting.vertical);
  assert.equal(ghBlocked.status, 'skipped_irrelevant_vertical');
  assert.equal(ghBlocked.items.length, 0);
  assert.equal(hnBlocked.status, 'skipped_irrelevant_vertical');
  assert.equal(hnBlocked.items.length, 0);

  // Tech vertical MUST permit developer ecosystems
  const saasRouting = routeSourcesForIndustry('B2B Developer Security SaaS', 'United States');
  assert.equal(saasRouting.isTechVertical, true);
  assert.equal(saasRouting.vertical, 'tech_software');
  assert.ok(saasRouting.primaryCategories.includes('developer_code_ecosystems'));

  // Unconnected licensed provider MUST honestly report unconnected (never fake data!)
  const licensed = await queryLicensedProviderIfConfigured('tracxn', 'Indian Pet Nutrition');
  assert.equal(licensed.status, 'unconnected');
  assert.equal(licensed.items.length, 0);

  // Syndication deduplicator MUST collapse 3 syndicated reprints to 1 independent source
  const rawPrBody =
    'PRNewswire — Acme Pet Nutrition announces ₹120 crore Series B expansion across 18 Indian cities with vet-formulated fresh meals and subscription delivery.';
  const synd = deduplicateSyndicatedSources([
    {
      id: 'src_pr_1',
      category: 'press_releases_syndication',
      adapterKey: 'rss_public',
      title: 'Acme Pet Nutrition Announces Rs 120 Crore Series B Expansion Across 18 Cities',
      url: 'https://www.prnewswire.com/news-releases/acme-pet-120cr.html',
      publisher: 'PR Newswire',
      publishedDate: '2026-11-10',
      retrievedAt: '2026-12-03T00:00:00Z',
      excerpt: rawPrBody,
      epistemicClass: 'company_reported_information',
      verificationStatus: 'unverified_extracted',
      reliabilityScore: 45,
      contentHash: 'h1',
    },
    {
      id: 'src_pr_2',
      category: 'news_trade_press',
      adapterKey: 'rss_public',
      title: 'Acme Pet Nutrition Announces Rs 120 Crore Series B Expansion Across 18 Cities',
      url: 'https://finance.yahoo.com/news/acme-pet-120cr.html',
      publisher: 'Yahoo Finance',
      publishedDate: '2026-11-10',
      retrievedAt: '2026-12-03T00:00:00Z',
      excerpt: rawPrBody,
      epistemicClass: 'company_reported_information',
      verificationStatus: 'unverified_extracted',
      reliabilityScore: 45,
      contentHash: 'h2',
    },
    {
      id: 'src_pr_3',
      category: 'news_trade_press',
      adapterKey: 'rss_public',
      title: 'Acme Pet Nutrition Announces Rs 120 Crore Series B Expansion Across 18 Cities',
      url: 'https://www.businesswire.com/news/acme-pet-120cr',
      publisher: 'Business Wire',
      publishedDate: '2026-11-10',
      retrievedAt: '2026-12-03T00:00:00Z',
      excerpt: rawPrBody,
      epistemicClass: 'company_reported_information',
      verificationStatus: 'unverified_extracted',
      reliabilityScore: 45,
      contentHash: 'h3',
    },
  ]);

  assert.equal(synd.totalRawCount, 3);
  assert.equal(synd.independentSourceCount, 1);
  assert.equal(synd.collapsedDuplicateCount, 2);
  assert.equal(synd.canonicalItems.length, 1);
});

test('V4-2. Dynamic Industry-Adaptive Research Engine 2.0 & 3 Genuinely Distinct Modes (quick_scan, deep_research, ic_grade)', async () => {
  const qs = RESEARCH_MODE_BUDGETS_V4.quick_scan;
  const dr = RESEARCH_MODE_BUDGETS_V4.deep_research;
  const ic = RESEARCH_MODE_BUDGETS_V4.ic_grade;

  // Budgets & verification depth MUST strictly step up across the 3 modes
  assert.ok(qs.maxIterations < dr.maxIterations && dr.maxIterations < ic.maxIterations);
  assert.ok(qs.maxQueries < dr.maxQueries && dr.maxQueries < ic.maxQueries);
  assert.ok(qs.monteCarloIterations < dr.monteCarloIterations && dr.monteCarloIterations < ic.monteCarloIterations);
  assert.equal(qs.runCounterEvidenceSearch, false);
  assert.equal(dr.runCounterEvidenceSearch, true);
  assert.equal(ic.runFullAssassination, true);
  assert.equal(ic.verifyNumbersAcrossSources, true);

  // Plans MUST dynamically adapt regulatory bodies & boundaries across industries with ZERO hardcoded factual numbers
  const petPlan = buildDynamicResearchPlan({
    industry: 'Indian Pet Nutrition',
    geography: 'India',
    researchMode: 'deep_research',
  });
  const jewPlan = buildDynamicResearchPlan({
    industry: 'Lab-Grown Diamond Jewellery',
    geography: 'India',
    researchMode: 'ic_grade',
  });
  const saasPlan = buildDynamicResearchPlan({
    industry: 'B2B Cloud Observability SaaS',
    geography: 'United States',
    researchMode: 'quick_scan',
  });

  assert.equal(petPlan.hardcodedFactualDefaultsCount, 0);
  assert.equal(jewPlan.hardcodedFactualDefaultsCount, 0);
  assert.equal(saasPlan.hardcodedFactualDefaultsCount, 0);
  assert.match(petPlan.regulatoryMap.title, /FSSAI|AAFCO|Food|Nutrition/i);
  assert.match(jewPlan.regulatoryMap.title, /BIS|Hallmark|IGI|Jewel/i);
  assert.match(saasPlan.regulatoryMap.title, /SOC|ISO|Security|Privacy/i);

  // Bounded research execution with mocked OpenAlex/CrossRef/RSS responses
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('api.openalex.org')) {
      return new Response(
        JSON.stringify({
          results: [
            {
              id: 'https://openalex.org/W1',
              title: 'Companion Animal Nutrition Market Growth in Urban India',
              publication_year: 2025,
              primary_location: { landing_page_url: 'https://openalex.org/W1', source: { display_name: 'Veterinary Economics Journal' } },
              abstract_inverted_index: {
                Indian: [0],
                pet: [1],
                nutrition: [2],
                market: [3],
                estimated: [4],
                at: [5],
                '₹7,200': [6],
                crore: [7],
                growing: [8],
                '14%': [9],
                CAGR: [10],
              },
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('api.crossref.org')) {
      return new Response(
        JSON.stringify({
          message: {
            items: [
              {
                DOI: '10.1000/pet-2025',
                title: ['Direct-to-Consumer Pet Food Gross Margins & Subscription Retention'],
                URL: 'https://doi.org/10.1000/pet-2025',
                publisher: 'Academic Press',
                published: { 'date-parts': [[2025, 6, 1]] },
                abstract: 'Audited cohort study found gross margin of 54% and 3.8 orders per year across repeat pet food buyers.',
              },
            ],
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  };

  const exec = await executeResearchLoopV4({
    plan: petPlan,
    enableLiveNetwork: true,
    currency: 'INR',
    fetchImpl: mockFetch,
  });

  assert.ok(exec.iterationsRun >= 1 && exec.iterationsRun <= petPlan.modeBudget.maxIterations);
  assert.ok(exec.independentSourceCount >= 1);
  assert.ok(exec.observations.length >= 1, 'Expected numeric observations extracted from mocked scholarly sources');
  // Verify GitHub/HN adapters were NOT executed for Pet Nutrition!
  assert.ok(!exec.adapterLogs.some((l) => l.adapter.includes('github') && l.status === 'ok'));
  assert.ok(!exec.adapterLogs.some((l) => l.adapter.includes('hn') && l.status === 'ok'));
});

test('V4-3. Evidence-to-Model Compiler Eliminates ALL Hardcoded Factual Defaults (Unknowns Stay Explicitly Unknown)', async () => {
  const reg = await registerUserAndOrg({
    email: 'compiler@v4test.vc',
    password: 'StrongPassword#2026',
    displayName: 'Quant Partner',
    orgName: 'Epistemic Ventures',
  });
  const fp = createDefaultFundParameters({ currency: 'INR_CR', geographyFocus: 'India' });

  // 1. Zero observations + zero user assumptions -> ALL empirical variables stay explicitly 'unknown' / null!
  const emptyCompiled = compileEvidenceToModel({
    archetype: 'consumer_repeat_cpg',
    geography: 'India',
    fundParameters: fp,
    observations: [],
    userAssumptions: [],
  });

  assert.equal(emptyCompiled.bundle.zeroHardcodedFactualDefaults, true);
  assert.equal(emptyCompiled.bundle.zeroLlmMathVerified, true);
  assert.equal(emptyCompiled.marketSizingModel, null, 'Market sizing MUST NOT fabricate TAM when inputs are unknown');
  assert.equal(emptyCompiled.unitEconomicsModel, null, 'Unit economics MUST NOT fabricate AOV/GM/CAC when inputs are unknown');
  assert.equal(emptyCompiled.bundle.sectionReadiness.marketSizing.computable, false);
  assert.equal(emptyCompiled.bundle.sectionReadiness.unitEconomics.computable, false);
  assert.ok(emptyCompiled.bundle.unknownVariablesCount >= 8);
  assert.ok(emptyCompiled.bundle.inputs.every((i) => i.modelSection === 'venture_returns' || i.assumptionStatus === 'unknown'));

  // 2. End-to-end thesis generation with NO supplied assumptions -> ZERO hardcoded ₹24,000 cr / $14B / ₹600,000 defaults!
  const gen = await generateAutonomousThesis(reg.principal, {
    industry: 'B2B Industrial AI Agents',
    geography: 'India',
    currency: 'INR_CR',
    researchMode: 'quick_scan',
    enableLivePublicDiscovery: false,
    disableLiveLlm: true,
  });
  assert.equal(gen.runState, 'completed');
  assert.equal(gen.thesis.researchMode, 'quick_scan');
  assert.ok(gen.thesis.v4CompiledModel);
  assert.equal(gen.thesis.v4CompiledModel.sectionReadiness.marketSizing.computable, false);
  assert.equal(gen.thesis.v4CompiledModel.sectionReadiness.unitEconomics.computable, false);
  assert.equal(gen.thesis.marketSizing.input.baseMarketRetailValue, 0);
  assert.notEqual(gen.thesis.marketSizing.input.baseMarketRetailValue, 24000);
  assert.equal(gen.thesis.unitEconomics.input.netOrderValue, 0);
  assert.notEqual(gen.thesis.unitEconomics.input.netOrderValue, 600000);

  // 3. Supply explicit user & scenario assumptions -> deterministic compiler computes exact models & persists
  const populated = compileEvidenceToModel({
    archetype: 'consumer_repeat_cpg',
    geography: 'India',
    fundParameters: fp,
    userAssumptions: [
      { variableName: 'base_market_retail_value', numericValue: 9200, unit: 'INR_CR', currency: 'INR', source: 'Audited Industry Report 2026' },
      { variableName: 'market_cagr_pct', numericValue: 14, unit: '%', currency: 'INR' },
      { variableName: 'total_addressable_population_m', numericValue: 32, unit: 'M', currency: 'INR' },
      { variableName: 'net_order_value', numericValue: 1400, unit: 'INR', currency: 'INR' },
      { variableName: 'gross_margin_pct', numericValue: 58, unit: '%', currency: 'INR' },
      { variableName: 'paid_cac', numericValue: 550, unit: 'INR', currency: 'INR' },
      { variableName: 'orders_per_customer_12m', numericValue: 4.0, unit: 'orders/yr', currency: 'INR' },
    ],
    explicitScenarioAssumptions: [
      { variableName: 'target_segment_share_pct', numericValue: 26, unit: '%', currency: 'INR' },
      { variableName: 'addressable_buyers_pct', numericValue: 75, unit: '%', currency: 'INR' },
      { variableName: 'accessible_channels_pct', numericValue: 60, unit: '%', currency: 'INR' },
      { variableName: 'leader_som_share_pct', numericValue: 10, unit: '%', currency: 'INR' },
      { variableName: 'brand_net_realisation_pct', numericValue: 55, unit: '%', currency: 'INR' },
      { variableName: 'payment_fee_pct', numericValue: 2, unit: '%', currency: 'INR' },
      { variableName: 'fulfilment_pct', numericValue: 10, unit: '%', currency: 'INR' },
      { variableName: 'returns_rto_pct', numericValue: 4, unit: '%', currency: 'INR' },
      { variableName: 'organic_share_pct', numericValue: 35, unit: '%', currency: 'INR' },
    ],
  });

  assert.equal(populated.bundle.sectionReadiness.marketSizing.computable, true);
  assert.equal(populated.bundle.sectionReadiness.unitEconomics.computable, true);
  assert.ok(populated.marketSizingModel && populated.marketSizingModel.scenarios[1].somBrandNetRevenue > 0);
  assert.ok(populated.unitEconomicsModel && populated.unitEconomicsModel.contributionMarginPct === 42);
  const persisted = await persistCompiledModel(reg.principal, 'scope_v4_test', populated.bundle);
  assert.ok(persisted.observationsSaved >= 7);
});

test('V4-4. Evidence-Based Investment Scoring 2.0: Zero GitHub-Star/Keyword Shortcuts, 5 Separate Axes, Stealth Protection, Rank-Overlap Guards & Team Overrides', async () => {
  const rubric = createDefaultRubric({ orgId: 'org_v4_score', name: 'V4 Institutional Rubric' });

  // Company A: 50,000 GitHub stars + buzzwords ("proprietary AI platform") — even if telemetry attempts to target RQ, guard blocks it!
  const hypeStarSubject = {
    id: 'co_hype_stars',
    companyName: 'StarHype AI',
    sector: 'Developer Tools',
    stage: 'Seed',
    geography: 'India',
    githubRepo: 'starhype/core',
    businessSummary: 'Proprietary AI platform with open-source compiler and massive developer traction.',
    founderSummary: 'Ex-BigTech Stanford PhD veteran founder.',
    evidencePackets: [
      {
        criterionKey: 'RQ',
        evidenceId: 'pkt_stars_rq_attempt',
        epistemicClass: 'independently_verified_fact',
        summary: '50,000 GitHub stars and 900 Hacker News upvotes.',
        assessedRating: 5,
        isDeveloperTelemetryOnly: true,
      },
      {
        criterionKey: 'DA',
        evidenceId: 'pkt_stars_da',
        epistemicClass: 'secondary_estimate',
        summary: 'Active open-source community adoption.',
        assessedRating: 3,
        isDeveloperTelemetryOnly: true,
      },
    ],
  };

  // Company B: Stealth startup with sparse public info, but 1 audited unit-econ packet
  const stealthSubject = {
    id: 'co_stealth_gem',
    companyName: 'StealthNutri Labs',
    sector: 'Indian Pet Nutrition',
    stage: 'Seed',
    geography: 'India',
    isStealth: true,
    businessSummary: 'Vet-formulated clinical pet nutrition.',
    founderSummary: 'Clinical veterinarian.',
    evidencePackets: [
      {
        criterionKey: 'UE',
        evidenceId: 'pkt_ue',
        epistemicClass: 'independently_verified_fact',
        summary: 'Audited 64% gross margin and 4.4x 12-month repeat.',
        assessedRating: 5,
      },
    ],
  };

  // Company C: Overlapping peer for rank-overlap guard check
  const peerSubject = {
    id: 'co_peer_overlap',
    companyName: 'Pawsitive Clinical',
    sector: 'Indian Pet Nutrition',
    stage: 'Seed',
    geography: 'India',
    isStealth: true,
    businessSummary: 'Clinical pet food brand.',
    founderSummary: 'Food scientist.',
    evidencePackets: [
      {
        criterionKey: 'UE',
        evidenceId: 'pkt_peer_ue',
        epistemicClass: 'independently_verified_fact',
        summary: 'Audited 62% gross margin and 4.1x 12-month repeat.',
        assessedRating: 4,
      },
    ],
  };

  const starScore = evaluateCompanyEvidenceV4({ subject: hypeStarSubject, rubric });
  const rqEval = starScore.criterionEvaluations.find((c) => c.criterionKey === 'RQ');
  assert.equal(rqEval?.score, 'U', '50,000 GitHub stars MUST NEVER boost Revenue Quality (RQ) from U!');
  const ueEval = starScore.criterionEvaluations.find((c) => c.criterionKey === 'UE');
  assert.equal(ueEval?.score, 'U', 'Marketing buzzwords MUST NEVER boost Unit Economics (UE) from U!');

  const universe = evaluateCompanyUniverseV4({
    subjects: [hypeStarSubject, stealthSubject, peerSubject],
    rubric,
  });

  assert.equal(universe.zeroKeywordStarShortcuts, true);
  assert.equal(universe.rankedCompanies.length, 3);
  const stealthScored = universe.rankedCompanies.find((c) => c.companyId === 'co_stealth_gem');
  assert.ok(stealthScored);
  // All 5 axes exist separately
  assert.equal(typeof stealthScored.dimensions.evidenceConfidence, 'number');
  assert.equal(typeof stealthScored.dimensions.fundFit, 'number');
  assert.equal(typeof stealthScored.dimensions.researchCompleteness, 'number');
  assert.equal(typeof stealthScored.dimensions.investmentActionability, 'number');
  assert.equal(stealthScored.stealthProtected, true);
  assert.ok((stealthScored.dimensions.opportunityQuality ?? 0) >= 60, 'Stealth startup Opportunity Quality MUST NOT be penalized to 0 by sparse data');
  assert.ok(stealthScored.dimensions.evidenceConfidence < 50, 'Sparse stealth startup Evidence Confidence MUST remain transparently low');

  // Overlapping bands MUST trigger rank-overlap statistical indistinguishability warning
  assert.ok(
    universe.rankOverlapGuards.some((g) => g.statisticallyDistinguishable === false),
    'Expected overlapping score bands to be flagged as statistically indistinguishable'
  );

  // Team override & disagreement tracking
  const ov1 = applyTeamOverrideAndRecompute({
    subject: stealthSubject,
    rubric,
    criterionKey: 'UE',
    overriddenScore: 2,
    reviewerEmail: 'skeptic@fund.vc',
    reviewerRole: 'partner',
    rationale: 'Cold-chain logistics cost likely higher at scale.',
  });
  assert.equal(ov1.override.disagreementFlag, true);
  assert.equal(ov1.updatedScore.overrides.length, 1);
  assert.equal(
    ov1.updatedScore.criterionEvaluations.find((c) => c.criterionKey === 'UE')?.overriddenByTeam,
    true
  );
});

test('V4-5 & V4-6. Thesis Assassination Engine (DO NOT INVEST / not_investable) + Information Value (VOI) Prioritization', async () => {
  const fp = createDefaultFundParameters({ currency: 'INR_CR', checkSize: 10, entryPostMoney: 250 });

  // Structurally broken unit economics: low gross margin (22%), high fulfilment/returns (24%), huge CAC
  const brokenCompiled = compileEvidenceToModel({
    archetype: 'consumer_repeat_cpg',
    geography: 'India',
    fundParameters: fp,
    userAssumptions: [
      { variableName: 'net_order_value', numericValue: 500, unit: 'INR', currency: 'INR' },
      { variableName: 'gross_margin_pct', numericValue: 22, unit: '%', currency: 'INR' },
      { variableName: 'paid_cac', numericValue: 900, unit: 'INR', currency: 'INR' },
      { variableName: 'orders_per_customer_12m', numericValue: 1.2, unit: 'orders/yr', currency: 'INR' },
    ],
    explicitScenarioAssumptions: [
      { variableName: 'payment_fee_pct', numericValue: 2, unit: '%', currency: 'INR' },
      { variableName: 'fulfilment_pct', numericValue: 16, unit: '%', currency: 'INR' },
      { variableName: 'returns_rto_pct', numericValue: 8, unit: '%', currency: 'INR' },
      { variableName: 'organic_share_pct', numericValue: 5, unit: '%', currency: 'INR' },
    ],
  });

  const plan = buildDynamicResearchPlan({
    industry: 'Commoditized Low-AOV Novelty Gadgets',
    geography: 'India',
    researchMode: 'ic_grade',
  });

  const report = await runThesisAssassination({
    industry: 'Commoditized Low-AOV Novelty Gadgets',
    geography: 'India',
    researchMode: 'ic_grade',
    priorConviction: 'High',
    researchPlan: plan,
    compiledModel: brokenCompiled.bundle,
    unitEconomics: brokenCompiled.unitEconomicsModel,
    ventureReturns: brokenCompiled.ventureReturnsModel,
    fundParameters: fp,
    explicitRiskFlags: [
      {
        pillar: 'regulatory_risk',
        claim: 'Mandatory product recall enforcement wave',
        counterEvidenceSummary: 'Regulator issued nationwide import ban and safety recall across 14 brands.',
        source: 'Official Gazette Notice',
        severity: 'fatal',
      },
    ],
    enableLiveCounterSearch: false,
    disableLiveLlm: true,
  });

  assert.equal(report.investabilityVerdict, 'not_investable');
  assert.equal(report.doNotInvest, true);
  assert.equal(report.convictionDowngraded, true);
  assert.ok(report.fatalFlaws.length >= 1);
  assert.equal(report.financialDownsideStress.downsideBreaksUnitEconomics, true);
  assert.ok(report.challenges.length >= 4);
  assert.ok(report.falsificationConditions.length >= 4);

  // VOI Engine MUST rank strictly descending by VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost
  const voi = computeInformationValuePlan({
    industry: 'Commoditized Low-AOV Novelty Gadgets',
    geography: 'India',
    researchPlan: plan,
    compiledModel: brokenCompiled.bundle,
    assassinationReport: report,
  });

  assert.ok(voi.prioritizedQuestions.length >= 4);
  for (let i = 1; i < voi.prioritizedQuestions.length; i++) {
    assert.ok(
      voi.prioritizedQuestions[i - 1].voiScore >= voi.prioritizedQuestions[i].voiScore,
      'VOI questions MUST be sorted strictly descending by voiScore'
    );
  }
  assert.ok(voi.founderQuestions.length >= 3);
  assert.ok(voi.requiredDocuments.length >= 3);
  assert.ok(voi.customerAndChannelInterviewPrompts.length >= 3);
});

test('V4-7. Startup Discovery 2.0: Zero Fabricated Startups, Living company_profiles Persistence, Comparison Matrix & Reconsideration Watchlist', async () => {
  const reg = await registerUserAndOrg({
    email: 'scout@v4test.vc',
    password: 'StrongPassword#2026',
    displayName: 'Discovery Lead',
    orgName: 'Zero Fabrication VC',
  });

  // 1. Offline discovery with ZERO supplied companies MUST return 0 startups (NEVER fabricate!)
  const emptyDisc = await discoverStartupsV4(reg.principal, {
    industry: 'Indian Lab-Grown Diamond Jewellery',
    geography: 'India',
    enableLivePublicDiscovery: false,
  });
  assert.equal(emptyDisc.profiles.length, 0);
  assert.equal(emptyDisc.zeroFabricatedStartupsVerified, true);
  assert.ok(emptyDisc.excludedAdapters.some((e) => e.adapter === 'github_tech_only'));
  assert.match(emptyDisc.coverageDisclosure, /0 startups|ZERO fabricated/i);

  // 2. Discover with real structured records -> deduplicates, persists to company_profiles, builds comparison matrix
  const disc = await discoverStartupsV4(reg.principal, {
    industry: 'Indian Lab-Grown Diamond Jewellery',
    geography: 'India',
    enableLivePublicDiscovery: false,
    seedCompaniesJson: [
      {
        companyName: 'Solitaire Lab Co',
        websiteUrl: 'https://solitairelab.in',
        stage: 'Seed',
        revenueSummary: 'Omnichannel IGI-certified lab diamond rings in Mumbai & Bengaluru.',
      },
      {
        companyName: 'Solitaire Lab Co.',
        websiteUrl: 'https://www.solitairelab.in/',
        stage: 'Seed',
        revenueSummary: 'Duplicate alias record that must collapse via entity resolution.',
      },
      {
        companyName: 'Aurelia Lab Jewels',
        websiteUrl: 'https://aurelialab.in',
        stage: 'Pre-Seed',
        revenueSummary: 'Direct-to-consumer minimalist everyday lab-grown diamond brand.',
      },
    ],
  });

  assert.equal(disc.profiles.length, 2, 'Duplicate domain/alias MUST deduplicate from 3 to 2 living profiles');
  const persisted = await listCompanyProfiles(reg.principal, { sector: 'Indian Lab-Grown Diamond Jewellery' });
  assert.equal(persisted.length, 2);

  // 3. Move one company onto Reconsideration Watchlist with explicit bring-back triggers
  const target = persisted[1];
  const watched = await updateCompanyWatchlistStatus(reg.principal, target.id, {
    watchlistStatus: 'reconsideration_watchlist',
    reconsiderationTriggers: [
      {
        id: 'trig_1',
        metric: 'Audited gross margin & repeat',
        threshold: 'GM >= 55% and 24-month repeat >= 30% on 1,000+ buyers',
        rationale: 'Re-evaluate once store payback is proven outside Metro #1.',
        status: 'watching',
      },
    ],
    reason: 'Too early on offline store unit economics; revisit after 6 months.',
  });
  assert.equal(watched.watchlistStatus, 'reconsideration_watchlist');
  assert.equal(watched.reconsiderationTriggers.length, 1);

  // 4. Side-by-side comparison matrix
  const matrix = compareCompanyProfiles(persisted, disc.scoringReport);
  assert.equal(matrix.companies.length, 2);
  assert.equal(matrix.criterionMatrix.length, 7);
});

test('V4-8. Full 23-Parameter Fund DNA Workspace, Confirmation-Gated Mandate Extraction & Non-Mutating Visual Sandbox', async () => {
  const reg = await registerUserAndOrg({
    email: 'gp@funddna.vc',
    password: 'StrongPassword#2026',
    displayName: 'Managing Partner',
    orgName: 'Institutional DNA Fund',
  });

  assert.equal(FUND_DNA_23_PARAMETER_KEYS.length, 23, 'Fund DNA MUST define all 23 parameters');

  // 1. Save active baseline Fund DNA
  const activeV1 = await saveFundDnaMandate(reg.principal, {
    name: 'Fund II Core Consumer DNA',
    status: 'active',
    parameters: {
      fundName: 'Fund II Core Consumer',
      fundSize: 400,
      currency: 'INR',
      unitLabel: 'cr',
      targetCheckMin: 8,
      targetCheckMax: 15,
      entryValuationCap: 100,
      grossMarginFloorPct: 55,
    },
  });
  assert.equal(activeV1.status, 'active');
  assert.equal(activeV1.parameters.entryValuationCap, 100);

  // 2. Upload mandate document -> MUST save as DRAFT and NOT overwrite active Fund DNA!
  const proposal = await extractFundDnaProposalFromDocument(reg.principal, {
    filename: 'fund-iii-mandate.txt',
    rawText: `
      Fund III Institutional Mandate
      Fund Size: ₹600 cr · Stage: Pre-Seed / Seed · Geography: India
      Check Size: ₹12 cr · Max Entry Valuation: ₹120 cr · Target Ownership: 12% · Reserve Ratio: 50%
      Gross Margin Floor: 60% · Target MOIC: 3.5x · Target IRR: 28%
      Must have audited repeat retention above 40%.
      Exclude crypto tokens, gambling, and pure ad-arbitrage dropshipping.
    `,
  });

  assert.equal(proposal.status, 'draft_awaiting_confirmation');
  assert.equal(proposal.requiresHumanConfirmation, true);
  assert.equal(proposal.autoApplied, false);

  // Active mandate MUST remain unchanged until explicit confirmation!
  const activeBeforeConfirm = await getActiveFundDnaMandate(reg.principal);
  assert.equal(activeBeforeConfirm?.id, activeV1.id);
  assert.equal(activeBeforeConfirm?.parameters.entryValuationCap, 100);

  // 3. Explicit human confirmation activates the draft!
  const confirmed = await confirmFundDnaMandate(reg.principal, proposal.draftMandateId, {
    name: 'Fund III Confirmed DNA',
  });
  assert.equal(confirmed.status, 'active');

  // 4. Visual Sandbox re-ranker runs without mutating the active mandate
  const rubric = createDefaultRubric({ orgId: reg.principal.orgId });
  const sim = runFundDnaSandbox({
    baseMandate: confirmed,
    hypotheticalWeightOverrides: { UE: 45, RQ: 10, MO: 10, CA: 10, FM: 10, DA: 5, VF: 10 },
    subjects: [
      {
        id: 'sb_1',
        companyName: 'Margin Leader',
        sector: 'Consumer',
        stage: 'Seed',
        geography: 'India',
        evidencePackets: [
          {
            id: 'p1',
            criterionHints: ['UE'],
            summary: 'Audited 68% GM, 4.6x LTV:CAC',
            epistemicClass: 'independently_verified_fact',
            sourceLabel: 'Audit',
            metrics: { grossMarginPct: 68, ltvToCac: 4.6 },
          },
        ],
        observedMetrics: { grossMarginPct: 68, ltvToCac: 4.6 },
      },
      {
        id: 'sb_2',
        companyName: 'Scale Leader',
        sector: 'Consumer',
        stage: 'Seed',
        geography: 'India',
        evidencePackets: [
          {
            id: 'p2',
            criterionHints: ['RQ', 'UE'],
            summary: 'Audited ₹80 cr net revenue, 35% GM, 1.8x LTV:CAC',
            epistemicClass: 'independently_verified_fact',
            sourceLabel: 'Audit',
            metrics: { revenueInrCr: 80, grossMarginPct: 35, ltvToCac: 1.8 },
          },
        ],
        observedMetrics: { revenueInrCr: 80, grossMarginPct: 35, ltvToCac: 1.8 },
      },
    ],
  });
  assert.equal(sim.mutatedActiveMandate, false);
  assert.equal(sim.sandboxRanking.length, 2);
});

test('V4-9. Continuous Thesis Monitoring & Evolution Engine Wired to evidenceGraph.propagateEvidenceChange', async () => {
  const reg = await registerUserAndOrg({
    email: 'monitor@v4test.vc',
    password: 'StrongPassword#2026',
    displayName: 'Research Director',
    orgName: 'Living Thesis Partners',
  });

  const gen = await generateAutonomousThesis(reg.principal, {
    industry: 'Indian Specialty Coffee',
    geography: 'India',
    researchMode: 'quick_scan',
    enableLivePublicDiscovery: false,
    disableLiveLlm: true,
  });

  const seeded = await seedThesisEvidenceGraph(reg.principal, gen.thesis);
  assert.ok(seeded.edgesCreated >= 1);

  const evo = await recordThesisEvolutionSignal(reg.principal, {
    thesisId: gen.thesis.id,
    sourceCategory: 'regulatory_filings',
    signalTitle: 'Green Coffee Arabica Bean Import Tariff Hike (+22%)',
    whatWeBelieved: 'Roasted specialty coffee D2C brands can sustain >=58% gross margins stably.',
    whatWeLearned: 'Customs circular increased landed green-bean cost by 22%, compressing roast margins by 600–800 bps.',
    whyItChanged: 'Verified statutory customs filing supersedes prior static COGS assumption.',
    epistemicClass: 'independently_verified_fact',
    sourceUrl: 'https://cbic.gov.in/example-circular',
    impactType: 'contradicts',
    materiality: 'high',
  });

  assert.equal(evo.event.materiality, 'high');
  assert.ok(evo.event.whatWeBelieved.length > 10);
  assert.ok(evo.event.whatWeLearned.length > 10);
  assert.ok(evo.event.whatChanged.length > 10);
  assert.ok(evo.event.whyItChanged.length > 10);
  assert.ok(evo.event.decisionImplication.length > 10);
  assert.ok(evo.proposal.id.startsWith('revp_'));
  assert.ok(evo.affectedNodeCount >= 1);

  const listed = await listThesisEvolutionEvents(reg.principal, gen.thesis.id);
  assert.equal(listed.events.length, 1);
  assert.equal(listed.events[0].id, evo.event.id);
  assert.ok(listed.pendingProposals.length >= 1);
});

test('V4-10. Enhanced V4 Historical Thesis & Decision Backtesting (Multi-Rubric, Anti-Portfolio False Negatives, Historical Coverage & Survivorship Bias)', async () => {
  const baseRubric = createDefaultRubric({ orgId: 'org_bt', name: 'Rubric A — Balanced' });
  const growthRubric = createDefaultRubric({
    orgId: 'org_bt',
    name: 'Rubric B — Distribution Heavy',
    criteria: baseRubric.criteria.map((c) =>
      c.key === 'DA' ? { ...c, weightPct: 50 } : { ...c, weightPct: 8 }
    ),
  });

  const result = runHistoricalBacktest('org_bt', {
    name: '2023 Vintage Institutional Decision Audit',
    asOfDate: '2023-06-30',
    rubric: baseRubric,
    pastRubrics: [growthRubric],
    topKValues: [1, 2],
    cohort: [
      {
        id: 'co_winner_invested',
        companyName: 'Compounding Winner Co',
        sector: 'Pet Nutrition',
        stage: 'Seed',
        signals: [
          { date: '2023-03-01', criterionKey: 'UE', score: 5, note: 'Pre-cutoff audited 62% GM' },
          { date: '2023-04-01', criterionKey: 'RQ', score: 4, note: 'Pre-cutoff audited repeat' },
          // Look-ahead signal AFTER 2023-06-30 -> MUST be stripped!
          { date: '2024-02-01', criterionKey: 'DA', score: 5, note: 'Post-cutoff Series B expansion' },
        ],
        knownOutcome: 'breakout',
      },
      {
        id: 'co_hype_false_pos',
        companyName: 'Burn Trap Co',
        sector: 'Pet Nutrition',
        stage: 'Seed',
        signals: [
          { date: '2023-02-15', criterionKey: 'DA', score: 5, note: 'Pre-cutoff quick-commerce blitz' },
          { date: '2023-02-20', criterionKey: 'MO', score: 5, note: 'Pre-cutoff large TAM pitch' },
          { date: '2023-03-10', criterionKey: 'UE', score: 4, note: 'Reported GM before rebate audit' },
        ],
        knownOutcome: 'failed',
      },
      {
        id: 'co_missed_anti_portfolio',
        companyName: 'Stealth Anti-Portfolio Gem',
        sector: 'Pet Nutrition',
        stage: 'Seed',
        signals: [
          { date: '2023-05-01', criterionKey: 'MO', score: 2, note: 'Niche initial wedge' },
          { date: '2023-05-05', criterionKey: 'DA', score: 1, note: 'Zero paid ads initially' },
        ],
        knownOutcome: 'strong_exit',
      },
    ],
    historicalTheses: [
      {
        id: 'ht_2023',
        title: '2023 India Pet Care Thesis',
        authoredDate: '2023-01-15',
        sector: 'Pet Nutrition',
        originalConviction: 'high',
        keyHypotheses: ['Urban pet humanization drives repeat food spend'],
        actualSectorOutcome: 'outperformed',
      },
    ],
    historicalDecisions: [
      { companyId: 'co_winner_invested', companyName: 'Compounding Winner Co', decisionDate: '2023-06-15', decision: 'invested' },
      { companyId: 'co_hype_false_pos', companyName: 'Burn Trap Co', decisionDate: '2023-06-18', decision: 'invested' },
      { companyId: 'co_missed_anti_portfolio', companyName: 'Stealth Anti-Portfolio Gem', decisionDate: '2023-06-20', decision: 'passed' },
    ],
    dealPipeline: [
      { companyId: 'co_winner_invested', companyName: 'Compounding Winner Co', sourcedDate: '2023-02-01', furthestStage: 'invested' },
      { companyId: 'co_hype_false_pos', companyName: 'Burn Trap Co', sourcedDate: '2023-02-01', furthestStage: 'invested' },
      { companyId: 'co_missed_anti_portfolio', companyName: 'Stealth Anti-Portfolio Gem', sourcedDate: '2023-04-10', furthestStage: 'passed' },
      { companyId: 'co_unseen_market_winner', companyName: 'Unseen Market Breakout', sourcedDate: '2023-01-01', furthestStage: 'sourced' },
    ],
  });

  // Strict point-in-time stripping
  assert.equal(result.lookAheadSignalsStripped, 1);
  // Anti-portfolio false negative detection
  assert.ok(result.falseNegatives && result.falseNegatives.some((fn) => fn.companyId === 'co_missed_anti_portfolio'));
  // Multi-rubric comparison
  assert.ok(result.rubricComparison && result.rubricComparison.length === 2);
  // Historical IC decision audit
  assert.ok(result.decisionAudit);
  assert.equal(result.decisionAudit.investedWinnersCount, 1);
  assert.equal(result.decisionAudit.investedCount, 2);
  assert.equal(result.decisionAudit.passedAntiPortfolioMissesCount, 1);
  // Historical coverage & quantitative survivorship disclosure
  assert.ok(result.historicalCoverage && result.historicalCoverage.totalPipelineCount === 4);
  assert.equal(result.historicalCoverage.historicalThesesEvaluated, 1);
  assert.match(result.survivorshipBiasDisclosure, /survivorship/i);
});

test('V4-11. V4 Next.js API Route Handlers Integration (fund-dna, research/plan, assassinate, info-value, companies/profiles, monitoring/evolution)', async () => {
  const reg = await registerUserAndOrg({
    email: 'api@v4test.vc',
    password: 'StrongPassword#2026',
    displayName: 'API Analyst',
    orgName: 'API Test Ventures',
  });
  const cookie = `${getSessionCookieName()}=${reg.signedToken}`;

  // 1. GET /api/research/plan?industry=Indian+Pet+Nutrition
  const planGetRes = await researchPlanRoute.GET(
    new Request('http://localhost:3000/api/research/plan?industry=Indian+Pet+Nutrition&mode=ic_grade', {
      headers: { cookie },
    })
  );
  assert.equal(planGetRes.status, 200);
  const planGetJson = await planGetRes.json();
  assert.equal(planGetJson.sourceCategoriesCount, 23);
  assert.equal(planGetJson.previewRouting.isTechVertical, false);

  // 2. POST /api/fund-dna (extract draft + confirm)
  const fdnaExtractRes = await fundDnaRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/fund-dna',
      'POST',
      {
        action: 'extract_document',
        filename: 'mandate.txt',
        rawText: 'Fund Size: ₹500 cr · Check Size: ₹10 cr · Max Entry Valuation: ₹90 cr · Exclude crypto.',
      },
      cookie
    )
  );
  assert.equal(fdnaExtractRes.status, 201);
  const fdnaExtractJson = await fdnaExtractRes.json();
  assert.equal(fdnaExtractJson.proposal.autoApplied, false);

  const fdnaConfirmRes = await fundDnaRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/fund-dna',
      'POST',
      { action: 'confirm', mandateId: fdnaExtractJson.proposal.draftMandateId },
      cookie
    )
  );
  assert.equal(fdnaConfirmRes.status, 200);
  const fdnaConfirmJson = await fdnaConfirmRes.json();
  assert.equal(fdnaConfirmJson.mandate.status, 'active');

  // 3. POST /api/companies/profiles (discover offline with 0 companies -> 0 fabricated)
  const discRes = await companyProfilesRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/companies/profiles',
      'POST',
      {
        action: 'discover',
        industry: 'Indian Pet Nutrition',
        geography: 'India',
        enableLivePublicDiscovery: false,
      },
      cookie
    )
  );
  assert.equal(discRes.status, 201);
  const discJson = await discRes.json();
  assert.equal(discJson.profiles.length, 0);
  assert.equal(discJson.zeroFabricatedStartupsVerified, true);

  // 4. POST /api/assassinate & POST /api/info-value
  const assRes = await assassinateRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/assassinate',
      'POST',
      {
        industry: 'Unprofitable Dropshipping',
        geography: 'India',
        researchMode: 'deep_research',
        userAssumptions: [
          { variableName: 'net_order_value', numericValue: 400, unit: 'INR', currency: 'INR' },
          { variableName: 'gross_margin_pct', numericValue: 18, unit: '%', currency: 'INR' },
          { variableName: 'paid_cac', numericValue: 800, unit: 'INR', currency: 'INR' },
          { variableName: 'orders_per_customer_12m', numericValue: 1.1, unit: 'orders/yr', currency: 'INR' },
        ],
      },
      cookie
    )
  );
  assert.equal(assRes.status, 200);
  const assJson = await assRes.json();
  assert.equal(assJson.assassination.investabilityVerdict, 'not_investable');

  const voiRes = await infoValueRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/info-value',
      'POST',
      { industry: 'Indian Pet Nutrition', geography: 'India' },
      cookie
    )
  );
  assert.equal(voiRes.status, 200);
  const voiJson = await voiRes.json();
  assert.ok(voiJson.informationValue.prioritizedQuestions.length >= 4);

  // 5. POST /api/monitoring/evolution + GET /api/monitoring/evolution
  const evoPostRes = await monitoringEvolutionRoute.POST(
    makeJsonRequest(
      'http://localhost:3000/api/monitoring/evolution',
      'POST',
      {
        thesisId: 'th_api_smoke_1',
        sourceCategory: 'regulatory_filings',
        signalTitle: 'FSSAI Labelling Update',
        whatWeBelieved: 'Compliance costs are negligible.',
        whatWeLearned: 'New mandatory lab batch testing adds 3% COGS.',
        whyItChanged: 'Published statutory gazette notification.',
        epistemicClass: 'independently_verified_fact',
        impactType: 'challenges',
      },
      cookie
    )
  );
  assert.equal(evoPostRes.status, 201);
  const evoGetRes = await monitoringEvolutionRoute.GET(
    new Request('http://localhost:3000/api/monitoring/evolution?thesisId=th_api_smoke_1', {
      headers: { cookie },
    })
  );
  assert.equal(evoGetRes.status, 200);
  const evoGetJson = await evoGetRes.json();
  assert.equal(evoGetJson.events.length, 1);
});
