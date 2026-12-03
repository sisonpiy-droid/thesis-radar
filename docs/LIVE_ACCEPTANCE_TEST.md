# ThesisRadar — Live Acceptance Test Protocol (Project Ascension V4)

**Date:** 2026-12-03  
**Harness:** `test/live-acceptance-test.mjs` (`npm run test:live`)  
**Section 42 Status:** **Implemented but awaiting external credentials** (`DATABASE_URL`, valid `OPENROUTER_API_KEY`, `TAVILY_API_KEY`). Until these live runs execute against real credentials, live cloud durability and paid-API autonomous web research remain explicitly classified as awaiting external credentials.

---

## 1. Prerequisites

Export the essential credentials locally or in staging (NEVER commit `.env.local`):

```bash
export DATABASE_URL="postgresql://<user>:***@<neon-host>/thesis_radar_prod?sslmode=require"
export ASCENSION_STRICT_DB=1
export AUTH_SECRET="$(openssl rand -hex 32)"
export ASCENSION_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export OPENROUTER_API_KEY="<valid-openrouter-key>"
export TAVILY_API_KEY="<valid-tavily-key>"
```

---

## 2. Step 1 — Neon Migration & Provider Handshake Verification

```bash
cd C:/Users/sison/Desktop/coding/thesis-radar
npm run db:migrate
```

Verify live endpoints:
- `GET /api/health` → `databaseStatus.engine === "postgresql"`, `durableProduction === true`, `openRouterConfigured === true`.
- `POST /api/providers` with `{"providerKey": "openrouter"}` → `status === "connected_verified"`.
- `POST /api/providers` with `{"providerKey": "tavily_search"}` → `ok === true`.

---

## 3. Step 2 — Unseen Industry Live Autonomous Research Acceptance Test (Section 36)

Select an unfamiliar non-toy industry at test time (e.g., `"India Specialty Diagnostics & Preventive Pathology"` or `"India Modular Cold-Chain Logistics"`):

```bash
cd C:/Users/sison/Desktop/coding/thesis-radar
LIVE_ACCEPTANCE=1 LIVE_TEST_INDUSTRY="India Specialty Diagnostics & Preventive Pathology" \
  npm run test:live
```

### Mandatory Programmatic Pass Criteria
1. **Zero supplied startup list** (`seedCompaniesJson` and `seedCompaniesCsv` omitted).
2. **Zero prewritten thesis & zero hardcoded market sizes** (unretrieved factual inputs stay explicitly `unknown`).
3. **Vertical-appropriate multi-source discovery** across non-GitHub/non-HN sources (Tavily + OpenAlex/CrossRef/public filings/web), with press-release syndication deduplication verified.
4. **Zero fabricated citations** (every retrieved URL originates from an actual live HTTP response).
5. **5-axis evidence-backed scoring** with zero GitHub-star/keyword shortcuts and stealth protection.
6. **Adversarial Thesis Assassination loop** produces grounded counterarguments, downside stress math, and falsification conditions.
7. **Single-source binary exports** (`.pdf`, `.docx`, `.pptx`, `.xlsx`, `.csv`) validate cleanly from the live generated thesis.

---

## 4. Step 3 — End-to-End Interactive UI Walkthrough (Section 41)

1. Open ThesisRadar → Register/Sign in to a fresh private workspace → Confirm genuinely empty workspace (`0` org theses, `0` fake startups) and isolated read-only **Indian Kids' Toys — Reference Investment Thesis, 2 December 2026** card.
2. Open **Intelligence → Fund DNA (23-Param)** → Configure mandate, upload a mandate PDF/TXT, verify draft confirmation gate (`autoApplied: false`), confirm activation, and test the non-mutating Visual Ranking Sandbox.
3. Open **Research → New Thesis** → Enter a brand-new industry, select **IC Grade**, preview the Dynamic Research Plan (`/api/research/plan`), leave optional market inputs blank (confirming zero fabrication), and execute.
4. Monitor real backend steps in **Research → Live Research** (`/api/control-plane/runs` & `/api/evidence-graph`).
5. Inspect the generated thesis across all 3 reading modes (**Partner Brief**, **Full Research Thesis**, **Analyst Evidence Workspace** with 9-tier Evidence Graph Side Panel), execute **Thesis Assassination** & **Information Value**, log a **Thesis Evolution** signal & review the queued `RevisionProposal`, drill questions with the **Interactive IC Prep Assistant**, and download `.pdf` / `.xlsx`.
6. Open **Opportunities → Company Profiles** → Inspect 5-axis scores, compare companies side-by-side (confirming explicit `U (Unknown)` display), record a team override, and manage Reconsideration Watchlist triggers.
7. Open **Administration → Providers Center** → Verify honest unconnected vs public statuses and execute live **Test Connection** probes.
8. Promote a shortlisted company via **Tab 10 · Open in MeridianVC** (`Ascension Handoff 1.0`).
