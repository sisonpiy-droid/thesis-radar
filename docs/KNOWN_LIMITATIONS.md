# ThesisRadar — Known Limitations & Honest Gaps

**Date:** 2026-12-02

## Current Technical & Operational Limitations
- Unauthenticated GitHub Search API rate-limits aggressively; when HTTP 403/429 occurs, ThesisRadar records source status=`rate_limited` transparently without fabricating live metrics.
- Without `DATABASE_URL`, Vercel serverless storage uses `/tmp/ascension-data/` (ephemeral on cold start).
- Private startup metrics (revenue, NRR, cap table) are NEVER invented; they remain explicitly tagged `unknown` until verified in diligence.

## External Credentials / Dependencies Still Required for Full Enterprise Integration
- `DATABASE_URL`: PostgreSQL 15+ URL for durable multi-region persistence.
- `AUTH_SECRET`: >=32-byte random secret for HMAC session signing.
- `GITHUB_TOKEN` (recommended): Increases GitHub API search limit from 10–60 req/hr to 5,000 req/hr.
- Licensed data connectors (Product Hunt GraphQL token, Crunchbase, PitchBook, Affinity API): contracts documented; live calls blocked pending licensed keys.
