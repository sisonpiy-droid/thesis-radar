# ThesisRadar — System Architecture

**Date:** 2026-12-02

## High-Level Architecture Diagram
```mermaid
graph TB
  subgraph Client["Next.js 15 App Router Frontend"]
    CoreUI["ThesisRadar Primary Workspace"]
    StudioUI["Ascension Domain Studio"]
    Dock["AscensionPlatformDock (Exec/Ops/Adv + Assistant + Evidence + Control Plane + Auth)"]
  end

  subgraph API["Server API Layer (22 Routes)"]
    AuthAPI["/api/auth/* & /api/org"]
    CPAPI["/api/control-plane/runs*"]
    MemAPI["/api/memory & /api/evidence"]
    OutAPI["/api/outcomes & /api/monitor/tick & /api/assistant"]
    DomainAPI["ThesisRadar Domain API Routes"]
  end

  subgraph Core["Platform & Domain Engines (src/lib/)"]
    AuthMod["auth.ts (HMAC Cookie + scrypt + RBAC)"]
    CPMod["controlPlane.ts (Bounded Loops A-G + DLQ)"]
    MemMod["memory.ts (4-Layer + TF-IDF Cosine + Entity Graph)"]
    EvMod["evidence.ts (9 Classes + Cycle/Stale Audit)"]
    GWMod["modelGateway.ts (Task Router + Cache + Fallback)"]
    DomMod["ThesisRadar Domain Modules"]
  end

  subgraph Storage["Dual-Mode Durable Persistence"]
    PG["PostgreSQL 15+ (pg.Pool via DATABASE_URL)"]
    FS["Atomic JSON-WAL (.ascension-data / /tmp)"]
  end

  Client --> API
  API --> AuthMod
  API --> CPMod
  API --> MemMod
  API --> EvMod
  API --> DomMod
  DomMod --> GWMod
  AuthMod --> Storage
  CPMod --> Storage
  MemMod --> Storage
  EvMod --> Storage
```

## Implemented Domain Modules
- `src/lib/radar/thesisStudio.ts` — Natural-language Thesis Compiler (Mandatory/Preference/Exploratory rules), Version History with diffs, and Thesis Critique Agent (contradictions, overly broad scope, unmeasurable claims, missing business model)
- `src/lib/radar/sourceAdapters.ts` — Real permitted public adapters: GitHub Search API, Hacker News Algolia Show HN API, SSRF-hardened Website Metadata Harvester, Structured CSV/JSON Cohort Intake + source health monitoring, TTL cache, SHA-256 dedup & entity canonicalization
- `src/lib/radar/opportunityEngine.ts` — Multidimensional Opportunity Scoring separating opportunityQuality from researchConfidence, sparse-data stealth protection, >90d stale momentum decay, weight sensitivity analysis, audited manual overrides, Pre-Consensus Market Map & Contrarian Outlier lane, and ACL-safe Portfolio Conflict/Synergy Engine
- `src/lib/radar/handoff.ts` — ThesisRadar -> MeridianVC handoff serializer (ascension-handoff-1.0) & MeridianVC feedback ingestion + discovery precision tracker
- `src/lib/radar/engine.ts` — Core 7-node sourcing DAG (Deconstructor, Signal Harvester, Ranker, Skeptic, Warm-Intro Strategist, Exporter)

## Deployment & Isolation Guarantees
- Each of the 5 Ascension products is an independently deployable Next.js 15 application with zero shared runtime memory or cross-product database leakage.
- Cross-product data flow (specifically ThesisRadar ↔ MeridianVC) occurs exclusively via explicit, schema-validated `ascension-handoff-1.0` packets with user authorization.
