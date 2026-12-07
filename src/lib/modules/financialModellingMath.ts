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
  requiredExitRevenueForTargetMoicCr: number;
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeSingleScenario(
  caseName: 'Bear' | 'Base' | 'Bull' | 'Custom',
  inputs: FinancialModelInputs,
  overrides?: Partial<
    Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'>
  >
): ScenarioComputedResult {
  const investment = Math.max(0.1, Number(inputs.investmentAmountCr) || 5);
  const preMoney = Math.max(1, Number(inputs.preMoneyValuationCr) || 55);
  const baseRev = Math.max(0.1, Number(inputs.currentAnnualRevenueCr) || 10);
  const cagrPct = Math.max(-50, Math.min(300, overrides?.revenueCagrPct ?? inputs.revenueCagrPct));
  const gmPct = Math.max(5, Math.min(95, overrides?.grossMarginPct ?? inputs.grossMarginPct));
  const ebitdaPct = Math.max(-30, Math.min(60, inputs.ebitdaMarginAtExitPct));
  const dilutionPct = Math.max(0, Math.min(90, overrides?.futureDilutionPct ?? inputs.futureDilutionPct));
  const exitMult = Math.max(0.5, Math.min(40, overrides?.exitMultiple ?? inputs.exitMultiple));
  const years = Math.max(1, Math.min(15, Math.round(inputs.holdingPeriodYears || 7)));
  const targetMoic = Math.max(1, Number(inputs.targetFundMoic) || 5);

  const postMoneyValuationCr = preMoney + investment;
  const entryOwnershipPct = (investment / postMoneyValuationCr) * 100;
  const dilutedOwnershipPct = entryOwnershipPct * (1 - dilutionPct / 100);

  const yearlySchedule: ScenarioComputedResult['yearlySchedule'] = [];
  for (let y = 0; y <= years; y++) {
    const revY = baseRev * Math.pow(1 + cagrPct / 100, y);
    const gpY = revY * (gmPct / 100);
    const marginY = y === 0 ? Math.min(ebitdaPct, -5) : -5 + ((ebitdaPct - -5) * y) / years;
    yearlySchedule.push({
      year: y,
      revenueCr: round2(revY),
      grossProfitCr: round2(gpY),
      ebitdaCr: round2(revY * (marginY / 100)),
    });
  }

  const projectedExitRevenueCr = yearlySchedule[years].revenueCr;
  const projectedExitGrossProfitCr = yearlySchedule[years].grossProfitCr;
  const projectedExitEbitdaCr = round2(projectedExitRevenueCr * (ebitdaPct / 100));

  const valuationBase =
    inputs.exitMultipleBasis === 'ebitda'
      ? Math.max(0, projectedExitEbitdaCr)
      : projectedExitRevenueCr;
  const exitValuationCr = valuationBase * exitMult;
  const grossProceedsCr = exitValuationCr * (dilutedOwnershipPct / 100);
  const moic = grossProceedsCr / investment;
  const irrPct = moic > 0 ? (Math.pow(moic, 1 / years) - 1) * 100 : -100;

  const requiredExitValuationCr =
    dilutedOwnershipPct > 0 ? (investment * targetMoic) / (dilutedOwnershipPct / 100) : 0;
  const requiredExitRevenueForTargetMoicCr =
    inputs.exitMultipleBasis === 'ebitda'
      ? ebitdaPct > 0
        ? requiredExitValuationCr / (exitMult * (ebitdaPct / 100))
        : 0
      : requiredExitValuationCr / exitMult;

  return {
    caseName,
    revenueCagrPct: round2(cagrPct),
    grossMarginPct: round2(gmPct),
    exitMultiple: round2(exitMult),
    futureDilutionPct: round2(dilutionPct),
    postMoneyValuationCr: round2(postMoneyValuationCr),
    entryOwnershipPct: round2(entryOwnershipPct),
    dilutedOwnershipPct: round2(dilutedOwnershipPct),
    projectedExitRevenueCr: round2(projectedExitRevenueCr),
    projectedExitGrossProfitCr: round2(projectedExitGrossProfitCr),
    projectedExitEbitdaCr: round2(projectedExitEbitdaCr),
    exitValuationCr: round2(exitValuationCr),
    grossProceedsCr: round2(grossProceedsCr),
    moic: round2(moic),
    irrPct: round2(irrPct),
    requiredExitRevenueForTargetMoicCr: round2(requiredExitRevenueForTargetMoicCr),
    clearsTargetMoic: moic >= targetMoic,
    yearlySchedule,
  };
}

export function computeIcFinancialModel(
  inputs: FinancialModelInputs,
  activeCase: 'Bear' | 'Base' | 'Bull' | 'Custom' = 'Base'
): ComputedIcFinancialModel {
  const bear = computeSingleScenario('Bear', inputs, {
    revenueCagrPct: Math.max(10, inputs.revenueCagrPct - 20),
    grossMarginPct: Math.max(25, inputs.grossMarginPct - 6),
    exitMultiple: Math.max(1.5, round2(inputs.exitMultiple * 0.7)),
    futureDilutionPct: Math.min(70, inputs.futureDilutionPct + 10),
  });
  const base = computeSingleScenario('Base', inputs);
  const bull = computeSingleScenario('Bull', inputs, {
    revenueCagrPct: inputs.revenueCagrPct + 18,
    grossMarginPct: Math.min(82, inputs.grossMarginPct + 5),
    exitMultiple: round2(inputs.exitMultiple * 1.3),
    futureDilutionPct: Math.max(10, inputs.futureDilutionPct - 8),
  });
  const custom = computeSingleScenario('Custom', inputs);

  const scenarios = [bear, base, bull, custom];
  const activeScenario = scenarios.find((s) => s.caseName === activeCase) ?? base;

  const cagrRows = [-20, -10, 0, 10, 20].map((d) => Math.max(10, round2(inputs.revenueCagrPct + d)));
  const multCols = [-1.5, -0.75, 0, 0.75, 1.5].map((d) => Math.max(1, round2(inputs.exitMultiple + d)));
  const grid1: SensitivityCell[][] = cagrRows.map((cagr) =>
    multCols.map((mult) => {
      const s = computeSingleScenario('Custom', inputs, { revenueCagrPct: cagr, exitMultiple: mult });
      return { rowValue: cagr, colValue: mult, moic: s.moic, irrPct: s.irrPct, exitValuationCr: s.exitValuationCr };
    })
  );

  const valRows = [0.65, 0.85, 1.0, 1.25, 1.5].map((f) => Math.max(5, round2(inputs.preMoneyValuationCr * f)));
  const dilCols = [20, 30, 40, 50, 60];
  const grid2: SensitivityCell[][] = valRows.map((preVal) =>
    dilCols.map((dil) => {
      const s = computeSingleScenario('Custom', { ...inputs, preMoneyValuationCr: preVal, futureDilutionPct: dil });
      return { rowValue: preVal, colValue: dil, moic: s.moic, irrPct: s.irrPct, exitValuationCr: s.exitValuationCr };
    })
  );

  return {
    scenarios,
    activeScenario,
    cagrVsMultipleSensitivity: {
      rowLabel: 'Revenue CAGR (%)',
      colLabel: `Exit Multiple (x ${inputs.exitMultipleBasis.toUpperCase()})`,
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
