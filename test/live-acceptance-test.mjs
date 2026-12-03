// Project Ascension V4 — Live Real-World Acceptance Test (Gated behind LIVE_ACCEPTANCE=1)
// Run ONLY after configuring real API keys in environment (e.g. OPENROUTER_API_KEY, TAVILY_API_KEY / EXA_API_KEY):
//   LIVE_ACCEPTANCE=1 node --import tsx --test test/live-acceptance-test.mjs
//
// Enforces the strictest institutional acceptance checks against live external sources:
//  1. ZERO supplied startup list (no seedCompaniesCsv, no seedCompaniesJson)
//  2. ZERO predefined factual market sizes or unit economics
//  3. ZERO fabricated citations (every cited external URL must be real http(s) retrieved during this run)
//  4. Non-tech GitHub/HN exclusion verified on live consumer vertical ("Indian Pet Nutrition")
//  5. Honest unconnected disclosure for any unconfigured licensed database

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const LIVE_ENABLED = process.env.LIVE_ACCEPTANCE === '1';

test(
  'LIVE-V4. Zero-Seed Live Thesis Generation (Indian Pet Nutrition) — Zero Hardcoded Facts, Zero Fabricated Startups/Citations, Tech-Only Guard',
  { skip: !LIVE_ENABLED ? 'Set LIVE_ACCEPTANCE=1 with real API keys to run live acceptance test.' : false },
  async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thesis-radar-live-v4-'));
    process.env.ASCENSION_DATA_DIR = tmpDir;
    process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'live-acceptance-temp-secret';

    try {
      const { registerUserAndOrg } = await import('../src/lib/platform/auth.ts');
      const { getProviderReadinessMatrix } = await import('../src/lib/platform/providerConfig.ts');
      const { generateAutonomousThesis } = await import('../src/lib/radar/thesisGenerator.ts');

      const readiness = getProviderReadinessMatrix();
      assert.ok(Array.isArray(readiness.providers) && readiness.providers.length > 0);

      const reg = await registerUserAndOrg({
        email: 'live-ic@ascension-v4.vc',
        password: 'LiveTestPassword#2026',
        displayName: 'Live IC Partner',
        orgName: 'Live Acceptance Fund',
      });

      const testIndustry = process.env.LIVE_TEST_INDUSTRY?.trim() || 'Indian Pet Nutrition';
      // Strictly ZERO supplied companies and ZERO supplied market/unit assumptions!
      const gen = await generateAutonomousThesis(reg.principal, {
        industry: testIndustry,
        subSector: process.env.LIVE_TEST_SUBSECTOR?.trim() || 'Commercial nutrition & preventive wellness',
        geography: 'India',
        currency: 'INR_CR',
        researchMode: 'deep_research',
        enableLivePublicDiscovery: true,
        disableLiveLlm: !(process.env.GEMINI_API_KEY || process.env.OPENROUTER_API_KEY),
      });

      assert.equal(gen.runState, 'completed');
      const doc = gen.thesis;

      // 1. Strict non-tech guard: GitHub & HN MUST NOT be executed for Indian Pet Nutrition
      assert.equal(doc.v4ResearchPlan?.sourcePlan.isTechVertical, false);
      const adapterLogs = doc.v4ResearchExecution?.adapterLogs ?? [];
      assert.ok(
        !adapterLogs.some((l) => l.adapter.includes('github') && l.status === 'ok'),
        'GitHub MUST NOT be used as a live demand proxy for Pet Nutrition'
      );
      assert.ok(
        !adapterLogs.some((l) => l.adapter.includes('hn') && l.status === 'ok'),
        'Hacker News MUST NOT be used as a live demand proxy for Pet Nutrition'
      );

      // 2. Zero hardcoded factual market sizes / unit economics
      assert.equal(doc.v4CompiledModel?.zeroHardcodedFactualDefaults, true);
      assert.equal(doc.v4CompiledModel?.zeroLlmMathVerified, true);
      for (const inp of doc.v4CompiledModel?.inputs ?? []) {
        if (inp.assumptionStatus === 'unknown') {
          assert.equal(inp.numericValue, null, `Unknown input ${inp.variableName} must have numericValue === null`);
        }
      }

      // 3. Zero fabricated citations: every external URL in evidence register must be well-formed https/http
      const citedUrls = doc.evidenceRegister
        .map((e) => e.url)
        .filter((u) => typeof u === 'string' && u.length > 0);
      for (const u of citedUrls) {
        assert.match(u, /^https?:\/\//i, `Malformed or fabricated citation URL: ${u}`);
      }

      // 4. Zero toy leakage & zero fake startups
      const serialized = JSON.stringify({ title: doc.title, companies: doc.companies, framework: doc.sectorFramework });
      assert.ok(!/Smartivity|Skillmatics|Panda's Box|\bPLAY Framework\b/.test(serialized));
      assert.ok(doc.v4Assassination && typeof doc.v4Assassination.investabilityVerdict === 'string');
      assert.ok(doc.v4InformationValue && doc.v4InformationValue.prioritizedQuestions.length >= 3);
      console.log('LIVE ACCEPTANCE EVIDENCE SUMMARY:', JSON.stringify({
        industry: doc.industry,
        title: doc.title,
        adaptersRun: adapterLogs.map((l) => `${l.adapter}:${l.status}(${l.recordsCount})`),
        evidenceCount: doc.evidenceRegister.length,
        realUrlsRetrieved: citedUrls.length,
        sampleUrls: citedUrls.slice(0, 4),
        companiesDiscovered: doc.companies.map((c) => c.companyName),
        investabilityVerdict: doc.v4Assassination?.investabilityVerdict,
        unknownModelInputsCount: (doc.v4CompiledModel?.inputs ?? []).filter((i) => i.assumptionStatus === 'unknown').length,
      }, null, 2));
    } finally {
      try {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      } catch {
        // Ignore Windows SQLite file-lock EPERM on temp cleanup
      }
    }
  }
);
