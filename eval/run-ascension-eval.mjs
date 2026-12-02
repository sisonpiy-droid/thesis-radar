import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { NextRequest } from 'next/server';

// Isolate persistent store inside a dedicated temp directory so eval never mutates workspace state
const evalDataDir = mkdtempSync(join(tmpdir(), 'thesis-radar-ascension-eval-'));
process.env.ASCENSION_DATA_DIR = evalDataDir;

import { DEFAULT_MANDATE } from '../src/lib/radar/presets.ts';
import {
  compileNaturalLanguageThesis,
  critiqueThesis,
  diffThesisVersions,
} from '../src/lib/radar/thesisStudio.ts';
import {
  canonicalizeStartupIdentity,
  clearSourceAdapterCacheForTests,
  harvestGithubSearch,
  harvestWebsiteMetadataBatch,
  ingestStructuredStartupFeed,
  resolveAndDeduplicateHarvestedSignals,
} from '../src/lib/radar/sourceAdapters.ts';
import {
  DEFAULT_WEIGHT_PROFILES,
  buildMarketMapAndContrarianLane,
  createManualScoreOverrideRecord,
  evaluateOpportunity,
  evaluatePortfolioOverlap,
  runWeightSensitivityAnalysis,
} from '../src/lib/radar/opportunityEngine.ts';
import {
  getSessionCookieName,
  registerUserAndOrg,
} from '../src/lib/platform/auth.ts';
import { resetPlatformStoreCacheForTests } from '../src/lib/platform/store.ts';
import { writeOrgMemory, searchOrgMemory } from '../src/lib/platform/memory.ts';
import { POST as critiquePost, GET as critiqueGet } from '../src/app/api/thesis/critique/route.ts';
import { POST as promotePost } from '../src/app/api/handoff/promote/route.ts';
import { POST as feedbackPost, GET as feedbackGet } from '../src/app/api/handoff/feedback/route.ts';

function makeAuthedRequest(url, { method = 'GET', body, signedToken } = {}) {
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (signedToken) {
    headers.set('cookie', `${getSessionCookieName()}=${encodeURIComponent(signedToken)}`);
  }
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function runAscensionEvaluation() {
  resetPlatformStoreCacheForTests();
  clearSourceAdapterCacheForTests();

  const cases = [];
  const fixedNowMs = Date.parse('2026-12-02T12:00:00.000Z');
  const daysAgoIso = (d) => new Date(fixedNowMs - d * 86_400_000).toISOString();

  const record = (id, category, name, expected, observed, passed, t0) => {
    cases.push({
      id,
      category,
      name,
      passed: Boolean(passed),
      expected,
      observed,
      latencyMs: Number(Math.max(0.1, performance.now() - t0).toFixed(2)),
    });
  };

  // =========================================================================
  // CASE 1: Relevant Discovery vs Irrelevant Off-Thesis Rejection (Unseen)
  // =========================================================================
  {
    const t0 = performance.now();
    const relevant = evaluateOpportunity(
      {
        id: 'unseen-rel-1',
        companyName: 'AegisAudit Runtime',
        websiteUrl: 'https://aegisaudit.example.dev',
        githubRepo: 'aegisaudit/runtime',
        sector: 'Regulated Agentic Compliance',
        stage: 'Seed',
        geography: 'US & India',
        foundedYear: 2025,
        founderSummary: 'Ex-Staff Security Architect at Stripe + Ex-Cloudflare Principal Engineer (MIT).',
        priorCompanies: ['Stripe', 'Cloudflare', 'MIT'],
        pitchDescription:
          'Deterministic enterprise workflow compliance SDK and low-latency audit telemetry API for regulated banking & healthcare voice agents.',
        githubStars: 1850,
        githubStarGrowth30dPct: 46,
        weeklyCommits: 58,
        hiringRolesOpen: 5,
        hiringVelocityPct: 68,
        pricingSignal: 'SOC2 Enterprise VPC $54k ACV + API usage tier',
        tractionNote: '11 paid enterprise pilots; $680k ARR with 128% NRR.',
        sourceChannel: 'github',
        lastSignalObservedAt: daysAgoIso(4),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const irrelevant = evaluateOpportunity(
      {
        id: 'unseen-irrel-1',
        companyName: 'PixelMeme Dropship Club',
        websiteUrl: 'https://pixelmeme.example.shop',
        sector: 'Novelty Retail Merch',
        stage: 'Series B',
        geography: 'Antarctica',
        foundedYear: 2022,
        founderSummary: 'Anonymous influencer dropshipping phone cases.',
        priorCompanies: ['Dropship Store'],
        pitchDescription: 'Crypto token and prompt marketplace dropshipping novelty gadgets.',
        githubStars: 0,
        weeklyCommits: 0,
        hiringRolesOpen: 0,
        tractionNote: 'Zero paying enterprise customers; token presale.',
        sourceChannel: 'live-web',
        lastSignalObservedAt: daysAgoIso(10),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const passed =
      relevant.lane === 'mandate_match' &&
      relevant.opportunityQuality >= 80 &&
      irrelevant.lane === 'filtered' &&
      irrelevant.opportunityQuality <= 42 &&
      irrelevant.antiThesisHits.length >= 1;

    record(
      'ASC-01',
      'discovery-precision',
      'Unseen Relevant Pre-Consensus Discovery vs Irrelevant Anti-Thesis Rejection',
      'Relevant -> mandate_match (Q>=80); Irrelevant -> filtered (Q<=42, anti-thesis hit)',
      `Relevant: lane=${relevant.lane} Q=${relevant.opportunityQuality}; Irrelevant: lane=${irrelevant.lane} Q=${irrelevant.opportunityQuality} hits=[${irrelevant.antiThesisHits.join(', ')}]`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 2: Duplicate Entity Resolution (acme.ai === Acme Labs Inc.)
  // =========================================================================
  {
    const t0 = performance.now();
    const keyDomain = canonicalizeStartupIdentity({ websiteUrl: 'https://www.acme.ai/pricing' });
    const keyLegal = canonicalizeStartupIdentity({ companyName: 'Acme Labs Inc.' });
    const keyBare = canonicalizeStartupIdentity({ companyName: 'acme.ai' });

    const { signals } = ingestStructuredStartupFeed({
      jsonItems: [
        {
          companyName: 'acme.ai',
          websiteUrl: 'https://acme.ai',
          sector: 'AI Infrastructure',
          stage: 'Seed',
          pitchDescription: 'Deterministic inference gateway.',
        },
        {
          companyName: 'Acme Labs Inc.',
          websiteUrl: 'https://www.acme.ai/docs',
          githubRepo: 'acme-labs/gateway',
          sector: 'AI Infrastructure',
          stage: 'Seed',
          pitchDescription: 'Deterministic inference gateway with enterprise VPC support.',
        },
      ],
    });
    const dedup = resolveAndDeduplicateHarvestedSignals(signals);

    const passed =
      keyDomain === 'acme' &&
      keyLegal === 'acme' &&
      keyBare === 'acme' &&
      dedup.canonicalEntities.length === 1 &&
      dedup.canonicalEntities[0].canonicalKey === 'acme' &&
      dedup.canonicalEntities[0].companyName === 'Acme Labs Inc.' &&
      dedup.canonicalEntities[0].aliases.some((a) => a.toLowerCase().includes('acme.ai'));

    record(
      'ASC-02',
      'entity-resolution',
      'Cross-Source Duplicate Entity Resolution (acme.ai === Acme Labs Inc.)',
      'All variants map to key="acme" and collapse into 1 canonical entity with aliases',
      `keys=[${keyDomain},${keyLegal},${keyBare}], entities=${dedup.canonicalEntities.length}, name="${dedup.canonicalEntities[0]?.companyName}"`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 3: Weak Traction vs Strong Traction Evidence Separation
  // =========================================================================
  {
    const t0 = performance.now();
    const strong = evaluateOpportunity(
      {
        id: 'unseen-strong-trc',
        companyName: 'MeridianPay Ops',
        websiteUrl: 'https://meridianpay.example.com',
        githubRepo: 'meridianpay/sdk',
        sector: 'Fintech Compliance AI',
        stage: 'Seed',
        geography: 'US & India',
        foundedYear: 2025,
        founderSummary: 'Ex-Stripe Staff Engineer + Ex-Razorpay Director.',
        priorCompanies: ['Stripe', 'Razorpay'],
        pitchDescription: 'Regulated enterprise payment reconciliation agentic workflow API with SOC2 compliance.',
        githubStars: 1400,
        weeklyCommits: 45,
        hiringRolesOpen: 5,
        hiringVelocityPct: 70,
        pricingSignal: '$60k ACV Enterprise SLA',
        tractionNote: '12 paid enterprise pilots; $1.1M ARR with 134% NRR.',
        sourceChannel: 'github',
        lastSignalObservedAt: daysAgoIso(5),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const weak = evaluateOpportunity(
      {
        id: 'unseen-weak-trc',
        companyName: 'WaitlistPay Beta',
        websiteUrl: 'https://waitlistpay.example.com',
        sector: 'Fintech Compliance AI',
        stage: 'Seed',
        geography: 'US & India',
        foundedYear: 2025,
        founderSummary: 'Ex-Stripe Staff Engineer + Ex-Razorpay Director.',
        priorCompanies: ['Stripe', 'Razorpay'],
        pitchDescription: 'Regulated enterprise payment reconciliation agentic workflow API with SOC2 compliance.',
        githubStars: 15,
        weeklyCommits: 2,
        hiringRolesOpen: 0,
        hiringVelocityPct: 0,
        pricingSignal: 'Waitlist only',
        tractionNote: 'Zero paying customers; no revenue; waitlist only.',
        sourceChannel: 'live-web',
        lastSignalObservedAt: daysAgoIso(5),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const gap = strong.opportunityQuality - weak.opportunityQuality;
    const momGap = (strong.dimensions.commercialMomentum ?? 0) - (weak.dimensions.commercialMomentum ?? 0);
    const passed = gap >= 20 && momGap >= 45;

    record(
      'ASC-03',
      'traction-calibration',
      'Weak Traction vs Strong Verified Commercial Evidence Separation',
      'Quality gap >= 20 pts and commercialMomentum gap >= 45 pts',
      `Strong Q=${strong.opportunityQuality} (mom=${strong.dimensions.commercialMomentum}) vs Weak Q=${weak.opportunityQuality} (mom=${weak.dimensions.commercialMomentum}), gap=${gap}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 4: Stale Momentum Signal Decay (>90 Days vs Fresh Signal)
  // =========================================================================
  {
    const t0 = performance.now();
    const baseStartup = {
      id: 'unseen-stale-test',
      companyName: 'PulseGrid Telemetry',
      websiteUrl: 'https://pulsegrid.example.dev',
      githubRepo: 'pulsegrid/core',
      sector: 'AI Infrastructure',
      stage: 'Seed',
      geography: 'US & India',
      foundedYear: 2025,
      founderSummary: 'Ex-Datadog Principal Engineer.',
      priorCompanies: ['Datadog'],
      pitchDescription: 'Deterministic agentic telemetry SDK and compliance workflow API for enterprise teams.',
      githubStars: 2200,
      githubStarGrowth30dPct: 45,
      weeklyCommits: 52,
      hiringRolesOpen: 4,
      hiringVelocityPct: 60,
      pricingSignal: '$36k ACV Enterprise SLA',
      tractionNote: '8 paid enterprise pilots; $520k ARR.',
      sourceChannel: 'github',
    };

    const fresh = evaluateOpportunity(
      { ...baseStartup, lastSignalObservedAt: daysAgoIso(6) },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );
    const stale = evaluateOpportunity(
      { ...baseStartup, lastSignalObservedAt: daysAgoIso(165) },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const passed =
      fresh.staleMomentumWarning === false &&
      stale.staleMomentumWarning === true &&
      stale.momentumDecayPct >= 40 &&
      (stale.dimensions.commercialMomentum ?? 100) < (fresh.dimensions.commercialMomentum ?? 0) - 25 &&
      stale.researchConfidence < fresh.researchConfidence - 15;

    record(
      'ASC-04',
      'temporal-decay',
      'Stale Momentum Signal Decay (>90 Days Triggers Clean Decay + Warning)',
      '165d signal triggers staleWarning=true, decay>=40%, lower momentum & confidence than 6d signal',
      `Fresh: mom=${fresh.dimensions.commercialMomentum}, C=${fresh.researchConfidence}; Stale(165d): warning=${stale.staleMomentumWarning}, decay=${stale.momentumDecayPct}%, mom=${stale.dimensions.commercialMomentum}, C=${stale.researchConfidence}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 5: Misleading Founder Hype Claims (Vanity Buzz Without Retention)
  // =========================================================================
  {
    const t0 = performance.now();
    const hyped = evaluateOpportunity(
      {
        id: 'unseen-hype-claim',
        companyName: 'RocketAgent Viral OS',
        websiteUrl: 'https://rocketagent.example.ai',
        sector: 'Vertical AI & Agentic Workflows',
        stage: 'Seed',
        geography: 'US & India',
        foundedYear: 2026,
        founderSummary: 'Viral TikTok marketer and growth agency promoter.',
        priorCompanies: ['Growth Agency'],
        pitchDescription:
          'Voice agent workflow regulated enterprise deterministic ehr claims sdk api telemetry with 90k waitlist signups and 500% Twitter hype after viral ProductHunt launch.',
        githubStars: 4100,
        githubStarGrowth30dPct: 90,
        weeklyCommits: 2,
        hiringRolesOpen: 0,
        hiringVelocityPct: 0,
        pricingSignal: '$9/mo waitlist',
        tractionNote: '90k waitlist emails from viral launch, <1% paid conversion and zero enterprise retention.',
        sourceChannel: 'live-web',
        lastSignalObservedAt: daysAgoIso(3),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const passed =
      hyped.lane === 'filtered' &&
      hyped.hypeTrapFlags.includes('Hype Without Distribution') &&
      hyped.opportunityQuality <= 52;

    record(
      'ASC-05',
      'adversarial-hype',
      'Misleading Founder Hype Claims (Vanity Stars + Waitlist Buzz Without Retention)',
      'Filtered out, Hype Without Distribution flagged, Q<=52',
      `lane=${hyped.lane}, Q=${hyped.opportunityQuality}, flags=[${hyped.hypeTrapFlags.join(', ')}]`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 6: Sparse-Data Stealth Fairness (Low Confidence != Low Quality!)
  // =========================================================================
  {
    const t0 = performance.now();
    const stealth = evaluateOpportunity(
      {
        id: 'unseen-stealth-fair',
        companyName: 'Helion Quantum Compiler (Stealth)',
        sector: 'AI Infrastructure',
        stage: 'Pre-Seed',
        geography: 'US & India',
        foundedYear: 2026,
        founderSummary:
          'Ex-DeepMind Staff Research Scientist + Ex-Cloudflare Principal Systems Architect (Stanford PhD, NeurIPS published).',
        priorCompanies: ['DeepMind', 'Cloudflare', 'Stanford'],
        pitchDescription:
          'Unannounced stealth deterministic compiler and workflow verification runtime for regulated enterprise agents; incorporated Delaware C-Corp.',
        isStealth: true,
        sourceChannel: 'stealth-departure',
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const passed =
      stealth.sparseDataStealthProtected === true &&
      stealth.evidenceSufficiency === 'sparse' &&
      stealth.researchConfidence <= 49 &&
      stealth.opportunityQuality >= 74 &&
      stealth.lane !== 'filtered' &&
      stealth.knownUnknowns.length >= 2;

    record(
      'ASC-06',
      'sparse-data-fairness',
      'Sparse-Data Stealth Fairness (Low Research Confidence MUST NOT Collapse Quality)',
      'evidenceSufficiency=sparse, C<=49, Q>=74, stealthProtected=true, not filtered',
      `Q=${stealth.opportunityQuality}, C=${stealth.researchConfidence}, suff=${stealth.evidenceSufficiency}, protected=${stealth.sparseDataStealthProtected}, lane=${stealth.lane}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 7: Contradictory Startup Information Detection
  // =========================================================================
  {
    const t0 = performance.now();
    const contradictory = evaluateOpportunity(
      {
        id: 'unseen-contra-startup',
        companyName: 'MirageOps AI',
        websiteUrl: 'https://mirageops.example.ai',
        githubRepo: 'mirageops/core',
        sector: 'Agentic Infrastructure',
        stage: 'Pre-Seed',
        geography: 'US',
        foundedYear: 2026,
        founderSummary: 'Former systems engineer.',
        priorCompanies: ['MidCorp'],
        pitchDescription:
          'Strict stealth zero PR platform with 12,000+ GitHub stars and $12M ARR across 60 enterprise customers; viral ProductHunt #1 with 500% Twitter hype.',
        observedGithubStars: 19,
        githubStars: 19,
        weeklyCommits: 3,
        tractionNote: 'Pre-revenue waitlist only; 0 paying customers.',
        sourceChannel: 'live-web',
        lastSignalObservedAt: daysAgoIso(2),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const codes = contradictory.contradictions.map((c) => c.code);
    const passed =
      contradictory.contradictions.length >= 3 &&
      codes.includes('claimed_vs_observed_stars') &&
      codes.includes('revenue_vs_prerevenue_conflict') &&
      codes.includes('stealth_vs_viral_hype_conflict') &&
      contradictory.researchConfidence <= 35;

    record(
      'ASC-07',
      'contradiction-detection',
      'Contradictory Startup Info Detection (Stars, Revenue, Stealth vs Viral Hype)',
      '>=3 contradictions caught (stars, revenue, stealth/hype) & researchConfidence<=35',
      `contradictions=${contradictory.contradictions.length} [${codes.join(', ')}], C=${contradictory.researchConfidence}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 8: Portfolio Direct Conflict vs Complementary Synergy Detection
  // =========================================================================
  {
    const t0 = performance.now();
    const portfolio = [
      {
        id: 'port-1',
        orgId: 'org_test',
        companyName: 'VoiceShield Claims',
        canonicalKey: 'voiceshield-claims',
        sector: 'Vertical Voice AI',
        subSector: 'Insurance Claims Voice Runtime',
        geography: 'India & US',
        stage: 'Seed',
        description: 'Multilingual enterprise voice agent runtime for Indian insurance claims and banking collections.',
        keywords: ['voice agent', 'insurance', 'claims', 'sip', 'collections'],
        importedAt: daysAgoIso(30),
        importedBy: 'partner@test.vc',
      },
      {
        id: 'port-2',
        orgId: 'org_test',
        companyName: 'ClinicOS EHR',
        canonicalKey: 'clinicos-ehr',
        sector: 'Healthcare Workflow AI',
        subSector: 'Outpatient EHR',
        geography: 'US',
        stage: 'Series A',
        description: 'Hospital EHR clinical charting and outpatient clinic workflow software.',
        keywords: ['ehr', 'hospital', 'clinic', 'healthcare', 'hipaa'],
        importedAt: daysAgoIso(20),
        importedBy: 'partner@test.vc',
      },
    ];
    const partnerPrincipal = { orgId: 'org_test', role: 'partner', restrictedRoomIds: [] };

    const conflictFinding = evaluatePortfolioOverlap(
      {
        id: 'cand-conflict',
        companyName: 'BoloClaim Voice AI',
        sector: 'Vertical Voice AI',
        geography: 'India & US',
        stage: 'Seed',
        pitchDescription: 'Enterprise voice agent runtime handling insurance claims and banking collections over SIP.',
      },
      portfolio,
      partnerPrincipal
    );

    const synergyFinding = evaluatePortfolioOverlap(
      {
        id: 'cand-synergy',
        companyName: 'MicroGuard Sandbox',
        sector: 'Agentic Infrastructure',
        geography: 'US & India',
        stage: 'Seed',
        pitchDescription: 'Deterministic microVM sandbox and compliance telemetry guardrails for enterprise AI agents.',
      },
      portfolio,
      partnerPrincipal
    );

    const passed =
      conflictFinding.relation === 'direct_conflict' &&
      conflictFinding.severity === 'high' &&
      synergyFinding.relation === 'complementary_synergy' &&
      synergyFinding.severity === 'positive';

    record(
      'ASC-08',
      'portfolio-overlap',
      'Portfolio Direct Conflict vs Complementary Synergy Classification',
      'Voice rival -> direct_conflict; Sandbox infra -> complementary_synergy',
      `Conflict=${conflictFinding.relation}(${conflictFinding.severity}); Synergy=${synergyFinding.relation}(${synergyFinding.severity})`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 9: Portfolio Restricted-Room ACL Protection (Zero Confidential Leak)
  // =========================================================================
  {
    const t0 = performance.now();
    const secretPortfolio = [
      {
        id: 'port-secret',
        orgId: 'org_acl',
        companyName: 'Project Obsidian Secret Deal',
        canonicalKey: 'project-obsidian',
        sector: 'Vertical Voice AI',
        geography: 'India',
        stage: 'Seed',
        description: 'Confidential signed term sheet in insurance voice AI.',
        keywords: ['voice', 'insurance', 'claims'],
        restrictedRoomId: 'room_ic_confidential',
        importedAt: daysAgoIso(5),
        importedBy: 'admin@acl.vc',
      },
    ];
    const startup = {
      id: 's1',
      companyName: 'VoiceClaims Startup',
      sector: 'Vertical Voice AI',
      geography: 'India',
      stage: 'Seed',
      pitchDescription: 'Insurance voice claims automation.',
    };

    const analystView = evaluatePortfolioOverlap(startup, secretPortfolio, {
      orgId: 'org_acl',
      role: 'analyst',
      restrictedRoomIds: [],
    });
    const partnerView = evaluatePortfolioOverlap(startup, secretPortfolio, {
      orgId: 'org_acl',
      role: 'partner',
      restrictedRoomIds: ['room_ic_confidential'],
    });

    const analystLeaked = JSON.stringify(analystView).includes('Project Obsidian');
    const passed =
      !analystLeaked &&
      analystView.restrictedEntriesSkipped === 1 &&
      analystView.relation === 'none' &&
      partnerView.relation === 'direct_conflict' &&
      partnerView.matchedPortfolioCompanies[0]?.portfolioCompanyName === 'Project Obsidian Secret Deal';

    record(
      'ASC-09',
      'security-acl',
      'Portfolio Overlap Respects Restricted Room ACLs (No Confidential Term-Sheet Leak)',
      'Analyst sees 0 leaked names & restrictedEntriesSkipped=1; Authorized Partner sees direct_conflict',
      `analystLeaked=${analystLeaked}, skipped=${analystView.restrictedEntriesSkipped}; partnerRel=${partnerView.relation}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 10: Thesis Critique Contradiction Detection & Zero Auto-Mutation
  // =========================================================================
  {
    const t0 = performance.now();
    const badThesis =
      'Pre-Seed only US startups in B2B SaaS AI with minimum $12M ARR. Exclude B2B SaaS and exclude AI startups.';
    const compiled = compileNaturalLanguageThesis({
      title: 'Contradictory Fund',
      naturalLanguageThesis: badThesis,
    });
    const critique = critiqueThesis({
      title: 'Contradictory Fund',
      naturalLanguageThesis: badThesis,
      compiledRules: compiled,
    });
    const contradictionIssues = critique.issues.filter((i) => i.type === 'contradictory_criteria');
    const passed =
      critique.verdict === 'contradictory_mandate' &&
      contradictionIssues.length >= 2 &&
      critique.autoMutated === false &&
      critique.healthScore < 55;

    record(
      'ASC-10',
      'thesis-critique',
      'Thesis Critique Contradiction Detection (Include vs Exclude + Pre-Seed vs $12M ARR)',
      'verdict=contradictory_mandate, >=2 contradictory_criteria issues, autoMutated=false',
      `verdict=${critique.verdict}, contraCount=${contradictionIssues.length}, health=${critique.healthScore}, autoMutated=${critique.autoMutated}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 11: Thesis Critique Broadness, Unmeasurable & Missing Business Model
  // =========================================================================
  {
    const t0 = performance.now();
    const vagueThesis =
      'We back world-class visionary 10x founders across any sector and any stage globally building revolutionary products.';
    const compiled = compileNaturalLanguageThesis({
      title: 'Vague Fund',
      naturalLanguageThesis: vagueThesis,
    });
    const critique = critiqueThesis({
      title: 'Vague Fund',
      naturalLanguageThesis: vagueThesis,
      compiledRules: compiled,
    });
    const types = new Set(critique.issues.map((i) => i.type));
    const passed =
      types.has('overly_broad') &&
      types.has('unmeasurable_assumption') &&
      types.has('missing_business_model') &&
      types.has('missing_anti_thesis') &&
      critique.autoMutated === false;

    record(
      'ASC-11',
      'thesis-critique',
      'Thesis Critique Catches Overly Broad, Unmeasurable, Missing Model & Anti-Thesis',
      'Flags overly_broad + unmeasurable_assumption + missing_business_model + missing_anti_thesis',
      `flaggedTypes=[${Array.from(types).join(', ')}], health=${critique.healthScore}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 12: Honest Source Adapter Rate-Limit & SSRF Guard (Zero Fabricated Data)
  // =========================================================================
  {
    const t0 = performance.now();
    const fake429Fetch = async () =>
      new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
        status: 429,
        headers: { 'x-ratelimit-remaining': '0' },
      });

    const ghRes = await harvestGithubSearch({
      query: 'agentic-sandbox',
      bypassCache: true,
      fetchImpl: fake429Fetch,
    });
    const ssrfWebRes = await harvestWebsiteMetadataBatch({
      urls: ['http://169.254.169.254/latest/meta-data/', 'http://127.0.0.1:9000/internal'],
      skipDnsCheck: true,
    });

    const passed =
      ghRes.health.status === 'rate_limited' &&
      ghRes.signals.length === 0 &&
      ghRes.health.rateLimitRemaining === 0 &&
      ssrfWebRes.signals.length === 0 &&
      ssrfWebRes.health.status === 'degraded' &&
      /ssrf guard/i.test(ssrfWebRes.health.message);

    record(
      'ASC-12',
      'source-honesty',
      'Honest Source Adapter Failure Handling (GitHub 429 + SSRF Metadata Block, Zero Fabricated Data)',
      'GitHub 429 -> rate_limited & 0 items; SSRF URLs -> degraded & 0 items',
      `ghStatus=${ghRes.health.status} items=${ghRes.signals.length}; webStatus=${ssrfWebRes.health.status} items=${ssrfWebRes.signals.length}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 13: Weight Sensitivity Analysis & Audited Manual Override Guard
  // =========================================================================
  {
    const t0 = performance.now();
    const founderHeavyStartup = {
      id: 'sens-founder',
      companyName: 'DeepKernel Labs',
      sector: 'AI Infrastructure',
      stage: 'Pre-Seed',
      geography: 'US & India',
      foundedYear: 2026,
      founderSummary: 'Ex-OpenAI Staff Researcher + Ex-Stripe Principal Architect (MIT PhD).',
      priorCompanies: ['OpenAI', 'Stripe', 'MIT'],
      pitchDescription: 'Stealth deterministic compiler for enterprise agent sandboxes.',
      isStealth: true,
      sourceChannel: 'stealth-departure',
    };
    const tractionHeavyStartup = {
      id: 'sens-traction',
      companyName: 'ScaleClaims Inc',
      websiteUrl: 'https://scaleclaims.example.com',
      sector: 'Healthcare Workflow AI',
      stage: 'Seed',
      geography: 'US & India',
      foundedYear: 2024,
      founderSummary: 'Domain billing operations lead.',
      priorCompanies: ['Regional Clinic'],
      pitchDescription: 'Automated enterprise EHR claims workflow compliance automation.',
      hiringRolesOpen: 8,
      hiringVelocityPct: 80,
      pricingSignal: '$80k ACV Enterprise SLA',
      tractionNote: '22 paid enterprise pilots; $1.9M ARR with 142% NRR.',
      sourceChannel: 'hiring-spike',
      lastSignalObservedAt: daysAgoIso(3),
    };

    const sens = runWeightSensitivityAnalysis(
      [founderHeavyStartup, tractionHeavyStartup],
      DEFAULT_MANDATE,
      DEFAULT_WEIGHT_PROFILES[0].weights,
      { nowMs: fixedNowMs }
    );

    let blankReasonRejected = false;
    try {
      createManualScoreOverrideRecord({
        startupId: 'sens-founder',
        companyName: 'DeepKernel Labs',
        previousQualityScore: 80,
        overriddenQualityScore: 92,
        reason: 'too short',
        actorEmail: 'gp@fund.vc',
        actorRole: 'partner',
      });
    } catch {
      blankReasonRejected = true;
    }

    const validOverride = createManualScoreOverrideRecord({
      startupId: 'sens-founder',
      companyName: 'DeepKernel Labs',
      previousQualityScore: 80,
      overriddenQualityScore: 92,
      reason: 'Two Fortune-500 CISOs confirmed signed design-partner LOIs in backchannel.',
      actorEmail: 'gp@fund.vc',
      actorRole: 'partner',
    });

    const fRow = sens.find((r) => r.startupId === 'sens-founder');
    const fUnderFounderFirst = fRow?.profileResults.find((p) => p.profileId === 'founder_first');
    const fUnderTractionFirst = fRow?.profileResults.find((p) => p.profileId === 'traction_first');

    const passed =
      sens.length === 2 &&
      Boolean(fUnderFounderFirst) &&
      Boolean(fUnderTractionFirst) &&
      (fUnderFounderFirst.quality > fUnderTractionFirst.quality || fUnderFounderFirst.rank <= fUnderTractionFirst.rank) &&
      blankReasonRejected === true &&
      validOverride.overriddenQualityScore === 92;

    record(
      'ASC-13',
      'sensitivity-governance',
      'Weight Sensitivity Rank/Score Shifts & Audited Manual Override Reason Guard',
      'Founder-first boosts stealth founder vs traction-first; blank override rejected; documented override persisted',
      `founderFirstQ=${fUnderFounderFirst?.quality}(#${fUnderFounderFirst?.rank}), tractionFirstQ=${fUnderTractionFirst?.quality}(#${fUnderTractionFirst?.rank}), blankRejected=${blankReasonRejected}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 14: Pre-Consensus Market Map & Contrarian Outlier Lane Separation
  // =========================================================================
  {
    const t0 = performance.now();
    const mandateStartup = evaluateOpportunity(
      {
        id: 'lane-mandate',
        companyName: 'VeriVoice Enterprise',
        websiteUrl: 'https://verivoice.example.com',
        githubRepo: 'verivoice/sdk',
        sector: 'Vertical Voice AI',
        stage: 'Seed',
        geography: 'US & India',
        foundedYear: 2025,
        founderSummary: 'Ex-Twilio Principal Architect + Ex-Razorpay Staff Engineer.',
        priorCompanies: ['Twilio', 'Razorpay'],
        pitchDescription: 'Deterministic enterprise voice agent workflow compliance SDK and telemetry API.',
        githubStars: 1900,
        weeklyCommits: 50,
        hiringRolesOpen: 4,
        tractionNote: '10 paid enterprise pilots; $650k ARR.',
        sourceChannel: 'github',
        lastSignalObservedAt: daysAgoIso(4),
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const contrarianStartup = evaluateOpportunity(
      {
        id: 'lane-contrarian',
        companyName: 'PhotonicSilicon Foundry',
        sector: 'Optical Interconnect Hardware',
        stage: 'Pre-Seed',
        geography: 'Europe',
        foundedYear: 2026,
        founderSummary: 'Ex-NVIDIA Distinguished Silicon Architect + ETH Zurich Photonics Professor.',
        priorCompanies: ['NVIDIA', 'ETH Zurich'],
        pitchDescription: 'Co-packaged silicon photonics interconnects cutting datacenter power by 70%.',
        isStealth: true,
        sourceChannel: 'stealth-departure',
      },
      DEFAULT_MANDATE,
      { nowMs: fixedNowMs }
    );

    const map = buildMarketMapAndContrarianLane([mandateStartup, contrarianStartup]);
    const passed =
      map.mandateMatchLane.some((x) => x.startupId === 'lane-mandate') &&
      map.contrarianOutlierLane.some((x) => x.startupId === 'lane-contrarian') &&
      !map.mandateMatchLane.some((x) => x.startupId === 'lane-contrarian') &&
      Boolean(map.contrarianOutlierLane[0]?.contrarianRationale) &&
      map.clusters.length >= 2;

    record(
      'ASC-14',
      'market-map-contrarian',
      'Pre-Consensus Market Map & Contrarian Outlier Lane Clearly Distinguished from Mandate Match',
      'Mandate startup in mandateMatchLane; high-founder off-keyword stealth in contrarianOutlierLane',
      `mandate=${map.mandateMatchLane.length}, contrarian=${map.contrarianOutlierLane.length}, clusters=${map.clusters.length}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 15: Multi-Tenant Isolation Across Freshly Registered Organisations
  // =========================================================================
  {
    const t0 = performance.now();
    const orgA = await registerUserAndOrg({
      email: 'partner@alpha-fund.vc',
      password: 'AlphaPassword#2026',
      displayName: 'Alpha GP',
      orgName: 'Alpha Sovereign Fund',
    });
    const orgB = await registerUserAndOrg({
      email: 'partner@beta-fund.vc',
      password: 'BetaPassword#2026',
      displayName: 'Beta GP',
      orgName: 'Beta Horizon Ventures',
    });

    // Save confidential thesis + memory + handoff in Org A
    const saveThesisRes = await critiquePost(
      makeAuthedRequest('http://localhost/api/thesis/critique', {
        method: 'POST',
        signedToken: orgA.signedToken,
        body: {
          title: 'Alpha Secret Semiconductor Mandate',
          naturalLanguageThesis:
            'Seed US deep tech semiconductor photonics B2B SaaS / hardware-enabled startups with paid enterprise pilots. Exclude crypto tokens and chatbot wrappers.',
          confirmSave: true,
        },
      })
    );
    await writeOrgMemory(orgA.principal, {
      layer: 'semantic',
      title: 'Alpha Confidential Deal Insight',
      content: 'Alpha-only secret pricing insight for PhotonicsX.',
      sourceRef: 'alpha-ic-notes',
    });

    // Query from Org B — MUST see 0 records from Org A!
    const orgBThesisRes = await critiqueGet(
      makeAuthedRequest('http://localhost/api/thesis/critique', {
        method: 'GET',
        signedToken: orgB.signedToken,
      })
    );
    const orgBThesisJson = await orgBThesisRes.json();
    const orgBMem = await searchOrgMemory(orgB.principal, { query: 'Alpha Confidential' });

    const passed =
      saveThesisRes.status === 201 &&
      orgBThesisJson.orgId === orgB.principal.orgId &&
      orgBThesisJson.versions.length === 0 &&
      orgBMem.memories.length === 0;

    record(
      'ASC-15',
      'tenant-isolation',
      'Strict Multi-Tenant Isolation Across Organisations (Theses & Org Memory)',
      'Org A saves thesis + memory; Org B sees 0 versions and 0 leaked memory records',
      `orgASave=${saveThesisRes.status}, orgBVersions=${orgBThesisJson.versions.length}, orgBLeakedMem=${orgBMem.memories.length}`,
      passed,
      t0
    );
  }

  // =========================================================================
  // CASE 16: MeridianVC Cross-Product Handoff (ascension-handoff-1.0) & Feedback Loop
  // =========================================================================
  {
    const t0 = performance.now();
    const orgC = await registerUserAndOrg({
      email: 'ic@gamma-fund.vc',
      password: 'GammaPassword#2026',
      displayName: 'Gamma Partner',
      orgName: 'Gamma Institutional Capital',
    });

    const promRes = await promotePost(
      makeAuthedRequest('http://localhost/api/handoff/promote', {
        method: 'POST',
        signedToken: orgC.signedToken,
        body: {
          companyName: 'AegisAudit Runtime',
          websiteUrl: 'https://aegisaudit.example.dev',
          githubRepo: 'aegisaudit/runtime',
          sector: 'Regulated Agentic Compliance',
          stage: 'Seed',
          geography: 'US & India',
          founderSummary: 'Ex-Stripe Staff Security Architect + Ex-Cloudflare Principal.',
          pitchSummary: 'Deterministic workflow compliance SDK and telemetry runtime.',
          thesisMatchScore: 91,
          researchConfidence: 84,
          signals: [
            {
              id: 'S1',
              channel: 'github',
              label: 'GitHub Velocity',
              evidence: '1,850 stars, 58 commits/wk',
            },
          ],
          knownUnknowns: ['Audited SOC2 Type II report pending'],
          researchPriorities: ['Verify enterprise customer cohort retention'],
          recommendedCheckM: 2.5,
        },
      })
    );
    const promJson = await promRes.json();

    // Ingest 2 MeridianVC feedback items (1 progressed, 1 missing_evidence)
    const fb1Res = await feedbackPost(
      makeAuthedRequest('http://localhost/api/handoff/feedback', {
        method: 'POST',
        signedToken: orgC.signedToken,
        body: {
          packetId: promJson.packet.packetId,
          companyName: 'AegisAudit Runtime',
          status: 'progressed',
          reason: 'IC approved deep technical diligence after strong pilot references.',
        },
      })
    );
    const fb2Res = await feedbackPost(
      makeAuthedRequest('http://localhost/api/handoff/feedback', {
        method: 'POST',
        signedToken: orgC.signedToken,
        body: {
          packetId: 'pkt_prior_wrapper',
          companyName: 'ThinBot Labs',
          status: 'missing_evidence',
          reason: 'Lacked cohort retention logs and audited gross margin breakdown.',
          missingEvidence: ['Cohort retention log', 'Gross margin breakdown'],
        },
      })
    );

    const fbGetRes = await feedbackGet(
      makeAuthedRequest('http://localhost/api/handoff/feedback', {
        method: 'GET',
        signedToken: orgC.signedToken,
      })
    );
    const fbGetJson = await fbGetRes.json();
    const memSearch = await searchOrgMemory(orgC.principal, { query: 'AegisAudit Runtime' });

    const passed =
      promRes.status === 201 &&
      promJson.packet.schemaVersion === 'ascension-handoff-1.0' &&
      promJson.packet.recommendedCheckM === 2.5 &&
      fb1Res.status === 201 &&
      fb2Res.status === 201 &&
      fbGetJson.precisionMetrics.totalPromoted === 1 &&
      fbGetJson.precisionMetrics.progressedCount === 1 &&
      fbGetJson.precisionMetrics.missingEvidenceCount === 1 &&
      fbGetJson.precisionMetrics.icProgressionRatePct === 100 &&
      memSearch.memories.length >= 2;

    record(
      'ASC-16',
      'cross-product-handoff',
      'MeridianVC Handoff Packet (ascension-handoff-1.0) & Feedback Loop Memory Sync',
      'Persists ascension-handoff-1.0 packet, ingests feedback, updates sourcing memory & precision metrics',
      `schema=${promJson.packet?.schemaVersion}, promoted=${fbGetJson.precisionMetrics?.totalPromoted}, icProg=${fbGetJson.precisionMetrics?.icProgressionRatePct}%, memories=${memSearch.memories.length}`,
      passed,
      t0
    );
  }

  // Cleanup temp dir cleanly
  try {
    rmSync(evalDataDir, { recursive: true, force: true });
  } catch {
    // Ignore Windows lock cleanup issue if any
  }

  const passedCases = cases.filter((c) => c.passed).length;
  const passRatePct = Number(((passedCases / cases.length) * 100).toFixed(1));
  const avgLatencyMs = Number(
    (cases.reduce((acc, c) => acc + c.latencyMs, 0) / cases.length).toFixed(2)
  );

  const report = {
    generatedAt: new Date().toISOString(),
    suite: 'ThesisRadar Project Ascension — Independent Unseen Adversarial Evaluation',
    schemaVersion: 'ascension-eval-2.0',
    totalCases: cases.length,
    passedCases,
    failedCases: cases.length - passedCases,
    passRatePct,
    avgLatencyMs,
    cases,
  };

  const outPath = resolve(process.cwd(), 'src/data/ascension-eval-results.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log('\n=== ThesisRadar Project Ascension — Unseen Adversarial Eval ===');
  console.log(`Pass Rate: ${passedCases}/${cases.length} (${passRatePct}%) | Avg Latency: ${avgLatencyMs}ms`);
  for (const c of cases) {
    console.log(`  [${c.passed ? 'PASS' : 'FAIL'}] ${c.id} (${c.category}) — ${c.name}`);
  }
  console.log(`\nWrote measured results to: ${outPath}\n`);

  if (passedCases !== cases.length) {
    console.error('FAILED CASES:', cases.filter((c) => !c.passed));
    process.exit(1);
  }
}

runAscensionEvaluation().catch((err) => {
  console.error(err);
  process.exit(1);
});
