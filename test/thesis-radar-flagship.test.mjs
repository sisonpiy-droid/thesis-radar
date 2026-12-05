// ThesisRadar Flagship V5 — Automated Regression Test Suite
// Covers:
//   F1. OpenRouter Google-only policy + direct Gemini block (POLICY_BLOCKED) + cost estimation
//   F2. PerfCache in-flight deduplication + TTL hit + rejection non-caching
//   F3. Multi-industry generalization (3 distinct industries) + Toys benchmark V5 completeness
//   F4. Dual-Mandate divergence (same industry, 2 distinct VC mandates -> materially different verdicts & scores) + /api/theses fundDnaMandate forwarding
//   F5. 7-point Devil's Advocate completeness before thesis finalization
//   F6. Startup Discovery verified vs unverified signalsBreakdown & Scoring decisionRationaleV5 + stealth fairness + negation-safe exclusions + audited manual overrides
//   F7. Rate limiter enforcement + bounded pruning + secret redaction in structured logs + HTTP 429 + /api/health readiness contract
//   F8. Targeted V5 section refinement (v5DevilsAdvocate, v5MandateAlignment, v5ResearchDepth)

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-radar-flagship-test-'));
const TEST_AUTH_SECRET = 'flagship-regression-secret-never-leak-2026';
process.env.ASCENSION_DATA_DIR = tmpDir;
process.env.AUTH_SECRET = TEST_AUTH_SECRET;
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.OPENROUTER_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.TAVILY_API_KEY;
delete process.env.EXA_API_KEY;
delete process.env.FIRECRAWL_API_KEY;

const { registerUserAndOrg, getSessionCookieName } = await import('../src/lib/platform/auth.ts');
const {
  callGeminiDirect,
  getGeminiDirectApiKeys,
  isGeminiDirectConfigured,
} = await import('../src/lib/platform/geminiDirect.ts');
const {
  getGatewayUsageSnapshot,
  resetGatewayUsageSnapshot,
} = await import('../src/lib/platform/modelGateway.ts');
const {
  VERIFIED_GOOGLE_MODELS,
  buildGoogleOpenRouterPayload,
  callGoogleViaOpenRouter,
  estimateGoogleModelCostUsd,
  normalizeGoogleModelId,
} = await import('../src/lib/platform/openrouter.ts');
const {
  cachedDeduplicatedFetch,
  clearPerfCacheForTests,
  getPerfCacheStats,
} = await import('../src/lib/platform/perfCache.ts');
const {
  MAX_RATE_LIMIT_KEYS,
  checkRateLimit,
  extractClientKey,
  getRateLimitStoreSize,
  logStructuredEvent,
  resetRateLimitStoreForTests,
  sanitizeStructuredMeta,
} = await import('../src/lib/platform/rateLimit.ts');
const { buildDevilsAdvocateReviewV5 } = await import('../src/lib/radar/assassinationEngine.ts');
const {
  evaluateCompanyUniverseV4,
  recordTeamScoreOverrideV4,
} = await import('../src/lib/radar/evidenceScoringV4.ts');
const { createDefaultFundDnaParameters23 } = await import('../src/lib/radar/fundDnaStore.ts');
const { evaluateMandateAlignmentV5 } = await import('../src/lib/radar/mandateAlignmentV5.ts');
const { createDefaultRubric } = await import('../src/lib/radar/rubricStudio.ts');
const { discoverStartupsV4 } = await import('../src/lib/radar/startupDiscoveryV4.ts');
const { generateAutonomousThesis } = await import('../src/lib/radar/thesisGenerator.ts');
const { refineThesisSection } = await import('../src/lib/radar/thesisRefiner.ts');
const { getToysReferenceCase, TOYS_REFERENCE_CASE_ID } = await import(
  '../src/lib/radar/toysReferenceCase.ts'
);

const { GET: healthGet } = await import('../src/app/api/health/route.ts');
const { POST: thesesPost } = await import('../src/app/api/theses/route.ts');

test.after(() => {
  resetRateLimitStoreForTests();
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows SQLite WAL lock clears on process exit
  }
});

function makeJsonReq(url, method, body, headersObj = {}) {
  const headers = new Headers({ 'content-type': 'application/json', ...headersObj });
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function buildDualMandates(orgId) {
  const now = new Date().toISOString();
  const rubricInr = createDefaultRubric(orgId, 'partner@flagship.vc', 'INR_CR');
  const rubricUsd = createDefaultRubric(orgId, 'partner@flagship.vc', 'USD_M');

  const indiaConsumerMandate = {
    id: 'm_india_consumer',
    orgId,
    fundId: 'f_india_consumer',
    rubricId: rubricInr.id,
    name: 'India First-Cheque Consumer Brand VC',
    philosophy:
      'Lead Pre-Seed and Seed rounds in Indian repeat-purchase consumer brands and preventive pet nutrition.',
    version: 1,
    status: 'active',
    parameters: createDefaultFundDnaParameters23({
      fundName: 'India First-Cheque Consumer Brand VC',
      currency: 'INR',
      unitLabel: 'cr',
      fundSize: 300,
      strategyType: 'consumer_specialist',
      stageFocus: ['Pre-Seed', 'Seed'],
      geographyFocus: ['India'],
      sectorMandates: ['Consumer Brands', 'Preventive Pet Nutrition', 'Branded Consumables', 'D2C'],
      subSectorThemes: ['Repeat pet nutrition', 'Owned consumer IP'],
      targetCheckMin: 3,
      targetCheckMax: 8,
      entryValuationCap: 60,
      grossMarginFloorPct: 50,
      businessModelPreferences: ['Owned brand/IP', 'High repeat consumables'],
      esgAndEthicalExclusions: ['Gambling', 'Unregulated crypto tokens'],
    }),
    weightedCriteria: rubricInr.criteria,
    mandatoryGates: rubricInr.mandatoryGates,
    softPreferences: rubricInr.softPreferences,
    exploratoryHypotheses: rubricInr.exploratoryHypotheses,
    dataDependentConditions: [],
    exclusions: [],
    createdBy: 'partner@flagship.vc',
    createdAt: now,
    updatedAt: now,
  };

  const usEnterpriseSaasMandate = {
    id: 'm_us_saas',
    orgId,
    fundId: 'f_us_saas',
    rubricId: rubricUsd.id,
    name: 'US Growth Enterprise SaaS Fund',
    philosophy:
      'Growth-stage US B2B Enterprise SaaS fund strictly excluding Consumer CPG, D2C brands, and pet food consumables.',
    version: 1,
    status: 'active',
    parameters: createDefaultFundDnaParameters23({
      fundName: 'US Growth Enterprise SaaS Fund',
      currency: 'USD',
      unitLabel: 'M',
      fundSize: 600,
      strategyType: 'growth_vc',
      stageFocus: ['Series B', 'Series C', 'Growth'],
      geographyFocus: ['United States'],
      sectorMandates: ['Enterprise SaaS', 'B2B Cloud Software', 'AI Infrastructure'],
      subSectorThemes: ['System-of-record enterprise workflows'],
      targetCheckMin: 15,
      targetCheckMax: 40,
      entryValuationCap: 250,
      grossMarginFloorPct: 75,
      businessModelPreferences: ['Annual enterprise SaaS contracts'],
      esgAndEthicalExclusions: ['Consumer CPG', 'D2C retail brands', 'Pet food consumables'],
    }),
    weightedCriteria: rubricUsd.criteria,
    mandatoryGates: rubricUsd.mandatoryGates,
    softPreferences: rubricUsd.softPreferences,
    exploratoryHypotheses: rubricUsd.exploratoryHypotheses,
    dataDependentConditions: [],
    exclusions: [
      {
        id: 'excl_consumer_cpg',
        label: 'Exclude Consumer CPG & Pet Consumables',
        ruleType: 'exclusion',
        expression: 'Exclude Consumer CPG, D2C brands, and pet nutrition consumables',
        rationale: 'Enterprise SaaS only mandate.',
      },
    ],
    createdBy: 'partner@flagship.vc',
    createdAt: now,
    updatedAt: now,
  };

  return { indiaConsumerMandate, usEnterpriseSaasMandate };
}

let sharedPrincipal;
let sharedCookie = '';
let generatedPetThesisId = '';

test('F1. OpenRouter Google-only policy + direct Gemini block (POLICY_BLOCKED) + cost estimation', async () => {
  resetGatewayUsageSnapshot();

  assert.equal(isGeminiDirectConfigured(), false);
  assert.deepEqual(getGeminiDirectApiKeys('AIzaSyShouldNeverBeUsed000000000000000'), []);

  const direct = await callGeminiDirect({
    apiKey: 'AIzaSyShouldNeverBeUsed000000000000000',
    userPrompt: 'Attempt direct call',
  });
  assert.equal(direct.ok, false);
  assert.match(direct.error ?? '', /POLICY_BLOCKED/);

  assert.throws(() => normalizeGoogleModelId('openai/gpt-4o'), /POLICY_BLOCKED/);
  assert.throws(() => normalizeGoogleModelId('anthropic/claude-3.7-sonnet'), /POLICY_BLOCKED/);

  const nonGoogleCall = await callGoogleViaOpenRouter({
    model: 'openai/gpt-4o',
    userPrompt: 'Should reject before network',
  });
  assert.equal(nonGoogleCall.ok, false);
  assert.match(nonGoogleCall.error ?? '', /POLICY_BLOCKED/);

  const directKeyCall = await callGoogleViaOpenRouter({
    apiKey: 'AIzaSyDirectGoogleKeyBlocked0000000000',
    userPrompt: 'Should reject AIza key',
  });
  assert.equal(directKeyCall.ok, false);
  assert.match(directKeyCall.error ?? '', /POLICY_BLOCKED/);

  const payload = buildGoogleOpenRouterPayload({
    tier: 'reasoning',
    messages: [{ role: 'user', content: 'Verify pinning' }],
    jsonMode: true,
  });
  assert.ok(payload.model.startsWith('google/'));
  assert.deepEqual(payload.provider, {
    only: ['google-vertex', 'google-ai-studio'],
    allow_fallbacks: false,
  });
  assert.deepEqual(payload.response_format, { type: 'json_object' });

  // Transparent deterministic cost estimation across tiers
  const fastCost = estimateGoogleModelCostUsd(VERIFIED_GOOGLE_MODELS.fastLite, 1_000_000, 500_000);
  const flashCost = estimateGoogleModelCostUsd(VERIFIED_GOOGLE_MODELS.default, 1_000_000, 1_000_000);
  const proCost = estimateGoogleModelCostUsd(VERIFIED_GOOGLE_MODELS.reasoning, 1_000_000, 1_000_000);
  const freeCost = estimateGoogleModelCostUsd(VERIFIED_GOOGLE_MODELS.freeTest, 500_000, 500_000);

  assert.equal(fastCost, 0.3); // $0.10 + $0.20
  assert.equal(flashCost, 2.8); // $0.30 + $2.50
  assert.equal(proCost, 11.25); // $1.25 + $10.00
  assert.equal(freeCost, 0);
  assert.equal(estimateGoogleModelCostUsd(VERIFIED_GOOGLE_MODELS.default, 0, 0), 0);

  const usage = getGatewayUsageSnapshot();
  assert.equal(usage.gatewayMode, 'deterministic_local');
  assert.equal(usage.estimatedCostUsd, 0);
});

test('F2. PerfCache in-flight deduplication, TTL hit & rejection non-caching', async () => {
  clearPerfCacheForTests();

  let computeCalls = 0;
  const results = await Promise.all([
    cachedDeduplicatedFetch('dedup:key:1', 5_000, async () => {
      computeCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { value: 'shared-result', call: computeCalls };
    }),
    cachedDeduplicatedFetch('dedup:key:1', 5_000, async () => {
      computeCalls += 1;
      return { value: 'duplicate', call: computeCalls };
    }),
    cachedDeduplicatedFetch('dedup:key:1', 5_000, async () => {
      computeCalls += 1;
      return { value: 'duplicate', call: computeCalls };
    }),
  ]);

  assert.equal(computeCalls, 1);
  assert.deepEqual(
    results.map((r) => r.call),
    [1, 1, 1]
  );

  // Subsequent hit within TTL
  const cachedHit = await cachedDeduplicatedFetch('dedup:key:1', 5_000, async () => {
    computeCalls += 1;
    return { value: 'should-not-run', call: computeCalls };
  });
  assert.equal(computeCalls, 1);
  assert.equal(cachedHit.call, 1);

  const statsAfterHit = getPerfCacheStats();
  assert.equal(statsAfterHit.misses, 1);
  assert.equal(statsAfterHit.deduplicated, 2);
  assert.equal(statsAfterHit.hits, 1);
  assert.equal(statsAfterHit.size, 1);

  // Rejected promises must NEVER be cached
  await assert.rejects(
    () =>
      cachedDeduplicatedFetch('reject:key', 5_000, async () => {
        throw new Error('transient upstream failure');
      }),
    /transient upstream failure/
  );

  const recovered = await cachedDeduplicatedFetch('reject:key', 5_000, async () => ({
    recovered: true,
  }));
  assert.equal(recovered.recovered, true);

  // Short TTL expiration recomputes cleanly
  let shortCount = 0;
  await cachedDeduplicatedFetch('short:ttl', 25, async () => {
    shortCount += 1;
    return shortCount;
  });
  await new Promise((r) => setTimeout(r, 45));
  const afterExpiry = await cachedDeduplicatedFetch('short:ttl', 25, async () => {
    shortCount += 1;
    return shortCount;
  });
  assert.equal(afterExpiry, 2);
});

test('F3. Multi-industry generalization (3 distinct industries) + Toys benchmark V5 completeness', async () => {
  const org = await registerUserAndOrg({
    email: 'flagship.partner@thesisradar.vc',
    password: 'StrongPassword#2026',
    displayName: 'Flagship Partner',
    orgName: 'Flagship Ventures',
  });
  sharedPrincipal = org.principal;
  sharedCookie = `${getSessionCookieName()}=${org.signedToken}`;

  // 1. Toys Reference Case V5 completeness
  const toys = getToysReferenceCase();
  assert.equal(toys.companies.length, 32);
  assert.equal(toys.evidenceRegister.length, 26);
  assert.equal(toys.redTeamReview.questions.length, 24);
  assert.equal(toys.v5ResearchDepth?.valueChainLayers.length, 5);
  assert.equal(toys.v5ResearchDepth?.nonObviousInsights.length, 4);
  assert.ok(toys.v4Assassination && toys.v4Assassination.challenges.length >= 4);
  assert.equal(toys.v5DevilsAdvocate?.sevenPointChallenge.length, 7);
  assert.equal(toys.v4InformationValue?.prioritizedQuestions.length, 10);
  assert.equal(toys.v5MandateAlignment?.dimensionChecks.length, 6);

  // 2. Three substantially different industries
  const specs = [
    {
      industry: 'Indian Preventive Pet Nutrition',
      subSector: 'Vet-formulated fresh meals & daily probiotic supplements',
      geography: 'India',
      currency: 'INR_CR',
      expectedArchetype: 'consumer_repeat_cpg',
    },
    {
      industry: 'Vertical AI for Healthcare Revenue Cycle Management',
      subSector: 'Autonomous medical coding & prior-authorization workflow SaaS',
      geography: 'United States',
      currency: 'USD_M',
      expectedArchetype: 'b2b_saas',
    },
    {
      industry: 'US Industrial Robotics Retrofit',
      subSector: 'Vision-guided retrofit palletizing robotics hardware',
      geography: 'United States',
      currency: 'USD_M',
      expectedArchetype: 'deep_tech_hardware',
    },
  ];

  const generated = [];
  for (let i = 0; i < specs.length; i += 1) {
    const s = specs[i];
    const res = await generateAutonomousThesis(sharedPrincipal, {
      industry: s.industry,
      subSector: s.subSector,
      geography: s.geography,
      currency: s.currency,
      researchMode: 'quick_scan',
      enableLivePublicDiscovery: false,
      disableLiveLlm: true,
      seed: 1000 + i,
    });
    const t = res.thesis;
    generated.push(t);

    assert.equal(t.businessModelArchetype, s.expectedArchetype);
    assert.ok(t.evidenceRegister.length >= 10);
    assert.ok(!t.executiveSummary.revisedAnswer.includes('Smartivity'), 'Zero toy leakage');
    assert.ok((t.v5ResearchDepth?.valueChainLayers.length ?? 0) >= 4);
    assert.ok((t.v5ResearchDepth?.nonObviousInsights.length ?? 0) >= 3);
    assert.equal(t.v5DevilsAdvocate?.sevenPointChallenge.length, 7);
    assert.ok((t.v4InformationValue?.prioritizedQuestions.length ?? 0) >= 5);
    assert.ok(t.v5MandateAlignment && typeof t.v5MandateAlignment.overallFitScore === 'number');
    assert.ok(t.v5Telemetry && t.v5Telemetry.totalElapsedMs > 0);
    assert.equal(t.v5Telemetry?.gatewayMode, 'deterministic_local');
  }

  generatedPetThesisId = generated[0].id;
  assert.equal(new Set(generated.map((t) => t.businessModelArchetype)).size, 3);
});

test('F4. Dual-Mandate divergence (same industry, 2 distinct VC mandates) & /api/theses fundDnaMandate forwarding', async () => {
  const { indiaConsumerMandate, usEnterpriseSaasMandate } = buildDualMandates(
    sharedPrincipal.orgId
  );

  // Direct evaluateMandateAlignmentV5 divergence
  const evalA = evaluateMandateAlignmentV5({
    industry: 'Indian Preventive Pet Nutrition',
    geography: 'India',
    vertical: 'pet_nutrition',
    archetype: 'consumer_repeat_cpg',
    fundParameters: {
      fundName: indiaConsumerMandate.parameters.fundName,
      currency: 'INR_CR',
      currencySymbol: '₹',
      unitLabel: 'cr',
      fxInrPerUsd: 94,
      checkSize: 5,
      entryPostMoney: 45,
      fundSize: 300,
      targetRevenueScale: 500,
      horizonYears: 8,
      stageFocus: 'Pre-Seed to Seed',
      geographyFocus: 'India',
    },
    fundDnaMandate: indiaConsumerMandate,
  });

  const evalB = evaluateMandateAlignmentV5({
    industry: 'Indian Preventive Pet Nutrition',
    geography: 'India',
    vertical: 'pet_nutrition',
    archetype: 'consumer_repeat_cpg',
    fundParameters: {
      fundName: usEnterpriseSaasMandate.parameters.fundName,
      currency: 'USD_M',
      currencySymbol: '$',
      unitLabel: 'M',
      fxInrPerUsd: 94,
      checkSize: 25,
      entryPostMoney: 180,
      fundSize: 600,
      targetRevenueScale: 100,
      horizonYears: 7,
      stageFocus: 'Series B to Growth',
      geographyFocus: 'United States',
    },
    fundDnaMandate: usEnterpriseSaasMandate,
  });

  assert.ok(
    evalA.overallFitScore - evalB.overallFitScore >= 50,
    `Expected >= 50 pt fit divergence, got ${evalA.overallFitScore} vs ${evalB.overallFitScore}`
  );
  assert.equal(evalA.alignmentVerdict, 'strong_mandate_fit');
  assert.equal(evalB.alignmentVerdict, 'outside_mandate');
  assert.equal(evalA.excludedByMandate, false);
  assert.equal(evalB.excludedByMandate, true);
  assert.notEqual(evalA.recommendedAction, evalB.recommendedAction);

  // End-to-end thesis generation via POST /api/theses forwarding fundDnaMandate cleanly
  const resA = await thesesPost(
    makeJsonReq(
      'http://localhost/api/theses',
      'POST',
      {
        industry: 'Indian Preventive Pet Nutrition',
        subSector: 'Vet-formulated daily supplements',
        geography: 'India',
        currency: 'INR_CR',
        researchMode: 'quick_scan',
        fundDnaMandate: indiaConsumerMandate,
        enableLivePublicDiscovery: false,
        disableLiveLlm: true,
        seed: 404,
      },
      { cookie: sharedCookie, 'x-forwarded-for': '203.0.113.10' }
    )
  );
  assert.equal(resA.status, 201);
  const bodyA = await resA.json();

  const resB = await thesesPost(
    makeJsonReq(
      'http://localhost/api/theses',
      'POST',
      {
        industry: 'Indian Preventive Pet Nutrition',
        subSector: 'Vet-formulated daily supplements',
        geography: 'India',
        currency: 'USD_M',
        researchMode: 'quick_scan',
        fundDnaMandate: usEnterpriseSaasMandate,
        enableLivePublicDiscovery: false,
        disableLiveLlm: true,
        seed: 404,
      },
      { cookie: sharedCookie, 'x-forwarded-for': '203.0.113.10' }
    )
  );
  assert.equal(resB.status, 201);
  const bodyB = await resB.json();

  const thesisA = bodyA.thesis;
  const thesisB = bodyB.thesis;
  assert.ok(thesisA.v5MandateAlignment.overallFitScore - thesisB.v5MandateAlignment.overallFitScore >= 50);
  assert.equal(thesisA.v5MandateAlignment.alignmentVerdict, 'strong_mandate_fit');
  assert.equal(thesisB.v5MandateAlignment.alignmentVerdict, 'outside_mandate');
  assert.notEqual(thesisA.v5MandateAlignment.recommendedAction, thesisB.v5MandateAlignment.recommendedAction);
  assert.notEqual(thesisA.investabilityVerdict, thesisB.investabilityVerdict);
  assert.equal(thesisB.investabilityVerdict, 'not_investable');
});

test("F5. Mandatory 7-point Devil's Advocate completeness before thesis finalization", async () => {
  const requiredQuestionIds = [
    'why_not_invest',
    'assumptions_wrong',
    'attractive_vs_large',
    'venture_scale_startups',
    'contradicting_evidence',
    'ic_grilling_questions',
    'missing_information',
  ];
  const validEpistemic4 = new Set([
    'verified_fact',
    'estimate',
    'assumption',
    'investment_opinion',
  ]);

  const toys = getToysReferenceCase();
  const daToys = toys.v5DevilsAdvocate;
  assert.ok(daToys);
  assert.equal(daToys.sevenPointChallenge.length, 7);
  assert.deepEqual(
    daToys.sevenPointChallenge.map((q) => q.id),
    requiredQuestionIds
  );

  for (const q of daToys.sevenPointChallenge) {
    assert.ok(q.question.length > 10);
    assert.ok(q.answer.length > 20);
    assert.ok(q.disconfirmationTrigger.length > 10);
    assert.ok(q.mitigationOrDiligenceAction.length > 10);
    assert.ok(validEpistemic4.has(q.epistemicClass));
  }

  // Direct check that fatal assassination flaws trigger downgrade verdictImpact
  const severeDa = buildDevilsAdvocateReviewV5({
    industry: 'Unviable Commodity Reselling',
    geography: 'India',
    researchMode: 'quick_scan',
    priorConviction: 'High',
    assassination: {
      executedAt: new Date().toISOString(),
      industry: 'Unviable Commodity Reselling',
      geography: 'India',
      researchMode: 'quick_scan',
      investabilityVerdict: 'not_investable',
      doNotInvest: true,
      priorConviction: 'High',
      revisedConviction: 'Not Investable',
      convictionDowngraded: true,
      verdictRationale: 'Unit economics negative after delivery & returns.',
      fatalFlaws: ['Negative contribution margin before marketing'],
      challenges: [],
      financialDownsideStress: {
        stressedContributionMarginPct: -8,
        stressedLtvToBlendedCac: 0.4,
        stressedExpectedMoic: 0.5,
        downsideBreaksUnitEconomics: true,
        downsideBreaksFundMath: true,
        stressAssumptionsUsed: ['Downside stress'],
      },
      falsificationConditions: ['Contribution margin < 0%'],
      loopTrace: [],
      iterationsRun: 1,
    },
  });

  assert.equal(severeDa.sevenPointChallenge.length, 7);
  assert.equal(severeDa.verdictImpact, 'downgraded_to_not_investable');
  assert.ok(severeDa.overallSkepticismScore >= 60);
});

test('F6. Startup Discovery signalsBreakdown, Scoring decisionRationaleV5, stealth fairness, negation-safe exclusions & manual overrides', async () => {
  const nowIso = new Date().toISOString();
  const discovery = await discoverStartupsV4(sharedPrincipal, {
    industry: 'Indian Preventive Pet Nutrition',
    subSector: 'Vet-formulated supplements',
    geography: 'India',
    enableLivePublicDiscovery: false,
    seedCompaniesJson: [
      {
        companyName: 'CanineBiome Labs',
        stage: 'Seed',
        geography: 'India',
        subCategory: 'Preventive Pet Nutrition',
        businessSummary:
          'Vet-formulated daily canine microbiome supplements with verified 3.4x annual subscription repeat refills.',
        hiringRolesOpen: 3,
      },
    ],
    publicSources: [
      {
        id: 'src_sec_cb_1',
        category: 'regulatory_filings',
        adapterKey: 'sec_edgar_filings',
        title: 'CanineBiome Labs — SEC Form D',
        url: 'https://www.sec.gov/Archives/edgar/data/0000000002/caninebiome-form-d',
        publisher: 'SEC EDGAR',
        publishedDate: '2026-10-01',
        retrievedAt: nowIso,
        excerpt: 'Statutory Form D filing for CanineBiome Labs.',
        epistemicClass: 'independently_verified_fact',
        verificationStatus: 'verified',
        reliabilityScore: 95,
        contentHash: 'hash_cb_test_1',
      },
    ],
    userNotes: 'CanineBiome Labs reported 60% gross margin in founder update.',
  });

  const profile = discovery.profiles.find((p) => p.companyName.includes('CanineBiome'));
  assert.ok(profile?.signalsBreakdown);
  assert.ok(profile.signalsBreakdown.verifiedSignals.length >= 1);
  assert.ok(profile.signalsBreakdown.unverifiedSignals.length >= 1);
  for (const s of profile.signalsBreakdown.verifiedSignals) {
    assert.ok(
      s.epistemicClass === 'independently_verified_fact' ||
        s.epistemicClass === 'primary_source_statement'
    );
  }
  for (const s of profile.signalsBreakdown.unverifiedSignals) {
    assert.ok(
      s.epistemicClass !== 'independently_verified_fact' &&
        s.epistemicClass !== 'primary_source_statement'
    );
  }

  const rubric = createDefaultRubric(sharedPrincipal.orgId, sharedPrincipal.email, 'INR_CR');
  rubric.exclusions = [
    {
      id: 'excl_without_refills',
      label: 'Require Repeat Refills',
      ruleType: 'exclusion',
      expression: 'Exclude consumer brands without repeat refills',
      rationale: 'Require repeat replenishment.',
    },
  ];

  const stealthSubject = {
    id: 'stealth_1',
    companyName: 'VetraBiome Stealth',
    sector: 'Indian Preventive Pet Nutrition',
    stage: 'Stealth',
    geography: 'India',
    isStealth: true,
    businessSummary: 'Early stealth veterinary probiotic brand with recurring monthly refill packs.',
    evidencePackets: [
      {
        criterionKey: 'FM',
        evidenceId: 'EV-S1',
        epistemicClass: 'founder_reported_information',
        summary: 'Veterinary nutrition PhD founder with clinical research credentials.',
        assessedRating: 4,
      },
      {
        criterionKey: 'MO',
        evidenceId: 'EV-S2',
        epistemicClass: 'secondary_estimate',
        summary: 'Expanding Tier-1 urban preventive canine supplement demand.',
        assessedRating: 3,
      },
    ],
    verifiedAttributes: { ownsBrandOrIp: true },
  };

  const compliantRepeatSubject = {
    id: 'repeat_1',
    companyName: 'CanineBiome Labs',
    sector: 'Indian Preventive Pet Nutrition',
    stage: 'Seed',
    geography: 'India',
    businessSummary:
      'Preventive canine nutrition brand with verified 3.4x annual subscription repeat refills.',
    evidencePackets: [
      {
        criterionKey: 'RQ',
        evidenceId: 'EV-R1',
        epistemicClass: 'independently_verified_fact',
        summary: 'Filed FY26 statutory net revenue with 62% gross margin.',
        assessedRating: 4,
      },
      {
        criterionKey: 'UE',
        evidenceId: 'EV-R2',
        epistemicClass: 'primary_source_statement',
        summary: 'Cohort data confirms 3.4x annual repeat refills.',
        assessedRating: 5,
      },
    ],
    verifiedAttributes: { ownsBrandOrIp: true, grossMarginPct: 62, entryPostMoney: 42 },
  };

  const excludedSubject = {
    id: 'excluded_1',
    companyName: 'OneShot GiftBox',
    sector: 'Indian Preventive Pet Nutrition',
    stage: 'Seed',
    geography: 'India',
    businessSummary: 'One-off seasonal gift box without repeat refills.',
    evidencePackets: [
      {
        criterionKey: 'RQ',
        evidenceId: 'EV-E1',
        epistemicClass: 'company_reported_information',
        summary: 'Seasonal gifting sales without repeat refills.',
        assessedRating: 3,
      },
    ],
    verifiedAttributes: { ownsBrandOrIp: true, grossMarginPct: 55 },
  };

  const scored = evaluateCompanyUniverseV4({
    subjects: [stealthSubject, compliantRepeatSubject, excludedSubject],
    rubric,
  });

  const stealthRes = scored.rankedCompanies.find((c) => c.companyId === 'stealth_1');
  const repeatRes = scored.rankedCompanies.find((c) => c.companyId === 'repeat_1');
  const excludedRes = scored.rankedCompanies.find((c) => c.companyId === 'excluded_1');

  // Stealth fairness
  assert.equal(stealthRes?.stealthProtected, true);
  assert.ok((stealthRes?.dimensions.opportunityQuality ?? 0) >= 65);
  assert.ok((stealthRes?.dimensions.evidenceConfidence ?? 100) < 55);
  assert.equal(stealthRes?.decisionRationaleV5?.disposition, 'diligence_flag');
  assert.ok((stealthRes?.decisionRationaleV5?.nextDiligenceActions.length ?? 0) >= 2);
  assert.ok((stealthRes?.decisionRationaleV5?.attractivenessVsConfidenceNote.length ?? 0) > 20);

  // Negation-safe exclusion: startup WITH repeat refills is NOT falsely rejected
  assert.equal(
    repeatRes?.gateChecks.find((g) => g.gateId === 'gate_exclusion')?.status,
    'passed'
  );
  assert.notEqual(repeatRes?.decisionRationaleV5?.disposition, 'rejected');

  // Verified exclusion violation IS rejected
  assert.equal(
    excludedRes?.gateChecks.find((g) => g.gateId === 'gate_exclusion')?.status,
    'failed'
  );
  assert.equal(excludedRes?.decisionRationaleV5?.disposition, 'rejected');

  // Audited manual override requires non-empty reason & preserves original score
  assert.throws(
    () =>
      recordTeamScoreOverrideV4({
        subject: compliantRepeatSubject,
        rubric,
        criterionKey: 'UE',
        overriddenScore: 3,
        reviewerEmail: 'partner@flagship.vc',
        reason: '',
      }),
    /non-empty.*reason/i
  );

  const overrideOut = recordTeamScoreOverrideV4({
    subject: compliantRepeatSubject,
    rubric,
    criterionKey: 'UE',
    overriddenScore: 3,
    reviewerEmail: 'partner@flagship.vc',
    reviewerRole: 'partner',
    reason: 'Awaiting independent audited cohort verification.',
  });
  assert.equal(overrideOut.override.originalScore, 5);
  assert.equal(overrideOut.override.overriddenScore, 3);
  assert.equal(overrideOut.updatedScore.overrides[0].originalScore, 5);
});

test('F7. Rate limiter enforcement, bounded map pruning, secret redaction in structured logs & /api/health readiness contract', async () => {
  resetRateLimitStoreForTests();

  // 1. Sliding window enforcement
  const baseTime = 1_700_000_000_000;
  const r1 = checkRateLimit('client:alpha', { maxRequests: 2, windowMs: 10_000, nowMs: baseTime });
  const r2 = checkRateLimit('client:alpha', {
    maxRequests: 2,
    windowMs: 10_000,
    nowMs: baseTime + 1_000,
  });
  const r3 = checkRateLimit('client:alpha', {
    maxRequests: 2,
    windowMs: 10_000,
    nowMs: baseTime + 2_000,
  });
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.equal(r3.remaining, 0);
  assert.ok(r3.retryAfterSec >= 8);

  // Window slides forward past oldest timestamp -> allowed again
  const r4 = checkRateLimit('client:alpha', {
    maxRequests: 2,
    windowMs: 10_000,
    nowMs: baseTime + 10_001,
  });
  assert.equal(r4.allowed, true);

  // 2. Bounded Map pruning (strictly <= MAX_RATE_LIMIT_KEYS = 2000)
  for (let i = 0; i < MAX_RATE_LIMIT_KEYS + 120; i += 1) {
    checkRateLimit(`bounded_key_${i}`, {
      maxRequests: 5,
      windowMs: 60_000,
      nowMs: baseTime + 20_000 + i,
    });
  }
  assert.ok(
    getRateLimitStoreSize() <= MAX_RATE_LIMIT_KEYS,
    `Expected <= ${MAX_RATE_LIMIT_KEYS} keys, got ${getRateLimitStoreSize()}`
  );
  resetRateLimitStoreForTests();

  // 3. extractClientKey priority
  assert.equal(
    extractClientKey(
      new Request('http://localhost/api/theses', {
        headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1', 'x-real-ip': '198.51.100.2' },
      }),
      'org_abc'
    ),
    'ip:203.0.113.5'
  );
  assert.equal(
    extractClientKey(
      new Request('http://localhost/api/theses', {
        headers: { 'x-real-ip': '198.51.100.2' },
      }),
      'org_abc'
    ),
    'ip:198.51.100.2'
  );
  assert.equal(extractClientKey(new Request('http://localhost/api/theses'), 'org_abc'), 'org:org_abc');
  assert.equal(extractClientKey(new Request('http://localhost/api/theses')), 'anonymous');

  // 4. Structured logger strips all sensitive keys & scrubs inline secrets
  const sanitized = sanitizeStructuredMeta({
    industry: 'Pet Nutrition',
    durationMs: 142,
    apiKey: 'sk-or-v1-supersecretkey1234567890',
    api_key: 'should-strip',
    secret: 'top-secret-value',
    password: 'MyPassword123',
    token: 'session-token-xyz',
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.secretpayload',
    nested: {
      safeField: 'kept',
      accessToken: 'nested-token-secret',
      authSecret: 'nested-secret',
      inlineNote: 'Failed header Bearer abcdefghijklmnop12345',
    },
  });
  const serializedSanitized = JSON.stringify(sanitized);
  assert.equal(sanitized.industry, 'Pet Nutrition');
  assert.equal(sanitized.durationMs, 142);
  assert.equal('apiKey' in sanitized, false);
  assert.equal('api_key' in sanitized, false);
  assert.equal('secret' in sanitized, false);
  assert.equal('password' in sanitized, false);
  assert.equal('token' in sanitized, false);
  assert.equal('authorization' in sanitized, false);
  assert.ok(!serializedSanitized.includes('supersecretkey'));
  assert.ok(!serializedSanitized.includes('MyPassword123'));
  assert.ok(!serializedSanitized.includes('nested-token-secret'));
  assert.ok(!serializedSanitized.includes('abcdefghijklmnop12345'));

  const logged = logStructuredEvent('info', 'flagship.test_event', {
    industry: 'Robotics',
    apiKey: 'sk-or-v1-leaked-if-broken-99999999',
    verdict: 'monitor_only',
  });
  assert.equal(logged.level, 'info');
  assert.equal(logged.event, 'flagship.test_event');
  assert.equal('apiKey' in logged.meta, false);
  assert.equal(logged.meta.verdict, 'monitor_only');

  // 5. Route-level HTTP 429 enforcement on POST /api/theses with Retry-After header
  const prevMax = process.env.THESIS_RATE_LIMIT_MAX;
  const prevWin = process.env.THESIS_RATE_LIMIT_WINDOW_MS;
  process.env.THESIS_RATE_LIMIT_MAX = '2';
  process.env.THESIS_RATE_LIMIT_WINDOW_MS = '60000';
  try {
    const ipHeader = { cookie: sharedCookie, 'x-forwarded-for': '198.51.100.77' };
    const req1 = await thesesPost(
      makeJsonReq('http://localhost/api/theses', 'POST', { action: 'clone_reference' }, ipHeader)
    );
    const req2 = await thesesPost(
      makeJsonReq('http://localhost/api/theses', 'POST', { action: 'clone_reference' }, ipHeader)
    );
    const req3 = await thesesPost(
      makeJsonReq('http://localhost/api/theses', 'POST', { action: 'clone_reference' }, ipHeader)
    );
    assert.equal(req1.status, 201);
    assert.equal(req2.status, 201);
    assert.equal(req3.status, 429);
    assert.ok(Number(req3.headers.get('Retry-After')) >= 1);
    const body3 = await req3.json();
    assert.equal(body3.code, 'RATE_LIMITED');
  } finally {
    if (prevMax === undefined) delete process.env.THESIS_RATE_LIMIT_MAX;
    else process.env.THESIS_RATE_LIMIT_MAX = prevMax;
    if (prevWin === undefined) delete process.env.THESIS_RATE_LIMIT_WINDOW_MS;
    else process.env.THESIS_RATE_LIMIT_WINDOW_MS = prevWin;
    resetRateLimitStoreForTests();
  }

  // 6. /api/health live readiness telemetry contract (ZERO secret value leaks)
  const healthRes = await healthGet();
  assert.equal(healthRes.status, 200);
  const healthText = await healthRes.text();
  assert.ok(!healthText.includes(TEST_AUTH_SECRET), 'Health endpoint must NEVER leak secret values');

  const health = JSON.parse(healthText);
  assert.equal(health.status, 'ok');
  assert.ok(typeof health.storageMode === 'string' && health.storageMode.length > 0);
  assert.equal(typeof health.durableProduction, 'boolean');
  assert.equal(health.authSecretConfigured, true);
  assert.equal(health.openRouterConfigured, false);
  assert.equal(health.aiGatewayPolicy, 'openrouter_google_only');
  assert.equal(health.directGoogleApiDisabled, true);
  assert.ok(health.perfCacheStats && typeof health.perfCacheStats.hits === 'number');
  assert.ok(health.gatewayUsage && typeof health.gatewayUsage.gatewayMode === 'string');
  assert.ok(health.providerReadiness?.summary && health.providerReadiness.summary.total > 0);
});

test('F8. Targeted V5 section refinement (v5DevilsAdvocate, v5MandateAlignment, v5ResearchDepth)', async () => {
  assert.ok(generatedPetThesisId, 'Generated pet thesis ID must exist from F3');

  // Read-only ask mode works on Toys Reference Case
  const refAsk = await refineThesisSection(sharedPrincipal, TOYS_REFERENCE_CASE_ID, {
    section: 'v5DevilsAdvocate',
    mode: 'ask',
    question: "What are the top Devil's Advocate disconfirmation triggers?",
    disableLiveLlm: true,
  });
  assert.equal(refAsk.mode, 'ask');
  assert.equal(refAsk.section, 'v5DevilsAdvocate');
  assert.ok(refAsk.answer.answer.length > 30);

  // Reference case strictly blocks regenerate
  await assert.rejects(
    () =>
      refineThesisSection(sharedPrincipal, TOYS_REFERENCE_CASE_ID, {
        section: 'v5DevilsAdvocate',
        mode: 'regenerate',
        refinementInstruction: 'Attempt mutation on read-only reference',
        disableLiveLlm: true,
      }),
    /READ_ONLY_REFERENCE/
  );

  // 1. Targeted regenerate on v5DevilsAdvocate
  const r1 = await refineThesisSection(sharedPrincipal, generatedPetThesisId, {
    section: 'v5DevilsAdvocate',
    mode: 'regenerate',
    refinementInstruction: 'Focus bear case on quick-commerce discount erosion.',
    disableLiveLlm: true,
  });
  assert.equal(r1.mode, 'regenerate');
  assert.equal(r1.section, 'v5DevilsAdvocate');
  assert.equal(r1.thesis?.version, 2);
  assert.equal(r1.thesis?.v5DevilsAdvocate?.sevenPointChallenge.length, 7);
  assert.ok(r1.answer.citedEvidenceIds.length >= 1);
  const marketSizingAfterR1 = JSON.stringify(r1.thesis?.marketSizing);

  // 2. Targeted regenerate on v5MandateAlignment
  const r2 = await refineThesisSection(sharedPrincipal, generatedPetThesisId, {
    section: 'v5MandateAlignment',
    mode: 'regenerate',
    refinementInstruction: 'Highlight entry valuation discipline for Seed cheque sizing.',
    disableLiveLlm: true,
  });
  assert.equal(r2.mode, 'regenerate');
  assert.equal(r2.section, 'v5MandateAlignment');
  assert.equal(r2.thesis?.version, 3);
  assert.equal(r2.thesis?.v5MandateAlignment?.dimensionChecks.length, 6);
  assert.equal(JSON.stringify(r2.thesis?.marketSizing), marketSizingAfterR1);

  // 3. Targeted regenerate on v5ResearchDepth
  const r3 = await refineThesisSection(sharedPrincipal, generatedPetThesisId, {
    section: 'v5ResearchDepth',
    mode: 'regenerate',
    refinementInstruction: 'Deepen value-chain margin capture between co-manufacturers and owned brands.',
    disableLiveLlm: true,
  });
  assert.equal(r3.mode, 'regenerate');
  assert.equal(r3.section, 'v5ResearchDepth');
  assert.equal(r3.thesis?.version, 4);
  assert.ok((r3.thesis?.v5ResearchDepth?.valueChainLayers.length ?? 0) >= 3);
  assert.ok((r3.thesis?.v5ResearchDepth?.nonObviousInsights.length ?? 0) >= 4);
  assert.ok(
    r3.thesis?.v5ResearchDepth?.nonObviousInsights.some((n) => n.id === 'noi_partner'),
    'Partner refinement insight should be embedded in regenerated v5ResearchDepth'
  );
  assert.equal(JSON.stringify(r3.thesis?.marketSizing), marketSizingAfterR1);
  assert.equal(r3.thesis?.sectionRefinementLog?.length, 3);
});
