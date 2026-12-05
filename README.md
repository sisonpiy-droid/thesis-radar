# ThesisRadar — Institutional VC Sector Research & IC Thesis OS

[![Live Production](https://img.shields.io/badge/Live_Production-thesis--radar--sand.vercel.app-1E3A8A?style=for-the-badge)](https://thesis-radar-sand.vercel.app)
[![Tests](https://img.shields.io/badge/Tests-72%2F72_Passing-0F766E?style=for-the-badge)](#verification--benchmarks)
[![API Routes](https://img.shields.io/badge/API_Routes-46_Endpoints-0369A1?style=for-the-badge)](#api-surface)
[![Database](https://img.shields.io/badge/Database-Neon_PostgreSQL-6D28D9?style=for-the-badge)](#system-architecture)
[![AI Gateway](https://img.shields.io/badge/AI_Gateway-Google_AI_Studio_Direct-D97706?style=for-the-badge)](#multi-provider-research--ai-gateway)

> **Research any market. Invest with conviction.**  
> ThesisRadar is an institutional venture capital research and investment-committee thesis operating system. It combines a **7-agent NDJSON streaming research pipeline**, **6 interactive zero-fake-data SVG visualizations**, **Dual-Mandate Fund DNA calibration**, a **7-point Devil's Advocate & Value-of-Information (VOI) engine**, deterministic **Entry Valuation × Exit Scale MOIC sensitivity modeling**, and a signed **HMAC handoff bridge into MeridianVC**.

---

## System Architecture

![ThesisRadar System Architecture Blueprint](docs/architecture.png)

*(Interactive HTML source: [`docs/architecture.html`](docs/architecture.html))*

---

## Core Engineering Pillars

### 1. 7-Agent Streaming Research Pipeline (`POST /api/theses/stream`)
```mermaid
sequenceDiagram
  autonumber
  participant P as VC Partner / Analyst
  participant UI as Archival Gallery UI + 6 SVG Charts
  participant API as Next.js 15 App Router (46 Routes)
  participant SRC as Exa + Firecrawl + Tavily + GitHub + SEC/OpenAlex
  participant AI as Google AI Studio (3-Key Failover)
  participant ENG as Deterministic Math + 7-Pt Devil's Advocate
  participant MVC as MeridianVC (Signed HMAC Handoff)

  P->>UI: Query Industry + Geography + Depth (Quick / Deep / IC-Grade)
  UI->>API: POST /api/theses/stream (NDJSON)
  API->>SRC: Parallel multi-adapter source harvest (deduped + cached)
  SRC-->>API: Traceable citations & startup signals
  API->>AI: Synthesize 25-section thesis, 5-layer value chain & funnel
  API->>ENG: Evaluate Dual-Mandate Fit (0-100), 7-Pt Devil's Advocate & MOIC
  ENG-->>UI: Stream stage telemetry + live interactive SVG visualizations
  P->>MVC: Promote qualified opportunity via POST /api/handoff/promote
```

### 2. Institutional Investment Intelligence & Visualizations (`ThesisVisualizationsV5.tsx`)
- **Screening Funnel Visualizer**: Tracks sequential elimination from broad universe to investable shortlist.
- **Opportunity Quality × Research Confidence Quadrant**: Separates stealth technical alpha from hype traps without penalizing sparse-data founders.
- **7-Point Devil's Advocate Scorecard (`assassinationEngine.ts`)**: Stress-tests downside unit economics, fatal flaws, disconfirming evidence, and 10 ranked VOI diligence questions.
- **Market Sizing Bridge & 5-Layer Value Chain (`MarketMapV5.tsx`)**: Separates retail GMV from brand net revenue and maps margin accrual across layers.
- **Entry Post-Money × Exit Scale MOIC Heatmap**: Interactive deterministic venture-returns simulator with live sliders (`ThesisReaderV3View.tsx`) and public-peer / M&A exit multiples (`exitCompsEngineV5.ts`).

### 3. Governance & Anti-Fabrication Invariants
- **Zero LLM Financial Math**: All SOM, unit economics, ownership, dilution, and MOIC calculations execute in pure TypeScript.
- **Dual-Mandate Divergence**: Hard sector/stage/valuation exclusions dynamically re-score every thesis against the active **Fund DNA** profile (`mandateAlignmentV5.ts`).
- **Confidentiality & Privacy Guards**: Automated evaluation suite (`eval/run-flagship-eval.mjs` + `test/thesis-radar-flagship.test.mjs`) enforces zero private-material leakage across all `src/` files.
- **Cross-App Signed Handoff**: Promotes qualified startups to **MeridianVC** via `ascension-handoff-1.0` HMAC payloads with bidirectional IC feedback sync (`/api/handoff/feedback`).

---

## Multi-Provider Research & AI Gateway
- **AI Gateway (`src/lib/platform/geminiDirect.ts`)**: Google AI Studio Direct (`gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.1-pro-preview`) with 3-key failover (`GEMINI_API_KEY` + `GEMINI_API_KEY_FALLBACK`), OpenRouter Google-only secondary fallback, and deterministic local fallback.
- **Live Research Adapters (`src/lib/radar/sourceRouterV4.ts`)**: Parallel fan-out across **Exa Neural Search**, **Firecrawl**, **Tavily**, **GitHub REST**, **SEC EDGAR**, and **OpenAlex / CrossRef**.

---

## API Surface (`46` App Router Endpoints)
| Domain | Key Endpoints |
|---|---|
| **Thesis Generation & Critique** | `/api/theses`, `/api/theses/stream`, `/api/theses/[id]`, `/api/theses/[id]/refine`, `/api/theses/[id]/export`, `/api/theses/[id]/exit-comps`, `/api/theses/[id]/ingest-doc`, `/api/theses/compare`, `/api/assassinate`, `/api/thesis/critique` |
| **Fund DNA, Rubrics & Discovery** | `/api/fund-dna`, `/api/rubrics`, `/api/discover`, `/api/scout`, `/api/sources`, `/api/sources/harvest`, `/api/companies/profiles`, `/api/companies/profiles/deep-dive`, `/api/portfolio-overlap` |
| **Catalysts, Backtest & Handoff** | `/api/thesis-tracker`, `/api/monitoring/evolution`, `/api/backtest`, `/api/info-value`, `/api/handoff/promote`, `/api/handoff/feedback` |
| **Platform, Control Plane & Auth** | `/api/health`, `/api/providers`, `/api/control-plane/runs`, `/api/memory`, `/api/evidence`, `/api/evidence-graph`, `/api/assistant`, `/api/auth/{register,login,logout,me}`, `/api/org`, `/api/integrations` |

---

## Verification & Benchmarks
```bash
npm install
npm run db:migrate      # Applies Neon PostgreSQL migrations (with cold-start skip)
npx tsc --noEmit        # Strict TypeScript check (0 errors)
npm test                # 72/72 PASS (flagship, RBAC, isolation, math & confidentiality gates)
npm run eval:flagship   # Flagship research quality & Toys benchmark verification
npm run eval:ascension  # 16/16 unseen adversarial evaluation suite
npm run build           # Production Next.js 15 build
```

## Documentation Index
- [`docs/architecture.html`](docs/architecture.html) & [`docs/architecture.png`](docs/architecture.png) — Interactive & Retina system architecture blueprint
- [`docs/program/PRODUCT_STANDARDS.md`](docs/program/PRODUCT_STANDARDS.md), [`docs/program/RESEARCH_STANDARDS.md`](docs/program/RESEARCH_STANDARDS.md), [`docs/program/EVALUATION_REPORT.md`](docs/program/EVALUATION_REPORT.md)
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md), [`docs/SECURITY.md`](docs/SECURITY.md)
