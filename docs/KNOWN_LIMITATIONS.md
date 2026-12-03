# ThesisRadar — Known Limitations & Honest Gaps (Ascension V4)

**Date:** 2026-12-03  
**Policy:** Every technical constraint, unconnected dependency, and non-verified production condition is disclosed explicitly below using Section 42 classifications.

---

## 1. External Credential Dependencies (**Implemented but awaiting external credentials**)

- **Managed Cloud PostgreSQL (`DATABASE_URL`):** Local development and automated tests verify all 48 normalized tables against `node:sqlite`. Live Neon PostgreSQL concurrency (`PG_POOL_MAX`, concurrent worker lease contention, and large-table `EXPLAIN ANALYZE` plans) must be verified once `DATABASE_URL` is provisioned (see `docs/NEON_SETUP.md`).
- **Live LLM Synthesis (`OPENROUTER_API_KEY`):** Google-only OpenRouter pinning (`google/*` on `google-vertex` / `google-ai-studio`) is enforced in `src/lib/platform/openrouter.ts`, but live model synthesis remains blocked until a valid active `OPENROUTER_API_KEY` is supplied. Without it, ThesisRadar runs deterministically with `tokensInput: null, costUsd: null`.
- **Deep Web & Commercial VC APIs (`TAVILY_API_KEY`, `EXA_API_KEY`, `FIRECRAWL_API_KEY`, `HARMONIC_API_KEY`, `TRACXN_API_TOKEN`, `PITCHBOOK_API_KEY`, `DEALROOM_API_KEY`):** Public open endpoints (OpenAlex, CrossRef, SEC EDGAR, RSS, SSRF-guarded direct HTML) work immediately; broader consumer/marketplace web coverage and private funding databases require customer API credentials (see `docs/CREDENTIALS_REQUIRED.md`).

---

## 2. Structural & Epistemic Limitations (By Design)

- **Private Startup Metrics Remain Unknown Until Verified:** Audited net revenue, cohort repeat rates, gross margin by channel, and cap-table terms of private companies are never fabricated. When unretrieved, they stay explicitly `unknown` (`UNK`) and widen uncertainty bands.
- **No Unauthorised Scraping of Gated/Paywalled Portals:** DocSend, paywalled industry reports, LinkedIn, and private MCA21 paid downloads are never scraped or bypassed (`officialApiAvailable: false`); users ingest authorised PDF/XLSX/CSV files directly.
- **Unauthenticated Public Rate Limits:** Unauthenticated GitHub Search API (routed strictly for tech/software verticals) caps at ~10 req/min; supplying `GITHUB_TOKEN` raises this to 5,000 req/hr. Rate-limit responses are logged honestly (`status: 'degraded'`) with zero fabricated results.
- **Historical Backtest Survivorship Bias:** Backtesting accuracy (`src/lib/radar/backtestEngine.ts`) depends on the completeness of user-supplied historical cohorts (including failed/passed deals). When failed/stalled coverage is low, the engine explicitly raises `survivorshipBiasRisk: 'high'`.
- **Serverless Cold-Start Durability Without `DATABASE_URL`:** Running on Vercel without `DATABASE_URL` falls back to ephemeral local SQLite unless `ASCENSION_STRICT_DB=1` is set (which intentionally fails closed in production).
