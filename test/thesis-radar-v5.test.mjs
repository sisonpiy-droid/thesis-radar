// ThesisRadar V5 — Flagship Institutional VC Backend Verification Suite
// End-to-end verification of:
//   1. Real-Time Streaming 7-Agent NDJSON Research Endpoint (POST /api/theses/stream)
//      + 16-Dimension Industry-Adaptive Depth (Safe Bucket, Regulatory, Value Chain, Go/No-Go)
//      + Zero Toy Leakage & Zero Hardcoded Factual Defaults
//   2. Section-Level Grounded Follow-Up Q&A & Targeted Section Regeneration
//      (POST /api/theses/[id]/refine): inline [EV-xx] citations on Toys Reference & org thesis,
//      single-section deterministic regeneration with version+1 & untouched section preservation,
//      409 READ_ONLY_REFERENCE, 403 viewer RBAC, 400 validation
//   3. Side-by-Side Institutional Thesis Comparison Engine (POST /api/theses/compare)
//      + Client-safe pure TypeScript check (zero node:* imports) + Cross-tenant isolation
//   4. Honest V4 Schema Telemetry (/api/health -> 0003_ascension_v4_intelligence + V5 capabilities)
//   5. Automated Confidentiality & Google-Only OpenRouter Compliance Audit across src/

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-radar-v5-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
process.env.AUTH_SECRET = 'v5-flagship-verification-secret-2026';
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.TAVILY_API_KEY;
delete process.env.EXA_API_KEY;
delete process.env.FIRECRAWL_API_KEY;

const {
  registerUserAndOrg,
  inviteOrgMember,
  loginWithPassword,
  getSessionCookieName,
} = await import('../src/lib/platform/auth.ts');
const { getActiveSchemaVersion, getDatabaseStatus } = await import('../src/lib/platform/db.ts');
const { TOYS_REFERENCE_CASE_ID } = await import('../src/lib/radar/toysReferenceCase.ts');
const { REFINABLE_SECTIONS } = await import('../src/lib/radar/thesisRefiner.ts');
const { compareTheses } = await import('../src/lib/radar/thesisCompare.ts');
const { THESIS_PIPELINE_STEPS } = await import('../src/lib/radar/thesisGenerator.ts');

// Route handlers
const { POST: streamPost } = await import('../src/app/api/theses/stream/route.ts');
const { GET: thesisGet } = await import('../src/app/api/theses/[id]/route.ts');
const { POST: refinePost } = await import('../src/app/api/theses/[id]/refine/route.ts');
const { POST: comparePost } = await import('../src/app/api/theses/compare/route.ts');
const { GET: healthGet } = await import('../src/app/api/health/route.ts');

test.after(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows node:sqlite may hold WAL lock until process exit
  }
});

function makeJsonReq(url, method, body, cookieHeader) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (cookieHeader) headers.set('cookie', cookieHeader); headers.set('sec-fetch-site', 'same-origin');
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|mjs|json)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

// Shared fixtures populated across sequential tests
let orgACookie = '';
let orgAViewerCookie = '';
let orgBCookie = '';
let petThesisId = '';
let petThesisSnapshot = null;

test('V5-1. Streaming 7-Agent NDJSON Research Endpoint (/api/theses/stream) + 16-Dimension Depth & Zero Toy Leakage', async () => {
  const orgA = await registerUserAndOrg({
    email: 'partner.a@v5-flagship.vc',
    password: 'StrongPassword#2026',
    displayName: 'Org A Partner',
    orgName: 'Org A Venture Fund',
  });
  orgACookie = `${getSessionCookieName()}=${orgA.signedToken}`;

  const viewerA = await inviteOrgMember(orgA.principal, {
    email: 'viewer.a@v5-flagship.vc',
    temporaryPassword: 'ViewerPassword#2026',
    displayName: 'Org A Viewer',
    role: 'viewer',
  });
  const viewerLogin = await loginWithPassword({
    email: viewerA.email,
    password: 'ViewerPassword#2026',
  });
  orgAViewerCookie = `${getSessionCookieName()}=${viewerLogin.signedToken}`;

  const orgB = await registerUserAndOrg({
    email: 'partner.b@v5-isolated.vc',
    password: 'StrongPassword#2026',
    displayName: 'Org B Partner',
    orgName: 'Org B Separate Fund',
  });
  orgBCookie = `${getSessionCookieName()}=${orgB.signedToken}`;

  // RBAC: Viewer cannot trigger streaming generation (403)
  const viewerForbiddenRes = await streamPost(
    makeJsonReq(
      'http://localhost/api/theses/stream',
      'POST',
      { industry: 'Indian Preventive Pet Nutrition', enableLivePublicDiscovery: false, disableLiveLlm: true },
      orgAViewerCookie
    )
  );
  assert.equal(viewerForbiddenRes.status, 403);

  // Validation: Empty industry returns 400
  const badIndustryRes = await streamPost(
    makeJsonReq('http://localhost/api/theses/stream', 'POST', { industry: '   ' }, orgACookie)
  );
  assert.equal(badIndustryRes.status, 400);

  // Real 7-Agent Streaming NDJSON Run for "Indian Preventive Pet Nutrition"
  const streamRes = await streamPost(
    makeJsonReq(
      'http://localhost/api/theses/stream',
      'POST',
      {
        industry: 'Indian Preventive Pet Nutrition',
        subSector: 'Vet-formulated fresh meals, gut-health supplements & preventive dog/cat diets',
        geography: 'India (Metro & Tier-1)',
        currency: 'INR_CR',
        researchMode: 'deep_research',
        enableLivePublicDiscovery: false,
        disableLiveLlm: true,
        seedCompaniesJson: [
          {
            companyName: 'Supertails',
            subCategory: 'Preventive Pet Nutrition & Vet Telehealth',
            stage: 'Series A',
            revenueSummary: 'High-repeat consumables paired with vet clinic & pharmacy wedge',
            websiteUrl: 'https://supertails.com',
          },
          {
            companyName: 'Heads Up For Tails',
            subCategory: 'Omnichannel Pet Nutrition & Retail',
            stage: 'Series A+',
            revenueSummary: 'Omnichannel pet care brand expanding private-label nutrition SKUs',
            websiteUrl: 'https://headsupfortails.com',
          },
          {
            companyName: 'FreshWoof',
            subCategory: 'Fresh Dehydrated Preventive Dog Food',
            stage: 'Seed',
            revenueSummary: 'Early-stage vet-formulated dehydrated preventive meals (sparse public filings)',
          },
          {
            companyName: 'BarkBox India Watchlist Co',
            subCategory: 'Subscription Pet Treats & Supplements',
            stage: 'Pre-Seed',
            revenueSummary: 'Early subscription treats testing metro repeat cadence',
          },
        ],
        seed: 20261204,
      },
      orgACookie
    )
  );

  assert.equal(streamRes.status, 200);
  const contentType = streamRes.headers.get('content-type') || '';
  const cacheControl = streamRes.headers.get('cache-control') || '';
  assert.ok(contentType.includes('application/x-ndjson'), `Expected NDJSON Content-Type, got: ${contentType}`);
  assert.ok(cacheControl.includes('no-cache'), `Expected no-cache Cache-Control, got: ${cacheControl}`);

  const rawNdjson = await streamRes.text();
  const lines = rawNdjson
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const events = lines.map((l) => JSON.parse(l));

  // Must emit: 1 start + 7 step_started + 7 step_completed + 1 complete = 16 events
  assert.equal(events.length, 16, `Expected 16 ordered NDJSON events, got ${events.length}`);
  assert.equal(events[0].type, 'start');
  assert.equal(events[0].totalSteps, 7);
  assert.equal(events[0].industry, 'Indian Preventive Pet Nutrition');
  assert.equal(events[0].steps.length, 7);
  assert.ok(events[0].runId);

  const expectedLabels = [
    '1. Research Planner',
    '2. Multi-Source Harvester',
    '3. Startup Discovery',
    '4. Deterministic Financial Compiler',
    '5. Evidence Scoring & Robustness',
    '6. Independent Thesis Critic',
    '7. IC Thesis Synthesis',
  ];
  assert.equal(THESIS_PIPELINE_STEPS.length, 7);

  for (let i = 0; i < 7; i++) {
    const started = events[1 + i * 2];
    const completed = events[2 + i * 2];
    assert.equal(started.type, 'step_started', `Event at step ${i} should be step_started`);
    assert.equal(started.stepIndex, i);
    assert.equal(started.label, expectedLabels[i]);
    assert.ok(started.detail && started.detail.length > 10);

    assert.equal(completed.type, 'step_completed', `Event at step ${i} should be step_completed`);
    assert.equal(completed.stepIndex, i);
    assert.equal(completed.stepId, started.stepId);
    assert.equal(completed.label, expectedLabels[i]);
    assert.equal(completed.status, 'completed');
    assert.ok(completed.summary && completed.summary.length > 10);
    assert.equal(typeof completed.metrics, 'object');
  }

  const finalEvent = events[events.length - 1];
  assert.equal(finalEvent.type, 'complete');
  assert.equal(finalEvent.runState, 'completed');
  assert.equal(finalEvent.runId, events[0].runId);
  assert.ok(finalEvent.thesis && finalEvent.thesis.id);

  const thesis = finalEvent.thesis;
  petThesisId = thesis.id;
  petThesisSnapshot = thesis;

  // Verify zero toy leakage across the entire generated thesis
  const serialized = JSON.stringify({
    title: thesis.title,
    exec: thesis.executiveSummary,
    framework: thesis.sectorFramework,
    companies: thesis.companies,
    safeBucket: thesis.rankingAnalysis.safeBucket,
    valueChain: thesis.centralThesis.valueAccrualTable,
    regulatory: thesis.defensibility,
  });
  assert.ok(!/\bPLAY\b/.test(thesis.sectorFramework.frameworkName), 'Toy PLAY framework leaked');
  assert.ok(
    !/Smartivity|Skillmatics|Panda's Box|Imagimake/i.test(serialized),
    'Toy company names leaked into Indian Preventive Pet Nutrition thesis!'
  );

  // Verify 16-Dimension Institutional Depth (Safe Bucket, Regulatory, Value Chain, Go/No-Go)
  assert.ok(
    thesis.rankingAnalysis.safeBucket.length >= 2,
    `Expected Safe-Bucket borderline eliminations with re-entry triggers for 4 screened companies, got ${thesis.rankingAnalysis.safeBucket.length}`
  );
  for (const sb of thesis.rankingAnalysis.safeBucket) {
    assert.ok(sb.companyName && sb.cutAt && sb.bringBackTrigger.length > 15);
  }
  assert.ok(
    /FSSAI|BIS|DAHD|Pet Food/i.test(`${thesis.defensibility.regulatoryTitle} ${thesis.defensibility.regulatoryAnalysis}`),
    'Expected pet-nutrition Regulatory & Compliance Environment details'
  );
  assert.ok(
    thesis.centralThesis.valueAccrualTable.length >= 3,
    'Expected multi-layer Value Chain Profit-Pool breakdown'
  );
  assert.ok(
    thesis.sectorFramework.gates.some((g) => g.code === 'GO-REG') &&
      thesis.sectorFramework.gates.some((g) => g.code === 'GO-VAL'),
    'Expected explicit Go / No-Go Investment Gates (GO-REG & GO-VAL)'
  );
  assert.ok(
    thesis.centralThesis.falsificationConditions.length >= 4,
    'Expected explicit measurable Kill Conditions'
  );
  // Zero hardcoded factual defaults: market sizing & UE remain explicitly unknown until supplied
  assert.equal(thesis.marketSizing.input.baseMarketRetailValue, 0);
  assert.equal(thesis.unitEconomics.input.netOrderValue, 0);
  assert.ok(thesis.v4CompiledModel.unknownVariables.length >= 8);

  // Verify durable persistence via GET /api/theses/[id]
  const reloadedRes = await thesisGet(
    makeJsonReq(`http://localhost/api/theses/${petThesisId}`, 'GET', undefined, orgACookie),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(reloadedRes.status, 200);
  const reloadedJson = await reloadedRes.json();
  assert.equal(reloadedJson.thesis.id, petThesisId);
  assert.equal(reloadedJson.thesis.industry, 'Indian Preventive Pet Nutrition');
});

test('V5-2. Section-Level Follow-Up Q&A & Targeted Section Regeneration (/api/theses/[id]/refine)', async () => {
  assert.equal(REFINABLE_SECTIONS.length, 9);
  assert.ok(petThesisId, 'Requires thesis generated in V5-1');

  // 1. Grounded Follow-Up Q&A on read-only Toys Reference Case (even by Viewer!)
  const refQaRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${TOYS_REFERENCE_CASE_ID}/refine`,
      'POST',
      {
        mode: 'ask',
        section: 'value_chain_and_distribution',
        question: 'What do quick commerce commissions and ad wallets cost before COGS in Indian toys?',
        disableLiveLlm: true,
      },
      orgAViewerCookie
    ),
    { params: Promise.resolve({ id: TOYS_REFERENCE_CASE_ID }) }
  );
  assert.equal(refQaRes.status, 200);
  const refQa = await refQaRes.json();
  assert.equal(refQa.mode, 'ask');
  assert.equal(refQa.section, 'value_chain_and_distribution');
  assert.equal(refQa.answer.grounded, true);
  assert.ok(refQa.answer.citedEvidenceIds.length >= 1, 'Expected citedEvidenceIds on Toys Reference Q&A');
  assert.ok(
    /\[EV-\d+\]/.test(refQa.answer.answer),
    `Expected inline [EV-xx] citation in Toys Reference Q&A answer: ${refQa.answer.answer}`
  );
  assert.ok(refQa.answer.epistemicBasis.length >= 1);
  assert.ok(refQa.answer.relevantMetrics.length >= 4);
  assert.ok(refQa.answer.suggestedAssumptionsToTest.length >= 1);
  assert.ok(refQa.answer.modelUsed);

  // 2. Grounded Follow-Up Q&A on generated Indian Preventive Pet Nutrition org thesis
  const orgQaRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${petThesisId}/refine`,
      'POST',
      {
        mode: 'ask',
        section: 'unit_economics',
        question: 'What unit economics inputs are known vs unknown for Indian Preventive Pet Nutrition?',
        disableLiveLlm: true,
      },
      orgACookie
    ),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(orgQaRes.status, 200);
  const orgQa = await orgQaRes.json();
  assert.equal(orgQa.mode, 'ask');
  assert.equal(orgQa.answer.grounded, true);
  assert.ok(orgQa.answer.citedEvidenceIds.length >= 1);
  assert.ok(
    /\[EV-[A-Z0-9-]+\]/.test(orgQa.answer.answer),
    `Expected inline [EV-...] citation in org thesis Q&A: ${orgQa.answer.answer}`
  );
  // Unknown financial metrics must stay explicitly 'unknown' (zero fabrication)
  const cmMetric = orgQa.answer.relevantMetrics.find((m) => /Contribution/i.test(m.label));
  assert.equal(cmMetric?.value, 'unknown');
  assert.equal(cmMetric?.epistemicTag, 'U');

  // 3. Reject mutation on immutable Toys Reference Case with HTTP 409 READ_ONLY_REFERENCE
  const refMutateRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${TOYS_REFERENCE_CASE_ID}/refine`,
      'POST',
      {
        mode: 'regenerate',
        section: 'unit_economics',
        unitEconomicsInput: { netOrderValue: 1200 },
        disableLiveLlm: true,
      },
      orgACookie
    ),
    { params: Promise.resolve({ id: TOYS_REFERENCE_CASE_ID }) }
  );
  assert.equal(refMutateRes.status, 409);
  const refMutateErr = await refMutateRes.json();
  assert.ok(refMutateErr.error.includes('READ_ONLY_REFERENCE'));

  // 4. Reject mutation by Viewer with HTTP 403
  const viewerMutateRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${petThesisId}/refine`,
      'POST',
      {
        mode: 'regenerate',
        section: 'unit_economics',
        unitEconomicsInput: { netOrderValue: 1800 },
      },
      orgAViewerCookie
    ),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(viewerMutateRes.status, 403);

  // 5. Reject invalid section name with HTTP 400
  const invalidSecRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${petThesisId}/refine`,
      'POST',
      { mode: 'ask', section: 'nonexistent_section', question: 'Test?' },
      orgACookie
    ),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(invalidSecRes.status, 400);

  // 6. Targeted Regeneration of ONLY `unit_economics` (version 1 -> 2, untouched sections intact)
  const priorMarketComparator = petThesisSnapshot.marketSizing.input.comparatorNote;
  const priorDistributionConclusion = petThesisSnapshot.distribution.channelConclusion;
  const priorDefensibilityHeadline = petThesisSnapshot.defensibility.headline;

  const regenUeRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${petThesisId}/refine`,
      'POST',
      {
        mode: 'regenerate',
        section: 'unit_economics',
        assumptionPatch: {
          unitEconomicsInput: {
            netOrderValue: 1800,
            grossMarginPct: 60,
            paymentFeePct: 2,
            fulfilmentPct: 12,
            returnsRtoPct: 4,
            platformFeePct: 0,
            paidCac: 450,
            organicSharePct: 35,
            ordersPerCustomer12m: 4.5,
          },
          customRefinementNote: 'Calibrated on vet-prescribed subscription bundle assumptions pending cohort audit.',
        },
        disableLiveLlm: true,
      },
      orgACookie
    ),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(regenUeRes.status, 200);
  const regenUe = await regenUeRes.json();
  assert.equal(regenUe.mode, 'regenerate');
  assert.equal(regenUe.section, 'unit_economics');
  assert.equal(regenUe.thesis.version, 2);
  assert.equal(regenUe.thesis.versionHistory.length, 2);
  assert.equal(regenUe.thesis.sectionRefinementLog.length, 1);
  assert.equal(regenUe.thesis.sectionRefinementLog[0].section, 'unit_economics');
  assert.equal(regenUe.thesis.unitEconomics.input.netOrderValue, 1800);
  // Deterministic math: 60% GM - (2 + 12 + 4)% variable = 42% CM -> 1800 * 0.42 = 756/order
  assert.equal(regenUe.thesis.unitEconomics.contributionMarginPct, 42);
  assert.equal(regenUe.thesis.unitEconomics.contributionBeforeMarketing, 756);
  assert.ok(regenUe.thesis.unitEconomics.ltvToPaidCac > 7);
  assert.ok(regenUe.diffSummary.includes('Unit Economics'));
  assert.ok(regenUe.regeneratedSection && regenUe.regeneratedSection.section === 'unit_economics');
  // Untouched sections MUST remain intact!
  assert.equal(regenUe.thesis.marketSizing.input.comparatorNote, priorMarketComparator);
  assert.equal(regenUe.thesis.distribution.channelConclusion, priorDistributionConclusion);
  assert.equal(regenUe.thesis.defensibility.headline, priorDefensibilityHeadline);

  // 7. Targeted Regeneration of ONLY `exits_and_returns` (version 2 -> 3, higher MOIC at lower entry valuation)
  const priorMoic = regenUe.thesis.ventureReturns.expectedMoic;
  const regenExitRes = await refinePost(
    makeJsonReq(
      `http://localhost/api/theses/${petThesisId}/refine`,
      'POST',
      {
        mode: 'regenerate',
        section: 'exits_and_returns',
        assumptionPatch: {
          ventureReturnsInput: {
            entryPostMoney: 35,
          },
          customRefinementNote: 'Discipline check: enforce ₹35 cr seed post-money entry cap.',
        },
        disableLiveLlm: true,
      },
      orgACookie
    ),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(regenExitRes.status, 200);
  const regenExit = await regenExitRes.json();
  assert.equal(regenExit.thesis.version, 3);
  assert.equal(regenExit.thesis.versionHistory.length, 3);
  assert.equal(regenExit.thesis.sectionRefinementLog.length, 2);
  assert.equal(regenExit.thesis.sectionRefinementLog[1].section, 'exits_and_returns');
  assert.ok(
    regenExit.thesis.ventureReturns.expectedMoic > priorMoic,
    `Expected MOIC to increase at lower entry post-money (${priorMoic} -> ${regenExit.thesis.ventureReturns.expectedMoic})`
  );
  // Prior unit_economics values preserved intact!
  assert.equal(regenExit.thesis.unitEconomics.input.netOrderValue, 1800);
  assert.equal(regenExit.thesis.unitEconomics.contributionMarginPct, 42);

  // Verify v3 persisted durably in DB
  const persistedV3Res = await thesisGet(
    makeJsonReq(`http://localhost/api/theses/${petThesisId}`, 'GET', undefined, orgACookie),
    { params: Promise.resolve({ id: petThesisId }) }
  );
  assert.equal(persistedV3Res.status, 200);
  const persistedV3 = (await persistedV3Res.json()).thesis;
  assert.equal(persistedV3.version, 3);
  assert.equal(persistedV3.sectionRefinementLog.length, 2);
});

test('V5-3. Side-by-Side Institutional Thesis Comparison Engine (/api/theses/compare) + Tenant Isolation & Pure TS Check', async () => {
  assert.ok(petThesisId, 'Requires thesis generated in V5-1');

  // Verify thesisCompare.ts is 100% pure deterministic TypeScript (ZERO node:* imports for client safety!)
  const compareSrc = fs.readFileSync(
    path.join(process.cwd(), 'src', 'lib', 'radar', 'thesisCompare.ts'),
    'utf-8'
  );
  assert.ok(!/from\s+['"]node:/.test(compareSrc), 'thesisCompare.ts must NOT import any node:* modules');
  assert.equal(typeof compareTheses, 'function');

  // Compare Org A's "Indian Preventive Pet Nutrition" thesis vs Toys Reference Case
  const cmpRes = await comparePost(
    makeJsonReq(
      'http://localhost/api/theses/compare',
      'POST',
      { thesisIds: [petThesisId, TOYS_REFERENCE_CASE_ID] },
      orgACookie
    )
  );
  assert.equal(cmpRes.status, 200);
  const cmpJson = await cmpRes.json();
  const cmp = cmpJson.comparison;

  assert.equal(cmp.thesisCount, 2);
  assert.equal(cmp.columns.length, 2);
  assert.ok(cmp.matrixRows.length >= 16);

  const petCol = cmp.columns.find((c) => c.thesisId === petThesisId);
  const toysCol = cmp.columns.find((c) => c.thesisId === TOYS_REFERENCE_CASE_ID);
  assert.ok(petCol && toysCol);

  // Verify all required comparison fields exist with deterministic exactness
  assert.equal(petCol.industry, 'Indian Preventive Pet Nutrition');
  assert.equal(petCol.somBaseRevenue, null, 'Unverified market sizing SOM must remain null (unknown)');
  assert.equal(petCol.somBaseRevenueDisplay, 'unknown');
  assert.equal(petCol.contributionMarginPct, 42);
  assert.ok(petCol.ltvToPaidCac > 7);
  assert.equal(petCol.companiesScreened, 4);
  assert.equal(petCol.topRankedCompanies.length, 3);
  assert.ok(petCol.topRankedCompanies[0].uncertaintyBand.includes('–'));
  assert.ok(petCol.fatalKillConditions.length >= 1 && petCol.fatalKillConditions.length <= 3);
  assert.ok(petCol.openVoiGapsCount >= 1);

  assert.equal(toysCol.industry, "Indian Kids' Toys");
  assert.equal(toysCol.somBaseRevenue, 264);
  assert.equal(toysCol.shareSamLikeForLikePct, 37.9);
  assert.equal(toysCol.contributionMarginPct, 38);
  assert.equal(toysCol.expectedMoic, 1.66);
  // 30% write-off (0x) + 15% distressed (<1x) + 20% sustainable small business (~0.56x < 1x) = 65% downside loss probability
  assert.equal(toysCol.downsideLossProbabilityPct, 65);
  assert.equal(toysCol.breakoutProbabilityPct, 3);
  assert.equal(toysCol.companiesScreened, 32);
  assert.equal(toysCol.topRankedCompanies.length, 3);
  assert.equal(toysCol.topRankedCompanies[0].companyName, 'Smartivity');
  assert.ok(toysCol.evidenceCount >= 20);
  assert.ok(toysCol.verifiedOrFilingEvidencePct > 0);
  assert.equal(toysCol.primaryResearchScore, 1);

  // Verify Evidence-Adjusted Capital-Allocation Summary
  const summary = cmp.capitalAllocationSummary;
  assert.ok(
    /decision support/i.test(summary.decisionSupportDisclaimer) &&
      /never.*autonomous.*approval/i.test(summary.decisionSupportDisclaimer),
    'Disclaimer must mark output as analytical decision support and never autonomous approval'
  );
  assert.ok(summary.expectedReturnLeader.thesisId);
  assert.ok(summary.strongestEvidenceLeader.thesisId);
  assert.equal(summary.evidenceAdjustedRanking.length, 2);
  assert.equal(summary.evidenceAdjustedRanking[0].rank, 1);
  assert.equal(summary.evidenceAdjustedRanking[1].rank, 2);
  assert.ok(summary.rankFlippingVoiQuestion.question.length > 15);

  // Strict Cross-Tenant Isolation: Org B MUST NOT be able to compare Org A's private thesis!
  const crossTenantRes = await comparePost(
    makeJsonReq(
      'http://localhost/api/theses/compare',
      'POST',
      { thesisIds: [petThesisId, TOYS_REFERENCE_CASE_ID] },
      orgBCookie
    )
  );
  assert.equal(crossTenantRes.status, 400);
  const crossTenantJson = await crossTenantRes.json();
  assert.equal(crossTenantJson.foundCount, 1);
  assert.deepEqual(crossTenantJson.missingOrUnauthorizedIds, [petThesisId]);

  // Validation: < 2 thesisIds returns 400
  const tooFewRes = await comparePost(
    makeJsonReq('http://localhost/api/theses/compare', 'POST', { thesisIds: [TOYS_REFERENCE_CASE_ID] }, orgACookie)
  );
  assert.equal(tooFewRes.status, 400);
});

test('V5-4. Honest V4 Schema Telemetry (/api/health & db.ts) reports 0003_ascension_v4_intelligence + V5 capabilities', async () => {
  assert.equal(getActiveSchemaVersion(), '0003_ascension_v4_intelligence');
  assert.equal(getDatabaseStatus().schemaVersion, '0003_ascension_v4_intelligence');

  const healthRes = await healthGet();
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.schemaVersion, '0003_ascension_v4_intelligence');
  assert.equal(health.databaseStatus.schemaVersion, '0003_ascension_v4_intelligence');
  assert.ok(health.capabilities.includes('streaming-7-agent-research'));
  assert.ok(health.capabilities.includes('section-level-followup-qa-and-regeneration'));
  assert.ok(health.capabilities.includes('side-by-side-thesis-comparison-matrix'));
});

test('V5-5. Confidentiality & Google-Only OpenRouter Policy Audit across src/', async () => {
  const srcRoot = path.join(process.cwd(), 'src');
  const files = walkFiles(srcRoot);
  assert.ok(files.length > 20);

  // Ensure ZERO private presenter playbook content, confidential speaker scripts, or forbidden strings exist anywhere in src/
  const forbiddenPatterns = [
    /presenter\s+playbook/i,
    /rehearsal\s+script/i,
    /confidential\s+presenter/i,
    /internal\s+speaker\s+notes/i,
    /do\s+not\s+distribute\s+externally/i,
  ];

  const violations = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf-8');
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(content)) {
        violations.push(`${path.relative(process.cwd(), file)} matched ${pattern}`);
      }
    }
  }
  assert.deepEqual(violations, [], `Confidentiality audit found forbidden references: ${violations.join(', ')}`);

  // Verify Google-only OpenRouter compliance in thesisRefiner.ts and openrouter.ts
  const refinerSrc = fs.readFileSync(
    path.join(srcRoot, 'lib', 'radar', 'thesisRefiner.ts'),
    'utf-8'
  );
  assert.ok(refinerSrc.includes('callGoogleViaOpenRouter'));
  assert.ok(!/api\.openai\.com|api\.anthropic\.com/i.test(refinerSrc));

  const openrouterSrc = fs.readFileSync(
    path.join(srcRoot, 'lib', 'platform', 'openrouter.ts'),
    'utf-8'
  );
  assert.ok(openrouterSrc.includes("'google-vertex'"));
  assert.ok(openrouterSrc.includes("'google-ai-studio'"));
  assert.ok(openrouterSrc.includes('allow_fallbacks: false'));
});

test('V5-6. Visitor-Session Tab APIs Work Without Login, Anonymous Mutations Return 401, Authenticated Viewer RBAC Remains Strictly Enforced', async () => {
  const [
    fundDnaRoute,
    profilesRoute,
    assassinateRoute,
    infoValueRoute,
    researchPlanRoute,
    evolutionRoute,
    evidenceGraphRoute,
    sauceRoute,
    trackerRoute,
    providersRoute,
    harvestRoute,
    critiqueRoute,
    overlapRoute,
    feedbackRoute,
    integrationsRoute,
    thesesRoute,
  ] = await Promise.all([
    import('../src/app/api/fund-dna/route.ts'),
    import('../src/app/api/companies/profiles/route.ts'),
    import('../src/app/api/assassinate/route.ts'),
    import('../src/app/api/info-value/route.ts'),
    import('../src/app/api/research/plan/route.ts'),
    import('../src/app/api/monitoring/evolution/route.ts'),
    import('../src/app/api/evidence-graph/route.ts'),
    import('../src/app/api/sauce/route.ts'),
    import('../src/app/api/thesis-tracker/route.ts'),
    import('../src/app/api/providers/route.ts'),
    import('../src/app/api/sources/harvest/route.ts'),
    import('../src/app/api/thesis/critique/route.ts'),
    import('../src/app/api/portfolio-overlap/route.ts'),
    import('../src/app/api/handoff/feedback/route.ts'),
    import('../src/app/api/integrations/route.ts'),
    import('../src/app/api/theses/route.ts'),
  ]);

  // 1. GET /api/thesis-tracker without ?thesisId= returns 200 { tracked: [], records: [] } gracefully
  const emptyTrackerRes = await trackerRoute.GET(new Request('http://localhost/api/thesis-tracker'));
  assert.equal(emptyTrackerRes.status, 200);
  const emptyTrackerJson = await emptyTrackerRes.json();
  assert.deepEqual(emptyTrackerJson.tracked, []);
  assert.deepEqual(emptyTrackerJson.records, []);

  const { createVisitorSession } = await import('../src/lib/platform/auth.ts');
  const visitor = await createVisitorSession();
  const visitorCookie = `${getSessionCookieName()}=${visitor.signedToken}`;
  const makeVisitorReq = (url, method, body) => makeJsonReq(url, method, body, visitorCookie);

  // 1b. Anonymous (no session) mutations are rejected with 401 before reaching handler logic
  for (const [route, url] of [
    [fundDnaRoute, 'fund-dna'], [profilesRoute, 'companies/profiles'], [assassinateRoute, 'assassinate'],
    [infoValueRoute, 'info-value'], [researchPlanRoute, 'research/plan'], [evolutionRoute, 'monitoring/evolution'],
    [evidenceGraphRoute, 'evidence-graph'], [sauceRoute, 'sauce'], [trackerRoute, 'thesis-tracker'],
    [providersRoute, 'providers'], [harvestRoute, 'sources/harvest'], [critiqueRoute, 'thesis/critique'],
    [overlapRoute, 'portfolio-overlap'], [feedbackRoute, 'handoff/feedback'], [integrationsRoute, 'integrations'],
    [thesesRoute, 'theses'],
  ]) {
    const res = await route.POST(new Request(`http://localhost/api/${url}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    }));
    assert.equal(res.status, 401, `Anonymous POST /api/${url} must be 401, got ${res.status}`);
  }

  // 2. A server-issued visitor session (no login) can use the interactive tab routes inside its own isolated org
  const guestSandboxRes = await fundDnaRoute.POST(
    makeVisitorReq('http://localhost/api/fund-dna', 'POST', { action: 'sandbox' })
  );
  assert.equal(guestSandboxRes.status, 200);
  const guestSandboxJson = await guestSandboxRes.json();
  assert.equal(guestSandboxJson.simulation.mutatedActiveMandate, false);

  const guestFundDnaSave = await fundDnaRoute.POST(
    makeVisitorReq('http://localhost/api/fund-dna', 'POST', { name: 'Guest Sandbox Fund DNA' })
  );
  assert.equal(guestFundDnaSave.status, 201);

  const guestProfilesRes = await profilesRoute.POST(
    makeVisitorReq('http://localhost/api/companies/profiles', 'POST', {
      action: 'discover',
      industry: 'Specialty Pet Nutrition',
      enableLivePublicDiscovery: false,
    })
  );
  assert.equal(guestProfilesRes.status, 201);

  const guestAssassinateRes = await assassinateRoute.POST(
    makeVisitorReq('http://localhost/api/assassinate', 'POST', { industry: 'Specialty Pet Nutrition' })
  );
  assert.equal(guestAssassinateRes.status, 200);

  const guestInfoValRes = await infoValueRoute.POST(
    makeVisitorReq('http://localhost/api/info-value', 'POST', { industry: 'Specialty Pet Nutrition' })
  );
  assert.equal(guestInfoValRes.status, 200);

  const guestPlanRes = await researchPlanRoute.POST(
    makeVisitorReq('http://localhost/api/research/plan', 'POST', {
      industry: 'Specialty Pet Nutrition',
      execute: false,
    })
  );
  assert.equal(guestPlanRes.status, 200);

  const guestEvoRes = await evolutionRoute.POST(
    makeVisitorReq('http://localhost/api/monitoring/evolution', 'POST', {
      thesisId: 'th_guest_evo',
      signalTitle: 'Guest regulatory check',
      whatWeBelieved: 'Baseline cost assumption',
      whatWeLearned: 'New verified distributor pricing data',
      whyItChanged: 'Channel margin updated',
    })
  );
  assert.equal(guestEvoRes.status, 201);

  const guestGraphRes = await evidenceGraphRoute.POST(
    makeVisitorReq('http://localhost/api/evidence-graph', 'POST', {
      action: 'upsert_node',
      entityScopeId: 'th_guest_evo',
      nodeType: 'claim',
      label: 'Guest claim',
      content: 'Observed channel margin range.',
      epistemicClass: 'primary_source_statement',
    })
  );
  assert.equal(guestGraphRes.status, 201);

  const guestSaucePost = await sauceRoute.POST(
    makeVisitorReq('http://localhost/api/sauce', 'POST', { action: 'set_firm', firm: 'sauce' })
  );
  assert.equal(guestSaucePost.status, 200);
  const guestSauceGet = await sauceRoute.GET(new Request('http://localhost/api/sauce', { headers: { cookie: visitorCookie } }));
  assert.equal(guestSauceGet.status, 200);
  const guestSauceJson = await guestSauceGet.json();
  assert.equal(guestSauceJson.workspace.firm, 'sauce');
  // Isolation: a cookieless reader (public demo org) must NOT see this visitor's saved workspace
  const demoSauceJson = await (await sauceRoute.GET(new Request('http://localhost/api/sauce'))).json();
  assert.equal(demoSauceJson.authenticated, false);
  assert.notEqual(demoSauceJson.workspace.firm, 'sauce');

  const guestCloneRes = await thesesRoute.POST(
    makeVisitorReq('http://localhost/api/theses', 'POST', { action: 'clone_reference' })
  );
  assert.equal(guestCloneRes.status, 201);
  const guestCloneJson = await guestCloneRes.json();
  const guestTrackerPost = await trackerRoute.POST(
    makeVisitorReq('http://localhost/api/thesis-tracker', 'POST', {
      thesisId: guestCloneJson.thesis.id,
      action: 'mark_reviewed',
    })
  );
  assert.equal(guestTrackerPost.status, 200);

  const guestProvidersRes = await providersRoute.POST(
    makeVisitorReq('http://localhost/api/providers', 'POST', { providerKey: 'openrouter_google' })
  );
  assert.equal(guestProvidersRes.status, 200);

  const guestHarvestRes = await harvestRoute.POST(
    makeVisitorReq('http://localhost/api/sources/harvest', 'POST', {
      query: 'developer tools',
      sources: ['structured_intake'],
      structuredJson: [],
    })
  );
  assert.ok(guestHarvestRes.status === 200 || guestHarvestRes.status === 201);

  const guestCritiqueRes = await critiqueRoute.POST(
    makeVisitorReq('http://localhost/api/thesis/critique', 'POST', {
      title: 'Guest Sandbox Thesis',
      naturalLanguageThesis: 'Seed B2B compliance automation in India with verified pilot revenue.',
      confirmSave: true,
    })
  );
  assert.equal(guestCritiqueRes.status, 201);

  const guestOverlapImport = await overlapRoute.POST(
    makeVisitorReq('http://localhost/api/portfolio-overlap', 'POST', {
      action: 'import_portfolio',
      portfolioCompanies: [{ companyName: 'GuestCo', sector: 'DevTools' }],
    })
  );
  assert.equal(guestOverlapImport.status, 201);

  const guestFeedbackRes = await feedbackRoute.POST(
    makeVisitorReq('http://localhost/api/handoff/feedback', 'POST', {
      packetId: 'pkt_guest_1',
      companyName: 'GuestCo',
      status: 'progressed',
      reason: 'Guest sandbox evaluation progression note.',
    })
  );
  assert.equal(guestFeedbackRes.status, 201);

  const guestIntegrationsRes = await integrationsRoute.POST(
    makeVisitorReq('http://localhost/api/integrations', 'POST', {
      provider: 'affinity',
      disconnect: true,
    })
  );
  // Integrations need a real account (partner role): visitor sessions are refused.
  assert.equal(guestIntegrationsRes.status, 403);

  // 3. Authenticated viewer in registered org remains STRICTLY blocked (HTTP 403) across ALL 15 routes
  const viewerChecks = await Promise.all([
    fundDnaRoute.POST(makeJsonReq('http://localhost/api/fund-dna', 'POST', { name: 'Blocked' }, orgAViewerCookie)),
    profilesRoute.POST(makeJsonReq('http://localhost/api/companies/profiles', 'POST', { action: 'discover', industry: 'X' }, orgAViewerCookie)),
    assassinateRoute.POST(makeJsonReq('http://localhost/api/assassinate', 'POST', { industry: 'X' }, orgAViewerCookie)),
    infoValueRoute.POST(makeJsonReq('http://localhost/api/info-value', 'POST', { industry: 'X' }, orgAViewerCookie)),
    researchPlanRoute.POST(makeJsonReq('http://localhost/api/research/plan', 'POST', { industry: 'X' }, orgAViewerCookie)),
    evolutionRoute.POST(makeJsonReq('http://localhost/api/monitoring/evolution', 'POST', { thesisId: 't1', signalTitle: 's', whatWeLearned: 'l' }, orgAViewerCookie)),
    evidenceGraphRoute.POST(makeJsonReq('http://localhost/api/evidence-graph', 'POST', { action: 'upsert_node', label: 'x' }, orgAViewerCookie)),
    sauceRoute.POST(makeJsonReq('http://localhost/api/sauce', 'POST', { action: 'set_firm', firm: 'sauce' }, orgAViewerCookie)),
    trackerRoute.POST(makeJsonReq('http://localhost/api/thesis-tracker', 'POST', { thesisId: petThesisId, action: 'mark_reviewed' }, orgAViewerCookie)),
    providersRoute.POST(makeJsonReq('http://localhost/api/providers', 'POST', { providerKey: 'openrouter_google' }, orgAViewerCookie)),
    harvestRoute.POST(makeJsonReq('http://localhost/api/sources/harvest', 'POST', { sources: ['structured_intake'] }, orgAViewerCookie)),
    critiqueRoute.POST(makeJsonReq('http://localhost/api/thesis/critique', 'POST', { naturalLanguageThesis: 'Seed B2B compliance automation', confirmSave: true }, orgAViewerCookie)),
    overlapRoute.POST(makeJsonReq('http://localhost/api/portfolio-overlap', 'POST', { action: 'import_portfolio', portfolioCompanies: [{ companyName: 'X' }] }, orgAViewerCookie)),
    feedbackRoute.POST(makeJsonReq('http://localhost/api/handoff/feedback', 'POST', { packetId: 'p', companyName: 'X', status: 'progressed', reason: 'no' }, orgAViewerCookie)),
    integrationsRoute.POST(makeJsonReq('http://localhost/api/integrations', 'POST', { provider: 'affinity', disconnect: true }, orgAViewerCookie)),
  ]);

  for (let i = 0; i < viewerChecks.length; i += 1) {
    assert.equal(viewerChecks[i].status, 403, `Viewer RBAC check #${i + 1} expected 403, got ${viewerChecks[i].status}`);
  }
});
