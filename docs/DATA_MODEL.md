# ThesisRadar — Data Model & Normalized Relational Schema (Ascension V4)

**Date:** 2026-12-03  
**Active Migrations:** `db/migrations/0002_ascension_v3_normalized.sql` (20 tables) + `db/migrations/0003_ascension_v4_intelligence.sql` (28 tables) = **48 normalized tables** (legacy `0001_ascension_core.sql` retained for history).  
**Runner:** `npm run db:migrate` (`scripts/migrate.mjs`)  
**Section 42 Status:** **Implemented and locally verified** (normalized local `node:sqlite` + fail-closed `ASCENSION_STRICT_DB=1`) / **Implemented but awaiting external credentials** (Neon PostgreSQL `DATABASE_URL`).

## 1. Operational Core Tables (`0002_ascension_v3_normalized.sql` — 20 Tables)
- **Auth & Governance:** `ascension_schema_migrations`, `organisations`, `users`, `memberships` (role + `restricted_room_ids_json`), `sessions` (SHA-256 token hash + CSRF), `audit_logs`.
- **Control Plane & Workers:** `agent_runs` (`org_id + idempotency_key` unique index, `lease_owner`, `lease_expires_at`, `checkpoint_step_index`), `agent_run_steps`.
- **Memory, Entities & Evidence:** `entities`, `entity_edges`, `memory_items` (4 layers + `superseded_by`), `evidence_ledger`, `outcomes`.
- **Monitoring & Integrations:** `monitors`, `monitor_snapshots`, `notifications`, `integrations` (AES-256-GCM encrypted secrets), `webhook_deliveries`, `domain_records`, `gateway_metrics`.

## 2. Institutional VC Intelligence Tables (`0003_ascension_v4_intelligence.sql` — 28 Tables)
- **Fund DNA & Rubrics:** `funds`, `fund_mandates` (`draft | active | archived`, `confirmed_by`, `confirmed_at`, 23-parameter `dna_json`), `rubrics`, `rubric_versions`.
- **Research & 9-Tier Evidence Graph:** `research_projects`, `sources` (`syndication_group_id`, `content_hash`), `evidence_graph_nodes` (`epistemic_class`, `extraction_accuracy`, `verification_status`, `version`, `superseded_by`), `evidence_graph_edges`, `revision_proposals`, `thesis_monitoring_events`.
- **Discovery 2.0 & Financial Modeling:** `company_profiles` (`canonical_key`, `watchlist_status`, `reconsideration_triggers_json`, `known_unknowns_json`), `financial_observations`, `financial_models`, `startup_rankings`, `investment_hypotheses`.
- **Shared Institutional Diligence & Portfolio Schema:** `documents`, `document_versions`, `diligence_requests`, `founder_portal_invites`, `founder_submissions`, `investment_memos`, `committee_reviews`, `ic_votes`, `investment_decisions`, `portfolio_companies`, `portfolio_metrics`, `portfolio_interventions`, `provider_configurations`.

## 3. Dual-Mode Persistence Behavior (`src/lib/platform/db.ts`)
- **`DATABASE_URL` set:** Connects via `pg.Pool` with TLS SSL enforcement (`rejectUnauthorized: true` on `.neon.tech` / `sslmode=require`) and configurable `PG_POOL_MAX` (default 8).
- **`DATABASE_URL` unset:** Uses normalized local `node:sqlite` mirroring all 48 tables (never a single-row JSONB blob). Setting `ASCENSION_STRICT_DB=1` without `DATABASE_URL` fails closed (`DATABASE_NOT_CONFIGURED`).
