# ThesisRadar — Current State Audit (Project Ascension V4)

**Audit Date:** 2026-12-03  
**Method:** Direct source-code inspection, `npx tsc --noEmit` (0 errors), `npm test` (43/43 PASS), `npm run eval` (24/24 PASS), `npm run eval:ascension` (16/16 PASS), and `npm run build` (41 compiled routes).

## Feature Status Classification (Section 42)
| Feature Area | Section 42 Classification | Evidence |
|---|---|---|
| Normalized Relational Schema (48 tables: `0002` + `0003`) & Fail-Closed `ASCENSION_STRICT_DB=1` | **Implemented and locally verified** (SQLite) / **Implemented but awaiting external credentials** (Neon PG) | `db/migrations/0002_ascension_v3_normalized.sql`, `0003_ascension_v4_intelligence.sql`, test `2.4` PASS |
| Auth, Multi-Org Isolation, RBAC & Restricted Rooms | **Implemented and verified** | Salted `scrypt`, HMAC HttpOnly cookies, 0% tenant leakage (`A1`, `A2`, `2.6`, `3.0`, `ASC-15`) |
| Persistent Control Plane & Crash-Restart Worker | **Implemented and verified** | Executable handlers (`tr.*`), checkpoint recovery, DLQ (`A3`, `2.1`, `2.2`, `2.3`) |
| 23-Category Source Router + Research Engine 2.0 (3 Real Modes) | **Implemented and locally verified** (offline/public) / **Implemented but awaiting external credentials** (Tavily/Exa/paid APIs) | Strict tech-only GitHub/HN guard, syndication dedup (`V4-1`, `V4-2`, `V4-11`) |
| Evidence-to-Model Compiler & Deterministic Financial Lab | **Implemented and verified** | Zero hardcoded factual defaults; zero LLM math (`T1`, `V4-3`) |
| 5-Axis Evidence Scoring 2.0 & Startup Discovery 2.0 | **Implemented and locally verified** | Zero star/keyword shortcuts, stealth fairness, living `company_profiles`, watchlist (`V4-4`, `V4-7`, `V4-11`) |
| Thesis Assassination (`not_investable`) & Information Value (VOI) | **Implemented and locally verified** | Downside stress breaks math → `doNotInvest: true`; VOI ranking (`V4-5`, `V4-6`, `V4-11`) |
| 23-Parameter Fund DNA Studio, Gated PDF Extract & Sandbox | **Implemented and locally verified** | Draft confirmation gate (`autoApplied: false`), non-mutating sandbox (`V4-8`, `V4-11`) |
| 9-Tier Evidence Graph & Incremental Thesis Evolution | **Implemented and locally verified** | `evidenceGraph.ts`, `thesisEvolutionV4.ts`, `RevisionProposal` review (`V4-9`, `V4-11`) |
| Section 17 Institutional Frontend UI (4 Nav Groups + V4 Views) | **Implemented and verified** | `FundDnaStudioView`, `LiveResearchWorkspaceView`, `CompanyProfilesV4View`, `ProviderCenterV4View`, upgraded `NewThesisWizardView`, `ThesisReaderV3View`, `ThesisRadarApp`, `CommandPalette` |
| Single-Source Binary Exports (`.pdf`/`.docx`/`.pptx`/`.xlsx`/`.csv`) | **Implemented and verified** | `documentExports.ts` (`T11` PASS) |
| Historical Backtesting V4 & MeridianVC Handoff 1.0 | **Implemented and verified** | `backtestEngine.ts`, `handoff.ts` (`T12`, `T13`, `V4-10`, `ASC-16`) |
| Section 32 Provider Readiness & Live OpenRouter/Tavily/Neon | **Implemented but awaiting external credentials** | `providerConfig.ts`, `/api/providers`, `ProviderCenterV4View.tsx`; see `CREDENTIALS_REQUIRED.md` |

## Bugs Fixed During V4 UI Integration
- Fixed `ThesisRadarApp.tsx` thesis list hydration to read `data.orgTheses ?? data.theses` matching `GET /api/theses`.
- Replaced flat multi-button navigation with the 4 Section 17 groups (`Research`, `Opportunities`, `Intelligence`, `Administration`) and contextual sub-tabs.
- Removed residual legacy workspace IDs (`ws-copperline-ai`, `ws-saffron-consumer`) and fictional sample CSV placeholders (`LiveScoutView.tsx`, `NewThesisWizardView.tsx`, `ThesisRadarApp.tsx`).
