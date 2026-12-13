// Investment Intelligence Dashboard — Permanent Automated QA & Security Test Suite (D1–D5)
// Verifies:
//   D1. Empty workspace benchmark transparency, zero fabricated trend history, and honest N/A freshness
//   D2. Strict 3-gate High-Conviction qualification, all 5 KPI formulas, zero double-counting,
//       exact dated evidence freshness + staleCount, and critical Deal Room alerts at top of attentionQueue
//   D3. Zero-fabrication chronological thesis trends, validation vs. invalidation counts,
//       verificationTier separation (analyst_verified vs public_proxy), and unsafe javascript: URL stripping
//   D4. Strict cross-tenant isolation, restricted_room_id ACL protection across KPIs/alerts/signals/portfolio,
//       and GET /api/dashboard/intelligence contract (invalid range fallback -> '90d', HTTP 200, Cache-Control)
//   D5. Zero categorical-to-numeric fabrication, hasNumericTrendSeries honesty, explicit aging freshness count,
//       batched restricted_room_id ACL across all 4 record types, Server-Timing, TTL cache, ?refresh=1, and instant invalidation

import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';

import {
  registerUserAndOrg,
  inviteOrgMember,
  loginWithPassword,
  getSessionCookieName,
} from '../src/lib/platform/auth.ts';
import {
  listDomainRecordsBatch,
  upsertDomainRecord,
} from '../src/lib/platform/store.ts';
import {
  getDashboardIntelligence,
  parseDashboardTimeRange,
} from '../src/lib/modules/dashboardIntelligence.ts';
import {
  COMMERCIAL_SIGNAL_RECORD_TYPE,
  addManualCommercialObservation,
} from '../src/lib/modules/commercialSignals.ts';
import {
  DEAL_ROOM_RECORD_TYPE,
  createOrOpenDealRoom,
  ingestDocumentIntoDealRoom,
  updateDealRoomPreRead,
} from '../src/lib/modules/dealIntelligence.ts';
import { upsertCompanyProfile } from '../src/lib/radar/startupDiscoveryV4.ts';
import {
  THESIS_RECORD_TYPE,
  saveOrgThesis,
} from '../src/lib/radar/thesisGenerator.ts';
import {
  TRACKER_RECORD_TYPE,
  applyAction,
  emptyTracker,
  saveTracker,
} from '../src/lib/radar/thesisTracker.ts';
import {
  recordThesisEvolutionSignal,
  seedThesisEvidenceGraph,
} from '../src/lib/radar/thesisEvolutionV4.ts';
import {
  TOYS_REFERENCE_CASE_ID,
  getToysReferenceCase,
} from '../src/lib/radar/toysReferenceCase.ts';
import { GET as dashboardGET } from '../src/app/api/dashboard/intelligence/route.ts';

function uniqId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function daysAgoIso(days, base = new Date()) {
  return new Date(base.getTime() - days * 86_400_000).toISOString();
}

function daysAgoDate(days, base = new Date()) {
  return daysAgoIso(days, base).slice(0, 10);
}

function authReq(url, { signedToken, headers: extra } = {}) {
  const headers = new Headers(extra);
  if (signedToken) {
    headers.set('cookie', `${getSessionCookieName()}=${signedToken}`); headers.set('sec-fetch-site', 'same-origin');
  }
  return new Request(url, { method: 'GET', headers });
}

function kpiByKey(data, key) {
  const found = data.kpis.find((k) => k.key === key);
  assert.ok(found, `Expected KPI "${key}" to exist in dashboard response`);
  return found;
}

async function buildMisWorkbookBuffer(rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('MIS_Summary');
  ws.addRow(['Metric', 'Observed Value']);
  for (const [label, val] of rows) {
    ws.addRow([label, val]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function buildPrivateThesis({
  id,
  orgId,
  title,
  industry,
  subSector = 'Indian Consumer Brands',
  preparedDate = daysAgoDate(5),
  updatedAt = daysAgoIso(5),
  evidenceRegister = [],
  companies = [],
  versionHistory = [],
  primaryResearchEntries = [],
  revisionLog = [],
  falsificationConditions = [
    '12-month repeat rate falls below 20% across primary cohorts',
    'Net realised brand gross margin drops below 45%',
  ],
  investabilityVerdict = 'investable_conditional',
  overallFitScore = 82,
  overallQualityScore = 82,
  readinessStatus = 'ic_ready',
}) {
  const base = getToysReferenceCase();
  const version =
    versionHistory.length > 0 ? versionHistory[versionHistory.length - 1].version : 1;
  return {
    ...base,
    id,
    slug: id,
    orgId,
    title,
    industry,
    subSector,
    geography: 'India',
    isReferenceCase: false,
    readOnlyReference: false,
    version,
    preparedDate,
    createdAt: updatedAt,
    updatedAt,
    evidenceRegister,
    companies,
    v4Scoring: undefined,
    versionHistory,
    primaryResearchEntries,
    revisionLog,
    unresolvedContradictions: [],
    investabilityVerdict,
    centralThesis: {
      ...base.centralThesis,
      falsificationConditions,
    },
    v4Assassination: {
      ...base.v4Assassination,
      investabilityVerdict,
    },
    v5MandateAlignment: {
      ...base.v5MandateAlignment,
      excludedByMandate: false,
      overallFitScore,
      alignmentVerdict: 'strong_fit',
    },
    v5QualityAudit: {
      ...base.v5QualityAudit,
      overallQualityScore,
      readinessStatus,
      flaggedWeaknesses: [],
    },
  };
}

function buildV4Score({
  companyId,
  companyName,
  opportunityQuality,
  evidenceConfidence,
  fundFit,
  thesisAlignmentScore = opportunityQuality,
  gateChecks = [
    {
      gateId: 'stage_fit',
      label: 'Stage & Valuation Mandate Fit',
      status: 'passed',
      note: 'Early-stage consumer brand under valuation cap.',
    },
  ],
}) {
  return {
    companyId,
    companyName,
    rank: 1,
    dimensions: {
      opportunityQuality,
      evidenceConfidence,
      fundFit,
      researchCompleteness: evidenceConfidence,
      investmentActionability: Math.round((opportunityQuality + evidenceConfidence) / 2),
    },
    scoreBandLow: Math.max(0, opportunityQuality - 6),
    scoreBandHigh: Math.min(100, opportunityQuality + 6),
    knownWeightPct: evidenceConfidence >= 55 ? 80 : 30,
    stealthProtected: false,
    criterionEvaluations: [],
    gateChecks,
    overrides: [],
    teamDisagreements: [],
    decisionRationaleV5: {
      thesisAlignmentScore,
      verdictSummary: 'Automated QA fixture evaluation',
      keyStrengths: [],
      keyRisks: [],
      diligencePriorities: [],
    },
  };
}

test('D1. Empty Workspace Benchmark Transparency, Zero Fabricated Trends & Honest N/A Evidence Freshness', async () => {
  // Part A: Newly registered completely empty org -> benchmark transparency
  const u1 = uniqId('d1_empty');
  const emptyOrg = await registerUserAndOrg({
    email: `${u1}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Empty Workspace Partner',
    orgName: `Empty Workspace ${u1}`,
  });

  const emptyRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence', {
      signedToken: emptyOrg.signedToken,
    })
  );
  assert.equal(emptyRes.status, 200);
  assert.equal(emptyRes.headers.get('cache-control'), 'private, no-store');

  const emptyData = await emptyRes.json();
  assert.equal(emptyData.orgId, emptyOrg.principal.orgId);
  assert.equal(emptyData.usingReferenceBenchmarkContext, true);
  assert.equal(emptyData.range, '90d');
  assert.equal(emptyData.selectedThesisId, null);
  assert.deepEqual(
    emptyData.kpis.map((k) => k.key),
    [
      'active_theses',
      'qualified_companies',
      'high_conviction',
      'thesis_changes',
      'evidence_freshness',
    ]
  );

  const activeKpi = kpiByKey(emptyData, 'active_theses');
  assert.equal(activeKpi.value, 2, 'empty workspace shows the two built-in Sauce reference theses');
  assert.equal(activeKpi.displayValue, '2');
  assert.equal(activeKpi.sublabel, 'Toys + Sports · Sauce reference');

  const qualKpi = kpiByKey(emptyData, 'qualified_companies');
  assert.equal(qualKpi.value, 0, 'Benchmark companies must NEVER inflate private qualified_companies KPI');
  assert.match(qualKpi.sublabel, /0 private · \d+ in benchmark/);

  const highConvKpi = kpiByKey(emptyData, 'high_conviction');
  assert.equal(highConvKpi.value, 0);

  // Portfolio must expose the real read-only Toys Reference Case row
  assert.equal(emptyData.portfolio.length, 1);
  assert.equal(emptyData.portfolio[0].id, TOYS_REFERENCE_CASE_ID);
  assert.equal(emptyData.portfolio[0].isReferenceCase, true);
  assert.match(emptyData.portfolio[0].title, /Toys/i);
  assert.ok(
    emptyData.portfolio[0].qualifiedCompaniesCount > 0,
    'Toys benchmark portfolio row must carry real qualified benchmark companies'
  );

  // Zero fabricated trend points: every point date MUST match real Toys versionHistory dates
  const toysRef = getToysReferenceCase();
  const realBenchmarkDates = new Set(
    (toysRef.versionHistory ?? []).map((s) => s.updatedAt.slice(0, 10))
  );
  for (const pt of emptyData.trends.points) {
    assert.ok(
      realBenchmarkDates.has(pt.date),
      `Trend point ${pt.date} must come from persisted versionHistory, never fabricated/interpolated`
    );
  }
  assert.equal(
    emptyData.trends.hasSufficientHistory,
    emptyData.trends.points.length >= 2,
    'hasSufficientHistory must strictly reflect points.length >= 2'
  );

  // When < 2 real benchmark snapshots fall inside the window, zero synthetic points are fabricated
  const sparseBenchmark = await getDashboardIntelligence(emptyOrg.principal, {
    range: '30d',
    now: new Date('2027-02-01T00:00:00.000Z'),
  });
  assert.equal(sparseBenchmark.usingReferenceBenchmarkContext, true);
  assert.ok(sparseBenchmark.trends.points.length < 2);
  assert.equal(sparseBenchmark.trends.hasSufficientHistory, false);
  assert.ok(
    typeof sparseBenchmark.trends.insufficientHistoryReason === 'string' &&
      sparseBenchmark.trends.insufficientHistoryReason.length > 0,
    'insufficientHistoryReason must explain why < 2 real snapshots exist'
  );

  // Part B: Thesis with ONLY undated evidenceRegister -> honest N/A (NEVER fake 0%)
  const u2 = uniqId('d1_undated');
  const undatedOrg = await registerUserAndOrg({
    email: `${u2}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Undated Thesis Partner',
    orgName: `Undated Org ${u2}`,
  });

  const undatedThesis = buildPrivateThesis({
    id: `th_${u2}`,
    orgId: undatedOrg.principal.orgId,
    title: 'Indian Artisanal Coffee Thesis',
    industry: 'Specialty Coffee',
    preparedDate: daysAgoDate(6),
    updatedAt: daysAgoIso(6),
    versionHistory: [],
    companies: [],
    evidenceRegister: [
      {
        id: 'EV-U1',
        claim: 'Specialty roast pods show rising metro trial rates.',
        source: 'Internal Founder Interviews',
        period: 'Undated',
        tag: 'F',
        status: 'unverified',
      },
      {
        id: 'EV-U2',
        claim: 'Premium single-origin beans command higher repeat rates.',
        source: 'Channel Notes',
        period: 'Not disclosed',
        tag: 'S',
        status: 'unverified',
      },
      {
        id: 'EV-U3',
        claim: 'Cafe distribution builds early brand recall.',
        source: 'Field Memo',
        period: '',
        tag: 'U',
        status: 'unverified',
      },
    ],
  });
  await saveOrgThesis(undatedOrg.principal, undatedThesis);

  const undatedRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence', {
      signedToken: undatedOrg.signedToken,
    })
  );
  assert.equal(undatedRes.status, 200);
  const undatedData = await undatedRes.json();

  assert.equal(undatedData.usingReferenceBenchmarkContext, false);
  assert.equal(kpiByKey(undatedData, 'active_theses').value, 1);

  const freshnessKpi = kpiByKey(undatedData, 'evidence_freshness');
  assert.equal(freshnessKpi.value, null, 'Undated evidenceRegister MUST return null freshness, never 0');
  assert.equal(freshnessKpi.displayValue, 'N/A', 'Undated evidenceRegister MUST display "N/A", never "0%"');
  assert.equal(freshnessKpi.status, 'insufficient_data');
  assert.equal(freshnessKpi.segments, undefined, 'No dated evidence: no segment bar');
  assert.match(freshnessKpi.sublabel, /3 undated source\(s\)/i);

  assert.equal(undatedData.portfolio.length, 1);
  assert.equal(undatedData.portfolio[0].evidenceFreshnessPct, null);
  assert.equal(undatedData.portfolio[0].staleEvidenceCount, 0);

  // Single baseline snapshot -> hasSufficientHistory must be false
  assert.equal(undatedData.trends.points.length, 1);
  assert.equal(undatedData.trends.hasSufficientHistory, false);
  assert.ok(
    typeof undatedData.trends.insufficientHistoryReason === 'string' &&
      undatedData.trends.insufficientHistoryReason.includes('Only 1 persisted snapshot')
  );
});

test('D2. Strict 3-Gate High-Conviction KPI, All 5 KPI Calculations, Freshness & Critical Attention Ordering', async () => {
  const u = uniqId('d2_gates');
  const org = await registerUserAndOrg({
    email: `${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'IC Partner D2',
    orgName: `Sauce Gate Test ${u}`,
  });

  // 2 Private Theses with exact dated FY2025 (fresh) vs 2018 (stale) + undated evidence
  const th1 = buildPrivateThesis({
    id: `th_foods_${u}`,
    orgId: org.principal.orgId,
    title: 'Clean Label Snacking India',
    industry: 'Clean Label Foods',
    preparedDate: daysAgoDate(5),
    updatedAt: daysAgoIso(5),
    companies: [],
    evidenceRegister: [
      {
        id: 'EV-F1',
        claim: 'MCA FY2025 filings show 42% YoY growth in clean-label snacking brands.',
        source: 'MCA RoC Filing',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
      {
        id: 'EV-F2',
        claim: 'Quick-commerce impulse snacking mix reached 31% in Tier-1 metros.',
        source: 'Channel Audit',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
      {
        id: 'EV-S1',
        claim: 'Legacy packaged snacks distribution survey.',
        source: 'Archive Trade Report',
        period: '2018',
        tag: 'S',
        status: 'unverified',
      },
      {
        id: 'EV-U1',
        claim: 'Undated qualitative retailer quote.',
        source: 'Distributor Call',
        period: 'Undated',
        tag: 'F',
        status: 'unverified',
      },
    ],
  });

  const th2 = buildPrivateThesis({
    id: `th_care_${u}`,
    orgId: org.principal.orgId,
    title: 'Modern Ayurvedic Personal Care',
    industry: 'Personal Care',
    preparedDate: daysAgoDate(4),
    updatedAt: daysAgoIso(4),
    companies: [],
    evidenceRegister: [
      {
        id: 'EV-F3',
        claim: 'Nykaa FY2025 category growth in actives-led skincare exceeded 35%.',
        source: 'Public Company Filing',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
      {
        id: 'EV-S2',
        claim: 'Historical herbal cosmetics study.',
        source: 'Old Industry Paper',
        period: '2018',
        tag: 'S',
        status: 'unverified',
      },
    ],
  });

  await saveOrgThesis(org.principal, th1);
  await saveOrgThesis(org.principal, th2);

  // Company 1: High AI Score (92) with LOW evidence confidence (25) & NO verified signals/docs
  // -> MUST count in qualified_companies, MUST NOT count in high_conviction!
  const cmp1 = await upsertCompanyProfile(org.principal, {
    companyName: `HypeScore AI Glow ${u}`,
    sector: 'Personal Care',
    geography: 'India',
    stage: 'Seed',
    watchlistStatus: 'shortlist',
    latestScoreV4: buildV4Score({
      companyId: `cmp_hype_${u}`,
      companyName: `HypeScore AI Glow ${u}`,
      opportunityQuality: 92,
      evidenceConfidence: 25,
      fundFit: 88,
    }),
  });

  // Company 2: Mandate-fit (82) with analyst_verified_manual commercial signal + clean Deal Room MIS doc
  // (0 kill-flags, 0 contradictions) -> MUST count in BOTH qualified_companies AND high_conviction!
  // Also tests zero double-counting across company_profiles + commercial_signal_profile + deal_room!
  const cmp2Name = `Sattva Millet Co ${u}`;
  const cmp2 = await upsertCompanyProfile(org.principal, {
    companyName: cmp2Name,
    sector: 'Clean Label Foods',
    geography: 'India',
    stage: 'Seed',
    watchlistStatus: 'diligence_priority',
    latestScoreV4: buildV4Score({
      companyId: `cmp_sattva_${u}`,
      companyName: cmp2Name,
      opportunityQuality: 82,
      evidenceConfidence: 48, // Deliberately < 55 to prove manual commercial signal + MIS doc satisfy Gate (b)
      fundFit: 82,
    }),
  });

  await addManualCommercialObservation(org.principal, {
    companyId: cmp2.id,
    companyName: cmp2.companyName,
    sector: 'Clean Label Foods',
    geography: 'India',
    channel: 'blinkit',
    status: 'observed',
    summary: 'Verified 14 active SKUs across 6 Bengaluru Blinkit dark stores with 4.6 rating.',
    evidenceMetric: '14 SKUs live · 4.6★',
    sourceName: 'Analyst Blinkit In-App Verification',
    sourceUrl: 'https://blinkit.com/brand/sattva-millet',
    confidence: 'high',
    thesisId: th1.id,
  });

  const deal2 = await createOrOpenDealRoom(org.principal, {
    companyId: cmp2.id,
    companyName: cmp2.companyName,
    sector: 'Clean Label Foods',
    geography: 'India',
    stage: 'Seed',
    linkedThesisId: th1.id,
    linkedThesisTitle: th1.title,
  });
  const mis2Buf = await buildMisWorkbookBuffer([
    ['Brand Gross Margin', '62%'],
    ['Pre-Money Valuation', '₹40 cr'],
    ['Round Size', '₹5 cr'],
    ['CAC Payback', '8 months'],
    ['12m Repeat Rate', '44%'],
    ['Annualised Revenue', '₹18 cr'],
    ['AOV', '₹720'],
  ]);
  const mis2Res = await ingestDocumentIntoDealRoom(org.principal, {
    dealId: deal2.id,
    name: 'Sattva-FY26-MIS.xlsx',
    kind: 'mis_spreadsheet',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: mis2Buf,
  });
  assert.equal(mis2Res.dealRoom.contradictions.length, 0, 'Clean MIS deal must have 0 contradictions');
  assert.equal(
    (mis2Res.dealRoom.killFlags ?? []).filter((kf) => kf.state === 'tripped').length,
    0,
    'Clean MIS deal must have 0 tripped kill-flags'
  );
  assert.equal(
    (mis2Res.dealRoom.mandateEvaluation ?? []).filter((m) => m.mandatory && m.status === 'fail').length,
    0,
    'Clean MIS deal must have 0 mandatory mandate failures'
  );
  assert.notEqual(mis2Res.dealRoom.partnerPreRead.suggestedNextStep, 'Pass');

  // Company 3: High-severity Deal Room contradiction (Deck 69% GM vs MIS 51% GM -> 18 pp delta)
  // -> MUST be excluded from high_conviction AND surfaced at top of attentionQueue (severity: 'critical')!
  const cmp3Name = `Contradictory Craft Brew ${u}`;
  const cmp3 = await upsertCompanyProfile(org.principal, {
    companyName: cmp3Name,
    sector: 'Clean Label Foods',
    geography: 'India',
    stage: 'Seed',
    watchlistStatus: 'diligence_priority',
    latestScoreV4: buildV4Score({
      companyId: `cmp_contra_${u}`,
      companyName: cmp3Name,
      opportunityQuality: 86,
      evidenceConfidence: 76,
      fundFit: 84,
    }),
  });
  const deal3 = await createOrOpenDealRoom(org.principal, {
    companyId: cmp3.id,
    companyName: cmp3.companyName,
    sector: 'Clean Label Foods',
    geography: 'India',
    stage: 'Seed',
    linkedThesisId: th1.id,
    linkedThesisTitle: th1.title,
  });
  await ingestDocumentIntoDealRoom(org.principal, {
    dealId: deal3.id,
    name: 'CraftBrew-Seed-Deck.txt',
    kind: 'pitch_deck',
    rawText:
      'Slide 4\nAnnualised Revenue ₹22 cr with Brand Gross Margin 69% and AOV ₹840.\nSlide 9\nCAC Payback 9 months and 12m Repeat Rate 38%.\nSlide 11\nRaising ₹5 cr at Pre-Money Valuation ₹45 cr.',
  });
  const mis3Buf = await buildMisWorkbookBuffer([
    ['Brand Gross Margin', '51%'],
    ['CAC Payback', '10 months'],
    ['12m Repeat Rate', '36%'],
  ]);
  const mis3Res = await ingestDocumentIntoDealRoom(org.principal, {
    dealId: deal3.id,
    name: 'CraftBrew-FY26-MIS.xlsx',
    kind: 'mis_spreadsheet',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: mis3Buf,
  });
  assert.ok(
    mis3Res.dealRoom.contradictions.some((c) => c.severity === 'high'),
    'Deck 69% GM vs MIS 51% GM must trigger a high-severity Deal Room contradiction'
  );
  assert.notEqual(mis3Res.dealRoom.partnerPreRead.suggestedNextStep, 'Pass');

  // Company 4: Tripped Sauce kill-flag (38% GM < 45% & 22m CAC payback > 18m), kept on Watchlist
  // -> MUST be excluded from high_conviction AND surfaced at the very top of attentionQueue!
  const cmp4Name = `KillFlag Botanicals ${u}`;
  const cmp4 = await upsertCompanyProfile(org.principal, {
    companyName: cmp4Name,
    sector: 'Personal Care',
    geography: 'India',
    stage: 'Seed',
    watchlistStatus: 'diligence_priority',
    latestScoreV4: buildV4Score({
      companyId: `cmp_kill_${u}`,
      companyName: cmp4Name,
      opportunityQuality: 85,
      evidenceConfidence: 74,
      fundFit: 80,
    }),
  });
  const deal4 = await createOrOpenDealRoom(org.principal, {
    companyId: cmp4.id,
    companyName: cmp4.companyName,
    sector: 'Personal Care',
    geography: 'India',
    stage: 'Seed',
    linkedThesisId: th2.id,
    linkedThesisTitle: th2.title,
  });
  const mis4Buf = await buildMisWorkbookBuffer([
    ['Brand Gross Margin', '38%'],
    ['CAC Payback', '22 months'],
    ['Pre-Money Valuation', '₹45 cr'],
    ['Round Size', '₹5 cr'],
    ['Annualised Revenue', '₹14 cr'],
    ['12m Repeat Rate', '30%'],
  ]);
  const mis4Res = await ingestDocumentIntoDealRoom(org.principal, {
    dealId: deal4.id,
    name: 'KillFlag-FY26-MIS.xlsx',
    kind: 'mis_spreadsheet',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: mis4Buf,
  });
  assert.ok(
    (mis4Res.dealRoom.killFlags ?? []).some((kf) => kf.state === 'tripped'),
    '38% gross margin and 22-month payback must trip Sauce kill-flag #3'
  );
  // Keep Deal Room active in Watchlist so it remains under IC review rather than Pass
  await updateDealRoomPreRead(org.principal, {
    dealId: deal4.id,
    suggestedNextStep: 'Watchlist',
  });

  // Fetch Dashboard Intelligence via HTTP route handler
  const t0 = performance.now();
  const res = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence', {
      signedToken: org.signedToken,
    })
  );
  const elapsedMs = performance.now() - t0;
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  assert.ok(elapsedMs < 5000, `Dashboard aggregation took unexpectedly long: ${elapsedMs.toFixed(1)}ms`);

  const data = await res.json();
  assert.equal(data.usingReferenceBenchmarkContext, false);

  // KPI 1: Active Theses
  const kpiActive = kpiByKey(data, 'active_theses');
  assert.equal(kpiActive.value, 2);
  assert.equal(kpiActive.displayValue, '2');
  assert.match(kpiActive.sublabel, /2 sectors covered/i);

  // KPI 2: Qualified Companies (4 deduplicated companies: cmp1, cmp2, cmp3, cmp4 — zero double-counting of cmp2!)
  const kpiQualified = kpiByKey(data, 'qualified_companies');
  assert.equal(kpiQualified.value, 4, 'All 4 qualified companies must be counted exactly once each');
  assert.equal(kpiQualified.displayValue, '4');

  // KPI 3: Strict 3-Gate High-Conviction (ONLY cmp2 passes all 3 gates!)
  const kpiHighConv = kpiByKey(data, 'high_conviction');
  assert.equal(
    kpiHighConv.value,
    1,
    'Only mandate-fit company with verified proof and zero contradictions/kill-flags may pass high_conviction'
  );
  assert.equal(kpiHighConv.displayValue, '1');
  assert.equal(kpiHighConv.status, 'healthy');
  assert.equal(kpiHighConv.drilldown.companyName, cmp2.companyName);
  assert.notEqual(kpiHighConv.drilldown.companyName, cmp1.companyName);

  // KPI 4: Thesis Changes (1 manual commercial obs + 4 Deal Room doc uploads + >=1 contradiction)
  const kpiChanges = kpiByKey(data, 'thesis_changes');
  assert.ok(
    kpiChanges.value >= 5,
    `Expected >= 5 real persisted updates in thesis_changes, got ${kpiChanges.value}`
  );

  // KPI 5: Evidence Freshness — 3 FY2025 thesis items + 1 fresh commercial obs = 4 fresh;
  // 2 2018 thesis items = 2 stale; 1 Undated ignored => 4/6 = 67%
  const kpiFreshness = kpiByKey(data, 'evidence_freshness');
  assert.equal(kpiFreshness.value, 67, 'Expected 4/6 fresh dated sources -> 67%');
  assert.equal(kpiFreshness.displayValue, '67%');
  assert.match(kpiFreshness.sublabel, /4\/6 fresh/);
  assert.match(kpiFreshness.sublabel, /2 stale/);
  // Segment bar uses the same real counts (never synthetic): 4 fresh, 0 aging, 2 stale
  assert.deepEqual(kpiFreshness.segments.map((x) => [x.key, x.value]), [['fresh', 4], ['aging', 0], ['stale', 2]]);

  // Portfolio per-thesis freshness & staleEvidenceCount
  const row1 = data.portfolio.find((r) => r.id === th1.id);
  const row2 = data.portfolio.find((r) => r.id === th2.id);
  assert.ok(row1 && row2, 'Both private theses must appear in portfolio');
  assert.equal(row1.staleEvidenceCount, 1);
  assert.equal(row1.evidenceFreshnessPct, 75, 'th1 has 2 FY2025 + 1 linked Blinkit obs fresh vs 1 stale => 75%');
  assert.equal(row2.staleEvidenceCount, 1);
  assert.equal(row2.evidenceFreshnessPct, 50, 'th2 has 1 FY2025 fresh vs 1 2018 stale => 50%');

  // Top of attentionQueue: tripped kill-flag & high-severity contradiction MUST surface at the top as critical/high
  assert.ok(data.attentionQueue.length >= 2);
  const topTwo = data.attentionQueue.slice(0, 2);
  assert.equal(topTwo[0].category, 'kill_flag');
  assert.equal(topTwo[0].entityName, cmp4.companyName);
  assert.ok(['critical', 'high'].includes(topTwo[0].severity));
  assert.equal(topTwo[0].severity, 'critical');

  assert.equal(topTwo[1].category, 'deal_contradiction');
  assert.equal(topTwo[1].entityName, cmp3.companyName);
  assert.ok(['critical', 'high'].includes(topTwo[1].severity));
  assert.equal(topTwo[1].severity, 'critical');

  // Scoping via ?thesisId=th2 isolates KPIs & portfolio to th2 cleanly
  const scopedRes = await dashboardGET(
    authReq(`http://localhost/api/dashboard/intelligence?thesisId=${encodeURIComponent(th2.id)}`, {
      signedToken: org.signedToken,
    })
  );
  assert.equal(scopedRes.status, 200);
  const scopedData = await scopedRes.json();
  assert.equal(scopedData.selectedThesisId, th2.id);
  assert.equal(kpiByKey(scopedData, 'active_theses').value, 1);
  assert.equal(kpiByKey(scopedData, 'evidence_freshness').value, 50);
  assert.equal(scopedData.portfolio.length, 1);
  assert.equal(scopedData.portfolio[0].id, th2.id);
});

test('D3. Zero-Fabrication Thesis Trends, Validation vs Invalidation, Signal Tiers & Unsafe URL Stripping', async () => {
  const u = uniqId('d3_trends');
  const org = await registerUserAndOrg({
    email: `${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Trends Partner D3',
    orgName: `Trend Integrity ${u}`,
  });

  const baseDate = daysAgoDate(20);
  const baseIso = `${baseDate}T10:00:00.000Z`;
  const thesis = buildPrivateThesis({
    id: `th_trend_${u}`,
    orgId: org.principal.orgId,
    title: 'Indian Pet Nutrition & Wellness',
    industry: 'Pet Care',
    preparedDate: baseDate,
    updatedAt: baseIso,
    versionHistory: [],
    revisionLog: [],
    companies: [],
    evidenceRegister: [
      {
        id: 'EV-PET-1',
        claim: 'Urban pet nutrition spend rose 29% YoY across Tier-1 cities.',
        source: 'Primary Vet Channel Survey',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
    ],
  });
  await saveOrgThesis(org.principal, thesis);

  // Step 1: With only 1 baseline snapshot -> hasSufficientHistory === false & reason populated
  const singleSnap = await getDashboardIntelligence(org.principal, { range: '90d' });
  assert.equal(singleSnap.trends.points.length, 1);
  assert.equal(singleSnap.trends.hasSufficientHistory, false);
  assert.ok(
    typeof singleSnap.trends.insufficientHistoryReason === 'string' &&
      singleSnap.trends.insufficientHistoryReason.length > 0,
    '1 snapshot must populate insufficientHistoryReason instead of faking a line'
  );
  assert.equal(singleSnap.trends.latestSnapshot?.date, baseDate);

  // Step 2: Log 2 real dated conviction entries on distinct dates via Thesis Tracker
  let tracker = emptyTracker();
  tracker = applyAction(
    tracker,
    {
      action: 'log_conviction',
      conviction: 'Medium',
      date: daysAgoDate(12),
      note: 'Initial vet channel calls show strong repeat on prescription diets.',
    },
    thesis.centralThesis.falsificationConditions
  );
  tracker = applyAction(
    tracker,
    {
      action: 'log_conviction',
      conviction: 'High',
      date: daysAgoDate(3),
      note: 'Blinkit and direct subscription cohort audits confirm 46% 12m repeat.',
    },
    thesis.centralThesis.falsificationConditions
  );
  await saveTracker(org.principal, thesis.id, tracker);

  // Step 3: Seed Evidence Graph and record 1 supporting + 1 contradicting evolution event
  await seedThesisEvidenceGraph(org.principal, thesis);

  await recordThesisEvolutionSignal(org.principal, {
    thesisId: thesis.id,
    sourceCategory: 'regulatory_filings',
    signalTitle: 'MCA FY25 Category Revenue Expansion',
    whatWeBelieved: 'Premium pet nutrition brands grow ~25% YoY.',
    whatWeLearned: 'Filed MCA disclosures confirm 44% YoY revenue growth with stable 58% gross margins.',
    whyItChanged: 'Validates strong organic repeat demand across Indian metro households.',
    epistemicClass: 'independently_verified_fact',
    impactType: 'supports',
    materiality: 'medium',
  });

  await recordThesisEvolutionSignal(org.principal, {
    thesisId: thesis.id,
    sourceCategory: 'pricing_channel_checks',
    signalTitle: 'Quick-Commerce Discount Escalation',
    whatWeBelieved: 'Average discounting stays under 10% on Blinkit and Zepto.',
    whatWeLearned: 'New challenger brands pushed Q-commerce promo discounting to 22%, compressing net margin.',
    whyItChanged: 'Directly contradicts our contribution-margin floor assumption on quick-commerce.',
    epistemicClass: 'primary_source_statement',
    impactType: 'contradicts',
    materiality: 'high',
  });

  // Step 4: Persist commercial signal profile with:
  //   (a) analyst_verified_manual observation + safe https:// URL
  //   (b) live_public_scan public_proxy observation + UNSAFE javascript: URL (defense-in-depth stripping)
  // Plus a company profile with an unsafe javascript: evidenceSource URL
  const petBrand = await upsertCompanyProfile(org.principal, {
    companyName: `Pawsome Nutrition ${u}`,
    sector: 'Pet Care',
    stage: 'Seed',
    watchlistStatus: 'shortlist',
    evidenceSources: [
      {
        sourceId: `src_xss_${u}`,
        adapter: 'public_web',
        category: 'ecommerce_marketplaces',
        title: 'Storefront Snapshot With Malicious Link',
        url: 'javascript:void(alert(1))',
        excerpt: 'Catalog indexed across online pet portals.',
        epistemicClass: 'secondary_estimate',
        observedAt: daysAgoIso(1),
      },
    ],
  });

  const safeBlinkitUrl = 'https://blinkit.com/brand/pawsome-nutrition';
  await upsertDomainRecord(org.principal, COMMERCIAL_SIGNAL_RECORD_TYPE, petBrand.id, {
    companyId: petBrand.id,
    companyName: petBrand.companyName,
    sector: 'Pet Care',
    geography: 'India',
    linkedThesisIds: [thesis.id],
    observations: [
      {
        id: `obs_manual_${u}`,
        channel: 'blinkit',
        channelLabel: 'Blinkit',
        category: 'qcommerce',
        status: 'observed',
        signalNature: 'organic_demand',
        summary: 'Analyst audited 9 wet-food SKUs stocked in Mumbai & Bengaluru dark stores.',
        evidenceMetric: '9 SKUs · 4.7★',
        sourceName: 'Partner Dark-Store Audit',
        sourceUrl: safeBlinkitUrl,
        observedAt: daysAgoIso(1),
        freshness: 'fresh',
        confidence: 'high',
        limitations: 'Two metro pin codes audited.',
        recordedBy: org.principal.displayName,
        origin: 'analyst_verified_manual',
      },
      {
        id: `obs_proxy_xss_${u}`,
        channel: 'amazon_india',
        channelLabel: 'Amazon India',
        category: 'marketplace',
        status: 'observed',
        signalNature: 'catalog_presence',
        summary: 'Automated public index found 15 storefront listings on Amazon India.',
        sourceName: 'Public Search Index',
        sourceUrl: 'javascript:alert(document.cookie)',
        observedAt: daysAgoIso(2),
        freshness: 'fresh',
        confidence: 'medium',
        limitations: 'Public catalog proxy only; no verified velocity.',
        recordedBy: 'Automated Scanner',
        origin: 'live_public_scan',
      },
    ],
    scanStatus: 'scanned',
    version: 1,
    createdBy: org.principal.userId,
    updatedAt: daysAgoIso(1),
  });

  // Verify updated dashboard response
  const res = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: org.signedToken,
    })
  );
  assert.equal(res.status, 200);
  const data = await res.json();

  // Sufficient real chronological history (zero fabrication)
  assert.equal(data.trends.hasSufficientHistory, true);
  assert.equal(data.trends.insufficientHistoryReason, null);
  assert.ok(
    data.trends.points.length >= 3,
    `Expected >= 3 real distinct dated points, got ${data.trends.points.length}`
  );
  for (let i = 1; i < data.trends.points.length; i += 1) {
    assert.ok(
      data.trends.points[i - 1].date < data.trends.points[i].date,
      'Trend points must be strictly sorted in ascending ISO date order'
    );
  }
  assert.ok(data.trends.markers.length >= 2);
  for (const m of data.trends.markers) {
    assert.ok(
      m.index >= 0 && m.index < data.trends.points.length,
      `Marker index ${m.index} must reference a valid trend point`
    );
  }

  // Validation vs Invalidation counts
  assert.ok(
    data.trends.validationVsInvalidation.supportingCount >= 1,
    `Expected supportingCount >= 1, got ${data.trends.validationVsInvalidation.supportingCount}`
  );
  assert.ok(
    data.trends.validationVsInvalidation.challengingCount >= 1,
    `Expected challengingCount >= 1, got ${data.trends.validationVsInvalidation.challengingCount}`
  );

  // Recent signals cleanly separate analyst_verified vs public_proxy and strip unsafe javascript: URLs
  const verifiedSig = data.recentSignals.find((s) => s.id === `sig_cs_obs_manual_${u}`);
  assert.ok(verifiedSig, 'Analyst manual commercial observation must appear in recentSignals');
  assert.equal(verifiedSig.verificationTier, 'analyst_verified');
  assert.equal(verifiedSig.sourceUrl, safeBlinkitUrl);

  const proxySig = data.recentSignals.find((s) => s.id === `sig_cs_obs_proxy_xss_${u}`);
  assert.ok(proxySig, 'Public proxy commercial observation must appear in recentSignals');
  assert.equal(proxySig.verificationTier, 'public_proxy');
  assert.equal(
    proxySig.sourceUrl,
    undefined,
    'Unsafe javascript: URL on commercial signal MUST be stripped to undefined'
  );

  const cpXssSig = data.recentSignals.find((s) => s.id === `sig_cp_${petBrand.id}_src_xss_${u}`);
  assert.ok(cpXssSig, 'Company profile evidence source must appear in recentSignals');
  assert.equal(
    cpXssSig.sourceUrl,
    undefined,
    'Unsafe javascript: URL on company profile evidenceSource MUST be stripped to undefined'
  );

  // Global anti-XSS URL invariant across EVERY returned signal
  for (const sig of data.recentSignals) {
    if (sig.sourceUrl !== undefined) {
      assert.match(sig.sourceUrl, /^https?:\/\//i, `Non-HTTP(S) URL leaked: ${sig.sourceUrl}`);
      assert.doesNotMatch(sig.sourceUrl, /^javascript:/i);
    }
  }
});

test('D4. Cross-Tenant Isolation, restricted_room_id ACL Protection & API Route Contract', async () => {
  const u = uniqId('d4_acl');

  // Org A: Admin (holds room_ic_confidential + room_board_sensitive) + Partner (NO room_board_sensitive)
  const adminA = await registerUserAndOrg({
    email: `admin_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Managing Partner A',
    orgName: `Org Alpha ${u}`,
  });

  await inviteOrgMember(adminA.principal, {
    email: `partner_${u}@sauce-test.vc`,
    displayName: 'Deal Partner A',
    role: 'partner',
    restrictedRoomIds: ['room_ic_confidential'], // Deliberately WITHOUT room_board_sensitive
    temporaryPassword: 'PartnerPassword!2026',
  });
  const partnerA = await loginWithPassword({
    email: `partner_${u}@sauce-test.vc`,
    password: 'PartnerPassword!2026',
  });

  // Org B: Completely separate tenant
  const orgB = await registerUserAndOrg({
    email: `outsider_${u}@rival-fund.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Rival Fund Partner',
    orgName: `Org Beta ${u}`,
  });

  // 1. Unrestricted private thesis in Org A (visible to both Admin A and Partner A, invisible to Org B)
  const publicThesisId = `th_pub_${u}`;
  const publicThesisTitle = `OrgA Open Beverages Thesis ${u}`;
  const publicThesis = buildPrivateThesis({
    id: publicThesisId,
    orgId: adminA.principal.orgId,
    title: publicThesisTitle,
    industry: 'Functional Beverages',
    preparedDate: daysAgoDate(3),
    updatedAt: daysAgoIso(3),
    companies: [],
    versionHistory: [],
    primaryResearchEntries: [],
    evidenceRegister: [
      {
        id: `EV_PUB_${u}`,
        claim: 'Functional beverage retail velocities expanded 34% in metros.',
        source: 'MCA Filing',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
    ],
  });
  await saveOrgThesis(adminA.principal, publicThesis);

  // 2. Restricted room_board_sensitive thesis + secret company + secret tracker + secret evolution + secret deal room + secret commercial profile
  const secretThesisId = `th_board_secret_${u}`;
  const secretThesisTitle = `Board Confidential Stealth Buyout ${u}`;
  const secretCompanyName = `Vaulted Phoenix Brands ${u}`;
  const secretTrackerNote = `SECRET_BOARD_TRIGGER_NOTE_${u}`;
  const secretEvoHeadline = `SECRET_BOARD_EVOLUTION_${u}`;
  const secretDealName = `Vaulted Phoenix DealRoom ${u}`;

  const toysRef = getToysReferenceCase();
  const sampleEmbeddedCompany = structuredClone(
    toysRef.companies.find((c) => c.funnelStatus === 'diligence_priority')
  );
  sampleEmbeddedCompany.id = `cmp_secret_emb_${u}`;
  sampleEmbeddedCompany.companyName = secretCompanyName;
  sampleEmbeddedCompany.sector = 'Confidential Board Sector';
  sampleEmbeddedCompany.centreScore = 88;
  sampleEmbeddedCompany.funnelStatus = 'diligence_priority';

  const secretThesis = buildPrivateThesis({
    id: secretThesisId,
    orgId: adminA.principal.orgId,
    title: secretThesisTitle,
    industry: 'Confidential Board Sector',
    preparedDate: daysAgoDate(2),
    updatedAt: daysAgoIso(2),
    companies: [sampleEmbeddedCompany],
    versionHistory: [],
    evidenceRegister: [
      {
        id: `EV_SEC_${u}`,
        claim: 'Confidential legacy board dataset.',
        source: 'Restricted Archive',
        period: '2017',
        tag: 'S',
        status: 'unverified',
      },
    ],
    primaryResearchEntries: [
      {
        id: `pr_sec_${u}`,
        addedAt: daysAgoIso(1),
        addedBy: adminA.principal.email,
        sourceType: 'founder_data_room',
        title: `Board Exclusive Call ${u}`,
        summary: `Confidential valuation terms for ${secretCompanyName}.`,
        evidenceTag: 'V',
        impactNote: 'Restricted to board room.',
      },
    ],
  });
  await upsertDomainRecord(
    adminA.principal,
    THESIS_RECORD_TYPE,
    secretThesisId,
    secretThesis,
    'room_board_sensitive'
  );

  // Secret tracker with triggered falsification condition (generates critical alert for Admin, must NOT leak to Partner)
  let secretTracker = emptyTracker();
  secretTracker = applyAction(
    secretTracker,
    {
      action: 'set_condition',
      conditionText: secretThesis.centralThesis.falsificationConditions[0],
      status: 'triggered',
      note: secretTrackerNote,
    },
    secretThesis.centralThesis.falsificationConditions
  );
  secretTracker = applyAction(
    secretTracker,
    {
      action: 'log_conviction',
      conviction: 'Low',
      date: daysAgoDate(1),
      note: secretTrackerNote,
    },
    secretThesis.centralThesis.falsificationConditions
  );
  await saveTracker(adminA.principal, secretThesisId, secretTracker, {
    restrictedRoomId: 'room_board_sensitive',
  });

  // Secret evolution event stored in relational thesis_monitoring_events (filtered via allowedThesisIds)
  await recordThesisEvolutionSignal(adminA.principal, {
    thesisId: secretThesisId,
    sourceCategory: 'regulatory_filings',
    signalTitle: secretEvoHeadline,
    whatWeBelieved: 'Confidential board pricing floor held.',
    whatWeLearned: `${secretEvoHeadline}: secret board filing contradicted margin guidance.`,
    whyItChanged: 'Contradicts restricted buyout assumptions.',
    epistemicClass: 'independently_verified_fact',
    impactType: 'contradicts',
    materiality: 'critical',
  });

  // Restricted Deal Room in room_board_sensitive
  const secretDealId = `deal_sec_${u}`;
  await upsertDomainRecord(
    adminA.principal,
    DEAL_ROOM_RECORD_TYPE,
    secretDealId,
    {
      id: secretDealId,
      companyId: `cmp_deal_sec_${u}`,
      companyName: secretDealName,
      sector: 'Confidential Board Sector',
      geography: 'India',
      stage: 'Series A',
      linkedThesisId: secretThesisId,
      linkedThesisTitle: secretThesisTitle,
      processingStatus: 'ready',
      documents: [
        {
          id: `doc_sec_${u}`,
          name: `Secret-Board-MIS-${u}.xlsx`,
          kind: 'mis_spreadsheet',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          byteSize: 2048,
          pageOrSheetCount: 2,
          uploadedAt: daysAgoIso(1),
          uploadedBy: adminA.principal.displayName,
          extractedPreview: 'Confidential MIS',
          contentHash: `hash_${u}`,
        },
      ],
      extractedMetrics: [],
      contradictions: [
        {
          id: `con_sec_${u}`,
          metricKey: 'gross_margin_pct',
          metricLabel: 'Brand Gross Margin',
          severity: 'high',
          summary: `Secret MIS mismatch for ${secretDealName}.`,
          claimA: { value: '68%', source: 'Secret Deck', location: 'Slide 3', excerpt: '68%' },
          claimB: { value: '44%', source: 'Secret MIS', location: 'Sheet1!B2', excerpt: '44%' },
          deltaPct: 35,
        },
      ],
      killFlags: [
        {
          id: 3,
          label: 'Payback beyond 18 months, or gross margin below 45%',
          state: 'tripped',
          detail: 'margin 44%',
        },
      ],
      missingMetrics: [],
      mandateEvaluation: [],
      diligenceQuestions: [],
      partnerPreRead: {
        executiveTakeaway: `Board restricted deal room for ${secretDealName}`,
        strengths: [],
        concerns: ['Secret concern'],
        suggestedNextStep: 'Targeted Diligence First',
      },
      version: 1,
      createdBy: adminA.principal.userId,
      createdByName: adminA.principal.displayName,
      createdAt: daysAgoIso(1),
      updatedAt: daysAgoIso(1),
    },
    'room_board_sensitive'
  );

  // Restricted Commercial Signal Profile in room_board_sensitive
  const secretCommCmpId = `cmp_comm_sec_${u}`;
  await upsertDomainRecord(
    adminA.principal,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    secretCommCmpId,
    {
      companyId: secretCommCmpId,
      companyName: secretCompanyName,
      sector: 'Confidential Board Sector',
      geography: 'India',
      linkedThesisIds: [secretThesisId],
      observations: [
        {
          id: `obs_sec_${u}`,
          channel: 'blinkit',
          channelLabel: 'Blinkit',
          category: 'qcommerce',
          status: 'observed',
          signalNature: 'organic_demand',
          summary: `Secret dark-store audit for ${secretCompanyName}.`,
          sourceName: 'Board Audit',
          observedAt: daysAgoIso(1),
          freshness: 'fresh',
          confidence: 'high',
          limitations: 'Restricted.',
          recordedBy: adminA.principal.displayName,
          origin: 'analyst_verified_manual',
        },
      ],
      scanStatus: 'scanned',
      version: 1,
      createdBy: adminA.principal.userId,
      updatedAt: daysAgoIso(1),
    },
    'room_board_sensitive'
  );

  // --- CHECK 1: Admin A DOES see the restricted thesis, alerts, signals & portfolio rows ---
  const adminRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence', {
      signedToken: adminA.signedToken,
    })
  );
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get('cache-control'), 'private, no-store');
  const adminData = await adminRes.json();

  assert.equal(kpiByKey(adminData, 'active_theses').value, 2);
  assert.ok(kpiByKey(adminData, 'qualified_companies').value >= 1);
  assert.ok(kpiByKey(adminData, 'thesis_changes').value >= 3);
  assert.ok(adminData.portfolio.some((r) => r.id === secretThesisId));
  assert.ok(
    adminData.attentionQueue.some((a) => a.entityName === secretThesisTitle || a.entityName === secretDealName)
  );
  assert.ok(
    adminData.recentSignals.some(
      (s) => s.thesisId === secretThesisId || s.entityName === secretCompanyName || s.entityName === secretDealName
    )
  );

  // --- CHECK 2: Partner A WITHOUT room_board_sensitive sees ZERO leaks (both unscoped and ?thesisId=secretId) ---
  const secretNeedles = [
    secretThesisId,
    secretThesisTitle,
    secretCompanyName,
    secretTrackerNote,
    secretEvoHeadline,
    secretDealId,
    secretDealName,
    `Board Exclusive Call ${u}`,
  ];

  for (const url of [
    'http://localhost/api/dashboard/intelligence',
    `http://localhost/api/dashboard/intelligence?thesisId=${encodeURIComponent(secretThesisId)}`,
  ]) {
    const partnerRes = await dashboardGET(authReq(url, { signedToken: partnerA.signedToken }));
    assert.equal(partnerRes.status, 200);
    assert.equal(partnerRes.headers.get('cache-control'), 'private, no-store');
    const partnerData = await partnerRes.json();

    assert.equal(partnerData.selectedThesisId, null, `Unauthorized thesisId must resolve to null (${url})`);
    assert.equal(kpiByKey(partnerData, 'active_theses').value, 1, 'Partner must only see 1 unrestricted thesis');
    assert.equal(kpiByKey(partnerData, 'qualified_companies').value, 0, 'Secret thesis company must not leak into KPI');
    assert.equal(kpiByKey(partnerData, 'high_conviction').value, 0);
    assert.equal(kpiByKey(partnerData, 'thesis_changes').value, 0, 'Secret tracker/evolution updates must not leak into KPI');
    assert.equal(
      kpiByKey(partnerData, 'evidence_freshness').value,
      100,
      'Secret 2017 stale evidence must not affect Partner freshness KPI'
    );
    assert.equal(partnerData.portfolio.length, 1);
    assert.equal(partnerData.portfolio[0].id, publicThesisId);
    assert.equal(partnerData.availableTheses.length, 1);
    assert.equal(partnerData.availableTheses[0].id, publicThesisId);

    const serialized = JSON.stringify(partnerData);
    for (const needle of secretNeedles) {
      assert.equal(
        serialized.includes(needle),
        false,
        `Partner response for ${url} leaked restricted_room_id data: "${needle}"`
      );
    }
  }

  // --- CHECK 3: Org B sees ZERO theses, companies, alerts, signals, or trends from Org A ---
  const orgBNeedles = [
    publicThesisId,
    publicThesisTitle,
    ...secretNeedles,
  ];
  for (const url of [
    'http://localhost/api/dashboard/intelligence',
    `http://localhost/api/dashboard/intelligence?thesisId=${encodeURIComponent(publicThesisId)}`,
  ]) {
    const orgBRes = await dashboardGET(authReq(url, { signedToken: orgB.signedToken }));
    assert.equal(orgBRes.status, 200);
    assert.equal(orgBRes.headers.get('cache-control'), 'private, no-store');
    const orgBData = await orgBRes.json();

    assert.equal(orgBData.orgId, orgB.principal.orgId);
    assert.equal(orgBData.usingReferenceBenchmarkContext, true);
    assert.equal(orgBData.selectedThesisId, null);
    assert.equal(kpiByKey(orgBData, 'active_theses').value, 2, 'org with no private theses sees the two Sauce reference theses, not another tenant data');
    assert.equal(kpiByKey(orgBData, 'qualified_companies').value, 0);
    assert.equal(kpiByKey(orgBData, 'high_conviction').value, 0);
    assert.equal(kpiByKey(orgBData, 'thesis_changes').value, 0);

    const serializedB = JSON.stringify(orgBData);
    for (const needle of orgBNeedles) {
      assert.equal(
        serializedB.includes(needle),
        false,
        `Cross-tenant leak detected in Org B response (${url}): "${needle}"`
      );
    }
  }

  // --- CHECK 4: API Route Contract — ?range=invalid safely falls back to '90d' with HTTP 200 & Cache-Control ---
  assert.equal(parseDashboardTimeRange('invalid'), '90d');
  assert.equal(parseDashboardTimeRange(''), '90d');
  assert.equal(parseDashboardTimeRange('6m'), '6m');

  const invalidRangeRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=invalid', {
      signedToken: partnerA.signedToken,
    })
  );
  assert.equal(invalidRangeRes.status, 200);
  assert.equal(invalidRangeRes.headers.get('cache-control'), 'private, no-store');
  const invalidRangeData = await invalidRangeRes.json();
  assert.equal(invalidRangeData.range, '90d');
  assert.equal(invalidRangeData.orgId, adminA.principal.orgId);

  // Verify valid ranges also honor headers & echo exact normalized range
  for (const validRange of ['30d', '6m', '1y', 'all']) {
    const validRes = await dashboardGET(
      authReq(`http://localhost/api/dashboard/intelligence?range=${validRange}`, {
        signedToken: partnerA.signedToken,
      })
    );
    assert.equal(validRes.status, 200);
    assert.equal(validRes.headers.get('cache-control'), 'private, no-store');
    const validBody = await validRes.json();
    assert.equal(validBody.range, validRange);
  }
});

test('D5. Zero Categorical-to-Numeric Fabrication, Batch ACL Isolation, Instant Cache Invalidation & Server-Timing Performance', async () => {
  const u = uniqId('d5_reg');

  // --- PART 1 & 2: Zero Categorical-to-Numeric Fabrication & hasNumericTrendSeries ---
  // 1a. Toys Reference Benchmark (empty org) has 2 real measured numeric version snapshots -> hasNumericTrendSeries === true
  const benchOrg = await registerUserAndOrg({
    email: `bench_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Benchmark Observer D5',
    orgName: `Benchmark Org ${u}`,
  });

  const benchRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=all', {
      signedToken: benchOrg.signedToken,
    })
  );
  assert.equal(benchRes.status, 200);
  const benchData = await benchRes.json();
  assert.equal(benchData.usingReferenceBenchmarkContext, true);
  assert.equal(benchData.trends.hasSufficientHistory, true);
  assert.equal(
    benchData.trends.hasNumericTrendSeries,
    true,
    'Toys benchmark has 2 measured numeric versionHistory snapshots so hasNumericTrendSeries must be true'
  );
  const benchNumericConvCount = benchData.trends.points.filter(
    (p) => typeof p.convictionScore === 'number'
  ).length;
  const benchNumericEvCount = benchData.trends.points.filter(
    (p) => typeof p.evidenceStrengthScore === 'number'
  ).length;
  assert.ok(
    benchNumericConvCount >= 2 && benchNumericEvCount >= 2,
    `Expected >= 2 measured numeric points on Toys benchmark, got conv=${benchNumericConvCount}, ev=${benchNumericEvCount}`
  );

  // Also verify default 90d window anchored in Dec 2026 preserves hasNumericTrendSeries === true
  const bench90d = await getDashboardIntelligence(benchOrg.principal, {
    range: '90d',
    now: new Date('2026-12-08T12:00:00.000Z'),
  });
  assert.equal(bench90d.trends.hasNumericTrendSeries, true);

  // 1b. Private thesis with 1 numeric baseline + categorical High/Medium/Low logs + monitoring event + commercial checks
  const trendOrg = await registerUserAndOrg({
    email: `trends_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Discipline Partner D5',
    orgName: `No Fabrication Org ${u}`,
  });

  const baseDate = daysAgoDate(30);
  const lowDate = daysAgoDate(22);
  const medDate = daysAgoDate(15);
  const highDate = daysAgoDate(9);
  const commManualDate = daysAgoDate(5);
  const commProxyDate = daysAgoDate(3);

  const thTrends = buildPrivateThesis({
    id: `th_nofab_${u}`,
    orgId: trendOrg.principal.orgId,
    title: 'Indian Functional Hydration & Electrolytes',
    industry: 'Functional Hydration',
    preparedDate: baseDate,
    updatedAt: `${baseDate}T10:00:00.000Z`,
    versionHistory: [],
    revisionLog: [],
    companies: [],
    evidenceRegister: [
      {
        id: `EV_D5_FRESH_${u}`,
        claim: 'Metro electrolyte sachet repeat rates reached 38% across Q-commerce cohorts.',
        source: 'MCA & Channel Filing',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
    ],
  });
  await saveOrgThesis(trendOrg.principal, thTrends);

  // Log categorical Low, Medium, High conviction entries on 3 distinct dates via Thesis Tracker
  let tracker = emptyTracker();
  tracker = applyAction(
    tracker,
    {
      action: 'log_conviction',
      conviction: 'Low',
      date: lowDate,
      note: 'Early channel checks showed heavy discounting from incumbent oral-rehydration brands.',
    },
    thTrends.centralThesis.falsificationConditions
  );
  tracker = applyAction(
    tracker,
    {
      action: 'log_conviction',
      conviction: 'Medium',
      date: medDate,
      note: 'Founder cohort retention audit confirmed 36% 6-month repeat without promo spend.',
    },
    thTrends.centralThesis.falsificationConditions
  );
  tracker = applyAction(
    tracker,
    {
      action: 'log_conviction',
      conviction: 'High',
      date: highDate,
      note: 'Blinkit and Zepto dark-store velocity checks verified strong organic pull at 61% GM.',
    },
    thTrends.centralThesis.falsificationConditions
  );
  await saveTracker(trendOrg.principal, thTrends.id, tracker);

  // Record a dated monitoring event via Thesis Evolution (capture exact event UTC day)
  await seedThesisEvidenceGraph(trendOrg.principal, thTrends);
  const evoRes = await recordThesisEvolutionSignal(trendOrg.principal, {
    thesisId: thTrends.id,
    sourceCategory: 'regulatory_filings',
    signalTitle: 'FSSAI Clean-Label Hydration Disclosure',
    whatWeBelieved: 'Electrolyte brands grow ~25% YoY in metros.',
    whatWeLearned: 'FY25 disclosures confirmed 48% YoY category growth across clean-label hydration.',
    whyItChanged: 'Confirms sustained category expansion without synthetic score fabrication.',
    epistemicClass: 'independently_verified_fact',
    impactType: 'supports',
    materiality: 'high',
  });
  const evoDate = evoRes.event.createdAt.slice(0, 10);

  // Record dated analyst_verified_manual and live_public_scan commercial checks on distinct dates
  const hydroBrand = await upsertCompanyProfile(trendOrg.principal, {
    companyName: `HydroRoot Labs ${u}`,
    sector: 'Functional Hydration',
    stage: 'Seed',
    watchlistStatus: 'shortlist',
  });
  await upsertDomainRecord(trendOrg.principal, COMMERCIAL_SIGNAL_RECORD_TYPE, hydroBrand.id, {
    companyId: hydroBrand.id,
    companyName: hydroBrand.companyName,
    sector: 'Functional Hydration',
    geography: 'India',
    linkedThesisIds: [thTrends.id],
    observations: [
      {
        id: `obs_d5_manual_${u}`,
        channel: 'blinkit',
        channelLabel: 'Blinkit',
        category: 'qcommerce',
        status: 'observed',
        signalNature: 'organic_demand',
        summary: 'Analyst audited 6 hydration SKUs stocked across 8 Bengaluru dark stores.',
        sourceName: 'Analyst Dark-Store Audit',
        sourceUrl: 'https://blinkit.com/brand/hydroroot-labs',
        observedAt: `${commManualDate}T11:00:00.000Z`,
        freshness: 'fresh',
        confidence: 'high',
        limitations: 'Single metro check.',
        recordedBy: trendOrg.principal.displayName,
        origin: 'analyst_verified_manual',
      },
      {
        id: `obs_d5_proxy_${u}`,
        channel: 'amazon_india',
        channelLabel: 'Amazon India',
        category: 'marketplace',
        status: 'observed',
        signalNature: 'catalog_presence',
        summary: 'Automated public index spotted 12 hydration pack listings on Amazon India.',
        sourceName: 'Public Search Index',
        sourceUrl: 'https://www.amazon.in/hydroroot-labs',
        observedAt: `${commProxyDate}T11:00:00.000Z`,
        freshness: 'fresh',
        confidence: 'medium',
        limitations: 'Public catalog proxy only.',
        recordedBy: 'Automated Scanner',
        origin: 'live_public_scan',
      },
    ],
    scanStatus: 'scanned',
    version: 1,
    createdBy: trendOrg.principal.userId,
    updatedAt: `${commProxyDate}T11:00:00.000Z`,
  });

  const trendRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: trendOrg.signedToken,
    })
  );
  assert.equal(trendRes.status, 200);
  const trendData = await trendRes.json();

  // Verify categorical convictionTimeline entries
  assert.ok(
    Array.isArray(trendData.trends.convictionTimeline) &&
      trendData.trends.convictionTimeline.length >= 2,
    `Expected trends.convictionTimeline.length >= 2, got ${trendData.trends.convictionTimeline?.length}`
  );
  assert.equal(trendData.trends.convictionTimeline.length, 3);
  assert.deepEqual(
    trendData.trends.convictionTimeline.map((e) => ({ date: e.date, conviction: e.conviction })),
    [
      { date: lowDate, conviction: 'Low' },
      { date: medDate, conviction: 'Medium' },
      { date: highDate, conviction: 'High' },
    ]
  );
  for (const entry of trendData.trends.convictionTimeline) {
    assert.equal(entry.thesisId, thTrends.id);
    assert.equal(entry.thesisTitle, thTrends.title);
    assert.ok(entry.note.length > 0);
  }

  // Verify point.convictionTier preserves 'Low' | 'Medium' | 'High' while NEVER fabricating 85 / 62 / 35
  const pointByDate = new Map(trendData.trends.points.map((p) => [p.date, p]));
  const ptBase = pointByDate.get(baseDate);
  const ptLow = pointByDate.get(lowDate);
  const ptMed = pointByDate.get(medDate);
  const ptHigh = pointByDate.get(highDate);
  const ptCommManual = pointByDate.get(commManualDate);
  const ptCommProxy = pointByDate.get(commProxyDate);
  const ptEvo = pointByDate.get(evoDate);

  assert.ok(ptBase, 'Expected baseline numeric snapshot point');
  assert.equal(typeof ptBase.convictionScore, 'number');
  assert.equal(typeof ptBase.evidenceStrengthScore, 'number');
  assert.equal(ptBase.convictionTier, null);

  for (const [pt, expectedTier, label] of [
    [ptLow, 'Low', lowDate],
    [ptMed, 'Medium', medDate],
    [ptHigh, 'High', highDate],
  ]) {
    assert.ok(pt, `Expected categorical conviction trend point on ${label}`);
    assert.equal(pt.convictionTier, expectedTier);
    assert.equal(
      pt.convictionScore,
      null,
      `Date ${label} with only categorical "${expectedTier}" log MUST have convictionScore === null (never fabricated 85/62/35)`
    );
    assert.notEqual(pt.convictionScore, 85);
    assert.notEqual(pt.convictionScore, 62);
    assert.notEqual(pt.convictionScore, 35);
    assert.equal(
      pt.evidenceStrengthScore,
      null,
      `Date ${label} with only categorical conviction log must have evidenceStrengthScore === null`
    );
  }

  // Verify monitoring event & commercial check dates have evidenceStrengthScore === null (no synthetic category constants!)
  for (const [pt, label] of [
    [ptCommManual, `analyst_verified commercial check (${commManualDate})`],
    [ptCommProxy, `public_proxy commercial check (${commProxyDate})`],
    [ptEvo, `monitoring event (${evoDate})`],
  ]) {
    assert.ok(pt, `Expected trend point for ${label}`);
    assert.equal(
      pt.evidenceStrengthScore,
      null,
      `${label} MUST have evidenceStrengthScore === null (never synthetic category constants)`
    );
    assert.equal(pt.convictionScore, null, `${label} MUST have convictionScore === null`);
    assert.equal(pt.convictionTier, null, `${label} MUST have convictionTier === null`);
  }

  // Verify hasNumericTrendSeries === false when only 1 numeric baseline exists alongside categorical/event dates
  assert.equal(trendData.trends.hasSufficientHistory, true);
  assert.equal(
    trendData.trends.hasNumericTrendSeries,
    false,
    '1 numeric baseline + categorical conviction logs / events must report hasNumericTrendSeries === false'
  );
  assert.equal(
    trendData.trends.points.filter((p) => p.convictionScore !== null).length,
    1
  );
  assert.equal(
    trendData.trends.points.filter((p) => p.evidenceStrengthScore !== null).length,
    1
  );

  // --- PART 3: Explicit "aging" Count in evidence_freshness Sublabel (2022 in 2026) ---
  const agingOrg = await registerUserAndOrg({
    email: `aging_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Freshness Auditor D5',
    orgName: `Aging Evidence Org ${u}`,
  });

  const thAging = buildPrivateThesis({
    id: `th_aging_${u}`,
    orgId: agingOrg.principal.orgId,
    title: 'Indian Artisanal Dairy & Fermented Foods',
    industry: 'Artisanal Dairy',
    preparedDate: '2026-06-01',
    updatedAt: '2026-06-01T10:00:00.000Z',
    versionHistory: [],
    companies: [],
    evidenceRegister: [
      {
        id: `EV_AG_FRESH_${u}`,
        claim: 'FY2025 organised paneer & probiotic curd share rose 28%.',
        source: 'MCA Statutory Filing',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
      {
        id: `EV_AG_AGING1_${u}`,
        claim: '2022 urban cold-chain last-mile delivery benchmark.',
        source: 'Cold-Chain Industry Study',
        period: '2022',
        tag: 'S',
        status: 'verified',
      },
      {
        id: `EV_AG_STALE_${u}`,
        claim: 'Legacy 2018 dairy cooperative distribution handbook.',
        source: 'Archive Cooperative Report',
        period: '2018',
        tag: 'S',
        status: 'unverified',
      },
    ],
  });
  await saveOrgThesis(agingOrg.principal, thAging);

  // Explicit 2026 reference clock: FY2025 -> fresh (age 1), 2022 -> aging (age 4), 2018 -> stale (age 8)
  const agingData = await getDashboardIntelligence(agingOrg.principal, {
    range: '90d',
    now: new Date('2026-06-15T12:00:00.000Z'),
  });
  const agingFreshnessKpi = kpiByKey(agingData, 'evidence_freshness');
  assert.equal(agingFreshnessKpi.value, 33, 'Expected 1/3 fresh dated sources -> 33%');
  assert.equal(agingFreshnessKpi.displayValue, '33%');
  assert.equal(
    agingFreshnessKpi.sublabel,
    '1/3 fresh · 1 aging · 1 stale',
    'evidence_freshness sublabel MUST explicitly show aging count alongside fresh and stale'
  );
  assert.match(agingFreshnessKpi.sublabel, /\b1 aging\b/);
  assert.match(agingFreshnessKpi.sublabel, /\b1 stale\b/);

  // --- PART 4: listDomainRecordsBatch Strict restricted_room_id ACL Across All 4 Record Types ---
  const batchAdmin = await registerUserAndOrg({
    email: `batch_admin_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Batch ACL Admin D5',
    orgName: `Batch ACL Org ${u}`,
  });

  await inviteOrgMember(batchAdmin.principal, {
    email: `batch_partner_${u}@sauce-test.vc`,
    displayName: 'Batch IC Partner D5',
    role: 'partner',
    restrictedRoomIds: ['room_ic_confidential'], // Has IC room, lacks room_board_sensitive
    temporaryPassword: 'PartnerPassword!2026',
  });
  const batchPartner = await loginWithPassword({
    email: `batch_partner_${u}@sauce-test.vc`,
    password: 'PartnerPassword!2026',
  });

  await inviteOrgMember(batchAdmin.principal, {
    email: `batch_analyst_${u}@sauce-test.vc`,
    displayName: 'Batch Standard Analyst D5',
    role: 'analyst',
    restrictedRoomIds: [], // No restricted rooms at all
    temporaryPassword: 'AnalystPassword!2026',
  });
  const batchAnalyst = await loginWithPassword({
    email: `batch_analyst_${u}@sauce-test.vc`,
    password: 'AnalystPassword!2026',
  });

  const batchOutsider = await registerUserAndOrg({
    email: `batch_outsider_${u}@rival-fund.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Batch Outsider D5',
    orgName: `Batch Outsider Org ${u}`,
  });

  const allFourRecordTypes = [
    THESIS_RECORD_TYPE,
    COMMERCIAL_SIGNAL_RECORD_TYPE,
    DEAL_ROOM_RECORD_TYPE,
    TRACKER_RECORD_TYPE,
  ];
  assert.deepEqual(allFourRecordTypes, [
    'investment_thesis',
    'commercial_signal_profile',
    'deal_room',
    'thesis_tracker',
  ]);

  // Seed 3 records (open, room_ic_confidential, room_board_sensitive) for EACH of the 4 record types
  for (const rt of allFourRecordTypes) {
    await upsertDomainRecord(batchAdmin.principal, rt, `open_${rt}_${u}`, {
      marker: `OPEN_${rt}_${u}`,
    });
    await upsertDomainRecord(
      batchAdmin.principal,
      rt,
      `ic_${rt}_${u}`,
      { marker: `IC_${rt}_${u}` },
      'room_ic_confidential'
    );
    await upsertDomainRecord(
      batchAdmin.principal,
      rt,
      `board_${rt}_${u}`,
      { marker: `BOARD_${rt}_${u}` },
      'room_board_sensitive'
    );
  }

  // Single batched query per principal — verify strict ACL across all 4 record types
  const [adminBatch, partnerBatch, analystBatch, outsiderBatch] = await Promise.all([
    listDomainRecordsBatch(batchAdmin.principal, allFourRecordTypes),
    listDomainRecordsBatch(batchPartner.principal, allFourRecordTypes),
    listDomainRecordsBatch(batchAnalyst.principal, allFourRecordTypes),
    listDomainRecordsBatch(batchOutsider.principal, allFourRecordTypes),
  ]);

  for (const rt of allFourRecordTypes) {
    const adminKeys = new Set((adminBatch[rt] ?? []).map((r) => r.entityKey));
    const partnerKeys = new Set((partnerBatch[rt] ?? []).map((r) => r.entityKey));
    const analystKeys = new Set((analystBatch[rt] ?? []).map((r) => r.entityKey));
    const outsiderKeys = new Set((outsiderBatch[rt] ?? []).map((r) => r.entityKey));

    // Admin sees all 3 tiers (open + ic + board)
    assert.equal(adminKeys.has(`open_${rt}_${u}`), true, `Admin must see open ${rt}`);
    assert.equal(adminKeys.has(`ic_${rt}_${u}`), true, `Admin must see room_ic_confidential ${rt}`);
    assert.equal(adminKeys.has(`board_${rt}_${u}`), true, `Admin must see room_board_sensitive ${rt}`);

    // Partner with room_ic_confidential sees open + ic, NEVER room_board_sensitive
    assert.equal(partnerKeys.has(`open_${rt}_${u}`), true, `Partner must see open ${rt}`);
    assert.equal(partnerKeys.has(`ic_${rt}_${u}`), true, `Partner must see permitted room_ic_confidential ${rt}`);
    assert.equal(
      partnerKeys.has(`board_${rt}_${u}`),
      false,
      `Partner MUST NOT see restricted room_board_sensitive ${rt} via listDomainRecordsBatch`
    );

    // Analyst with [] restrictedRoomIds sees ONLY open, NEVER ic or board
    assert.equal(analystKeys.has(`open_${rt}_${u}`), true, `Analyst must see open ${rt}`);
    assert.equal(
      analystKeys.has(`ic_${rt}_${u}`),
      false,
      `Analyst MUST NOT see room_ic_confidential ${rt} via listDomainRecordsBatch`
    );
    assert.equal(
      analystKeys.has(`board_${rt}_${u}`),
      false,
      `Analyst MUST NOT see room_board_sensitive ${rt} via listDomainRecordsBatch`
    );

    // Cross-tenant outsider sees ZERO Org A records across all 4 types
    assert.equal(outsiderKeys.size, 0, `Cross-tenant outsider must see 0 ${rt} records from Org A`);
  }

  // --- PART 5: Server-Timing Header, Scoped TTL Cache Hit, ?refresh=1 Bypass & Instant Cache Invalidation ---
  const cacheOrg = await registerUserAndOrg({
    email: `cache_${u}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Cache Perf Partner D5',
    orgName: `Cache Perf Org ${u}`,
  });

  const thCache1 = buildPrivateThesis({
    id: `th_cache1_${u}`,
    orgId: cacheOrg.principal.orgId,
    title: `Cache Baseline Thesis ${u}`,
    industry: 'Specialty Condiments',
    preparedDate: daysAgoDate(4),
    updatedAt: daysAgoIso(4),
    companies: [],
    versionHistory: [],
    evidenceRegister: [
      {
        id: `EV_CACHE1_${u}`,
        claim: 'Artisanal sauces grew 33% YoY across quick-commerce.',
        source: 'FY25 Retail Audit',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
    ],
  });
  await saveOrgThesis(cacheOrg.principal, thCache1);

  const serverTimingPattern = /^dash;dur=(\d+(?:\.\d+)?)$/;

  // 5a. Cold call -> telemetry.cached === false + Server-Timing: dash;dur=...
  const coldRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(coldRes.status, 200);
  assert.equal(coldRes.headers.get('cache-control'), 'private, no-store');
  const coldTiming = coldRes.headers.get('server-timing');
  assert.ok(coldTiming, 'Cold response MUST include Server-Timing header');
  assert.match(coldTiming, serverTimingPattern);

  const coldData = await coldRes.json();
  assert.equal(coldData.telemetry?.cached, false, 'Initial cold call must report telemetry.cached === false');
  assert.equal(typeof coldData.telemetry?.computeMs, 'number');
  assert.ok(coldData.telemetry.computeMs >= 0);
  assert.equal(kpiByKey(coldData, 'active_theses').value, 1);

  // 5b. Repeat call -> scoped TTL cache HIT (telemetry.cached === true + fast warm latency)
  const warmT0 = performance.now();
  const warmRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  const warmWallMs = performance.now() - warmT0;
  assert.equal(warmRes.status, 200);
  assert.equal(warmRes.headers.get('cache-control'), 'private, no-store');
  const warmTiming = warmRes.headers.get('server-timing');
  assert.ok(warmTiming, 'Warm cached response MUST include Server-Timing header');
  const warmTimingMatch = serverTimingPattern.exec(warmTiming);
  assert.ok(warmTimingMatch, `Expected Server-Timing: dash;dur=..., got "${warmTiming}"`);
  const warmHeaderDurMs = Number(warmTimingMatch[1]);

  const warmData = await warmRes.json();
  assert.equal(warmData.telemetry?.cached, true, 'Repeat call within TTL must hit scoped cache');
  assert.equal(warmData.generatedAt, coldData.generatedAt, 'Warm cache hit must serve cached snapshot');
  assert.ok(
    warmHeaderDurMs < 50 && warmData.telemetry.computeMs < 50 && warmWallMs < 250,
    `Expected fast warm cache hit, got headerDur=${warmHeaderDurMs}ms computeMs=${warmData.telemetry.computeMs}ms wallMs=${warmWallMs.toFixed(1)}ms`
  );

  // 5c. ?refresh=1 bypasses cache (telemetry.cached === false) & refreshes cache
  const refreshRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d&refresh=1', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(refreshRes.status, 200);
  const refreshTiming = refreshRes.headers.get('server-timing');
  assert.ok(refreshTiming);
  assert.match(refreshTiming, serverTimingPattern);

  const refreshData = await refreshRes.json();
  assert.equal(
    refreshData.telemetry?.cached,
    false,
    '?refresh=1 MUST bypass the TTL cache and report telemetry.cached === false'
  );
  assert.equal(kpiByKey(refreshData, 'active_theses').value, 1);

  // Re-warm cache and confirm warm hit before testing instant invalidation
  const reWarmRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(reWarmRes.status, 200);
  assert.equal((await reWarmRes.json()).telemetry?.cached, true);

  // Warm an unrelated org's cache immediately before Org A write to verify per-org epoch isolation
  const unrelatedCold = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=30d', {
      signedToken: benchOrg.signedToken,
    })
  );
  assert.equal(unrelatedCold.status, 200);
  const unrelatedWarmBefore = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=30d', {
      signedToken: benchOrg.signedToken,
    })
  );
  assert.equal(unrelatedWarmBefore.status, 200);
  assert.equal((await unrelatedWarmBefore.json()).telemetry?.cached, true);

  // 5d. Instant cache invalidation when a new thesis is saved via saveOrgThesis
  const thCache2 = buildPrivateThesis({
    id: `th_cache2_${u}`,
    orgId: cacheOrg.principal.orgId,
    title: `Instant Invalidation Thesis ${u}`,
    industry: 'Premium Tea & Infusions',
    preparedDate: daysAgoDate(2),
    updatedAt: daysAgoIso(2),
    companies: [],
    versionHistory: [],
    evidenceRegister: [
      {
        id: `EV_CACHE2_${u}`,
        claim: 'Specialty tea subscriptions expanded 41% YoY in Tier-1 metros.',
        source: 'FY25 Primary Audit',
        period: 'FY2025',
        tag: 'V',
        status: 'verified',
      },
    ],
  });
  await saveOrgThesis(cacheOrg.principal, thCache2);

  // Next call WITHOUT ?refresh=1 and WITHOUT waiting for TTL must IMMEDIATELY reflect thCache2!
  const afterSaveThesisRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(afterSaveThesisRes.status, 200);
  assert.match(afterSaveThesisRes.headers.get('server-timing') ?? '', serverTimingPattern);
  const afterSaveThesisData = await afterSaveThesisRes.json();
  assert.equal(
    afterSaveThesisData.telemetry?.cached,
    false,
    'saveOrgThesis MUST instantaneously invalidate org dashboard cache'
  );
  assert.equal(
    kpiByKey(afterSaveThesisData, 'active_theses').value,
    2,
    'Post-saveOrgThesis dashboard call must immediately reflect 2 active theses with zero stale data'
  );
  assert.ok(
    afterSaveThesisData.portfolio.some((row) => row.id === thCache2.id),
    'Newly saved thesis must appear immediately in portfolio'
  );

  // Verify unrelated org cache stayed warm (strict per-org cache epoch isolation)
  const unrelatedStillWarmRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=30d', {
      signedToken: benchOrg.signedToken,
    })
  );
  assert.equal(unrelatedStillWarmRes.status, 200);
  assert.equal(
    (await unrelatedStillWarmRes.json()).telemetry?.cached,
    true,
    'Writing in Org A must not invalidate unrelated Org B cache'
  );

  // 5e. Re-warm cache, then verify instant invalidation via direct upsertDomainRecord (commercial signal profile)
  const preUpsertWarmRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(preUpsertWarmRes.status, 200);
  assert.equal((await preUpsertWarmRes.json()).telemetry?.cached, true);

  const cacheObsId = `obs_cache_inv_${u}`;
  await upsertDomainRecord(cacheOrg.principal, COMMERCIAL_SIGNAL_RECORD_TYPE, `cmp_cache_${u}`, {
    companyId: `cmp_cache_${u}`,
    companyName: `Nilgiri Craft Tea ${u}`,
    sector: 'Premium Tea & Infusions',
    geography: 'India',
    linkedThesisIds: [thCache2.id],
    observations: [
      {
        id: cacheObsId,
        channel: 'zepto',
        channelLabel: 'Zepto',
        category: 'qcommerce',
        status: 'observed',
        signalNature: 'organic_demand',
        summary: 'Analyst confirmed 5 loose-leaf tea SKUs live across Mumbai Zepto hubs.',
        sourceName: 'Analyst Zepto Check',
        sourceUrl: 'https://www.zeptonow.com/brand/nilgiri-craft-tea',
        observedAt: daysAgoIso(1),
        freshness: 'fresh',
        confidence: 'high',
        limitations: 'Mumbai hubs audited.',
        recordedBy: cacheOrg.principal.displayName,
        origin: 'analyst_verified_manual',
      },
    ],
    scanStatus: 'scanned',
    version: 1,
    createdBy: cacheOrg.principal.userId,
    updatedAt: daysAgoIso(1),
  });

  const afterUpsertRes = await dashboardGET(
    authReq('http://localhost/api/dashboard/intelligence?range=90d', {
      signedToken: cacheOrg.signedToken,
    })
  );
  assert.equal(afterUpsertRes.status, 200);
  assert.match(afterUpsertRes.headers.get('server-timing') ?? '', serverTimingPattern);
  const afterUpsertData = await afterUpsertRes.json();
  assert.equal(
    afterUpsertData.telemetry?.cached,
    false,
    'upsertDomainRecord MUST instantaneously invalidate org dashboard cache'
  );
  assert.ok(
    afterUpsertData.recentSignals.some((s) => s.id === `sig_cs_${cacheObsId}`),
    'Newly upserted commercial signal must appear immediately in recentSignals with zero stale data'
  );
});
