// Project Ascension V4 — Adversarial Thesis Assassination Engine
// Actively constructs the strongest evidence-backed case that an industry is NOT investable.
// Implements:
//  1. Bounded adversarial loop via runBoundedLoop ('adversarial_loop').
//  2. Pillar-by-pillar counterarguments with strict epistemic tagging (never fabricates facts;
//     pure analytical stress challenges are tagged 'analytical_inference').
//  3. Targeted counter-evidence scanning over retrieved sources & optional live counter-queries.
//  4. Deterministic financial downside stress tests via financialLab (zero LLM arithmetic).
//  5. Explicit capability to downgrade conviction AND conclude 'not_investable' (DO_NOT_INVEST)
//     whenever fatal structural economics, regulatory, or fund-return failures exist.

import crypto from 'node:crypto';
import { runBoundedLoop } from '../platform/agentContracts';
import { upsertEvidenceGraphBatch } from '../platform/evidenceGraph';
import {
  callGeminiDirect,
  isGeminiDirectConfigured,
  VERIFIED_GEMINI_DIRECT_MODELS,
} from '../platform/geminiDirect';
import {
  callGoogleViaOpenRouter,
  isOpenRouterConfigured,
  VERIFIED_GOOGLE_MODELS,
} from '../platform/openrouter';
import type { RequestPrincipal } from '../platform/types';
import { computeUnitEconomicsModel, computeVentureReturnModel } from './financialLab';
import { searchSecEdgar, queryLicensedProviderIfConfigured } from './sourceRouterV4';
import type {
  FundParameters,
  MarketSizingModel,
  ScoredCompanyRecord,
  UnitEconomicsModel,
  VentureReturnModel,
} from './v3Types';
import type {
  AssassinationChallengeV4,
  CompiledFinancialModelBundleV4,
  DevilsAdvocateQuestionV5,
  DevilsAdvocateReviewV5,
  DynamicResearchPlanV4,
  EpistemicFourClassV5,
  InformationValuePlanV4,
  InvestabilityVerdictV4,
  MandateAlignmentReportV5,
  ResearchModeV4,
  RetrievedSourceItemV4,
  ThesisAssassinationReportV4,
} from './v4Types';

import {
  applyMandateAndDevilsAdvocateVerdictGate,
} from './mandateAlignmentV5';

export { applyMandateAndDevilsAdvocateVerdictGate };

export type {
  AssassinationChallengeV4,
  DevilsAdvocateQuestionV5,
  DevilsAdvocateReviewV5,
  InvestabilityVerdictV4,
  ThesisAssassinationReportV4,
};

const NEGATIVE_SIGNAL_PATTERNS = [
  { regex: /\b(recall|ban|banned|prohibit|shutdown|shut\s+down|bankrupt|insolvency|penalty|enforcement|seized)\b/i, label: 'Regulatory / Enforcement / Shutdown risk', severity: 'severe' as const },
  { regex: /\b(negative\s+margin|loss[- ]making|high\s+cac|churn|discounting|price\s+war|cash\s+burn|write[- ]off)\b/i, label: 'Unit-economics compression / burn signal', severity: 'severe' as const },
  { regex: /\b(commodit|low\s+barrier|cloned|incumbent\s+dominan|saturation|overcrowded)\b/i, label: 'Competitive defensibility erosion', severity: 'moderate' as const },
];

export interface RunAssassinationParams {
  industry: string;
  geography: string;
  researchMode?: ResearchModeV4;
  priorConviction?: string;
  researchPlan?: DynamicResearchPlanV4;
  compiledModel?: CompiledFinancialModelBundleV4;
  marketSizing?: MarketSizingModel | null;
  unitEconomics?: UnitEconomicsModel | null;
  ventureReturns?: VentureReturnModel | null;
  fundParameters?: FundParameters;
  retrievedSources?: RetrievedSourceItemV4[];
  explicitRiskFlags?: Array<{
    pillar: AssassinationChallengeV4['pillar'];
    claim: string;
    counterEvidenceSummary: string;
    source: string;
    severity: AssassinationChallengeV4['severity'];
  }>;
  enableLiveCounterSearch?: boolean;
  disableLiveLlm?: boolean;
  llmTimeoutMs?: number;
  principal?: RequestPrincipal;
  entityScopeId?: string;
}

export async function runThesisAssassination(
  params: RunAssassinationParams
): Promise<ThesisAssassinationReportV4> {
  const researchMode: ResearchModeV4 = params.researchMode ?? 'deep_research';
  const maxIterations = researchMode === 'quick_scan' ? 1 : researchMode === 'ic_grade' ? 3 : 2;
  const priorConviction = params.priorConviction || 'Moderate (pending adversarial review)';
  const sym = params.fundParameters?.currencySymbol ?? (/\bindia\b/i.test(params.geography) ? '₹' : '$');
  const unit = params.fundParameters?.unitLabel ?? (/\bindia\b/i.test(params.geography) ? 'cr' : 'M');

  interface LoopState {
    challenges: AssassinationChallengeV4[];
    counterSourcesFound: RetrievedSourceItemV4[];
    stressedContributionMarginPct: number | null;
    stressedLtvToBlendedCac: number | null;
    stressedExpectedMoic: number | null;
    downsideBreaksUnitEconomics: boolean;
    downsideBreaksFundMath: boolean;
    stressAssumptionsUsed: string[];
  }

  const bounded = await runBoundedLoop<LoopState>({
    loopType: 'adversarial_loop',
    maxIterations,
    stepFn: async (iteration, prior) => {
      const state: LoopState = prior
        ? {
            ...prior,
            challenges: [...prior.challenges],
            counterSourcesFound: [...prior.counterSourcesFound],
            stressAssumptionsUsed: [...prior.stressAssumptionsUsed],
          }
        : {
            challenges: [],
            counterSourcesFound: [],
            stressedContributionMarginPct: null,
            stressedLtvToBlendedCac: null,
            stressedExpectedMoic: null,
            downsideBreaksUnitEconomics: false,
            downsideBreaksFundMath: false,
            stressAssumptionsUsed: [],
          };

      const inputsUsed: string[] = [];

      // Iteration 1: Core structural pillar assassination & deterministic downside financial stress
      if (iteration === 1) {
        inputsUsed.push('compiled_model', 'financial_models', 'explicit_risk_flags');

        // 1A. Deterministic unit-economics stress test (zero LLM math!)
        const ue = params.unitEconomics;
        if (ue && ue.input.netOrderValue > 0 && ue.input.grossMarginPct > 0 && ue.input.paidCac > 0) {
          const stressedUe = computeUnitEconomicsModel({
            ...ue.input,
            grossMarginPct: Math.max(5, ue.input.grossMarginPct - 10),
            paidCac: Math.round(ue.input.paidCac * 1.4),
            ordersPerCustomer12m: Math.max(1.0, Number((ue.input.ordersPerCustomer12m * 0.7).toFixed(2))),
          });
          state.stressedContributionMarginPct = stressedUe.contributionMarginPct;
          state.stressedLtvToBlendedCac = stressedUe.ltvToBlendedCac;
          state.stressAssumptionsUsed.push(
            'Unit Economics Downside: -10 pts Gross Margin, +40% Paid CAC, -30% 12m Repeat Orders'
          );

          const baseBroken = ue.contributionBeforeMarketing <= 0 || ue.ltvToBlendedCac < 1.0;
          const downsideBroken = stressedUe.contributionMarginPct <= 0 || stressedUe.ltvToBlendedCac < 1.2;
          state.downsideBreaksUnitEconomics = baseBroken || downsideBroken;

          state.challenges.push({
            id: 'assn_unit_econ',
            pillar: 'unit_economics',
            challengedClaim: `${params.industry} unit economics compound profitably at scale (${ue.contributionMarginPct}% CM, ${ue.ltvToBlendedCac.toFixed(2)}x blended LTV:CAC).`,
            strongestCounterargument: baseBroken
              ? `FATAL: Even BEFORE stress, contribution margin (${ue.contributionMarginPct}%) or blended LTV:CAC (${ue.ltvToBlendedCac.toFixed(2)}x) fails break-even — growth destroys capital on every cohort.`
              : `Under realistic scale stress (-10 pts GM, +40% CAC, -30% repeat), contribution compresses to ${stressedUe.contributionMarginPct}% and blended LTV:CAC drops to ${stressedUe.ltvToBlendedCac.toFixed(2)}x (below viable threshold).`,
            counterEvidence: [
              {
                summary: `Deterministic stress output: CM ${ue.contributionMarginPct}% → ${stressedUe.contributionMarginPct}%; Blended LTV:CAC ${ue.ltvToBlendedCac.toFixed(2)}x → ${stressedUe.ltvToBlendedCac.toFixed(2)}x.`,
                source: 'Deterministic Financial Lab Downside Stress (zero LLM math)',
                epistemicClass: 'hypothetical_scenario',
              },
            ],
            financialImplication: baseBroken
              ? 'Negative or sub-1.0x unit economics make venture scaling value-destructive.'
              : `Requires verified organic share >= 40% and gross margin defense to avoid falling below 1.2x LTV:CAC.`,
            falsificationCondition: 'Audited 12-month cohorts must demonstrate >= 3.0x blended LTV:CAC without promotional subsidies.',
            severity: baseBroken ? 'fatal' : downsideBroken ? 'severe' : 'moderate',
            nextResearch: 'Obtain order/account-level audited cohort P&L and marketing attribution split.',
          });
        } else {
          state.challenges.push({
            id: 'assn_unit_econ_unknown',
            pillar: 'unit_economics',
            challengedClaim: `${params.industry} supports venture-grade unit economics.`,
            strongestCounterargument: `Zero audited unit-economics variables (AOV/ACV, gross margin, paid CAC, 12m repeat) are verified yet — underwriting capital without empirical unit proof risks funding structurally negative contribution.`,
            counterEvidence: [
              {
                summary: `Evidence-to-Model Compiler reports ${params.compiledModel?.sectionReadiness.unitEconomics.missingVariables.length ?? 4} unknown core unit-economics variable(s).`,
                source: 'Evidence-to-Model Compiler Audit',
                epistemicClass: 'unknown_information',
              },
            ],
            financialImplication: 'Unit payback and LTV:CAC are mathematically unverified until founder data rooms open.',
            falsificationCondition: 'Kill investment if audited gross margin or cohort repeat fails break-even CAC payback.',
            severity: 'severe',
            nextResearch: 'Demand SKU/account-level gross margin waterfall, paid vs organic CAC, and 12m repeat table.',
          });
        }

        // 1B. Deterministic Venture Return / Fund Math Downside Stress
        const vr = params.ventureReturns;
        if (vr) {
          const stressedEntry = Math.round(vr.input.entryPostMoney * 1.4);
          const stressedOutcomes = vr.input.outcomes.map((o) => ({
            ...o,
            evMultiple: Number((o.evMultiple * 0.75).toFixed(2)),
            cumulativeDilutionPct: Math.min(100, o.cumulativeDilutionPct + 8),
          }));
          const stressedVr = computeVentureReturnModel({
            ...vr.input,
            entryPostMoney: stressedEntry,
            outcomes: stressedOutcomes,
          });
          state.stressedExpectedMoic = stressedVr.expectedMoic;
          state.stressAssumptionsUsed.push(
            `Venture Return Downside: +40% Entry Valuation (${sym}${stressedEntry} ${unit}), -25% Exit Multiples, +8 pts Cumulative Dilution`
          );

          const baseMathBroken = vr.expectedMoic < 1.3;
          const downsideMathBroken = stressedVr.expectedMoic < 1.1;
          state.downsideBreaksFundMath = baseMathBroken || downsideMathBroken;

          state.challenges.push({
            id: 'assn_venture_math',
            pillar: 'venture_returns',
            challengedClaim: `Investing at ${sym}${vr.input.entryPostMoney} ${unit} post-money delivers institutional venture returns (base ${vr.expectedMoic.toFixed(2)}x MOIC).`,
            strongestCounterargument: baseMathBroken
              ? `FATAL: Base probability-weighted MOIC is only ${vr.expectedMoic.toFixed(2)}x — below capital preservation/venture hurdle even before downside stress (${stressedVr.expectedMoic.toFixed(2)}x).`
              : `Under entry price inflation (+40%) and compressed exit multiples (-25%), expected MOIC collapses from ${vr.expectedMoic.toFixed(2)}x to ${stressedVr.expectedMoic.toFixed(2)}x — destroying fund alpha.`,
            counterEvidence: [
              {
                summary: `Deterministic 6-outcome stress test: Base ${vr.expectedMoic.toFixed(2)}x → Stressed ${stressedVr.expectedMoic.toFixed(2)}x MOIC.`,
                source: 'Deterministic Venture Return Lab',
                epistemicClass: 'hypothetical_scenario',
              },
            ],
            financialImplication: `Expected proceeds drop from ${sym}${vr.expectedProceeds} ${unit} to ${sym}${stressedVr.expectedProceeds} ${unit} on a ${sym}${vr.input.checkSize} ${unit} check.`,
            falsificationCondition: `Walk away if live round pricing yields < 2.2x probability-weighted MOIC under realistic dilution.`,
            severity: baseMathBroken ? 'fatal' : downsideMathBroken ? 'severe' : 'moderate',
            nextResearch: 'Verify recent sector M&A multiples and lock a hard entry post-money cap.',
          });
        }

        // 1C. Market Size / Addressable SAM Challenge
        const ms = params.marketSizing;
        const baseSom = ms && ms.input.baseMarketRetailValue > 0 ? ms.scenarios[1].somBrandNetRevenue : null;
        const shareSam = ms && ms.input.baseMarketRetailValue > 0 ? ms.scenarios[1].shareSamLikeForLikePct : null;
        const samFatal = shareSam !== null && shareSam > 75;
        const samStretched = shareSam !== null && shareSam > 35 && !samFatal;
        state.challenges.push({
          id: 'assn_market_size',
          pillar: 'market_size',
          challengedClaim: `${params.industry} (${params.geography}) has an addressable SAM large enough for a venture-scale category leader.`,
          strongestCounterargument:
            baseSom === null
              ? `Addressable market size is currently UNVERIFIED (unknown) — relying on broad headline category numbers risks backing a small capped niche.`
              : samFatal
                ? `FATAL: Reaching the fund target revenue scale requires capturing ${shareSam}% of the entire addressable SAM on a like-for-like basis — structurally impossible without near-monopoly share.`
                : samStretched
                  ? `Reaching the full upside target scale requires capturing ${shareSam}% of addressable domestic SAM on a like-for-like basis (Base leader SOM: ${sym}${baseSom.toLocaleString()} ${unit}) — treat full scale as an export/adjacency upside option, never the domestic base case.`
                  : `Realistic base leader SOM (${sym}${baseSom.toLocaleString()} ${unit}) may still depend on aggressive share capture (${shareSam}% of SAM) or unproven geographic/adjacent expansion.`,
          counterEvidence: [
            {
              summary:
                baseSom === null
                  ? 'Zero independently verified market-size inputs compiled; market sizing blocked until primary/secondary sizing is retrieved.'
                  : `Like-for-like SAM share check: ${shareSam}% of horizon SAM needed to hit target scale (Base SOM: ${sym}${baseSom.toLocaleString()} ${unit}).`,
              source: 'Evidence-to-Model Compiler & Market Sizing Lab',
              epistemicClass: baseSom === null ? 'unknown_information' : 'analytical_inference',
            },
          ],
          financialImplication: 'Overstating SAM by mixing retail GMV with brand net revenue causes systematic over-valuation at seed.',
          falsificationCondition: 'Kill thesis if bottom-up buyer survey shows addressable domestic SAM cannot support a profitable leader.',
          severity: samFatal ? 'fatal' : baseSom === null || samStretched ? 'severe' : 'moderate',
          nextResearch: 'Triangulate bottom-up buyer population × verified annual spend across >= 2 independent sources.',
        });

        // 1D. Defensibility, Distribution & Regulatory Challenges
        state.challenges.push(
          {
            id: 'assn_defensibility',
            pillar: 'defensibility',
            challengedClaim: `Emerging ${params.industry} startups can build durable moats against incumbents and fast followers.`,
            strongestCounterargument: `In ${params.industry} (${params.geography}), surface branding, packaging, and thin feature wrappers are copied within 6–12 months by well-funded incumbents with pre-existing distribution.`,
            counterEvidence: [
              {
                summary: 'Analytical structural challenge: no verified patents, switching-cost lock-in, or >40% organic share confirmed across discovered candidates.',
                source: 'Adversarial Structural Moat Audit',
                epistemicClass: 'analytical_inference',
              },
            ],
            financialImplication: 'Lack of defensibility forces perpetual paid acquisition and margin-destroying price wars.',
            falsificationCondition: 'Reject deals lacking verifiable organic demand, proprietary formulation/IP, or deep workflow switching costs.',
            severity: 'moderate',
            nextResearch: 'Audit branded search trend, organic share %, IP filings, and incumbent SKU overlap.',
          },
          {
            id: 'assn_regulatory',
            pillar: 'regulatory_risk',
            challengedClaim: `Regulatory rules in ${params.industry} (${params.geography}) act as a manageable tailwind.`,
            strongestCounterargument: `Tighter regulatory enforcement, licensing bottlenecks, or compliance recalls in ${params.industry} increase fixed compliance overhead and disproportionately hurt under-capitalized startups.`,
            counterEvidence: [
              {
                summary:
                  params.researchPlan?.regulatoryMap.moatVsCostAssessment ||
                  'Regulatory compliance functions as a cost floor rather than a durable barrier against large incumbents.',
                source: 'Dynamic Industry Regulatory Map',
                epistemicClass: 'analytical_inference',
              },
            ],
            financialImplication: 'Compliance delays slow launch cycles and add audit/testing cost to COGS/Opex.',
            falsificationCondition: 'Kill thesis if regulatory prohibition or licensing restriction blocks scalable customer acquisition.',
            severity: 'moderate',
            nextResearch: 'Consult regulatory counsel and review recent enforcement / recall notices.',
          }
        );

        // 1E. Explicit User / Diligence Fatal Risk Flags (e.g., discovered fraud, ban, broken margin)
        for (const [idx, flag] of (params.explicitRiskFlags ?? []).entries()) {
          state.challenges.push({
            id: `assn_explicit_${idx + 1}`,
            pillar: flag.pillar,
            challengedClaim: flag.claim,
            strongestCounterargument: flag.counterEvidenceSummary,
            counterEvidence: [
              {
                summary: flag.counterEvidenceSummary,
                source: flag.source,
                epistemicClass: 'primary_source_statement',
              },
            ],
            financialImplication:
              flag.severity === 'fatal'
                ? 'Directly violates core investability gate and invalidates underwriting case.'
                : 'Materially reduces expected return or raises execution risk.',
            falsificationCondition: `Resolve or disprove: ${flag.counterEvidenceSummary}`,
            severity: flag.severity,
            nextResearch: `Conduct immediate primary verification on ${flag.pillar}.`,
          });
        }
      }

      // Iteration 2: Scan retrieved sources & optional live counter-evidence search
      if (iteration === 2) {
        inputsUsed.push('retrieved_sources_counter_scan');
        const allSources = [...(params.retrievedSources ?? [])];
        if (params.enableLiveCounterSearch) {
          const counterQ =
            params.researchPlan?.queriesByPhase.counterEvidenceQueries[0] ||
            `${params.industry} ${params.geography} recall failure margin compression`;
          const [sec, tav] = await Promise.all([
            searchSecEdgar(`${params.industry} risk factors`, { limit: 2, timeoutMs: 4_500 }),
            queryLicensedProviderIfConfigured('tavily_search', counterQ, { limit: 3, timeoutMs: 4_500 }),
          ]);
          state.counterSourcesFound.push(...sec.items, ...tav.items);
          allSources.push(...sec.items, ...tav.items);
        }

        const matchedCounterItems: Array<{
          src: RetrievedSourceItemV4;
          label: string;
          severity: 'severe' | 'moderate';
        }> = [];
        for (const src of allSources) {
          const hay = `${src.title} ${src.excerpt}`;
          for (const pat of NEGATIVE_SIGNAL_PATTERNS) {
            if (pat.regex.test(hay)) {
              matchedCounterItems.push({ src, label: pat.label, severity: pat.severity });
              break;
            }
          }
        }

        if (matchedCounterItems.length > 0) {
          state.challenges.push({
            id: 'assn_retrieved_counter_evidence',
            pillar: 'evidence_quality',
            challengedClaim: `External evidence cleanly supports investing in ${params.industry}.`,
            strongestCounterargument: `Counter-evidence scan detected ${matchedCounterItems.length} negative sector signal(s): ${matchedCounterItems.slice(0, 3).map((m) => m.label).join('; ')}.`,
            counterEvidence: matchedCounterItems.slice(0, 4).map((m) => ({
              summary: `${m.label}: ${m.src.excerpt.slice(0, 180)}`,
              source: `${m.src.publisher} (${m.src.publishedDate})`,
              url: m.src.url,
              epistemicClass: m.src.epistemicClass,
            })),
            financialImplication: 'Documented sector headwinds directly increase write-off probability and compress exit multiples.',
            falsificationCondition: 'Each counter-evidence signal must be disproven with company-specific audited data.',
            severity: matchedCounterItems.some((m) => m.severity === 'severe') ? 'severe' : 'moderate',
            nextResearch: 'Investigate whether cited sector failures reflect structural economics or isolated execution errors.',
          });
        }
      }

      // Iteration 3 (ic_grade): Distribution & Retention Deep Stress Challenge
      if (iteration === 3) {
        inputsUsed.push('ic_grade_channel_retention_audit');
        state.challenges.push({
          id: 'assn_channel_retention_ic',
          pillar: 'distribution_margin',
          challengedClaim: `Multi-channel scaling in ${params.industry} preserves contribution margin and working capital.`,
          strongestCounterargument: `Channel intermediaries (marketplaces, quick commerce, offline distributors, or enterprise procurement cycles) systematically extract 25–35% of value and expand working capital cycles to 60–95 days right when startups attempt to scale.`,
          counterEvidence: [
            {
              summary: 'IC-Grade structural stress: channel mix shift away from owned direct channels typically lowers contribution margin and triples working-capital cash needs.',
              source: 'IC-Grade Adversarial Channel Audit',
              epistemicClass: 'analytical_inference',
            },
          ],
          financialImplication: 'Working-capital drag forces dilutive bridge rounds before sustainable profitability is reached.',
          falsificationCondition: 'Verify channel-by-channel contribution P&L and cash conversion cycle across top candidates.',
          severity: 'moderate',
          nextResearch: 'Audit distributor credit terms, platform ad wallets, and return-to-vendor debit notes.',
        });
      }

      return {
        state,
        phase:
          iteration === 1
            ? 'pillar_attack_and_financial_stress'
            : iteration === 2
              ? 'counter_evidence_investigation'
              : 'ic_grade_channel_and_retention_stress',
        inputsUsed,
        findingsCount: state.challenges.length,
        gapsRemaining: Math.max(0, maxIterations - iteration),
        satisfied: iteration >= maxIterations,
      };
    },
  });

  const finalState = bounded.result;
  const fatalChallenges = finalState.challenges.filter((c) => c.severity === 'fatal');
  const severeChallenges = finalState.challenges.filter((c) => c.severity === 'severe');
  const unknownInputsCount = params.compiledModel?.unknownVariablesCount ?? 0;

  // Determine explicit investability verdict — GENUINELY CAPABLE OF 'not_investable'!
  let investabilityVerdict: InvestabilityVerdictV4;
  let revisedConviction: string;
  let verdictRationale: string;

  if (fatalChallenges.length > 0) {
    investabilityVerdict = 'not_investable';
    revisedConviction = 'DO NOT INVEST (Not Investable — Fatal Structural Flaw Detected)';
    verdictRationale = `Assassination engine identified ${fatalChallenges.length} fatal flaw(s): ${fatalChallenges.map((f) => f.pillar).join(', ')}. Capital deployment is rejected under current economics/evidence.`;
  } else if (finalState.downsideBreaksUnitEconomics && finalState.downsideBreaksFundMath) {
    investabilityVerdict = 'not_investable';
    revisedConviction = 'DO NOT INVEST (Both Unit Economics & Fund Return Math Fail Downside Stress)';
    verdictRationale = `Deterministic downside stress simultaneously broke unit contribution (${finalState.stressedContributionMarginPct}% CM, ${finalState.stressedLtvToBlendedCac}x LTV:CAC) and expected fund return (${finalState.stressedExpectedMoic}x MOIC).`;
  } else if (severeChallenges.length >= 3 || unknownInputsCount >= 10) {
    investabilityVerdict = 'monitor_only';
    revisedConviction = 'Low / Monitor Only (Insufficient Verified Evidence for Capital Commitment)';
    verdictRationale = `${severeChallenges.length} severe unmitigated risk(s) and ${unknownInputsCount} unknown model input(s) prevent active investment underwriting until primary research closes critical gaps.`;
  } else if (severeChallenges.length >= 1 || unknownInputsCount >= 4) {
    investabilityVerdict = 'investable_conditional';
    revisedConviction = 'Conditional Moderate (Gated on Primary Verification & Entry Price Discipline)';
    verdictRationale = `Thesis survives initial assassination without fatal flaws, but ${severeChallenges.length} severe risk(s) and ${unknownInputsCount} unknown input(s) require hard pre-term-sheet verification gates.`;
  } else {
    investabilityVerdict = 'investable_high_conviction';
    revisedConviction = 'High Conviction (Survived Adversarial Stress & Evidence Verification)';
    verdictRationale = 'Core unit economics, addressable SAM, and fund-return math remained resilient across downside stress tests with strong evidence backing.';
  }

  // Optional Google AI Studio (primary) -> Google-only OpenRouter (secondary) counter-thesis note
  const rawLlmTimeout = params.llmTimeoutMs ?? 5_000;
  const effectiveLlmTimeout =
    Number.isFinite(rawLlmTimeout) && rawLlmTimeout > 0
      ? Math.min(9_000, Math.round(rawLlmTimeout))
      : 0;

  let llmCounterAnalysis: string | undefined;
  if (
    params.disableLiveLlm !== true &&
    effectiveLlmTimeout > 0 &&
    (isGeminiDirectConfigured() || isOpenRouterConfigured())
  ) {
    const llmStartedAt = Date.now();
    const systemPrompt =
      'You are an adversarial VC Investment Committee partner trying to kill a sector thesis. In 3 crisp sentences, state the single sharpest structural reason NOT to invest based ONLY on the provided findings. Never invent statistics.';
    const userPrompt = `Industry: ${params.industry} (${params.geography}). Verdict: ${investabilityVerdict}. Fatal flaws: ${fatalChallenges.length}. Severe challenges: ${severeChallenges.map((s) => s.pillar).join(', ')}. Stressed CM: ${finalState.stressedContributionMarginPct ?? 'unknown'}%. Stressed MOIC: ${finalState.stressedExpectedMoic ?? 'unknown'}x.`;

    if (isGeminiDirectConfigured()) {
      const directCall = await callGeminiDirect({
        model: VERIFIED_GEMINI_DIRECT_MODELS.default,
        tier: 'default',
        systemPrompt,
        userPrompt,
        maxTokens: 220,
        temperature: 0.15,
        timeoutMs: effectiveLlmTimeout,
      });
      if (directCall.ok && directCall.text) {
        llmCounterAnalysis = directCall.text;
      }
    }

    if (
      !llmCounterAnalysis &&
      isOpenRouterConfigured() &&
      Date.now() - llmStartedAt < effectiveLlmTimeout * 0.85
    ) {
      const call = await callGoogleViaOpenRouter({
        model: VERIFIED_GOOGLE_MODELS.default,
        systemPrompt,
        userPrompt,
        maxTokens: 200,
        temperature: 0.15,
        timeoutMs: effectiveLlmTimeout,
      });
      if (call.ok && call.text) {
        llmCounterAnalysis = call.text;
      }
    }
  }

  // Optional persistence into Evidence Graph as challenge nodes (single batched DB round-trip)
  if (params.principal && params.entityScopeId) {
    try {
      const batchSuffix = crypto.randomBytes(6).toString('hex');
      const verdictNodeId = `egn_assn_verdict_${batchSuffix}`;
      const nodes: Parameters<typeof upsertEvidenceGraphBatch>[1] = [
        {
          id: verdictNodeId,
          entityScopeId: params.entityScopeId,
          nodeType: 'recommendation',
          label: `Assassination Verdict: ${investabilityVerdict}`,
          content: verdictRationale,
          epistemicClass: 'analytical_inference',
          reliabilityScore: 80,
          metadata: { investabilityVerdict, fatalCount: fatalChallenges.length },
        },
      ];
      const edges: Parameters<typeof upsertEvidenceGraphBatch>[2] = [];

      const topChallenges = finalState.challenges.slice(0, 6);
      for (let i = 0; i < topChallenges.length; i += 1) {
        const ch = topChallenges[i];
        const riskNodeId = `egn_assn_risk_${batchSuffix}_${i + 1}`;
        nodes.push({
          id: riskNodeId,
          entityScopeId: params.entityScopeId,
          nodeType: 'risk',
          label: `Challenge [${ch.pillar}]: ${ch.severity.toUpperCase()}`,
          content: ch.strongestCounterargument,
          epistemicClass: ch.counterEvidence[0]?.epistemicClass ?? 'analytical_inference',
          reliabilityScore: ch.severity === 'fatal' ? 90 : 75,
        });
        edges.push({
          fromNodeId: riskNodeId,
          toNodeId: verdictNodeId,
          edgeType: ch.severity === 'fatal' ? 'contradicts' : 'challenges',
          rationale: ch.financialImplication,
        });
      }

      await upsertEvidenceGraphBatch(params.principal, nodes, edges);
    } catch {
      // Non-fatal graph logging safeguard
    }
  }

  return {
    executedAt: new Date().toISOString(),
    industry: params.industry,
    geography: params.geography,
    researchMode,
    investabilityVerdict,
    doNotInvest: investabilityVerdict === 'not_investable',
    priorConviction,
    revisedConviction,
    convictionDowngraded:
      investabilityVerdict === 'not_investable' ||
      investabilityVerdict === 'monitor_only' ||
      severeChallenges.length > 0,
    verdictRationale,
    fatalFlaws: fatalChallenges.map((f) => `[${f.pillar}] ${f.strongestCounterargument}`),
    challenges: finalState.challenges,
    financialDownsideStress: {
      stressedContributionMarginPct: finalState.stressedContributionMarginPct,
      stressedLtvToBlendedCac: finalState.stressedLtvToBlendedCac,
      stressedExpectedMoic: finalState.stressedExpectedMoic,
      downsideBreaksUnitEconomics: finalState.downsideBreaksUnitEconomics,
      downsideBreaksFundMath: finalState.downsideBreaksFundMath,
      stressAssumptionsUsed: finalState.stressAssumptionsUsed,
    },
    falsificationConditions: finalState.challenges.map((c) => c.falsificationCondition),
    loopTrace: bounded.trace,
    iterationsRun: bounded.iterationsRun,
    llmCounterAnalysis,
  };
}

/* -------------------------------------------------------------------------- */
/* Flagship V5 Mandatory 7-Point Devil's Advocate Review                      */
/* Runs BEFORE thesis finalization to stress-test conviction, expose bear     */
/* cases, link missing information to top VOI bottlenecks, and quantify       */
/* skepticism impact on the final investability verdict (zero fabrication).   */
/* -------------------------------------------------------------------------- */

function mapEpistemicToFourClass(cls?: string): EpistemicFourClassV5 {
  switch (cls) {
    case 'independently_verified_fact':
    case 'primary_source_statement':
      return 'verified_fact';
    case 'secondary_estimate':
    case 'company_reported_information':
    case 'founder_reported_information':
      return 'estimate';
    case 'user_provided_assumption':
    case 'hypothetical_scenario':
    case 'unknown_information':
      return 'assumption';
    case 'analytical_inference':
    default:
      return 'investment_opinion';
  }
}

export type BuildDevilsAdvocateParamsV5 = RunAssassinationParams & {
  assassination: ThesisAssassinationReportV4;
  voiPlan?: InformationValuePlanV4 | null;
  companies?: ScoredCompanyRecord[];
  mandateAlignment?: MandateAlignmentReportV5 | null;
};

export function buildDevilsAdvocateReviewV5(
  params: BuildDevilsAdvocateParamsV5
): DevilsAdvocateReviewV5 {
  const {
    industry,
    geography,
    assassination,
    compiledModel,
    marketSizing,
    unitEconomics,
    ventureReturns,
    fundParameters,
    researchPlan,
    retrievedSources = [],
    explicitRiskFlags = [],
    voiPlan,
    companies = [],
    mandateAlignment,
  } = params;

  const sym = fundParameters?.currencySymbol ?? (/\bindia\b/i.test(geography) ? '₹' : '$');
  const unit = fundParameters?.unitLabel ?? (/\bindia\b/i.test(geography) ? 'cr' : 'M');

  const fatalChallenges = assassination.challenges.filter((c) => c.severity === 'fatal');
  const severeChallenges = assassination.challenges.filter((c) => c.severity === 'severe');
  const unknownVars = compiledModel?.unknownVariables ?? [];
  const unknownVarsCount = compiledModel?.unknownVariablesCount ?? unknownVars.length;
  const stress = assassination.financialDownsideStress;

  // Scan retrieved sources for concrete contradicting / negative evidence
  const negativeSourceMatches: Array<{
    src: RetrievedSourceItemV4;
    label: string;
    severity: 'severe' | 'moderate';
  }> = [];
  for (const src of retrievedSources) {
    const hay = `${src.title} ${src.excerpt}`;
    for (const pat of NEGATIVE_SIGNAL_PATTERNS) {
      if (pat.regex.test(hay)) {
        negativeSourceMatches.push({ src, label: pat.label, severity: pat.severity });
        break;
      }
    }
  }

  const failedValidationChecks = (compiledModel?.validationChecks ?? []).filter(
    (chk) => !chk.passed || chk.severity === 'error'
  );

  const mandateVetoed = Boolean(
    mandateAlignment?.excludedByMandate || mandateAlignment?.alignmentVerdict === 'outside_mandate'
  );
  const mandateWeak = mandateAlignment?.alignmentVerdict === 'weak_mandate_fit';

  const fatalFlawsCount =
    fatalChallenges.length +
    (mandateAlignment?.excludedByMandate
      ? Math.max(1, mandateAlignment.exclusionReasons.length)
      : mandateAlignment?.alignmentVerdict === 'outside_mandate'
        ? 1
        : 0);

  const unresolvedContradictionsCount =
    negativeSourceMatches.length +
    explicitRiskFlags.length +
    failedValidationChecks.length +
    (mandateAlignment?.exclusionReasons.length ?? 0);

  const topVoiItems = voiPlan?.prioritizedQuestions ?? [];

  /* ---- Q1: Why should the VC NOT invest in this industry? ---- */
  const q1Reasons: string[] = [];
  if (mandateAlignment && (mandateVetoed || mandateWeak)) {
    q1Reasons.push(
      mandateAlignment.verdictOverrideReason ||
        `Mandate friction for ${mandateAlignment.fundName}: Fit ${mandateAlignment.overallFitScore}/100 (${mandateAlignment.alignmentVerdict.replace(/_/g, ' ')}).`
    );
  }
  if (fatalChallenges.length > 0) {
    q1Reasons.push(
      `Fatal structural flaw(s) detected: ${fatalChallenges.map((c) => `[${c.pillar}] ${c.strongestCounterargument}`).join(' ')}`
    );
  }
  if (severeChallenges.length > 0) {
    q1Reasons.push(
      `Top severe risk(s): ${severeChallenges.slice(0, 2).map((c) => `[${c.pillar}] ${c.strongestCounterargument}`).join(' ')}`
    );
  }
  if (stress.downsideBreaksUnitEconomics || stress.downsideBreaksFundMath) {
    q1Reasons.push(
      `Downside financial stress breaks underwriting: stressed CM ${stress.stressedContributionMarginPct !== null ? `${stress.stressedContributionMarginPct}%` : 'unknown'}, stressed blended LTV:CAC ${stress.stressedLtvToBlendedCac !== null ? `${stress.stressedLtvToBlendedCac.toFixed(2)}x` : 'unknown'}, stressed expected MOIC ${stress.stressedExpectedMoic !== null ? `${stress.stressedExpectedMoic.toFixed(2)}x` : 'unknown'}.`
    );
  }
  if (assassination.llmCounterAnalysis) {
    q1Reasons.push(`Adversarial counter-synthesis: ${assassination.llmCounterAnalysis}`);
  }
  if (q1Reasons.length === 0) {
    q1Reasons.push(
      assassination.challenges[0]?.strongestCounterargument ||
        `${industry} (${geography}) carries structural margin, incumbent copyability, and entry-price compression risks that remain unmitigated until audited cohort data is verified.`
    );
  }

  const q1Severity: DevilsAdvocateQuestionV5['severity'] =
    assassination.doNotInvest || mandateVetoed
      ? 'fatal'
      : severeChallenges.length > 0 || stress.downsideBreaksUnitEconomics || stress.downsideBreaksFundMath || mandateWeak
        ? 'severe'
        : 'moderate';

  const q1EvidenceIds = Array.from(
    new Set([
      ...fatalChallenges.map((c) => c.id),
      ...severeChallenges.slice(0, 3).map((c) => c.id),
      ...negativeSourceMatches.slice(0, 2).map((m) => m.src.id),
    ])
  );

  const q1: DevilsAdvocateQuestionV5 = {
    id: 'why_not_invest',
    question: `Why should ${mandateAlignment?.fundName || 'the VC'} NOT invest in ${industry} (${geography})?`,
    severity: q1Severity,
    answer: q1Reasons.join(' '),
    epistemicClass:
      fatalChallenges.some((c) => c.counterEvidence.some((e) => e.epistemicClass === 'primary_source_statement')) ||
      negativeSourceMatches.length > 0
        ? 'verified_fact'
        : stress.stressedExpectedMoic !== null || stress.stressedContributionMarginPct !== null
          ? 'estimate'
          : 'investment_opinion',
    supportingEvidenceIds: q1EvidenceIds,
    disconfirmationTrigger:
      fatalChallenges[0]?.falsificationCondition ||
      assassination.falsificationConditions[0] ||
      `Pass if audited cohort unit economics fail break-even or entry valuation compresses expected MOIC below fund hurdle.`,
    mitigationOrDiligenceAction:
      mandateVetoed
        ? `Respect fund mandate discipline (${mandateAlignment?.recommendedAction ?? 'pass_outside_mandate'}) — do not deploy partner time without formal LP/IC mandate amendment.`
        : severeChallenges[0]?.nextResearch ||
          'Close top VOI financial and cohort verification gates before advancing to term sheet.',
  };

  /* ---- Q2: What core assumptions could be wrong? ---- */
  const unverifiedScenarioInputs = (compiledModel?.inputs ?? [])
    .filter((i) => i.assumptionStatus === 'unknown' || i.assumptionStatus === 'explicit_scenario_assumption')
    .slice(0, 6);
  const topHypotheses = (researchPlan?.initialHypotheses ?? []).slice(0, 3);
  const q2Parts: string[] = [];
  if (unknownVarsCount > 0) {
    q2Parts.push(
      `${unknownVarsCount} core financial model input(s) remain explicitly UNKNOWN (zero hardcoded defaults): ${unknownVars.slice(0, 6).join(', ')}. Any thesis conviction implicitly assumes these resolve favorably.`
    );
  }
  if (unverifiedScenarioInputs.some((i) => i.assumptionStatus === 'explicit_scenario_assumption')) {
    const scenNames = unverifiedScenarioInputs
      .filter((i) => i.assumptionStatus === 'explicit_scenario_assumption')
      .map((i) => `${i.variableName}=${i.numericValue}${i.unit}`)
      .slice(0, 4);
    q2Parts.push(`Scenario-only assumptions not yet audited: ${scenNames.join(', ')}.`);
  }
  if (stress.stressAssumptionsUsed.length > 0) {
    q2Parts.push(`Deterministic sensitivity triggers tested: ${stress.stressAssumptionsUsed.join(' | ')}.`);
  }
  if (topHypotheses.length > 0) {
    q2Parts.push(
      `Unproven hypotheses exposed to falsification: ${topHypotheses.map((h) => `"${h.statement}" (falsified if: ${h.falsificationCondition})`).join('; ')}.`
    );
  }
  if (q2Parts.length === 0) {
    q2Parts.push(
      `Core underwriting assumptions around full-price cohort repeat, organic acquisition share, channel net realization, and exit multiples in ${industry} remain vulnerable to mean reversion.`
    );
  }

  const q2Severity: DevilsAdvocateQuestionV5['severity'] =
    fatalFlawsCount > 0 && stress.downsideBreaksUnitEconomics && stress.downsideBreaksFundMath
      ? 'fatal'
      : unknownVarsCount >= 6 || stress.downsideBreaksUnitEconomics || stress.downsideBreaksFundMath
        ? 'severe'
        : unknownVarsCount >= 2
          ? 'moderate'
          : 'watch';

  const q2: DevilsAdvocateQuestionV5 = {
    id: 'assumptions_wrong',
    question: `What core assumptions about ${industry} could be wrong?`,
    severity: q2Severity,
    answer: q2Parts.join(' '),
    epistemicClass: 'assumption',
    supportingEvidenceIds: Array.from(
      new Set([
        ...unverifiedScenarioInputs.slice(0, 4).map((i) => `var:${i.variableName}`),
        ...topHypotheses.map((h) => h.id),
      ])
    ),
    disconfirmationTrigger:
      topHypotheses[0]?.falsificationCondition ||
      'Disconfirmed if audited gross margin drops >= 10 pts, paid CAC inflates +40%, or 12m cohort repeat drops >= 30%.',
    mitigationOrDiligenceAction:
      'Replace every unknown/scenario input with bank-reconciled P&Ls, raw cohort CSVs, and channel settlement statements before pricing any deal.',
  };

  /* ---- Q3: Is the market genuinely venture-attractive or simply large? ---- */
  const hasCompiledMarket = Boolean(
    marketSizing && marketSizing.input.baseMarketRetailValue > 0 && (compiledModel?.sectionReadiness.marketSizing.computable ?? true)
  );
  const baseScen = hasCompiledMarket && marketSizing ? marketSizing.scenarios[1] : null;
  const hasCompiledUe = Boolean(
    unitEconomics && unitEconomics.input.netOrderValue > 0 && unitEconomics.input.grossMarginPct > 0
  );
  const targetRev = fundParameters?.targetRevenueScale ?? marketSizing?.input.targetBrandNetRevenue ?? 0;

  const q3Parts: string[] = [];
  if (baseScen && marketSizing) {
    q3Parts.push(
      `Headline ${marketSizing.input.horizonYear} retail TAM (${sym}${baseScen.tamHorizonRetail.toLocaleString()} ${unit}) shrinks to ${sym}${baseScen.samHorizonRetail.toLocaleString()} ${unit} addressable SAM and ${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit} realistic base leader net-revenue SOM after applying ${baseScen.brandNetRealisationPct}% net realization.`
    );
    q3Parts.push(
      `Reaching a ${sym}${targetRev.toLocaleString()} ${unit} target requires ${baseScen.shareSamLikeForLikePct}% like-for-like share of addressable SAM${baseScen.shareSamLikeForLikePct > 35 ? ' — structurally unrealistic without monopoly share' : ''}.`
    );
  } else {
    q3Parts.push(
      `Addressable SAM and leader SOM for ${industry} (${geography}) are currently UNVERIFIED (unknown — zero hardcoded TAM defaults). A large colloquial category narrative is NOT proof of a venture-attractive profit pool after trade margins, channel take-rates, and buyer willingness-to-pay walls.`
    );
  }
  if (hasCompiledUe && unitEconomics) {
    q3Parts.push(
      `Compiled unit contribution is ${unitEconomics.contributionMarginPct}% (${unitEconomics.ltvToBlendedCac.toFixed(2)}x blended LTV:CAC), compressing to ${stress.stressedContributionMarginPct ?? 'n/a'}% CM and ${stress.stressedLtvToBlendedCac?.toFixed(2) ?? 'n/a'}x LTV:CAC under downside stress.`
    );
  } else {
    q3Parts.push(
      'Unit contribution and repeat retention are unverified, meaning growth could still be unprofitable GMV rather than compounding enterprise value.'
    );
  }
  if (ventureReturns) {
    q3Parts.push(
      `Deterministic 6-outcome venture math yields ${ventureReturns.expectedMoic.toFixed(2)}x base weighted MOIC at ${sym}${ventureReturns.input.entryPostMoney} ${unit} entry (downside stress: ${stress.stressedExpectedMoic !== null ? `${stress.stressedExpectedMoic.toFixed(2)}x` : 'n/a'}).`
    );
  }

  const shareSamFatal = Boolean(baseScen && baseScen.shareSamLikeForLikePct > 75);
  const shareSamStretched = Boolean(baseScen && baseScen.shareSamLikeForLikePct > 35 && !shareSamFatal);
  const q3Severity: DevilsAdvocateQuestionV5['severity'] =
    shareSamFatal || (ventureReturns && ventureReturns.expectedMoic < 1.3)
      ? 'fatal'
      : !hasCompiledMarket || !hasCompiledUe || shareSamStretched || stress.downsideBreaksFundMath
        ? 'severe'
        : 'moderate';

  const q3: DevilsAdvocateQuestionV5 = {
    id: 'attractive_vs_large',
    question: `Is ${industry} (${geography}) genuinely venture-attractive or simply a large low-margin market?`,
    severity: q3Severity,
    answer: q3Parts.join(' '),
    epistemicClass: baseScen ? 'estimate' : 'investment_opinion',
    supportingEvidenceIds: Array.from(
      new Set(
        assassination.challenges
          .filter((c) => c.pillar === 'market_size' || c.pillar === 'venture_returns' || c.pillar === 'distribution_margin')
          .map((c) => c.id)
      )
    ),
    disconfirmationTrigger:
      'Disconfirmed if bottom-up addressable SAM cannot yield a profitable category leader with >= 3.0x blended LTV:CAC and >= 2.2x probability-weighted MOIC at mandate entry pricing.',
    mitigationOrDiligenceAction:
      'Triangulate bottom-up buyer count × verified annual spend net of channel take-rates and enforce a strict entry valuation cap.',
  };

  /* ---- Q4: Are the shortlisted startups truly venture-scale opportunities? ---- */
  const q4Parts: string[] = [];
  let q4Severity: DevilsAdvocateQuestionV5['severity'];
  let q4Epistemic: EpistemicFourClassV5;

  if (companies.length === 0) {
    q4Parts.push(
      `ZERO real startups were resolved for ${industry} (${geography}) from active permitted sources (strict zero-fabrication policy). Without real, audited companies demonstrating commercial pull and unit economics, venture-scale investability cannot be asserted.`
    );
    const unconnected = researchPlan?.sourcePlan.unconnectedLicensedProviders.map((u) => u.providerKey).slice(0, 4) ?? [];
    if (unconnected.length > 0) {
      q4Parts.push(`Note: licensed private databases (${unconnected.join(', ')}) are unconnected in this environment.`);
    }
    q4Severity = 'severe';
    q4Epistemic = 'assumption';
  } else {
    const shortlisted = companies.filter(
      (c) => c.funnelStatus === 'diligence_priority' || c.funnelStatus === 'shortlist'
    );
    const topSet = (shortlisted.length > 0 ? shortlisted : companies).slice(0, 3);
    const avgKnown = Math.round(
      topSet.reduce((acc, c) => acc + c.knownWeightPct, 0) / Math.max(1, topSet.length)
    );
    const avgBandWidth = Math.round(
      topSet.reduce((acc, c) => acc + (c.maxScore - c.minScore), 0) / Math.max(1, topSet.length)
    );
    q4Parts.push(
      `Across ${companies.length} real discovered company(ies), top candidates (${topSet.map((c) => `${c.companyName} [${c.stage}, centre ${c.centreScore}, range ${c.minScore}–${c.maxScore}, ${c.knownWeightPct}% known]`).join('; ')}) average only ${avgKnown}% verified rubric weight with a ${avgBandWidth}-point score uncertainty spread.`
    );
    q4Parts.push(
      `Current shortlist establishes diligence order ONLY — audited net revenue, repeat retention, and live cap-table terms remain unverified, so none are yet proven paths to ${sym}${targetRev.toLocaleString()} ${unit} scale.`
    );
    const stageDim = mandateAlignment?.dimensionChecks.find((d) => d.dimension === 'stage');
    if (stageDim && stageDim.status === 'misaligned') {
      q4Parts.push(`Mandate stage warning: ${stageDim.impactOnVerdict}`);
    }
    q4Severity =
      avgKnown < 35 || stageDim?.status === 'misaligned'
        ? 'severe'
        : avgKnown < 65
          ? 'moderate'
          : 'watch';
    q4Epistemic = avgKnown >= 50 ? 'estimate' : 'assumption';
  }

  const q4: DevilsAdvocateQuestionV5 = {
    id: 'venture_scale_startups',
    question: `Are the shortlisted ${industry} startups truly venture-scale opportunities?`,
    severity: q4Severity,
    answer: q4Parts.join(' '),
    epistemicClass: q4Epistemic,
    supportingEvidenceIds: companies.slice(0, 4).map((c) => c.id),
    disconfirmationTrigger:
      'Pass on individual candidates if audited net revenue lags reported GMV materially, gross margin misses floor, or founder/customer backchannels expose execution gaps.',
    mitigationOrDiligenceAction:
      companies.length > 0
        ? `Send standardized Item #1 financial & cohort data requests simultaneously to ${companies.slice(0, 2).map((c) => c.companyName).join(' and ')} to collapse uncertainty bands.`
        : 'Ingest curated operator referral lists, CSV/URL candidate pipelines, or connect licensed private-market registries.',
  };

  /* ---- Q5: What concrete evidence contradicts the investment thesis? ---- */
  const q5Parts: string[] = [];
  const q5EvidenceIds: string[] = [];

  if (mandateAlignment?.excludedByMandate) {
    q5Parts.push(`Mandate Exclusion Contradiction: ${mandateAlignment.exclusionReasons.join(' | ')}.`);
  }
  if (explicitRiskFlags.length > 0) {
    q5Parts.push(
      `Explicit Primary Risk Flag(s) (${explicitRiskFlags.length}): ${explicitRiskFlags.slice(0, 3).map((f) => `[${f.severity.toUpperCase()} · ${f.pillar}] ${f.counterEvidenceSummary} (${f.source})`).join(' | ')}.`
    );
  }
  if (negativeSourceMatches.length > 0) {
    q5Parts.push(
      `External Counter-Evidence Retrieved (${negativeSourceMatches.length} source(s)): ${negativeSourceMatches.slice(0, 3).map((m) => `[${m.label}] ${m.src.publisher} (${m.src.publishedDate}): "${m.src.title}"`).join(' ; ')}.`
    );
    q5EvidenceIds.push(...negativeSourceMatches.slice(0, 4).map((m) => m.src.id));
  }
  if (failedValidationChecks.length > 0) {
    q5Parts.push(
      `Financial Compiler Validation Alert(s): ${failedValidationChecks.map((c) => `${c.label}: ${c.detail}`).join(' ; ')}.`
    );
  }
  if (q5Parts.length === 0) {
    q5Parts.push(
      `Zero external negative/enforcement filings were retrieved across ${retrievedSources.length} canonical source(s) in this run — absence of retrieved counter-evidence is NOT proof of absence. Structural contradictions remain active via deterministic stress tests (${stress.downsideBreaksUnitEconomics ? 'unit economics break under downside stress' : 'unit economics unverified/sensitive'}; ${stress.downsideBreaksFundMath ? 'fund return math breaks under +40% entry / -25% multiple stress' : 'entry valuation sensitivity remains tight'}).`
    );
  }
  for (const ch of assassination.challenges) {
    if (ch.id === 'assn_retrieved_counter_evidence' || ch.id.startsWith('assn_explicit_')) {
      q5EvidenceIds.push(ch.id);
    }
  }

  const q5Severity: DevilsAdvocateQuestionV5['severity'] =
    mandateAlignment?.excludedByMandate || explicitRiskFlags.some((f) => f.severity === 'fatal')
      ? 'fatal'
      : negativeSourceMatches.some((m) => m.severity === 'severe') ||
          explicitRiskFlags.length > 0 ||
          failedValidationChecks.length > 0
        ? 'severe'
        : 'moderate';

  const q5: DevilsAdvocateQuestionV5 = {
    id: 'contradicting_evidence',
    question: `What concrete evidence contradicts the ${industry} investment thesis?`,
    severity: q5Severity,
    answer: q5Parts.join(' '),
    epistemicClass:
      negativeSourceMatches.length > 0 || explicitRiskFlags.length > 0
        ? 'verified_fact'
        : mapEpistemicToFourClass(assassination.challenges[0]?.counterEvidence[0]?.epistemicClass),
    supportingEvidenceIds: Array.from(new Set(q5EvidenceIds)),
    disconfirmationTrigger:
      'Escalate immediately to DO NOT INVEST if any regulatory enforcement action, recall, or audited peer margin collapse proves structural unprofitability.',
    mitigationOrDiligenceAction:
      'Run targeted counter-evidence checks across regulatory enforcement dockets, failed category peer post-mortems, and churned customer interviews.',
  };

  /* ---- Q6: What would an experienced Investment Committee question hardest? ---- */
  const grillingList: string[] = [];
  if (mandateAlignment?.tailoredIcFocusPoints?.length) {
    grillingList.push(...mandateAlignment.tailoredIcFocusPoints.slice(0, 2));
  }
  const topChallenges = [...fatalChallenges, ...severeChallenges, ...assassination.challenges]
    .filter((ch, idx, arr) => arr.findIndex((x) => x.id === ch.id) === idx)
    .slice(0, 3);
  for (const ch of topChallenges) {
    grillingList.push(`[${ch.pillar.replace(/_/g, ' ')}] ${ch.strongestCounterargument}`);
  }
  const uniqueGrilling = Array.from(new Set(grillingList)).slice(0, 4);

  const q6Severity: DevilsAdvocateQuestionV5['severity'] =
    fatalFlawsCount > 0 || mandateVetoed ? 'fatal' : severeChallenges.length > 0 ? 'severe' : 'moderate';

  const q6: DevilsAdvocateQuestionV5 = {
    id: 'ic_grilling_questions',
    question: `What will an experienced Investment Committee grill hardest on ${industry}?`,
    severity: q6Severity,
    answer: `Partner IC debate will center on ${uniqueGrilling.length} core pressure points: ${uniqueGrilling.map((g, i) => `(${i + 1}) ${g}`).join(' ')}`,
    epistemicClass: 'investment_opinion',
    supportingEvidenceIds: topChallenges.map((c) => c.id),
    disconfirmationTrigger:
      'IC should reject advancement if deal team cannot defend entry pricing, gross margin floor, and repeat durability with primary audited artifacts.',
    mitigationOrDiligenceAction:
      'Prepare audited sensitivity bridges (entry valuation × dilution, discount × CAC) and primary customer/distributor reference transcripts ahead of IC.',
  };

  /* ---- Q7: What critical information is still missing (linked to top VOI bottlenecks)? ---- */
  const q7Parts: string[] = [];
  if (topVoiItems.length > 0) {
    q7Parts.push(
      `${voiPlan?.topDecisionBottleneck || `Top VOI bottleneck: ${topVoiItems[0].question}`} Top ${Math.min(3, topVoiItems.length)} Value-of-Information diligence priorities: ${topVoiItems
        .slice(0, 3)
        .map(
          (item) =>
            `#${item.rank} [VOI ${item.voiScore}, ${item.recommendedChannel}] ${item.question} (Required: ${item.requiredDocument})`
        )
        .join(' ; ')}.`
    );
  } else if (unknownVarsCount > 0) {
    q7Parts.push(
      `${unknownVarsCount} compiled financial model variable(s) remain unverified (${unknownVars.slice(0, 5).join(', ')}).`
    );
  } else {
    q7Parts.push(
      `Primary customer willingness-to-pay surveys, founder back-channel references, and cap-table/round terms remain open diligence items in ${industry}.`
    );
  }
  const unconnectedCount = researchPlan?.sourcePlan.unconnectedLicensedProviders.length ?? 0;
  if (unconnectedCount > 0) {
    q7Parts.push(
      `${unconnectedCount} licensed private-market provider(s) (${researchPlan!.sourcePlan.unconnectedLicensedProviders.slice(0, 3).map((u) => u.providerKey).join(', ')}) remain unconnected, creating blind spots for stealth/private filings.`
    );
  }

  const q7Severity: DevilsAdvocateQuestionV5['severity'] =
    unknownVarsCount >= 6 || (topVoiItems[0]?.voiScore ?? 0) >= 25
      ? 'severe'
      : unknownVarsCount >= 1 || topVoiItems.length > 0
        ? 'moderate'
        : 'watch';

  const q7: DevilsAdvocateQuestionV5 = {
    id: 'missing_information',
    question: `What critical information is still missing before committing capital in ${industry}?`,
    severity: q7Severity,
    answer: q7Parts.join(' '),
    epistemicClass: 'assumption',
    supportingEvidenceIds: topVoiItems.slice(0, 4).map((v) => v.id),
    disconfirmationTrigger:
      'Hold capital commitment until the top 3 VOI diligence items are closed via primary documents and independent verification.',
    mitigationOrDiligenceAction:
      voiPlan?.requiredDocuments.slice(0, 3).join('; ') ||
      'Request audited SKU/account P&L, raw 18-month cohort CSV, and cap table.',
  };

  const sevenPointChallenge: DevilsAdvocateQuestionV5[] = [q1, q2, q3, q4, q5, q6, q7];

  /* ---- Compute Overall Skepticism Score (0..100) & Verdict Impact ---- */
  let rawSkepticism = 28;
  rawSkepticism += fatalFlawsCount * 20;
  rawSkepticism += severeChallenges.length * 9;
  if (stress.downsideBreaksUnitEconomics) rawSkepticism += 12;
  if (stress.downsideBreaksFundMath) rawSkepticism += 12;
  rawSkepticism += Math.min(16, Math.round(unknownVarsCount * 1.4));
  if (companies.length === 0) rawSkepticism += 8;
  rawSkepticism += Math.min(12, unresolvedContradictionsCount * 4);
  if (mandateAlignment?.excludedByMandate) {
    rawSkepticism = Math.max(rawSkepticism + 24, 86);
  } else if (mandateAlignment?.alignmentVerdict === 'outside_mandate') {
    rawSkepticism = Math.max(rawSkepticism + 18, 78);
  } else if (mandateAlignment?.alignmentVerdict === 'weak_mandate_fit') {
    rawSkepticism += 10;
  }

  const overallSkepticismScore = Math.max(15, Math.min(100, Math.round(rawSkepticism)));

  let verdictImpact: DevilsAdvocateReviewV5['verdictImpact'];
  if (assassination.investabilityVerdict === 'not_investable' || mandateVetoed) {
    verdictImpact = 'downgraded_to_not_investable';
  } else if (assassination.investabilityVerdict === 'monitor_only' || mandateWeak) {
    verdictImpact = 'capped_at_monitor_only';
  } else if (
    assassination.investabilityVerdict === 'investable_conditional' ||
    mandateAlignment?.alignmentVerdict === 'conditional_mandate_fit'
  ) {
    verdictImpact = 'conditional_with_gates';
  } else {
    verdictImpact = 'survived_challenge';
  }

  const executiveBearSummary = [
    `Devil's Advocate Skepticism: ${overallSkepticismScore}/100 (${verdictImpact.replace(/_/g, ' ')}) across ${industry} (${geography}) with ${fatalFlawsCount} fatal flaw(s), ${severeChallenges.length} severe risk(s), and ${unresolvedContradictionsCount} contradicting signal(s).`,
    mandateVetoed && mandateAlignment
      ? `Mandate Veto (${mandateAlignment.fundName}, Fit ${mandateAlignment.overallFitScore}/100): ${mandateAlignment.verdictOverrideReason || mandateAlignment.partnerHeadline}`
      : `Primary structural bear case: ${fatalChallenges[0]?.strongestCounterargument || severeChallenges[0]?.strongestCounterargument || assassination.verdictRationale}`,
    topVoiItems[0]
      ? `Highest-leverage unresolved bottleneck: ${topVoiItems[0].question} (VOI ${topVoiItems[0].voiScore}, via ${topVoiItems[0].recommendedChannel}).`
      : `Close all ${unknownVarsCount} unknown model input(s) via primary diligence before underwriting.`,
  ].join(' ');

  return {
    generatedAt: new Date().toISOString(),
    industry,
    geography,
    overallSkepticismScore,
    verdictImpact,
    sevenPointChallenge,
    fatalFlawsCount,
    unresolvedContradictionsCount,
    executiveBearSummary,
  };
}

/* -------------------------------------------------------------------------- */
/* Feature #3: Optional Live Gemini Grounding Pass for Devil's Advocate V5    */
/* -------------------------------------------------------------------------- */

export interface EnrichDevilsAdvocateParamsV5 {
  industry: string;
  geography: string;
  assassination?: ThesisAssassinationReportV4;
  retrievedSources?: RetrievedSourceItemV4[];
  evidenceRegister?: Array<{ id: string; claim: string; tag: string; source: string }>;
  disableLiveLlm?: boolean;
  timeoutMs?: number;
  onUsage?: (usage: {
    provider: 'gemini_direct' | 'openrouter_google';
    modelUsed: string;
    promptTokens: number;
    completionTokens: number;
  }) => void;
}

function extractBalancedJsonFromLlm(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1].trim() : trimmed;
  const start = body.indexOf('{');
  if (start === -1) return body;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < body.length; i += 1) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return body.slice(start, i + 1);
    }
  }
  return body.slice(start);
}

function stripUngroundedCitations(text: string, validIds: Set<string>): string {
  return text
    .replace(/\[((?:EV|ev|src|assn)[-_A-Za-z0-9]+(?:\s*,\s*(?:EV|ev|src|assn)[-_A-Za-z0-9]+)*)\]/g, (_full, inner: string) => {
      const kept = inner
        .split(',')
        .map((t) => t.trim())
        .filter((id) => validIds.has(id));
      return kept.length > 0 ? `[${kept.join(', ')}]` : '';
    })
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

/**
 * Optional live Google Gemini grounding pass for the 7-point Devil's Advocate Review.
 * Primary: Google AI Studio Direct (gemini-3.5-flash). Secondary fallback: Google-only OpenRouter.
 * Sharpens the 7 Devil's Advocate answers & executiveBearSummary strictly grounded in retrieved
 * challenges/evidence (ZERO invented figures; strictly preserves all 7 IDs, overallSkepticismScore,
 * fatalFlawsCount, unresolvedContradictionsCount, and verdictImpact invariants!).
 * Returns baseReview untouched on offline mode, missing keys, timeout, or invalid JSON.
 */
export async function enrichDevilsAdvocateWithGeminiV5(
  baseReview: DevilsAdvocateReviewV5,
  params: EnrichDevilsAdvocateParamsV5
): Promise<DevilsAdvocateReviewV5> {
  if (
    params.disableLiveLlm === true ||
    (!isGeminiDirectConfigured() && !isOpenRouterConfigured())
  ) {
    return baseReview;
  }

  const validIds = new Set<string>();
  for (const q of baseReview.sevenPointChallenge) {
    for (const id of q.supportingEvidenceIds) validIds.add(id);
  }
  for (const ch of params.assassination?.challenges ?? []) validIds.add(ch.id);
  for (const s of params.retrievedSources ?? []) validIds.add(s.id);
  for (const ev of params.evidenceRegister ?? []) validIds.add(ev.id);

  const challengeSummary = (params.assassination?.challenges ?? [])
    .slice(0, 8)
    .map(
      (c) =>
        `[${c.id}] (${c.severity.toUpperCase()} · ${c.pillar}): ${c.strongestCounterargument.slice(0, 220)}`
    )
    .join('\n');

  const sourceSummary = (params.retrievedSources ?? [])
    .slice(0, 8)
    .map((s) => `[${s.id}] ${s.publisher} (${s.publishedDate}): ${s.title} — ${s.excerpt.slice(0, 180)}`)
    .join('\n');

  const evidenceSummary = (params.evidenceRegister ?? [])
    .slice(0, 10)
    .map((e) => `[${e.id}] (${e.tag}, ${e.source}): ${e.claim.slice(0, 180)}`)
    .join('\n');

  const baseQuestionsBlock = baseReview.sevenPointChallenge
    .map((q) => `- ${q.id} (${q.severity}): ${q.answer.slice(0, 320)}`)
    .join('\n');

  const systemPrompt = [
    'You are an institutional VC Investment Committee Devil\'s Advocate partner stress-testing a sector thesis.',
    'STRICT ZERO-FABRICATION & INVARIANT RULES:',
    '1. Sharpen each of the 7 Devil\'s Advocate answers and executiveBearSummary using ONLY the deterministic challenges, stress results, and retrieved evidence below.',
    '2. NEVER invent statistics, percentages, valuations, multiples, startups, or unprovided citation IDs.',
    `3. Maintain full alignment with the deterministic verdictImpact="${baseReview.verdictImpact}", skepticism=${baseReview.overallSkepticismScore}/100, and fatalFlawsCount=${baseReview.fatalFlawsCount}. Do NOT soften fatal flaws.`,
    'Return ONLY valid compact JSON with exact keys:',
    '{"executiveBearSummary": string, "answers": {"why_not_invest": string, "assumptions_wrong": string, "attractive_vs_large": string, "venture_scale_startups": string, "contradicting_evidence": string, "ic_grilling_questions": string, "missing_information": string}}',
  ].join('\n');

  const userPrompt = [
    `Industry: ${params.industry} (${params.geography})`,
    `Deterministic Baseline Summary: ${baseReview.executiveBearSummary}`,
    `Current 7-Point Answers:\n${baseQuestionsBlock}`,
    challengeSummary ? `Assassination Challenges:\n${challengeSummary}` : '',
    sourceSummary ? `Retrieved External Sources:\n${sourceSummary}` : '',
    evidenceSummary ? `Evidence Register:\n${evidenceSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const timeoutMs = Math.max(2_000, Math.min(15_000, params.timeoutMs ?? 12_000));
  let rawText: string | undefined;

  if (isGeminiDirectConfigured()) {
    const direct = await callGeminiDirect({
      model: VERIFIED_GEMINI_DIRECT_MODELS.default,
      tier: 'default',
      systemPrompt,
      userPrompt,
      temperature: 0.15,
      maxTokens: 1500,
      jsonMode: true,
      timeoutMs,
    });
    if (direct.ok && direct.text) {
      rawText = direct.text;
      if (params.onUsage && direct.usage) {
        params.onUsage({
          provider: 'gemini_direct',
          modelUsed: direct.modelUsed,
          promptTokens: direct.usage.promptTokens,
          completionTokens: direct.usage.completionTokens,
        });
      }
    }
  }

  if (!rawText && isOpenRouterConfigured()) {
    const orCall = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      tier: 'default',
      systemPrompt,
      userPrompt,
      temperature: 0.15,
      maxTokens: 1500,
      jsonMode: true,
      timeoutMs: Math.min(timeoutMs, 10_000),
    });
    if (orCall.ok && orCall.text) {
      rawText = orCall.text;
      if (params.onUsage && orCall.usage) {
        params.onUsage({
          provider: 'openrouter_google',
          modelUsed: orCall.modelUsed,
          promptTokens: orCall.usage.promptTokens,
          completionTokens: orCall.usage.completionTokens,
        });
      }
    }
  }

  if (!rawText) {
    return baseReview;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractBalancedJsonFromLlm(rawText));
  } catch {
    return baseReview;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return baseReview;
  }

  const obj = parsed as Record<string, unknown>;
  let anyUpdated = false;

  let nextExecutiveBearSummary = baseReview.executiveBearSummary;
  if (typeof obj.executiveBearSummary === 'string') {
    const clean = stripUngroundedCitations(obj.executiveBearSummary.trim(), validIds);
    if (clean.length >= 40 && clean.length <= 950) {
      nextExecutiveBearSummary = clean;
      anyUpdated = true;
    }
  }

  const answersMap =
    obj.answers && typeof obj.answers === 'object' && !Array.isArray(obj.answers)
      ? (obj.answers as Record<string, unknown>)
      : null;

  // Strictly preserve all 7 canonical IDs, order, severity, epistemicClass & deterministic invariants!
  const nextChallenge: DevilsAdvocateQuestionV5[] = baseReview.sevenPointChallenge.map((item) => {
    const candidate = answersMap?.[item.id];
    if (typeof candidate === 'string') {
      const clean = stripUngroundedCitations(candidate.trim(), validIds);
      if (clean.length >= 30 && clean.length <= 1200) {
        anyUpdated = true;
        return {
          ...item,
          answer: clean,
        };
      }
    }
    return item;
  });

  if (!anyUpdated) {
    return baseReview;
  }

  return {
    ...baseReview,
    // Explicitly preserve all deterministic invariants
    overallSkepticismScore: baseReview.overallSkepticismScore,
    verdictImpact: baseReview.verdictImpact,
    fatalFlawsCount: baseReview.fatalFlawsCount,
    unresolvedContradictionsCount: baseReview.unresolvedContradictionsCount,
    sevenPointChallenge: nextChallenge,
    executiveBearSummary: nextExecutiveBearSummary,
  };
}
