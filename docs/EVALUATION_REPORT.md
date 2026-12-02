# ThesisRadar — 24-Case Sourcing Benchmark & 3-Arm Ablation Report

- **Generated At:** 2026-12-02T07:02:21.551Z
- **Engine Version:** `v1.0.0`
- **Overall Verification Pass Rate:** **24/24 (100%)**
- **Command to Reproduce:** `npm run eval`

## 3-Arm Ablation Study (16-Startup Adversarial Sourcing Pool)

All three arms execute real code paths against the same adversarial 16-startup pool containing **6 genuine Pre-Consensus Gems**, **5 keyword-stuffed Hype-Without-Distribution / Thin-Wrapper traps**, and **5 keyword-stuffed Anti-Thesis exclusions** (crypto token, generic chatbot wrapper, no-code agency, gambling, prompt marketplace):

| Evaluation Arm | Precision@5 | Hype Rejection % | Anti-Thesis Catch % | Citation Grounding % | Avg Latency / Target |
|---|---:|---:|---:|---:|---:|
| **Arm 1 · Keyword Match Baseline** | 20% | 0% | 0% | 0% | 0.03 ms |
| **Arm 2 · Single-Score Velocity Ranker** | 40% | 0% | 0% | 75% | 0.06 ms |
| **Arm 3 · ThesisRadar 7-Node Sourcing Loop** | 100% | 100% | 100% | 100% | 2.64 ms |

### Key Ablation Findings
1. **Keyword Match Baseline (Arm 1)** is trivially gamed by keyword-stuffed hype traps and crypto/wrapper pitches, achieving only **20% Precision@5**, **0% Hype Rejection**, and **0% Citation Grounding**.
2. **Single-Score Velocity Ranker without Skeptic Filter (Arm 2)** rewards raw vanity GitHub spikes and viral waitlist bursts as positive momentum, still letting hype traps crowd out genuine stealth deals (**40% Precision@5**, **0% Hype Rejection**).
3. **ThesisRadar 7-Node Hype-Filtered Sourcing Loop (Arm 3)** combines 4-axis scoring with **Node 4 Anti-Thesis & Hype-Trap Skepticism** and **Node 5 Signal-Cited Outreach**, achieving **100% Precision@5**, **100% Hype Rejection**, **100% Anti-Thesis Catch**, and **100% Citation Grounding** in **2.64 ms/target**.

## 24-Case Granular Verification Matrix

| Case ID | Category | Test Name | Result | Observed Output | Latency |
|---|---|---|---|---|---:|
| TC-01 | pre-consensus-gem | Pre-Consensus Gem: VaaniGrid Voice OS | PASS | TIER_1_MEET_NOW, score=90, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-02 | pre-consensus-gem | Pre-Consensus Gem: TraceVault Sandbox | PASS | TIER_1_MEET_NOW, score=93, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-03 | pre-consensus-gem | Pre-Consensus Gem: ClaimForge Health | PASS | TIER_1_MEET_NOW, score=92, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-04 | pre-consensus-gem | Pre-Consensus Gem: LexGuard Compliance Mesh | PASS | TIER_1_MEET_NOW, score=98, window=PRE_CONSENSUS_STEALTH | 0.1 ms |
| TC-05 | pre-consensus-gem | Cross-Mandate Consumer Gem: PranaSip Refill Nutrition | PASS | TIER_1_MEET_NOW, score=96, vel=91 | 2.02 ms |
| TC-06 | pre-consensus-gem | OSS DevTools Infra Gem: OxidePG Branch Engine | PASS | TIER_1_MEET_NOW, score=90, path=OSS_COMMUNITY | 0.61 ms |
| TC-07 | hype-trap | Hype Trap Rejection: HyperBuzz Agentic Cloud | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution] | 0.1 ms |
| TC-08 | hype-trap | Hype Trap Rejection: VibeFlow Viral AI | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-09 | hype-trap | Hype Trap Rejection: BuzzStack Enterprise Wrapper | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-10 | hype-trap | Hype Trap Rejection: EchoChamber Voice Hype | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Crowded Consensus] | 0.1 ms |
| TC-11 | hype-trap | Hype Trap Rejection: CloneGPT Ops Studio | PASS | FILTERED_ANTI_THESIS, reRanked=true, flags=[Hype Without Distribution, Thin Wrapper / Generic Chatbot] | 0.1 ms |
| TC-12 | hype-trap | Crowded Consensus Detection: MeToo Copilot #54 | PASS | FILTERED_ANTI_THESIS, window=CROWDED_CONSENSUS, flags=[Crowded Consensus] | 0.87 ms |
| TC-13 | anti-thesis | Anti-Thesis Catch: AgentCoin DeFi Mesh | PASS | FILTERED_ANTI_THESIS, hits=[crypto token, prompt marketplace] | 0.1 ms |
| TC-14 | anti-thesis | Anti-Thesis Catch: PromptVerse Headshot Studio | PASS | FILTERED_ANTI_THESIS, hits=[generic chatbot wrapper, prompt marketplace, ai headshot] | 0.1 ms |
| TC-15 | anti-thesis | Anti-Thesis Catch: ClickFlow No-Code Agency | PASS | FILTERED_ANTI_THESIS, hits=[no-code agency] | 0.1 ms |
| TC-16 | anti-thesis | Anti-Thesis Catch: BetAgent Sports AI | PASS | FILTERED_ANTI_THESIS, hits=[gambling] | 0.1 ms |
| TC-17 | anti-thesis | Consumer Anti-Thesis Catch: DropGlow Dropshipping/White-Label | PASS | FILTERED_ANTI_THESIS, hits=[dropshipping, white-label, paid-ads-only] | 0.55 ms |
| TC-18 | live-harvest | HTML Signal Extractor (Enterprise, Pricing, Hiring, SOC2, API) | PASS | title="GridAgent AI", signals=6 | 2.38 ms |
| TC-19 | live-harvest | GitHub Repo Normalization & REST Telemetry Parsing | PASS | slug=vercel/ai, stars=15200, lang=TypeScript | 0.46 ms |
| TC-20 | live-harvest | SSRF Hardening Guard Blocks Cloud Metadata & Loopback IPs | PASS | metaOk=false, loopOk=false, note="Website blocked by SSRF guard: Blocked private, loop" | 1.74 ms |
| TC-21 | outreach-grounding | Partner Cold Note Inline Signal Grounding ([S1]..[S4]) | PASS | allCited=true (16/16) | 0.1 ms |
| TC-22 | outreach-grounding | Zero VC Fluff / Buzzword Gate Verification | PASS | allClean=true, fluffRejected=true | 0.1 ms |
| TC-23 | outreach-grounding | Warm-Intro Graph Path Selection (OSS vs Alumni Operator) | PASS | VaaniGrid=OSS_COMMUNITY, ClaimForge=ALUMNI_OPERATOR | 0.1 ms |
| TC-24 | outreach-grounding | Deliverables Export: Printable HTML Digest & Affinity CRM CSV | PASS | htmlBytes=31678, csvLines=17 | 0.73 ms |
