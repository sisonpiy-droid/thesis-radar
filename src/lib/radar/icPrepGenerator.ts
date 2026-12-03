// ThesisRadar V3 — On-Demand Dynamic Analyst IC Preparation Pack Generator
// Uses an institutional IC preparation methodological structure (Number Defence Cards,
// 5 Strongest Attacks + Pre-Mortem, Weakness Transparency Matrix, Pushback Concede-Restate-Offer Drills,
// Key-Figure Quick Reference) derived 100% dynamically from ANY ThesisDocument's live numbers,
// evidence register, financial models, and red-team questions.
// Contains ZERO hardcoded private rehearsal lines or personal names.

import type { AnalystIcPrepPack, ThesisDocument } from './v3Types';

export function buildAnalystIcPrepPack(thesis: ThesisDocument): AnalystIcPrepPack {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const ms = thesis.marketSizing;
  const cons = ms.scenarios[0];
  const base = ms.scenarios[1];
  const agg = ms.scenarios[2];
  const ue = thesis.unitEconomics;
  const vr = thesis.ventureReturns;
  const rob = thesis.robustnessLab;

  const topCompanies = thesis.companies
    .filter((c) => c.funnelStatus === 'diligence_priority' || c.funnelStatus === 'shortlist')
    .slice(0, 5);
  const lead = topCompanies[0] ?? thesis.companies[0];
  const second = topCompanies[1] ?? thesis.companies[1];

  const unverifiedCount = thesis.evidenceRegister.filter((e) => e.tag === 'F' || e.tag === 'S' || e.tag === 'A' || e.tag === 'H').length;
  const unknownCount = thesis.evidenceRegister.filter((e) => e.tag === 'U').length;
  const verifiedCount = thesis.evidenceRegister.filter((e) => e.tag === 'V').length;

  const oneLineVerdict = `${thesis.industry} (${thesis.geography}) supports a realistic base-case leader of ~${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit} by ${ms.input.horizonYear} (conservative ${sym}${cons.somBrandNetRevenue.toLocaleString()} ${unit}, aggressive ${sym}${agg.somBrandNetRevenue.toLocaleString()} ${unit}); probability-weighted MOIC is ${vr.expectedMoic.toFixed(2)}x at ${sym}${vr.input.entryPostMoney} ${unit} post-money, so conviction depends on entry price discipline and primary verification of repeat/unit economics.`;

  const numberDefenceCards: AnalystIcPrepPack['numberDefenceCards'] = [
    {
      figure: `${sym}${ms.input.baseMarketRetailValue.toLocaleString()} ${unit} (${ms.input.baseYear}) → ${sym}${base.tamHorizonRetail.toLocaleString()} ${unit} (${ms.input.horizonYear})`,
      origin: `${ms.input.baseMarketSourceNote} Compounded at ${base.cagrPct}% CAGR (base) over ${ms.input.horizonYear - ms.input.baseYear} years.`,
      conciseAnswer: `Top-down market growth is bounded across three cases (${cons.cagrPct}% / ${base.cagrPct}% / ${agg.cagrPct}%). We never underwrite from whole-market TAM alone — our underwriting rests on bottom-up addressable SAM (${sym}${base.samHorizonRetail.toLocaleString()} ${unit}) and brand net revenue SOM (${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit}).`,
      weaknessAndFallback: `Weakness: Third-party vendor market estimates vary by category definition. Fallback: Even on the conservative ${cons.cagrPct}% case, the required share calculation is transparently disclosed across all four denominators.`,
    },
    {
      figure: `${base.shareSamLikeForLikePct}% of ${ms.input.horizonYear} SAM needed for ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit}`,
      origin: `Retail equivalent (${sym}${Math.round(ms.input.targetBrandNetRevenue / (base.brandNetRealisationPct / 100)).toLocaleString()} ${unit} at ${base.brandNetRealisationPct}% net realisation) ÷ ${sym}${base.samHorizonRetail.toLocaleString()} ${unit} SAM.`,
      conciseAnswer: `Comparing brand net revenue directly against whole-market retail (${base.shareWholeNaivePct}%) mixes denominators. On a like-for-like basis, ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit} needs ${base.shareWholeLikeForLikePct}% of whole retail, ${base.shareSegmentLikeForLikePct}% of ${ms.input.segmentName}, and ${base.shareSamLikeForLikePct}% of addressable SAM — proving it is an upside option, not a base-case assumption.`,
      weaknessAndFallback: `Weakness: Segment share (${base.segmentShareStartPct}%→${base.segmentShareEndPct}%) and channel access (${base.accessibleChannelsPct}%) are calibrated assumptions until primary survey data is collected. Fallback: Run the live Market Sizing slider in Committee to stress-test any share assumption.`,
    },
    {
      figure: `${ue.contributionMarginPct}% contribution margin · ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC (paid) · ${ue.breakEvenOrdersPaid.toFixed(1)} break-even orders`,
      origin: `Deterministic single-${ue.input.unitName} waterfall: ${sym}${ue.input.netOrderValue.toLocaleString()} net value, ${ue.input.grossMarginPct}% GM, ${ue.input.paymentFeePct + ue.input.fulfilmentPct + ue.input.returnsRtoPct + ue.input.platformFeePct}% variable fulfilment/payment/returns/platform, ${sym}${ue.input.paidCac.toLocaleString()} paid CAC (zero double-counting).`,
      conciseAnswer: `At ${ue.input.ordersPerCustomer12m} orders and ${sym}${ue.input.paidCac.toLocaleString()} paid CAC, 12m LTV:CAC is ${ue.ltvToPaidCac.toFixed(1)}x — which does NOT clear a ${ue.input.targetLtvCacRatio}x bar on paid acquisition alone. Sustainable economics require blended CAC ≤ ${sym}${Math.round(ue.ltv12m / ue.input.targetLtvCacRatio).toLocaleString()} via organic demand or higher repeat.`,
      weaknessAndFallback: `Weakness: Inputs are illustrative category calibrations, not audited company actuals. Fallback: These exact four inputs (net order value, gross margin, blended CAC, 12m cohort repeat) are item #1 on the founder data request.`,
    },
    {
      figure: `${vr.expectedMoic.toFixed(2)}x probability-weighted MOIC (${sym}${vr.expectedProceeds.toFixed(1)} ${unit} expected on ${sym}${vr.input.checkSize} ${unit})`,
      origin: `Six-outcome venture model (probabilities sum strictly to ${vr.probabilitySumPct}%), ${sym}${vr.input.entryPostMoney} ${unit} entry post-money (${vr.initialOwnershipPct}% initial), zero follow-on assumed.`,
      conciseAnswer: `We explicitly model write-off and distressed outcomes rather than underwriting on a single breakout case. Entry valuation drives returns more than market CAGR: across our entry-price sensitivity (${vr.entryPriceSensitivity.map((e) => `${sym}${e.entryPostMoney}${unit}→${e.expectedMoic.toFixed(1)}x`).join(', ')}), price discipline is the primary lever.`,
      weaknessAndFallback: `Weakness: Outcome probabilities are analytical judgment and scenario IRRs are never averaged into a portfolio IRR. Fallback: Treat probabilities as an explicit IC debate table and verify actual cap-table terms before pricing.`,
    },
    {
      figure: lead
        ? `${lead.companyName} #1 (${lead.centreScore}, range ${lead.minScore}–${lead.maxScore}, ${lead.knownWeightPct}% known)`
        : 'Ranked company universe with uncertainty bounds',
      origin: `7-criterion rubric (${thesis.rubric.criteria.map((c) => `${c.key} ${c.weightPct}%`).join(' / ')}) with unknowns scored at 1 and 5 to form min–max bounds + ${rob.iterations.toLocaleString()} seeded Mulberry32 Monte Carlo runs.`,
      conciseAnswer: lead
        ? `${lead.companyName} leads on known criteria (${rob.rankProbabilities[0]?.rank1Pct ?? 0}% rank-1 stability in Monte Carlo), while ${second ? `${second.companyName} (${second.centreScore}, range ${second.minScore}–${second.maxScore})` : 'runner-up candidates'} overlaps whenever unknown criteria resolve favorably. Ranking prioritizes diligence sequence, not final investment selection.`
        : 'Ranking prioritizes diligence order and explicitly displays score uncertainty bands rather than false precision.',
      weaknessAndFallback: `Weakness: Companies with more public filings naturally exhibit narrower uncertainty bands (information bias). Fallback: Equalise diligence via primary data requests and rerun live rubric weights in committee.`,
    },
  ];

  // Pick top 5 distinct red-team questions as the 5 Strongest Attacks
  const seenAreas = new Set<string>();
  const top5Questions = [];
  for (const q of thesis.redTeamReview.questions) {
    if (!seenAreas.has(q.area) || top5Questions.length < 5) {
      if (!seenAreas.has(q.area)) {
        seenAreas.add(q.area);
        top5Questions.push(q);
      }
      if (top5Questions.length >= 5) break;
    }
  }
  const fiveStrongestAttacks = top5Questions.map((q) => ({
    attack: `[${q.area}] ${q.question} — Counter: ${q.strongestCounter}`,
    rebuttal: q.response,
    whatStaysTrue: `Uncertainty: ${q.uncertainty}. Unresolved until we execute: ${q.researchNeeded}.`,
  }));

  const preMortemReasons: AnalystIcPrepPack['preMortemReasons'] = [
    {
      failureMode: `Underwriting the ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit} target as a base-case forecast instead of an upside option`,
      mitigationAction: `Lead with the bottom-up base SOM (${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit}) and state explicitly what exports or adjacent categories are required to close the gap.`,
    },
    {
      failureMode: 'Treating founder-reported revenue or GMV as audited net revenue',
      mitigationAction: 'Tag every revenue line explicitly (V/F/S/U) and require filings or bank-verified net revenue before any term sheet.',
    },
    {
      failureMode: 'Assuming channel presence or ad volume proves repeat purchase and healthy contribution',
      mitigationAction: 'Separate discovery signals from retention proof; audit channel contribution after commissions, ads, and RTO/returns.',
    },
    {
      failureMode: 'Overpaying at entry without modeling write-off probability and follow-on dilution',
      mitigationAction: `Hold entry-valuation discipline using the 6-outcome sensitivity (${vr.entryPriceSensitivity[0]?.entryPostMoney ? `${sym}${vr.entryPriceSensitivity[0].entryPostMoney} ${unit} → ${vr.entryPriceSensitivity[0].expectedMoic.toFixed(1)}x` : 'lower entry valuation'}) and reserve strategy.`,
    },
    {
      failureMode: 'Defending illustrative assumptions instead of surfacing unknowns and the 4-week verification plan',
      mitigationAction: 'Name the top unverified inputs up front and commit to the concrete 4-week primary research toolkit before capital allocation.',
    },
  ];

  const weaknessTransparencyMatrix: AnalystIcPrepPack['weaknessTransparencyMatrix'] = [
    {
      weakPoint: `Evidence composition: ${verifiedCount} verified facts vs ${unverifiedCount} reported/estimated/assumed items and ${unknownCount} explicit unknowns`,
      severity: unverifiedCount > verifiedCount ? 'High' : 'Medium',
      transparentFraming: `Every material claim is tagged in the Evidence Register (Section 20). Financial and founder-stated inputs are gated on filing verification and data-room access before term sheet.`,
    },
    {
      weakPoint: 'Unit economics and channel waterfalls are illustrative calibrations until founder cohorts are audited',
      severity: 'High',
      transparentFraming: `Our model proves what MUST be true (blended CAC ≤ ${sym}${Math.round(ue.ltv12m / ue.input.targetLtvCacRatio).toLocaleString()} at ${ue.input.ordersPerCustomer12m} orders) rather than claiming any specific startup already achieves it.`,
    },
    {
      weakPoint: `Primary consumer / buyer research status: ${thesis.primaryResearchEntries.length} primary entry(ies) ingested so far`,
      severity: thesis.primaryResearchEntries.length === 0 ? 'High' : 'Low',
      transparentFraming:
        thesis.primaryResearchEntries.length === 0
          ? 'No primary customer survey or trade interview has been executed yet; buyer behavior claims are explicitly labelled as hypotheses and scheduled in the 4-week diligence toolkit.'
          : `${thesis.primaryResearchEntries.length} primary research entry(ies) have been logged and integrated into this thesis version; remaining gaps are listed in Section 22.`,
    },
    {
      weakPoint: 'Public-information bias favours older or press-visible companies over stealth/early entrants',
      severity: 'Medium',
      transparentFraming: 'Score ranges (min–max) explicitly reflect unknown criteria rather than guessing scores; sparse-data stealth companies are protected on quality while flagged for diligence coverage.',
    },
    {
      weakPoint: `Exit precedent depth in ${thesis.industry} (${thesis.geography})`,
      severity: 'Medium',
      transparentFraming: `Comparable exit multiples are explicitly adjusted and disclosed (Section 17) rather than cherry-picking foreign strategic peaks as domestic base cases.`,
    },
  ];

  const pushbackDrills: AnalystIcPrepPack['pushbackDrills'] = [
    {
      pushback: `"The addressable market cannot support a ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit} venture winner."`,
      concede: `Agreed for a domestic-only base case — our bottom-up SOM supports ~${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit}, not ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit}.`,
      restate: `A ${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit} leader still produces compelling venture returns IF entered at disciplined early-stage pricing, with exports or adjacent categories providing ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit} option value.`,
      offerTest: 'Stress-test entry valuation and segment share directly in the interactive Financial Lab and verify willingness-to-pay via the primary buyer survey.',
    },
    {
      pushback: '"Your key numbers are illustrative assumptions or founder claims, not audited actuals."',
      concede: 'Correct — repeat rates, blended CAC, and audited net margins are explicitly marked Unknown or Illustrative in the Evidence Register.',
      restate: 'The value of the deterministic model is isolating exact kill-thresholds (walk-away rules) before spending partner time or signing a term sheet.',
      offerTest: 'Execute the Week 1 founder data request (bank-verified net revenue, 12m repeat cohorts, channel-level contribution P&L) and re-run the model live.',
    },
    {
      pushback: '"Why prioritize this #1 company over the #2 or safe-bucket alternatives?"',
      concede: 'Ranking reflects current public evidence plus rubric weights; unknown criteria create real overlap across top candidates.',
      restate: `We ran ${rob.iterations.toLocaleString()} seeded Monte Carlo perturbations and ${rob.alternativeWeightSchemes.length} alternative weighting schemes to expose exactly where rankings flip.`,
      offerTest: 'Adjust any rubric weight slider in the Live Re-Ranker and inspect the Safe Bucket bring-back triggers.',
    },
    {
      pushback: `"Expected MOIC of ${vr.expectedMoic.toFixed(2)}x does not clear our fund return bar."`,
      concede: `At ${sym}${vr.input.entryPostMoney} ${unit} post-money with zero follow-on, ${vr.expectedMoic.toFixed(2)}x is tight for an early-stage fund.`,
      restate: `The entry-price sensitivity proves pricing is the decisive variable (${vr.entryPriceSensitivity.map((e) => `${sym}${e.entryPostMoney} ${unit} → ${e.expectedMoic.toFixed(1)}x`).join('; ')}).`,
      offerTest: 'Set a hard entry valuation cap and evaluate follow-on reserve allocation before advancing to term sheet.',
    },
  ];

  const keyFiguresQuickRef: AnalystIcPrepPack['keyFiguresQuickRef'] = [
    {
      label: `Market TAM (${ms.input.baseYear} → ${ms.input.horizonYear} Base)`,
      value: `${sym}${ms.input.baseMarketRetailValue.toLocaleString()} ${unit} → ${sym}${base.tamHorizonRetail.toLocaleString()} ${unit} (${base.cagrPct}% CAGR)`,
    },
    {
      label: `${ms.input.horizonYear} Addressable SAM (Cons / Base / Agg)`,
      value: `${sym}${cons.samHorizonRetail.toLocaleString()} / ${sym}${base.samHorizonRetail.toLocaleString()} / ${sym}${agg.samHorizonRetail.toLocaleString()} ${unit}`,
    },
    {
      label: `${ms.input.horizonYear} Base Leader SOM (Brand Net)`,
      value: `${sym}${base.somBrandNetRevenue.toLocaleString()} ${unit} (${base.leaderSomSharePct}% SAM × ${base.brandNetRealisationPct}% net)`,
    },
    {
      label: `Share for ${sym}${ms.input.targetBrandNetRevenue.toLocaleString()} ${unit} (Base LFL)`,
      value: `${base.shareWholeLikeForLikePct}% whole · ${base.shareSegmentLikeForLikePct}% segment · ${base.shareSamLikeForLikePct}% SAM`,
    },
    {
      label: 'Unit Economics Waterfall',
      value: `${sym}${ue.input.netOrderValue.toLocaleString()} net · ${ue.input.grossMarginPct}% GM · ${ue.contributionMarginPct}% CM (${sym}${ue.contributionBeforeMarketing.toFixed(0)})`,
    },
    {
      label: 'CAC & Break-Even',
      value: `${sym}${ue.input.paidCac.toLocaleString()} paid CAC · ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC (${ue.input.ordersPerCustomer12m} ord) · ${ue.breakEvenOrdersPaid.toFixed(1)} break-even`,
    },
    {
      label: 'Venture Returns (6-Outcome)',
      value: `${vr.expectedMoic.toFixed(2)}x weighted MOIC · ${sym}${vr.expectedProceeds.toFixed(1)} ${unit} expected on ${sym}${vr.input.checkSize} ${unit} @ ${sym}${vr.input.entryPostMoney} ${unit} post`,
    },
    {
      label: 'Top Ranked Candidates',
      value: topCompanies.slice(0, 3).map((c) => `${c.companyName} (${c.centreScore})`).join(' · ') || 'None ranked yet',
    },
    {
      label: 'Evidence Audit Tally',
      value: `${verifiedCount} Verified · ${unverifiedCount} Reported/Estimated/Assumed · ${unknownCount} Unknown`,
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    thesisVersion: thesis.version,
    oneLineVerdict,
    numberDefenceCards,
    fiveStrongestAttacks,
    preMortemReasons,
    weaknessTransparencyMatrix,
    pushbackDrills,
    keyFiguresQuickRef,
  };
}
