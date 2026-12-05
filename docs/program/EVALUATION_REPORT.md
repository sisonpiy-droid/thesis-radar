# Evaluation & Benchmark Report (Living Document)

## 1. Before-Upgrade Measured Baseline (2026-12-05)

### Automated Suites
- `npm test`: **64 / 64 PASS** (7,143 ms)
- `npm run eval:ascension`: **16 / 16 PASS** (avg latency 31.55 ms)

### Multi-Industry Pipeline Baseline (`quick_scan`, deterministic local mode)
| Industry | Geography | Archetype | Total Time | Evidence | Companies | Red-Team Qs | Verdict | Exit Comps |
|---|---|---|---:|---:|---:|---:|---|---:|
| Toys Reference Case (Benchmark) | India | `consumer_repeat_cpg` | static ref | 26 | 32 | 24 | pre-v4 (no assassination/VOI) | 4 |
| Indian Preventive Pet Nutrition | India | `consumer_repeat_cpg` | 1,836 ms | 25 | 0 | 24 | `monitor_only` | 1 |
| Vertical AI for Healthcare RCM | US | `b2b_saas` | 12,806 ms | 25 | 0 | 24 | `monitor_only` | 1 |
| US Industrial Robotics Retrofit | US | `deep_tech_hardware` | 13,561 ms | 25 | 0 | 24 | `monitor_only` | 1 |

### UI/UX Visual Baseline (`https://thesis-radar-sand.vercel.app`, `1440×900`)
- Horizontal overflow: `false`, HTTP 4xx/5xx errors: `0`
- Slop Audit Score: **4 / 10** (centered marketing hero, marketing explainer box above workspace, washed-out CTA, AI sparkle icon on Assistant)
- Interactive Data Visualizations inside Thesis Reader: **0 / 6** (table/text heavy; no Opportunity×Confidence scatter, no interactive funnel, no MOIC heatmap, no market-sizing bridge, no value-chain margin map, no interactive Devil's Advocate scorecard)

## 2. After-Upgrade Measured Results (2026-12-05 — Verified Post-Integration & Live Production)

### Automated Verification Suites
- `npx tsc --noEmit`: **0 errors**
- `npm test`: **72 / 72 PASS** (64 pre-existing + 8 new flagship suites in `test/thesis-radar-flagship.test.mjs`, 6.66s)
- `npm run eval:ascension`: **16 / 16 PASS (100%)**
- `npm run eval:flagship` (`eval/run-flagship-eval.mjs`): **9 / 9 PASS (100%)** (`767.7 ms` total; real JSON saved to `src/data/flagship-eval-results.json`)
- `npm run build`: **PASS** (`Compiled successfully in 29.7s`, 43/43 routes, 0 lint/type warnings)

### Multi-Industry Before vs. After Benchmark (`quick_scan`, deterministic local mode)
| Industry | Before Time | After Time (Local) | Speedup | Value-Chain Layers | Non-Obvious Insights | Devil's Advocate Qs | VOI Qs | Mandate Fit | Verdict |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Toys Reference Case (Benchmark) | static | static (V5 enriched) | — | **5** (was 0) | **4** (was 0) | **7** (was 0) | **10** (was 0) | **94 / 100** | `investable_conditional` |
| Indian Preventive Pet Nutrition (India, INR) | 1,836 ms | **96.3 ms** (TTFI 4ms) | **19.1×** | **5** | **4** | **7** | **12** | **83 / 100** | `monitor_only` |
| Vertical AI for Healthcare RCM (US, USD) | 12,806 ms | **120.1 ms** (TTFI 4ms) | **106.6×** | **5** | **4** | **7** | **13** | **90 / 100** | `monitor_only` |
| US Industrial Robotics Retrofit (US, USD) | 13,561 ms | **63.0 ms** (TTFI 2ms) | **215.2×** | **5** | **4** | **7** | **13** | **79 / 100** | `not_investable` |

*(Note: Warm public-adapter live stream over Vercel + Neon Singapore for `Indian Preventive Pet Nutrition` completed all 16 NDJSON events in `17.5s` server telemetry / `32.3s` end-to-end vs previous `61.3s` ceiling!)*

### Dual-Mandate Divergence Proof (Exact Same Industry: Indian Preventive Pet Nutrition)
- **Mandate A — India First-Cheque Consumer Brand VC (INR ₹3–8 cr, Pre-Seed/Seed, India):**
  - `overallFitScore: 92/100`, `alignmentVerdict: strong_mandate_fit`, `recommendedAction: lead_deep_diligence`, `investabilityVerdict: monitor_only` (honestly gated on missing primary data, never fabricated).
- **Mandate B — US Growth Enterprise SaaS Fund (USD $15–35M, Series B/Growth, US/Europe, excluding Consumer CPG):**
  - `overallFitScore: 13/100`, `alignmentVerdict: outside_mandate`, `excludedByMandate: true`, `recommendedAction: pass_outside_mandate`, `investabilityVerdict: not_investable`.
- **Measured Quantitative Divergence:** **`+79 points`** (`>= 50` pt gate passed).

### Live UI/UX & Visualization Visual Audit (`https://thesis-radar-sand.vercel.app`)
- Desktop (`1440×900`) & Mobile (`390×844`): **`overflowX: false`**, **`0` HTTP 4xx/5xx errors**, **`0` runtime/console exceptions**.
- Slop Audit Score: **`4 / 10 → 0.5 / 10`** (Institutional VC Terminal desk, Newsreader serif editorial hierarchy, Archival Gallery White, zero `Sparkles` icons, crisp tabular numbers, real Neon PostgreSQL / Adapters / Gateway status strip).
- Interactive Data Visualizations Verified Visually via Screenshots: **6 / 6** (`MarketSizingBridgeChart`, `MoicSensitivityHeatmap`, `ScreeningFunnelVisualizer`, `OpportunityConfidenceQuadrantChart`, `ValueChainMarginMap`, `DevilsAdvocateScorecard` + `MandateAlignmentRadarBar`).
- Live Production APIs Verified: `GET /api/health` (`200`, `661ms`, `postgresql`, `openrouter_google_only`, `directGoogleApiDisabled: true`), `GET /api/theses/ref_indian_kids_toys_2026_12_02` (`200`, 32 companies, 5 VC layers, 7 DA Qs, 10 VOI Qs, Fit 94), `GET /export?format=summary` (`200`, 17,544 chars), `POST /refine` (`200`), `POST /api/theses/stream` (`200`, 16 NDJSON events) + `DELETE` cleanup (`200`).
