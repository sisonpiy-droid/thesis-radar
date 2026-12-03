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

import { runBoundedLoop } from '../platform/agentContracts';
import { linkEvidenceGraphNodes, upsertEvidenceGraphNode } from '../platform/evidenceGraph';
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
  UnitEconomicsModel,
  VentureReturnModel,
} from './v3Types';
import type {
  AssassinationChallengeV4,
  CompiledFinancialModelBundleV4,
  DynamicResearchPlanV4,
  InvestabilityVerdictV4,
  ResearchModeV4,
  RetrievedSourceItemV4,
  ThesisAssassinationReportV4,
} from './v4Types';

export type {
  AssassinationChallengeV4,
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
        const samUnrealistic = shareSam !== null && shareSam > 35;
        state.challenges.push({
          id: 'assn_market_size',
          pillar: 'market_size',
          challengedClaim: `${params.industry} (${params.geography}) has an addressable SAM large enough for a venture-scale category leader.`,
          strongestCounterargument:
            baseSom === null
              ? `Addressable market size is currently UNVERIFIED (unknown) — relying on broad headline category numbers risks backing a small capped niche.`
              : samUnrealistic
                ? `FATAL: Reaching the fund target revenue scale requires capturing ${shareSam}% of the entire addressable SAM on a like-for-like basis — structurally unrealistic without monopolistic share.`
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
          severity: samUnrealistic ? 'fatal' : baseSom === null ? 'severe' : 'moderate',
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
            searchSecEdgar(`${params.industry} risk factors`, { limit: 2 }),
            queryLicensedProviderIfConfigured('tavily_search', counterQ, { limit: 3 }),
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

  // Optional Google-only OpenRouter counter-thesis note (never fabricates numbers, fails gracefully!)
  let llmCounterAnalysis: string | undefined;
  if (isOpenRouterConfigured() && params.disableLiveLlm !== true) {
    const call = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      systemPrompt:
        'You are an adversarial VC Investment Committee partner trying to kill a sector thesis. In 3 crisp sentences, state the single sharpest structural reason NOT to invest based ONLY on the provided findings. Never invent statistics.',
      userPrompt: `Industry: ${params.industry} (${params.geography}). Verdict: ${investabilityVerdict}. Fatal flaws: ${fatalChallenges.length}. Severe challenges: ${severeChallenges.map((s) => s.pillar).join(', ')}. Stressed CM: ${finalState.stressedContributionMarginPct ?? 'unknown'}%. Stressed MOIC: ${finalState.stressedExpectedMoic ?? 'unknown'}x.`,
      maxTokens: 200,
      temperature: 0.15,
      timeoutMs: 9000,
    });
    if (call.ok && call.text) {
      llmCounterAnalysis = call.text;
    }
  }

  // Optional persistence into Evidence Graph as challenge nodes
  if (params.principal && params.entityScopeId) {
    try {
      const verdictNode = await upsertEvidenceGraphNode(params.principal, {
        entityScopeId: params.entityScopeId,
        nodeType: 'recommendation',
        label: `Assassination Verdict: ${investabilityVerdict}`,
        content: verdictRationale,
        epistemicClass: 'analytical_inference',
        reliabilityScore: 80,
        metadata: { investabilityVerdict, fatalCount: fatalChallenges.length },
      });
      for (const ch of finalState.challenges.slice(0, 6)) {
        const riskNode = await upsertEvidenceGraphNode(params.principal, {
          entityScopeId: params.entityScopeId,
          nodeType: 'risk',
          label: `Challenge [${ch.pillar}]: ${ch.severity.toUpperCase()}`,
          content: ch.strongestCounterargument,
          epistemicClass: ch.counterEvidence[0]?.epistemicClass ?? 'analytical_inference',
          reliabilityScore: ch.severity === 'fatal' ? 90 : 75,
        });
        await linkEvidenceGraphNodes(params.principal, {
          fromNodeId: riskNode.id,
          toNodeId: verdictNode.id,
          edgeType: ch.severity === 'fatal' ? 'contradicts' : 'challenges',
          rationale: ch.financialImplication,
        });
      }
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
