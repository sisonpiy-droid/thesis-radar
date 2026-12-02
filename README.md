# ThesisRadar — Autonomous VC Sourcing & Stealth Discovery Engine

**ThesisRadar** is a production-grade autonomous venture capital deal-sourcing engine built with **Next.js 15 + TypeScript**. It ingests a fund's investment mandate, harvests live GitHub and website signals, scores startups across four institutional diligence axes, filters out keyword-stuffed hype traps and anti-thesis pitches via an explicit **Skeptic Guard Loop**, drafts signal-cited buzzword-free partner outreach, and exports print-ready Partner Digests, Affinity/Airtable CRM CSVs, and signed Slack Block Kit webhooks.

---

## Core Architecture (7-Node Agentic Loop)

See the interactive dark-themed SVG blueprint in [`docs/architecture.html`](docs/architecture.html).

1. **Node 1 · Thesis Deconstructor (`deconstructMandate`)** — Extracts structured positive thesis vectors, target stage/geography, and hard anti-thesis exclusion guards from the fund mandate.
2. **Node 2 · Multi-Channel Signal Harvester (`harvestLiveSignals`)** — Pulls real live GitHub REST API telemetry (stars, forks, open issues, primary language, `pushed_at`) and SSRF-hardened website HTML signals (title, meta description, enterprise/pricing/hiring/SOC2/HIPAA/API cues) with 4s timeouts and graceful offline/rate-limit fallback. Builds cited evidence records `S1..S5`.
3. **Node 3 · 4-Axis Momentum & Fit Scorer** — Evaluates **Founder Pedigree**, **Product Velocity** (GitHub commits/stars or non-OSS operational/hiring velocity for consumer & closed-source B2B), **Market Pull** (paid pilots, ARR/NRR, GMV, dark stores, gross margin), and **Thesis Alignment** → produces `thesisFitScore`, `momentumVelocityScore`, `compositeConvictionScore`, `timingWindow` (`PRE_CONSENSUS_STEALTH` / `INFLECTION_POINT` / `CROWDED_CONSENSUS`), and a 6-month `sparkline6m`.
4. **Node 4 · Anti-Thesis & Hype-Trap Skeptic Loop** — Independently detects **"Hype Without Distribution"** (viral waitlists/Twitter buzz with <2% conversion or zero enterprise retention), **"Thin Wrapper / Generic Chatbot"**, **"Crowded Consensus"**, and exact `mandate.antiThesisExclusions` hits (plus synonyms) → demotes false-positive hype out of Tier 1 and sets `reRankedBySkeptic = true`.
5. **Node 5 · Warm-Intro Path & Grounded Outreach Strategist** — Routes each startup to the highest-signal bridge (`OSS_COMMUNITY`, `ALUMNI_OPERATOR`, `ANGEL_COINVESTOR`, or `DIRECT_PARTNER_NOTE`) and drafts crisp Partner Cold Notes strictly citing `[S1..S4]` inline with programmatic zero-buzzword verification (`buzzwordCheckPassed = true`).
6. **Node 6 · Conviction Tier Ranker** — Buckets targets into `TIER_1_MEET_NOW`, `TIER_2_WATCHLIST`, or `FILTERED_ANTI_THESIS` while preserving partner CRM `pipelineStatuses`.
7. **Node 7 · Sourcing Deliverables & OpenTelemetry Telemetry** — Emits `weeklyDigestMarkdown`, XSS-escaped print-CSS `weeklyDigestHtml`, formula-safe `affinityCrmCsv`, `slackAlertMarkdown`, and 7 OpenTelemetry-style `TraceSpan` records.

---

## Reproducible 24-Case Benchmark & 3-Arm Ablation Study

Executed via `npm run eval` (full details in [`docs/EVALUATION_REPORT.md`](docs/EVALUATION_REPORT.md) and [`src/data/eval-results.json`](src/data/eval-results.json)):

| Evaluation Arm | Precision@5 | Hype Rejection % | Anti-Thesis Catch % | Citation Grounding % | Avg Latency / Target |
|---|---:|---:|---:|---:|---:|
| **Arm 1 · Keyword Match Baseline** | 20% | 0% | 0% | 0% | 0.05 ms |
| **Arm 2 · Single-Score Velocity Ranker** | 40% | 0% | 0% | 75% | 0.06 ms |
| **Arm 3 · ThesisRadar 7-Node Sourcing Loop** | **100%** | **100%** | **100%** | **100%** | **3.14 ms** |

- **24/24 verification cases passing (100%)** across `pre-consensus-gem`, `hype-trap`, `anti-thesis`, `live-harvest`, and `outreach-grounding`.

---

## Security & Dual-Mode LLM Design

- **SSRF & DNS Rebinding Protection (`src/lib/radar/security.ts`)**: All outbound website fetches and webhook dispatches block non-HTTP(S) schemes, embedded credentials, localhost/internal suffixes, RFC 1918 private networks, link-local / cloud metadata (`169.254.169.254`, `metadata.google.internal`), IPv6 loopback/ULA/IPv4-mapped addresses, and DNS responses resolving to private ranges.
- **HMAC-SHA256 Signed Webhooks**: Every Slack, Affinity, and Airtable webhook dispatch includes `X-ThesisRadar-Signature: sha256=<hex>` plus a safe Dry-Run validator.
- **XSS & Formula-Injection Safe Exports**: Printable HTML digests escape all candidate fields; Affinity CRM CSV neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- **Dual-Mode Execution (`src/lib/radar/llm.ts`)**: Works out-of-the-box with zero API keys via the deterministic Local Signal Engine, and optionally supports BYOK live inference (`gemini-2.5-flash`, `gpt-4o-mini`, `claude-3-5-haiku-latest`) with automatic fallback on timeout or upstream error.

---

## API Routes

| Method & Route | Description |
|---|---|
| `POST /api/discover` | Runs the full 7-node sourcing loop over a mandate & candidate batch (`DiscoveryRunResult`). |
| `POST /api/scout` | Live single-target scout: fetches real GitHub REST + website HTML signals and returns `{ candidate, dossier, harvest }`. |
| `POST /api/webhook` | SSRF-hardened Slack Block Kit / Affinity / Airtable webhook dispatcher + HMAC-signed dry-run validator. |
| `POST /api/test-model` | Tests Gemini, OpenAI, Anthropic, or Local Signal Engine connectivity. |
| `GET /api/health` | Service health & capability metadata. |

---

## Quickstart

```bash
npm install
npm test          # Runs 14 unit & API integration tests
npm run eval      # Executes 24-case 3-arm ablation benchmark -> src/data/eval-results.json
npm run dev       # Starts Next.js development server on http://localhost:3000
```
