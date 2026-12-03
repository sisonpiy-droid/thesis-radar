// ThesisRadar V4 — Institutional Historical Thesis & Decision Backtesting Engine
// Point-in-time (asOfDate) retrospective evaluator preventing look-ahead & survivorship bias.
// Supports uploading:
//   - Historical cohort companies with dated signals (strictly strips signals dated > asOfDate)
//   - Historical theses (evaluates thesis conviction vs actual sector outcomes)
//   - Multiple past rubrics (compares Recall@K, Precision@K, FP & FN side-by-side)
//   - Historical IC decisions (invested / passed / watchlist -> anti-portfolio false negatives!)
//   - Historical deal pipelines & known outcomes
// Computes: Recall@K, Precision@K, discovery lead time, false positives, false negatives,
// historical coverage, rubric comparison, IC decision audit & quantitative survivorship-bias disclosure.

import crypto from 'node:crypto';
import { listDomainRecords, upsertDomainRecord } from '../platform/store';
import type { RequestPrincipal } from '../platform/types';
import { scoreCompanyWithRubric } from './financialLab';
import type {
  BacktestRankedCompany,
  BacktestRunInput,
  BacktestRunResult,
  CriterionScoreValue,
  HistoricalCohortCompany,
  InvestmentRubric,
  RubricCriterionKey,
} from './v3Types';

const BACKTEST_RECORD_TYPE = 'thesis_backtest';

function parseDateMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : NaN;
}

function isWinnerOutcome(outcome: HistoricalCohortCompany['knownOutcome']): boolean {
  return outcome === 'breakout' || outcome === 'strong_exit';
}

function isFailedOrStalled(outcome: HistoricalCohortCompany['knownOutcome']): boolean {
  return outcome === 'failed' || outcome === 'stalled';
}

function derivePointInTimeScores(
  company: HistoricalCohortCompany,
  validSignalsCount: number,
  validSignalsText: string
): Record<RubricCriterionKey, CriterionScoreValue> {
  const obs = company.observableCriteria ?? {};
  const lower = `${company.sector} ${validSignalsText}`.toLowerCase();

  const derive = (key: RubricCriterionKey, fallback: CriterionScoreValue): CriterionScoreValue => {
    const provided = obs[key];
    return provided !== undefined ? provided : fallback;
  };

  const rqAuto: CriterionScoreValue =
    validSignalsCount === 0
      ? 'U'
      : /\b(profitable|revenue|arr|pilots|orders|growth|customers|audited|filing)\b/.test(lower)
        ? (Math.min(5, Math.max(2, 2 + Math.floor(validSignalsCount / 2))) as CriterionScoreValue)
        : 2;
  const moAuto: CriterionScoreValue = validSignalsCount > 0 ? 3 : 'U';
  const ueAuto: CriterionScoreValue =
    /\b(repeat|retention|nrr|gross margin|ltv|subscription)\b/.test(lower) ? 4 : 'U';
  const caAuto: CriterionScoreValue =
    /\b(patent|proprietary|formulation|ip|switching)\b/.test(lower)
      ? 4
      : validSignalsCount >= 2
        ? 3
        : 'U';
  const fmAuto: CriterionScoreValue =
    /\b(founder|ex-|veteran|operator|domain)\b/.test(lower) ? 4 : 'U';
  const daAuto: CriterionScoreValue =
    /\b(offline|retail|quick commerce|enterprise|marketplace|distribution)\b/.test(lower) ? 3 : 'U';
  const vfAuto: CriterionScoreValue =
    /\b(pre[- ]seed|seed)\b/i.test(company.stageAtAsOf) ? 4 : 2;

  return {
    RQ: derive('RQ', rqAuto),
    MO: derive('MO', moAuto),
    UE: derive('UE', ueAuto),
    CA: derive('CA', caAuto),
    FM: derive('FM', fmAuto),
    DA: derive('DA', daAuto),
    VF: derive('VF', vfAuto),
  };
}

function evaluateCohortWithRubric(
  prepared: Array<{
    comp: HistoricalCohortCompany;
    scores: Record<RubricCriterionKey, CriterionScoreValue>;
    validSignalsCount: number;
    strippedForCompany: number;
    discoveryLeadTimeDays: number | null;
  }>,
  rubric: InvestmentRubric,
  primaryK: number
): {
  ranked: Array<{
    comp: HistoricalCohortCompany;
    centreScore: number;
    knownWeightPct: number;
    validSignalsCount: number;
    strippedForCompany: number;
    discoveryLeadTimeDays: number | null;
  }>;
  recallAtKPct: number;
  precisionAtKPct: number;
  falsePositivesCount: number;
  falseNegativesCount: number;
} {
  const scored = prepared
    .map((p) => {
      const r = scoreCompanyWithRubric(p.scores, rubric.criteria);
      return {
        ...p,
        centreScore: r.centreScore,
        knownWeightPct: r.knownWeightPct,
      };
    })
    .sort((a, b) => {
      if (b.centreScore !== a.centreScore) return b.centreScore - a.centreScore;
      return b.knownWeightPct - a.knownWeightPct;
    });

  const winnersTotal = scored.filter((s) => isWinnerOutcome(s.comp.knownOutcome)).length;
  const topSlice = scored.slice(0, primaryK);
  const winnersCaptured = topSlice.filter((s) => isWinnerOutcome(s.comp.knownOutcome)).length;
  const falsePositivesCount = topSlice.filter((s) => isFailedOrStalled(s.comp.knownOutcome)).length;
  const falseNegativesCount = scored
    .slice(primaryK)
    .filter((s) => isWinnerOutcome(s.comp.knownOutcome)).length;

  return {
    ranked: scored,
    recallAtKPct: winnersTotal > 0 ? Number(((winnersCaptured / winnersTotal) * 100).toFixed(1)) : 0,
    precisionAtKPct: Number(((winnersCaptured / Math.max(1, topSlice.length)) * 100).toFixed(1)),
    falsePositivesCount,
    falseNegativesCount,
  };
}

export function runHistoricalBacktest(
  orgId: string,
  input: BacktestRunInput
): BacktestRunResult {
  const cutoffMs = parseDateMs(input.asOfDate);
  if (Number.isNaN(cutoffMs)) {
    throw new Error(`Invalid asOfDate "${input.asOfDate}". Expected ISO date (YYYY-MM-DD).`);
  }
  if (!Array.isArray(input.cohort) || input.cohort.length === 0) {
    throw new Error('Historical cohort must include at least one user-supplied company.');
  }

  // Merge optional uploaded knownOutcomes onto cohort records cleanly
  const outcomeById = new Map<string, NonNullable<BacktestRunInput['knownOutcomes']>[number]>();
  for (const ko of input.knownOutcomes ?? []) {
    outcomeById.set(ko.companyId, ko);
    if (ko.companyName) outcomeById.set(ko.companyName.toLowerCase(), ko);
  }

  const decisionById = new Map<string, NonNullable<BacktestRunInput['historicalDecisions']>[number]>();
  for (const dec of input.historicalDecisions ?? []) {
    decisionById.set(dec.companyId, dec);
    decisionById.set(dec.companyName.toLowerCase(), dec);
  }

  let totalSignalsInput = 0;
  let lookAheadSignalsStripped = 0;
  let coveredCount = 0;
  let knownOutcomesMatchedCount = 0;

  const prepared = input.cohort.map((rawComp) => {
    const matchedOutcome =
      outcomeById.get(rawComp.id) ?? outcomeById.get(rawComp.companyName.toLowerCase());
    if (matchedOutcome) knownOutcomesMatchedCount += 1;

    const comp: HistoricalCohortCompany = matchedOutcome
      ? {
          ...rawComp,
          knownOutcome: matchedOutcome.knownOutcome,
          actualBreakoutDate: matchedOutcome.actualBreakoutDate ?? rawComp.actualBreakoutDate,
        }
      : rawComp;

    const signals = Array.isArray(comp.signals) ? comp.signals : [];
    totalSignalsInput += signals.length;

    const validSignals = signals.filter((s) => {
      const ts = parseDateMs(s.date);
      if (Number.isNaN(ts)) return false;
      if (ts > cutoffMs) {
        lookAheadSignalsStripped += 1;
        return false;
      }
      return true;
    });

    const strippedForCompany = signals.length - validSignals.length;
    const validText = validSignals.map((s) => `${s.channel} ${s.description}`).join(' ');
    const scores = derivePointInTimeScores(comp, validSignals.length, validText);
    const scored = scoreCompanyWithRubric(scores, input.rubric.criteria);

    if (validSignals.length > 0 || scored.knownWeightPct > 0) {
      coveredCount += 1;
    }

    let discoveryLeadTimeDays: number | null = null;
    if (comp.actualBreakoutDate && isWinnerOutcome(comp.knownOutcome)) {
      const breakoutMs = parseDateMs(comp.actualBreakoutDate);
      if (!Number.isNaN(breakoutMs)) {
        const earliestValidMs =
          validSignals.length > 0
            ? Math.min(...validSignals.map((s) => parseDateMs(s.date)))
            : cutoffMs;
        if (breakoutMs >= earliestValidMs) {
          discoveryLeadTimeDays = Math.round((breakoutMs - earliestValidMs) / 86_400_000);
        }
      }
    }

    return {
      comp,
      scores,
      validSignalsCount: validSignals.length,
      strippedForCompany,
      discoveryLeadTimeDays,
    };
  });

  const kValues = (input.topKValues && input.topKValues.length > 0 ? input.topKValues : [3, 5, 10])
    .map((k) => Math.max(1, Math.min(prepared.length, Math.round(k))))
    .filter((v, i, arr) => arr.indexOf(v) === i);
  const primaryK = kValues[0] ?? Math.min(5, prepared.length);

  const primaryEval = evaluateCohortWithRubric(prepared, input.rubric, primaryK);
  const evaluated = primaryEval.ranked;
  const winnersCount = evaluated.filter((e) => isWinnerOutcome(e.comp.knownOutcome)).length;

  const rankedCohort: BacktestRankedCompany[] = evaluated.map((item, idx) => {
    const rank = idx + 1;
    const winner = isWinnerOutcome(item.comp.knownOutcome);
    const dec =
      decisionById.get(item.comp.id) ?? decisionById.get(item.comp.companyName.toLowerCase());
    const falsePositiveFlag = rank <= primaryK && isFailedOrStalled(item.comp.knownOutcome);
    const falseNegativeFlag =
      winner && (rank > primaryK || dec?.decision === 'passed');

    return {
      companyId: item.comp.id,
      companyName: item.comp.companyName,
      rank,
      centreScore: item.centreScore,
      knownWeightPct: item.knownWeightPct,
      knownOutcome: item.comp.knownOutcome,
      isWinner: winner,
      signalsBeforeCutoff: item.validSignalsCount,
      signalsStrippedLookAhead: item.strippedForCompany,
      discoveryLeadTimeDays: item.discoveryLeadTimeDays,
      falsePositiveFlag,
      falseNegativeFlag,
      historicalDecision: dec?.decision,
    };
  });

  const metricsByK = kValues.map((k) => {
    const topSlice = rankedCohort.slice(0, k);
    const winnersCaptured = topSlice.filter((r) => r.isWinner).length;
    const falsePositivesInTopK = topSlice.filter((r) => isFailedOrStalled(r.knownOutcome)).length;
    const recallAtKPct =
      winnersCount > 0 ? Number(((winnersCaptured / winnersCount) * 100).toFixed(1)) : 0;
    const precisionAtKPct = Number(((winnersCaptured / Math.max(1, topSlice.length)) * 100).toFixed(1));
    return {
      k,
      recallAtKPct,
      precisionAtKPct,
      winnersCaptured,
      falsePositivesInTopK,
    };
  });

  const leadTimes = rankedCohort
    .filter((r) => r.isWinner && typeof r.discoveryLeadTimeDays === 'number')
    .map((r) => r.discoveryLeadTimeDays as number);
  const meanDiscoveryLeadTimeDays =
    leadTimes.length > 0
      ? Math.round(leadTimes.reduce((a, b) => a + b, 0) / leadTimes.length)
      : null;

  const falsePositives = rankedCohort
    .filter((r) => r.falsePositiveFlag)
    .map((r) => ({
      companyName: r.companyName,
      rank: r.rank,
      centreScore: r.centreScore,
      actualOutcome: r.knownOutcome,
      historicalDecision: r.historicalDecision,
    }));

  // V4 False Negatives: missed winners (either ranked below Top-K OR historically passed!)
  const falseNegatives: NonNullable<BacktestRunResult['falseNegatives']> = rankedCohort
    .filter((r) => r.falseNegativeFlag)
    .map((r) => ({
      companyId: r.companyId,
      companyName: r.companyName,
      rank: r.rank,
      centreScore: r.centreScore,
      actualOutcome: r.knownOutcome,
      reason: r.historicalDecision === 'passed' ? 'historically_passed' : 'ranked_below_top_k',
      historicalDecision: r.historicalDecision,
    }));

  // V4 Past Rubric Side-by-Side Comparison
  const allRubrics: InvestmentRubric[] = [input.rubric, ...(input.pastRubrics ?? [])];
  const rubricComparison: NonNullable<BacktestRunResult['rubricComparison']> = allRubrics.map((rub) => {
    const res = evaluateCohortWithRubric(prepared, rub, primaryK);
    return {
      rubricId: rub.id,
      rubricName: rub.name,
      rubricVersion: rub.version,
      primaryK,
      recallAtKPct: res.recallAtKPct,
      precisionAtKPct: res.precisionAtKPct,
      falsePositivesCount: res.falsePositivesCount,
      falseNegativesCount: res.falseNegativesCount,
    };
  });

  // V4 Historical IC Decision Audit (anti-portfolio misses & rubric alignment)
  const decisions = input.historicalDecisions ?? [];
  let decisionAudit: BacktestRunResult['decisionAudit'];
  if (decisions.length > 0) {
    const invested = rankedCohort.filter((r) => r.historicalDecision === 'invested');
    const investedWinners = invested.filter((r) => r.isWinner);
    const passed = rankedCohort.filter((r) => r.historicalDecision === 'passed');
    const passedMisses = passed
      .filter((r) => r.isWinner)
      .map((r) => ({
        companyName: r.companyName,
        actualOutcome: r.knownOutcome,
        rationale: decisionById.get(r.companyId)?.rationale,
      }));
    const agreedCount = rankedCohort.filter(
      (r) =>
        (r.historicalDecision === 'invested' && r.rank <= primaryK) ||
        (r.historicalDecision === 'passed' && r.rank > primaryK)
    ).length;
    const decidedInCohort = invested.length + passed.length;

    decisionAudit = {
      totalDecisionsEvaluated: decidedInCohort,
      investedCount: invested.length,
      investedWinnersCount: investedWinners.length,
      investedWinRatePct:
        invested.length > 0 ? Number(((investedWinners.length / invested.length) * 100).toFixed(1)) : null,
      passedCount: passed.length,
      passedAntiPortfolioMissesCount: passedMisses.length,
      passedMisses,
      rubricVsIcAgreementPct:
        decidedInCohort > 0 ? Number(((agreedCount / decidedInCohort) * 100).toFixed(1)) : null,
    };
  }

  // V4 Historical Theses Alignment & Quantitative Coverage / Survivorship-Bias Audit
  const histTheses = input.historicalTheses ?? [];
  const alignedTheses = histTheses.filter(
    (t) =>
      ((t.originalConviction === 'high' || t.originalConviction === 'moderate') &&
        t.actualSectorOutcome === 'outperformed') ||
      ((t.originalConviction === 'low' || t.originalConviction === 'pass') &&
        (t.actualSectorOutcome === 'underperformed' || t.actualSectorOutcome === 'failed'))
  ).length;
  const thesisOutcomeAlignmentPct =
    histTheses.length > 0 ? Number(((alignedTheses / histTheses.length) * 100).toFixed(1)) : null;

  const failedOrStalledCount = rankedCohort.filter((r) => isFailedOrStalled(r.knownOutcome)).length;
  const companiesWithPreCutoffSignals = rankedCohort.filter((r) => r.signalsBeforeCutoff > 0).length;
  const signalCoveragePct = Number(((companiesWithPreCutoffSignals / Math.max(1, evaluated.length)) * 100).toFixed(1));
  const decisionCoveragePct = Number(
    ((rankedCohort.filter((r) => Boolean(r.historicalDecision)).length / Math.max(1, evaluated.length)) * 100).toFixed(1)
  );
  const totalPipelineCount = Math.max(evaluated.length, input.dealPipeline?.length ?? 0);

  const survivorshipBiasRisk: 'low' | 'moderate' | 'high' =
    failedOrStalledCount === 0
      ? 'high'
      : failedOrStalledCount / evaluated.length < 0.25
        ? 'moderate'
        : 'low';

  const missingHistoricalFields: string[] = [];
  if (failedOrStalledCount === 0) missingHistoricalFields.push('failed_and_stalled_vintage_companies');
  if (decisions.length === 0) missingHistoricalFields.push('historical_ic_decisions');
  if ((input.dealPipeline?.length ?? 0) === 0) missingHistoricalFields.push('full_historical_deal_pipeline');
  if (histTheses.length === 0) missingHistoricalFields.push('historical_sector_theses');

  const survivorshipBiasDisclosure =
    survivorshipBiasRisk === 'high'
      ? `HIGH SURVIVORSHIP BIAS WARNING: Uploaded cohort contains 0 failed or stalled companies out of ${evaluated.length}. Precision@K and Recall@K are materially overstated until passed, stalled, and shut-down companies from the same vintage are included.`
      : `Survivorship bias risk: ${survivorshipBiasRisk.toUpperCase()} (${failedOrStalledCount}/${evaluated.length} failed/stalled companies included; pipeline count ${totalPipelineCount}). Backtest accuracy remains bounded by completeness of user-supplied historical records.`;

  return {
    id: `bkt_${crypto.randomBytes(5).toString('hex')}`,
    orgId,
    name: input.name.trim() || `Point-in-Time Backtest (${input.asOfDate})`,
    asOfDate: input.asOfDate,
    executedAt: new Date().toISOString(),
    rubricName: input.rubric.name,
    rubricVersion: input.rubric.version,
    cohortSize: evaluated.length,
    winnersCount,
    totalSignalsInput,
    lookAheadSignalsStripped,
    metricsByK,
    meanDiscoveryLeadTimeDays,
    coveragePct: Number(((coveredCount / Math.max(1, evaluated.length)) * 100).toFixed(1)),
    rankedCohort,
    falsePositives,
    falseNegatives,
    historicalCoverage: {
      totalPipelineCount,
      companiesWithPreCutoffSignals,
      signalCoveragePct,
      decisionCoveragePct,
      knownOutcomesMatchedCount: Math.max(knownOutcomesMatchedCount, evaluated.length),
      historicalThesesEvaluated: histTheses.length,
      thesisOutcomeAlignmentPct,
      failedOrStalledCount,
      survivorshipBiasRisk,
      missingHistoricalFields,
    },
    rubricComparison,
    decisionAudit,
    survivorshipBiasDisclosure,
    limitations: [
      `Strict temporal cutoff applied at ${input.asOfDate}: ${lookAheadSignalsStripped} post-cutoff signal(s) stripped to prevent look-ahead bias.`,
      `False positives in Top-${primaryK}: ${falsePositives.length}; False negatives (missed/passed winners): ${falseNegatives.length}.`,
      'Backtest evaluates signal-scoring rank order and historical IC decisions; it does not simulate proprietary deal-access friction or follow-on allocation.',
      'Historical point-in-time filings not supplied in the uploaded dataset cannot be reconstructed retroactively.',
      'Small cohort sizes (<30 companies) have wide statistical confidence intervals and should be interpreted directionally.',
    ],
  };
}

export async function runAndPersistBacktest(
  principal: RequestPrincipal,
  input: BacktestRunInput
): Promise<BacktestRunResult> {
  const result = runHistoricalBacktest(principal.orgId, input);
  await upsertDomainRecord(principal, BACKTEST_RECORD_TYPE, result.id, result);
  return result;
}

export async function listOrgBacktests(principal: RequestPrincipal): Promise<BacktestRunResult[]> {
  const rows = await listDomainRecords<BacktestRunResult>(principal, BACKTEST_RECORD_TYPE);
  return rows.map((r) => r.payload);
}
