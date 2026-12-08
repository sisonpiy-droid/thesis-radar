import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_MANDATE,
  MANDATE_TEMPLATES,
} from '../src/lib/radar/presets.ts';
import { STARTER_CANDIDATES } from './_legacy_fixtures.ts';
import {
  checkBuzzwordFree,
  deconstructMandate,
  parseCandidatesCsv,
  runDiscoveryPipeline,
} from '../src/lib/radar/engine.ts';
import {
  normalizeGithubRepo,
  parseGithubRepoPayload,
  parseHtmlSignals,
  harvestLiveSignals,
} from '../src/lib/radar/harvester.ts';
import {
  isPrivateIp,
  signWebhookPayload,
  validateExternalUrl,
  verifyWebhookSignature,
} from '../src/lib/radar/security.ts';
import {
  buildAffinityCrmCsv,
  buildWebhookPayload,
  buildWeeklyDigestHtml,
} from '../src/lib/radar/exporter.ts';
import { testModelConnectivity } from '../src/lib/radar/llm.ts';
import { GET as healthGet } from '../src/app/api/health/route.ts';
import { POST as discoverPost } from '../src/app/api/discover/route.ts';
import { POST as webhookPost } from '../src/app/api/webhook/route.ts';
import { POST as testModelPost } from '../src/app/api/test-model/route.ts';
import { POST as scoutPost } from '../src/app/api/scout/route.ts';

test('1. Node 1 Thesis Deconstructor extracts positive vectors, anti-thesis guards, stage & geo', () => {
  const vectors = deconstructMandate(DEFAULT_MANDATE);
  assert.equal(vectors.targetStage, 'Seed');
  assert.equal(vectors.targetGeo, 'US & India');
  assert.ok(vectors.positiveVectors.includes('voice agent'));
  assert.ok(vectors.positiveVectors.includes('deterministic'));
  assert.ok(vectors.antiThesisGuards.includes('crypto token'));
  assert.ok(vectors.antiThesisGuards.includes('generic chatbot wrapper'));
  assert.ok(vectors.positiveVectors.length >= DEFAULT_MANDATE.positiveKeywords.length);
});

test('2. Pre-Consensus Gems rank in TIER_1_MEET_NOW under Vertical AI mandate', async () => {
  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
  });

  const tier1Names = res.rankedDossiers
    .filter((d) => d.convictionTier === 'TIER_1_MEET_NOW')
    .map((d) => d.candidate.companyName);

  assert.ok(tier1Names.includes('VaaniGrid Voice OS'), 'VaaniGrid should be Tier 1');
  assert.ok(tier1Names.includes('TraceVault Sandbox'), 'TraceVault should be Tier 1');
  assert.ok(tier1Names.includes('ClaimForge Health'), 'ClaimForge should be Tier 1');
  assert.equal(res.summary.tier1Count, 3);
  assert.equal(res.summary.totalScanned, STARTER_CANDIDATES.length);

  const claimForge = res.rankedDossiers.find((d) => d.candidate.companyName === 'ClaimForge Health');
  assert.equal(claimForge?.timingWindow, 'PRE_CONSENSUS_STEALTH');
  assert.ok((claimForge?.compositeConvictionScore ?? 0) >= 75);
});

test('3. Cross-mandate switching promotes India Consumer brand PranaSip to #1 TIER_1_MEET_NOW', async () => {
  const consumerMandate = MANDATE_TEMPLATES.find((t) => t.id === 'india-consumer-repeat')?.mandate;
  assert.ok(consumerMandate);

  const res = await runDiscoveryPipeline({
    mandate: consumerMandate,
    candidates: STARTER_CANDIDATES,
  });

  assert.equal(res.rankedDossiers[0].candidate.companyName, 'PranaSip Refill Nutrition');
  assert.equal(res.rankedDossiers[0].convictionTier, 'TIER_1_MEET_NOW');
  assert.ok(res.rankedDossiers[0].compositeConvictionScore >= 80);
});

test('4. Node 4 Skeptic demotes Hype-Without-Distribution trap even when stuffed with positive keywords', async () => {
  const hypeTrapCandidate = {
    id: 'cand-hype-stealth-trap',
    companyName: 'HyperAgentic BuzzFlow',
    websiteUrl: 'https://example.com',
    sector: 'Vertical AI & Agentic Workflows',
    stage: 'Seed',
    geography: 'US & India',
    foundedYear: 2026,
    founderSummary: 'Viral Twitter influencer and social media marketer.',
    priorCompanies: ['Growth Agency'],
    pitchDescription:
      'Enterprise agentic workflow voice agent SDK with compliance api and telemetry. 65k waitlist signups and 500% Twitter hype after viral ProductHunt launch.',
    githubStars: 180,
    githubStarGrowth30dPct: 12,
    weeklyCommits: 4,
    hiringRolesOpen: 1,
    hiringVelocityPct: 8,
    pricingSignal: '$12/mo consumer waitlist',
    tractionNote: '65k waitlist signups, <2% paid conversion, zero enterprise retention.',
    sourceChannel: 'live-web',
  };

  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: [STARTER_CANDIDATES[0], hypeTrapCandidate],
  });

  const trapDossier = res.rankedDossiers.find((d) => d.id === 'cand-hype-stealth-trap');
  assert.ok(trapDossier);
  assert.equal(trapDossier.reRankedBySkeptic, true);
  assert.equal(res.summary.skepticRerankTriggered, true);
  assert.ok(trapDossier.hypeTrapFlags.includes('Hype Without Distribution'));
  assert.notEqual(trapDossier.convictionTier, 'TIER_1_MEET_NOW');
  assert.equal(trapDossier.convictionTier, 'FILTERED_ANTI_THESIS');
  // Verify decay sparkline (end lower than mid-peak)
  assert.equal(trapDossier.sparkline6m.length, 6);
  assert.ok(trapDossier.sparkline6m[5] < trapDossier.sparkline6m[2]);
});

test('5. Anti-Thesis exclusions catch crypto token & generic chatbot wrapper into FILTERED_ANTI_THESIS', async () => {
  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
  });

  const promptVerse = res.rankedDossiers.find((d) => d.id === 'cand-promptverse');
  const agentCoin = res.rankedDossiers.find((d) => d.id === 'cand-tokenswap');

  assert.equal(promptVerse?.convictionTier, 'FILTERED_ANTI_THESIS');
  assert.ok(promptVerse?.antiThesisHits.includes('generic chatbot wrapper'));
  assert.ok(promptVerse?.antiThesisHits.includes('prompt marketplace'));
  assert.ok(promptVerse?.hypeTrapFlags.includes('Hype Without Distribution'));
  assert.equal(promptVerse?.reRankedBySkeptic, true);

  assert.equal(agentCoin?.convictionTier, 'FILTERED_ANTI_THESIS');
  assert.ok(agentCoin?.antiThesisHits.includes('crypto token'));
  assert.equal(agentCoin?.reRankedBySkeptic, true);
});

test('6. Node 5 Warm-Intro Strategist cites [S1..S4] inline and guarantees zero VC buzzwords', async () => {
  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
  });

  for (const d of res.rankedDossiers) {
    assert.equal(d.warmIntro.buzzwordCheckPassed, true, `${d.candidate.companyName} failed buzzword check`);
    assert.match(d.warmIntro.partnerColdNote, /\[S1\]/);
    assert.match(d.warmIntro.partnerColdNote, /\[S2\]/);
    assert.match(d.warmIntro.partnerColdNote, /\[S3\]/);
    assert.ok(d.warmIntro.citedSignalIds.includes('S1'));
    assert.ok(d.warmIntro.mutualBridgeHint.length > 15);
  }

  // Verify buzzword detector actually catches banned VC fluff
  const badCheck = checkBuzzwordFree(
    "Loved what you're building! Huge synergy with our disruptive AI thesis."
  );
  assert.equal(badCheck.passed, false);
  assert.ok(badCheck.found.includes("loved what you're building"));
  assert.ok(badCheck.found.includes('synergy'));
  assert.ok(badCheck.found.includes('disruptive'));
});

test('7. Pipeline status preservation & 7-span OpenTelemetry trace completeness', async () => {
  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
    pipelineStatuses: {
      'cand-vaanivoice': 'PARTNER_MEETING',
      'cand-ledgerloop': 'SENT_TO_IC',
    },
  });

  const vaani = res.rankedDossiers.find((d) => d.id === 'cand-vaanivoice');
  const trace = res.rankedDossiers.find((d) => d.id === 'cand-ledgerloop');
  const claim = res.rankedDossiers.find((d) => d.id === 'cand-claimforge');

  assert.equal(vaani?.pipelineStatus, 'PARTNER_MEETING');
  assert.equal(trace?.pipelineStatus, 'SENT_TO_IC');
  assert.equal(claim?.pipelineStatus, 'DISCOVERED');

  assert.equal(res.spans.length, 7);
  assert.ok(res.spans[0].nodeName.includes('Node 1'));
  assert.ok(res.spans[6].nodeName.includes('Node 7'));
  assert.ok(res.totalLatencyMs >= 1);
  assert.ok(res.totalTokensEstimate > 0);
});

test('8. parseCandidatesCsv handles quoted fields, semicolons, numeric coercion, and defaults', () => {
  const csv = [
    'companyName,websiteUrl,githubRepo,sector,stage,geography,priorCompanies,pitchDescription,githubStars,weeklyCommits,hiringRolesOpen,tractionNote',
    '"Kinetix Ops, Inc.",https://kinetix.example.com,kinetix/runtime,Agentic Infra,Seed,"US & India","Stripe; IIT Madras","Deterministic workflow SDK, sub-100ms latency",1450,52,4,"8 paid enterprise pilots"',
    'PlainCo,,plain/repo,DevTools,Pre-Seed,Global,Google,Open-source Rust compiler CLI,320,24,2,Adopted organically',
  ].join('\n');

  const parsed = parseCandidatesCsv(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].companyName, 'Kinetix Ops, Inc.');
  assert.deepEqual(parsed[0].priorCompanies, ['Stripe', 'IIT Madras']);
  assert.equal(parsed[0].githubStars, 1450);
  assert.equal(parsed[0].weeklyCommits, 52);
  assert.equal(parsed[0].sourceChannel, 'csv-import');
  assert.equal(parsed[1].stage, 'Pre-Seed');
});

test('9. Harvester parsing helpers normalize GitHub URLs, parse REST payloads, and extract HTML signals', () => {
  assert.equal(normalizeGithubRepo('vercel/ai'), 'vercel/ai');
  assert.equal(normalizeGithubRepo('https://github.com/vercel/ai.git'), 'vercel/ai');
  assert.equal(normalizeGithubRepo('https://github.com/owner/repo/tree/main'), 'owner/repo');
  assert.equal(normalizeGithubRepo('not-a-repo'), null);
  assert.equal(normalizeGithubRepo('../etc/passwd'), null);

  const gh = parseGithubRepoPayload(
    {
      full_name: 'vercel/ai',
      stargazers_count: 14200,
      forks_count: 2300,
      open_issues_count: 110,
      language: 'TypeScript',
      pushed_at: '2026-12-01T10:00:00Z',
      topics: ['ai', 'sdk'],
    },
    'vercel/ai'
  );
  assert.equal(gh.stars, 14200);
  assert.equal(gh.forks, 2300);
  assert.equal(gh.language, 'TypeScript');

  const html = `
    <html>
      <head>
        <title>TraceVault &amp; Co — Enterprise Agent Sandboxes</title>
        <meta content="Deterministic microVM sandboxes with SOC 2 compliance and API SDK." name="description" />
      </head>
      <body>
        <nav><a href="/pricing">Pricing $299/mo</a> <a href="/careers">We're hiring!</a></nav>
        <main>Trusted by 190+ AI teams. Enterprise Dedicated VPC and HIPAA audit logs. Read our API docs on github.com/tracevault/sdk.</main>
      </body>
    </html>
  `;
  const parsed = parseHtmlSignals(html);
  assert.equal(parsed.title, 'TraceVault & Co — Enterprise Agent Sandboxes');
  assert.match(parsed.metaDescription ?? '', /SOC 2 compliance/);
  assert.ok(parsed.signals.some((s) => s.includes('Enterprise')));
  assert.ok(parsed.signals.some((s) => s.includes('pricing')));
  assert.ok(parsed.signals.some((s) => s.includes('hiring')));
  assert.ok(parsed.signals.some((s) => s.includes('Security')));
  assert.ok(parsed.signals.some((s) => s.includes('API')));
});

test('10. SSRF URL validator blocks private/loopback/metadata/non-HTTP(S) and HMAC signer verifies cleanly', async () => {
  const blockedUrls = [
    'http://127.0.0.1:8080/hook',
    'http://localhost:3000/api/health',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.5/internal',
    'http://172.16.4.2/secret',
    'http://192.168.1.1/admin',
    'http://[::1]/loopback',
    'http://[::ffff:127.0.0.1]/mapped',
    'http://metadata.google.internal/computeMetadata/v1/',
    'file:///etc/passwd',
    'ftp://example.com/data',
    'https://user:pass@example.com/hook',
    'http://redis:6379/',
  ];

  for (const url of blockedUrls) {
    const check = validateExternalUrl(url);
    assert.equal(check.ok, false, `Expected SSRF guard to block ${url}`);
  }

  assert.equal(isPrivateIp('169.254.169.254'), true);
  assert.equal(isPrivateIp('fe80::1'), true);
  assert.equal(isPrivateIp('fd12:3456::1'), true);
  assert.equal(isPrivateIp('8.8.8.8'), false);

  const valid = validateExternalUrl('https://hooks.slack.com/services/T00/B00/XYZ');
  assert.equal(valid.ok, true);

  // Harvester SSRF block test (no network call attempted for metadata IP)
  const blockedHarvest = await harvestLiveSignals({
    companyName: 'SSRF Test',
    websiteUrl: 'http://169.254.169.254/latest/meta-data/',
    skipDnsCheck: true,
  });
  assert.equal(blockedHarvest.websiteFetched, false);
  assert.match(blockedHarvest.note, /SSRF guard/i);

  // HMAC-SHA256 signing & verification
  const payload = JSON.stringify({ event: 'tier1_alert', company: 'VaaniGrid' });
  const sig = signWebhookPayload(payload, 'super-secret-key');
  assert.match(sig, /^sha256=[0-9a-f]{64}$/);
  assert.equal(verifyWebhookSignature(payload, 'super-secret-key', sig), true);
  assert.equal(verifyWebhookSignature(payload, 'wrong-key', sig), false);
});

test('11. Printable HTML Weekly Digest escapes XSS & Affinity CRM CSV neutralizes formula injection', async () => {
  const xssAndFormulaCandidate = {
    ...STARTER_CANDIDATES[0],
    id: 'cand-security-test',
    companyName: '=HYPERLINK("http://evil.com","Click")<script>alert(1)</script>',
  };

  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: [xssAndFormulaCandidate],
  });

  const html = buildWeeklyDigestHtml(res);
  assert.ok(html.includes('<!DOCTYPE html>'));
  assert.ok(html.includes('@media print'));
  assert.equal(html.includes('<script>alert(1)</script>'), false, 'Raw <script> tag must be escaped');
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));

  const csv = buildAffinityCrmCsv(res.rankedDossiers, DEFAULT_MANDATE);
  assert.ok(csv.includes('Organization Name'));
  // Formula cell must be prefixed with leading single quote
  assert.ok(csv.includes(`"'=HYPERLINK`), 'CSV formula injection must be neutralized');
});

test('12. Webhook payload formatters produce valid Slack Block Kit, Affinity & Airtable structures', async () => {
  const res = await runDiscoveryPipeline({
    mandate: DEFAULT_MANDATE,
    candidates: STARTER_CANDIDATES,
  });

  const slack = buildWebhookPayload('slack', {
    mandate: DEFAULT_MANDATE,
    dossiers: res.rankedDossiers,
    summary: res.summary,
    runId: res.runId,
  });
  assert.ok(Array.isArray(slack.blocks));
  assert.ok(typeof slack.text === 'string' && slack.text.includes('ThesisRadar'));

  const affinity = buildWebhookPayload('affinity', {
    mandate: DEFAULT_MANDATE,
    dossiers: res.rankedDossiers,
  });
  assert.equal(affinity.schema, 'affinity-list-entries-v1');
  assert.equal(affinity.entries.length, STARTER_CANDIDATES.length);

  const airtable = buildWebhookPayload('airtable', {
    mandate: DEFAULT_MANDATE,
    dossiers: res.rankedDossiers,
  });
  assert.ok(Array.isArray(airtable.records));
  assert.equal(airtable.records.length, STARTER_CANDIDATES.length);
});

const { createVisitorSession, registerUserAndOrg, getSessionCookieName } = await import('../src/lib/platform/auth.ts');
const sessionHeaders = (token) => ({
  'Content-Type': 'application/json',
  cookie: `${getSessionCookieName()}=${token}`,
  'sec-fetch-site': 'same-origin',
});

test('13. Local LLM connectivity & API routes (/health, /discover, /webhook, /test-model) execute cleanly', async () => {
  const visitor = await createVisitorSession();
  const acct = await registerUserAndOrg({ email: `wh-admin-${Date.now()}@t13.test`, password: 'StrongPassword#2026', displayName: 'T13 Admin', orgName: 'T13 Org' });
  const localCheck = await testModelConnectivity({ provider: 'local' });
  assert.equal(localCheck.ok, true);
  assert.equal(localCheck.mode, 'local-signal-engine');

  const healthRes = await healthGet();
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.status, 'ok');
  assert.equal(healthJson.service, 'thesis-radar');

  const discoverRes = await discoverPost(
    new Request('http://localhost/api/discover', {
      method: 'POST',
      headers: sessionHeaders(visitor.signedToken),
      body: JSON.stringify({
        mandate: DEFAULT_MANDATE,
        candidates: STARTER_CANDIDATES,
        enableLiveHarvest: false,
      }),
    })
  );
  assert.equal(discoverRes.status, 200);
  const discoverJson = await discoverRes.json();
  assert.equal(discoverJson.summary.totalScanned, STARTER_CANDIDATES.length);

  // Anonymous (no session) calls to expensive/outbound routes are rejected before any handler logic
  for (const [fn, url] of [[discoverPost, 'discover'], [scoutPost, 'scout'], [testModelPost, 'test-model'], [webhookPost, 'webhook']]) {
    const anon = await fn(new Request(`http://localhost/api/${url}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    assert.equal(anon.status, 401, `Anonymous POST /api/${url} must be 401`);
  }
  const visitorWebhook = await webhookPost(new Request('http://localhost/api/webhook', { method: 'POST', headers: sessionHeaders(visitor.signedToken), body: '{}' }));
  assert.equal(visitorWebhook.status, 403, 'Visitor sessions cannot use outbound webhooks (account required)');

  // Webhook SSRF block via API route
  const ssrfRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      headers: sessionHeaders(acct.signedToken),
      body: JSON.stringify({
        url: 'http://169.254.169.254/latest/meta-data/',
        format: 'slack',
        dryRun: true,
      }),
    })
  );
  assert.equal(ssrfRes.status, 400);
  const ssrfJson = await ssrfRes.json();
  assert.equal(ssrfJson.ok, false);

  // Webhook dry-run via API route
  const dryRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      headers: sessionHeaders(acct.signedToken),
      body: JSON.stringify({
        url: 'https://hooks.slack.com/services/T000/B000/DRYRUN',
        format: 'slack',
        dryRun: true,
        result: discoverJson,
      }),
    })
  );
  assert.equal(dryRes.status, 200);
  const dryJson = await dryRes.json();
  assert.equal(dryJson.ok, true);
  assert.equal(dryJson.dryRun, true);
  assert.match(dryJson.signature, /^sha256=/);

  // Test-model route in local mode
  const modelRes = await testModelPost(
    new Request('http://localhost/api/test-model', {
      method: 'POST',
      headers: sessionHeaders(visitor.signedToken),
      body: JSON.stringify({ provider: 'local' }),
    })
  );
  assert.equal(modelRes.status, 200);
  const modelJson = await modelRes.json();
  assert.equal(modelJson.ok, true);
});

test('14. POST /api/scout runs live GitHub/HTML harvest or graceful fallback and returns scored dossier', async () => {
  const visitor = await createVisitorSession();
  // Missing companyName returns 400
  const badRes = await scoutPost(
    new Request('http://localhost/api/scout', {
      method: 'POST',
      headers: sessionHeaders(visitor.signedToken),
      body: JSON.stringify({ githubRepo: 'vercel/ai' }),
    })
  );
  assert.equal(badRes.status, 400);

  // Valid live scout (uses safe public repo + SSRF-blocked URL to verify dual handling)
  const res = await scoutPost(
    new Request('http://localhost/api/scout', {
      method: 'POST',
      headers: sessionHeaders(visitor.signedToken),
      body: JSON.stringify({
        companyName: 'Vercel AI SDK',
        githubRepo: 'vercel/ai',
        websiteUrl: 'http://127.0.0.1/blocked',
        sector: 'Agentic Infrastructure',
        pitchDescription: 'Open-source deterministic enterprise AI SDK and workflow telemetry runtime.',
        mandate: DEFAULT_MANDATE,
      }),
    })
  );
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.candidate.companyName, 'Vercel AI SDK');
  assert.equal(json.harvest.websiteFetched, false);
  assert.match(json.harvest.note, /SSRF guard/i);
  assert.ok(json.dossier);
  assert.equal(json.dossier.warmIntro.buzzwordCheckPassed, true);
  assert.ok(json.dossier.signals.length >= 4);
});
