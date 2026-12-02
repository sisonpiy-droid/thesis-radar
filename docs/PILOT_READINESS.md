# ThesisRadar — Enterprise Pilot Readiness Checklist

**Date:** 2026-12-02

## Pilot-Ready Today (Verified)
- [x] Multi-tenant organisation onboarding, password auth, RBAC, and restricted room ACLs.
- [x] End-to-end core domain workflows with deterministic math and zero fabricated fallbacks.
- [x] Durable Agent Control Plane (pause, resume, cancel, approve, reject, DLQ retry, idempotency).
- [x] 4-layer Organisational Memory with hybrid semantic + keyword retrieval and immutable provenance.
- [x] Evidence Inspector detecting stale (>90d), circular, duplicate, contradictory, and unsupported claims.
- [x] Scheduled monitoring contract (`/api/monitor/tick` + `vercel.json`) and Loop E outcome ledger.
- [x] Automated tests (20/20 PASS (test/thesisradar.test.mjs + test/ascension-platform.test.mjs)), ablations (24/24 (100%) — Arm 1 Keyword P@5 20% -> Arm 2 Velocity 40% -> Arm 3 ThesisRadar 7-Node 100% (100% Hype & Anti-Thesis rejection)), and unseen evals (16/16 (100%) | Avg case latency: 36.39ms).

## Required Before Multi-User Production Pilot Launch
- `DATABASE_URL`: PostgreSQL 15+ URL for durable multi-region persistence.
- `AUTH_SECRET`: >=32-byte random secret for HMAC session signing.
- `GITHUB_TOKEN` (recommended): Increases GitHub API search limit from 10–60 req/hr to 5,000 req/hr.
- Licensed data connectors (Product Hunt GraphQL token, Crunchbase, PitchBook, Affinity API): contracts documented; live calls blocked pending licensed keys.
