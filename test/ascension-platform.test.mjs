import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Isolate test storage directory so tests never mutate dev workspace state
const tmpDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'thesis-radar-asc-test-'));
process.env.ASCENSION_DATA_DIR = tmpDataDir;

import {
  getSessionCookieName,
  inviteOrgMember,
  loginWithPassword,
  registerUserAndOrg,
} from '../src/lib/platform/auth.ts';
import {
  controlRunLifecycle,
  createControlPlaneRun,
  registerStepHandler,
} from '../src/lib/platform/controlPlane.ts';
import {
  auditEvidenceIntegrity,
  listEvidenceForPrincipal,
  recordEvidence,
} from '../src/lib/platform/evidence.ts';
import {
  searchOrgMemory,
  upsertEntityNode,
  writeOrgMemory,
} from '../src/lib/platform/memory.ts';
import { resetPlatformStoreCacheForTests } from '../src/lib/platform/store.ts';
import {
  compileNaturalLanguageThesis,
  critiqueThesis,
} from '../src/lib/radar/thesisStudio.ts';
import { POST as thesisCritiquePost } from '../src/app/api/thesis/critique/route.ts';
import {
  canonicalizeStartupIdentity,
  ingestStructuredStartupFeed,
  resolveAndDeduplicateHarvestedSignals,
} from '../src/lib/radar/sourceAdapters.ts';
import {
  evaluateOpportunity,
  evaluatePortfolioOverlap,
} from '../src/lib/radar/opportunityEngine.ts';
import { DEFAULT_MANDATE } from '../src/lib/radar/presets.ts';
import { POST as promotePost } from '../src/app/api/handoff/promote/route.ts';
import { POST as feedbackPost, GET as feedbackGet } from '../src/app/api/handoff/feedback/route.ts';
import { GET as healthGet } from '../src/app/api/health/route.ts';

resetPlatformStoreCacheForTests();

test('A1. Auth registration, password login & RBAC invite enforcement', async () => {
  const reg = await registerUserAndOrg({
    email: 'gp@test-alpha.vc',
    password: 'StrongPassword#2026',
    displayName: 'Alpha GP',
    orgName: 'Alpha Thesis Fund',
  });
  assert.equal(reg.principal.role, 'admin');
  assert.ok(reg.signedToken.includes('.'));

  await assert.rejects(
    () => loginWithPassword({ email: 'gp@test-alpha.vc', password: 'WrongPassword!' }),
    /Invalid email or password/i
  );

  const invited = await inviteOrgMember(reg.principal, {
    email: 'scout@test-alpha.vc',
    displayName: 'Alpha Scout',
    role: 'analyst',
  });
  assert.equal(invited.role, 'analyst');

  const scoutLogin = await loginWithPassword({
    email: 'scout@test-alpha.vc',
    password: invited.temporaryPasswordIssued,
  });
  await assert.rejects(
    () =>
      inviteOrgMember(scoutLogin.principal, {
        email: 'unauth@test-alpha.vc',
        displayName: 'Unauth',
        role: 'viewer',
      }),
    /FORBIDDEN/i
  );
});

test('A2. Strict cross-tenant isolation across memory, evidence & theses', async () => {
  const orgA = await registerUserAndOrg({
    email: 'lead@fund-a.vc',
    password: 'FundAPassword#2026',
    displayName: 'Fund A Lead',
    orgName: 'Fund A Capital',
  });
  const orgB = await registerUserAndOrg({
    email: 'lead@fund-b.vc',
    password: 'FundBPassword#2026',
    displayName: 'Fund B Lead',
    orgName: 'Fund B Capital',
  });

  await writeOrgMemory(orgA.principal, {
    layer: 'semantic',
    title: 'Confidential Fund A Stealth Deal',
    content: 'Exclusive pre-seed robotics founder deal in Fund A only.',
    sourceRef: 'fund-a-private',
  });
  await recordEvidence(orgA.principal, {
    claim: 'Fund A private customer check confirmed 140% NRR.',
    classification: 'verified_fact',
    documentRef: 'FundA_RefCall.txt',
    excerpt: '140% NRR across 8 customers',
    sourceType: 'user_input',
    sourceReliability: 90,
    extractionMethod: 'manual',
  });
  const compiledA = compileNaturalLanguageThesis({
    title: 'Fund A Exclusive Thesis',
    naturalLanguageThesis: 'Seed B2B developer tools in US with SOC-2 enterprise pricing. Exclude crypto tokens.',
  });
  assert.ok(compiledA.mandatoryCriteria.length + compiledA.preferences.length >= 2);
  const saveRes = await thesisCritiquePost(
    new Request('http://localhost/api/thesis/critique', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${getSessionCookieName()}=${orgA.signedToken}`, 'sec-fetch-site': 'same-origin'
      },
      body: JSON.stringify({
        title: 'Fund A Exclusive Thesis',
        naturalLanguageThesis: 'Seed B2B developer tools in US with SOC-2 enterprise pricing. Exclude crypto tokens.',
        saveVersion: true,
        confirmSave: true,
      }),
    })
  );
  assert.ok(saveRes.status === 200 || saveRes.status === 201);

  const bMem = await searchOrgMemory(orgB.principal, { query: 'Confidential Fund A' });
  const bEv = await listEvidenceForPrincipal(orgB.principal, {});
  assert.equal(bMem.memories.length, 0);
  assert.equal(bEv.items.length, 0);
});

test('A3. Control Plane: idempotency, bounded approval gate, RBAC & DLQ recovery', async () => {
  const gp = await registerUserAndOrg({
    email: 'managing.partner@copperline-v3.vc',
    password: 'StrongPassword#2026',
    displayName: 'Copperline GP',
    orgName: 'Copperline Ventures V3',
  });
  const scoutInvite = await inviteOrgMember(gp.principal, {
    email: 'scout@copperline-v3.vc',
    displayName: 'Copperline Scout',
    role: 'analyst',
  });
  const scout = await loginWithPassword({
    email: 'scout@copperline-v3.vc',
    password: scoutInvite.temporaryPasswordIssued,
  });

  const r1 = await createControlPlaneRun(gp.principal, {
    workflowType: 'promote_ic_gate',
    loopType: 'C_decision',
    objective: 'Gate promotion of VectorLoom to MeridianVC',
    idempotencyKey: 'tr_idem_001',
    approvalRequired: true,
  });
  const rDup = await createControlPlaneRun(gp.principal, {
    workflowType: 'promote_ic_gate',
    loopType: 'C_decision',
    objective: 'Gate promotion of VectorLoom to MeridianVC',
    idempotencyKey: 'tr_idem_001',
    approvalRequired: true,
  });
  assert.equal(rDup.deduplicated, true);
  assert.equal(rDup.run.id, r1.run.id);

  await assert.rejects(
    () => controlRunLifecycle(scout.principal, r1.run.id, 'approve'),
    /FORBIDDEN/i
  );
  const approved = await controlRunLifecycle(gp.principal, r1.run.id, 'approve');
  assert.equal(approved.state, 'completed');

  let dlqFailCount = 0;
  registerStepHandler('test.tr_flaky_once', async () => {
    dlqFailCount += 1;
    if (dlqFailCount === 1) throw new Error('Simulated transient source timeout');
    return { status: 'completed', summary: 'Recovered on retry', output: { ok: true } };
  });
  const dlq = await createControlPlaneRun(gp.principal, {
    workflowType: 'harvest_retry_test',
    loopType: 'A_research',
    objective: 'Test DLQ retry',
    approvalRequired: false,
    customSteps: [{ stepId: 'flaky_step', handlerKey: 'test.tr_flaky_once', name: 'Flaky Source Harvest' }],
  });
  assert.ok(dlq.run.state === 'failed' || dlq.run.state === 'dead_letter');
  const recovered = await controlRunLifecycle(gp.principal, dlq.run.id, 'retry_dlq');
  assert.equal(recovered.state, 'completed');
});

test('A4. Memory hybrid retrieval, entity canonicalization & Evidence Integrity Audit', async () => {
  const gp = await registerUserAndOrg({
    email: 'mem.partner@copperline-v3.vc',
    password: 'StrongPassword#2026',
    displayName: 'Memory GP',
    orgName: 'Memory Test VC',
  });
  await writeOrgMemory(gp.principal, {
    layer: 'procedural',
    title: 'Sparse public stealth founder quality guideline',
    content: 'Protect sparse public stealth founder quality evaluations from low-signal penalties.',
    sourceRef: 'ic-policy',
  });

  const e1 = await upsertEntityNode(gp.principal, {
    entityType: 'startup_twin',
    name: 'Acme Labs Inc.',
    domainOrAlias: 'acme.ai',
    sourceRef: 'github',
  });
  const e2 = await upsertEntityNode(gp.principal, {
    entityType: 'startup_twin',
    name: 'acme.ai',
    domainOrAlias: 'https://www.acme.ai',
    sourceRef: 'hn',
  });
  assert.equal(e2.deduplicated, true);
  assert.equal(e1.entity.id, e2.entity.id);

  const memRes = await searchOrgMemory(gp.principal, { query: 'sparse public stealth founder quality' });
  assert.ok(memRes.memories.length >= 1);

  const oldDate = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const audit = auditEvidenceIntegrity([
    {
      id: 'EV-A',
      orgId: 'org_x',
      claim: 'A cites B',
      classification: 'model_inference',
      documentRef: 'DocA',
      excerpt: 'A',
      sourceType: 'user_input',
      sourceReliability: 50,
      extractionMethod: 'test',
      evidenceVersion: 1,
      retrievedAt: oldDate,
      citedEvidenceIds: ['EV-B'],
      contradictsEvidenceIds: [],
      contentHash: 'h1',
    },
    {
      id: 'EV-B',
      orgId: 'org_x',
      claim: 'B cites A',
      classification: 'reported_claim',
      documentRef: 'DocB',
      excerpt: 'B',
      sourceType: 'user_input',
      sourceReliability: 50,
      extractionMethod: 'test',
      evidenceVersion: 1,
      retrievedAt: new Date().toISOString(),
      citedEvidenceIds: ['EV-A'],
      contradictsEvidenceIds: [],
      contentHash: 'h2',
    },
  ]);
  assert.equal(audit.circularCitationChains.length, 1);
  assert.ok(audit.staleIds.includes('EV-A'));
});

test('A5. Thesis Compiler/Critique, Entity Dedup, Sparse-Data Fairness & Portfolio Conflict', () => {
  const nlThesis =
    'Invest in Pre-Seed crypto token startups with $15M ARR. Exclude crypto token deals. Invest in everything globally.';
  const compiledRules = compileNaturalLanguageThesis({
    title: 'Contradictory Test',
    naturalLanguageThesis: nlThesis,
  });
  const critique = critiqueThesis({
    title: 'Contradictory Test',
    naturalLanguageThesis: nlThesis,
    compiledRules,
  });
  assert.ok(critique.issues.some((i) => i.type === 'contradictory_criteria'));
  const broadRules = compileNaturalLanguageThesis({
    title: 'Broad',
    naturalLanguageThesis: 'Invest in any good startup globally across all sectors and stages.',
  });
  const broadCritique = critiqueThesis({
    title: 'Broad',
    naturalLanguageThesis: 'Invest in any good startup globally across all sectors and stages.',
    compiledRules: broadRules,
  });
  assert.ok(broadCritique.issues.some((i) => i.type === 'overly_broad'));

  assert.equal(canonicalizeStartupIdentity({ companyName: 'Acme Labs Inc.' }), 'acme');
  const { signals } = ingestStructuredStartupFeed({
    jsonItems: [
      { companyName: 'acme.ai', websiteUrl: 'https://acme.ai', sector: 'AI', stage: 'Seed', pitchDescription: 'Engine' },
      { companyName: 'Acme Labs Inc.', websiteUrl: 'https://www.acme.ai', sector: 'AI', stage: 'Seed', pitchDescription: 'Engine v2' },
    ],
  });
  const dedup = resolveAndDeduplicateHarvestedSignals(signals);
  assert.equal(dedup.canonicalEntities.length, 1);
  assert.equal(dedup.canonicalEntities[0].companyName, 'Acme Labs Inc.');

  const stealth = evaluateOpportunity(
    {
      id: 'stealth-1',
      companyName: 'Stealth Compiler Labs',
      sector: 'Agentic Infrastructure',
      stage: 'Pre-Seed',
      geography: 'US & India',
      foundedYear: 2026,
      founderSummary: 'Ex-Stripe Principal Systems Engineer + Ex-OpenAI Research Engineer.',
      priorCompanies: ['Stripe', 'OpenAI'],
      pitchDescription: 'Stealth deterministic compiler and verification runtime for agent workflows.',
      isStealth: true,
      sourceChannel: 'stealth-departure',
    },
    DEFAULT_MANDATE
  );
  assert.equal(stealth.sparseDataStealthProtected, true);
  assert.ok(stealth.opportunityQuality >= 68);
  assert.ok(stealth.researchConfidence < 55);

  const overlap = evaluatePortfolioOverlap(
    {
      id: 'c1',
      companyName: 'ClaimVoice AI',
      sector: 'Vertical Voice AI',
      geography: 'India',
      stage: 'Seed',
      pitchDescription: 'Enterprise insurance claims voice agent runtime.',
    },
    [
      {
        id: 'p1',
        orgId: 'org_t',
        companyName: 'KavaVoice',
        canonicalKey: 'kavavoice',
        sector: 'Vertical Voice AI',
        subSector: 'Insurance Claims',
        geography: 'India',
        stage: 'Seed',
        description: 'Enterprise insurance claims voice agent runtime.',
        keywords: ['voice', 'insurance', 'claims'],
        importedAt: new Date().toISOString(),
        importedBy: 'gp@test.vc',
      },
    ],
    { orgId: 'org_t', role: 'partner', restrictedRoomIds: [] }
  );
  assert.equal(overlap.relation, 'direct_conflict');
});

test('A6. MeridianVC Handoff Promote, Feedback Ingestion & Health Route Metadata', async () => {
  const gp = await registerUserAndOrg({
    email: 'handoff.gp@copperline-v3.vc',
    password: 'StrongPassword#2026',
    displayName: 'Handoff GP',
    orgName: 'Handoff Test Fund',
  });
  const healthRes = await healthGet();
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.ok(healthJson.storageMode);
  assert.equal(healthJson.schemaVersion, '0003_ascension_v4_intelligence');

  const promoRes = await promotePost(
    new Request('http://localhost/api/handoff/promote', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${getSessionCookieName()}=${gp.signedToken}`, 'sec-fetch-site': 'same-origin'
      },
      body: JSON.stringify({
        companyName: 'VectorLoom Systems',
        sector: 'AI Infrastructure',
        stage: 'Seed',
        geography: 'US & India',
        founderSummary: 'Ex-Stripe systems engineers.',
        pitchSummary: 'Deterministic enterprise inference fabric.',
        thesisMatchScore: 88,
        researchConfidence: 82,
        signals: [{ id: 'S1', channel: 'github', label: 'Stars', evidence: '2180 stars' }],
        knownUnknowns: ['Net retention cohort not disclosed'],
        researchPriorities: ['Verify enterprise pilot conversion'],
      }),
    })
  );
  assert.equal(promoRes.status, 201);
  const promoJson = await promoRes.json();
  assert.equal(promoJson.packet.schemaVersion, 'ascension-handoff-1.0');

  const fbRes = await feedbackPost(
    new Request('http://localhost/api/handoff/feedback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `${getSessionCookieName()}=${gp.signedToken}`, 'sec-fetch-site': 'same-origin'
      },
      body: JSON.stringify({
        packetId: promoJson.packet.packetId,
        companyName: 'VectorLoom Systems',
        status: 'progressed',
        reason: 'Advanced to MeridianVC Partner IC diligence.',
      }),
    })
  );
  assert.equal(fbRes.status, 201);

  const listRes = await feedbackGet(
    new Request('http://localhost/api/handoff/feedback', {
      headers: { Cookie: `${getSessionCookieName()}=${gp.signedToken}`, 'sec-fetch-site': 'same-origin' },
    })
  );
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.ok(listJson.feedbackLog.length >= 1);
});
