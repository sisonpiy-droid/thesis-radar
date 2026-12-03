// ThesisRadar V3 — Historical Thesis Backtesting Engine
// Point-in-time (asOfDate) retrospective evaluator preventing look-ahead and survivorship bias.
// Strictly strips any signal dated after asOfDate, computes Recall@K, Precision@K,
// discovery lead time, ranking position, false positives, and coverage on user-supplied historical cohorts.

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
      : /\b(profitable|revenue|arr|pilots|orders|growth|customers)\b/.test(lower)
        ? Math.min(5, Math.max(2, 2 + Math.floor(validSignalsCount / 2))) as CriterionScoreValue
        : 2;
  const moAuto: CriterionScoreValue = validSignalsCount > 0 ? 3 : 'U';
  const ueAuto: CriterionScoreValue =
    /\b(repeat|retention|nrr|gross margin|ltv|subscription)\b/.test(lower) ? 4 : 'U';
  const caAuto: CriterionScoreValue =
    /\b(patent|proprietary|open[- ]source|formulation|ip|switching)\b/.test(lower) ? 4 : validSignalsCount >= 2 ? 3 : 'U';
  const fmAuto: CriterionScoreValue =
    /\b(founder|ex-|engineer|veteran|operator)\b/.test(lower) ? 4 : 'U';
  const daAuto: CriterionScoreValue =
    /\b(offline|retail|quick commerce|enterprise|github|marketplace|distribution)\b/.test(lower) ? 3 : 'U';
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

  let totalSignalsInput = 0;
  let lookAheadSignalsStripped = 0;
  let coveredCount = 0;

  const evaluated = input.cohort.map((comp) => {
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

    // Discovery lead time: days between earliest point-in-time signal (or asOfDate) and actualBreakoutDate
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
      centreScore: scored.centreScore,
      knownWeightPct: scored.knownWeightPct,
      validSignalsCount: validSignals.length,
      strippedForCompany,
      discoveryLeadTimeDays,
    };
  });

  evaluated.sort((a, b) => {
    if (b.centreScore !== a.centreScore) return b.centreScore - a.centreScore;
    return b.knownWeightPct - a.knownWeightPct;
  });

  const winnersCount = evaluated.filter((e) => isWinnerOutcome(e.comp.knownOutcome)).length;
  const kValues = (input.topKValues && input.topKValues.length > 0 ? input.topKValues : [3, 5, 10])
    .map((k) => Math.max(1, Math.min(evaluated.length, Math.round(k))))
    .filter((v, i, arr) => arr.indexOf(v) === i);

  const rankedCohort: BacktestRankedCompany[] = evaluated.map((item, idx) => {
    const rank = idx + 1;
    const winner = isWinnerOutcome(item.comp.knownOutcome);
    const primaryK = kValues[0] ?? Math.min(5, evaluated.length);
    const falsePositiveFlag =
      rank <= primaryK && (item.comp.knownOutcome === 'failed' || item.comp.knownOutcome === 'stalled');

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
    };
  });

  const metricsByK = kValues.map((k) => {
    const topSlice = rankedCohort.slice(0, k);
    const winnersCaptured = topSlice.filter((r) => r.isWinner).length;
    const falsePositivesInTopK = topSlice.filter(
      (r) => r.knownOutcome === 'failed' || r.knownOutcome === 'stalled'
    ).length;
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
    }));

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
    survivorshipBiasDisclosure:
      'Backtest accuracy depends strictly on the completeness of the user-supplied historical cohort. If failed or shut-down startups from the vintage are omitted from the input dataset, Precision@K and Recall@K will be artificially overstated (survivorship bias). Always include passed/failed companies alongside winners.',
    limitations: [
      `Strict temporal cutoff applied at ${input.asOfDate}: ${lookAheadSignalsStripped} post-cutoff signal(s) were stripped to prevent look-ahead bias.`,
      'Backtest evaluates signal-scoring rank order only; it does not simulate deal-access friction, valuation negotiation, or follow-on allocation.',
      'Historical point-in-time filings and traffic snapshots not included in the input dataset cannot be reconstructed retroactively.',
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
