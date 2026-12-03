# ThesisRadar — Changelog

## [Ascension 4.1.0 — V4 Institutional Frontend & Section 40 Documentation] — 2026-12-03
### Added
- **Four New V4 Institutional Views (`src/components/`):**
  - `FundDnaStudioView.tsx`: Full 23-parameter Fund DNA studio, rule separation (mandatory gates, weighted criteria, soft preferences, exclusions, exploratory hypotheses, data-dependent conditions), confirmation-gated PDF/text mandate extraction (`autoApplied: false`), version history, and non-mutating visual ranking sandbox (`/api/fund-dna`).
  - `LiveResearchWorkspaceView.tsx`: Real backend research console wired to `/api/research/plan`, `/api/control-plane/runs`, and `/api/evidence-graph` showing dynamic vertical plans, adapter logs, retrieved canonical sources, evidence gaps, real workflow step states, and incremental revision proposals (zero fake progress bars).
  - `CompanyProfilesV4View.tsx`: Startup Discovery 2.0 living company profiles with 5-axis scores, side-by-side comparison matrix displaying Unknowns honestly, audited team score overrides, and reconsideration watchlist (`/api/companies/profiles`).
  - `ProviderCenterV4View.tsx`: Section 32 Provider & Source Configuration Center wired to `/api/providers` with honest `unconnected` / `public_no_key_required` badges, live **Test Connection** probes, and inspectable V4 Agent Contracts.
- **Upgraded Core V3 Views to Ascension V4:**
  - `NewThesisWizardView.tsx`: Added 3 genuine Research Modes (`quick_scan`, `deep_research`, `ic_grade`), live Dynamic Research Plan preview (`/api/research/plan`), and optional explicit user/scenario assumptions (never fabricating market sizes).
  - `ThesisReaderV3View.tsx`: Added 3 institutional reading modes (`Partner Brief`, `Full Research Thesis`, `Analyst Evidence Workspace`), inspectable 9-tier Evidence Graph side panel, Thesis Assassination tab (`/api/assassinate`), Information Value tab (`/api/info-value`), upgraded Thesis Evolution tab (`/api/monitoring/evolution` + incremental `RevisionProposal` review), and grounded Interactive IC Prep Assistant (`/api/assistant`).
  - `ThesisRadarApp.tsx` & `CommandPalette.tsx`: Reorganized top navigation cleanly into the 4 Section 17 groups (`Research`, `Opportunities`, `Intelligence`, `Administration`) with contextual sub-tabs and full `⌘K` support.
- **Complete 21-Document Section 40 Suite (`docs/`):** Added/updated all 21 institutional docs grounded in verified code, exact 48-table schema, Section 42 classifications, and `43/43 PASS` test results.

### Fixed
- Fixed `ThesisRadarApp.tsx` to read `data.orgTheses ?? data.theses` from `GET /api/theses`.
- Cleaned residual legacy workspace IDs (`ws-copperline-ai`, `ws-saffron-consumer`) and fictional sample placeholders in `LiveScoutView.tsx`, `NewThesisWizardView.tsx`, and `ThesisRadarApp.tsx`.

## [Ascension 4.0.0 — V4 Intelligence Backend & 48-Table Normalized Schema] — 2026-12-03
### Added
- **Normalized V4 Schema (`0003_ascension_v4_intelligence.sql`):** Added 28 institutional VC tables on top of the 20 operational tables in `0002_ascension_v3_normalized.sql`.
- **V4 Intelligence Engines & APIs:** `sourceRouterV4.ts` (23 categories, tech-only GitHub/HN guard, syndication dedup), `researchEngineV4.ts` (3 modes), `evidenceModelCompiler.ts`, `evidenceScoringV4.ts` (5 axes), `assassinationEngine.ts`, `informationValueEngine.ts`, `startupDiscoveryV4.ts`, `fundDnaStore.ts`, `thesisEvolutionV4.ts`, `evidenceGraph.ts` (9-tier), `providerConfig.ts`, and `agentContracts.ts`.
- **Automated Verification:** `test/thesis-radar-v4.test.mjs` (10/10 PASS → 43/43 total PASS) + `test/live-acceptance-test.mjs`.

## [Ascension 3.0.0 — Autonomous Thesis OS & Platform Core] — 2026-12-02
### Added
- **Shared Autonomous Platform Core:** Normalized SQLite/PostgreSQL persistence, salted `scrypt` + HMAC `HttpOnly` auth/RBAC/restricted rooms, Agent Control Plane with worker checkpoint recovery, 4-layer Org Memory, Evidence Provenance Auditor, Toys Reference Case (`2 December 2026`), Deterministic Financial Lab, real binary exports (`.pdf`/`.docx`/`.pptx`/`.xlsx`/`.csv`), Point-in-Time Backtester, and MeridianVC Ascension Handoff 1.0.
- **Evaluations:** `eval/run-eval.mjs` (24/24 PASS) and `eval/run-ascension-eval.mjs` (16/16 PASS).
