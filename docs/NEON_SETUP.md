# ThesisRadar — Neon Serverless PostgreSQL Setup & Migration Guide (Ascension V4)

**Date:** 2026-12-03  
**Section 42 Status:** **Implemented and locally verified** (DDL + SQLite parity + fail-closed guard) / **Implemented but awaiting external credentials** (live Neon cloud execution).

ThesisRadar ships with a production-compatible **48-table normalized PostgreSQL schema** (`db/migrations/0002_ascension_v3_normalized.sql` + `db/migrations/0003_ascension_v4_intelligence.sql`) and runs automatically against normalized local SQLite (`node:sqlite`) during offline dev/test runs.

---

## 1. Creating the Neon Database

1. Sign in to [Neon Console](https://console.neon.tech) and create a **PostgreSQL 16+** project in the region closest to your Vercel deployment (e.g., `ap-south-1` Singapore/Mumbai for India funds or `us-east-1`).
2. Create a dedicated isolated database (`thesis_radar_prod`) with a least-privilege non-superuser application role (separate from MeridianVC's database for strict cross-product isolation).
3. Enable **Connection Pooling** in Neon and copy both URLs:
   - **Pooled URL (`-pooler` hostname)** → runtime `DATABASE_URL` in Vercel / worker host.
   - **Direct URL (non-pooler hostname)** → DDL migration execution (`npm run db:migrate`).

---

## 2. Environment Variables & Pooling

```bash
# Pooled Neon connection string (SSL required)
DATABASE_URL="postgresql://<role>:***@<endpoint>-pooler.<region>.aws.neon.tech/thesis_radar_prod?sslmode=require"

# Pool ceiling per runtime instance (<= 8 for serverless, <= 15 for persistent worker)
PG_POOL_MAX=8

# MANDATORY IN PRODUCTION: fails closed with DATABASE_NOT_CONFIGURED if DATABASE_URL is missing
ASCENSION_STRICT_DB=1

# Mandatory cryptographic secrets (generate via: openssl rand -hex 32)
AUTH_SECRET="<64-char-hex>"
ASCENSION_ENCRYPTION_KEY="<64-char-hex>"
CRON_SECRET="<64-char-hex>"
WORKER_SECRET="<64-char-hex>"
```

How `src/lib/platform/db.ts` handles Neon:
- Detects `.neon.tech` or `sslmode=require` and enforces `ssl: { rejectUnauthorized: true }`.
- Configures `pg.Pool` with `max: Number(process.env.PG_POOL_MAX || 8)`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`.
- Refuses silent fallback to ephemeral SQLite whenever `ASCENSION_STRICT_DB=1`.

---

## 3. Running Production Migrations

Execute against the **direct (non-pooler)** Neon URL before serving traffic:

```bash
cd C:/Users/sison/Desktop/coding/thesis-radar
DATABASE_URL="<direct-neon-url>" npm run db:migrate
```

`scripts/migrate.mjs` applies migrations in sorted order:
1. `0002_ascension_v3_normalized.sql` — 20 operational tables (`organisations`, `users`, `memberships`, `sessions`, `agent_runs`, `agent_run_steps`, `entities`, `entity_edges`, `memory_items`, `evidence_ledger`, `outcomes`, `monitors`, `monitor_snapshots`, `notifications`, `integrations`, `webhook_deliveries`, `audit_logs`, `domain_records`, `gateway_metrics`, `ascension_schema_migrations`).
2. `0003_ascension_v4_intelligence.sql` — 28 institutional VC tables (`funds`, `fund_mandates`, `rubrics`, `rubric_versions`, `research_projects`, `sources`, `evidence_graph_nodes`, `evidence_graph_edges`, `revision_proposals`, `company_profiles`, `financial_observations`, `financial_models`, `startup_rankings`, `investment_hypotheses`, `documents`, `document_versions`, `diligence_requests`, `founder_portal_invites`, `founder_submissions`, `investment_memos`, `committee_reviews`, `ic_votes`, `investment_decisions`, `portfolio_companies`, `portfolio_metrics`, `portfolio_interventions`, `thesis_monitoring_events`, `provider_configurations`).

Verify recorded migrations:
```sql
SELECT version, applied_at FROM ascension_schema_migrations ORDER BY version ASC;
```

---

## 4. Security, Backups & Post-Connect Verification

- **Encryption:** Neon TLS 1.3 + AES-256 at rest; application-layer integration secrets additionally encrypted via `AES-256-GCM` (`src/lib/platform/crypto.ts`).
- **Backups:** Enable Neon PITR (>= 7 days) + isolated branch before schema migrations + encrypted nightly `pg_dump --format=custom`.
- **Live PostgreSQL Checks Remaining Once Neon Is Connected:**
  1. Confirm `GET /api/health` returns `databaseStatus.engine === "postgresql"` and `durableProduction === true`.
  2. Confirm two newly registered orgs have 0 leaked rows across `/api/theses`, `/api/fund-dna`, `/api/companies/profiles`, and `/api/evidence-graph`.
  3. Benchmark concurrent worker lease acquisition (`scripts/worker.mjs` + `/api/worker/tick`) and `EXPLAIN ANALYZE` on high-row index lookups.
