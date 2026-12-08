// Phase 7 Production & Multi-User Hardening Regression Suite
// Verifies P0 DB Resilience, P1 Multi-User RBAC/ACL/Concurrency/Isolation,
// P2/P3 Investment Decision Workflow integrity, and Sauce.vc Workspace durability metadata.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import {
  getStorageDurabilityMeta,
  verifyDatabaseRoundTrip,
} from '../src/lib/platform/db.ts';
import {
  registerUserAndOrg,
  inviteOrgMember,
  loginWithPassword,
  getSessionCookieName,
} from '../src/lib/platform/auth.ts';
import {
  upsertDomainRecord,
  deleteDomainRecord,
  getDomainRecord,
} from '../src/lib/platform/store.ts';
import {
  setSessionThesisCacheContext,
  cacheSessionThesis,
  getCachedSessionThesis,
  mergeOrgThesesWithSessionCache,
  clearSessionThesisCache,
} from '../src/lib/navigation/sessionThesisCache.ts';
import { VC_DECISION_STAGES } from '../src/components/ThesisWorkspaceEnhancements.tsx';
import { GET as healthGET } from '../src/app/api/health/route.ts';
import { GET as orgGET } from '../src/app/api/org/route.ts';
import { POST as thesesPOST } from '../src/app/api/theses/route.ts';
import { GET as thesisByIdGET, PATCH as thesisByIdPATCH } from '../src/app/api/theses/[id]/route.ts';
import { POST as fundDnaPOST } from '../src/app/api/fund-dna/route.ts';
import { POST as saucePOST } from '../src/app/api/sauce/route.ts';
import { POST as evidencePOST } from '../src/app/api/evidence/route.ts';
import { POST as memoryPOST } from '../src/app/api/memory/route.ts';
import { POST as outcomesPOST } from '../src/app/api/outcomes/route.ts';
import { POST as streamPOST } from '../src/app/api/theses/stream/route.ts';
import { getToysReferenceCase } from '../src/lib/radar/toysReferenceCase.ts';

function makeAuthReq(url, { method = 'GET', signedToken, body } = {}) {
  const headers = new Headers();
  if (signedToken) headers.set('cookie', `${getSessionCookieName()}=${signedToken}`); headers.set('sec-fetch-site', 'same-origin');
  if (body !== undefined) headers.set('content-type', 'application/json');
  return new Request(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

test('P7-1. Honest storageDurability telemetry, live DB health probe & backup script syntax', async () => {
  const dur = getStorageDurabilityMeta();
  assert.equal(typeof dur.durable, 'boolean');
  assert.ok(['postgres', 'sqlite-local-dev', 'sqlite-ephemeral-preview'].includes(dur.engine));
  assert.ok(
    ['durable_postgresql', 'local_sqlite_dev', 'degraded_ephemeral_preview'].includes(dur.writeIntegrityMode)
  );

  const probe = await verifyDatabaseRoundTrip();
  assert.equal(typeof probe.checkedAt, 'string');
  assert.equal(typeof probe.ok, 'boolean');
  assert.equal(typeof probe.latencyMs, 'number');
  assert.equal(typeof probe.writeReadVerified, 'boolean');

  const healthRes = await healthGET(new Request('http://localhost/api/health?probe=1'));
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.ok(healthJson.storageDurability, 'GET /api/health must include storageDurability');
  assert.ok(healthJson.databaseProbe, 'GET /api/health?probe=1 must include databaseProbe');

  // Verify scripts/db-backup-and-verify.mjs parses with zero syntax errors
  const scriptPath = path.resolve(process.cwd(), 'scripts/db-backup-and-verify.mjs');
  execFileSync(process.execPath, ['--check', scriptPath], { stdio: 'pipe' });
});

test('P7-2. Multi-user RBAC blocks partner->admin escalation, unauthorized room grants, ACL bypass & viewer writes', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const adminReg = await registerUserAndOrg({
    email: `admin_p7_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Admin Partner',
    orgName: `Sauce MultiUser ${uniq}`,
  });

  const adminPrincipal = adminReg.principal;

  // Invite a Partner (no room_board_sensitive) and a Viewer
  const partnerInv = await inviteOrgMember(adminPrincipal, {
    email: `partner_p7_${uniq}@sauce-test.vc`,
    displayName: 'Deal Partner',
    role: 'partner',
    restrictedRoomIds: ['room_ic_confidential'],
    temporaryPassword: 'PartnerPass!2026',
  });
  await inviteOrgMember(adminPrincipal, {
    email: `viewer_p7_${uniq}@sauce-test.vc`,
    displayName: 'LP Observer',
    role: 'viewer',
    restrictedRoomIds: [],
    temporaryPassword: 'ViewerPass!2026',
  });

  const partnerLogin = await loginWithPassword({
    email: `partner_p7_${uniq}@sauce-test.vc`,
    password: 'PartnerPass!2026',
  });
  const viewerLogin = await loginWithPassword({
    email: `viewer_p7_${uniq}@sauce-test.vc`,
    password: 'ViewerPass!2026',
  });

  const partnerPrincipal = partnerLogin.principal;

  // 1. Partner CANNOT escalate self or another user to admin
  await assert.rejects(
    () =>
      inviteOrgMember(partnerPrincipal, {
        email: partnerInv.email,
        displayName: 'Self Admin Attempt',
        role: 'admin',
      }),
    /FORBIDDEN/i
  );

  // 2. Partner CANNOT grant restricted rooms they do not hold
  await assert.rejects(
    () =>
      inviteOrgMember(partnerPrincipal, {
        email: `analyst_p7_${uniq}@sauce-test.vc`,
        displayName: 'Analyst',
        role: 'analyst',
        restrictedRoomIds: ['room_board_sensitive'],
      }),
    /FORBIDDEN/i
  );

  // 3. Restricted-room ACL enforced on upsertDomainRecord & deleteDomainRecord
  const secretId = `sec_rec_${uniq}`;
  await upsertDomainRecord(
    adminPrincipal,
    'thesis_document',
    secretId,
    { id: secretId, title: 'Board Confidential Memo', version: 1 },
    'room_board_sensitive'
  );

  // Partner without room_board_sensitive cannot read, overwrite, or delete it
  const partnerRead = await getDomainRecord(partnerPrincipal, 'thesis_document', secretId);
  assert.equal(partnerRead, null);

  await assert.rejects(
    () =>
      upsertDomainRecord(
        partnerPrincipal,
        'thesis_document',
        secretId,
        { id: secretId, title: 'Stripped ACL Attempt', version: 2 },
        undefined
      ),
    /FORBIDDEN/i
  );

  await assert.rejects(
    () => deleteDomainRecord(partnerPrincipal, 'thesis_document', secretId),
    /FORBIDDEN/i,
    'Unauthorized partner must be rejected with FORBIDDEN when deleting restricted-room record'
  );

  // Verify admin still sees untouched record with restricted_room_id preserved
  const adminVerify = await getDomainRecord(adminPrincipal, 'thesis_document', secretId);
  assert.ok(adminVerify);
  assert.equal(adminVerify.restrictedRoomId, 'room_board_sensitive');

  // 4. Org export (?export=1) filters restricted-room records for users without that room
  const partnerExportRes = await orgGET(
    makeAuthReq('http://localhost/api/org?export=1', { signedToken: partnerLogin.signedToken })
  );
  assert.equal(partnerExportRes.status, 200);
  const partnerExport = await partnerExportRes.json();
  assert.ok(partnerExport.exportedAt, 'Partner should receive exportedAt in org export');
  const leaked = JSON.stringify(partnerExport).includes('Board Confidential Memo');
  assert.equal(leaked, false, 'Org export must not leak restricted-room records to users without room access');

  // 5. Authenticated Viewer receives 403 across protected write endpoints
  const viewerChecks = [
    await evidencePOST(
      makeAuthReq('http://localhost/api/evidence', {
        method: 'POST',
        signedToken: viewerLogin.signedToken,
        body: { title: 'Blocked', content: 'Viewer write attempt' },
      })
    ),
    await memoryPOST(
      makeAuthReq('http://localhost/api/memory', {
        method: 'POST',
        signedToken: viewerLogin.signedToken,
        body: { content: 'Viewer memory write' },
      })
    ),
    await outcomesPOST(
      makeAuthReq('http://localhost/api/outcomes', {
        method: 'POST',
        signedToken: viewerLogin.signedToken,
        body: { entityId: 'e1', decision: 'invest', rationale: 'Blocked' },
      })
    ),
    await saucePOST(
      makeAuthReq('http://localhost/api/sauce', {
        method: 'POST',
        signedToken: viewerLogin.signedToken,
        body: { action: 'toggle_checklist', key: 'brand_gm' },
      })
    ),
    await streamPOST(
      makeAuthReq('http://localhost/api/theses/stream', {
        method: 'POST',
        signedToken: viewerLogin.signedToken,
        body: { industry: 'Indian Baby Care', geography: 'India' },
      })
    ),
  ];

  for (const res of viewerChecks) {
    assert.equal(res.status, 403, `Expected 403 for viewer mutation, got ${res.status}`);
  }
});

test('P7-3. Optimistic concurrency (409 Conflict), ownership attribution & shared multi-user access', async () => {
  const uniq = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const adminReg = await registerUserAndOrg({
    email: `owner_p7_${uniq}@sauce-test.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Lead Partner',
    orgName: `Sauce Shared ${uniq}`,
  });

  // Invite Teammate B in same org + create separate Org C for isolation check
  await inviteOrgMember(adminReg.principal, {
    email: `teammate_p7_${uniq}@sauce-test.vc`,
    displayName: 'Associate B',
    role: 'analyst',
    temporaryPassword: 'TeammatePass!2026',
  });
  const teammateLogin = await loginWithPassword({
    email: `teammate_p7_${uniq}@sauce-test.vc`,
    password: 'TeammatePass!2026',
  });

  const otherOrgReg = await registerUserAndOrg({
    email: `outsider_p7_${uniq}@other-fund.vc`,
    password: 'StrongPassword!2026',
    displayName: 'Other Fund',
    orgName: `Other Fund ${uniq}`,
  });

  // 1. Lead Partner clones an editable thesis in Org 1
  const createRes = await thesesPOST(
    makeAuthReq('http://localhost/api/theses', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: { action: 'clone_reference' },
    })
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.ok(created.thesis?.id);
  assert.ok(created.storageDurability, 'Thesis creation must report storageDurability');
  const thesisId = created.thesis.id;
  const v1 = created.thesis.version;

  // 2. Teammate B in same org reads it; Other Fund gets 404
  const teamRead = await thesisByIdGET(
    makeAuthReq(`http://localhost/api/theses/${thesisId}`, { signedToken: teammateLogin.signedToken }),
    { params: Promise.resolve({ id: thesisId }) }
  );
  assert.equal(teamRead.status, 200);

  const outsiderRead = await thesisByIdGET(
    makeAuthReq(`http://localhost/api/theses/${thesisId}`, { signedToken: otherOrgReg.signedToken }),
    { params: Promise.resolve({ id: thesisId }) }
  );
  assert.equal(outsiderRead.status, 404, 'Cross-tenant thesis read must return 404');

  // 3. Teammate B updates with current expectedVersion -> succeeds, stamps lastEditedByName & bumps version
  const patchOk = await thesisByIdPATCH(
    makeAuthReq(`http://localhost/api/theses/${thesisId}`, {
      method: 'PATCH',
      signedToken: teammateLogin.signedToken,
      body: {
        expectedVersion: v1,
        decisionStage: 3,
        changeReason: 'Teammate B advanced workflow to Value Chain stage',
      },
    }),
    { params: Promise.resolve({ id: thesisId }) }
  );
  assert.equal(patchOk.status, 200);
  const patchedData = await patchOk.json();
  assert.equal(patchedData.thesis.version, v1 + 1);
  assert.equal(patchedData.thesis.decisionStage, 3);
  assert.equal(patchedData.thesis.lastEditedByName, 'Associate B');
  assert.ok(patchedData.storageDurability);

  // 4. Lead Partner attempts stale write with old expectedVersion (v1) -> HTTP 409 Conflict!
  const patchConflict = await thesisByIdPATCH(
    makeAuthReq(`http://localhost/api/theses/${thesisId}`, {
      method: 'PATCH',
      signedToken: adminReg.signedToken,
      body: {
        expectedVersion: v1,
        decisionStage: 5,
        changeReason: 'Stale write attempt',
      },
    }),
    { params: Promise.resolve({ id: thesisId }) }
  );
  assert.equal(patchConflict.status, 409, 'Stale expectedVersion on thesis PATCH must return 409 Conflict');

  // 5. Fund DNA optimistic concurrency conflict check
  const dnaSave1 = await fundDnaPOST(
    makeAuthReq('http://localhost/api/fund-dna', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'save',
        name: `Sauce Mandate ${uniq}`,
        fundThesisSummary: 'India consumer brands',
        setActive: true,
      },
    })
  );
  assert.ok(dnaSave1.status === 200 || dnaSave1.status === 201, `Expected 200/201, got ${dnaSave1.status}`);
  const dna1 = await dnaSave1.json();
  assert.ok(dna1.storageDurability);
  const mandateId = dna1.mandate.id;
  const dnaV1 = dna1.mandate.version;

  // Update once (bumps version)
  const dnaSave2 = await fundDnaPOST(
    makeAuthReq('http://localhost/api/fund-dna', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'save',
        id: mandateId,
        expectedVersion: dnaV1,
        name: `Sauce Mandate Updated ${uniq}`,
        fundThesisSummary: 'India consumer brands v2',
      },
    })
  );
  assert.ok(dnaSave2.status === 200 || dnaSave2.status === 201, `Expected 200/201, got ${dnaSave2.status}`);

  // Stale update with dnaV1 -> 409
  const dnaConflict = await fundDnaPOST(
    makeAuthReq('http://localhost/api/fund-dna', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'save',
        id: mandateId,
        expectedVersion: dnaV1,
        name: `Stale Mandate ${uniq}`,
      },
    })
  );
  assert.equal(dnaConflict.status, 409, 'Stale expectedVersion on Fund DNA must return 409 Conflict');

  // 6. Sauce workspace optimistic concurrency conflict check
  const sauce1 = await saucePOST(
    makeAuthReq('http://localhost/api/sauce', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'set_firm',
        firm: 'sauce',
      },
    })
  );
  assert.equal(sauce1.status, 200);
  const sauceData1 = await sauce1.json();
  assert.ok(sauceData1.storageDurability);
  const sauceV1 = sauceData1.workspace.version;

  const sauce2 = await saucePOST(
    makeAuthReq('http://localhost/api/sauce', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'set_firm',
        firm: null,
        expectedVersion: sauceV1,
      },
    })
  );
  assert.equal(sauce2.status, 200);

  const sauceConflict = await saucePOST(
    makeAuthReq('http://localhost/api/sauce', {
      method: 'POST',
      signedToken: adminReg.signedToken,
      body: {
        action: 'set_firm',
        firm: 'sauce',
        expectedVersion: sauceV1,
      },
    })
  );
  assert.equal(sauceConflict.status, 409, 'Stale expectedVersion on Sauce workspace must return 409 Conflict');
});

test('P7-4. sessionThesisCache strict org isolation & durable-server authority (zero ghost resurrection)', () => {
  clearSessionThesisCache();
  const baseDoc = getToysReferenceCase();
  const docOrgA = { ...baseDoc, id: 'th_org_a_private', orgId: 'org_alpha', isReferenceCase: false };

  // Org Alpha caches a thesis in degraded mode
  setSessionThesisCacheContext({ orgId: 'org_alpha', durableProduction: false });
  cacheSessionThesis(docOrgA, 'org_alpha');
  assert.equal(getCachedSessionThesis('th_org_a_private', 'org_alpha')?.id, 'th_org_a_private');

  // Switching to Org Beta MUST NOT leak Org Alpha's thesis
  setSessionThesisCacheContext({ orgId: 'org_beta', durableProduction: false });
  assert.equal(getCachedSessionThesis('th_org_a_private'), null);

  // In durableProduction === true mode, server list is strictly authoritative (never resurrects cached rows)
  setSessionThesisCacheContext({ orgId: 'org_alpha', durableProduction: true });
  cacheSessionThesis(docOrgA, 'org_alpha');
  const mergedDurable = mergeOrgThesesWithSessionCache([], 'org_alpha');
  assert.equal(mergedDurable.length, 0, 'Durable server mode must never resurrect rows deleted on server');

  // In degraded preview mode (durableProduction === false), session continuity still works
  setSessionThesisCacheContext({ orgId: 'org_alpha', durableProduction: false });
  const mergedDegraded = mergeOrgThesesWithSessionCache([], 'org_alpha');
  assert.equal(mergedDegraded.length, 1);
  assert.equal(mergedDegraded[0].id, 'th_org_a_private');

  clearSessionThesisCache();
});

test('P7-5. 8-Stage Investment Decision Workflow maps exclusively to valid ReaderTab IDs', () => {
  const validReaderTabs = new Set([
    'executive',
    'financials',
    'companies',
    'assassination',
    'voi',
    'redteam',
    'evidence',
    'versions',
    'icprep',
    'handoff',
  ]);
  assert.equal(VC_DECISION_STAGES.length, 8);
  for (const s of VC_DECISION_STAGES) {
    assert.ok(
      validReaderTabs.has(s.targetTab),
      `Stage ${s.stage} targetTab "${s.targetTab}" is not a valid ReaderTab`
    );
    assert.ok(
      validReaderTabs.has(s.nextTab),
      `Stage ${s.stage} nextTab "${s.nextTab}" is not a valid ReaderTab`
    );
  }
});
