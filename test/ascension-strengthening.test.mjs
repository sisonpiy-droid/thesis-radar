// Project Ascension — Pass 3 Adversarial Strengthening Regression Suite (AS-1 .. AS-5)
// Verifies every P0/P1 fix from Agents 1–8 without weakening any existing contract.

import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';

import {
  registerUserAndOrg,
  inviteOrgMember,
  loginWithPassword,
  resolvePrincipal,
  getSessionCookieName,
} from '../src/lib/platform/auth.ts';
import { getDb } from '../src/lib/platform/db.ts';
import {
  upsertDomainRecord,
  listAuditLogsForResource,
} from '../src/lib/platform/store.ts';
import { assertSafeExternalUrl } from '../src/lib/platform/ssrf.ts';
import {
  isSafeHttpUrl,
  sanitizeExportFilename,
  sanitizeSpreadsheetCell,
  validateUploadedFile,
} from '../src/lib/platform/uploadGuard.ts';
import { classifySourceFreshness, evaluateResearchQualityGateV5 } from '../src/lib/radar/researchQualityGateV5.ts';
import { applyMandateAndDevilsAdvocateVerdictGate } from '../src/lib/radar/assassinationEngine.ts';
import { deriveThesisStatus } from '../src/lib/radar/thesisTracker.ts';
import { killFlags } from '../src/lib/radar/sauce/lens.ts';
import { getToysReferenceCase } from '../src/lib/radar/toysReferenceCase.ts';
import { resolveOrCreateCanonicalCompany } from '../src/lib/modules/sharedIntelligence.ts';
import {
  selectAuthoritativeChannelObservation,
  computeObservationFreshness,
} from '../src/lib/modules/commercialSignals.ts';
import {
  computeIcFinancialModel,
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  sanitizeFinancialModelInputs,
} from '../src/lib/modules/financialModellingMath.ts';
import { generateFinancialModelXlsxBuffer } from '../src/lib/modules/financialModelling.ts';

import { POST as commPOST } from '../src/app/api/commercial-signals/route.ts';
import { POST as dealPOST } from '../src/app/api/deal-intelligence/route.ts';
import { POST as finPOST } from '../src/app/api/financial-models/route.ts';
import { GET as packGET, POST as packPOST } from '../src/app/api/ic-packs/route.ts';
import { GET as packExportGET } from '../src/app/api/ic-packs/[id]/export/route.ts';
import { GET as orgGET } from '../src/app/api/org/route.ts';
import { GET as secGET } from '../src/app/api/security-posture/route.ts';
import { POST as assistantPOST } from '../src/app/api/assistant/route.ts';
import { POST as webhookPOST } from '../src/app/api/webhook/route.ts';
import { POST as workerTickPOST } from '../src/app/api/worker/tick/route.ts';
import { createControlPlaneRun } from '../src/lib/platform/controlPlane.ts';

function authReq(url, { method = 'GET', signedToken, body, headers: extra } = {}) {
  const headers = new Headers(extra);
  if (signedToken) headers.set('cookie', `${getSessionCookieName()}=${signedToken}`); headers.set('sec-fetch-site', 'same-origin');
  if (body !== undefined) headers.set('content-type', 'application/json');
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('AS-1. Epistemic integrity, forecast freshness, killFlags unknown safety & tracker supporting catalyst guard', () => {
  // Forecast range 2019–2030 must classify by publication year (2019 -> stale), never future horizon 2030
  assert.equal(classifySourceFreshness('2019–2030 forecast', 2026), 'stale');
  assert.equal(classifySourceFreshness('FY2025', 2026), 'fresh');

  // killFlags #3 must return unknown when grossMarginPct is omitted (even if payback passes)
  const flags = killFlags({ paybackMonths: 10 });
  assert.equal(flags[2].state, 'unknown', 'Missing grossMarginPct must stay unknown, never clear');

  // Supporting high-materiality catalyst must NOT flip thesis status to challenged
  const baseThesis = getToysReferenceCase();
  const holdingTracker = {
    thesisId: baseThesis.id,
    conditions: {},
    catalysts: [],
    convictionLog: [],
    lastReviewedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const supportStatus = deriveThesisStatus({
    conditions: ['Toy margins compress below 45%'],
    record: holdingTracker,
    preparedDate: new Date().toISOString(),
    events: [
      {
        materiality: 'high',
        impactType: 'supports',
        createdAt: new Date().toISOString(),
        signalTitle: 'Positive Safe-Bucket Trigger',
        decisionImplication: 'Re-engage founder',
      },
    ],
  });
  assert.equal(supportStatus.state, 'holding');

  const challengeStatus = deriveThesisStatus({
    conditions: ['Toy margins compress below 45%'],
    record: holdingTracker,
    preparedDate: new Date().toISOString(),
    events: [
      {
        materiality: 'high',
        impactType: 'contradicts',
        createdAt: new Date().toISOString(),
        signalTitle: 'Regulatory Ban',
        decisionImplication: 'Re-underwrite immediately',
      },
    ],
  });
  assert.equal(challengeStatus.state, 'challenged');

  // Founder [F] claim tagged user_verified mentioning statutory keyword "FSSAI" in claim body must NOT count as statutory primary authority
  const fakeThesis = structuredClone(baseThesis);
  fakeThesis.evidenceRegister = [
    {
      id: 'EV-F1',
      claim: 'Founder claims FSSAI and BIS clearances are pending with 65% gross margin.',
      source: 'Founder Pitch Deck',
      period: '2026',
      tag: 'F',
      status: 'user_verified',
    },
  ];
  const qa = evaluateResearchQualityGateV5(fakeThesis);
  assert.equal(qa.primaryAuthorityPct, 0, '[F] claim with statutory keyword in body must yield 0% statutory authority');

  // Mandate veto gate forces not_investable regardless of raw assassination verdict
  const gated = applyMandateAndDevilsAdvocateVerdictGate({
    assassination: {
      ...(baseThesis.v4Assassination),
      investabilityVerdict: 'investable_high_conviction',
    },
    mandateAlignment: {
      ...(baseThesis.v5MandateAlignment),
      excludedByMandate: true,
      overallFitScore: 15,
      alignmentVerdict: 'outside_mandate',
    },
  });
  assert.equal(gated.effectiveVerdict, 'not_investable');
  assert.equal(gated.downgradedByMandate, true);
});

test('AS-2. Shared canonical company dedup & Commercial Signal Radar anti-XSS / manual-protection / unlink', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const org = await registerUserAndOrg({
    email: `as2_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Partner AS2',
    orgName: `Sauce AS2 ${uniq}`,
  });

  // Canonical entity strips legal suffixes & matches website hostname
  const c1 = await resolveOrCreateCanonicalCompany(org.principal, {
    companyName: `Nuvana Naturals ${uniq}`,
    websiteUrl: `https://nuvana-${uniq}.in`,
  });
  const c2 = await resolveOrCreateCanonicalCompany(org.principal, {
    companyName: `Nuvana Naturals ${uniq} Pvt Ltd`,
  });
  assert.ok(c1 && c2);
  assert.equal(c1.id, c2.id, 'Legal suffix variation must resolve to single canonical companyId');

  // XSS javascript: URL rejected with 400
  const xssRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'add_observation',
        companyName: c1.companyName,
        channel: 'amazon_india',
        summary: 'Attempted XSS link',
        sourceName: 'Test',
        sourceUrl: 'javascript:alert(1)',
      },
    })
  );
  assert.equal(xssRes.status, 400);

  // Invalid channel enum rejected with 400
  const badEnumRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'add_observation',
        companyName: c1.companyName,
        channel: 'not_a_real_channel',
        summary: 'Bad channel',
        sourceName: 'Test',
      },
    })
  );
  assert.equal(badEnumRes.status, 400);

  // Manual verified observation is protected against newer automated not_found_publicly scan
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 3600_000).toISOString();
  const authObs = selectAuthoritativeChannelObservation(
    [
      {
        id: 'auto_1',
        channel: 'blinkit',
        category: 'quick_commerce',
        status: 'not_found_publicly',
        origin: 'live_public_scan',
        summary: 'Not indexed publicly',
        sourceName: 'Search',
        observedAt: now,
        confidence: 'low',
        limitations: 'Public index only',
      },
      {
        id: 'man_1',
        channel: 'blinkit',
        category: 'quick_commerce',
        status: 'observed',
        origin: 'analyst_verified_manual',
        summary: 'Verified 10 SKUs in app',
        sourceName: 'Analyst App Check',
        observedAt: earlier,
        confidence: 'high',
        limitations: 'Single pin code',
      },
    ],
    'blinkit'
  );
  assert.equal(authObs?.id, 'man_1', 'Non-stale analyst manual verification must not be overwritten by empty auto-scan');
  assert.equal(
    computeObservationFreshness({ observedAt: earlier, category: 'quick_commerce', channel: 'blinkit' }),
    'fresh'
  );

  // Add valid observation, link thesis, then unlink thesis
  const addRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'add_observation',
        companyName: c1.companyName,
        channel: 'nykaa',
        status: 'observed',
        summary: 'Verified storefront on Nykaa',
        sourceName: 'Analyst Check',
        sourceUrl: 'https://www.nykaa.com/brands/test',
        confidence: 'high',
      },
    })
  );
  assert.equal(addRes.status, 200);
  const linkRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'link_thesis',
        companyId: c1.id,
        thesisId: 'ref_indian_kids_toys_2026_12_02',
      },
    })
  );
  assert.equal(linkRes.status, 200);
  const linked = await linkRes.json();
  assert.ok(linked.profile.linkedThesisIds.includes('ref_indian_kids_toys_2026_12_02'));

  const unlinkRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'unlink_thesis',
        companyId: c1.id,
        thesisId: 'ref_indian_kids_toys_2026_12_02',
      },
    })
  );
  assert.equal(unlinkRes.status, 200);
  const unlinked = await unlinkRes.json();
  assert.equal(unlinked.profile.linkedThesisIds.includes('ref_indian_kids_toys_2026_12_02'), false);
});

test('AS-3. Deal Intelligence DOCX + Excel %/formula parsing, regex accuracy, smart period reconciliation & Pre-Read preservation', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const org = await registerUserAndOrg({
    email: `as3_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Partner AS3',
    orgName: `Sauce AS3 ${uniq}`,
  });

  const createRes = await dealPOST(
    authReq('http://localhost/api/deal-intelligence', {
      method: 'POST',
      signedToken: org.signedToken,
      body: { action: 'create', companyName: `Solis Care ${uniq}`, sector: 'Personal Care', stage: 'Seed' },
    })
  );
  assert.equal(createRes.status, 201);
  const { dealRoom } = await createRes.json();

  // Reject spoofed/unsupported file extension (.xls) with 415
  const badForm = new FormData();
  badForm.set('dealId', dealRoom.id);
  badForm.set('kind', 'mis_spreadsheet');
  badForm.set('file', new File([Buffer.from('dummy')], 'legacy.xls', { type: 'application/vnd.ms-excel' }));
  const xlsReject = await dealPOST(
    new Request('http://localhost/api/deal-intelligence', {
      method: 'POST',
      headers: { cookie: `${getSessionCookieName()}=${org.signedToken}`, 'sec-fetch-site': 'same-origin' },
      body: badForm,
    })
  );
  assert.equal(xlsReject.status, 415);

  // Build REAL binary .docx via JSZip with FY25 actual + non-GM grams noise + YoY growth noise
  const docxZip = new JSZip();
  docxZip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>FY25 Actuals: Annualised Revenue ₹14 cr and Brand Gross Margin 54%.</w:t></w:r></w:p>
        <w:p><w:r><w:t>Hero SKU is a 250 gm pack at 30% off promo. AOV grew 55% YoY to ₹1,450.</w:t></w:r></w:p>
      </w:body>
    </w:document>`
  );
  const docxBuf = await docxZip.generateAsync({ type: 'nodebuffer' });
  const docxForm = new FormData();
  docxForm.set('dealId', dealRoom.id);
  docxForm.set('kind', 'founder_call_notes');
  docxForm.set(
    'file',
    new File([docxBuf], 'Founder-Call-Notes.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    })
  );
  const docxRes = await dealPOST(
    new Request('http://localhost/api/deal-intelligence', {
      method: 'POST',
      headers: { cookie: `${getSessionCookieName()}=${org.signedToken}`, 'sec-fetch-site': 'same-origin' },
      body: docxForm,
    })
  );
  assert.equal(docxRes.status, 200);
  const docxData = await docxRes.json();
  const gmExtracted = docxData.dealRoom.extractedMetrics.filter((m) => m.metricKey === 'gross_margin_pct');
  assert.ok(gmExtracted.some((m) => m.value === 54), 'DOCX should extract Brand Gross Margin 54%');
  assert.equal(gmExtracted.some((m) => m.value === 30), false, '250 gm pack 30% off must NEVER extract as Gross Margin');
  const aovExtracted = docxData.dealRoom.extractedMetrics.find((m) => m.metricKey === 'aov_inr');
  assert.equal(aovExtracted?.value, 1450, 'Comma-formatted ₹1,450 AOV must extract cleanly, ignoring YoY 55%');

  // Gate 5 must stay unknown when repeat rate is missing (never auto-pass!)
  const gate5 = docxData.dealRoom.mandateEvaluation.find((g) => /Repeat/i.test(g.gate));
  assert.equal(gate5?.status, 'unknown', 'Repeat gate must stay unknown when repeat data is missing');

  // Partner edits Pre-Read -> subsequent XLSX upload MUST preserve human edit and set partnerPreReadStale
  const editRes = await dealPOST(
    authReq('http://localhost/api/deal-intelligence', {
      method: 'POST',
      signedToken: org.signedToken,
      body: {
        action: 'update_preread',
        dealId: dealRoom.id,
        expectedVersion: docxData.dealRoom.version,
        executiveTakeaway: 'Partner Custom IC Note — keep intact across uploads.',
        strengths: ['Strong clinical positioning'],
        concerns: ['Need audited cohort dump'],
      },
    })
  );
  assert.equal(editRes.status, 200);

  // Build real XLSX with numeric % numFmt (0.58 formatted as '0.0%') and FY26 period (different period -> NOT a false contradiction!)
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('MIS_FY26');
  ws.addRow(['Metric', 'FY26']);
  const r2 = ws.addRow(['Brand Gross Margin', 0.58]);
  r2.getCell(2).numFmt = '0.0%';
  const r3 = ws.addRow(['Annualised Revenue (INR Cr)', 24]);
  r3.getCell(2).numFmt = '#,##0.0';
  const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());
  const xlsxForm = new FormData();
  xlsxForm.set('dealId', dealRoom.id);
  xlsxForm.set('kind', 'mis_spreadsheet');
  xlsxForm.set(
    'file',
    new File([xlsxBuf], 'Solis-FY26-MIS.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const xlsxRes = await dealPOST(
    new Request('http://localhost/api/deal-intelligence', {
      method: 'POST',
      headers: { cookie: `${getSessionCookieName()}=${org.signedToken}`, 'sec-fetch-site': 'same-origin' },
      body: xlsxForm,
    })
  );
  assert.equal(xlsxRes.status, 200);
  const afterXlsx = await xlsxRes.json();
  assert.ok(
    afterXlsx.dealRoom.extractedMetrics.some((m) => m.metricKey === 'gross_margin_pct' && m.value === 58),
    'Excel numeric % numFmt cell (0.58 as 0.0%) must extract as 58%'
  );
  assert.equal(
    afterXlsx.dealRoom.partnerPreRead.executiveTakeaway,
    'Partner Custom IC Note — keep intact across uploads.',
    'Subsequent document upload must NEVER overwrite human-edited Partner Pre-Read'
  );
  assert.equal(afterXlsx.dealRoom.partnerPreReadStale, true);
  // FY25 vs FY26 should not trigger a false HIGH contradiction on revenue/GM
  assert.equal(
    afterXlsx.dealRoom.contradictions.filter((c) => c.metricKey === 'annualised_revenue_cr').length,
    0,
    'Different fiscal periods (FY25 vs FY26) must not trigger false contradiction'
  );
});

test('AS-4. Financial modelling extreme monotonicity, negative EBITDA safety, Excel formula integrity & version-stable IC Pack exports', async () => {
  // Extreme inputs must preserve Bear <= Base <= Bull monotonicity
  const extreme = computeIcFinancialModel(
    sanitizeFinancialModelInputs({
      ...DEFAULT_FINANCIAL_MODEL_INPUTS,
      revenueCagrPct: 5,
      grossMarginPct: 10,
      exitMultiple: 1.0,
      futureDilutionPct: 75,
    }),
    'Base'
  );
  const [bear, base, bull] = extreme.scenarios;
  assert.ok(bear.revenueCagrPct <= base.revenueCagrPct && base.revenueCagrPct <= bull.revenueCagrPct);
  assert.ok(bear.grossMarginPct <= base.grossMarginPct && base.grossMarginPct <= bull.grossMarginPct);
  assert.ok(bear.exitMultiple <= base.exitMultiple && base.exitMultiple <= bull.exitMultiple);
  assert.ok(bear.futureDilutionPct >= base.futureDilutionPct && base.futureDilutionPct >= bull.futureDilutionPct);

  // Negative EBITDA on EBITDA multiple basis -> 0 MOIC, -100% IRR, null requiredExitRevenue (never 0)
  const negInputs = sanitizeFinancialModelInputs({
    ...DEFAULT_FINANCIAL_MODEL_INPUTS,
    exitMultipleBasis: 'ebitda',
    ebitdaMarginAtExitPct: -10,
  });
  const negCalc = computeIcFinancialModel(negInputs, 'Base');
  assert.equal(negCalc.activeScenario.exitValuationCr, 0);
  assert.equal(negCalc.activeScenario.moic, 0);
  assert.equal(negCalc.activeScenario.irrPct, -100);
  assert.equal(negCalc.activeScenario.requiredExitRevenueForTargetMoicCr, null);

  // Verify live Excel workbook has fullCalcOnLoad, cached results, zero #NUM!/#DIV/0! traps & 2 sensitivity matrices
  const xlsxBuf = await generateFinancialModelXlsxBuffer({
    id: 'fin_neg_test',
    title: '=SUM(1,2) Malicious Title',
    standalone: true,
    activeCase: 'Base',
    inputs: negInputs,
    provenance: [],
    computed: negCalc,
    version: 1,
    createdBy: 'u1',
    createdByName: 'Analyst',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxBuf);
  const xlsxZip = await JSZip.loadAsync(xlsxBuf);
  const wbXml = await xlsxZip.file('xl/workbook.xml').async('text');
  assert.ok(/fullCalcOnLoad="1"/.test(wbXml), 'Workbook XML must declare fullCalcOnLoad="1"');
  const s1 = wb.getWorksheet('1_Assumptions');
  assert.ok(String(s1.getCell('B1').value).startsWith("'="), 'Leading = in workbook text must be formula-injection sanitized');
  const s4 = wb.getWorksheet('4_Exit_Scenarios');
  assert.ok(String(s4.getCell('B3').value.formula).includes('1_Assumptions'), '4_Exit_Scenarios Base CAGR must link dynamically to Tab 1');
  assert.ok(String(s4.getCell('I3').value.formula).includes('IF('), 'IRR formula must guard H<=0 against #NUM!');
  const s5 = wb.getWorksheet('5_Sensitivity');
  let hasMatrix2 = false;
  s5.eachRow((r) => {
    if (String(r.getCell(1).value || '').includes('Pre-Money')) hasMatrix2 = true;
  });
  assert.equal(hasMatrix2, true, '5_Sensitivity must include Matrix #2 (Pre-Money Valuation x Dilution)');

  // IC Pack version stability across 3 read-only GET exports + HTTP 400 on invalid format
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const org = await registerUserAndOrg({
    email: `as4_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Partner AS4',
    orgName: `Sauce AS4 ${uniq}`,
  });

  const finRes = await finPOST(
    authReq('http://localhost/api/financial-models', {
      method: 'POST',
      signedToken: org.signedToken,
      body: { title: 'Test Model', standalone: true, activeCase: 'Bull', inputs: DEFAULT_FINANCIAL_MODEL_INPUTS },
    })
  );
  assert.equal(finRes.status, 201);
  const { model } = await finRes.json();

  const packRes = await packPOST(
    authReq('http://localhost/api/ic-packs', {
      method: 'POST',
      signedToken: org.signedToken,
      body: { companyName: `PackCo ${uniq}`, linkedModelId: model.id },
    })
  );
  assert.equal(packRes.status, 201);
  const { pack } = await packRes.json();
  assert.equal(pack.version, 1);
  assert.ok(pack.sections.tractionAndUnitEconomics.includes('Bull Case Model'), 'Must label Bull model honestly as Bull Case Model');

  // Invalid format must return 400
  const badFmt = await packExportGET(
    authReq(`http://localhost/api/ic-packs/${pack.id}/export?format=bogus`, { signedToken: org.signedToken }),
    { params: Promise.resolve({ id: pack.id }) }
  );
  assert.equal(badFmt.status, 400);

  // Download all 3 formats -> pack.version MUST remain 1 while exportHistory has 3 entries!
  for (const fmt of ['preread-pdf', 'deck-pptx', 'model-xlsx']) {
    const r = await packExportGET(
      authReq(`http://localhost/api/ic-packs/${pack.id}/export?format=${fmt}`, { signedToken: org.signedToken }),
      { params: Promise.resolve({ id: pack.id }) }
    );
    assert.equal(r.status, 200);
  }
  const reloaded = await (
    await packGET(authReq(`http://localhost/api/ic-packs?packId=${pack.id}`, { signedToken: org.signedToken }))
  ).json();
  assert.equal(reloaded.pack.version, 1, 'Read-only GET exports must NEVER bump pack.version');
  assert.equal(reloaded.pack.exportHistory.length, 3);

  const exportAudit = await listAuditLogsForResource(org.principal.orgId, 'ic_pack', pack.id, 10);
  assert.ok(exportAudit.length >= 3, 'Each IC Pack export must write an audit log row');
});

test('AS-5. Security, RBAC redaction, concurrent sessions, kv_bucket hygiene, worker isolation, SSRF & upload safety', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const orgA = await registerUserAndOrg({
    email: `as5_admin_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Admin A',
    orgName: `Org A ${uniq}`,
  });
  await inviteOrgMember(orgA.principal, {
    email: `as5_viewer_${uniq}@sauce-test.vc`,
    displayName: 'Viewer A',
    role: 'viewer',
    temporaryPassword: 'ViewerPassword!2026',
  });
  const orgB = await registerUserAndOrg({
    email: `as5_other_${uniq}@other-fund.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Admin B',
    orgName: `Org B ${uniq}`,
  });

  // Concurrent logins must preserve BOTH sessions
  const [login1, login2] = await Promise.all([
    loginWithPassword({ email: `as5_admin_${uniq}@sauce-test.vc`, password: 'StrongPassword!2026' }),
    loginWithPassword({ email: `as5_viewer_${uniq}@sauce-test.vc`, password: 'ViewerPassword!2026' }),
  ]);
  const [p1, p2] = await Promise.all([
    resolvePrincipal(authReq('http://localhost/api/auth/me', { signedToken: login1.signedToken })),
    resolvePrincipal(authReq('http://localhost/api/auth/me', { signedToken: login2.signedToken })),
  ]);
  assert.equal(p1.authenticated, true);
  assert.equal(p2.authenticated, true);

  // Zero kv_bucket duplication in domain_records
  const db = await getDb();
  const kvRows = await db.query(
    `SELECT COUNT(*) AS n FROM domain_records WHERE org_id = $1 AND record_type = 'kv_bucket'`,
    [orgA.principal.orgId]
  );
  assert.equal(Number(kvRows.rows[0].n), 0, 'Must never mirror normalized domain_records into kv_bucket');

  // Viewer & unauthenticated guest must NOT receive member emails or audit logs from /api/org or /api/security-posture
  const viewerOrg = await (
    await orgGET(authReq('http://localhost/api/org', { signedToken: login2.signedToken }))
  ).json();
  assert.equal(viewerOrg.directoryRestricted, true);
  assert.deepEqual(viewerOrg.members, []);
  assert.deepEqual(viewerOrg.auditLogs, []);

  const guestSec = await (await secGET(new Request('http://localhost/api/security-posture'))).json();
  assert.equal(guestSec.directoryRestricted, true);
  assert.deepEqual(guestSec.auditLogs, []);

  // Authenticated Viewer cannot launch Control Plane workflow via /api/assistant
  const assistRes = await assistantPOST(
    authReq('http://localhost/api/assistant', {
      method: 'POST',
      signedToken: login2.signedToken,
      body: {
        message: 'Run thesis generation for Indian snacking',
        launchWorkflowIfRequested: true,
      },
    })
  );
  const assistJson = await assistRes.json();
  assert.ok(!assistJson.launchedRun, 'Authenticated viewer must not launch Control Plane runs via /api/assistant');

  // Live webhook (!dryRun) fails closed without auth/secret
  const liveWhRes = await webhookPOST(
    authReq('http://localhost/api/webhook', {
      method: 'POST',
      body: { url: 'https://hooks.slack.com/services/T0/B0/X', format: 'slack', dryRun: false },
    })
  );
  assert.ok(liveWhRes.status === 401 || liveWhRes.status === 403 || liveWhRes.status === 400);

  // Worker tick from Org B must NEVER claim/return Org A's queued run
  const { run: runA } = await createControlPlaneRun(orgA.principal, {
    workflowType: 'thesis_generation',
    loopType: 'thesis_research',
    objective: 'Org A Private Run',
    approvalRequired: false,
    queueOnly: true,
    customSteps: [{ agentId: 'scout', handlerKey: 'noop_missing', name: 'Step 1', input: {} }],
  });
  const tickB = await workerTickPOST(
    authReq('http://localhost/api/worker/tick', { method: 'POST', signedToken: orgB.signedToken, body: {} })
  );
  assert.equal(tickB.status, 200);
  const tickBJson = await tickB.json();
  const leakedIds = [
    ...(tickBJson.claimedRunIds || []),
    ...(tickBJson.completedRunIds || []),
    ...(tickBJson.failedRunIds || []),
  ];
  assert.equal(leakedIds.includes(runA.id), false, 'Org B worker tick must never claim or leak Org A run IDs');

  // SSRF 0.0.0.0 block + URL / filename / spreadsheet / ZIP-bomb upload guards
  await assert.rejects(() => assertSafeExternalUrl('http://0.0.0.0/secret'), /SSRF|private|blocked|internal/i);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('https://sauce.vc/portfolio'), true);
  assert.equal(sanitizeExportFilename('../../etc/passwd\r\nX-Inject: 1').includes('..'), false);
  assert.equal(sanitizeSpreadsheetCell('=HYPERLINK("http://evil")').startsWith("'="), true);

  // Oversized uncompressed ZIP bomb (>25 MB) rejected with 413
  const bombZip = new JSZip();
  bombZip.file('word/document.xml', 'A'.repeat(26 * 1024 * 1024));
  const bombBuf = await bombZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  const bombRes = await validateUploadedFile({
    name: 'bomb.docx',
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: bombBuf.length,
    buffer: bombBuf,
  });
  assert.equal(bombRes.ok, false);
  assert.equal(bombRes.status, 413);
});
