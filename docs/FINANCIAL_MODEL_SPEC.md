# ThesisRadar — Deterministic Financial Model & Compiler Specification (Ascension V4)

**Date:** 2026-12-03  
**Implementation:** `src/lib/radar/evidenceModelCompiler.ts`, `src/lib/radar/financialLab.ts`, `src/lib/radar/documentExports.ts`  
**Section 42 Status:** **Implemented and verified** (verified in `test/thesis-radar-v3.test.mjs` T1/T4–T11 and `test/thesis-radar-v4.test.mjs` V4-3/V4-5).

---

## 1. Zero-LLM-Math & Zero-Hardcoded-Defaults Invariants

1. **Zero Hardcoded Market Facts (`evidenceModelCompiler.ts`):** Archetype schemas define ONLY variable names, formulas, units, and validation ranges — NEVER factual market sizes, AOVs, CACs, or margins. Unretrieved variables stay explicitly `assumptionStatus: 'unknown'` (`numericValue: null`, `epistemicClass: 'unknown_information'`).
2. **Explicit Input Provenance:** Every model variable carries one of 4 statuses (`researched`, `user_provided`, `explicit_scenario_assumption`, `unknown`) plus its 9-tier `EpistemicClassV4`, source reference, date, currency, and geography.
3. **100% Deterministic TypeScript Arithmetic (`financialLab.ts`):** All calculations execute identically across the browser UI (`ThesisReaderV3View.tsx`), server APIs, and binary exports (`.pdf`, `.docx`, `.pptx`, `.xlsx`, `.csv`).

---

## 2. Core Model Equations & Guardrails

### A. Market Sizing (`computeMarketSizingModel`)
- **Bottom-Up Demographic Reconciliation:** $\text{BottomUpRetail} = \sum_i (\text{Population}_i \times \text{SpendPerUnit}_i)$ reconciled against top-down retail market value.
- **Three Scenarios (`Conservative`, `Base`, `Aggressive`):**
  - $\text{TAM}_{\text{horizon}} = \text{BaseRetail} \times (1 + \text{CAGR})^{\Delta t}$
  - $\text{SAM}_{\text{horizon}} = \text{TAM}_{\text{horizon}} \times \text{SegmentShare}_{\text{end}} \times \text{AddressableHouseholds} \times \text{AccessibleChannels}$
  - $\text{SOM}_{\text{BrandNet}} = \text{SAM}_{\text{horizon}} \times \text{LeaderSOMShare} \times \text{BrandNetRealisation}$
- **Denominator-Mismatch Audit Guard:** Explicitly distinguishes naive $\frac{\text{BrandNetTarget}}{\text{WholeRetailTAM}}$ from like-for-like $\frac{\text{BrandNetTarget} / \text{BrandNetRealisation}}{\text{SAM}_{\text{retail}}}$.

### B. Zero-Double-Count Unit Economics (`computeUnitEconomicsModel`)
- Discounts and GST/taxes are netted **once** to arrive at `netOrderValue`.
- Variable deductions applied once: $\text{COGS} = \text{NetAOV} \times (1 - \text{GM}\%)$, Payment Fee, Fulfilment, Returns/RTO, and Platform Fee.
- $\text{ContributionBeforeMarketing} = \text{NetAOV} - \text{COGS} - \text{Payment} - \text{Fulfilment} - \text{Returns} - \text{PlatformFee}$.
- Paid CAC is counted **once** below pre-marketing contribution: $\text{BlendedCAC} = \text{PaidCAC} \times (1 - \text{OrganicShare}\%)$, $\text{LTV}_{12\text{m}} = \text{ContributionBeforeMarketing} \times \text{Orders}_{12\text{m}}$.
- Outputs 4 two-dimensional sensitivity grids (`aovByCac`, `grossMarginByReturns`, `discountByCac`, `organicByOrders`).

### C. 6-Outcome Venture Return Model (`computeVentureReturnModel`)
- Validates $\sum_{k=1}^{6} p_k = 100\%$ (`probabilityValid`).
- $\text{InitialOwnership} = \frac{\text{CheckSize}}{\text{EntryPostMoney}}$; $\text{ExitOwnership}_k = \text{InitialOwnership} \times (1 - \text{CumulativeDilution}_k)$.
- $\text{Proceeds}_k = \max(0, \text{ExitRev}_k \times \text{EVMultiple}_k - \text{NetDebt}_k) \times \text{ExitOwnership}_k$.
- $\text{ExpectedMOIC} = \frac{\sum_k p_k \cdot \text{Proceeds}_k}{\text{CheckSize} + \text{FollowOn}}$.
- **IRR Methodology Guard:** Scenario IRRs are computed per individual non-write-off outcome and are **never** averaged as a portfolio IRR.

### D. Seeded Mulberry32 Monte Carlo Robustness & Tornado Lab (`runRobustnessLaboratory`)
- Uses deterministic `mulberry32(seed)` PRNG so identical seeds reproduce identical rank probabilities (`rank1Pct`, `top2Pct`, `top3Pct`, `meanRank`) and verdict-flip Tornado sensitivities across UI and exports.
