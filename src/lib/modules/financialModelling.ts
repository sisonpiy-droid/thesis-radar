// Module 4 — IC Financial Modelling
// Pure, transparent VC ownership, dilution, Bear/Base/Bull/Custom scenario modelling,
// MOIC, IRR, required exit revenue, 2D sensitivity matrices & live formula-driven XLSX export.
// Clearly distinguishes verified/company-reported inputs from user modelling assumptions.

import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const FINANCIAL_MODEL_RECORD_TYPE = 'ic_financial_model';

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
  overrides?: Partial<Pick<FinancialModelInputs, 'revenueCagrPct' | 'grossMarginPct' | 'exitMultiple' | 'futureDilutionPct'>>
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
    // Linear ramp toward exit EBITDA margin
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

export async function generateFinancialModelXlsxBuffer(
  model: IcFinancialModelRecord
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ThesisRadar IC Financial Modelling';
  wb.created = new Date();

  const headerFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111318' } };
  const headerFont: Partial<ExcelJS.Font> = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
  const inputFont: Partial<ExcelJS.Font> = { color: { argb: 'FF1D4ED8' }, bold: true };
  const formulaFont: Partial<ExcelJS.Font> = { color: { argb: 'FF0F172A' }, bold: false };

  // TAB 1: Editable Assumptions & Inputs
  const s1 = wb.addWorksheet('1_Assumptions');
  s1.columns = [{ width: 34 }, { width: 18 }, { width: 14 }, { width: 22 }, { width: 42 }];
  s1.addRow(['ThesisRadar IC Financial Model', model.title, '', 'Version', `v${model.version}`]);
  s1.addRow(['Company', model.companyName || 'Standalone Model', '', 'Updated', model.updatedAt]);
  s1.addRow([]);
  const h1 = s1.addRow(['Input Parameter', 'Base Value', 'Unit', 'Epistemic Basis', 'Origin / Citation']);
  h1.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });

  const provMap = new Map(model.provenance.map((p) => [p.field, p]));
  const rows1: Array<[string, number | string, string, string]> = [
    ['Investment Amount', model.inputs.investmentAmountCr, 'INR Cr', 'investmentAmountCr'],
    ['Pre-Money Valuation', model.inputs.preMoneyValuationCr, 'INR Cr', 'preMoneyValuationCr'],
    ['Current Annual Revenue (Y0)', model.inputs.currentAnnualRevenueCr, 'INR Cr', 'currentAnnualRevenueCr'],
    ['Revenue CAGR', model.inputs.revenueCagrPct / 100, '%', 'revenueCagrPct'],
    ['Gross Margin', model.inputs.grossMarginPct / 100, '%', 'grossMarginPct'],
    ['Exit EBITDA Margin', model.inputs.ebitdaMarginAtExitPct / 100, '%', 'ebitdaMarginAtExitPct'],
    ['Future Dilution', model.inputs.futureDilutionPct / 100, '%', 'futureDilutionPct'],
    ['Exit Multiple', model.inputs.exitMultiple, `x ${model.inputs.exitMultipleBasis}`, 'exitMultiple'],
    ['Holding Period', model.inputs.holdingPeriodYears, 'Years', 'holdingPeriodYears'],
    ['Target Fund MOIC', model.inputs.targetFundMoic, 'x', 'targetFundMoic'],
  ];
  // Rows 5..14 hold the live editable inputs!
  rows1.forEach(([label, val, unit, key]) => {
    const p = provMap.get(key);
    const r = s1.addRow([
      label,
      val,
      unit,
      (p?.tag ?? 'user_assumption').replace(/_/g, ' '),
      p?.originNote ?? 'Analyst modelling assumption (editable blue cell)',
    ]);
    r.getCell(2).font = inputFont;
    if (unit === '%') r.getCell(2).numFmt = '0.0%';
  });

  // Derived Ownership & Dilution formulas referencing B5..B14 directly!
  s1.addRow([]);
  const hDerived = s1.addRow(['Computed Ownership & Entry Outputs (Live Formulas)', 'Value', 'Unit', 'Formula', '']);
  hDerived.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  const rPost = s1.addRow(['Post-Money Valuation', { formula: '=B5+B6' }, 'INR Cr', '=B5+B6']);
  const rOwn = s1.addRow(['Entry Ownership %', { formula: '=B5/B17' }, '%', '=B5/B17']);
  const rDil = s1.addRow(['Diluted Ownership at Exit %', { formula: '=B18*(1-B11)' }, '%', '=B18*(1-B11)']);
  rOwn.getCell(2).numFmt = '0.00%';
  rDil.getCell(2).numFmt = '0.00%';
  [rPost, rOwn, rDil].forEach((r) => { r.getCell(2).font = formulaFont; });

  // TAB 2: Revenue & Unit Economics Schedule (Live Formulas!)
  const s2 = wb.addWorksheet('2_Revenue_UnitEcon');
  s2.columns = [{ width: 12 }, { width: 20 }, { width: 20 }, { width: 20 }, { width: 18 }];
  const h2 = s2.addRow(['Year', 'Revenue (INR Cr)', 'Gross Profit (INR Cr)', 'Gross Margin %', 'Implied Exit EBITDA (INR Cr)']);
  h2.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  const years = Math.max(1, Math.min(15, Math.round(model.inputs.holdingPeriodYears || 7)));
  for (let y = 0; y <= years; y++) {
    const rowIdx = y + 2;
    const revFormula = y === 0 ? "='1_Assumptions'!B7" : `=B${rowIdx - 1}*(1+'1_Assumptions'!$B$8)`;
    const r = s2.addRow([
      `Year ${y}`,
      { formula: revFormula },
      { formula: `=B${rowIdx}*'1_Assumptions'!$B$9` },
      { formula: `='1_Assumptions'!$B$9` },
      { formula: `=B${rowIdx}*'1_Assumptions'!$B$10` },
    ]);
    r.getCell(2).numFmt = '#,##0.00';
    r.getCell(3).numFmt = '#,##0.00';
    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '#,##0.00';
  }

  // TAB 3: Ownership & Dilution Bridge
  const s3 = wb.addWorksheet('3_Ownership_Dilution');
  s3.columns = [{ width: 32 }, { width: 22 }, { width: 14 }];
  const h3 = s3.addRow(['Ownership & Dilution Metric', 'Live Formula Output', 'Unit']);
  h3.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  s3.addRow(['Investment Cheque', { formula: "='1_Assumptions'!B5" }, 'INR Cr']);
  s3.addRow(['Pre-Money Valuation', { formula: "='1_Assumptions'!B6" }, 'INR Cr']);
  s3.addRow(['Post-Money Valuation', { formula: "='1_Assumptions'!B17" }, 'INR Cr']);
  const s3Own = s3.addRow(['Entry Ownership %', { formula: "='1_Assumptions'!B18" }, '%']);
  const s3Dil = s3.addRow(['Assumed Future Dilution %', { formula: "='1_Assumptions'!B11" }, '%']);
  const s3ExitOwn = s3.addRow(['Diluted Exit Ownership %', { formula: "='1_Assumptions'!B19" }, '%']);
  [s3Own, s3Dil, s3ExitOwn].forEach((r) => { r.getCell(2).numFmt = '0.00%'; });

  // TAB 4: Exit Scenarios — Bear / Base / Bull / Custom (Live Formulas!)
  const s4 = wb.addWorksheet('4_Exit_Scenarios');
  s4.columns = [{ width: 14 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 18 }, { width: 18 }, { width: 16 }, { width: 12 }, { width: 12 }, { width: 22 }];
  const h4 = s4.addRow([
    'Scenario',
    'Rev CAGR',
    'Exit Mult',
    'Dilution',
    'Exit Rev (Cr)',
    'Exit Val (Cr)',
    'Proceeds (Cr)',
    'MOIC',
    'IRR',
    'Req Exit Rev for Target MOIC',
  ]);
  h4.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  model.computed.scenarios.forEach((sc, idx) => {
    const rIdx = idx + 2;
    const isEbitda = model.inputs.exitMultipleBasis === 'ebitda';
    const exitValFormula = isEbitda
      ? `=E${rIdx}*'1_Assumptions'!$B$10*C${rIdx}`
      : `=E${rIdx}*C${rIdx}`;
    const reqRevFormula = isEbitda
      ? `=('1_Assumptions'!$B$5*'1_Assumptions'!$B$14)/('1_Assumptions'!$B$18*(1-D${rIdx})*C${rIdx}*'1_Assumptions'!$B$10)`
      : `=('1_Assumptions'!$B$5*'1_Assumptions'!$B$14)/('1_Assumptions'!$B$18*(1-D${rIdx})*C${rIdx})`;
    const r = s4.addRow([
      sc.caseName,
      sc.revenueCagrPct / 100,
      sc.exitMultiple,
      sc.futureDilutionPct / 100,
      { formula: `='1_Assumptions'!$B$7*POWER(1+B${rIdx},'1_Assumptions'!$B$13)` },
      { formula: exitValFormula },
      { formula: `=F${rIdx}*('1_Assumptions'!$B$18*(1-D${rIdx}))` },
      { formula: `=G${rIdx}/'1_Assumptions'!$B$5` },
      { formula: `=POWER(H${rIdx},1/'1_Assumptions'!$B$13)-1` },
      { formula: reqRevFormula },
    ]);
    r.getCell(2).numFmt = '0.0%';
    r.getCell(3).numFmt = '0.00"x"';
    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '#,##0.0';
    r.getCell(6).numFmt = '#,##0.0';
    r.getCell(7).numFmt = '#,##0.00';
    r.getCell(8).numFmt = '0.00"x"';
    r.getCell(9).numFmt = '0.0%';
    r.getCell(10).numFmt = '#,##0.0';
  });

  // TAB 5: 2D Sensitivity Matrix (CAGR x Exit Multiple -> Live MOIC Formula!)
  const s5 = wb.addWorksheet('5_Sensitivity');
  s5.columns = [{ width: 22 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];
  const sens = model.computed.cagrVsMultipleSensitivity;
  const h5 = s5.addRow(['MOIC: CAGR \\ Exit Mult', ...sens.cols.map((c) => c)]);
  h5.eachCell((c, colIdx) => {
    c.fill = headerFill;
    c.font = headerFont;
    if (colIdx > 1) c.numFmt = '0.00"x"';
  });
  sens.rows.forEach((cagrVal, rIdx) => {
    const excelRow = rIdx + 2;
    const isEbitda = model.inputs.exitMultipleBasis === 'ebitda';
    const rowCells: Array<number | { formula: string }> = [cagrVal / 100];
    sens.cols.forEach((_multVal, cIdx) => {
      const colLetter = String.fromCharCode(66 + cIdx);
      const revTerm = `('1_Assumptions'!$B$7*POWER(1+$A${excelRow},'1_Assumptions'!$B$13))`;
      const baseTerm = isEbitda ? `(${revTerm}*'1_Assumptions'!$B$10)` : revTerm;
      rowCells.push({
        formula: `=(${baseTerm}*${colLetter}$1*'1_Assumptions'!$B$19)/'1_Assumptions'!$B$5`,
      });
    });
    const r = s5.addRow(rowCells);
    r.getCell(1).numFmt = '0.0%';
    r.getCell(1).font = { bold: true };
    for (let c = 2; c <= 6; c++) r.getCell(c).numFmt = '0.00"x"';
  });

  // TAB 6: Source Register
  const s6 = wb.addWorksheet('6_Source_Register');
  s6.columns = [{ width: 24 }, { width: 22 }, { width: 58 }];
  const h6 = s6.addRow(['Input Field', 'Epistemic Classification', 'Source / Provenance Note']);
  h6.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  for (const p of model.provenance) {
    s6.addRow([p.field, p.tag.replace(/_/g, ' '), p.originNote]);
  }
  if (model.provenance.length === 0) {
    s6.addRow(['All inputs', 'user assumption', 'Standalone analyst assumptions entered directly in IC Financial Modelling.']);
  }

  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}

export async function listFinancialModels(
  principal: RequestPrincipal
): Promise<IcFinancialModelRecord[]> {
  const rows = await listDomainRecords<IcFinancialModelRecord>(
    principal,
    FINANCIAL_MODEL_RECORD_TYPE
  );
  return rows
    .map((r) => ({ ...r.payload, version: r.version, updatedAt: r.updatedAt }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getFinancialModel(
  principal: RequestPrincipal,
  modelId: string
): Promise<IcFinancialModelRecord | null> {
  const row = await getDomainRecord<IcFinancialModelRecord>(
    principal,
    FINANCIAL_MODEL_RECORD_TYPE,
    modelId
  );
  if (!row) return null;
  return { ...row.payload, version: row.version, updatedAt: row.updatedAt };
}

export async function saveFinancialModel(
  principal: RequestPrincipal,
  input: {
    id?: string;
    title?: string;
    standalone?: boolean;
    companyId?: string;
    companyName?: string;
    linkedThesisId?: string;
    linkedDealId?: string;
    activeCase?: 'Bear' | 'Base' | 'Bull' | 'Custom';
    inputs: Partial<FinancialModelInputs>;
    provenance?: ModelAssumptionSource[];
    expectedVersion?: number;
  }
): Promise<IcFinancialModelRecord> {
  const existing = input.id ? await getFinancialModel(principal, input.id) : null;
  let companyId = input.companyId ?? existing?.companyId;
  let companyName = input.companyName ?? existing?.companyName;

  if (!input.standalone && (companyId || companyName)) {
    const canonical = await resolveOrCreateCanonicalCompany(principal, {
      companyId,
      companyName,
      historySummary: `IC Financial Model updated for ${companyName || companyId}.`,
    });
    if (canonical) {
      companyId = canonical.id;
      companyName = canonical.companyName;
    }
  }

  const mergedInputs: FinancialModelInputs = {
    ...DEFAULT_FINANCIAL_MODEL_INPUTS,
    ...(existing?.inputs ?? {}),
    ...input.inputs,
  };
  const activeCase = input.activeCase ?? existing?.activeCase ?? 'Base';
  const computed = computeIcFinancialModel(mergedInputs, activeCase);
  const now = new Date().toISOString();
  const modelId = existing?.id ?? input.id ?? `fin_${crypto.randomBytes(5).toString('hex')}`;

  const record: IcFinancialModelRecord = {
    id: modelId,
    title:
      input.title?.trim() ||
      existing?.title ||
      (companyName ? `${companyName} — IC Return Model` : 'Standalone VC Return Model'),
    standalone: Boolean(input.standalone ?? !companyId),
    companyId,
    companyName,
    linkedThesisId: input.linkedThesisId ?? existing?.linkedThesisId,
    linkedDealId: input.linkedDealId ?? existing?.linkedDealId,
    activeCase,
    inputs: mergedInputs,
    provenance: input.provenance ?? existing?.provenance ?? [],
    computed,
    version: (existing?.version ?? 0) + 1,
    createdBy: existing?.createdBy ?? principal.userId,
    createdByName: existing?.createdByName ?? principal.displayName,
    lastEditedBy: principal.userId,
    lastEditedByName: principal.displayName,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  const saved = await upsertDomainRecord(
    principal,
    FINANCIAL_MODEL_RECORD_TYPE,
    modelId,
    record,
    undefined,
    typeof input.expectedVersion === 'number' ? { expectedVersion: input.expectedVersion } : undefined
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: existing ? 'financial_model.updated' : 'financial_model.created',
    resourceType: FINANCIAL_MODEL_RECORD_TYPE,
    resourceId: modelId,
    details: { title: record.title, moic: computed.activeScenario.moic, irrPct: computed.activeScenario.irrPct },
  });

  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}
