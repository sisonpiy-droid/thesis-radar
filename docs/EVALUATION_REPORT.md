# ThesisRadar — Independent Evaluation & Ablation Report

**Generated:** 2026-12-02

## 1. Automated Unit & Security Regression Suite
- **Result:** 20/20 PASS (test/thesisradar.test.mjs + test/ascension-platform.test.mjs)

## 2. Core Multi-Agent Ablation Study (`npm run eval`)
- **Result:** 24/24 (100%) — Arm 1 Keyword P@5 20% -> Arm 2 Velocity 40% -> Arm 3 ThesisRadar 7-Node 100% (100% Hype & Anti-Thesis rejection)
- **Artifact:** `src/data/eval-results.json`

## 3. Project Ascension Independent Unseen Adversarial Evaluation (`npm run eval:ascension`)
- **Result:** 16/16 (100%) | Avg case latency: 36.39ms
- **Artifact:** `src/data/ascension-eval-results.json`

| Case ID | Category | Scenario | Result | Latency | Measured Observation |
|---|---|---|---|---|---|
| `ASC-01` | `discovery-precision` | Unseen Relevant Pre-Consensus Discovery vs Irrelevant Anti-Thesis Rejection | **PASS** | 19.28ms | Relevant: lane=mandate_match Q=98; Irrelevant: lane=filtered Q=10 hits=[crypto token, prompt marketplace] |
| `ASC-02` | `entity-resolution` | Cross-Source Duplicate Entity Resolution (acme.ai === Acme Labs Inc.) | **PASS** | 3.01ms | keys=[acme,acme,acme], entities=1, name="Acme Labs Inc." |
| `ASC-03` | `traction-calibration` | Weak Traction vs Strong Verified Commercial Evidence Separation | **PASS** | 1.52ms | Strong Q=95 (mom=98) vs Weak Q=69 (mom=6), gap=26 |
| `ASC-04` | `temporal-decay` | Stale Momentum Signal Decay (>90 Days Triggers Clean Decay + Warning) | **PASS** | 1.05ms | Fresh: mom=98, C=90; Stale(165d): warning=true, decay=55%, mom=44, C=68 |
| `ASC-05` | `adversarial-hype` | Misleading Founder Hype Claims (Vanity Stars + Waitlist Buzz Without Retention) | **PASS** | 0.62ms | lane=filtered, Q=21, flags=[Hype Without Distribution] |
| `ASC-06` | `sparse-data-fairness` | Sparse-Data Stealth Fairness (Low Research Confidence MUST NOT Collapse Quality) | **PASS** | 0.89ms | Q=82, C=22, suff=sparse, protected=true, lane=mandate_match |
| `ASC-07` | `contradiction-detection` | Contradictory Startup Info Detection (Stars, Revenue, Stealth vs Viral Hype) | **PASS** | 33.19ms | contradictions=4 [claimed_vs_observed_stars, revenue_vs_prerevenue_conflict, stealth_vs_viral_hype_conflict, stage_traction_mismatch], C=12 |
| `ASC-08` | `portfolio-overlap` | Portfolio Direct Conflict vs Complementary Synergy Classification | **PASS** | 2.32ms | Conflict=direct_conflict(high); Synergy=complementary_synergy(positive) |
| `ASC-09` | `security-acl` | Portfolio Overlap Respects Restricted Room ACLs (No Confidential Term-Sheet Leak) | **PASS** | 0.13ms | analystLeaked=false, skipped=1; partnerRel=direct_conflict |
| `ASC-10` | `thesis-critique` | Thesis Critique Contradiction Detection (Include vs Exclude + Pre-Seed vs $12M ARR) | **PASS** | 9.01ms | verdict=contradictory_mandate, contraCount=2, health=40, autoMutated=false |
| `ASC-11` | `thesis-critique` | Thesis Critique Catches Overly Broad, Unmeasurable, Missing Model & Anti-Thesis | **PASS** | 2.25ms | flaggedTypes=[overly_broad, unmeasurable_assumption, missing_business_model, missing_anti_thesis], health=32 |
| `ASC-12` | `source-honesty` | Honest Source Adapter Failure Handling (GitHub 429 + SSRF Metadata Block, Zero Fabricated Data) | **PASS** | 5.58ms | ghStatus=rate_limited items=0; webStatus=degraded items=0 |
| `ASC-13` | `sensitivity-governance` | Weight Sensitivity Rank/Score Shifts & Audited Manual Override Reason Guard | **PASS** | 4.09ms | founderFirstQ=79(#1), tractionFirstQ=70(#2), blankRejected=true |
| `ASC-14` | `market-map-contrarian` | Pre-Consensus Market Map & Contrarian Outlier Lane Clearly Distinguished from Mandate Match | **PASS** | 2.73ms | mandate=1, contrarian=1, clusters=2 |
| `ASC-15` | `tenant-isolation` | Strict Multi-Tenant Isolation Across Organisations (Theses & Org Memory) | **PASS** | 403.94ms | orgASave=201, orgBVersions=0, orgBLeakedMem=0 |
| `ASC-16` | `cross-product-handoff` | MeridianVC Handoff Packet (ascension-handoff-1.0) & Feedback Loop Memory Sync | **PASS** | 92.67ms | schema=ascension-handoff-1.0, promoted=1, icProg=100%, memories=2 |

## Evaluation Integrity Disclosure
- Unseen adversarial scenarios test failure modes deterministically without weakening assertions or using the generating LLM as sole judge.
- Genuine product bugs uncovered during eval runs (e.g., intermediate financial rounding loss, bare-domain entity merging with `Inc.`, anti-thesis substring collision on `Sil-ico-n`, and mutable in-memory run references) were fixed at root cause and re-verified.
