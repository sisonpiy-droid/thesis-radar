// Pure client-safe Financial Modelling formulas & types (zero Node/DB imports)
// Re-exported by src/lib/modules/financialModelling.ts for server routes.

export type InputProvenanceTag = 'verified_fact' | 'company_reported' | 'user_assumption';

export interface ModelAssumptionSource {
  field: string;
  tag: InputProvenanceTag;
  originNote: string;
}

export interface FinancialModelInputs {
  investmentAmountCr: number;
  preMoneyValuationCr: number;
  currentAnnualRevenueCr: number;
  revenueCagrPct: number;
  grossMarginPct: number;
  ebitdaMarginAtExitPct: number;
  futureDilutionPct: number;
  exitMultiple: number;
  exitMultipleBasis: 'revenue' | 'ebitda';
  holdingPeriodYears: number;
  targetFundMoic: number;
}

export interface ScenarioComputedResult {
  caseName: 'Bear' | 'Base' | 'Bull' | 'Custom';
  revenueCagrPct: number;
  grossMarginPct: number;
  exitMultiple: number;
  futureDilutionPct: number;
  postMoneyValuationCr: number;
  entryOwnershipPct: number;
  dilutedOwnershipPct: number;
  projectedExitRevenueCr: number;
  projectedExitGrossProfitCr: number;
  projectedExitEbitdaCr: number;
  exitValuationCr: number;
  grossProceedsCr: number;
  moic: number;
  irrPct: number;
  requiredExitRevenueForTargetMoicCr: number | null;
  clearsTargetMoic: boolean;
  yearlySchedule: Array<{
    year: number;
    revenueCr: number;
    grossProfitCr: number;
    ebitdaCr: number;
  }>;
}

export interface SensitivityCell {
  rowValue: number;
  colValue: number;
  moic: number;
  irrPct: number;
  exitValuationCr: number;
}

export interface ComputedIcFinancialModel {
  scenarios: ScenarioComputedResult[];
  activeScenario: ScenarioComputedResult;
  cagrVsMultipleSensitivity: {
    rowLabel: string;
    colLabel: string;
    rows: number[];
    cols: number[];
    grid: SensitivityCell[][];
  };
  valuationVsDilutionSensitivity: {
    rowLabel: string;
    colLabel: string;
    rows: number[];
    cols: number[];
    grid: SensitivityCell[][];
  };
}

export interface IcFinancialModelRecord {
  id: string;
  title: string;
  standalone: boolean;
  companyId?: string;
  companyName?: string;
  linkedThesisId?: string;
  linkedDealId?: string;
  activeCase: 'Bear' | 'Base' | 'Bull' | 'Custom';
  inputs: FinancialModelInputs;
  provenance: ModelAssumptionSource[];
  computed: ComputedIcFinancialModel;
  version: number;
  createdBy: string;
  createdByName: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_FINANCIAL_MODEL_INPUTS: FinancialModelInputs = {
  investmentAmountCr: 5,
  preMoneyValuationCr: 55,
  currentAnnualRevenueCr: 12,
  revenueCagrPct: 65,
  grossMarginPct: 56,
  ebitdaMarginAtExitPct: 16,
  futureDilutionPct: 40,
  exitMultiple: 4.5,
  exitMultipleBasis: 'revenue',
  holdingPeriodYears: 7,
  targetFundMoic: 5,
};

export const FINANCIAL_MODEL_BOUNDS = {
  investmentAmountCr: { min: 0.1, max: 10_000 },
  preMoneyValuationCr: { min: 1, max: 100_000 },
  currentAnnualRevenueCr: { min: 0.1, max: 100_000 },
  revenueCagrPct: { min: -50, max: 300 },
  grossMarginPct: { min: 5, max: 95 },
  ebitdaMarginAtExitPct: { min: -30, max: 60 },
  futureDilutionPct: { min: 0, max: 90 },
  exitMultiple: { min: 0.5, max: 40 },
  holdingPeriodYears: { min: 1, max: 15 },
  targetFundMoic: { min: 1, max: 100 },
} as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampFinite(val: unknown, fallback: number, min: number, max: number): number {
  if (val === null || val === undefined || val === '') return fallback;
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Guards NaN / non-finite values and enforces consistent numeric bounds across
 * UI calculation, server persistence, and formula-driven Excel exports.
 */
export function sanitizeFinancialModelInputs(
  raw?: Partial<FinancialModelInputs> | null
): FinancialModelInputs {
  const src = raw ?? {};
  const b = FINANCIAL_MODEL_BOUNDS;
  const d = DEFAULT_FINANCIAL_MODEL_INPUTS;

  return {
    investmentAmountCr: clampFinite(src.investmentAmountCr, d.investmentAmountCr, b.investmentAmountCr.min, b.investmentAmountCr.max),
    preMoneyValuationCr: clampFinite(src.preMoneyValuationCr, d.preMoneyValuationCr, b.preMoneyValuationCr.min, b.preMoneyValuationCr.max),
    currentAnnualRevenueCr: clampFinite(src.currentAnnualRevenueCr, d.currentAnnualRevenueCr, b.currentAnnualRevenueCr.min, b.currentAnnualRevenueCr.max),
    revenueCagrPct: clampFinite(src.revenueCagrPct, d.revenueCagrPct, b.revenueCagrPct.min, b.revenueCagrPct.max),
    grossMarginPct: clampFinite(src.grossMarginPct, d.grossMarginPct, b.grossMarginPct.min, b.grossMarginPct.max),
    ebitdaMarginAtExitPct: clampFinite(src.ebitdaMarginAtExitPct, d.ebitdaMarginAtExitPct, b.ebitdaMarginAtExitPct.min, b.ebitdaMarginAtExitPct.max),
    futureDilutionPct: clampFinite(src.futureDilutionPct, d.futureDilutionPct, b.futureDilutionPct.min, b.futureDilutionPct.max),
    exitMultiple: clampFinite(src.exitMultiple, d.exitMultiple, b.exitMultiple.min, b.exitMultiple.max),
    exitMultipleBasis: src.exitMultipleBasis === 'ebitda' ? 'ebitda' : 'revenue',
    holdingPeriodYears: Math.round(
      clampFinite(src.holdingPeriodYears, d.holdingPeriodYears, b.holdingPeriodYears.min, b.holdingPeriodYears.max)
    ),
    targetFundMoic: clampFinite(src.targetFundMoic, d.targetFundMoic, b.targetFundMoic.min, b.targetFundMoic.max),
  };
}

export interface UnroundedScenarioMetrics {
  revenueCagrPct: number;
  grossMarginPct: number;
  exitMultiple: number;
  futureDilutionPct: number;
  postMoneyValuationCr: number;
  entryOwnershipDec: number;
  dilutedOwnershipDec: number;
  projectedExitRevenueCr: number;
  projectedExitGrossProfitCr: number;
  projectedExitEbitdaCr: number;
  exitValuationCr: number;
  grossProceedsCr: number;
  moic: number;
  irrDec: number;
  requiredExitRevenueForTargetMoicCr: number | null;
  yearlyScheduleRaw: Array<{
    year: number;
    revenueCr: number;
    grossProfitCr: number;
    ebitdaMarginDec: number;
    ebitdaCr: number;
  }>;
}

export function computeSingleScenarioRaw(
  inputs: FinancialModelInputs,
  overrides?: Partial<
    Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'>
  >
): UnroundedScenarioMetrics {
  const s = sanitizeFinancialModelInputs({ ...inputs, ...overrides });
  const investment = s.investmentAmountCr;
  const preMoney = s.preMoneyValuationCr;
  const baseRev = s.currentAnnualRevenueCr;
  const cagrPct = s.revenueCagrPct;
  const gmPct = s.grossMarginPct;
  const ebitdaPct = s.ebitdaMarginAtExitPct;
  const dilutionPct = s.futureDilutionPct;
  const exitMult = s.exitMultiple;
  const years = s.holdingPeriodYears;
  const targetMoic = s.targetFundMoic;

  const postMoneyValuationCr = preMoney + investment;
  const entryOwnershipDec = investment / postMoneyValuationCr;
  const dilutedOwnershipDec = entryOwnershipDec * (1 - dilutionPct / 100);

  // Linear EBITDA margin ramp anchored at startMargin = min(ebitdaPct, -5) so negative
  // exit margins (e.g. -10%) never jump UP in Year 1 above Year 0.
  const startMargin = Math.min(ebitdaPct, -5);
  const yearlyScheduleRaw: UnroundedScenarioMetrics['yearlyScheduleRaw'] = [];
  let projectedExitRevenueCr = baseRev;
  let projectedExitGrossProfitCr = baseRev * (gmPct / 100);
  let projectedExitEbitdaCr = baseRev * (ebitdaPct / 100);

  for (let y = 0; y <= years; y++) {
    const revY = baseRev * Math.pow(1 + cagrPct / 100, y);
    const gpY = revY * (gmPct / 100);
    const marginY = startMargin + ((ebitdaPct - startMargin) * y) / years;
    const ebitdaY = revY * (marginY / 100);
    yearlyScheduleRaw.push({
      year: y,
      revenueCr: revY,
      grossProfitCr: gpY,
      ebitdaMarginDec: marginY / 100,
      ebitdaCr: ebitdaY,
    });
    if (y === years) {
      projectedExitRevenueCr = revY;
      projectedExitGrossProfitCr = gpY;
      projectedExitEbitdaCr = revY * (ebitdaPct / 100);
    }
  }

  const isEbitdaNonPositive = s.exitMultipleBasis === 'ebitda' && ebitdaPct <= 0;
  const valuationBase =
    s.exitMultipleBasis === 'ebitda'
      ? Math.max(0, projectedExitEbitdaCr)
      : projectedExitRevenueCr;

  const exitValuationCr = isEbitdaNonPositive ? 0 : valuationBase * exitMult;
  const grossProceedsCr = isEbitdaNonPositive ? 0 : exitValuationCr * dilutedOwnershipDec;
  const moic = isEbitdaNonPositive || investment <= 0 ? 0 : grossProceedsCr / investment;
  const irrDec = moic > 0 ? Math.pow(moic, 1 / years) - 1 : -1;

  let requiredExitRevenueForTargetMoicCr: number | null;
  if (isEbitdaNonPositive || dilutedOwnershipDec <= 0 || exitMult <= 0) {
    requiredExitRevenueForTargetMoicCr = null;
  } else {
    const requiredExitValuationCr = (investment * targetMoic) / dilutedOwnershipDec;
    requiredExitRevenueForTargetMoicCr =
      s.exitMultipleBasis === 'ebitda'
        ? requiredExitValuationCr / (exitMult * (ebitdaPct / 100))
        : requiredExitValuationCr / exitMult;
  }

  return {
    revenueCagrPct: cagrPct,
    grossMarginPct: gmPct,
    exitMultiple: exitMult,
    futureDilutionPct: dilutionPct,
    postMoneyValuationCr,
    entryOwnershipDec,
    dilutedOwnershipDec,
    projectedExitRevenueCr,
    projectedExitGrossProfitCr,
    projectedExitEbitdaCr,
    exitValuationCr,
    grossProceedsCr,
    moic,
    irrDec,
    requiredExitRevenueForTargetMoicCr,
    yearlyScheduleRaw,
  };
}

export function computeSingleScenario(
  caseName: 'Bear' | 'Base' | 'Bull' | 'Custom',
  inputs: FinancialModelInputs,
  overrides?: Partial<
    Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'>
  >
): ScenarioComputedResult {
  const s = sanitizeFinancialModelInputs({ ...inputs, ...overrides });
  const raw = computeSingleScenarioRaw(s);
  const roundedMoic = round2(raw.moic);

  return {
    caseName,
    revenueCagrPct: round2(raw.revenueCagrPct),
    grossMarginPct: round2(raw.grossMarginPct),
    exitMultiple: round2(raw.exitMultiple),
    futureDilutionPct: round2(raw.futureDilutionPct),
    postMoneyValuationCr: round2(raw.postMoneyValuationCr),
    entryOwnershipPct: round2(raw.entryOwnershipDec * 100),
    dilutedOwnershipPct: round2(raw.dilutedOwnershipDec * 100),
    projectedExitRevenueCr: round2(raw.projectedExitRevenueCr),
    projectedExitGrossProfitCr: round2(raw.projectedExitGrossProfitCr),
    projectedExitEbitdaCr: round2(raw.projectedExitEbitdaCr),
    exitValuationCr: round2(raw.exitValuationCr),
    grossProceedsCr: round2(raw.grossProceedsCr),
    moic: roundedMoic,
    irrPct: round2(raw.irrDec * 100),
    requiredExitRevenueForTargetMoicCr:
      raw.requiredExitRevenueForTargetMoicCr === null
        ? null
        : round2(raw.requiredExitRevenueForTargetMoicCr),
    clearsTargetMoic: roundedMoic >= s.targetFundMoic,
    yearlySchedule: raw.yearlyScheduleRaw.map((row) => ({
      year: row.year,
      revenueCr: round2(row.revenueCr),
      grossProfitCr: round2(row.grossProfitCr),
      ebitdaCr: round2(row.ebitdaCr),
    })),
  };
}

/**
 * Builds a strictly increasing, deduplicated 5-point sensitivity axis containing `base`,
 * shifting cleanly within [min, max] if clamping would otherwise produce duplicates.
 */
function buildCenteredAxis(
  base: number,
  offsets: number[],
  min: number,
  max: number,
  fallbackStep: number
): number[] {
  const clampedBase = round2(Math.max(min, Math.min(max, base)));
  const raw = offsets.map((d) => round2(Math.max(min, Math.min(max, clampedBase + d))));
  const unique = Array.from(new Set(raw)).sort((a, b) => a - b);

  let guard = 0;
  while (unique.length < offsets.length && guard < 24) {
    guard += 1;
    const hi = unique[unique.length - 1];
    const lo = unique[0];
    const nextHi = round2(hi + fallbackStep);
    const nextLo = round2(lo - fallbackStep);
    if (nextHi <= max && !unique.includes(nextHi)) {
      unique.push(nextHi);
      unique.sort((a, b) => a - b);
    } else if (nextLo >= min && !unique.includes(nextLo)) {
      unique.unshift(nextLo);
      unique.sort((a, b) => a - b);
    } else {
      break;
    }
  }
  return unique;
}

export function getBearCaseOverrides(
  inputs: FinancialModelInputs
): Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'> {
  const s = sanitizeFinancialModelInputs(inputs);
  const b = FINANCIAL_MODEL_BOUNDS;
  // Monotonic guarantee: Bear <= Base on growth/margin/multiple and Bear >= Base on dilution
  return {
    revenueCagrPct: Math.max(b.revenueCagrPct.min, Math.min(s.revenueCagrPct, s.revenueCagrPct - 20)),
    grossMarginPct: Math.max(b.grossMarginPct.min, Math.min(s.grossMarginPct, s.grossMarginPct - 6)),
    exitMultiple: Math.max(b.exitMultiple.min, Math.min(s.exitMultiple, round2(s.exitMultiple * 0.7))),
    futureDilutionPct: Math.min(b.futureDilutionPct.max, Math.max(s.futureDilutionPct, s.futureDilutionPct + 10)),
  };
}

export function getBullCaseOverrides(
  inputs: FinancialModelInputs
): Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'> {
  const s = sanitizeFinancialModelInputs(inputs);
  const b = FINANCIAL_MODEL_BOUNDS;
  // Monotonic guarantee: Bull >= Base on growth/margin/multiple and Bull <= Base on dilution
  return {
    revenueCagrPct: Math.min(b.revenueCagrPct.max, Math.max(s.revenueCagrPct, s.revenueCagrPct + 18)),
    grossMarginPct: Math.min(b.grossMarginPct.max, Math.max(s.grossMarginPct, s.grossMarginPct + 5)),
    exitMultiple: Math.min(b.exitMultiple.max, Math.max(s.exitMultiple, round2(s.exitMultiple * 1.3))),
    futureDilutionPct: Math.max(b.futureDilutionPct.min, Math.min(s.futureDilutionPct, s.futureDilutionPct - 8)),
  };
}

export function computeIcFinancialModel(
  inputs: FinancialModelInputs,
  activeCase: 'Bear' | 'Base' | 'Bull' | 'Custom' = 'Base'
): ComputedIcFinancialModel {
  const s = sanitizeFinancialModelInputs(inputs);
  const b = FINANCIAL_MODEL_BOUNDS;

  const bear = computeSingleScenario('Bear', s, getBearCaseOverrides(s));
  const base = computeSingleScenario('Base', s);
  const bull = computeSingleScenario('Bull', s, getBullCaseOverrides(s));
  const custom = computeSingleScenario('Custom', s);

  const scenarios = [bear, base, bull, custom];
  const activeScenario = scenarios.find((sc) => sc.caseName === activeCase) ?? base;

  const cagrRows = buildCenteredAxis(
    s.revenueCagrPct,
    [-20, -10, 0, 10, 20],
    b.revenueCagrPct.min,
    b.revenueCagrPct.max,
    10
  );
  const multCols = buildCenteredAxis(
    s.exitMultiple,
    [-1.5, -0.75, 0, 0.75, 1.5],
    b.exitMultiple.min,
    b.exitMultiple.max,
    0.75
  );
  const grid1: SensitivityCell[][] = cagrRows.map((cagr) =>
    multCols.map((mult) => {
      const sc = computeSingleScenario('Custom', s, { revenueCagrPct: cagr, exitMultiple: mult });
      return { rowValue: cagr, colValue: mult, moic: sc.moic, irrPct: sc.irrPct, exitValuationCr: sc.exitValuationCr };
    })
  );

  const valOffsets = [-0.35, -0.15, 0, 0.25, 0.5].map((f) => round2(s.preMoneyValuationCr * f));
  const valStep = Math.max(1, round2(s.preMoneyValuationCr * 0.2));
  const valRows = buildCenteredAxis(
    s.preMoneyValuationCr,
    valOffsets,
    b.preMoneyValuationCr.min,
    b.preMoneyValuationCr.max,
    valStep
  );
  const dilCols = buildCenteredAxis(
    s.futureDilutionPct,
    [-20, -10, 0, 10, 20],
    b.futureDilutionPct.min,
    b.futureDilutionPct.max,
    10
  );
  const grid2: SensitivityCell[][] = valRows.map((preVal) =>
    dilCols.map((dil) => {
      const sc = computeSingleScenario('Custom', { ...s, preMoneyValuationCr: preVal, futureDilutionPct: dil });
      return { rowValue: preVal, colValue: dil, moic: sc.moic, irrPct: sc.irrPct, exitValuationCr: sc.exitValuationCr };
    })
  );

  return {
    scenarios,
    activeScenario,
    cagrVsMultipleSensitivity: {
      rowLabel: 'Revenue CAGR (%)',
      colLabel: `Exit Multiple (x ${s.exitMultipleBasis.toUpperCase()})`,
      rows: cagrRows,
      cols: multCols,
      grid: grid1,
    },
    valuationVsDilutionSensitivity: {
      rowLabel: 'Pre-Money Valuation (₹ cr)',
      colLabel: 'Future Dilution (%)',
      rows: valRows,
      cols: dilCols,
      grid: grid2,
    },
  };
}
