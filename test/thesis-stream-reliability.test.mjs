// Thesis Streaming Reliability & Checkpointed Auto-Resume Regression Suite (R1–R8)
// Verifies:
//   R1. Full 7-Stage Streaming Run + Batched Persistence (25 sections, evidence_graph_nodes/edges, financial_models)
//   R2. Mid-Run Interruption & Checkpointed Stream Resume via { resumeRunId } (replays 0–4, executes 5–6)
//   R3. Already-Completed Run Instant Reconnect on BOTH POST /api/theses/stream & POST /api/theses (zero duplicates)
//   R4. Cross-Tenant Resume Security Isolation (Org B attempting Org A's resumeRunId -> HTTP 404, zero leak)
//   R5. Tight Wall-Clock Deadline Safety (deadlineAtMs: Date.now() + 3_000 completes all 7 stages deterministically)
//   R6. PostgreSQL JSONB Sanitizer Repairs Sliced Emoji Lone Surrogates & NUL Bytes
//   R7. All 3 Research Modes (quick_scan, deep_research, ic_grade) Complete End-to-End via /api/theses/stream
//   R8. Total External-Outage Fault-Injection Resilience Across All 3 Modes

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated temp SQLite database for deterministic offline test execution
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-stream-reliability-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
process.env.AUTH_SECRET = 'thesis-stream-reliability-secret-2026';
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;
delete process.env.GEMINI_API_KEY;
delete process.env.TAVILY_API_KEY;
delete process.env.EXA_API_KEY;
delete process.env.FIRECRAWL_API_KEY;

const { registerUserAndOrg, getSessionCookieName } = await import('../src/lib/platform/auth.ts');
const { getDb } = await import('../src/lib/platform/db.ts');
const { createControlPlaneRun, executeRunWithLease } = await import(
  '../src/lib/platform/controlPlane.ts'
);
const {
  ensureThesisHandlersRegistered,
  generateAutonomousThesis,
  getOrgThesis,
  listOrgTheses,
  THESIS_PIPELINE_STEPS,
} = await import('../src/lib/radar/thesisGenerator.ts');

const { POST: streamPOST } = await import('../src/app/api/theses/stream/route.ts');
const { POST: thesesPOST } = await import('../src/app/api/theses/route.ts');

test.after(() => {
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows node:sqlite may hold WAL lock until process exit
  }
});

function uniqId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function authPostReq(url, { signedToken, body, headers: extra } = {}) {
  const headers = new Headers(extra);
  headers.set('content-type', 'application/json');
  if (signedToken) {
    headers.set('cookie', `${getSessionCookieName()}=${signedToken}`); headers.set('sec-fetch-site', 'same-origin');
  }
  return new Request(url, {
    method: 'POST',
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function parseNdjsonEvents(res) {
  const raw = await res.text();
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.map((line) => JSON.parse(line));
}

function assertTwentyFiveSections(thesis) {
  assert.ok(thesis && typeof thesis === 'object', 'Expected thesis object');
  assert.ok(thesis.id && typeof thesis.id === 'string', 'Expected thesis.id');
  assert.ok(thesis.title && typeof thesis.title === 'string', 'Expected thesis.title');

  // Sections 1–25 structural presence checks matching ThesisDocument contract
  const sectionChecks = [
    ['1. executiveSummary', Boolean(thesis.executiveSummary && thesis.executiveSummary.revisedAnswer)],
    ['2. centralThesis', Boolean(thesis.centralThesis && thesis.centralThesis.nonConsensusView)],
    ['3. geographyAnalysis', Boolean(thesis.geographyAnalysis && thesis.geographyAnalysis.verdict)],
    ['4. marketSizing', Boolean(thesis.marketSizing && Array.isArray(thesis.marketSizing.scenarios))],
    ['5. distribution', Boolean(thesis.distribution && Array.isArray(thesis.distribution.channelWaterfalls))],
    ['6. consumerEvidence', Boolean(thesis.consumerEvidence && Array.isArray(thesis.consumerEvidence.segments))],
    ['7. retentionAnalysis', Boolean(thesis.retentionAnalysis && thesis.retentionAnalysis.summary)],
    ['8. unitEconomics', Boolean(thesis.unitEconomics && thesis.unitEconomics.input)],
    ['8b. sectorFramework', Boolean(thesis.sectorFramework && Array.isArray(thesis.sectorFramework.gates))],
    ['9. defensibility', Boolean(thesis.defensibility && Array.isArray(thesis.defensibility.moatMatrix))],
    ['10. screeningFunnel', Boolean(thesis.screeningFunnel && Array.isArray(thesis.screeningFunnel.stages))],
    ['11. companies', Array.isArray(thesis.companies)],
    ['12. rankingAnalysis', Boolean(thesis.rankingAnalysis && Array.isArray(thesis.rankingAnalysis.safeBucket))],
    ['13–15. investmentMemos', Array.isArray(thesis.investmentMemos)],
    ['16. scalingModel', Boolean(thesis.scalingModel && Array.isArray(thesis.scalingModel.scenarios))],
    ['17. ventureReturns', Boolean(thesis.ventureReturns && Array.isArray(thesis.ventureReturns.outcomes))],
    ['17b. exitComparables', Array.isArray(thesis.exitComparables)],
    ['18. robustnessLab', Boolean(thesis.robustnessLab && typeof thesis.robustnessLab.iterations === 'number')],
    ['19. redTeamReview', Boolean(thesis.redTeamReview && Array.isArray(thesis.redTeamReview.questions) && thesis.redTeamReview.questions.length > 0)],
    ['20. evidenceRegister', Array.isArray(thesis.evidenceRegister)],
    ['20b. unresolvedContradictions', Array.isArray(thesis.unresolvedContradictions)],
    ['21. revisionLog & scorecard', Array.isArray(thesis.revisionLog) && Array.isArray(thesis.scorecard) && thesis.scorecard.length > 0],
    ['22. primaryResearchPlan', Boolean(thesis.primaryResearchPlan && Array.isArray(thesis.primaryResearchPlan.fourWeekToolkit))],
    ['23. primaryResearchEntries', Array.isArray(thesis.primaryResearchEntries)],
    ['24. analystIcPrepPack', Boolean(thesis.analystIcPrepPack && typeof thesis.analystIcPrepPack === 'object')],
    ['25. versionHistory', Array.isArray(thesis.versionHistory) && thesis.versionHistory.length >= 1],
  ];

  for (const [label, ok] of sectionChecks) {
    assert.ok(ok, `Expected section ${label} to be populated on persisted ThesisDocument`);
  }
}

const EXPECTED_STEP_IDS = THESIS_PIPELINE_STEPS.map((s) => s.stepId);

// Shared tenant fixtures & cross-test run references
let orgA = null;
let orgB = null;
let checkpointedRunId = '';
let checkpointedThesisId = '';

test.before(async () => {
  ensureThesisHandlersRegistered();
  const suffix = uniqId('rel');
  orgA = await registerUserAndOrg({
    email: `partner.a.${suffix}@reliability.vc`,
    password: 'StrongPassword#2026',
    displayName: 'Org A Partner',
    orgName: `Reliability Fund A ${suffix}`,
  });
  orgB = await registerUserAndOrg({
    email: `partner.b.${suffix}@isolated.vc`,
    password: 'StrongPassword#2026',
    displayName: 'Org B Partner',
    orgName: `Isolated Fund B ${suffix}`,
  });
});

test('R1. Full 7-Stage Streaming Run + Batched Persistence (Indian Sports Wear)', async () => {
  const res = await streamPOST(
    authPostReq('http://localhost/api/theses/stream', {
      signedToken: orgA.signedToken,
      body: {
        industry: 'Indian Sports Wear',
        subSector: 'Performance athleisure, technical activewear & running footwear',
        geography: 'India',
        currency: 'INR_CR',
        researchMode: 'deep_research',
        enableLivePublicDiscovery: false,
        disableLiveNetwork: true,
        disableLiveLlm: true,
        seed: 20261208,
      },
    })
  );

  assert.equal(res.status, 200, `Expected HTTP 200 from POST /api/theses/stream, got ${res.status}`);
  const contentType = res.headers.get('content-type') || '';
  assert.ok(
    contentType.includes('application/x-ndjson'),
    `Expected application/x-ndjson content-type, got ${contentType}`
  );

  const events = await parseNdjsonEvents(res);
  assert.ok(events.length >= 9, `Expected start + 7 steps + complete events, got ${events.length}`);

  const startEvent = events.find((e) => e.type === 'start');
  assert.ok(startEvent && startEvent.runId, 'Expected start event with runId');
  assert.equal(startEvent.totalSteps, 7);

  const errorEvents = events.filter((e) => e.type === 'error');
  assert.equal(errorEvents.length, 0, `Unexpected stream error events: ${JSON.stringify(errorEvents)}`);

  const completedEvents = events.filter((e) => e.type === 'step_completed');
  assert.equal(completedEvents.length, 7, `Expected 7 step_completed events, got ${completedEvents.length}`);
  assert.deepEqual(
    completedEvents.map((e) => e.stepId),
    EXPECTED_STEP_IDS,
    'Expected all 7 ordered pipeline steps to complete'
  );
  for (const ev of completedEvents) {
    assert.equal(ev.status, 'completed', `Step ${ev.stepId} should have status completed`);
  }

  const completeEvent = events[events.length - 1];
  assert.equal(completeEvent.type, 'complete', 'Final NDJSON event must be complete');
  assert.equal(completeEvent.runId, startEvent.runId);
  assert.equal(completeEvent.runState, 'completed');
  assert.ok(completeEvent.thesis && completeEvent.thesis.id, 'Expected complete event with persisted thesis.id');

  const persisted = await getOrgThesis(orgA.principal, completeEvent.thesis.id);
  assert.ok(persisted, 'Expected thesis to reload from domain_records storage');
  assert.equal(persisted.id, completeEvent.thesis.id);
  assertTwentyFiveSections(persisted);

  // Verify batched persistence in SQLite tables: evidence_graph_nodes, evidence_graph_edges, financial_models
  const db = await getDb();
  const nodesRes = await db.query(
    'SELECT COUNT(*) AS cnt FROM evidence_graph_nodes WHERE org_id = $1 AND entity_scope_id = $2',
    [orgA.principal.orgId, persisted.id]
  );
  const nodesCount = Number(nodesRes.rows[0]?.cnt ?? 0);
  assert.ok(nodesCount > 0, `Expected persisted evidence_graph_nodes for thesis ${persisted.id}, got ${nodesCount}`);

  const edgesRes = await db.query(
    `SELECT COUNT(*) AS cnt
     FROM evidence_graph_edges e
     INNER JOIN evidence_graph_nodes n ON n.id = e.from_node_id
     WHERE e.org_id = $1 AND n.entity_scope_id = $2`,
    [orgA.principal.orgId, persisted.id]
  );
  const edgesCount = Number(edgesRes.rows[0]?.cnt ?? 0);
  assert.ok(edgesCount > 0, `Expected persisted evidence_graph_edges for thesis ${persisted.id}, got ${edgesCount}`);

  const modelsRes = await db.query(
    `SELECT COUNT(*) AS cnt
     FROM financial_models
     WHERE org_id = $1 AND (entity_scope_id = $2 OR entity_scope_id = $3)`,
    [orgA.principal.orgId, startEvent.runId, persisted.id]
  );
  const modelsCount = Number(modelsRes.rows[0]?.cnt ?? 0);
  assert.ok(modelsCount >= 1, `Expected persisted financial_models row for run ${startEvent.runId}, got ${modelsCount}`);
});

test('R2. Mid-Run Interruption & Checkpointed Stream Resume via { resumeRunId }', async () => {
  ensureThesisHandlersRegistered();

  const created = await createControlPlaneRun(orgA.principal, {
    workflowType: 'autonomous_industry_thesis',
    loopType: 'A_research',
    trigger: 'manual',
    objective: 'Generate Ascension V4 (deep_research) investment thesis for Indian Sports Wear (India)',
    approvalRequired: false,
    queueOnly: true,
    inputRefs: {
      industry: 'Indian Sports Wear',
      subSector: 'Performance athleisure & running gear',
      geography: 'India',
      currency: 'INR_CR',
      researchMode: 'deep_research',
      enableLivePublicDiscovery: false,
      disableLiveNetwork: true,
      disableLiveLlm: true,
      seed: 20261209,
    },
    budget: {
      maxIterations: 8,
      maxElapsedMs: 90_000,
      maxToolCalls: 40,
    },
    customSteps: [
      { stepId: 'tr_plan', handlerKey: 'tr.plan_research', agentId: 'tr_thesis_architect', name: 'Plan Dynamic Research Strategy (deep_research)', dependsOn: [] },
      { stepId: 'tr_harvest', handlerKey: 'tr.harvest_industry_sources', agentId: 'tr_multi_source_scout', name: 'Research Engine 2.0 Multi-Source Harvest', dependsOn: ['tr_plan'] },
      { stepId: 'tr_discover', handlerKey: 'tr.discover_startups', agentId: 'tr_multi_source_scout', name: 'Startup Discovery 2.0 & Living Profiles', dependsOn: ['tr_plan', 'tr_harvest'] },
      { stepId: 'tr_finance', handlerKey: 'tr.build_financial_models', agentId: 'tr_financial_lab', name: 'Evidence-to-Model Compiler (Zero Hardcoded Facts)', dependsOn: ['tr_plan', 'tr_harvest'] },
      { stepId: 'tr_score', handlerKey: 'tr.score_and_rank', agentId: 'tr_financial_lab', name: 'Evidence Scoring 2.0 (5-Axis) & Monte Carlo', dependsOn: ['tr_plan', 'tr_discover', 'tr_finance'] },
      { stepId: 'tr_redteam', handlerKey: 'tr.red_team_adversarial', agentId: 'tr_red_team_ic', name: 'Thesis Assassination Engine & VOI Prioritization', dependsOn: ['tr_plan', 'tr_harvest', 'tr_finance', 'tr_score'] },
      { stepId: 'tr_synth', handlerKey: 'tr.synthesize_thesis', agentId: 'tr_thesis_architect', name: 'Synthesise V4 Thesis, Evidence Graph & IC Prep Pack', dependsOn: ['tr_plan', 'tr_harvest', 'tr_discover', 'tr_finance', 'tr_score', 'tr_redteam'] },
    ],
  });

  // Simulate a 60s Vercel serverless kill after Steps 0–4 complete
  const partialRun = await executeRunWithLease(created.run.id, 'sim_killed_lambda', {
    maxStepsPerTick: 5,
  });
  assert.ok(partialRun, 'Expected partial run after executing Steps 0–4');
  assert.notEqual(partialRun.state, 'completed', 'Partial run must not be completed yet');

  for (let i = 0; i < 5; i += 1) {
    assert.equal(
      partialRun.steps[i].status,
      'completed',
      `Step ${i} (${partialRun.steps[i].stepId}) should be checkpointed as completed`
    );
  }
  assert.equal(partialRun.steps[5].stepId, 'tr_redteam');
  assert.equal(partialRun.steps[5].status, 'pending', 'Step 5 (tr_redteam) should remain unfinished');
  assert.equal(partialRun.steps[6].stepId, 'tr_synth');
  assert.equal(partialRun.steps[6].status, 'pending', 'Step 6 (tr_synth) should remain unfinished');

  // Resume cleanly via POST /api/theses/stream with { resumeRunId }
  const resumeRes = await streamPOST(
    authPostReq('http://localhost/api/theses/stream', {
      signedToken: orgA.signedToken,
      body: { resumeRunId: created.run.id },
    })
  );

  assert.equal(resumeRes.status, 200, `Expected HTTP 200 when resuming run ${created.run.id}, got ${resumeRes.status}`);
  const events = await parseNdjsonEvents(resumeRes);

  const startEvent = events.find((e) => e.type === 'start');
  assert.ok(startEvent, 'Expected start event on resumed stream');
  assert.equal(startEvent.runId, created.run.id);

  const errorEvents = events.filter((e) => e.type === 'error');
  assert.equal(errorEvents.length, 0, `Unexpected resume stream error: ${JSON.stringify(errorEvents)}`);

  const startedStepIds = events.filter((e) => e.type === 'step_started').map((e) => e.stepId);
  const completedEvents = events.filter((e) => e.type === 'step_completed');
  const completedStepIds = completedEvents.map((e) => e.stepId);

  // Steps 0–4 replayed as completed without re-execution
  const preCompletedIds = ['tr_plan', 'tr_harvest', 'tr_discover', 'tr_finance', 'tr_score'];
  for (const sid of preCompletedIds) {
    assert.ok(
      completedEvents.some((e) => e.stepId === sid && e.status === 'completed'),
      `Expected checkpointed step ${sid} to be replayed as completed`
    );
    assert.ok(
      !startedStepIds.includes(sid),
      `Checkpointed step ${sid} must NOT be re-executed on resume`
    );
  }

  // Steps 5 & 6 executed live on the resumed stream
  for (const sid of ['tr_redteam', 'tr_synth']) {
    assert.ok(startedStepIds.includes(sid), `Expected remaining step ${sid} to emit step_started on resume`);
    assert.ok(
      completedEvents.some((e) => e.stepId === sid && e.status === 'completed'),
      `Expected remaining step ${sid} to complete cleanly on resume`
    );
  }

  assert.deepEqual(completedStepIds, EXPECTED_STEP_IDS, 'All 7 steps should report completed in order');

  const completeEvent = events[events.length - 1];
  assert.equal(completeEvent.type, 'complete', 'Resumed stream must terminate with complete event');
  assert.equal(completeEvent.runId, created.run.id);
  assert.equal(completeEvent.runState, 'completed');
  assert.ok(completeEvent.thesis && completeEvent.thesis.id, 'Resumed complete event must include thesis.id');

  const persisted = await getOrgThesis(orgA.principal, completeEvent.thesis.id);
  assert.ok(persisted, 'Expected resumed thesis to be persisted in storage');
  assertTwentyFiveSections(persisted);

  checkpointedRunId = created.run.id;
  checkpointedThesisId = persisted.id;
});

test('R3. Already-Completed Run Instant Reconnect via { resumeRunId } (Zero Duplicates)', async () => {
  assert.ok(checkpointedRunId && checkpointedThesisId, 'Requires completed run from R2');

  const thesesBefore = await listOrgTheses(orgA.principal);

  // 1. Stream endpoint instant reconnect
  const streamRes = await streamPOST(
    authPostReq('http://localhost/api/theses/stream', {
      signedToken: orgA.signedToken,
      body: { resumeRunId: checkpointedRunId },
    })
  );
  assert.equal(streamRes.status, 200, `Expected HTTP 200 on stream instant reconnect, got ${streamRes.status}`);
  const streamEvents = await parseNdjsonEvents(streamRes);
  assert.equal(
    streamEvents.filter((e) => e.type === 'error').length,
    0,
    'Instant reconnect stream must not emit errors'
  );
  assert.equal(
    streamEvents.filter((e) => e.type === 'step_started').length,
    0,
    'Already-completed run must not re-execute any step on stream reconnect'
  );
  const completeEv = streamEvents.find((e) => e.type === 'complete');
  assert.ok(completeEv, 'Expected complete event on already-completed stream reconnect');
  assert.equal(completeEv.runId, checkpointedRunId);
  assert.equal(completeEv.thesis.id, checkpointedThesisId);

  // 2. Sync endpoint instant reconnect
  const syncRes = await thesesPOST(
    authPostReq('http://localhost/api/theses', {
      signedToken: orgA.signedToken,
      body: { resumeRunId: checkpointedRunId },
    })
  );
  assert.ok(
    syncRes.status === 200 || syncRes.status === 201,
    `Expected HTTP 200/201 on sync instant reconnect, got ${syncRes.status}`
  );
  const syncData = await syncRes.json();
  assert.equal(syncData.runId, checkpointedRunId);
  assert.ok(syncData.thesis, 'Expected persisted thesis in sync reconnect response');
  assert.equal(syncData.thesis.id, checkpointedThesisId);

  // Verify zero duplicate theses created in storage
  const thesesAfter = await listOrgTheses(orgA.principal);
  assert.equal(
    thesesAfter.length,
    thesesBefore.length,
    `Expected thesis count to remain ${thesesBefore.length} without duplicates, got ${thesesAfter.length}`
  );
});

test('R4. Cross-Tenant Resume Security Isolation (Org B -> Org A resumeRunId returns 404)', async () => {
  assert.ok(checkpointedRunId && checkpointedThesisId, 'Requires run from R2');

  // 1. Cross-tenant resume attempt on POST /api/theses/stream
  const streamCrossRes = await streamPOST(
    authPostReq('http://localhost/api/theses/stream', {
      signedToken: orgB.signedToken,
      body: { resumeRunId: checkpointedRunId },
    })
  );
  assert.equal(
    streamCrossRes.status,
    404,
    `Expected HTTP 404 for cross-tenant stream resume, got ${streamCrossRes.status}`
  );
  const streamCrossText = await streamCrossRes.text();
  assert.ok(!streamCrossText.includes(checkpointedThesisId), '404 response must not leak Org A thesisId');
  assert.ok(!streamCrossText.includes('Indian Sports Wear'), '404 response must not leak Org A industry');
  const streamCrossJson = JSON.parse(streamCrossText);
  assert.equal(streamCrossJson.thesis, undefined, '404 response must not include thesis payload');

  // 2. Cross-tenant resume attempt on POST /api/theses
  const syncCrossRes = await thesesPOST(
    authPostReq('http://localhost/api/theses', {
      signedToken: orgB.signedToken,
      body: { resumeRunId: checkpointedRunId },
    })
  );
  assert.equal(
    syncCrossRes.status,
    404,
    `Expected HTTP 404 for cross-tenant sync resume, got ${syncCrossRes.status}`
  );
  const syncCrossText = await syncCrossRes.text();
  assert.ok(!syncCrossText.includes(checkpointedThesisId), '404 response must not leak Org A thesisId');
  assert.ok(!syncCrossText.includes('Indian Sports Wear'), '404 response must not leak Org A industry');
  const syncCrossJson = JSON.parse(syncCrossText);
  assert.equal(syncCrossJson.thesis, undefined, '404 response must not include thesis payload');

  // 3. Nonexistent runId also returns HTTP 404 on both endpoints
  const missingRunId = `run_nonexistent_${uniqId('404')}`;
  const missingStreamRes = await streamPOST(
    authPostReq('http://localhost/api/theses/stream', {
      signedToken: orgA.signedToken,
      body: { resumeRunId: missingRunId },
    })
  );
  assert.equal(missingStreamRes.status, 404, 'Nonexistent runId must return 404 on stream endpoint');

  const missingSyncRes = await thesesPOST(
    authPostReq('http://localhost/api/theses', {
      signedToken: orgA.signedToken,
      body: { resumeRunId: missingRunId },
    })
  );
  assert.equal(missingSyncRes.status, 404, 'Nonexistent runId must return 404 on sync endpoint');
});

test('R5. Tight Wall-Clock Deadline Safety (deadlineAtMs: Date.now() + 3_000)', async () => {
  const progressEvents = [];
  const tightDeadlineMs = Date.now() + 3_000;

  const result = await generateAutonomousThesis(
    orgA.principal,
    {
      industry: 'Indian Sports Wear',
      subSector: 'Direct-to-consumer technical activewear',
      geography: 'India',
      currency: 'INR_CR',
      researchMode: 'deep_research',
      enableLivePublicDiscovery: false,
      disableLiveNetwork: true,
      disableLiveLlm: true,
      seed: 20261210,
    },
    {
      deadlineAtMs: tightDeadlineMs,
      onProgress: (ev) => {
        progressEvents.push(ev);
      },
    }
  );

  assert.equal(result.runState, 'completed', 'Tight-deadline run must complete cleanly');
  assert.ok(result.runId, 'Expected runId');
  assert.ok(result.thesis && result.thesis.id, 'Expected persisted thesis under tight deadline');

  const completedSteps = progressEvents.filter((e) => e.type === 'step_completed');
  assert.equal(completedSteps.length, 7, `Expected all 7 stages to complete under tight deadline, got ${completedSteps.length}`);
  assert.deepEqual(
    completedSteps.map((e) => e.stepId),
    EXPECTED_STEP_IDS
  );
  for (const stepEv of completedSteps) {
    assert.equal(stepEv.status, 'completed', `Stage ${stepEv.stepId} must complete cleanly under tight deadline`);
  }

  const persisted = await getOrgThesis(orgA.principal, result.thesis.id);
  assert.ok(persisted, 'Tight-deadline thesis must be durably persisted');
  assertTwentyFiveSections(persisted);
});

test('R6. PostgreSQL JSONB Sanitizer Repairs Sliced Emoji Lone Surrogates & NUL Bytes', async () => {
  const { sanitizePgString } = await import('../src/lib/platform/db.ts');

  // Simulate String.prototype.slice() cutting a 4-byte emoji ('🏃') right in half -> lone high surrogate \uD83C
  const slicedEmoji = 'Indian Sports Wear 🏃'.slice(0, 20);
  const rawJson = JSON.stringify({
    claim: slicedEmoji,
    nulField: 'Revenue\u0000Report',
    validEmoji: 'Growth 🚀 2026',
    loneLow: '\uDFC3 trailing',
    literalBackslash: 'path\\\\ud83c',
  });

  const cleaned = sanitizePgString(rawJson);
  assert.ok(!cleaned.includes('\\u0000'), 'Must strip JSON-escaped NUL byte');
  assert.ok(!cleaned.includes('\u0000'), 'Must strip raw NUL byte');
  assert.ok(!cleaned.toLowerCase().includes('\\ud83c') || cleaned.toLowerCase().includes('\\\\ud83c'), 'Must repair lone high surrogate while preserving literal double-backslash');
  assert.ok(!cleaned.toLowerCase().includes('\\udfc3'), 'Must repair lone low surrogate');

  const parsed = JSON.parse(cleaned);
  assert.equal(parsed.nulField, 'RevenueReport');
  assert.equal(parsed.validEmoji, 'Growth 🚀 2026', 'Valid surrogate pairs must remain intact');
  assert.equal(parsed.literalBackslash, 'path\\\\ud83c', 'Escaped literal backslashes must not be corrupted');
  assert.ok(parsed.claim.includes('\uFFFD'), 'Lone high surrogate replaced with U+FFFD');
  assert.ok(parsed.loneLow.includes('\uFFFD'), 'Lone low surrogate replaced with U+FFFD');
});

test('R7. All 3 Research Modes (quick_scan, deep_research, ic_grade) Complete End-to-End via /api/theses/stream', async () => {
  const modeCases = [
    {
      industry: 'Indian Specialty Coffee',
      subSector: 'Artisanal roasted beans, ready-to-drink cold brew & cafe-to-home pods',
      researchMode: 'quick_scan',
      expectedMaxIterations: 1,
      seed: 20261211,
    },
    {
      industry: 'Indian Pet Nutrition',
      subSector: 'Clean-label dog & cat food, functional treats and veterinary supplements',
      researchMode: 'deep_research',
      expectedMaxIterations: 3,
      seed: 20261212,
    },
    {
      industry: 'Indian Electric Two Wheelers',
      subSector: 'Urban electric scooters, swappable LFP battery packs & charging infra',
      researchMode: 'ic_grade',
      expectedMaxIterations: 5,
      seed: 20261213,
    },
  ];

  const observedBudgets = [];

  for (const tc of modeCases) {
    const res = await streamPOST(
      authPostReq('http://localhost/api/theses/stream', {
        signedToken: orgA.signedToken,
        body: {
          industry: tc.industry,
          subSector: tc.subSector,
          geography: 'India',
          currency: 'INR_CR',
          researchMode: tc.researchMode,
          disableLiveNetwork: true,
          disableLiveLlm: true,
          seed: tc.seed,
        },
      })
    );

    assert.equal(
      res.status,
      200,
      `[${tc.researchMode}] Expected HTTP 200 from POST /api/theses/stream, got ${res.status}`
    );
    const contentType = res.headers.get('content-type') || '';
    assert.ok(
      contentType.includes('application/x-ndjson'),
      `[${tc.researchMode}] Expected application/x-ndjson content-type, got ${contentType}`
    );

    const events = await parseNdjsonEvents(res);
    const errorEvents = events.filter((e) => e.type === 'error');
    assert.equal(
      errorEvents.length,
      0,
      `[${tc.researchMode}] Unexpected stream error events: ${JSON.stringify(errorEvents)}`
    );

    const startEvent = events.find((e) => e.type === 'start');
    assert.ok(startEvent && startEvent.runId, `[${tc.researchMode}] Expected start event with runId`);
    assert.equal(startEvent.totalSteps, 7, `[${tc.researchMode}] Expected 7 pipeline steps`);
    assert.equal(
      startEvent.researchMode,
      tc.researchMode,
      `[${tc.researchMode}] Start event must preserve exact researchMode`
    );

    const completedEvents = events.filter((e) => e.type === 'step_completed');
    assert.equal(
      completedEvents.length,
      7,
      `[${tc.researchMode}] Expected 7 step_completed events, got ${completedEvents.length}`
    );
    assert.deepEqual(
      completedEvents.map((e) => e.stepId),
      EXPECTED_STEP_IDS,
      `[${tc.researchMode}] Expected all 7 ordered pipeline steps to complete`
    );
    for (const ev of completedEvents) {
      assert.equal(
        ev.status,
        'completed',
        `[${tc.researchMode}] Step ${ev.stepId} must report status === 'completed'`
      );
    }

    const completeEvent = events[events.length - 1];
    assert.equal(
      completeEvent.type,
      'complete',
      `[${tc.researchMode}] Final NDJSON event must be complete`
    );
    assert.equal(completeEvent.runId, startEvent.runId);
    assert.equal(completeEvent.runState, 'completed');
    assert.ok(completeEvent.thesis && completeEvent.thesis.id, `[${tc.researchMode}] Expected thesis.id`);

    const persisted = await getOrgThesis(orgA.principal, completeEvent.thesis.id);
    assert.ok(persisted, `[${tc.researchMode}] Expected thesis to persist and reload from storage`);
    assertTwentyFiveSections(persisted);
    assert.equal(
      persisted.researchMode,
      tc.researchMode,
      `[${tc.researchMode}] Persisted ThesisDocument must preserve exact researchMode`
    );

    const planBudget = persisted.v4ResearchPlan?.modeBudget;
    assert.ok(planBudget, `[${tc.researchMode}] Expected persisted v4ResearchPlan.modeBudget`);
    assert.equal(
      planBudget.mode,
      tc.researchMode,
      `[${tc.researchMode}] Planned modeBudget.mode must match`
    );
    assert.equal(
      planBudget.maxIterations,
      tc.expectedMaxIterations,
      `[${tc.researchMode}] Expected maxIterations=${tc.expectedMaxIterations}, got ${planBudget.maxIterations}`
    );

    observedBudgets.push({
      mode: tc.researchMode,
      maxIterations: planBudget.maxIterations,
      maxQueries: planBudget.maxQueries,
      monteCarloIterations: planBudget.monteCarloIterations,
    });
  }

  // Strictly distinct planned mode budgets across quick_scan (1), deep_research (3), ic_grade (5)
  assert.deepEqual(
    observedBudgets.map((b) => b.maxIterations),
    [1, 3, 5],
    'Expected strictly distinct maxIterations [1, 3, 5] across the 3 research modes'
  );
  assert.equal(
    new Set(observedBudgets.map((b) => b.maxQueries)).size,
    3,
    'Expected strictly distinct maxQueries across the 3 research modes'
  );
  assert.equal(
    new Set(observedBudgets.map((b) => b.monteCarloIterations)).size,
    3,
    'Expected strictly distinct monteCarloIterations across the 3 research modes'
  );
});

test('R8. Total External-Outage Fault-Injection Resilience Across All 3 Modes', async () => {
  const { buildDynamicResearchPlan, executeResearchLoopV4 } = await import(
    '../src/lib/radar/researchEngineV4.ts'
  );
  const { discoverStartupsV4 } = await import('../src/lib/radar/startupDiscoveryV4.ts');

  let outageFetchCalls = 0;
  const alwaysFailingFetch = async () => {
    outageFetchCalls += 1;
    throw new Error('ECONNRESET: upstream outage');
  };

  const modes = [
    { researchMode: 'quick_scan', industry: 'Indian Preventive Diagnostics', expectedMaxIterations: 1, seed: 20261221 },
    { researchMode: 'deep_research', industry: 'Indian Clean-Label Condiments', expectedMaxIterations: 3, seed: 20261222 },
    { researchMode: 'ic_grade', industry: 'Indian Grid-Scale Energy Storage', expectedMaxIterations: 5, seed: 20261223 },
  ];

  for (const tc of modes) {
    const callsBefore = outageFetchCalls;

    // 1. Research loop under total external outage: never throws uncaught, returns honest degraded adapter logs, zero fabricated items
    const plan = buildDynamicResearchPlan({
      industry: tc.industry,
      geography: 'India',
      researchMode: tc.researchMode,
    });
    assert.equal(plan.modeBudget.maxIterations, tc.expectedMaxIterations);

    const loopResult = await executeResearchLoopV4({
      plan,
      enableLiveNetwork: true,
      currency: 'INR',
      fetchImpl: alwaysFailingFetch,
    });

    assert.ok(
      outageFetchCalls > callsBefore,
      `[${tc.researchMode}] Expected executeResearchLoopV4 to invoke failing fetchImpl`
    );
    assert.equal(loopResult.researchMode, tc.researchMode);
    assert.ok(
      Array.isArray(loopResult.adapterLogs) && loopResult.adapterLogs.length > 0,
      `[${tc.researchMode}] Expected non-empty adapterLogs under total outage`
    );
    const degradedLogs = loopResult.adapterLogs.filter((l) => l.status === 'degraded');
    assert.ok(
      degradedLogs.length > 0,
      `[${tc.researchMode}] Expected honest degraded adapter logs under ECONNRESET outage, got: ${JSON.stringify(loopResult.adapterLogs)}`
    );
    assert.ok(
      degradedLogs.some((l) => /ECONNRESET|upstream outage/i.test(l.note || '')),
      `[${tc.researchMode}] Expected degraded log note to surface upstream outage reason`
    );
    assert.equal(
      loopResult.adapterLogs.filter((l) => l.status === 'ok').length,
      0,
      `[${tc.researchMode}] No live adapter may report ok during total ECONNRESET outage`
    );
    assert.equal(
      loopResult.independentSourceCount,
      0,
      `[${tc.researchMode}] Must return 0 independent sources (zero fabricated data) during total outage`
    );
    assert.equal(
      loopResult.observations.length,
      0,
      `[${tc.researchMode}] Must return 0 numeric observations (zero fabricated data) during total outage`
    );

    // 2. Startup discovery under total external outage: never throws uncaught, zero fabricated startups
    const discoveryCallsBefore = outageFetchCalls;
    const discoveryResult = await discoverStartupsV4(orgA.principal, {
      industry: tc.industry,
      geography: 'India',
      enableLivePublicDiscovery: true,
      fetchImpl: alwaysFailingFetch,
    });

    assert.ok(
      outageFetchCalls > discoveryCallsBefore,
      `[${tc.researchMode}] Expected discoverStartupsV4 to invoke failing fetchImpl`
    );
    assert.equal(
      discoveryResult.zeroFabricatedStartupsVerified,
      true,
      `[${tc.researchMode}] zeroFabricatedStartupsVerified must remain true under outage`
    );
    assert.equal(
      discoveryResult.profiles.length,
      0,
      `[${tc.researchMode}] Must fabricate 0 startups during total external outage`
    );
    assert.match(
      discoveryResult.coverageDisclosure,
      /0 startups|ZERO fabricated/i,
      `[${tc.researchMode}] coverageDisclosure must honestly disclose zero discovered startups`
    );

    // 3. Full 7-stage generateAutonomousThesis under tight 1.5s deadline across all 3 modes
    const progressEvents = [];
    const genResult = await generateAutonomousThesis(
      orgA.principal,
      {
        industry: tc.industry,
        geography: 'India',
        currency: 'INR_CR',
        researchMode: tc.researchMode,
        enableLivePublicDiscovery: false,
        disableLiveNetwork: true,
        disableLiveLlm: true,
        seed: tc.seed,
      },
      {
        deadlineAtMs: Date.now() + 1_500,
        onProgress: (ev) => {
          progressEvents.push(ev);
        },
      }
    );

    assert.equal(
      genResult.runState,
      'completed',
      `[${tc.researchMode}] Tight 1.5s deadline run must complete cleanly`
    );
    assert.ok(genResult.runId, `[${tc.researchMode}] Expected runId`);
    assert.ok(genResult.thesis && genResult.thesis.id, `[${tc.researchMode}] Expected persisted thesis`);

    const stepCompleted = progressEvents.filter((e) => e.type === 'step_completed');
    assert.equal(
      stepCompleted.length,
      7,
      `[${tc.researchMode}] Expected all 7 stages to emit step_completed under 1.5s deadline, got ${stepCompleted.length}`
    );
    assert.deepEqual(
      stepCompleted.map((e) => e.stepId),
      EXPECTED_STEP_IDS,
      `[${tc.researchMode}] Expected ordered 7-stage completion`
    );
    for (const ev of stepCompleted) {
      assert.equal(
        ev.status,
        'completed',
        `[${tc.researchMode}] Stage ${ev.stepId} must complete cleanly under tight deadline`
      );
    }

    const persisted = await getOrgThesis(orgA.principal, genResult.thesis.id);
    assert.ok(persisted, `[${tc.researchMode}] Thesis must persist cleanly to storage`);
    assertTwentyFiveSections(persisted);
    assert.equal(persisted.researchMode, tc.researchMode);
    assert.equal(persisted.v4ResearchPlan?.modeBudget?.maxIterations, tc.expectedMaxIterations);
  }
});
