# ThesisRadar — Credentials & External Services Required (Project Ascension V4)

**Date:** 2026-12-03  
No API keys or database credentials are hardcoded or committed anywhere in `thesis-radar`. ThesisRadar operates deterministically offline on normalized local SQLite (`node:sqlite`) and lawful public registries today; supplying the credentials below activates live Neon PostgreSQL durability, live Google-only OpenRouter synthesis, live deep web research, and optional licensed VC integrations without code changes.

---

## 1. Essential Credentials (Required for Production & Live Autonomous Research)

| Provider | Environment Variable(s) | Required Permission / Scope | Dependent Features | Verification Method |
|---|---|---|---|---|
| **Neon Serverless PostgreSQL** | `DATABASE_URL`, `ASCENSION_STRICT_DB=1`, `PG_POOL_MAX=8` | Read/Write DDL + DML on dedicated Neon DB with SSL | Durable multi-tenant storage across all 48 normalized tables, persistent worker checkpoints, audit logs | Run `npm run db:migrate`; verify `GET /api/health` returns `engine: "postgresql"` & `durableProduction: true`. |
| **Platform Auth & Crypto** | `AUTH_SECRET`, `ASCENSION_ENCRYPTION_KEY`, `CRON_SECRET`, `WORKER_SECRET` | Random >= 32-byte hex strings (`openssl rand -hex 32`) | Signed HttpOnly session cookies, AES-256-GCM integration vault, authenticated cron/worker ticks | Verify `GET /api/auth/me` reports `authSecretConfigured: true` & `encryptionKeyConfigured: true`. |
| **OpenRouter (Google-Only Default)** | `OPENROUTER_API_KEY` | Active OpenRouter key for `google/*` models (`google/gemini-3.7-flash`, `google/gemini-3.1-pro-preview`) pinned to `google-vertex` / `google-ai-studio` | Live AI thesis narrative synthesis, adversarial counterargument augmentation, contextual IC Prep assistant | Call `POST /api/providers` (`{ "providerKey": "openrouter" }`) or click **Test Connection** in Provider Center → `status: "connected_verified"`. |
| **Tavily Web Research API** | `TAVILY_API_KEY` | Web search & snippet extraction tier | Live multi-source consumer/B2B sector research, marketplace/pricing/review discovery, adversarial counter-evidence search | Call `POST /api/providers` (`{ "providerKey": "tavily_search" }`) + `npm run test:live`. |

---

## 2. Optional Credentials (Enhanced Research, Licensed Registries & VC Stack)

| Provider | Environment Variable(s) | Required Scope | Dependent Features | Fallback When Unconnected |
|---|---|---|---|---|
| **Exa Neural Search** | `EXA_API_KEY` | Neural search & contents API | Semantic startup discovery, academic & industry report discovery | Tavily + public OpenAlex/CrossRef/SEC EDGAR/RSS adapters. |
| **Firecrawl** | `FIRECRAWL_API_KEY` | Permitted public URL markdown extraction | Clean catalogue & pricing-page text extraction | SSRF-guarded direct HTTP HTML parser. |
| **Browserless** | `BROWSERLESS_URL`, `BROWSERLESS_TOKEN` | Headless Chromium render for permitted public JS pages (no CAPTCHA/paywall bypass) | JS-heavy retail/product catalog extraction | Honest `degraded` / `js_render_required` status disclosure. |
| **GitHub API** | `GITHUB_TOKEN` | Public read-only PAT (5,000 req/hr) | Tech/developer/AI startup velocity (routed ONLY for software/tech verticals) | Unauthenticated 10 req/min tier. |
| **Harmonic** | `HARMONIC_API_KEY` | Enterprise startup & founder graph API | Stealth founder departures, incorporation & hiring signals | Public discovery + CSV/JSON import. |
| **Tracxn** | `TRACXN_API_TOKEN` | Licensed API v2.2 read token | India/global micro-sector feeds & funding histories | Public discovery + Tracxn CSV/XLSX upload. |
| **PitchBook** | `PITCHBOOK_API_KEY` | Enterprise API / Data Feed license | Private comps, exits, financing histories | Authorised PitchBook XLSX/CSV upload. |
| **Dealroom** | `DEALROOM_API_KEY` | REST API read key | European startup taxonomy & rounds | Structured CSV/JSON import. |
| **Affinity / Attio / HubSpot** | `AFFINITY_API_KEY`, `ATTIO_API_KEY`, `HUBSPOT_ACCESS_TOKEN` | Lists/Companies/Deals API | Pipeline sync & warm-intro tracking | Formula-hardened CSV/JSON export & import. |
| **Google Drive / Box / Carta / Resend** | `GOOGLE_OAUTH_CLIENT_ID`+`SECRET`, `BOX_CLIENT_ID`+`SECRET`, `CARTA_CLIENT_ID`+`SECRET`, `RESEND_API_KEY` | Read-only scoped folders / Partner OAuth / Email send | Direct folder ingestion, cap-table sync, drift notifications | Native binary upload + copyable signed packets. |
| **Alternative AI Providers** | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` | Model API access | Optional tenant-selected alternative LLM adapters | Google-only OpenRouter default + deterministic local fallback. |
| **Cross-Product Handoff** | `MERIDIAN_VC_URL`, `ASCENSION_HANDOFF_SECRET` | Shared HMAC signing secret between ThesisRadar and MeridianVC | Signed bidirectional Ascension Handoff 1.0 sync & IC feedback loop | Direct JSON packet export/import. |

> **Honest Note on DocSend:** DocSend has no general scraping API (`officialApiAvailable: false`); ThesisRadar never bypasses gated viewer links and expects authorised document uploads.
