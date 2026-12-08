// Six-Product Architecture End-to-End Integration & Acceptance Test Suite
// Verifies Modules 1–6 (Thesis Tracker Hero + Commercial Signal Radar + Deal Intelligence
// + IC Financial Modelling + IC Pack & Exports + Security & Trust Centre),
// canonical shared company identity (zero duplicates), RBAC/tenant isolation,
// real document parsing, transparent formulas, and binary PDF/PPTX/XLSX exports.

import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';

import { parseAppRoute, buildAppHref } from '../src/lib/navigation/routes.ts';
import {
  registerUserAndOrg,
  inviteOrgMember,
  loginWithPassword,
  getSessionCookieName,
} from '../src/lib/platform/auth.ts';
import { listCompanyProfiles } from '../src/lib/radar/startupDiscoveryV4.ts';
import {
  computeIcFinancialModel,
  DEFAULT_FINANCIAL_MODEL_INPUTS,
} from '../src/lib/modules/financialModelling.ts';
import {
  GET as commGET,
  POST as commPOST,
} from '../src/app/api/commercial-signals/route.ts';
import {
  GET as dealGET,
  POST as dealPOST,
} from '../src/app/api/deal-intelligence/route.ts';
import {
  GET as finGET,
  POST as finPOST,
} from '../src/app/api/financial-models/route.ts';
import { GET as finExportGET } from '../src/app/api/financial-models/[id]/export/route.ts';
import {
  GET as packGET,
  POST as packPOST,
} from '../src/app/api/ic-packs/route.ts';
import { GET as packExportGET } from '../src/app/api/ic-packs/[id]/export/route.ts';
import { GET as securityGET } from '../src/app/api/security-posture/route.ts';

function authReq(url, { method = 'GET', signedToken, body } = {}) {
  const headers = new Headers();
  if (signedToken) headers.set('cookie', `${getSessionCookieName()}=${signedToken}`); headers.set('sec-fetch-site', 'same-origin');
  if (body !== undefined) headers.set('content-type', 'application/json');
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('M1. Six-module canonical routes & cross-module URL query context preservation', () => {
  const tracker = parseAppRoute('/thesis/tracker', new URLSearchParams('thesisId=ref_indian_kids_toys_2026_12_02'));
  assert.equal(tracker.view, 'tracker');
  assert.equal(tracker.thesisId, 'ref_indian_kids_toys_2026_12_02');

  const commHref = buildAppHref('commercial-signals', {
    companyId: 'cmp_123',
    companyName: 'Kiko Play',
    thesisId: 'th_1',
  });
  assert.equal(commHref, '/commercial-signals?companyId=cmp_123&company=Kiko+Play&thesisId=th_1');
  const parsedComm = parseAppRoute('/commercial-signals', new URLSearchParams(commHref.split('?')[1]));
  assert.equal(parsedComm.view, 'commercial-signals');
  assert.equal(parsedComm.companyId, 'cmp_123');
  assert.equal(parsedComm.companyName, 'Kiko Play');
  assert.equal(parsedComm.thesisId, 'th_1');

  for (const [path, expectedView] of [
    ['/deal-intelligence', 'deal-intelligence'],
    ['/financial-modelling', 'financial-modelling'],
    ['/ic-pack', 'ic-pack'],
    ['/security', 'security'],
  ]) {
    assert.equal(parseAppRoute(path).view, expectedView);
  }
});

test('M2–M5. End-to-end shared company lifecycle across Commercial Signals, Deal Room, Financial Model & IC Pack + RBAC/Isolation', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const brandName = `Kora Botanics ${uniq}`;

  const orgA = await registerUserAndOrg({
    email: `partner_m_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Partner A',
    orgName: `Sauce OS ${uniq}`,
  });

  await inviteOrgMember(orgA.principal, {
    email: `viewer_m_${uniq}@sauce-test.vc`,
    displayName: 'Viewer LP',
    role: 'viewer',
    temporaryPassword: 'ViewerPassword!2026',
  });
  const viewerA = await loginWithPassword({
    email: `viewer_m_${uniq}@sauce-test.vc`,
    password: 'ViewerPassword!2026',
  });

  const orgB = await registerUserAndOrg({
    email: `outsider_m_${uniq}@other-fund.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Other Fund',
    orgName: `Other Fund ${uniq}`,
  });

  // --- MODULE 2: Commercial Signal Radar (independent entry + analyst observation + RBAC + 409) ---
  const viewerBlockedComm = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: viewerA.signedToken,
      body: {
        action: 'add_observation',
        companyName: brandName,
        channel: 'blinkit',
        summary: 'Blocked viewer attempt',
        sourceName: 'Test',
      },
    })
  );
  assert.equal(viewerBlockedComm.status, 403, 'Viewer must be blocked from mutating Commercial Signals');

  const obsRes = await commPOST(
    authReq('http://localhost/api/commercial-signals', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        action: 'add_observation',
        companyName: brandName,
        sector: 'Personal Care',
        channel: 'blinkit',
        status: 'observed',
        evidenceMetric: '12 SKUs live in Bengaluru Koramangala',
        summary: 'Verified 12 active SKUs on Blinkit with 15-min delivery SLA.',
        sourceName: 'Manual Blinkit App Verification',
        confidence: 'high',
        thesisId: 'ref_indian_kids_toys_2026_12_02',
      },
    })
  );
  assert.equal(obsRes.status, 200);
  const obsData = await obsRes.json();
  assert.ok(obsData.profile.companyId);
  assert.ok(obsData.storageDurability);
  const canonicalCompanyId = obsData.profile.companyId;

  // Tenant isolation on Commercial Signal Radar
  const outsiderCommRes = await commGET(
    authReq(`http://localhost/api/commercial-signals?companyId=${encodeURIComponent(canonicalCompanyId)}`, {
      signedToken: orgB.signedToken,
    })
  );
  const outsiderComm = await outsiderCommRes.json();
  assert.equal(outsiderComm.profile, null, 'Other org must not read Org A commercial signals');

  // --- MODULE 3: Deal Intelligence (standalone Deal Room reusing SAME canonical companyId, real XLSX + Text contradiction detection!) ---
  const createDealRes = await dealPOST(
    authReq('http://localhost/api/deal-intelligence', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        action: 'create',
        companyName: brandName,
        sector: 'Personal Care',
        stage: 'Seed',
      },
    })
  );
  assert.equal(createDealRes.status, 201);
  const { dealRoom: deal1 } = await createDealRes.json();
  assert.equal(
    deal1.companyId,
    canonicalCompanyId,
    'Deal Intelligence MUST reuse canonical companyId from Commercial Signal Radar without duplicating company!'
  );

  // Verify ONLY ONE canonical company profile exists in Org A for brandName
  const orgCompanies = await listCompanyProfiles(orgA.principal);
  const matchingBrands = orgCompanies.filter((c) => c.companyName === brandName);
  assert.equal(matchingBrands.length, 1, 'Shared intelligence layer must never duplicate canonical company records');

  // 1) Ingest Pitch Deck text (claims 64% gross margin, ₹22 cr ARR, ₹65 cr pre-money)
  const deckIngestRes = await dealPOST(
    authReq('http://localhost/api/deal-intelligence', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        action: 'ingest_text',
        dealId: deal1.id,
        kind: 'pitch_deck',
        name: 'Kora-Seed-Deck.txt',
        rawText:
          'Slide 5\nAnnualised Revenue ₹22 cr with Brand Gross Margin 64% and AOV ₹890.\nSlide 11\nRaising ₹5 cr at Pre-Money Valuation ₹65 cr.',
      },
    })
  );
  assert.equal(deckIngestRes.status, 200);
  const deckData = await deckIngestRes.json();
  assert.ok(deckData.newlyExtractedCount >= 4);
  assert.equal(deckData.deduplicated, false);

  // Re-uploading identical content must be deduplicated cleanly
  const dupDeckRes = await dealPOST(
    authReq('http://localhost/api/deal-intelligence', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        action: 'ingest_text',
        dealId: deal1.id,
        kind: 'pitch_deck',
        name: 'Kora-Seed-Deck.txt',
        rawText:
          'Slide 5\nAnnualised Revenue ₹22 cr with Brand Gross Margin 64% and AOV ₹890.\nSlide 11\nRaising ₹5 cr at Pre-Money Valuation ₹65 cr.',
      },
    })
  );
  const dupDeck = await dupDeckRes.json();
  assert.equal(dupDeck.deduplicated, true, 'Identical document upload must be idempotently deduplicated');

  // 2) Ingest a REAL binary XLSX MIS workbook via multipart/form-data (Gross Margin 46% -> triggers contradiction!)
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('MIS_Summary');
  ws.addRow(['Metric', 'Observed Value']);
  ws.addRow(['Brand Gross Margin', '46%']);
  ws.addRow(['CAC Payback', '15 months']);
  ws.addRow(['12m Repeat Rate', '32%']);
  const xlsxBuf = Buffer.from(await wb.xlsx.writeBuffer());

  const form = new FormData();
  form.set('dealId', deal1.id);
  form.set('kind', 'mis_spreadsheet');
  form.set(
    'file',
    new File([xlsxBuf], 'Kora-FY26-MIS.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
  const uploadReq = new Request('http://localhost/api/deal-intelligence', {
    method: 'POST',
    headers: { cookie: `${getSessionCookieName()}=${orgA.signedToken}`, 'sec-fetch-site': 'same-origin' },
    body: form,
  });
  const misRes = await dealPOST(uploadReq);
  assert.equal(misRes.status, 200);
  const misData = await misRes.json();
  assert.ok(misData.dealRoom.contradictions.length >= 1, 'Deck 64% GM vs MIS 46% GM must flag contradiction');
  assert.ok(
    misData.dealRoom.extractedMetrics.some((m) => m.citation.location.startsWith('MIS_Summary!')),
    'Excel MIS metrics must carry exact Sheet!Cell coordinates'
  );
  assert.ok(misData.dealRoom.diligenceQuestions.length >= 2);

  // Tenant isolation on Deal Room
  const outsiderDeal = await dealGET(
    authReq(`http://localhost/api/deal-intelligence?dealId=${encodeURIComponent(deal1.id)}`, {
      signedToken: orgB.signedToken,
    })
  );
  assert.equal(outsiderDeal.status, 404, 'Other org must get 404 on Org A Deal Room');

  // --- MODULE 4: IC Financial Modelling (Transparent Math + Live Formula XLSX) ---
  const pureCalc = computeIcFinancialModel(
    {
      ...DEFAULT_FINANCIAL_MODEL_INPUTS,
      investmentAmountCr: 5,
      preMoneyValuationCr: 55,
      currentAnnualRevenueCr: 15,
      revenueCagrPct: 60,
      futureDilutionPct: 40,
      exitMultiple: 4,
      exitMultipleBasis: 'revenue',
      holdingPeriodYears: 7,
      targetFundMoic: 5,
    },
    'Base'
  );
  assert.equal(pureCalc.activeScenario.postMoneyValuationCr, 60);
  assert.equal(pureCalc.activeScenario.entryOwnershipPct, 8.33);
  assert.equal(pureCalc.activeScenario.dilutedOwnershipPct, 5);
  assert.equal(pureCalc.scenarios.length, 4);
  assert.equal(pureCalc.cagrVsMultipleSensitivity.grid.length, 5);

  const finSaveRes = await finPOST(
    authReq('http://localhost/api/financial-models', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        title: `${brandName} — Seed IC Model`,
        companyId: canonicalCompanyId,
        companyName: brandName,
        linkedThesisId: 'ref_indian_kids_toys_2026_12_02',
        linkedDealId: deal1.id,
        inputs: {
          investmentAmountCr: 5,
          preMoneyValuationCr: 65,
          currentAnnualRevenueCr: 22,
          grossMarginPct: 46,
          revenueCagrPct: 55,
          futureDilutionPct: 40,
          exitMultiple: 4,
          holdingPeriodYears: 7,
        },
        provenance: [
          { field: 'currentAnnualRevenueCr', tag: 'company_reported', originNote: 'Kora-Seed-Deck.txt Slide 5' },
        ],
      },
    })
  );
  assert.equal(finSaveRes.status, 201);
  const { model: savedModel } = await finSaveRes.json();

  // Export live formula XLSX & verify real Excel formulas exist inside cells!
  const finXlsxRes = await finExportGET(
    authReq(`http://localhost/api/financial-models/${savedModel.id}/export`, {
      signedToken: orgA.signedToken,
    }),
    { params: Promise.resolve({ id: savedModel.id }) }
  );
  assert.equal(finXlsxRes.status, 200);
  const exportedWb = new ExcelJS.Workbook();
  await exportedWb.xlsx.load(Buffer.from(await finXlsxRes.arrayBuffer()));
  assert.equal(exportedWb.worksheets.length, 6, 'Financial workbook must contain all 6 formula tabs');
  const postMoneyCell = exportedWb.getWorksheet('1_Assumptions')?.getCell('B17')?.value;
  assert.ok(
    typeof postMoneyCell === 'object' && postMoneyCell !== null && 'formula' in postMoneyCell,
    'Post-Money cell must be a real live Excel formula, not a static number'
  );

  // --- MODULE 5: IC Pack & Exports (Assembled from all modules + 3 real binary downloads + history) ---
  const packCreateRes = await packPOST(
    authReq('http://localhost/api/ic-packs', {
      method: 'POST',
      signedToken: orgA.signedToken,
      body: {
        companyId: canonicalCompanyId,
        companyName: brandName,
        linkedThesisId: 'ref_indian_kids_toys_2026_12_02',
        linkedDealId: deal1.id,
        linkedModelId: savedModel.id,
      },
    })
  );
  assert.equal(packCreateRes.status, 201);
  const { pack } = await packCreateRes.json();
  assert.ok(pack.sections.commercialSignals.includes('1/11'), 'IC Pack must pull persisted Commercial Signals');
  assert.ok(pack.sections.risks.includes('Contradiction'), 'IC Pack must surface Deal Intelligence contradictions');
  assert.ok(pack.sections.tractionAndUnitEconomics.includes('MOIC'), 'IC Pack must pull saved Financial Model outputs');

  // Download all 3 real binary deliverables
  const pdfRes = await packExportGET(
    authReq(`http://localhost/api/ic-packs/${pack.id}/export?format=preread-pdf`, {
      signedToken: orgA.signedToken,
    }),
    { params: Promise.resolve({ id: pack.id }) }
  );
  assert.equal(pdfRes.status, 200);
  const pdfHead = Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 5).toString('ascii');
  assert.equal(pdfHead, '%PDF-', 'Pre-Read export must be a real binary PDF');

  const pptxRes = await packExportGET(
    authReq(`http://localhost/api/ic-packs/${pack.id}/export?format=deck-pptx`, {
      signedToken: orgA.signedToken,
    }),
    { params: Promise.resolve({ id: pack.id }) }
  );
  assert.equal(pptxRes.status, 200);
  const pptxHead = Buffer.from(await pptxRes.arrayBuffer()).subarray(0, 2).toString('ascii');
  assert.equal(pptxHead, 'PK', '10-Slide IC Deck export must be a real binary PPTX (ZIP/OOXML)');

  const xlsxPackRes = await packExportGET(
    authReq(`http://localhost/api/ic-packs/${pack.id}/export?format=model-xlsx`, {
      signedToken: orgA.signedToken,
    }),
    { params: Promise.resolve({ id: pack.id }) }
  );
  assert.equal(xlsxPackRes.status, 200);
  const xlsxHead = Buffer.from(await xlsxPackRes.arrayBuffer()).subarray(0, 2).toString('ascii');
  assert.equal(xlsxHead, 'PK', 'Financial Workbook export must be a real binary XLSX');

  // Verify persisted exportHistory logged all 3 exports
  const packReload = await (
    await packGET(
      authReq(`http://localhost/api/ic-packs?packId=${encodeURIComponent(pack.id)}`, {
        signedToken: orgA.signedToken,
      })
    )
  ).json();
  assert.equal(packReload.pack.exportHistory.length, 3, 'Export history must persist all 3 downloads');

  // Verify Module 4 list also works cleanly
  const finList = await (
    await finGET(authReq('http://localhost/api/financial-models', { signedToken: orgA.signedToken }))
  ).json();
  assert.ok(finList.models.some((m) => m.id === savedModel.id));
});

test('M6. Security & Trust Centre reports truthful control classifications without unsupported E2EE/zero-training claims', async () => {
  const res = await securityGET(new Request('http://localhost/api/security-posture'));
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.controls) && data.controls.length >= 8);
  assert.ok(data.summaryCounts.implemented >= 4);
  assert.ok(data.summaryCounts.unconfigured >= 1, 'Must honestly disclose unconfigured controls (e.g., SSO/retention)');
  const encCtrl = data.controls.find((c) => c.id === 'ctrl_encryption');
  assert.ok(encCtrl && /NOT implemented/i.test(encCtrl.summary), 'Must never falsely claim client-side E2EE');
  assert.ok(
    data.aiProviderDisclosures.some((d) => /does NOT claim/i.test(d.dataHandlingDisclosure)),
    'Must truthfully disclose AI provider data handling without unsupported zero-retention guarantees'
  );
});
