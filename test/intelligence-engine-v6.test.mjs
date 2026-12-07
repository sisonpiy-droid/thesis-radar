import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyIndustryVerticalV4, scoreAndFilterSourcesV5 } from '../src/lib/radar/sourceRouterV4';
import { buildDynamicResearchPlan } from '../src/lib/radar/researchEngineV4';
import { buildSauceFundDnaMandate } from '../src/lib/radar/sauce/lens';
import { evaluateMandateAlignmentV5 } from '../src/lib/radar/mandateAlignmentV5';
import { evaluateCompanyUniverseV4 } from '../src/lib/radar/evidenceScoringV4';
import { createDefaultRubric } from '../src/lib/radar/rubricStudio';
import { evaluateResearchQualityGateV5 } from '../src/lib/radar/researchQualityGateV5';
import { buildResearchDepthBriefV5 } from '../src/lib/radar/researchDepthV5';
import { getToysReferenceCase } from '../src/lib/radar/toysReferenceCase';
import { extractVerbatimStartupMentionsFromText } from '../src/lib/radar/startupDiscoveryV4';

test('I1: Plural consumer industries classify accurately as consumer_cpg with FSSAI/India CPG profile', () => {
  const cases = [
    'Clean-Label Functional Beverages',
    'Healthy Indian Snacks',
    'Natural Cosmetics & Haircare',
    'Developmental Kids Toys',
    'Electrolytes & Daily Hydration Drinks',
  ];
  for (const industry of cases) {
    assert.equal(classifyIndustryVerticalV4(industry), 'consumer_cpg', `Expected consumer_cpg for "${industry}"`);
  }

  const plan = buildDynamicResearchPlan({
    industry: 'Clean-Label Functional Beverages',
    geography: 'India',
    researchMode: 'quick_scan',
  });
  assert.equal(plan.vertical, 'consumer_cpg');
  assert.ok(
    plan.regulatoryMap.governingBodies.some((b) => /FSSAI/i.test(b)),
    'Expected FSSAI in India beverage regulatory map'
  );
  assert.ok(
    !plan.regulatoryMap.governingBodies.some((b) => /as applicable/i.test(b)),
    'Must not fall back to generic regulatory placeholder'
  );
});

test('I2: Source verification filters stale off-topic papers and ranks fresh India sources above US SEC comparators', () => {
  const { rankedItems, filteredOffTopicCount } = scoreAndFilterSourcesV5(
    [
      {
        id: 'stale_insects',
        category: 'academic_research',
        adapterKey: 'openalex_academic',
        title: 'Edible insects: future prospects for food and feed security',
        url: 'https://example.org/insects',
        publisher: 'Wageningen University',
        publishedDate: '2013-01-01',
        retrievedAt: '2026-12-07T00:00:00Z',
        excerpt: 'Insects for diets and food security.',
        epistemicClass: 'primary_source_statement',
        verificationStatus: 'unverified_extracted',
        reliabilityScore: 88,
        contentHash: 'h1',
      },
      {
        id: 'us_sec',
        category: 'regulatory_filings',
        adapterKey: 'sec_edgar_filings',
        title: 'Little West Holdings Inc. — SEC Form S-1/A (2026-03-19)',
        url: 'https://www.sec.gov/Archives/edgar/data/1/1/',
        publisher: 'U.S. Securities and Exchange Commission (EDGAR)',
        publishedDate: '2026-03-19',
        retrievedAt: '2026-12-07T00:00:00Z',
        excerpt: 'Statutory SEC Form S-1/A filing for Clean-Label Functional Beverages.',
        epistemicClass: 'independently_verified_fact',
        verificationStatus: 'independently_verified',
        reliabilityScore: 95,
        contentHash: 'h2',
      },
      {
        id: 'india_fresh',
        category: 'news_trade_press',
        adapterKey: 'tavily_search',
        title: 'India functional beverages market surges on Blinkit and Zepto clean-label demand',
        url: 'https://example.in/functional-beverages-india',
        publisher: 'ET Retail India',
        publishedDate: '2026-11-18',
        retrievedAt: '2026-12-07T00:00:00Z',
        excerpt: 'Indian functional beverages and clean-label drinks see rapid repeat adoption across Tier-1 metros under FSSAI.',
        epistemicClass: 'secondary_estimate',
        verificationStatus: 'unverified_extracted',
        reliabilityScore: 76,
        contentHash: 'h3',
      },
    ],
    {
      industry: 'Clean-Label Functional Beverages',
      geography: 'India',
      vertical: 'consumer_cpg',
      referenceYear: 2026,
    }
  );

  assert.ok(filteredOffTopicCount >= 1, 'Off-topic 2013 Edible Insects paper must be filtered out');
  assert.ok(!rankedItems.some((i) => i.id === 'stale_insects'), 'Stale off-topic paper must not survive ranking');
  assert.equal(rankedItems[0].id, 'india_fresh', 'Fresh India on-topic source must outrank US SEC comparator on an India thesis');
  const secItem = rankedItems.find((i) => i.id === 'us_sec');
  assert.equal(secItem?.metadata?.claimRelationship, 'global_comparator');
});

test('I3: Startup mention hygiene excludes publishers like Indianstartupnews & strips page-title prefixes', () => {
  const sampleText =
    'Indianstartupnews reported that About Herbea launched functional botanical drinks, while TeaFit raised seed capital in Bengaluru to scale unsweetened ready-to-drink teas.';
  const mentions = extractVerbatimStartupMentionsFromText(sampleText, 'Clean-Label Functional Beverages');
  assert.ok(
    !mentions.some((m) => /indianstartupnews/i.test(m)),
    `Publisher Indianstartupnews must be excluded; got ${JSON.stringify(mentions)}`
  );
  assert.ok(
    !mentions.some((m) => /^about\s+/i.test(m)),
    `Page-title prefix "About " must be stripped; got ${JSON.stringify(mentions)}`
  );
  assert.ok(mentions.some((m) => /TeaFit/i.test(m)), 'Real startup TeaFit should still be extracted');
});

test('I4: Same industry produces divergent investment verdicts under Sauce.vc vs a US B2B SaaS fund', () => {
  const sauceMandate = buildSauceFundDnaMandate();
  const b2bSaasMandate = buildSauceFundDnaMandate({
    fundName: 'Northstar Enterprise SaaS Fund',
    currency: 'USD',
    unitLabel: 'M',
    strategyType: 'early_stage_vc',
    geographyFocus: ['United States'],
    sectorMandates: ['Enterprise Software', 'B2B SaaS', 'Developer Tools', 'AI Infrastructure'],
    businessModelPreferences: ['b2b_saas'],
    grossMarginFloorPct: 75,
  });
  b2bSaasMandate.name = 'Northstar US Enterprise SaaS Fund';
  b2bSaasMandate.philosophy = 'US enterprise B2B SaaS and developer infrastructure only; exclude consumer CPG and physical D2C brands.';
  b2bSaasMandate.exclusions = [
    {
      id: 'excl_cpg',
      label: 'Exclude consumer CPG / physical food & beverage D2C brands',
      ruleType: 'exclusion',
      expression: 'exclude consumer beverage food CPG',
      rationale: 'Software-only fund.',
    },
  ];

  const sauceEval = evaluateMandateAlignmentV5({
    industry: 'Clean-Label Functional Beverages',
    geography: 'India',
    vertical: 'consumer_cpg',
    archetype: 'consumer_repeat_cpg',
    fundParameters: {
      fundName: 'Sauce.vc',
      currency: 'INR_CR',
      currencySymbol: '₹',
      unitLabel: 'cr',
      checkSize: 5,
      entryPostMoney: 60,
      fundSize: 300,
      targetRevenueScale: 500,
      horizonYears: 8,
      stageFocus: 'Pre-Seed / Seed',
      geographyFocus: 'India',
    },
    fundDnaMandate: sauceMandate,
  });

  const saasEval = evaluateMandateAlignmentV5({
    industry: 'Clean-Label Functional Beverages',
    geography: 'India',
    vertical: 'consumer_cpg',
    archetype: 'consumer_repeat_cpg',
    fundParameters: {
      fundName: 'Northstar Enterprise SaaS Fund',
      currency: 'USD_M',
      currencySymbol: '$',
      unitLabel: 'M',
      checkSize: 3,
      entryPostMoney: 25,
      fundSize: 200,
      targetRevenueScale: 100,
      horizonYears: 8,
      stageFocus: 'Seed',
      geographyFocus: 'United States',
    },
    fundDnaMandate: b2bSaasMandate,
  });

  assert.ok(
    sauceEval.overallFitScore >= 75 && !sauceEval.excludedByMandate,
    `Expected strong Sauce fit for India functional beverages, got ${sauceEval.overallFitScore} (${sauceEval.alignmentVerdict})`
  );
  assert.ok(
    saasEval.excludedByMandate || saasEval.overallFitScore < sauceEval.overallFitScore - 25,
    `Expected divergent low/outside-mandate score for US B2B SaaS fund; got ${saasEval.overallFitScore} vs Sauce ${sauceEval.overallFitScore}`
  );
});

test('I5: Explainable scoring outputs thesisAlignmentScore, whyItMatched, whyItDidNotMatch, signals & missingInformation', () => {
  const sauceMandate = buildSauceFundDnaMandate();
  const rubric = createDefaultRubric('rub_test', 'Sauce Consumer Rubric');
  const report = evaluateCompanyUniverseV4({
    rubric,
    fundDna: sauceMandate,
    subjects: [
      {
        id: 'co_match',
        companyName: 'TeaFit India',
        sector: 'Clean-Label Functional Beverages',
        subCategory: 'Unsweetened RTD functional tea & hydration',
        stage: 'Seed',
        geography: 'India',
        businessSummary: 'Clean-label functional tea beverages distributed on Blinkit and Zepto across India.',
        verifiedAttributes: {
          ownsBrandOrIp: true,
          grossMarginPct: 62,
          entryPostMoney: 55,
        },
        evidencePackets: [
          {
            criterionKey: 'RQ',
            evidenceId: 'ev_1',
            epistemicClass: 'independently_verified_fact',
            summary: 'Audited net revenue growth across metro quick commerce.',
            assessedRating: 4,
          },
          {
            criterionKey: 'UE',
            evidenceId: 'ev_2',
            epistemicClass: 'company_reported_information',
            summary: '62% brand gross margin verified on SKU invoice sample.',
            assessedRating: 4,
          },
          {
            criterionKey: 'MO',
            evidenceId: 'ev_3',
            epistemicClass: 'primary_source_statement',
            summary: 'Strong urban clean-label hydration demand.',
            assessedRating: 4,
          },
        ],
      },
      {
        id: 'co_reject',
        companyName: 'Commodity Trading Co',
        sector: 'Clean-Label Functional Beverages',
        stage: 'Seed',
        geography: 'India',
        businessSummary: 'Unbranded wholesale trading of bulk tea dust.',
        verifiedAttributes: {
          ownsBrandOrIp: false,
          grossMarginPct: 22,
          entryPostMoney: 160,
        },
        evidencePackets: [
          {
            criterionKey: 'UE',
            evidenceId: 'ev_4',
            epistemicClass: 'independently_verified_fact',
            summary: '22% gross margin below 50% brand floor.',
            assessedRating: 1,
          },
        ],
      },
    ],
  });

  const matched = report.rankedCompanies.find((s) => s.companyId === 'co_match');
  const rejected = report.rankedCompanies.find((s) => s.companyId === 'co_reject');
  assert.ok(matched?.decisionRationaleV5);
  assert.ok((matched.decisionRationaleV5.thesisAlignmentScore ?? 0) >= 60);
  assert.ok((matched.decisionRationaleV5.whyItMatched?.length ?? 0) >= 1);
  assert.ok((matched.decisionRationaleV5.positiveSignals?.length ?? 0) >= 1);
  assert.ok((matched.decisionRationaleV5.missingInformation?.length ?? 0) >= 1);
  assert.ok(matched.decisionRationaleV5.confidenceLevel);

  assert.equal(rejected?.decisionRationaleV5?.disposition, 'rejected');
  assert.ok((rejected?.decisionRationaleV5?.whyItDidNotMatch?.length ?? 0) >= 1);
  assert.ok((rejected?.decisionRationaleV5?.negativeSignals?.length ?? 0) >= 1);
});

test('I6: Chief Investment Research Reviewer flags weak/polluted theses and passes strong reference research', () => {
  const refCase = getToysReferenceCase();
  const refAudit = evaluateResearchQualityGateV5(refCase, 2026);
  assert.equal(refAudit.checks.length, 8);
  assert.ok(refAudit.overallQualityScore >= 70, `Expected strong QA score on reference case, got ${refAudit.overallQualityScore}`);
  assert.equal(refAudit.suspectedEntityIssuesCount, 0);

  // Synthetic weak thesis reproducing the exact defects found in live audit
  const weakAudit = evaluateResearchQualityGateV5(
    {
      industry: 'Clean-Label Functional Beverages',
      subSector: 'Functional Beverages',
      geography: 'India',
      businessModelArchetype: 'consumer_repeat_cpg',
      investabilityVerdict: 'investable_high_conviction',
      evidenceRegister: [
        {
          id: 'e1',
          claim: 'Edible insects book from 2013',
          tag: 'V',
          source: 'Wageningen',
          period: '2013-01-01',
        },
        {
          id: 'e2',
          claim: 'Little West Holdings SEC Form S-1/A',
          tag: 'V',
          source: 'U.S. Securities and Exchange Commission (EDGAR)',
          period: '2026-03-19',
        },
      ],
      companies: [
        { companyName: 'Indianstartupnews', geography: 'India', stage: 'Unknown' },
        { companyName: 'About Herbea', geography: 'India', stage: 'Seed' },
        { companyName: 'Herbea', geography: 'India', stage: 'Seed' },
        { companyName: 'myherbea', geography: 'India', stage: 'Seed' },
      ],
      executiveSummary: refCase.executiveSummary,
      v4ResearchPlan: { ...refCase.v4ResearchPlan, vertical: 'general_venture' },
      v5ResearchDepth: {
        ...refCase.v5ResearchDepth,
        vertical: 'general_venture',
        valueChainLayers: [],
        thirtySecondBrief: {
          ...refCase.v5ResearchDepth.thirtySecondBrief,
          oneSentenceHypothesis: 'subsidizing commoditized commoditized reselling',
        },
      },
      v5DevilsAdvocate: { ...refCase.v5DevilsAdvocate, overallSkepticismScore: 85, fatalFlawsCount: 3 },
      v5MandateAlignment: { ...refCase.v5MandateAlignment, overallFitScore: 40 },
    },
    2026
  );

  assert.equal(weakAudit.readinessStatus, 'weak_research_flagged');
  assert.ok(weakAudit.overallQualityScore < 55, `Expected low QA score on weak thesis, got ${weakAudit.overallQualityScore}`);
  assert.ok(weakAudit.suspectedEntityIssuesCount >= 3, 'Must detect publisher leak, page-title prefix, and duplicate brand aliases');
  assert.ok(weakAudit.flaggedWeaknesses.length >= 3);
});

test('I7: Research Depth oneSentenceHypothesis never emits duplicate "commoditized commoditized"', () => {
  const refCase = getToysReferenceCase();
  const brief = buildResearchDepthBriefV5({
    industry: 'Clean-Label Functional Beverages',
    subSector: 'Functional Hydration',
    geography: 'India',
    vertical: 'general_venture',
    archetype: 'consumer_repeat_cpg',
    fundParameters: refCase.rubric.fundParameters,
    evidenceRegister: refCase.evidenceRegister,
    marketSizing: refCase.marketSizing,
    unitEconomics: refCase.unitEconomics,
    ventureReturns: refCase.ventureReturns,
  });
  assert.ok(
    !/\bcommoditized\s+commoditized\b/i.test(brief.thirtySecondBrief.oneSentenceHypothesis),
    `Duplicate wording detected: ${brief.thirtySecondBrief.oneSentenceHypothesis}`
  );
});
