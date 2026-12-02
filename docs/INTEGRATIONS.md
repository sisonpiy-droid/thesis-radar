# ThesisRadar — Integrations & External Credentials Matrix

**Date:** 2026-12-02

## Active Built-In Integrations (Verified Live Without Paid Keys)
- **Outbound Signed Webhooks (`/api/webhook`):** HMAC-SHA256 signed payloads with strict SSRF protection and dry-run preview (Slack / CRM / PagerDuty / Linear formats).
- **BYOK LLM Providers (`/api/test-model` & `modelGateway.ts`):** OpenAI, Google Gemini, Anthropic, and built-in deterministic local engine.
- **Scheduled Monitoring (`vercel.json`):** 6-hour cron trigger wired to `/api/monitor/tick`.
- **Structured Data Import/Export:** CSV, JSON, printable HTML, and Markdown exports (formula-injection & XSS hardened).
- **Cross-Product Handoff Bridge:** Live `ascension-handoff-1.0` packet contract connecting ThesisRadar and MeridianVC.

## Required External Credentials for Full Enterprise Production
- `DATABASE_URL`: PostgreSQL 15+ URL for durable multi-region persistence.
- `AUTH_SECRET`: >=32-byte random secret for HMAC session signing.
- `GITHUB_TOKEN` (recommended): Increases GitHub API search limit from 10–60 req/hr to 5,000 req/hr.
- Licensed data connectors (Product Hunt GraphQL token, Crunchbase, PitchBook, Affinity API): contracts documented; live calls blocked pending licensed keys.
