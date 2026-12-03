# ThesisRadar — Agent Architecture & Formal Contracts (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/platform/agentContracts.ts`, `src/lib/platform/controlPlane.ts`, `src/lib/platform/appConfig.ts`, `src/lib/platform/openrouter.ts`, `src/lib/platform/modelGateway.ts`  
**Section 42 Status:** **Implemented and locally verified** (deterministic local execution & contracts); **Implemented but awaiting external credentials** (live Google-only OpenRouter inference).

---

## 1. Formal Agent Contract Standard (`AgentContractSpec`)

Every Ascension V4 specialist agent declares a typed, inspectable contract exposed via `GET /api/providers` (`agentContracts`) and inspectable in `ProviderCenterV4View.tsx`:
- `agentId`, `name`, `product`, `loopTypes[]`
- `responsibility`, `inputSchemaSummary`, `outputSchemaSummary`
- `authorizedTools[]` & explicit `accessRestrictions[]`
- `evidenceRequirements[]` (minimum epistemic provenance rules)
- `resourceBudget`: `{ maxIterations, maxToolCalls, maxElapsedMs }`
- `terminationConditions[]`, `errorHandling`, `retryPolicy` (`maxRetries`, `backoffStrategy`, `deadLetterOnExhaustion`), and `evaluationCriteria[]`.

---

## 2. ThesisRadar Specialist Agents & Executable Handlers

| Agent / Handler Key | Role & Scoped Authority | Hard Guardrails |
|---|---|---|
| `v4_research_planner` / `tr.plan_research` | Builds industry taxonomy, customer segments, regulatory map, operating metric formulas, 23-category source plan & initial falsifiable hypotheses. | Zero hardcoded factual market sizes (`hardcodedFactualDefaultsCount: 0`); read-only mandate access. |
| `tr.harvest_industry_sources` | Executes bounded multi-iteration retrieval via `sourceRouterV4.ts` and collapses syndicated press releases. | Strict tech-only guard refuses GitHub/HN for non-tech consumer verticals; SSRF guard on all URLs; honest reporting of unconnected providers. |
| `tr.discover_startups` | Resolves canonical living `company_profiles` across sources with domain/alias deduplication. | Never invents startups when upstream APIs return 0 matches. |
| `tr.build_financial_models` | Runs `evidenceModelCompiler.ts` + `financialLab.ts` (TAM/SAM/SOM, Unit Economics, Scaling, Venture Returns). | **Zero LLM arithmetic**; unretrieved factual inputs remain explicitly `unknown`. |
| `tr.score_and_rank` | Evaluates 5 separate axes via `evidenceScoringV4.ts` + seeded Mulberry32 Monte Carlo. | Zero GitHub-star/keyword shortcuts; stealth-company fairness; rank-overlap warnings. |
| `v4_thesis_assassin` / `tr.red_team_adversarial` | Runs `assassinationEngine.ts`, 24-question red-team, and `informationValueEngine.ts` (VOI). | Actively attempts disproof; explicitly empowered to issue `not_investable` verdict. |
| `tr.synthesize_thesis` | Assembles 25-section `ThesisDocument`, seeds 9-tier Evidence Graph, generates dynamic Analyst IC Prep Pack. | Never commits or surfaces private presenter playbooks; preserves immutable version history. |

---

## 3. Model Routing & Anti-Injection Isolation

- **Google-Only OpenRouter Pinning (`src/lib/platform/openrouter.ts`):** When `OPENROUTER_API_KEY` is configured, all OpenRouter requests strictly pin `google/*` models (`google/gemini-3.7-flash` default, `google/gemini-3.1-pro-preview` deep reasoning) with `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`.
- **Honest Deterministic Fallback:** When no live LLM key is configured, engines execute deterministically with `telemetrySource: 'deterministic_local'` and `tokensInput: null, tokensOutput: null, costUsd: null` (never fabricated token counts).
- **Untrusted Content Isolation:** Retrieved webpages, RSS items, PDFs, and CSV uploads are parsed strictly as data payloads, never executable instructions.
