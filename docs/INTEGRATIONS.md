# ThesisRadar — Integrations & Section 32 Provider Readiness Matrix (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/platform/providerConfig.ts`, `src/app/api/providers/route.ts`, `src/lib/radar/sourceRouterV4.ts`, `src/app/api/sources/route.ts`, `src/components/ProviderCenterV4View.tsx`, `src/components/SourceConnectionCenterView.tsx`  
**Honesty Invariant:** No provider is ever shown as connected unless verified; unconnected licensed registries disclose missing env vars and exact fallback behavior.

---

## 1. Provider Readiness Matrix (Section 42 Classifications)

| Category | Provider | Env Var(s) | Official API | Section 42 Status | Fallback Mode |
|---|---|---|---|---|---|
| **Database** | Neon Serverless PostgreSQL | `DATABASE_URL`, `ASCENSION_STRICT_DB=1` | Yes | **Implemented but awaiting external credentials** | Normalized local `node:sqlite` (dev/test only; fails closed in prod with `ASCENSION_STRICT_DB=1`) |
| **AI Gateway** | OpenRouter (Google-Only Pinned Default) | `OPENROUTER_API_KEY` | Yes | **Implemented but awaiting external credentials** | Deterministic local research & financial engine (`tokens: null, costUsd: null`) |
| **AI Gateway** | OpenAI / Anthropic / Gemini Direct (Optional) | `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` | Yes | **Implemented but awaiting external credentials** | Unused unless tenant administrator selects adapter |
| **Research (Public)** | OpenAlex, CrossRef, SEC EDGAR, RSS, SSRF Direct Web | None | Yes | **Implemented and locally verified** (`public_no_key_required`) | Polite rate-limited lawful public endpoints |
| **Research (Tech-Only)** | GitHub Search & HN Algolia | Optional `GITHUB_TOKEN` | Yes | **Implemented and locally verified** | Strictly restricted to `tech_software` / `deep_tech_hardware` verticals (never consumer CPG) |
| **Research (Paid)** | Tavily Web Research / Exa / Firecrawl / Browserless | `TAVILY_API_KEY`, `EXA_API_KEY`, `FIRECRAWL_API_KEY`, `BROWSERLESS_URL`+`TOKEN` | Yes | **Implemented but awaiting external credentials** | Public registries + SSRF-guarded direct HTML parser |
| **Private Registries** | Harmonic, Tracxn, PitchBook, Dealroom | `HARMONIC_API_KEY`, `TRACXN_API_TOKEN`, `PITCHBOOK_API_KEY`, `DEALROOM_API_KEY` | Yes (Licensed) | **Implemented but awaiting external credentials** | Public discovery + structured CSV/JSON/XLSX upload |
| **VC Stack** | Affinity, Attio, HubSpot, Google Drive, Box, Carta, Resend | See `CREDENTIALS_REQUIRED.md` | Yes | **Implemented but awaiting external credentials** | Formula-hardened CSV/JSON export, native document upload, copyable links |
| **Gated Viewers** | DocSend | None (`officialApiAvailable: false`) | **No** | **Not implemented** (intentionally upload-only) | Authorised PDF upload only — never bypasses gated links |
| **Cross-Product** | MeridianVC Ascension Handoff 1.0 | Optional `MERIDIAN_VC_URL`, `ASCENSION_HANDOFF_SECRET` | Yes | **Implemented and locally verified** | Direct JSON packet download/import when cross-host URL unset |
| **Outbound Alerts** | Signed Webhooks (`/api/webhook`) | User-configured URL + HMAC secret | Yes | **Implemented and verified** | SSRF-guarded Slack / Affinity / Airtable payloads with dry-run mode |

---

## 2. Live Verification Endpoint

`ProviderCenterV4View.tsx` calls `GET /api/providers` to render the live readiness matrix and `POST /api/providers` (`{ providerKey }`) when the user clicks **Test Connection**, returning exact HTTP verification status, latency (`latencyMs`), and diagnostic message.
