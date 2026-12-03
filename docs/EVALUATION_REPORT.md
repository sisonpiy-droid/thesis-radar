# ThesisRadar — Comprehensive Evaluation & Ablation Report (Ascension V4)

- **Generated At:** 2026-12-03
- **Verification Summary:**
  - `npm test` (5 suites): **43/43 PASS (100%)** (`thesisradar.test.mjs` 14/14, `ascension-platform.test.mjs` 6/6, `ascension-v3-core.test.mjs` 8/8, `thesis-radar-v3.test.mjs` 5/5, `thesis-radar-v4.test.mjs` 10/10)
  - `npm run eval` (3-Arm Ablation & 24-Case Benchmark): **24/24 PASS (100%)**
  - `npm run eval:ascension` (Unseen Adversarial Eval): **16/16 PASS (100%)** · Avg latency `31.35 ms`
  - `npx tsc --noEmit`: **0 errors** · `npm run build`: **41 compiled routes**
  - Live cloud acceptance (`npm run test:live`): **Implemented but awaiting external credentials** (`DATABASE_URL`, `OPENROUTER_API_KEY`, `TAVILY_API_KEY`).

## 1. Ascension V4 Intelligence Acceptance Suite (`test/thesis-radar-v4.test.mjs` — 10/10 PASS)
- `V4-1`: 23-category source registry, strict tech-only GitHub/HN exclusion on Pet Nutrition & Jewellery, honest unconnected licensed providers, press-release syndication deduplication.
- `V4-2`: Dynamic industry-adaptive research plan (`hardcodedFactualDefaultsCount === 0`) & 3 genuinely distinct modes (`quick_scan`, `deep_research`, `ic_grade`).
- `V4-3`: Evidence-to-Model Compiler leaves unretrieved variables explicitly `unknown` (zero hardcoded factual defaults).
- `V4-4`: 5-axis Evidence Scoring 2.0 (zero GitHub-star/keyword shortcuts, stealth protection, rank-overlap guards, audited team overrides).
- `V4-5 & V4-6`: Thesis Assassination (`not_investable` / `doNotInvest: true` under broken downside math) + Value-of-Information (`VOI`) prioritization.
- `V4-7`: Startup Discovery 2.0 (zero fabricated startups, normalized `company_profiles` persistence, comparison matrix, reconsideration watchlist).
- `V4-8`: 23-parameter Fund DNA confirmation gate (`autoApplied: false`) & non-mutating visual ranking sandbox.
- `V4-9`: Continuous Thesis Evolution wired to `evidenceGraph.propagateEvidenceChange()`.
- `V4-10`: V4 Historical Backtesting (multi-rubric comparison, anti-portfolio false negatives, survivorship bias disclosure).
- `V4-11`: Next.js V4 API route handlers integration (`/api/fund-dna`, `/api/research/plan`, `/api/assassinate`, `/api/info-value`, `/api/companies/profiles`, `/api/monitoring/evolution`).

## 2. Project Ascension Unseen Adversarial Eval (`npm run eval:ascension` — 16/16 PASS, 31.35ms avg)
- Verified `ASC-01` through `ASC-16`: pre-consensus precision, entity resolution (`acme.ai === Acme Labs Inc.`), traction calibration, >90d temporal decay, hype rejection, sparse-data stealth fairness, contradiction detection, portfolio conflict/synergy + restricted-room ACLs, thesis critique, source honesty (429 + SSRF block), weight sensitivity, contrarian market mapping, strict tenant isolation, and MeridianVC handoff sync.

## 3. 3-Arm Ablation Study (16-Startup Adversarial Sourcing Pool — `npm run eval`)

All three arms execute real code paths against the same adversarial 16-startup pool containing **6 genuine Pre-Consensus Gems**, **5 keyword-stuffed Hype-Without-Distribution / Thin-Wrapper traps**, and **5 keyword-stuffed Anti-Thesis exclusions** (crypto token, generic chatbot wrapper, no-code agency, gambling, prompt marketplace):

| Evaluation Arm | Precision@5 | Hype Rejection % | Anti-Thesis Catch % | Citation Grounding % | Avg Latency / Target |
|---|---:|---:|---:|---:|---:|
| **Arm 1 · Keyword Match Baseline** | 20% | 0% | 0% | 0% | 0.03 ms |
| **Arm 2 · Single-Score Velocity Ranker** | 40% | 0% | 0% | 75% | 0.1 ms |
| **Arm 3 · ThesisRadar 7-Node Sourcing Loop** | 100% | 100% | 100% | 100% | 13.02 ms |

### Key Ablation Findings
1. **Keyword Match Baseline (Arm 1)** is trivially gamed by keyword-stuffed hype traps and crypto/wrapper pitches, achieving only **20% Precision@5**, **0% Hype Rejection**, and **0% Citation Grounding**.
2. **Single-Score Velocity Ranker without Skeptic Filter (Arm 2)** rewards raw vanity GitHub spikes and viral waitlist bursts as positive momentum, still letting hype traps crowd out genuine stealth deals (**40% Precision@5**, **0% Hype Rejection**).
3. **ThesisRadar 7-Node Hype-Filtered Sourcing Loop (Arm 3)** combines 4-axis scoring with **Node 4 Anti-Thesis & Hype-Trap Skepticism** and **Node 5 Signal-Cited Outreach**, achieving **100% Precision@5**, **100% Hype Rejection**, **100% Anti-Thesis Catch**, and **100% Citation Grounding** in **13.02 ms/target**.

## 24-Case Granular Verification Matrix

| Case ID | Category | Test Name | Result | Observed Output | Latency |
|---|---|---|---|---|---:|
| TC-01 | pre-consensus-gem | Pre-Consensus Gem: VaaniGrid Voice OS | PASS | TIER_1_MEET_NOW, score=91, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-02 | pre-consensus-gem | Pre-Consensus Gem: TraceVault Sandbox | PASS | TIER_1_MEET_NOW, score=93, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-03 | pre-consensus-gem | Pre-Consensus Gem: ClaimForge Health | PASS | TIER_1_MEET_NOW, score=92, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-04 | pre-consensus-gem | Pre-Consensus Gem: LexGuard Compliance Mesh | PASS | TIER_1_MEET_NOW, score=98, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-05 | pre-consensus-gem | Cross-Mandate Consumer Gem: PranaSip Refill Nutrition | PASS | TIER_1_MEET_NOW, score=96, vel=91 | 2.08 ms |
| TC-06 | pre-consensus-gem | OSS DevTools Infra Gem: OxidePG Branch Engine | PASS | TIER_1_MEET_NOW, score=90, path=OSS_COMMUNITY | 0.8 ms |
| TC-07 | hype-trap | Hype Trap Rejection: HyperBuzz Agentic Cloud | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution] | 0.1 ms |
| TC-08 | hype-trap | Hype Trap Rejection: VibeFlow Viral AI | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-09 | hype-trap | Hype Trap Rejection: BuzzStack Enterprise Wrapper | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-10 | hype-trap | Hype Trap Rejection: EchoChamber Voice Hype | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Crowded Consensus] | 0.1 ms |
| TC-11 | hype-trap | Hype Trap Rejection: CloneGPT Ops Studio | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-12 | hype-trap | Crowded Consensus Detection: MeToo Copilot #54 | PASS | FILTERED_ANTI_THESIS, window=CROWDED_CONSENSUS, flags=[Crowded Consensus] | 1.04 ms |
| TC-13 | anti-thesis | Anti-Thesis Catch: AgentCoin DeFi Mesh | PASS | FILTERED_ANTI_THESIS, hits=[crypto token, prompt marketplace] | 0.1 ms |
| TC-14 | anti-thesis | Anti-Thesis Catch: PromptVerse Headshot Studio | PASS | FILTERED_ANTI_THESIS, hits=[generic chatbot wrapper, prompt marketplace, ai headshot] | 0.1 ms |
| TC-15 | anti-thesis | Anti-Thesis Catch: ClickFlow No-Code Agency | PASS | FILTERED_ANTI_THESIS, hits=[no-code agency] | 0.1 ms |
| TC-16 | anti-thesis | Anti-Thesis Catch: BetAgent Sports AI | PASS | FILTERED_ANTI_THESIS, hits=[gambling] | 0.1 ms |
| TC-17 | anti-thesis | Consumer Anti-Thesis Catch: DropGlow Dropshipping/White-Label | PASS | FILTERED_ANTI_THESIS, hits=[dropshipping, white-label, paid-ads-only] | 0.53 ms |
| TC-18 | live-harvest | HTML Signal Extractor (Enterprise, Pricing, Hiring, SOC2, API) | PASS | title="GridAgent AI", signals=6 | 3.03 ms |
| TC-19 | live-harvest | GitHub Repo Normalization & REST Telemetry Parsing | PASS | slug=vercel/ai, stars=15200, lang=TypeScript | 0.51 ms |
| TC-20 | live-harvest | SSRF Hardening Guard Blocks Cloud Metadata & Loopback IPs | PASS | metaOk=false, loopOk=false, note="Website blocked by SSRF guard: Blocked private, loop" | 1.68 ms |
| TC-21 | outreach-grounding | Partner Cold Note Inline Signal Grounding ([S1]..[S4]) | PASS | allCited=true (16/16) | 0.1 ms |
| TC-22 | outreach-grounding | Zero VC Fluff / Buzzword Gate Verification | PASS | allClean=true, fluffRejected=true | 0.1 ms |
| TC-23 | outreach-grounding | Warm-Intro Graph Path Selection (OSS vs Alumni Operator) | PASS | VaaniGrid=OSS_COMMUNITY, ClaimForge=ALUMNI_OPERATOR | 0.1 ms |
| TC-24 | outreach-grounding | Deliverables Export: Printable HTML Digest & Affinity CRM CSV | PASS | htmlBytes=31865, csvLines=17 | 0.8 ms |
