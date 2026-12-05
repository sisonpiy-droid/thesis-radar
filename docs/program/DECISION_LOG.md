# Architecture & Product Decision Log

## DEC-001 (2026-12-05) — Strict OpenRouter-Only Google Model Enforcement
- **Context:** Baseline audit found `src/lib/platform/geminiDirect.ts` calling `https://generativelanguage.googleapis.com/v1beta/models` directly from `modelGateway.ts`, `assistant.ts`, `llm.ts`, `startupDiscoveryV4.ts`, and `providerConfig.ts`.
- **Decision:** Route ALL LLM invocations strictly through `callGoogleViaOpenRouter` (`https://openrouter.ai/api/v1/chat/completions`) using ONLY `google/*` models pinned to `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }` and authenticated strictly via `OPENROUTER_API_KEY`. Deprecate direct Google AI Studio network calls completely and keep deterministic local fallbacks when `OPENROUTER_API_KEY` is absent.
- **Owner:** Agent 6 (reviewed by Agent 11).

## DEC-002 (2026-12-05) — Non-Overlapping Two-Wave Parallel Execution
- **Context:** 10 specialist agents modifying shared schemas/components concurrently would create merge conflicts and inconsistent contracts.
- **Decision:** Run Wave 1 (Core Research, Mandate Intelligence, Performance, AI Gateway, Startup Discovery, Startup Scoring — Agents 3, 4, 5, 6, 7, 8) with strict disjoint file ownership and additive backward-compatible fields on `ThesisDocument` / `v4Types.ts`. Run Wave 2 (UI/UX, Interactive Data Visualizations, Full-Stack Workflow Continuity, Commercial Reliability & Living Eval Suite — Agents 1, 2, 9, 10) consuming Wave 1's finalized typed outputs.
- **Owner:** Agent 11.

## DEC-003 (2026-12-05) — Institutional VC Terminal Surface Over Marketing Hero
- **Context:** Visual audit of `tr_before_home.png` scored 4/10 on AI slop diagnostic (centered marketing hero, decorative feature switcher, washed-out button, sparkle icon).
- **Decision:** Shift `HomeWorkspaceView` to a **Command / Monitor** institutional surface inspired by Linear, Bloomberg, PitchBook, and Perplexity: left-aligned calm editorial command bar with live Fund DNA mandate context, active thesis library with verdict/coverage/mandate-fit badges, quick compare/research shortcuts, and progressive disclosure — retaining Archival Gallery White (`#FFFFFF` / `#F8FAFC`) + Deep Slate (`#0F172A`) + Institutional Cobalt (`#1D4ED8`) + Emerald (`#0F766E`) tokens.
- **Owner:** Agent 1 & Agent 2 (reviewed by Agent 11).

## DEC-004 (2026-12-05) — Quantitative Dual-Mandate Alignment & 7-Point Devil's Advocate Gate
- **Context:** Baseline generation treated different VC mandates identically in narrative conviction and lacked explicit answers to the 7 mandatory IC Devil's Advocate challenges.
- **Decision:** Introduce `mandateAlignmentV5.ts` (computing quantitative mandate fit across sector, geography, stage, check/valuation cap, gross-margin floor, and exclusions) and expand `assassinationEngine.ts` with a structured 7-question Devil's Advocate review that explicitly impacts verdict and conviction BEFORE finalizing any thesis.
- **Owner:** Agent 4 (coordinating with Agent 3 & Agent 8).

## DEC-005 (2026-12-05) — Wave 3 Independent Supervisor Review Rejections & Fixes
- **Context:** During independent Wave 3 code + live pixel review, Agent 11 caught 3 subtle cross-agent defects that passed unit tests: (1) `thesisRefiner.ts` collapsed 5 value-chain layers to 3 and counted `'F'` founder-reported tags inside `verifiedFacts`; (2) `assassinationEngine.ts` marked Q2 `'fatal'` on downside-only stress even when `fatalFlawsCount === 0`, causing `FATAL FLAWS: 0` card to sit above `FATAL (1)` filter pill in the live UI; (3) `HomeWorkspaceView.tsx` fell through on `"monitor only (...)"` strings instead of rendering a compact `Monitor Only` pill.
- **Decision:** Patched all 3 defects directly, re-ran full `72/72` test suite + `9/9` flagship eval, and redeployed verified build to production.
- **Owner:** Agent 11.
