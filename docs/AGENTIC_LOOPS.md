# ThesisRadar — Bounded Agentic Loops (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/platform/agentContracts.ts` (`runBoundedLoop`), `src/lib/platform/controlPlane.ts`, `src/lib/radar/researchEngineV4.ts`, `src/lib/radar/assassinationEngine.ts`, `src/lib/radar/thesisEvolutionV4.ts`  
**Section 42 Status:** **Implemented and locally verified** (all loop bounds, checkpoint recovery, and state transitions verified in `test/ascension-platform.test.mjs`, `test/ascension-v3-core.test.mjs`, and `test/thesis-radar-v4.test.mjs`).

---

## 1. Six V4 Intelligence Loops (`IntelligenceLoopType`)

| Loop | ThesisRadar Implementation | Termination & Convergence Guards | Human-in-the-Loop Policy |
|---|---|---|---|
| **1. `research_loop`** | `executeResearchLoopV4()` (`researchEngineV4.ts`) | Bounded by `ResearchModeBudgetV4`: Quick Scan (1 iter, 4 queries, 20s), Deep Research (3 iters, 10 queries, 60s), IC Grade (5 iters, 18 queries, 120s). Stops early on `information_satisfied`. | Human sets mode, optional explicit assumptions, and Fund DNA. |
| **2. `adversarial_loop`** | `runThesisAssassination()` (`assassinationEngine.ts`) | Bounded counter-evidence & downside stress iterations; terminates on fatal-flaw convergence or max iterations. Can downgrade conviction to `not_investable`. | Partners inspect challenges and decide whether to proceed or reject. |
| **3. `financial_validation_loop`** | `compileEvidenceToModel()` (`evidenceModelCompiler.ts`) + `financialLab.ts` | Deterministic validation pass checking probability sum == 100%, denominator consistency (net vs retail), discount double-count prevention, and range bounds. | Missing factual variables halt section computation honestly (`computable: false`) until sourced or entered by analyst. |
| **4. `monitoring_loop`** | `/api/monitor/tick` + `recordThesisEvolutionSignal()` (`thesisEvolutionV4.ts`) | Scheduled 6h cron (`vercel.json`) + SHA-256 content-hash dedup; triggers `propagateEvidenceChange()` only on material deltas. | Generates `pending_review` `RevisionProposal`s — never silently rewrites published theses. |
| **5. `institutional_learning_loop`** | `/api/outcomes` + `/api/handoff/feedback` + `backtestEngine.ts` | Tracks measured vs estimated outcomes separately; correlates past theses/rubrics/decisions against realized outcomes (`BacktestV4Extensions`). | Procedural/rubric updates require explicit human confirmation (`confirmFundDnaMandate`). |
| **6. `quality_assurance_loop`** | `runEvidenceIntegrityAudit()` (`evidence.ts`) + `validateRunClaims()` (`controlPlane.ts`) | Detects stale claims (>90d), circular citations, duplicate content hashes, contradictions, and 0% coverage on zero-evidence runs. | Flags gaps transparently inside Evidence Graph Panel and Live Research Workspace. |

---

## 2. Durable Control-Plane State Machine (`controlPlane.ts`)

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running: Worker Lease Acquired
  running --> awaiting_approval: Approval Gate Triggered
  running --> paused: Operator Pause
  paused --> queued: Operator Resume
  awaiting_approval --> queued: Partner/Admin Approve
  awaiting_approval --> cancelled: Partner/Admin Reject
  running --> blocked: Missing Required Inputs / Failed Dependency
  running --> dead_letter: Exhausted Retries
  dead_letter --> queued: Operator Retry DLQ
  running --> completed: All Registered Step Handlers Passed
  running --> cancelled: Operator Cancel
```

- **Zero Fake Completion (Test `2.1`):** Removing or failing any step handler fails the workflow run rather than simulating success.
- **Crash-Restart Recovery (Test `2.3`):** Expired worker leases are safely reclaimed from `checkpoint_step_index` without re-running completed idempotent steps.
