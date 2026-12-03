# ThesisRadar — Security, Privacy & Tenant Isolation Controls (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/platform/auth.ts`, `src/lib/platform/crypto.ts`, `src/lib/platform/ssrf.ts`, `src/lib/radar/security.ts`, `next.config.mjs`  
**Section 42 Status:** **Implemented and verified** (automated security & multi-tenant tests passing in `npm test` 43/43 PASS and `eval:ascension` `ASC-09` / `ASC-15`).

---

## 1. Authentication, Sessions & RBAC

- **Password Storage:** Salted `crypto.scryptSync` password hashing verified via constant-time `crypto.timingSafeEqual`.
- **Session Cookies:** HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax` cookies (`Secure` in production); raw session tokens are never stored in DB (SHA-256 hashed in `sessions.token_hash`).
- **Anonymous Guest Fail-Safe (Test `2.6`):** Unauthenticated visitors resolve strictly to a viewer-only anonymous guest principal with zero `restrictedRoomIds`; all mutating routes enforce `assertRole(principal, 'analyst')` or higher.
- **Role Hierarchy:** `admin > partner > analyst > viewer`, scoped per organisation in `memberships`.

---

## 2. Multi-Tenant Isolation & Restricted Rooms

- **Server-Resolved Tenant Scope:** Every SQL query across all 48 normalized tables filters by server-resolved `principal.orgId` (`test/ascension-platform.test.mjs` A2, `test/ascension-v3-core.test.mjs` 3.0, `ASC-15` confirm 0% cross-tenant leakage).
- **Restricted Room ACLs:** Sensitive entities, memories, evidence graph nodes, and portfolio overlap entries tagged with `restricted_room_id` are filtered server-side before returning API responses or assistant citations (`ASC-09`).
- **Isolated Reference Case:** The authorised Toys Reference Case (`ref_indian_kids_toys_2026_12_02`) is strictly read-only (`409 READ_ONLY_REFERENCE` on PATCH) and isolated from tenant records unless explicitly cloned into the org.

---

## 3. Network, Secret & Output Hardening

- **Integration Secret Encryption (`src/lib/platform/crypto.ts`):** Tenant integration credentials stored in `integrations` are encrypted at rest via `AES-256-GCM` using `ASCENSION_ENCRYPTION_KEY`.
- **SSRF Protection (`src/lib/platform/ssrf.ts` & `src/lib/radar/security.ts`):** Blocks loopback (`127.0.0.0/8`, `::1`), RFC1918 private subnets, link-local / cloud metadata endpoints (`169.254.169.254`), and non-HTTP(S) schemes before outbound fetches or webhooks (verified in `test/thesisradar.test.mjs` #10, `ASC-12`, `TC-20`).
- **CSRF / Same-Origin Mutation Guard:** State-mutating API routes verify same-origin headers (`verifySameOriginRequest` / `isSameOriginMutation`).
- **Injection & Export Hygiene:** External web/PDF/CSV text is strictly isolated as untrusted data; HTML digests escape XSS vectors; CSV exports neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) (`test/thesisradar.test.mjs` #11).
- **Zero Committed Secrets or Private Playbooks:** Confirmed zero hardcoded API keys and zero private presenter playbook strings across the repository.
- **Auditability & Data Lifecycle:** Immutable `audit_logs` per organisation, full tenant JSON export (`GET /api/org?export=1`), retention settings, and admin-confirmed purge (`DELETE /api/org?confirm=PURGE_ORG_DATA`).
