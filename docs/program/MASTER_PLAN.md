# ThesisRadar — Multi-Agent Flagship Upgrade Master Plan

**Supervising Architect:** Agent 11 (Chief Architect, Supervisor & Independent Reviewer)
**Target Codebase:** `C:/Users/sison/Desktop/coding/thesis-radar`
**Live Deployment:** `https://thesis-radar-sand.vercel.app` (Vercel Production + Neon PostgreSQL `thesis-radar-db`)
**Program Start:** 2026-12-05

## 1. Baseline Audit Summary (Measured Before Changes)
- **Test Suite Baseline:** `64/64` passing (`npm test`, ~7.1s), `16/16` passing (`npm run eval:ascension`, avg 31.55ms).
- **Toys Reference Case Benchmark:** 32 companies, 26 evidence items, 24 red-team questions, 4 funnel stages, 4 exit comparables — missing pre-populated `v4Assassination` and `v4InformationValue` out of the box.
- **3-Industry `quick_scan` Baseline (Local Deterministic Mode, Measured):**
  - *Indian Preventive Pet Nutrition*: `1,836 ms`, `companiesCount: 0`, `evidenceCount: 25`, `challenges: 5`, `exitComps: 1`
  - *Vertical AI for Healthcare Revenue Cycle Management*: `12,806 ms`, `companiesCount: 0`, `evidenceCount: 25`, `challenges: 5`, `exitComps: 1`
  - *US Industrial Robotics Retrofit*: `13,561 ms`, `companiesCount: 0`, `evidenceCount: 25`, `challenges: 5`, `exitComps: 1`
- **Critical Policy & Architecture Weaknesses Found:**
  1. **Direct Gemini API Policy Leak:** `geminiDirect.ts`, `modelGateway.ts`, `assistant.ts`, `llm.ts`, `startupDiscoveryV4.ts`, and `providerConfig.ts` bypass OpenRouter by calling `generativelanguage.googleapis.com` directly. Must route exclusively via OpenRouter (`google/*` models pinned to `["google-vertex", "google-ai-studio"]`, `allow_fallbacks: false`, key from `OPENROUTER_API_KEY`).
  2. **Pipeline Latency & Sequential Bottlenecks:** `researchEngineV4.ts` and `startupDiscoveryV4.ts` run URL fetches, RSS feeds, financial queries, counter-evidence queries, evidence graph DB inserts, and startup metadata fetches sequentially instead of bounded parallel batches + request deduplication + TTL response caching.
  3. **Startup Discovery Blind Spots:** Tech/robotics/healthcare-software verticals yield `0` discovered startups in offline/no-Tavily mode because free public adapters aren't cleanly combined with strict verifiable company extraction, signal classification, and honest source-tier separation.
  4. **Mandate Alignment & Devil's Advocate Depth:** Same industry evaluated under two radically different VC mandates needs explicit quantitative Mandate Alignment scoring (sector fit, geography fit, stage fit, check/valuation cap fit, exclusions) that genuinely changes verdict, conviction, and recommendations — plus a dedicated 7-question Devil's Advocate framework before finalizing any thesis.
  5. **UI/UX & Visualization Gaps:** Verified via headless Edge screenshot (`tr_before_home.png`, Slop Score `4/10`): homepage behaves like a centered marketing hero instead of an institutional VC research terminal; `ThesisReaderV3View` lacks interactive visualizations (Opportunity × Data Confidence scatter, Screening Funnel + Safe Bucket visual, Market Sizing + Retail-Adjusted Bridge, 2D MOIC Sensitivity Heatmap, Value-Chain Margin Pool map, and interactive Devil's Advocate scorecard).
  6. **Commercial Reliability & Living Benchmarks:** Need end-to-end rate limiting/structured error recovery, resumable interrupted research runs, unified workflow continuity (Mandate → Industry → Research → Thesis → Discovery → Screening → Shortlist → Diligence Qs → IC Prep), and a reproducible living multi-industry + dual-mandate evaluation suite (`eval/run-flagship-eval.mjs`).

## 2. File Ownership Matrix (Strict Zero-Overlap Assignment)
| Wave | Agent | Role | Exclusive File Ownership |
|---|---|---|---|
| **Wave 1** | **Agent 3** | Senior VC Research Analyst | `src/lib/radar/researchDepthV5.ts` (new), `src/lib/radar/toysReferenceCase.ts`, `src/lib/radar/researchEngineV4.ts` (analytical taxonomy, value chain, consumer/distribution/regulatory/exit depth) |
| **Wave 1** | **Agent 4** | Investment Intelligence & Thesis Architect | `src/lib/radar/mandateAlignmentV5.ts` (new), `src/lib/radar/assassinationEngine.ts` (7-question Devil's Advocate), `src/lib/radar/thesisGenerator.ts` (mandate-responsive verdict, structured IC synthesis, Devil's Advocate integration) |
| **Wave 1** | **Agent 5** | Performance & Infrastructure Engineer | `src/lib/platform/perfCache.ts` (new), `src/lib/radar/sourceRouterV4.ts` (parallel adapters, inflight dedup, TTL cache), `src/lib/platform/db.ts`, `src/lib/platform/store.ts`, `src/lib/platform/controlPlane.ts` |
| **Wave 1** | **Agent 6** | AI Output & Workflow Optimization Engineer | `src/lib/platform/openrouter.ts`, `src/lib/platform/modelGateway.ts`, `src/lib/platform/assistant.ts`, `src/lib/platform/providerConfig.ts`, `src/lib/radar/llm.ts`, `src/lib/radar/thesisRefiner.ts` (strict OpenRouter Google-only enforcement, cost telemetry, structured schema validation, targeted section regen) |
| **Wave 1** | **Agent 7** | Startup Discovery Intelligence Specialist | `src/lib/radar/startupDiscoveryV4.ts` (parallel discovery, verifiable signal extraction, strict verified-vs-unverified separation, OpenRouter Google-only extraction, zero fabrication) |
| **Wave 1** | **Agent 8** | Startup Scoring & Investment Filtering Specialist | `src/lib/radar/evidenceScoringV4.ts`, `src/lib/radar/rubricStudio.ts` (explainable shortlist/reject/diligence rationale, attractiveness vs confidence separation, stealth fairness, audited manual overrides) |
| **Wave 2** | **Agent 1** | Senior UI/UX Designer | `src/app/globals.css`, `src/components/HomeWorkspaceView.tsx`, `src/components/ThesisRadarApp.tsx`, `src/components/platform/AscensionPlatformDock.tsx` (Institutional VC Terminal redesign, Slop Score <= 1/10, desktop + mobile) |
| **Wave 2** | **Agent 2** | Dashboard & Data Visualization Specialist | `src/components/ThesisVisualizationsV5.tsx` (new), `src/components/ThesisReaderV3View.tsx`, `src/components/ResearchLibraryView.tsx`, `src/components/ThesisCompareView.tsx` (6 actionable interactive visualizations, zero fake data) |
| **Wave 2** | **Agent 9** | Senior Full-Stack & Product Engineer | `src/components/CompanyProfilesV4View.tsx`, `src/components/FundDnaStudioView.tsx`, `src/components/NewThesisWizardView.tsx`, `src/components/ThesisRefineDrawer.tsx`, `src/app/api/theses/stream/route.ts`, `src/app/api/theses/[id]/route.ts`, `src/app/api/theses/[id]/export/route.ts` (end-to-end VC workflow continuity & Neon readiness) |
| **Wave 2** | **Agent 10** | Product Reliability & Commercial Readiness Engineer | `src/lib/platform/rateLimit.ts` (new), `src/app/api/health/route.ts`, `src/app/api/theses/route.ts`, `eval/run-flagship-eval.mjs` (new), `test/thesis-radar-flagship.test.mjs` (new), `src/components/ResearchEvalsView.tsx` |
| **Wave 3** | **Agent 11** | Chief Architect, Supervisor & Reviewer | Independent diff audit, cross-agent integration, static security scan, multi-industry + dual-mandate benchmark run, headless Edge desktop & mobile screenshot audit via vision, docs finalization, production deploy & live verification |

## 3. Acceptance Criteria (Supervisor Gate)
1. **Zero Policy Violations:** Zero calls to `generativelanguage.googleapis.com` / direct Google AI Studio or Vertex AI; 100% Google-only OpenRouter pinning (`google/*`, `["google-vertex", "google-ai-studio"]`, `allow_fallbacks: false`); zero Sauce.vc private presenter playbook content anywhere; zero billing/payment UI.
2. **Zero Fabrication:** Zero invented startups, founders, funding rounds, metrics, or sources; every claim explicitly tagged (`Verified Fact`, `Estimate`, `Assumption`, `Opinion` / 9-tier V4 epistemic classes).
3. **Dual-Mandate Differentiation:** Evaluating the exact same industry against two substantially different VC mandates produces materially different mandate fit scores, investability verdicts, and strategic conclusions (verified in automated tests + living eval).
4. **4-Industry Generalization:** Toys benchmark + 3 substantially different industries pass all structural, financial, Devil's Advocate, and epistemic checks.
5. **Measurable Speed & Cost Telemetry:** Parallelized pipeline + caching demonstrably reduces multi-query latency and tracks token/cost estimates per completed thesis.
6. **Institutional UI/UX & Interactive Visualizations:** Desktop (`1440×900`) & Mobile (`390×844`) verified via real headless browser screenshots (`overflowX: false`, `0` console/HTTP 4xx/5xx errors, Slop Score `<= 1/10`).
7. **All Tests & Builds Green:** `npx tsc --noEmit`, `npm test` (64 existing + new flagship tests), `npm run eval:ascension`, `node --import tsx eval/run-flagship-eval.mjs`, and `npm run build` all pass with exit code `0`.
