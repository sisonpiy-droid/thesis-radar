# External API & Database Integration Requirements

This document strictly distinguishes **currently live/implemented capabilities** from **external integrations prepared in code and awaiting credentials**.

## 1. Live & Provisioned Now
| Capability | Status | Configuration |
|---|---|---|
| **Neon PostgreSQL (`thesis-radar-db`)** | LIVE (Vercel Production) | `DATABASE_URL` / `POSTGRES_URL` provisioned via Vercel Marketplace; auto-migrates `0002_ascension_v3_normalized.sql` + `0003_ascension_v4_intelligence.sql` with fast version-skip check |
| **Session Auth & HMAC Signing** | LIVE (Vercel Production) | `AUTH_SECRET` configured in Vercel Production |
| **Public Unauthenticated Research Adapters** | LIVE (No Key Required) | SEC EDGAR EFTS, OpenAlex, CrossRef, public RSS feeds, SSRF-guarded company website metadata, GitHub & Hacker News (strictly restricted to software/tech verticals) |
| **Deterministic Financial, Scoring & Export Engines** | LIVE (Zero External Dependency) | TypeScript TAM/SAM/SOM, Unit Economics, 6-Outcome MOIC, Mulberry32 Monte Carlo, Rubric Studio, DOCX / XLSX / PPTX / PDF / Markdown exporters |

## 2. Prepared Integrations Awaiting Credentials (Honest `unconnected` Disclosure When Absent)
| Provider | Env Variable(s) | Purpose | Fallback Behavior Without Key |
|---|---|---|---|
| **OpenRouter (Google-Only Gateway)** | `OPENROUTER_API_KEY` | Live `google/gemini-3.5-flash-lite` (fast extract), `google/gemini-3.7-flash` (synthesis), `google/gemini-3.1-pro-preview` (deep reasoning/red-team), strictly pinned to `["google-vertex", "google-ai-studio"]`, `allow_fallbacks: false` | Deterministic local synthesis, extraction & financial models run transparently with `gatewayMode: local` badge |
| **Tavily Web Search** | `TAVILY_API_KEY` | Broad web research, market sizing triangulation, Indian/global startup discovery | Uses open public adapters + user-provided URLs/seed notes; never fabricates results |
| **Exa Neural Search** | `EXA_API_KEY` | Semantic discovery of stealth/emerging startups and niche vertical reports | Reports `unconnected`; skipped cleanly |
| **Firecrawl / Browserless** | `FIRECRAWL_API_KEY` | Deep JS-rendered company site/pricing extraction | Falls back to SSRF-guarded direct HTTP metadata fetch |
| **Harmonic / Tracxn / PitchBook / Dealroom / Crunchbase** | `HARMONIC_API_KEY`, `TRACXN_API_KEY`, `PITCHBOOK_API_KEY`, `DEALROOM_API_KEY`, `CRUNCHBASE_API_KEY` | Private funding rounds, founder departure signals, audited private financials | Explicitly marked `licensed_api · unconnected` in Provider Center & Source Probe; zero simulated data |
| **Slack / Affinity / Airtable Webhooks** | Configured per workspace via Integrations UI | Deal alerts & weekly digests | SSRF-guarded dry-run preview available; external delivery requires valid webhook URL |
