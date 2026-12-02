# ThesisRadar — Project Ascension Autonomous B2B AI SaaS

**Live Production Deployment:** https://thesis-radar-sand.vercel.app  
**Repository:** https://github.com/sisonpiy-droid/thesis-radar  
**Portfolio Priority Allocation:** 30% (Flagship One — Autonomous VC Sourcing & Stealth Discovery)  
**Last Verified:** 2026-12-02

## Overview
An autonomous venture sourcing and discovery operating system that compiles and critiques fund investment theses, continuously harvests permitted public startup signals (GitHub, Hacker News Show HN, startup websites, structured cohorts), maintains longitudinal Startup Digital Twins, separates opportunity quality from sparse-data research confidence, flags portfolio conflicts, and hands qualified opportunities into MeridianVC with closed-loop feedback.

## Verified Engineering Status (2026-12-02)
- **Unit & Security Test Suite:** 20/20 PASS (test/thesisradar.test.mjs + test/ascension-platform.test.mjs)
- **Core Ablation Benchmark (`npm run eval`):** 24/24 (100%) — Arm 1 Keyword P@5 20% -> Arm 2 Velocity 40% -> Arm 3 ThesisRadar 7-Node 100% (100% Hype & Anti-Thesis rejection)
- **Unseen Adversarial Evaluation (`npm run eval:ascension`):** 16/16 (100%) | Avg case latency: 36.39ms
- **Database Migrations (`npm run db:migrate`):** `db/migrations/0001_ascension_core.sql` verified (PostgreSQL 15+ when `DATABASE_URL` is set; atomic durable local JSON-WAL fallback otherwise).
- **API Endpoints Implemented:** 22 server-side App Router endpoints.

## Quickstart
```bash
npm install
npm run db:migrate        # Applies PostgreSQL migrations if DATABASE_URL set
npm test                  # Runs full unit, RBAC, tenant-isolation & domain tests
npm run eval              # Runs reproducible 3-arm ablation benchmark
npm run eval:ascension    # Runs independent unseen adversarial evaluation suite
npm run build             # Production Next.js 15 build
npm run dev               # Local development server on http://localhost:3000
```

## Architecture Snapshot
```mermaid
flowchart LR
  UI["Next.js 15 Workspace + AscensionPlatformDock (Exec / Ops / Adv)"] --> API["App Router API Layer (22 Routes)"]
  API --> Auth["HMAC HttpOnly Auth + RBAC + Restricted Rooms"]
  API --> CP["Agent Control Plane (Bounded Loops A-G, Pause/Approve/DLQ)"]
  API --> Domain["ThesisRadar Domain Engines (Deterministic Math + Specialist Agents)"]
  CP --> Mem["4-Layer Org Memory + Hybrid TF-IDF Entity Graph"]
  Domain --> Ev["Evidence & Provenance Ledger (9 Epistemic Classes)"]
  Mem --> Store["Dual-Mode Store: PostgreSQL (DATABASE_URL) / Atomic JSON-WAL"]
  Ev --> Store
```

## Capability Matrix
| Feature | Business Problem | Impl Status | Backend | Frontend | Integration | Agent Workflow | Test Status | Dependencies | Known Limitations |
|---|---|---|---|---|---|---|---|---|---|
| Versioned Thesis Studio & Critique Agent | Prevent vague or contradictory fund mandates from polluting sourcing | Implemented | GET/POST /api/thesis/critique | AscensionSourcingStudio (Thesis Studio tab) | Persisted version history per org | Loop B (Thesis Critique) | Unit A5 + ASC-10/11 PASS | None | Explicit user confirmation required to save new mandate versions (by design) |
| Live Multi-Source Public Discovery (GitHub + HN + Web + CSV) | Continuously discover technical & stealth startups without manual entry | Implemented | GET/POST /api/sources/harvest | Live Discovery & Source Health Console | Live GitHub REST + HN Algolia + SSRF Web + CSV/JSON | Loop A + Loop F | ASC-02/12 PASS | Optional GITHUB_TOKEN to raise 60 req/hr unauthenticated cap | LinkedIn/Crunchbase/PitchBook require licensed enterprise API keys (not scraped) |
| Quality vs Research Confidence Separation + Stealth Fairness | Avoid penalizing stealth technical founders for sparse public marketing | Implemented | src/lib/radar/opportunityEngine.ts | Side-by-Side Comparison Workspace | Pure deterministic scoring + sensitivity engine | Loop G (Calibration) | Unit A5 + ASC-03/04/06/13 PASS | None | Commercial ARR remains explicitly unknown unless disclosed in verified sources |
| Pre-Consensus Market Map & Contrarian Outlier Lane | Surface non-consensus category clusters separately from strict mandate matches | Implemented | src/lib/radar/opportunityEngine.ts | Market Map & Contrarian Lane tab | Auto-clustered from evaluated twins | Loop A (Discovery) | ASC-14 PASS | None | Category taxonomy uses deterministic clustering; embedding clustering scales with pgvector |
| Portfolio-Aware Conflict & Synergy Engine (ACL-Safe) | Prevent pitching competitors of existing portfolio or leaking secret term sheets | Implemented | GET/POST /api/portfolio-overlap | Portfolio Conflict Importer & Matrix | CSV/JSON portfolio import + room ACL check | Permission-scoped check | Unit A5 + ASC-08/09 PASS | None | Live automatic sync from external fund accounting requires API key |
| MeridianVC Bidirectional Handoff & Feedback Loop | Promote qualified startups to IC with zero re-work and learn from IC outcomes | Implemented | POST /api/handoff/promote & /feedback | MeridianVC Handoff & Feedback Sync tab | ascension-handoff-1.0 JSON + SSRF webhook | Loop D + Loop E | Unit A6 + ASC-16 PASS | Target MeridianVC URL for live cross-host push | Manual JSON transfer supported when cross-host URL not set |


## Documentation Index (`docs/`)
See [`docs/PRODUCT_VISION.md`](docs/PRODUCT_VISION.md), [`docs/COMPETITIVE_RESEARCH.md`](docs/COMPETITIVE_RESEARCH.md), [`docs/CURRENT_STATE_AUDIT.md`](docs/CURRENT_STATE_AUDIT.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/AGENT_ARCHITECTURE.md`](docs/AGENT_ARCHITECTURE.md), [`docs/AGENTIC_LOOPS.md`](docs/AGENTIC_LOOPS.md), [`docs/MEMORY_ARCHITECTURE.md`](docs/MEMORY_ARCHITECTURE.md), [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/EVALUATION_REPORT.md`](docs/EVALUATION_REPORT.md), and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).
