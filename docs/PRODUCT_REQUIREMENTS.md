# ThesisRadar — Product Requirements Document (Ascension V4)

**Date:** 2026-12-03  
**Product:** ThesisRadar (Autonomous Sector Investment Thesis & Startup Intelligence OS)  
**Verification Baseline:** `npx tsc --noEmit` (0 errors), `npm test` (43/43 PASS), `npm run eval` (24/24 PASS), `npm run eval:ascension` (16/16 PASS), `npm run build` (41 routes compiled).

---

## 1. Core Functional Requirements & Section 42 Status Classification

| Requirement | Backend & API | Frontend UI | Section 42 Status | Verification Evidence |
|---|---|---|---|---|
| **23-Parameter Fund DNA Studio + Gated Extraction + Sandbox** | `src/lib/radar/fundDnaStore.ts`, `GET/POST /api/fund-dna` | `src/components/FundDnaStudioView.tsx` | **Implemented and locally verified** | `test/thesis-radar-v4.test.mjs` V4-8 & V4-11 PASS (`autoApplied: false` draft gate, non-mutating sandbox) |
| **Dynamic Research Engine 2.0 (3 Real Modes: Quick Scan / Deep Research / IC Grade)** | `src/lib/radar/researchEngineV4.ts`, `GET/POST /api/research/plan` | `NewThesisWizardView.tsx`, `LiveResearchWorkspaceView.tsx` | **Implemented and locally verified** (offline/public) / **Implemented but awaiting external credentials** (Tavily/Exa/OpenRouter live) | V4-1, V4-2, V4-11 PASS; live acceptance protocol in `LIVE_ACCEPTANCE_TEST.md` |
| **23-Category Source Router + Strict Tech-Only GitHub/HN Guard + Syndication Dedup** | `src/lib/radar/sourceRouterV4.ts`, `GET/POST /api/research/plan` | `LiveResearchWorkspaceView.tsx`, `ProviderCenterV4View.tsx` | **Implemented and locally verified** | V4-1 PASS (GitHub/HN excluded on Pet Nutrition & Jewellery; duplicate wire releases collapsed) |
| **Evidence-to-Model Compiler (Zero Hardcoded Market Facts, Zero LLM Math)** | `src/lib/radar/evidenceModelCompiler.ts`, `src/lib/radar/financialLab.ts` | `NewThesisWizardView.tsx`, `ThesisReaderV3View.tsx` | **Implemented and verified** | V4-3 PASS (`unknown` preserved explicitly when unretrieved; deterministic TS calculations) |
| **Evidence-Based Investment Scoring 2.0 (5 Separate Dimensions + Stealth Fairness + Overrides)** | `src/lib/radar/evidenceScoringV4.ts`, `POST /api/companies/profiles` | `CompanyProfilesV4View.tsx`, `ThesisReaderV3View.tsx` | **Implemented and verified** | V4-4 PASS (zero GitHub-star/keyword shortcuts, rank-overlap guards, reviewer disagreements) |
| **Adversarial Thesis Assassination Engine (Capable of `not_investable`)** | `src/lib/radar/assassinationEngine.ts`, `POST /api/assassinate` | `ThesisReaderV3View.tsx` (Thesis Assassination tab) | **Implemented and locally verified** | V4-5 & V4-11 PASS (downside math stress, fatal flaws, `doNotInvest: true` verified) |
| **Information Value (VOI) Diligence Prioritizer** | `src/lib/radar/informationValueEngine.ts`, `POST /api/info-value` | `ThesisReaderV3View.tsx` (Information Value tab) | **Implemented and verified** | V4-6 & V4-11 PASS (`VOI = (verdictFlipImpact * uncertaintyScore) / verificationCost`) |
| **Startup Discovery 2.0 (Living Profiles, Matrix, Reconsideration Watchlist)** | `src/lib/radar/startupDiscoveryV4.ts`, `GET/POST /api/companies/profiles` | `CompanyProfilesV4View.tsx` | **Implemented and locally verified** | V4-7 & V4-11 PASS (zero fabricated startups, `company_profiles` persistence, triggers) |
| **9-Tier Epistemic Evidence Graph & Incremental Evolution Engine** | `src/lib/platform/evidenceGraph.ts`, `src/lib/radar/thesisEvolutionV4.ts`, `/api/evidence-graph`, `/api/monitoring/evolution` | `ThesisReaderV3View.tsx` (Evidence Graph side panel & Evolution tab), `LiveResearchWorkspaceView.tsx` | **Implemented and locally verified** | V4-9 & V4-11 PASS (`whatWeBelieved/Learned/Changed/Why/Implication`, revision proposals) |
| **3 Institutional Thesis Reading Modes + Interactive Grounded IC Prep Assistant** | `src/lib/radar/icPrepGenerator.ts`, `POST /api/assistant` | `ThesisReaderV3View.tsx` (`Partner Brief`, `Full Research Thesis`, `Analyst Evidence Workspace`) | **Implemented and locally verified** | Built & verified cleanly; dynamic IC prep derived from live thesis |
| **Isolated Read-Only Toys Reference Case + Empty-Workspace Integrity** | `src/lib/radar/toysReferenceCase.ts`, `GET/POST /api/theses` | `HomeWorkspaceView.tsx`, `ResearchLibraryView.tsx` | **Implemented and verified** | T1, T13, 3.0 PASS (0 default org theses/startups; read-only reference with explicit clone) |
| **Single-Source Binary Exports (`.pdf`, `.docx`, `.pptx`, `.xlsx`, `.csv`)** | `src/lib/radar/documentExports.ts`, `GET /api/theses/[id]/export` | `ThesisReaderV3View.tsx` export strip | **Implemented and verified** | T11 PASS (magic bytes & OOXML entries verified) |
| **Historical Thesis & Decision Backtesting V4** | `src/lib/radar/backtestEngine.ts`, `GET/POST /api/backtest` | `BacktestLabView.tsx` | **Implemented and verified** | T13 & V4-10 PASS (anti-lookahead masking, multi-rubric, anti-portfolio false negatives) |
| **Ascension Handoff 1.0 (ThesisRadar → MeridianVC + Feedback Loop)** | `src/lib/radar/handoff.ts`, `POST /api/handoff/promote`, `POST /api/handoff/feedback` | `ThesisReaderV3View.tsx` (Tab 10) | **Implemented and locally verified** | A6, T12, ASC-16 PASS |
| **Section 32 Provider Readiness & Live Connection Testing** | `src/lib/platform/providerConfig.ts`, `GET/POST /api/providers` | `ProviderCenterV4View.tsx` | **Implemented and locally verified** | Live matrix & connection probes; honest `unconnected` / `public_no_key_required` states |
| **Neon Managed PostgreSQL Cloud Persistence & Live Tavily/OpenRouter Inference** | `src/lib/platform/db.ts`, `src/lib/platform/openrouter.ts`, `src/lib/radar/sourceRouterV4.ts` | `ProviderCenterV4View.tsx` | **Implemented but awaiting external credentials** | Verified locally on SQLite + fail-closed `ASCENSION_STRICT_DB=1`; awaiting `DATABASE_URL`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY` |

---

## 2. Non-Functional & Governance Mandates

- **Navigation Restraint (Section 17):** Top navigation organized cleanly into 4 groups (**Research**, **Opportunities**, **Intelligence**, **Administration**) with contextual sub-tabs and `⌘K` Command Palette (`ThesisRadarApp.tsx`, `CommandPalette.tsx`).
- **Epistemic Integrity:** 9-tier epistemic separation (`IVF`, `PSS`, `CRI`, `FRI`, `SEC`, `INF`, `UPA`, `HYP`, `UNK`). Unknown variables remain explicitly `unknown`.
- **Zero Fabrication Policy:** Zero fake startups, zero fake hours-saved/ROI claims (`BusinessImpactCard.tsx` reads `/api/outcomes` only), zero decorative agent graphs, zero billing/pricing/marketing modules.
- **Confidentiality:** No private presenter playbooks or hardcoded credentials exist anywhere in the repository.
