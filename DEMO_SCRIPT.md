# ThesisRadar — 3-Minute Partner & Reviewer Demo Script

## Objective
Demonstrate how **ThesisRadar** turns a raw VC investment mandate into ranked pre-consensus deal dossiers, rejects keyword-stuffed hype traps, harvests real live GitHub/website signals, and generates grounded partner outreach and CRM exports — working **100% out-of-the-box with zero API keys** (plus optional BYOK LLM).

---

## Step 1 · Run Default Vertical AI Sourcing Scan (0:00 – 0:45)
1. Open the app with the default **Copperline Ventures — Vertical AI & Production Agentic Systems (Seed)** mandate.
2. Trigger a discovery scan (`POST /api/discover`).
3. **Point out the split:**
   - **3 Tier 1 · Meet Now gems:** `TraceVault Sandbox`, `VaaniGrid Voice OS`, and `ClaimForge Health` (notice ClaimForge ranks Tier 1 as `PRE_CONSENSUS_STEALTH` on $920k ARR / 138% NRR despite modest GitHub stars).
   - **1 Tier 2 · Watchlist:** `PranaSip Refill Nutrition` (strong consumer velocity, held on cross-mandate watchlist).
   - **2 Filtered · Anti-Thesis / Hype-Demoted:** `PromptVerse AI Studio` (flagged for *Hype Without Distribution* + *generic chatbot wrapper* + *prompt marketplace*) and `AgentCoin DeFi Mesh` (*crypto token*).

## Step 2 · Live Cross-Mandate Switching (0:45 – 1:15)
1. Switch the mandate preset to **India Consumer Brands & Repeat FMCG (Saffron Consumer Partners)**.
2. Re-run discovery.
3. **Point out:** `PranaSip Refill Nutrition` immediately promotes to **#1 TIER_1_MEET_NOW** with 0 GitHub stars — proving Node 3 fairly scores dark-store / repeat-FMCG operational velocity instead of naively relying on developer stars.

## Step 3 · Live Single-Target GitHub + Web Scout (1:15 – 1:50)
1. Open the **Live Scout** tool (`POST /api/scout`).
2. Enter a real public repository (e.g. `companyName: "Vercel AI SDK"`, `githubRepo: "vercel/ai"`, `websiteUrl: "https://sdk.vercel.ai"`).
3. Run the live scout and show:
   - Real-time GitHub stars, forks, primary language, and last push timestamp fetched from `api.github.com`.
   - Live website HTML signal tags (Enterprise, Pricing, Docs/SDK, Security) parsed through the SSRF guard.
   - Instant scored dossier with cited `[S1..S4]` signals.

## Step 4 · Inspect Skeptic Demotion, Warm-Intro Outreach & OTel Trace (1:50 – 2:25)
1. Open `VaaniGrid Voice OS`'s dossier:
   - Show the **Warm-Intro Strategy** (`OSS_COMMUNITY` / `ALUMNI_OPERATOR`) and **Partner Cold Note** citing `[S1]`, `[S2]`, `[S3]`, `[S4]` inline with the green **Buzzword-Free Verified** badge (zero "synergy", "disruptive", or "loved what you're building").
2. Open the **OpenTelemetry 7-Node Trace** view to show each node's span timing, token estimate, and the Node 4 `warn` span flagging skeptic re-ranks.

## Step 5 · Exports, Signed Webhooks & 3-Arm Ablation Proof (2:25 – 3:00)
1. Preview or print the **Weekly Partner Digest HTML** (`@media print` IC-ready layout) and download the **Affinity CRM CSV**.
2. Run a **Slack Webhook Dry-Run** (`POST /api/webhook`) — show the HMAC-SHA256 signature and demonstrate SSRF blocking if an internal URL like `http://169.254.169.254/latest/meta-data/` is entered.
3. Open the **Evaluation / Ablation** tab (backed by `npm run eval` → `src/data/eval-results.json`):
   - **Arm 1 (Keyword Baseline):** 20% Precision@5, 0% Hype Rejection, 0% Citation Grounding.
   - **Arm 2 (Velocity Without Skeptic):** 40% Precision@5, 0% Hype Rejection.
   - **Arm 3 (ThesisRadar 7-Node Loop):** **100% Precision@5, 100% Hype Rejection, 100% Anti-Thesis Catch, 100% Citation Grounding** (24/24 cases passed).
