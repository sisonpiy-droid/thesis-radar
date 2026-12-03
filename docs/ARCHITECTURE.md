# ThesisRadar — System Architecture (Project Ascension V4)

**Date:** 2026-12-03  
**Runtime:** Next.js 15.5 App Router · React 19 · TypeScript 5.8 · Node.js (`pg` + `node:sqlite`)  
**Compiled Footprint:** 41 Next.js routes (3 static + 38 dynamic API routes).

---

## 1. High-Level Component & Data Flow

```mermaid
graph TB
  subgraph UI["Next.js 15 Client Workspace (4 Nav Groups · Zero node:* Imports)"]
    Nav["ThesisRadarApp (Research | Opportunities | Intelligence | Administration)"]
    Home["HomeWorkspaceView (Empty State + Isolated Toys Ref Case)"]
    Wiz["NewThesisWizardView (3 Modes + Plan Preview + Explicit Inputs)"]
    Reader["ThesisReaderV3View (3 Reading Modes + Assassination + VOI + Evolution + Evidence Graph Panel + IC Assistant)"]
    DNA["FundDnaStudioView (23-Param DNA + Gated PDF Extract + Sandbox)"]
    ResWS["LiveResearchWorkspaceView (Dynamic Plan + Real Control-Plane Runs + Evidence Graph)"]
    Comp["CompanyProfilesV4View (Living Profiles + Comparison Matrix + Watchlist)"]
    Prov["ProviderCenterV4View (Section 32 Matrix + Live Test Connection)"]
    Dock["AscensionPlatformDock (Auth, Org Switcher, Control Plane, Assistant)"]
  end

  subgraph API["38 Tenant-Scoped Next.js API Routes (src/app/api/)"]
    V4API["/api/fund-dna · /api/research/plan · /api/assassinate · /api/info-value · /api/companies/profiles · /api/monitoring/evolution · /api/evidence-graph · /api/providers"]
    ThesisAPI["/api/theses · /api/theses/[id] · /api/theses/[id]/export · /api/rubrics · /api/backtest · /api/handoff/*"]
    CoreAPI["/api/auth/* · /api/org · /api/control-plane/runs* · /api/worker/tick · /api/monitor/tick · /api/assistant · /api/outcomes · /api/health"]
  end

  subgraph Engines["V4 Intelligence & Platform Engines (src/lib/)"]
    R4["researchEngineV4.ts + sourceRouterV4.ts (23 Categories)"]
    C4["evidenceModelCompiler.ts + financialLab.ts (Zero LLM Math)"]
    S4["evidenceScoringV4.ts + startupDiscoveryV4.ts"]
    A4["assassinationEngine.ts + informationValueEngine.ts"]
    E4["evidenceGraph.ts (9-Tier) + thesisEvolutionV4.ts"]
    F4["fundDnaStore.ts + backtestEngine.ts + documentExports.ts"]
    CP["controlPlane.ts + agentContracts.ts + auth.ts + providerConfig.ts + openrouter.ts"]
  end

  subgraph DB["48-Table Normalized Relational Layer (src/lib/platform/db.ts)"]
    PG["Neon Serverless PostgreSQL (DATABASE_URL + SSL + ASCENSION_STRICT_DB=1)"]
    SQLite["Normalized Local node:sqlite (Dev/Test Only)"]
  end

  UI --> API
  API --> Engines
  Engines --> DB
```

---

## 2. Strict Client / Server Separation

- **Client-Safe Contracts (`src/lib/radar/v4Types.ts`, `src/lib/radar/v3Types.ts`, `src/lib/radar/financialLab.ts`, `src/lib/radar/icPrepGenerator.ts`):** Contain zero `node:*` imports so Next.js 15 client bundles remain lean (`285 kB` First Load JS on `/`) and never leak database or crypto modules.
- **Server-Only Execution (`export const runtime = 'nodejs'`):** All DB queries, cryptographic hashing/encryption (`node:crypto`), SSRF DNS validation, PDF/OOXML binary export generation, and external API calls run strictly on Node.js route handlers.

---

## 3. Cross-Product Boundary (ThesisRadar ↔ MeridianVC)

- ThesisRadar and MeridianVC remain completely independent applications with separate repositories, databases, and deployments.
- Cross-product promotion occurs exclusively via schema-versioned **Ascension Handoff 1.0** (`src/lib/radar/handoff.ts`, `POST /api/handoff/promote`, `POST /api/handoff/feedback`), transferring full sector thesis context, rubric weights, company uncertainty bounds, evidence ledger, financial assumptions, and known unknowns without duplicating research.

---

## 4. Section 42 Architecture Readiness

| Architectural Layer | Section 42 Status |
|---|---|
| Normalized 48-table schema (`0002` + `0003`) & local SQLite runtime | **Implemented and locally verified** |
| Neon Managed PostgreSQL cloud connection & production pooling | **Implemented but awaiting external credentials** |
| Executable Control Plane, Worker Checkpoint Recovery & V4 Intelligence Engines | **Implemented and locally verified** |
| 4-Group V4 Institutional Frontend UI wired to all APIs | **Implemented and verified** |
| Live LLM Synthesis (Google-only OpenRouter) & Tavily Web Research | **Implemented but awaiting external credentials** |
