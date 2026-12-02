# ThesisRadar — Product Requirements Document (PRD)

**Date:** 2026-12-02

## Functional Requirements & Verification Matrix
| Feature | Business Problem | Impl Status | Backend | Frontend | Integration | Agent Workflow | Test Status | Dependencies | Known Limitations |
|---|---|---|---|---|---|---|---|---|---|
| Versioned Thesis Studio & Critique Agent | Prevent vague or contradictory fund mandates from polluting sourcing | Implemented | GET/POST /api/thesis/critique | AscensionSourcingStudio (Thesis Studio tab) | Persisted version history per org | Loop B (Thesis Critique) | Unit A5 + ASC-10/11 PASS | None | Explicit user confirmation required to save new mandate versions (by design) |
| Live Multi-Source Public Discovery (GitHub + HN + Web + CSV) | Continuously discover technical & stealth startups without manual entry | Implemented | GET/POST /api/sources/harvest | Live Discovery & Source Health Console | Live GitHub REST + HN Algolia + SSRF Web + CSV/JSON | Loop A + Loop F | ASC-02/12 PASS | Optional GITHUB_TOKEN to raise 60 req/hr unauthenticated cap | LinkedIn/Crunchbase/PitchBook require licensed enterprise API keys (not scraped) |
| Quality vs Research Confidence Separation + Stealth Fairness | Avoid penalizing stealth technical founders for sparse public marketing | Implemented | src/lib/radar/opportunityEngine.ts | Side-by-Side Comparison Workspace | Pure deterministic scoring + sensitivity engine | Loop G (Calibration) | Unit A5 + ASC-03/04/06/13 PASS | None | Commercial ARR remains explicitly unknown unless disclosed in verified sources |
| Pre-Consensus Market Map & Contrarian Outlier Lane | Surface non-consensus category clusters separately from strict mandate matches | Implemented | src/lib/radar/opportunityEngine.ts | Market Map & Contrarian Lane tab | Auto-clustered from evaluated twins | Loop A (Discovery) | ASC-14 PASS | None | Category taxonomy uses deterministic clustering; embedding clustering scales with pgvector |
| Portfolio-Aware Conflict & Synergy Engine (ACL-Safe) | Prevent pitching competitors of existing portfolio or leaking secret term sheets | Implemented | GET/POST /api/portfolio-overlap | Portfolio Conflict Importer & Matrix | CSV/JSON portfolio import + room ACL check | Permission-scoped check | Unit A5 + ASC-08/09 PASS | None | Live automatic sync from external fund accounting requires API key |
| MeridianVC Bidirectional Handoff & Feedback Loop | Promote qualified startups to IC with zero re-work and learn from IC outcomes | Implemented | POST /api/handoff/promote & /feedback | MeridianVC Handoff & Feedback Sync tab | ascension-handoff-1.0 JSON + SSRF webhook | Loop D + Loop E | Unit A6 + ASC-16 PASS | Target MeridianVC URL for live cross-host push | Manual JSON transfer supported when cross-host URL not set |


## Progressive Disclosure UX Requirements (Implemented)
1. **Executive Layer (`executive`):** Verdicts, key risks, discrepancy banners, and high-level impact KPIs.
2. **Operator Layer (`operator`):** Full editing, document intake, comparison matrices, hypothesis/experiment/prevention management, and team collaboration.
3. **Advanced Intelligence Layer (`advanced`):** Agent Control Plane runs, OpenTelemetry spans, 4-layer memory graph search, evidence integrity audits, and unseen evaluation diagnostics.

## Non-Functional Requirements
- **Strict Tenant Isolation:** Every API route resolves `principal.orgId` server-side and filters all reads/writes/searches strictly by `orgId` and `restrictedRoomIds`.
- **Bounded Execution:** Every agentic loop enforces `maxIterations`, `maxElapsedMs`, `maxToolCalls`, and `idempotencyKey` deduplication.
- **Deterministic Math:** Zero reliance on LLMs as sole calculators for financial, unit-economics, or operational KPIs.
- **Graceful Honesty:** Missing credentials or upstream HTTP failures surface transparent notices; live data is never replaced silently with fabricated values.
