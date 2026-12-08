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
import { sanitizeSpreadsheetCell } from '@/lib/platform/uploadGuard';
import { getCompanyProfile } from '@/lib/radar/startupDiscoveryV4';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  computeIcFinancialModel,
  computeSingleScenarioRaw,
  getBearCaseOverrides,
  getBullCaseOverrides,
  sanitizeFinancialModelInputs,
  type FinancialModelInputs,
  type IcFinancialModelRecord,
  type ModelAssumptionSource,
} from './financialModellingMath';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export * from './financialModellingMath';
export {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  FINANCIAL_MODEL_BOUNDS,
  computeIcFinancialModel,
  computeSingleScenario,
  computeSingleScenarioRaw,
  getBearCaseOverrides,
  getBullCaseOverrides,
  sanitizeFinancialModelInputs,
} from './financialModellingMath';

export const FINANCIAL_MODEL_RECORD_TYPE = 'ic_financial_model';
const SAFE_MODEL_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;

function safeStr(val: unknown): string {
  return sanitizeSpreadsheetCell(String(val ?? ''));
}

function signedOffsetFormula(ref: string, delta: number, min: number, max: number): string {
  if (Math.abs(delta) < 1e-9) return ref;
  const expr = delta > 0 ? `${ref}+${delta}` : `${ref}${delta}`;
  return `MIN(${max},MAX(${min},${expr}))`;
}

function deriveThesisBaselineInputs(thesis: ThesisDocument): {
  inputs: Partial<FinancialModelInputs>;
  provenance: ModelAssumptionSource[];
} {
  const derived: Partial<FinancialModelInputs> = {};
  const prov: ModelAssumptionSource[] = [];
  const label = thesis.title ? `"${thesis.title}"` : thesis.id;

  const vrInput = thesis.ventureReturns?.input;
  if (vrInput) {
    if (Number.isFinite(vrInput.checkSize) && vrInput.checkSize > 0) {
      derived.investmentAmountCr = vrInput.checkSize;
      prov.push({
        field: 'investmentAmountCr',
        tag: 'user_assumption',
        originNote: `Hydrated from linked thesis ${label} ventureReturns.checkSize`,
      });
    }
    if (Number.isFinite(vrInput.entryPostMoney) && vrInput.entryPostMoney > 0) {
      const check = Number.isFinite(vrInput.checkSize) && vrInput.checkSize > 0
        ? vrInput.checkSize
        : DEFAULT_FINANCIAL_MODEL_INPUTS.investmentAmountCr;
      const impliedPre = Math.max(1, Number((vrInput.entryPostMoney - check).toFixed(2)));
      derived.preMoneyValuationCr = impliedPre;
      prov.push({
        field: 'preMoneyValuationCr',
        tag: 'user_assumption',
        originNote: `Hydrated from linked thesis ${label} entryPostMoney (${vrInput.entryPostMoney}) minus checkSize (${check})`,
      });
    }

    const positiveOutcomes = (vrInput.outcomes ?? []).filter(
      (o) =>
        Number.isFinite(o.probabilityPct) &&
        o.probabilityPct > 0 &&
        Number.isFinite(o.exitRevenue) &&
        o.exitRevenue > 0 &&
        Number.isFinite(o.evMultiple) &&
        o.evMultiple > 0
    );
    if (positiveOutcomes.length > 0) {
      const probSum = positiveOutcomes.reduce((acc, o) => acc + o.probabilityPct, 0);
      if (probSum > 0) {
        const weightedMult =
          positiveOutcomes.reduce((acc, o) => acc + o.evMultiple * o.probabilityPct, 0) / probSum;
        const weightedDil =
          positiveOutcomes.reduce(
            (acc, o) => acc + Math.min(90, Math.max(0, o.cumulativeDilutionPct)) * o.probabilityPct,
            0
          ) / probSum;
        const weightedYears =
          positiveOutcomes.reduce((acc, o) => acc + o.yearsToExit * o.probabilityPct, 0) / probSum;

        if (Number.isFinite(weightedMult) && weightedMult > 0) {
          derived.exitMultiple = Number(Math.max(0.5, Math.min(40, weightedMult)).toFixed(2));
          derived.exitMultipleBasis = 'revenue';
          prov.push({
            field: 'exitMultiple',
            tag: 'user_assumption',
            originNote: `Hydrated probability-weighted exit multiple from linked thesis ${label} ventureReturns`,
          });
        }
        if (Number.isFinite(weightedDil)) {
          derived.futureDilutionPct = Number(Math.max(0, Math.min(90, weightedDil)).toFixed(2));
          prov.push({
            field: 'futureDilutionPct',
            tag: 'user_assumption',
            originNote: `Hydrated probability-weighted cumulative dilution from linked thesis ${label} ventureReturns`,
          });
        }
        if (Number.isFinite(weightedYears) && weightedYears >= 1) {
          derived.holdingPeriodYears = Math.max(1, Math.min(15, Math.round(weightedYears)));
          prov.push({
            field: 'holdingPeriodYears',
            tag: 'user_assumption',
            originNote: `Hydrated holding period from linked thesis ${label} ventureReturns`,
          });
        }
      }
    }
  }

  const ueInput = thesis.unitEconomics?.input;
  if (
    ueInput &&
    Number.isFinite(ueInput.netOrderValue) &&
    ueInput.netOrderValue > 0 &&
    Number.isFinite(ueInput.grossMarginPct) &&
    ueInput.grossMarginPct > 0
  ) {
    derived.grossMarginPct = Math.max(5, Math.min(95, ueInput.grossMarginPct));
    const hasPrimary = (thesis.primaryResearchEntries?.length ?? 0) > 0;
    prov.push({
      field: 'grossMarginPct',
      tag: hasPrimary ? 'company_reported' : 'user_assumption',
      originNote: `Hydrated from linked thesis ${label} unitEconomics.grossMarginPct`,
    });
  }

  return { inputs: derived, provenance: prov };
}

export async function generateFinancialModelXlsxBuffer(
  model: IcFinancialModelRecord
): Promise<Buffer> {
  const s = sanitizeFinancialModelInputs(model.inputs);
  const liveComputed = computeIcFinancialModel(s, model.activeCase);
  const baseRaw = computeSingleScenarioRaw(s);
  const bearRaw = computeSingleScenarioRaw(s, getBearCaseOverrides(s));
  const bullRaw = computeSingleScenarioRaw(s, getBullCaseOverrides(s));
  const customRaw = computeSingleScenarioRaw(s);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ThesisRadar IC Financial Modelling';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const headerFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111318' } };
  const subHeaderFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  const headerFont: Partial<ExcelJS.Font> = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
  const inputFont: Partial<ExcelJS.Font> = { color: { argb: 'FF1D4ED8' }, bold: true };
  const formulaFont: Partial<ExcelJS.Font> = { color: { argb: 'FF0F172A' }, bold: false };

  // TAB 1: Editable Assumptions & Inputs
  const s1 = wb.addWorksheet('1_Assumptions');
  s1.columns = [{ width: 36 }, { width: 18 }, { width: 18 }, { width: 24 }, { width: 46 }];
  s1.addRow(['ThesisRadar IC Financial Model', safeStr(model.title), '', 'Version', `v${model.version}`]);
  s1.addRow(['Company', safeStr(model.companyName || 'Standalone Model'), '', 'Updated', safeStr(model.updatedAt)]);
  s1.addRow([]);
  const h1 = s1.addRow(['Input Parameter', 'Base Value', 'Unit', 'Epistemic Basis', 'Origin / Citation']);
  h1.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });

  const provMap = new Map((model.provenance ?? []).map((p) => [p.field, p]));
  // Rows 5..15 hold all 11 live editable inputs (preserving row 17 = B17 Post-Money Valuation!)
  const rows1: Array<[string, number | string, string, string, string]> = [
    ['Investment Amount', s.investmentAmountCr, 'INR Cr', 'investmentAmountCr', '#,##0.00'],
    ['Pre-Money Valuation', s.preMoneyValuationCr, 'INR Cr', 'preMoneyValuationCr', '#,##0.00'],
    ['Current Annual Revenue (Y0)', s.currentAnnualRevenueCr, 'INR Cr', 'currentAnnualRevenueCr', '#,##0.00'],
    ['Revenue CAGR', s.revenueCagrPct / 100, '%', 'revenueCagrPct', '0.0%'],
    ['Gross Margin', s.grossMarginPct / 100, '%', 'grossMarginPct', '0.0%'],
    ['Exit EBITDA Margin', s.ebitdaMarginAtExitPct / 100, '%', 'ebitdaMarginAtExitPct', '0.0%'],
    ['Future Dilution', s.futureDilutionPct / 100, '%', 'futureDilutionPct', '0.0%'],
    ['Exit Multiple', s.exitMultiple, 'x', 'exitMultiple', '0.00"x"'],
    ['Holding Period', s.holdingPeriodYears, 'Years', 'holdingPeriodYears', '0'],
    ['Target Fund MOIC', s.targetFundMoic, 'x', 'targetFundMoic', '0.00"x"'],
    ['Exit Multiple Basis', s.exitMultipleBasis, 'revenue / ebitda', 'exitMultipleBasis', '@'],
  ];

  rows1.forEach(([label, val, unit, key, numFmt]) => {
    const p = provMap.get(key);
    const r = s1.addRow([
      label,
      val,
      unit,
      safeStr((p?.tag ?? 'user_assumption').replace(/_/g, ' ')),
      safeStr(p?.originNote ?? 'Analyst modelling assumption (editable blue cell)'),
    ]);
    r.getCell(2).font = inputFont;
    if (numFmt !== '@') r.getCell(2).numFmt = numFmt;
  });
  s1.getCell('B15').dataValidation = {
    type: 'list',
    allowBlank: false,
    formulae: ['"revenue,ebitda"'],
  };

  // Row 16: Derived section header; Rows 17..19: Live Ownership & Dilution formulas (B17 = Post-Money!)
  const hDerived = s1.addRow(['Computed Ownership & Entry Outputs (Live Formulas)', 'Value', 'Unit', 'Formula', '']);
  hDerived.eachCell((c) => { c.fill = subHeaderFill; c.font = headerFont; });

  const rPost = s1.addRow([
    'Post-Money Valuation',
    { formula: 'B5+B6', result: baseRaw.postMoneyValuationCr },
    'INR Cr',
    safeStr('=B5+B6'),
  ]);
  const rOwn = s1.addRow([
    'Entry Ownership %',
    { formula: 'IF(B17<=0,0,B5/B17)', result: baseRaw.entryOwnershipDec },
    '%',
    safeStr('=IF(B17<=0,0,B5/B17)'),
  ]);
  const rDil = s1.addRow([
    'Diluted Ownership at Exit %',
    { formula: 'B18*(1-B11)', result: baseRaw.dilutedOwnershipDec },
    '%',
    safeStr('=B18*(1-B11)'),
  ]);
  rPost.getCell(2).numFmt = '#,##0.00';
  rOwn.getCell(2).numFmt = '0.00%';
  rDil.getCell(2).numFmt = '0.00%';
  [rPost, rOwn, rDil].forEach((r) => { r.getCell(2).font = formulaFont; });

  // TAB 2: Revenue & Unit Economics Schedule (Dynamic Years 0..15 with exact linear EBITDA ramp!)
  const s2 = wb.addWorksheet('2_Revenue_UnitEcon');
  s2.columns = [
    { width: 12 },
    { width: 20 },
    { width: 20 },
    { width: 16 },
    { width: 20 },
    { width: 22 },
  ];
  const h2 = s2.addRow([
    'Year',
    'Revenue (INR Cr)',
    'Gross Profit (INR Cr)',
    'Gross Margin %',
    'EBITDA Margin %',
    'Implied EBITDA (INR Cr)',
  ]);
  h2.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });

  const years = s.holdingPeriodYears;
  for (let y = 0; y <= 15; y++) {
    const rowIdx = y + 2;
    const activeRow = y <= years ? baseRaw.yearlyScheduleRaw[y] : null;
    const revFormula =
      y === 0
        ? `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",'1_Assumptions'!$B$7)`
        : `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",'1_Assumptions'!$B$7*POWER(1+'1_Assumptions'!$B$8,A${rowIdx}))`;
    const gpFormula = `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",B${rowIdx}*'1_Assumptions'!$B$9)`;
    const gmFormula = `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",'1_Assumptions'!$B$9)`;
    const ebitdaMarginFormula = `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",MIN('1_Assumptions'!$B$10,-0.05)+('1_Assumptions'!$B$10-MIN('1_Assumptions'!$B$10,-0.05))*(A${rowIdx}/'1_Assumptions'!$B$13))`;
    const ebitdaFormula = `IF(A${rowIdx}>'1_Assumptions'!$B$13,"",B${rowIdx}*E${rowIdx})`;

    const r = s2.addRow([
      y,
      { formula: revFormula, result: activeRow ? activeRow.revenueCr : '' },
      { formula: gpFormula, result: activeRow ? activeRow.grossProfitCr : '' },
      { formula: gmFormula, result: activeRow ? s.grossMarginPct / 100 : '' },
      { formula: ebitdaMarginFormula, result: activeRow ? activeRow.ebitdaMarginDec : '' },
      { formula: ebitdaFormula, result: activeRow ? activeRow.ebitdaCr : '' },
    ]);
    r.getCell(1).numFmt = '"Year "0';
    r.getCell(2).numFmt = '#,##0.00';
    r.getCell(3).numFmt = '#,##0.00';
    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '0.0%';
    r.getCell(6).numFmt = '#,##0.00';
  }

  // TAB 3: Ownership & Dilution Bridge
  const s3 = wb.addWorksheet('3_Ownership_Dilution');
  s3.columns = [{ width: 32 }, { width: 22 }, { width: 14 }];
  const h3 = s3.addRow(['Ownership & Dilution Metric', 'Live Formula Output', 'Unit']);
  h3.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });

  const s3Rows: Array<[string, string, number, string, string]> = [
    ['Investment Cheque', "'1_Assumptions'!B5", s.investmentAmountCr, 'INR Cr', '#,##0.00'],
    ['Pre-Money Valuation', "'1_Assumptions'!B6", s.preMoneyValuationCr, 'INR Cr', '#,##0.00'],
    ['Post-Money Valuation', "'1_Assumptions'!B17", baseRaw.postMoneyValuationCr, 'INR Cr', '#,##0.00'],
    ['Entry Ownership %', "'1_Assumptions'!B18", baseRaw.entryOwnershipDec, '%', '0.00%'],
    ['Assumed Future Dilution %', "'1_Assumptions'!B11", s.futureDilutionPct / 100, '%', '0.00%'],
    ['Diluted Exit Ownership %', "'1_Assumptions'!B19", baseRaw.dilutedOwnershipDec, '%', '0.00%'],
  ];
  for (const [label, formula, result, unit, fmt] of s3Rows) {
    const r = s3.addRow([label, { formula, result }, unit]);
    r.getCell(2).numFmt = fmt;
    r.getCell(2).font = formulaFont;
  }

  // TAB 4: Exit Scenarios — Bear / Base / Bull / Custom (All Live Formulas referencing 1_Assumptions!)
  const s4 = wb.addWorksheet('4_Exit_Scenarios');
  s4.columns = [
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 16 },
    { width: 12 },
    { width: 12 },
    { width: 24 },
  ];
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

  const scenarioDefs: Array<{
    name: 'Bear' | 'Base' | 'Bull' | 'Custom';
    raw: typeof baseRaw;
    cagrCell: ExcelJS.CellValue;
    multCell: ExcelJS.CellValue;
    dilCell: ExcelJS.CellValue;
    isEditableInputRow: boolean;
  }> = [
    {
      name: 'Bear',
      raw: bearRaw,
      cagrCell: { formula: "MAX(-0.5,'1_Assumptions'!$B$8-0.2)", result: bearRaw.revenueCagrPct / 100 },
      multCell: { formula: "MAX(0.5,ROUND('1_Assumptions'!$B$12*0.7,2))", result: bearRaw.exitMultiple },
      dilCell: { formula: "MIN(0.9,'1_Assumptions'!$B$11+0.1)", result: bearRaw.futureDilutionPct / 100 },
      isEditableInputRow: false,
    },
    {
      name: 'Base',
      raw: baseRaw,
      cagrCell: { formula: "'1_Assumptions'!$B$8", result: baseRaw.revenueCagrPct / 100 },
      multCell: { formula: "'1_Assumptions'!$B$12", result: baseRaw.exitMultiple },
      dilCell: { formula: "'1_Assumptions'!$B$11", result: baseRaw.futureDilutionPct / 100 },
      isEditableInputRow: false,
    },
    {
      name: 'Bull',
      raw: bullRaw,
      cagrCell: { formula: "MIN(3,'1_Assumptions'!$B$8+0.18)", result: bullRaw.revenueCagrPct / 100 },
      multCell: { formula: "MIN(40,ROUND('1_Assumptions'!$B$12*1.3,2))", result: bullRaw.exitMultiple },
      dilCell: { formula: "MAX(0,'1_Assumptions'!$B$11-0.08)", result: bullRaw.futureDilutionPct / 100 },
      isEditableInputRow: false,
    },
    {
      name: 'Custom',
      raw: customRaw,
      cagrCell: customRaw.revenueCagrPct / 100,
      multCell: customRaw.exitMultiple,
      dilCell: customRaw.futureDilutionPct / 100,
      isEditableInputRow: true,
    },
  ];

  scenarioDefs.forEach((scDef, idx) => {
    const rIdx = idx + 2;
    const exitRevFormula = `'1_Assumptions'!$B$7*POWER(1+B${rIdx},'1_Assumptions'!$B$13)`;
    const exitValFormula = `IF('1_Assumptions'!$B$15="ebitda",MAX(0,E${rIdx}*'1_Assumptions'!$B$10)*C${rIdx},E${rIdx}*C${rIdx})`;
    const proceedsFormula = `F${rIdx}*('1_Assumptions'!$B$18*(1-D${rIdx}))`;
    const moicFormula = `IF('1_Assumptions'!$B$5<=0,0,G${rIdx}/'1_Assumptions'!$B$5)`;
    const irrFormula = `IF(H${rIdx}<=0,-1,POWER(H${rIdx},1/'1_Assumptions'!$B$13)-1)`;
    const reqRevFormula =
      `IF('1_Assumptions'!$B$15="ebitda",` +
      `IF(OR('1_Assumptions'!$B$10<=0,'1_Assumptions'!$B$18*(1-D${rIdx})<=0,C${rIdx}<=0),NA(),('1_Assumptions'!$B$5*'1_Assumptions'!$B$14)/('1_Assumptions'!$B$18*(1-D${rIdx})*C${rIdx}*'1_Assumptions'!$B$10)),` +
      `IF(OR('1_Assumptions'!$B$18*(1-D${rIdx})<=0,C${rIdx}<=0),NA(),('1_Assumptions'!$B$5*'1_Assumptions'!$B$14)/('1_Assumptions'!$B$18*(1-D${rIdx})*C${rIdx})))`;

    const reqRevResult: number | ExcelJS.CellErrorValue =
      scDef.raw.requiredExitRevenueForTargetMoicCr === null
        ? { error: '#N/A' }
        : scDef.raw.requiredExitRevenueForTargetMoicCr;

    const r = s4.addRow([
      scDef.name,
      scDef.cagrCell,
      scDef.multCell,
      scDef.dilCell,
      { formula: exitRevFormula, result: scDef.raw.projectedExitRevenueCr },
      { formula: exitValFormula, result: scDef.raw.exitValuationCr },
      { formula: proceedsFormula, result: scDef.raw.grossProceedsCr },
      { formula: moicFormula, result: scDef.raw.moic },
      { formula: irrFormula, result: scDef.raw.irrDec },
      { formula: reqRevFormula, result: reqRevResult },
    ]);

    if (scDef.isEditableInputRow) {
      r.getCell(2).font = inputFont;
      r.getCell(3).font = inputFont;
      r.getCell(4).font = inputFont;
    }
    r.getCell(2).numFmt = '0.0%';
    r.getCell(3).numFmt = '0.00"x"';
    r.getCell(4).numFmt = '0.0%';
    r.getCell(5).numFmt = '#,##0.00';
    r.getCell(6).numFmt = '#,##0.00';
    r.getCell(7).numFmt = '#,##0.00';
    r.getCell(8).numFmt = '0.00"x"';
    r.getCell(9).numFmt = '0.0%';
    r.getCell(10).numFmt = '#,##0.00';
  });

  // TAB 5: 2D Sensitivity Matrices (Matrix #1: CAGR x Exit Multiple; Matrix #2: Pre-Money Valuation x Future Dilution)
  const s5 = wb.addWorksheet('5_Sensitivity');
  s5.columns = [{ width: 28 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];

  const sens1 = liveComputed.cagrVsMultipleSensitivity;
  const h5Cols: ExcelJS.CellValue[] = [
    'MOIC: CAGR \\ Exit Mult',
    ...sens1.cols.map((multVal) => {
      const delta = Number((multVal - s.exitMultiple).toFixed(4));
      return {
        formula: signedOffsetFormula("'1_Assumptions'!$B$12", delta, 0.5, 40),
        result: multVal,
      };
    }),
  ];
  const h5 = s5.addRow(h5Cols);
  h5.eachCell((c, colIdx) => {
    c.fill = headerFill;
    c.font = headerFont;
    if (colIdx > 1) c.numFmt = '0.00"x"';
  });

  sens1.rows.forEach((cagrVal, rIdx) => {
    const excelRow = rIdx + 2;
    const cagrDelta = Number(((cagrVal - s.revenueCagrPct) / 100).toFixed(6));
    const rowCells: ExcelJS.CellValue[] = [
      {
        formula: signedOffsetFormula("'1_Assumptions'!$B$8", cagrDelta, -0.5, 3),
        result: cagrVal / 100,
      },
    ];
    sens1.cols.forEach((multVal, cIdx) => {
      const colLetter = String.fromCharCode(66 + cIdx);
      const revTerm = `'1_Assumptions'!$B$7*POWER(1+$A${excelRow},'1_Assumptions'!$B$13)`;
      const valBase = `IF('1_Assumptions'!$B$15="ebitda",MAX(0,(${revTerm})*'1_Assumptions'!$B$10),${revTerm})`;
      const cellRaw = computeSingleScenarioRaw(s, { revenueCagrPct: cagrVal, exitMultiple: multVal });
      rowCells.push({
        formula: `IF('1_Assumptions'!$B$5<=0,0,(${valBase}*${colLetter}$1*'1_Assumptions'!$B$19)/'1_Assumptions'!$B$5)`,
        result: cellRaw.moic,
      });
    });
    const r = s5.addRow(rowCells);
    r.getCell(1).numFmt = '0.0%';
    r.getCell(1).font = { bold: true };
    for (let c = 2; c <= sens1.cols.length + 1; c++) r.getCell(c).numFmt = '0.00"x"';
  });

  // Spacer + Matrix #2: Pre-Money Valuation (INR Cr) x Future Dilution (%)
  s5.addRow([]);
  const headerRow2 = sens1.rows.length + 3;
  const sens2 = liveComputed.valuationVsDilutionSensitivity;
  const h5bCols: ExcelJS.CellValue[] = [
    'MOIC: Pre-Money (Cr) \\ Dilution',
    ...sens2.cols.map((dilVal) => {
      const delta = Number(((dilVal - s.futureDilutionPct) / 100).toFixed(6));
      return {
        formula: signedOffsetFormula("'1_Assumptions'!$B$11", delta, 0, 0.9),
        result: dilVal / 100,
      };
    }),
  ];
  const h5b = s5.addRow(h5bCols);
  h5b.eachCell((c, colIdx) => {
    c.fill = subHeaderFill;
    c.font = headerFont;
    if (colIdx > 1) c.numFmt = '0.0%';
  });

  sens2.rows.forEach((preVal, rIdx) => {
    const excelRow2 = headerRow2 + 1 + rIdx;
    const isBasePre = Math.abs(preVal - s.preMoneyValuationCr) < 1e-6;
    const factor = Number((preVal / s.preMoneyValuationCr).toFixed(6));
    const preFormula = isBasePre
      ? "'1_Assumptions'!$B$6"
      : `MAX(1,ROUND('1_Assumptions'!$B$6*${factor},2))`;

    const rowCells: ExcelJS.CellValue[] = [{ formula: preFormula, result: preVal }];
    sens2.cols.forEach((dilVal, cIdx) => {
      const colLetter = String.fromCharCode(66 + cIdx);
      const revTerm = `'1_Assumptions'!$B$7*POWER(1+'1_Assumptions'!$B$8,'1_Assumptions'!$B$13)`;
      const valBase = `IF('1_Assumptions'!$B$15="ebitda",MAX(0,(${revTerm})*'1_Assumptions'!$B$10),${revTerm})`;
      const cellRaw = computeSingleScenarioRaw({
        ...s,
        preMoneyValuationCr: preVal,
        futureDilutionPct: dilVal,
      });
      rowCells.push({
        formula: `IF(OR('1_Assumptions'!$B$5<=0,$A${excelRow2}+'1_Assumptions'!$B$5<=0),0,(${valBase}*'1_Assumptions'!$B$12*(1-${colLetter}$${headerRow2}))/($A${excelRow2}+'1_Assumptions'!$B$5))`,
        result: cellRaw.moic,
      });
    });
    const r = s5.addRow(rowCells);
    r.getCell(1).numFmt = '#,##0.00';
    r.getCell(1).font = { bold: true };
    for (let c = 2; c <= sens2.cols.length + 1; c++) r.getCell(c).numFmt = '0.00"x"';
  });

  // TAB 6: Source Register
  const s6 = wb.addWorksheet('6_Source_Register');
  s6.columns = [{ width: 24 }, { width: 22 }, { width: 58 }];
  const h6 = s6.addRow(['Input Field', 'Epistemic Classification', 'Source / Provenance Note']);
  h6.eachCell((c) => { c.fill = headerFill; c.font = headerFont; });
  for (const p of model.provenance ?? []) {
    s6.addRow([safeStr(p.field), safeStr(p.tag.replace(/_/g, ' ')), safeStr(p.originNote)]);
  }
  if (!model.provenance || model.provenance.length === 0) {
    s6.addRow([
      'All inputs',
      'user assumption',
      'Standalone analyst assumptions entered directly in IC Financial Modelling.',
    ]);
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
  const cleanClientId = input.id !== undefined ? input.id.trim() : undefined;
  if (cleanClientId !== undefined && !SAFE_MODEL_ID_RE.test(cleanClientId)) {
    throw new Error(
      'Invalid financial model ID format (allowed: 3-80 alphanumeric, underscore, or hyphen characters).'
    );
  }

  const existing = cleanClientId ? await getFinancialModel(principal, cleanClientId) : null;

  // Validate explicitly referenced org-scoped entities before mutating
  let linkedThesis: ThesisDocument | null = null;
  const requestedThesisId = input.linkedThesisId?.trim() || undefined;
  if (requestedThesisId) {
    linkedThesis = await getOrgThesis(principal, requestedThesisId);
    if (!linkedThesis) {
      throw new Error(`NOT_FOUND: Referenced thesis "${requestedThesisId}" not found in your organisation.`);
    }
  }

  const requestedDealId = input.linkedDealId?.trim() || undefined;
  if (requestedDealId) {
    const dealRow = await getDomainRecord(principal, 'deal_room', requestedDealId);
    if (!dealRow) {
      throw new Error(`NOT_FOUND: Referenced deal room "${requestedDealId}" not found in your organisation.`);
    }
  }

  const requestedCompanyId = input.companyId?.trim() || undefined;
  if (requestedCompanyId) {
    const compProfile = await getCompanyProfile(principal, requestedCompanyId);
    if (!compProfile) {
      throw new Error(`NOT_FOUND: Referenced company "${requestedCompanyId}" not found in your organisation.`);
    }
  }

  let companyId = requestedCompanyId ?? existing?.companyId;
  let companyName = input.companyName?.trim() || existing?.companyName;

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

  // Hydrate baseline inputs from linked thesis when creating a model (or newly linking a thesis)
  // without clobbering explicit caller input overrides or existing saved inputs.
  const shouldHydrateThesis =
    Boolean(linkedThesis) && (!existing || existing.linkedThesisId !== requestedThesisId);
  const thesisHydration = shouldHydrateThesis && linkedThesis
    ? deriveThesisBaselineInputs(linkedThesis)
    : { inputs: {}, provenance: [] };

  const explicitInputs = input.inputs ?? {};
  const explicitKeys = new Set(
    Object.entries(explicitInputs)
      .filter(([, v]) => v !== undefined)
      .map(([k]) => k)
  );

  const mergedInputs = sanitizeFinancialModelInputs({
    ...DEFAULT_FINANCIAL_MODEL_INPUTS,
    ...thesisHydration.inputs,
    ...(existing?.inputs ?? {}),
    ...explicitInputs,
  });

  // Merge provenance cleanly by field (caller provenance > existing > thesis hydration for non-overridden fields)
  const provByField = new Map<string, ModelAssumptionSource>();
  for (const p of thesisHydration.provenance) {
    if (!explicitKeys.has(p.field) && !existing) {
      provByField.set(p.field, p);
    } else if (!explicitKeys.has(p.field) && existing && existing.linkedThesisId !== requestedThesisId) {
      if (!provByField.has(p.field)) provByField.set(p.field, p);
    }
  }
  for (const p of existing?.provenance ?? []) {
    provByField.set(p.field, p);
  }
  if (input.provenance) {
    for (const p of input.provenance) {
      if (p && typeof p.field === 'string') {
        provByField.set(p.field, p);
      }
    }
  }
  const mergedProvenance = Array.from(provByField.values());

  const validCases = new Set(['Bear', 'Base', 'Bull', 'Custom']);
  const activeCase: 'Bear' | 'Base' | 'Bull' | 'Custom' =
    input.activeCase && validCases.has(input.activeCase)
      ? input.activeCase
      : existing?.activeCase ?? 'Base';

  const computed = computeIcFinancialModel(mergedInputs, activeCase);
  const now = new Date().toISOString();
  const modelId = existing?.id ?? cleanClientId ?? `fin_${crypto.randomBytes(5).toString('hex')}`;

  const record: IcFinancialModelRecord = {
    id: modelId,
    title:
      input.title?.trim() ||
      existing?.title ||
      (companyName ? `${companyName} — IC Return Model` : 'Standalone VC Return Model'),
    standalone: Boolean(input.standalone ?? !companyId),
    companyId,
    companyName,
    linkedThesisId: requestedThesisId ?? existing?.linkedThesisId,
    linkedDealId: requestedDealId ?? existing?.linkedDealId,
    activeCase,
    inputs: mergedInputs,
    provenance: mergedProvenance,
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
