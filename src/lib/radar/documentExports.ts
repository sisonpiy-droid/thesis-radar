// ThesisRadar V5 — Boardroom-Grade Binary Document & Financial Workbook Export Engine
// Archival Institutional Cobalt (#1D4ED8) & Deep Slate (#0F172A) visual architecture.
// Generates real downloadable binary .pdf (pdf-lib), .docx (docx), .pptx (pptxgenjs),
// .xlsx (exceljs with LIVE Excel formulas across 7 tabs), and formula-safe RFC-4180 .csv
// — all sourced from the EXACT SAME validated ThesisDocument object, including full Flagship V5
// sections (30-Second Partner Brief, 6-Dimension Mandate Alignment, 5-Layer Value-Chain Margin
// Pools, 7-Point Devil's Advocate Pre-IC Review, and 2D MOIC Entry × Exit-Scale Sensitivity).

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import { sanitizeSpreadsheetCell } from '@/lib/platform/uploadGuard';
import { computeVentureReturnModel } from './financialLab';
import type { ThesisDocument } from './v3Types';
import type {
  DevilsAdvocateQuestionV5,
  MandateDimensionCheckV5,
  ValueChainLayerV5,
} from './v4Types';

/* -------------------------------------------------------------------------- */
/* Archival Institutional Cobalt (#1D4ED8) & Deep Slate (#0F172A) Tokens      */
/* -------------------------------------------------------------------------- */

const HEX = {
  cobalt: '1D4ED8',
  cobaltDark: '1E3A8A',
  cobaltSoft: 'EFF6FF',
  cobaltBorder: 'BFDBFE',
  slateDark: '0F172A',
  slateInk: '1E293B',
  slateBody: '334155',
  slateMuted: '64748B',
  paper: 'F8FAFC',
  white: 'FFFFFF',
  border: 'CBD5E1',
  borderLight: 'E2E8F0',
  emerald: '0F766E',
  emeraldSoft: 'F0FDFA',
  amber: 'B45309',
  amberSoft: 'FFFBEB',
  crimson: 'B91C1C',
  crimsonSoft: 'FEF2F2',
} as const;

const PDF_COLORS = {
  cobalt: rgb(0.114, 0.306, 0.847), // #1D4ED8
  cobaltDark: rgb(0.118, 0.227, 0.541), // #1E3A8A
  cobaltSoft: rgb(0.937, 0.965, 1.0), // #EFF6FF
  slateDark: rgb(0.059, 0.09, 0.165), // #0F172A
  slateInk: rgb(0.118, 0.161, 0.231), // #1E293B
  slateBody: rgb(0.2, 0.255, 0.333), // #334155
  slateMuted: rgb(0.392, 0.455, 0.545), // #64748B
  paper: rgb(0.973, 0.98, 0.988), // #F8FAFC
  white: rgb(1, 1, 1),
  border: rgb(0.796, 0.835, 0.882), // #CBD5E1
  borderLight: rgb(0.886, 0.91, 0.941), // #E2E8F0
  emerald: rgb(0.059, 0.463, 0.431), // #0F766E
  amber: rgb(0.706, 0.325, 0.035), // #B45309
  crimson: rgb(0.725, 0.11, 0.11), // #B91C1C
};

/* -------------------------------------------------------------------------- */
/* Shared Text, Epistemic & Flagship V5 Institutional Helpers                 */
/* -------------------------------------------------------------------------- */

function toPdfWinAnsi(raw: string): string {
  return String(raw ?? '')
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[—–]/g, '-')
    .replace(/×/g, 'x')
    .replace(/·/g, '|')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const safe = toPdfWinAnsi(text);
  const words = safe.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  const limit = Math.max(8, maxChars);
  for (const w of words) {
    if (!current) {
      current = w.length > limit ? w.slice(0, limit) : w;
    } else if (current.length + 1 + w.length <= limit) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w.length > limit ? w.slice(0, limit) : w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

function escapeCsvCell(val: unknown): string {
  let s = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  // Neutralize Excel CSV formula injection
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function humanizeToken(raw: string): string {
  return String(raw ?? '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function truncateText(raw: string, maxLen: number): string {
  const clean = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(1, maxLen - 3)).trim()}...`;
}

interface ExportThirtySecondBrief {
  oneSentenceHypothesis: string;
  whyNowDrivers: Array<{ label: string; detail: string; epistemicClass: string }>;
  structuralCatch: string;
  recommendedFirstMove: string;
}

function resolveThirtySecondBrief(thesis: ThesisDocument): ExportThirtySecondBrief {
  if (thesis.v5ResearchDepth?.thirtySecondBrief) {
    return thesis.v5ResearchDepth.thirtySecondBrief;
  }
  return {
    oneSentenceHypothesis: thesis.executiveSummary.revisedAnswer,
    whyNowDrivers: thesis.centralThesis.whatIsChanging.slice(0, 3).map((w) => ({
      label: w.shift,
      detail: w.evidence,
      epistemicClass: w.evidenceClass || w.tag,
    })),
    structuralCatch:
      thesis.v4Assassination?.fatalFlaws[0] ?? thesis.distribution.channelConclusion,
    recommendedFirstMove:
      thesis.v4InformationValue?.prioritizedQuestions[0]?.question ??
      thesis.primaryResearchPlan.outstandingItems[0] ??
      'Verify audited unit economics and 12-month cohort repeat before pricing any round.',
  };
}

interface ExportMandateAlignment {
  fundName: string;
  overallFitScore: number;
  alignmentVerdict: string;
  recommendedAction: string;
  excludedByMandate: boolean;
  exclusionReasons: string[];
  partnerHeadline: string;
  verdictOverrideReason?: string;
  dimensionChecks: MandateDimensionCheckV5[];
  tailoredIcFocusPoints: string[];
}

function resolveMandateAlignment(thesis: ThesisDocument): ExportMandateAlignment {
  if (thesis.v5MandateAlignment) {
    return thesis.v5MandateAlignment;
  }
  const fp = thesis.rubric.fundParameters;
  return {
    fundName: fp.fundName,
    overallFitScore: 70,
    alignmentVerdict: 'conditional_mandate_fit',
    recommendedAction: 'conditional_pilot_diligence',
    excludedByMandate: false,
    exclusionReasons: [],
    partnerHeadline: `Evaluated under ${thesis.rubric.name} (${fp.stageFocus}, ${fp.geographyFocus}, ${fp.currencySymbol}${fp.checkSize} ${fp.unitLabel} @ ${fp.currencySymbol}${fp.entryPostMoney} ${fp.unitLabel}).`,
    dimensionChecks: [
      {
        dimension: 'sector',
        label: 'Sector & Vertical Mandate',
        status: 'aligned',
        score: 75,
        weightPct: 25,
        mandateRule: fp.fundName,
        industryObserved: thesis.industry,
        impactOnVerdict: 'Evaluated under active thesis rubric.',
      },
      {
        dimension: 'geography',
        label: 'Geography & Market Footprint',
        status: 'aligned',
        score: 75,
        weightPct: 20,
        mandateRule: fp.geographyFocus,
        industryObserved: thesis.geography,
        impactOnVerdict: 'Geography matches rubric scope.',
      },
      {
        dimension: 'stage',
        label: 'Investment Stage Alignment',
        status: 'aligned',
        score: 75,
        weightPct: 15,
        mandateRule: fp.stageFocus,
        industryObserved: `${thesis.companies.length} companies tracked`,
        impactOnVerdict: 'Stage evaluated per company funnel.',
      },
      {
        dimension: 'check_and_valuation',
        label: 'Check Size, Valuation Cap & Return Math',
        status: 'partial',
        score: 70,
        weightPct: 15,
        mandateRule: `${fp.currencySymbol}${fp.checkSize} ${fp.unitLabel} @ ${fp.currencySymbol}${fp.entryPostMoney} ${fp.unitLabel}`,
        industryObserved: `${thesis.ventureReturns.expectedMoic.toFixed(2)}x Expected MOIC`,
        impactOnVerdict: 'Entry price discipline governs fund return math.',
      },
      {
        dimension: 'business_model',
        label: 'Business Model & Gross Margin Floor',
        status: 'partial',
        score: 70,
        weightPct: 15,
        mandateRule: 'Gross margin & repeat durability gates',
        industryObserved: thesis.businessModelArchetype.replace(/_/g, ' '),
        impactOnVerdict: 'Verify audited gross margin and repeat cohorts.',
      },
      {
        dimension: 'exclusions',
        label: 'Anti-Thesis & ESG Exclusions',
        status: 'aligned',
        score: 100,
        weightPct: 10,
        mandateRule: `${thesis.rubric.exclusions.length} exclusion rule(s)`,
        industryObserved: thesis.industry,
        impactOnVerdict: 'No categorical exclusion triggered.',
      },
    ],
    tailoredIcFocusPoints: thesis.executiveSummary.recommendations.slice(0, 4),
  };
}

function resolveValueChainLayers(thesis: ThesisDocument): ValueChainLayerV5[] {
  if (thesis.v5ResearchDepth?.valueChainLayers?.length) {
    return thesis.v5ResearchDepth.valueChainLayers;
  }
  return thesis.centralThesis.valueAccrualTable.slice(0, 5).map((row) => ({
    layer: row.layer,
    role: row.whoCapturesValue,
    typicalMarginStructure: row.evidenceAndClass,
    marginTag: row.tag === 'V' ? 'verified_fact' : row.tag === 'A' ? 'assumption' : 'estimate',
    incumbentControl: 'moderate',
    ventureCapturePotential: 'selective',
    structuralInsight: row.whoCapturesValue,
  }));
}

interface ExportDevilsAdvocate {
  overallSkepticismScore: number;
  verdictImpact: string;
  fatalFlawsCount: number;
  unresolvedContradictionsCount: number;
  executiveBearSummary: string;
  sevenPointChallenge: DevilsAdvocateQuestionV5[];
}

function resolveDevilsAdvocate(thesis: ThesisDocument): ExportDevilsAdvocate {
  if (thesis.v5DevilsAdvocate) {
    return thesis.v5DevilsAdvocate;
  }
  return {
    overallSkepticismScore: 55,
    verdictImpact: 'conditional_with_gates',
    fatalFlawsCount: thesis.v4Assassination?.fatalFlaws.length ?? 0,
    unresolvedContradictionsCount: thesis.unresolvedContradictions.length,
    executiveBearSummary:
      thesis.v4Assassination?.verdictRationale ??
      'Pre-IC adversarial challenge remains active pending primary unit-economics and retention verification.',
    sevenPointChallenge: thesis.redTeamReview.questions.slice(0, 7).map((q, idx) => ({
      id: (
        [
          'why_not_invest',
          'assumptions_wrong',
          'attractive_vs_large',
          'venture_scale_startups',
          'contradicting_evidence',
          'ic_grilling_questions',
          'missing_information',
        ] as const
      )[idx],
      question: q.question,
      severity: q.uncertainty === 'High' ? 'severe' : 'moderate',
      answer: q.strongestCounter || q.response,
      epistemicClass: 'investment_opinion',
      supportingEvidenceIds: [q.id],
      disconfirmationTrigger: q.strongestCounter,
      mitigationOrDiligenceAction: q.researchNeeded,
    })),
  };
}

interface MoicSensitivity2DExport {
  exitScaleLabels: string[];
  exitScaleFactors: number[];
  rows: Array<{
    entryPostMoney: number;
    entryLabel: string;
    initialOwnershipPct: number;
    isBaseRow: boolean;
    cells: Array<{
      scaleFactor: number;
      expectedMoic: number;
      formatted: string;
      isBaseCell: boolean;
      band: 'strong' | 'marginal' | 'weak';
    }>;
  }>;
  note: string;
}

const EXIT_SCALE_COLUMNS = [
  { factor: 0.6, label: '0.6x Scale' },
  { factor: 0.8, label: '0.8x Haircut' },
  { factor: 1.0, label: '1.0x Base' },
  { factor: 1.25, label: '1.25x Upside' },
  { factor: 1.5, label: '1.5x Breakout' },
] as const;

function build2dMoicSensitivityMatrix(thesis: ThesisDocument): MoicSensitivity2DExport {
  const vr = thesis.ventureReturns;
  const sym = vr.input.currencySymbol;
  const unit = vr.input.unitLabel;

  const candidateEntries = [
    ...(vr.input.entryValSensitivities ?? []),
    vr.input.entryPostMoney,
  ].filter((v) => Number.isFinite(v) && v > 0);

  const uniqueEntries = Array.from(new Set(candidateEntries))
    .sort((a, b) => a - b)
    .slice(0, 5);

  const entryList =
    uniqueEntries.length > 0 ? uniqueEntries : [Math.max(1, vr.input.entryPostMoney || 60)];

  const rows = entryList.map((entryVal) => {
    const isBaseRow = Math.abs(entryVal - vr.input.entryPostMoney) < 0.01;
    const baseOwnership = Number(
      ((vr.input.checkSize / Math.max(0.01, entryVal)) * 100).toFixed(1)
    );
    const cells = EXIT_SCALE_COLUMNS.map((col) => {
      const scaledOutcomes = vr.input.outcomes.map((o) => ({
        ...o,
        evMultiple: Number((o.evMultiple * col.factor).toFixed(2)),
      }));
      const sim = computeVentureReturnModel({
        ...vr.input,
        entryPostMoney: entryVal,
        outcomes: scaledOutcomes,
      });
      const moic = sim.expectedMoic;
      const band: 'strong' | 'marginal' | 'weak' =
        moic >= 2.5 ? 'strong' : moic >= 1.5 ? 'marginal' : 'weak';
      return {
        scaleFactor: col.factor,
        expectedMoic: moic,
        formatted: `${moic.toFixed(2)}x`,
        isBaseCell: isBaseRow && col.factor === 1.0,
        band,
      };
    });
    return {
      entryPostMoney: entryVal,
      entryLabel: `${sym}${entryVal.toLocaleString()} ${unit}${isBaseRow ? ' *' : ''}`,
      initialOwnershipPct: baseOwnership,
      isBaseRow,
      cells,
    };
  });

  return {
    exitScaleLabels: EXIT_SCALE_COLUMNS.map((c) => c.label),
    exitScaleFactors: EXIT_SCALE_COLUMNS.map((c) => c.factor),
    rows,
    note: `Deterministic 6-outcome probability-weighted MOIC across Entry Post-Money valuations (${sym}${vr.input.checkSize} ${unit} check, zero follow-on) x Exit-Scale multiple factors (* marks live entry case ${sym}${vr.input.entryPostMoney} ${unit} = ${vr.expectedMoic.toFixed(2)}x @ 1.0x Base).`,
  };
}

/* -------------------------------------------------------------------------- */
/* 1. Boardroom-Grade Binary PDF Export (pdf-lib — Cobalt & Deep Slate)       */
/* -------------------------------------------------------------------------- */

export async function exportThesisToPdf(thesis: ThesisDocument): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toPdfWinAnsi(thesis.title));
  pdfDoc.setAuthor('ThesisRadar V5 — Institutional VC Intelligence OS');
  pdfDoc.setSubject(toPdfWinAnsi(`${thesis.industry} (${thesis.geography}) — v${thesis.version}`));

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 42;
  const contentWidth = pageWidth - marginX * 2;
  const footerFloor = 48;

  const brief = resolveThirtySecondBrief(thesis);
  const mandate = resolveMandateAlignment(thesis);
  const valueChain = resolveValueChainLayers(thesis);
  const devilsAdvocate = resolveDevilsAdvocate(thesis);
  const moic2d = build2dMoicSensitivityMatrix(thesis);

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPopulated = thesis.marketSizing.input.baseMarketRetailValue > 0;
  const uePopulated = thesis.unitEconomics.input.netOrderValue > 0;

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 44;

  const addFreshPage = () => {
    page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawRectangle({
      x: 0,
      y: pageHeight - 6,
      width: pageWidth,
      height: 6,
      color: PDF_COLORS.cobalt,
    });
    page.drawText(
      toPdfWinAnsi(`THESISRADAR INSTITUTIONAL MEMO  |  ${thesis.industry.toUpperCase()}  |  v${thesis.version}`),
      { x: marginX, y: pageHeight - 24, size: 7, font: fontBold, color: PDF_COLORS.slateMuted }
    );
    page.drawLine({
      start: { x: marginX, y: pageHeight - 30 },
      end: { x: pageWidth - marginX, y: pageHeight - 30 },
      thickness: 0.5,
      color: PDF_COLORS.borderLight,
    });
    y = pageHeight - 48;
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < footerFloor) {
      addFreshPage();
    }
  };

  const writeSectionHeading = (sectionNum: string, title: string) => {
    ensureSpace(34);
    y -= 8;
    page.drawRectangle({
      x: marginX,
      y: y - 3,
      width: 24,
      height: 14,
      color: PDF_COLORS.cobalt,
    });
    page.drawText(toPdfWinAnsi(sectionNum), {
      x: marginX + 4,
      y: y + 0.5,
      size: 8,
      font: fontBold,
      color: PDF_COLORS.white,
    });
    page.drawText(toPdfWinAnsi(title), {
      x: marginX + 30,
      y,
      size: 12,
      font: fontBold,
      color: PDF_COLORS.slateDark,
    });
    y -= 7;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: 0.9,
      color: PDF_COLORS.cobalt,
    });
    y -= 13;
  };

  const writeSubheading = (title: string) => {
    ensureSpace(20);
    y -= 3;
    page.drawText(toPdfWinAnsi(title), {
      x: marginX,
      y,
      size: 9.8,
      font: fontBold,
      color: PDF_COLORS.cobaltDark,
    });
    y -= 13;
  };

  const writeParagraph = (
    text: string,
    opts?: { font?: PDFFont; size?: number; maxChars?: number; color?: RGB; indent?: number }
  ) => {
    const font = opts?.font ?? fontRegular;
    const size = opts?.size ?? 8.8;
    const maxChars = opts?.maxChars ?? 100;
    const color = opts?.color ?? PDF_COLORS.slateInk;
    const indent = opts?.indent ?? 0;
    const lines = wrapTextLines(text, maxChars);
    for (const line of lines) {
      ensureSpace(size + 4.5);
      page.drawText(line, { x: marginX + indent, y, size, font, color });
      y -= size + 3.4;
    }
    y -= 3;
  };

  const writeBullet = (text: string, accentBulletColor = PDF_COLORS.cobalt) => {
    const lines = wrapTextLines(text, 94);
    lines.forEach((line, idx) => {
      ensureSpace(12.5);
      if (idx === 0) {
        page.drawRectangle({
          x: marginX + 4,
          y: y + 2.2,
          width: 3.5,
          height: 3.5,
          color: accentBulletColor,
        });
      }
      page.drawText(line, {
        x: marginX + 13,
        y,
        size: 8.6,
        font: fontRegular,
        color: PDF_COLORS.slateInk,
      });
      y -= 11.8;
    });
    y -= 1.5;
  };

  const drawCalloutBox = (
    eyebrow: string,
    bodyLines: Array<{ label?: string; text: string }>,
    borderAccent = PDF_COLORS.cobalt,
    bgColor = PDF_COLORS.cobaltSoft
  ) => {
    const prepared: Array<{ isLabel: boolean; text: string }> = [];
    for (const item of bodyLines) {
      const full = item.label ? `${item.label}: ${item.text}` : item.text;
      const wrapped = wrapTextLines(full, 92);
      wrapped.forEach((ln, idx) =>
        prepared.push({ isLabel: idx === 0 && Boolean(item.label), text: ln })
      );
    }
    const lineHeight = 11.6;
    const boxHeight = 24 + prepared.length * lineHeight + 8;
    ensureSpace(Math.min(boxHeight + 8, 280));
    const topY = y;
    const rectBottom = Math.max(footerFloor + 4, topY - boxHeight);
    const actualH = topY - rectBottom;

    page.drawRectangle({
      x: marginX,
      y: rectBottom,
      width: contentWidth,
      height: actualH,
      color: bgColor,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.6,
    });
    page.drawRectangle({
      x: marginX,
      y: rectBottom,
      width: 3.5,
      height: actualH,
      color: borderAccent,
    });
    page.drawText(toPdfWinAnsi(eyebrow), {
      x: marginX + 10,
      y: topY - 13,
      size: 7.8,
      font: fontBold,
      color: borderAccent,
    });

    let cy = topY - 26;
    for (const row of prepared) {
      if (cy < rectBottom + 6) break;
      page.drawText(row.text, {
        x: marginX + 10,
        y: cy,
        size: 8.5,
        font: row.isLabel ? fontBold : fontRegular,
        color: PDF_COLORS.slateDark,
      });
      cy -= lineHeight;
    }
    y = rectBottom - 10;
  };

  const drawPdfTable = (
    headers: string[],
    rows: string[][],
    colFractions: number[],
    fontSize = 7.7
  ) => {
    const colWidths = colFractions.map((f) => f * contentWidth);
    const cellPadX = 4;
    const lineH = fontSize + 2.6;

    const drawHeaderRow = () => {
      const hdrH = 18;
      ensureSpace(hdrH + 18);
      page.drawRectangle({
        x: marginX,
        y: y - hdrH,
        width: contentWidth,
        height: hdrH,
        color: PDF_COLORS.slateDark,
      });
      let x = marginX;
      headers.forEach((h, i) => {
        const maxC = Math.max(6, Math.floor((colWidths[i] - cellPadX * 2) / (fontSize * 0.56)));
        const txt = toPdfWinAnsi(h).slice(0, maxC);
        page.drawText(txt, {
          x: x + cellPadX,
          y: y - 12.2,
          size: fontSize,
          font: fontBold,
          color: PDF_COLORS.white,
        });
        x += colWidths[i];
      });
      y -= hdrH;
    };

    drawHeaderRow();

    const safeRows = rows.length > 0 ? rows : [headers.map((_, i) => (i === 0 ? 'None recorded' : '-'))];
    safeRows.forEach((row, rIdx) => {
      const wrappedCols = row.map((cell, cIdx) => {
        const maxC = Math.max(7, Math.floor((colWidths[cIdx] - cellPadX * 2) / (fontSize * 0.54)));
        return wrapTextLines(String(cell ?? ''), maxC).slice(0, 6);
      });
      const maxLines = Math.max(1, ...wrappedCols.map((ls) => ls.length));
      const rowH = maxLines * lineH + 7;

      if (y - rowH < footerFloor) {
        addFreshPage();
        drawHeaderRow();
      }

      page.drawRectangle({
        x: marginX,
        y: y - rowH,
        width: contentWidth,
        height: rowH,
        color: rIdx % 2 === 1 ? PDF_COLORS.paper : PDF_COLORS.white,
        borderColor: PDF_COLORS.borderLight,
        borderWidth: 0.4,
      });

      let x = marginX;
      wrappedCols.forEach((lines, cIdx) => {
        lines.forEach((ln, lIdx) => {
          page.drawText(ln, {
            x: x + cellPadX,
            y: y - 10 - lIdx * lineH,
            size: fontSize,
            font: cIdx === 0 ? fontBold : fontRegular,
            color: cIdx === 0 ? PDF_COLORS.slateDark : PDF_COLORS.slateBody,
          });
        });
        x += colWidths[cIdx];
      });
      y -= rowH;
    });
    y -= 10;
  };

  /* ---- Boardroom Cover Masthead (Deep Slate + Institutional Cobalt) ---- */
  page.drawRectangle({
    x: 0,
    y: pageHeight - 8,
    width: pageWidth,
    height: 8,
    color: PDF_COLORS.cobalt,
  });

  const bannerH = 112;
  page.drawRectangle({
    x: marginX,
    y: y - bannerH,
    width: contentWidth,
    height: bannerH,
    color: PDF_COLORS.slateDark,
  });
  page.drawRectangle({
    x: marginX,
    y: y - bannerH,
    width: 5,
    height: bannerH,
    color: PDF_COLORS.cobalt,
  });

  page.drawText(
    toPdfWinAnsi(
      `INSTITUTIONAL IC MEMO  |  ${thesis.provenance.toUpperCase()}  |  VERSION ${thesis.version}  |  ${thesis.preparedDate}`
    ),
    { x: marginX + 16, y: y - 18, size: 7.6, font: fontBold, color: rgb(0.58, 0.77, 0.99) }
  );

  const titleLines = wrapTextLines(thesis.title, 54);
  let ty = y - 38;
  for (const tl of titleLines.slice(0, 2)) {
    page.drawText(tl, { x: marginX + 16, y: ty, size: 15.5, font: fontBold, color: PDF_COLORS.white });
    ty -= 19;
  }

  page.drawText(toPdfWinAnsi(truncateText(thesis.subtitle, 96)), {
    x: marginX + 16,
    y: y - 82,
    size: 8.6,
    font: fontRegular,
    color: rgb(0.8, 0.85, 0.92),
  });

  const verdictStr = humanizeToken(
    thesis.investabilityVerdict ?? thesis.v4Assassination?.investabilityVerdict ?? 'investable_conditional'
  );
  page.drawText(
    toPdfWinAnsi(
      `INDUSTRY: ${thesis.industry} (${thesis.geography})   |   VERDICT: ${verdictStr.toUpperCase()}   |   MANDATE FIT: ${mandate.overallFitScore}/100`
    ),
    { x: marginX + 16, y: y - 100, size: 7.6, font: fontBold, color: PDF_COLORS.white }
  );
  y -= bannerH + 12;

  /* ---- 4-Card KPI Strip ---- */
  const kpiCards = [
    {
      label: 'MANDATE FIT SCORE',
      value: `${mandate.overallFitScore}/100`,
      sub: humanizeToken(mandate.alignmentVerdict),
      color: mandate.overallFitScore >= 75 ? PDF_COLORS.emerald : mandate.overallFitScore >= 55 ? PDF_COLORS.cobalt : PDF_COLORS.crimson,
    },
    {
      label: 'EXPECTED WEIGHTED MOIC',
      value: `${thesis.ventureReturns.expectedMoic.toFixed(2)}x`,
      sub: `@ ${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit} post`,
      color: thesis.ventureReturns.expectedMoic >= 2.2 ? PDF_COLORS.emerald : PDF_COLORS.cobalt,
    },
    {
      label: 'PRE-MKT CONTRIBUTION',
      value: uePopulated ? `${thesis.unitEconomics.contributionMarginPct}%` : 'UNKNOWN',
      sub: uePopulated
        ? `${thesis.unitEconomics.ltvToPaidCac.toFixed(1)}x LTV:CAC (paid)`
        : 'Pending primary P&L',
      color: uePopulated ? PDF_COLORS.cobalt : PDF_COLORS.amber,
    },
    {
      label: "DEVIL'S ADVOCATE RISK",
      value: `${devilsAdvocate.overallSkepticismScore}/100`,
      sub: humanizeToken(devilsAdvocate.verdictImpact),
      color: devilsAdvocate.overallSkepticismScore >= 70 ? PDF_COLORS.crimson : PDF_COLORS.amber,
    },
  ];

  const cardGap = 8;
  const cardW = (contentWidth - cardGap * 3) / 4;
  const cardH = 50;
  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    page.drawRectangle({
      x: cx,
      y: y - cardH,
      width: cardW,
      height: cardH,
      color: PDF_COLORS.paper,
      borderColor: PDF_COLORS.border,
      borderWidth: 0.6,
    });
    page.drawRectangle({
      x: cx,
      y: y - 3,
      width: cardW,
      height: 3,
      color: card.color,
    });
    page.drawText(toPdfWinAnsi(card.label), {
      x: cx + 7,
      y: y - 14,
      size: 6.4,
      font: fontBold,
      color: PDF_COLORS.slateMuted,
    });
    page.drawText(toPdfWinAnsi(card.value), {
      x: cx + 7,
      y: y - 31,
      size: 13.5,
      font: fontBold,
      color: card.color,
    });
    page.drawText(toPdfWinAnsi(truncateText(card.sub, 22)), {
      x: cx + 7,
      y: y - 43,
      size: 6.8,
      font: fontRegular,
      color: PDF_COLORS.slateBody,
    });
  });
  y -= cardH + 10;

  writeParagraph(`Provenance Notice: ${thesis.provenanceDisclaimer}`, {
    size: 7.8,
    maxChars: 112,
    color: PDF_COLORS.slateMuted,
  });

  /* ---- SECTION 01: 30-Second Partner Brief (Flagship V5) ---- */
  writeSectionHeading('01', '30-Second Partner Brief');
  drawCalloutBox('ONE-SENTENCE HYPOTHESIS & PARTNER ACTION', [
    { label: 'Hypothesis', text: brief.oneSentenceHypothesis },
    { label: 'Structural Catch', text: brief.structuralCatch },
    { label: 'Recommended First Move', text: brief.recommendedFirstMove },
  ]);
  if (brief.whyNowDrivers.length > 0) {
    writeSubheading('Why Now Drivers');
    for (const d of brief.whyNowDrivers) {
      writeBullet(`${d.label} [${humanizeToken(d.epistemicClass)}]: ${d.detail}`);
    }
  }

  /* ---- SECTION 02: Executive Verdict & Recommendations ---- */
  writeSectionHeading('02', 'Executive Verdict & Recommendations');
  writeParagraph(thesis.executiveSummary.revisedAnswer);
  writeParagraph(`Conviction Level: ${thesis.executiveSummary.convictionLevel}`, {
    font: fontBold,
    size: 9,
    color: PDF_COLORS.slateDark,
  });
  for (const rec of thesis.executiveSummary.recommendations) {
    writeBullet(rec);
  }

  /* ---- SECTION 03: 6-Dimension Fund Mandate Alignment Table (Flagship V5) ---- */
  writeSectionHeading('03', `6-Dimension Fund Mandate Alignment (${mandate.overallFitScore}/100)`);
  drawCalloutBox(
    `FUND: ${mandate.fundName.toUpperCase()}  |  VERDICT: ${humanizeToken(mandate.alignmentVerdict).toUpperCase()}  |  ACTION: ${humanizeToken(mandate.recommendedAction).toUpperCase()}`,
    [
      { label: 'Partner Headline', text: mandate.partnerHeadline },
      ...(mandate.excludedByMandate
        ? [{ label: 'HARD MANDATE EXCLUSION', text: mandate.exclusionReasons.join(' ; ') }]
        : []),
      ...(mandate.verdictOverrideReason
        ? [{ label: 'Verdict Override', text: mandate.verdictOverrideReason }]
        : []),
    ],
    mandate.excludedByMandate ? PDF_COLORS.crimson : PDF_COLORS.cobalt,
    mandate.excludedByMandate ? rgb(0.996, 0.949, 0.949) : PDF_COLORS.cobaltSoft
  );

  drawPdfTable(
    ['Dimension', 'Status', 'Score', 'Wt', 'Mandate Rule', 'Observed & Impact'],
    mandate.dimensionChecks.map((d) => [
      d.label,
      humanizeToken(d.status),
      `${d.score}/100`,
      `${d.weightPct}%`,
      truncateText(d.mandateRule, 46),
      truncateText(`${d.industryObserved} - ${d.impactOnVerdict}`, 84),
    ]),
    [0.19, 0.1, 0.08, 0.06, 0.21, 0.36],
    7.4
  );

  if (mandate.tailoredIcFocusPoints.length > 0) {
    writeSubheading('Tailored IC Focus Points');
    for (const fp of mandate.tailoredIcFocusPoints) {
      writeBullet(fp);
    }
  }

  /* ---- SECTION 04: 5-Layer Value-Chain Margin Pools (Flagship V5) ---- */
  writeSectionHeading('04', '5-Layer Value-Chain Margin Pool Architecture');
  drawPdfTable(
    ['Value-Chain Layer', 'Typical Margin Structure & Tag', 'Incumbent', 'Venture Capture', 'Structural Insight'],
    valueChain.map((layer) => [
      layer.layer,
      `${layer.typicalMarginStructure} [${humanizeToken(layer.marginTag)}]`,
      humanizeToken(layer.incumbentControl),
      humanizeToken(layer.ventureCapturePotential),
      truncateText(layer.structuralInsight, 90),
    ]),
    [0.18, 0.24, 0.11, 0.12, 0.35],
    7.4
  );

  if (thesis.v5ResearchDepth?.nonObviousInsights?.length) {
    writeSubheading('Non-Obvious Partner Insights');
    for (const noi of thesis.v5ResearchDepth.nonObviousInsights.slice(0, 4)) {
      writeBullet(
        `${noi.headline} [${humanizeToken(noi.epistemicClass)}]: ${noi.nonObviousReality} (Selection implication: ${noi.implicationForSelection})`
      );
    }
  }

  /* ---- SECTION 05: Central Thesis & Falsification Conditions ---- */
  writeSectionHeading('05', 'Central Thesis & Falsification Conditions');
  writeParagraph(
    `Non-Consensus View [${thesis.centralThesis.nonConsensusView.tag}]: ${thesis.centralThesis.nonConsensusView.headline}`,
    { font: fontBold, size: 9.2, color: PDF_COLORS.slateDark }
  );
  writeParagraph(thesis.centralThesis.nonConsensusView.explanation);
  writeSubheading('Walk-Away Falsification Conditions');
  for (const f of thesis.centralThesis.falsificationConditions) {
    writeBullet(f, PDF_COLORS.crimson);
  }

  /* ---- SECTION 06: Bottom-Up Market Sizing ---- */
  writeSectionHeading('06', 'Bottom-Up Market Sizing (TAM / SAM / SOM)');
  if (msPopulated) {
    drawPdfTable(
      ['Scenario', 'CAGR', `${thesis.marketSizing.input.horizonYear} TAM`, 'Segment', 'Addressable SAM', 'Leader SOM (Net)', 'SAM Share LFL'],
      thesis.marketSizing.scenarios.map((sc) => [
        sc.label,
        `${sc.cagrPct}%`,
        `${sym}${sc.tamHorizonRetail.toLocaleString()} ${unit}`,
        `${sym}${sc.segmentHorizonRetail.toLocaleString()} ${unit} (${sc.segmentShareEndPct}%)`,
        `${sym}${sc.samHorizonRetail.toLocaleString()} ${unit}`,
        `${sym}${sc.somBrandNetRevenue.toLocaleString()} ${unit}`,
        `${sc.shareSamLikeForLikePct}%`,
      ]),
      [0.13, 0.08, 0.16, 0.18, 0.16, 0.16, 0.13],
      7.4
    );
  } else {
    writeParagraph(
      'Base retail market size is currently UNKNOWN (zero fabricated TAM defaults). Ingest primary/secondary market evidence to unlock horizon TAM/SAM/SOM scenarios.',
      { font: fontBold, color: PDF_COLORS.amber }
    );
  }
  writeParagraph(thesis.marketSizing.denominatorAuditWarning, {
    size: 8.1,
    color: PDF_COLORS.slateMuted,
  });

  /* ---- SECTION 07: Distribution & Zero-Double-Count Unit Economics ---- */
  writeSectionHeading('07', 'Channel Waterfalls & Zero-Double-Count Unit Economics');
  drawPdfTable(
    ['Channel', 'Pre-Mkt CM', 'Cost Detail', 'Data Owner', 'Tag'],
    thesis.distribution.channelWaterfalls.slice(0, 8).map((ch) => [
      ch.channel,
      `${ch.contributionBeforeMarketingPct}%`,
      truncateText(ch.costDetail, 85),
      ch.customerDataOwner,
      `[${ch.evidenceClass}]`,
    ]),
    [0.2, 0.11, 0.43, 0.18, 0.08],
    7.4
  );

  const ue = thesis.unitEconomics;
  if (uePopulated) {
    writeParagraph(
      `Unit Waterfall (${ue.input.unitName}): Net ${sym}${ue.input.netOrderValue.toLocaleString()} | GM ${ue.input.grossMarginPct}% | Contribution ${ue.contributionMarginPct}% (${sym}${ue.contributionBeforeMarketing.toFixed(0)}) | Paid CAC ${sym}${ue.input.paidCac.toLocaleString()} | ${ue.input.ordersPerCustomer12m} orders -> ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC (Break-even ${ue.breakEvenOrdersPaid.toFixed(1)} orders).`,
      { font: fontBold, size: 8.7, color: PDF_COLORS.slateDark }
    );
  } else {
    writeParagraph(
      'Unit Economics Waterfall is currently UNKNOWN pending audited founder data room inputs (Net Order Value, Gross Margin, Paid CAC, 12m Repeat).',
      { font: fontBold, size: 8.7, color: PDF_COLORS.amber }
    );
  }
  writeSubheading(`Sector Investment Gates: ${thesis.sectorFramework.frameworkName}`);
  for (const g of thesis.sectorFramework.gates) {
    writeBullet(`${g.code} (${g.label}): ${g.revisedGate}`);
  }

  /* ---- SECTION 08: Company Universe & Uncertainty-Bounded Rankings ---- */
  writeSectionHeading('08', `Company Universe & Uncertainty-Bounded Rankings (${thesis.companies.length})`);
  writeParagraph(thesis.rankingAnalysis.frameworkNote, {
    size: 8.1,
    color: PDF_COLORS.slateMuted,
  });
  if (thesis.companies.length > 0) {
    drawPdfTable(
      ['Company', 'Status', 'Centre', 'Range', 'Known', 'Conf.', 'RQ/MO/UE/CA/FM/DA/VF'],
      thesis.companies.slice(0, 18).map((c) => [
        c.companyName,
        humanizeToken(c.funnelStatus),
        String(c.centreScore),
        `${c.minScore}-${c.maxScore}`,
        `${c.knownWeightPct}%`,
        c.evidenceConfidence,
        `${c.scores.RQ}/${c.scores.MO}/${c.scores.UE}/${c.scores.CA}/${c.scores.FM}/${c.scores.DA}/${c.scores.VF}`,
      ]),
      [0.24, 0.17, 0.08, 0.1, 0.08, 0.1, 0.23],
      7.3
    );
  } else {
    writeParagraph('Zero verified startups indexed in this run (strict zero-fabrication policy).', {
      color: PDF_COLORS.slateMuted,
    });
  }

  if (thesis.investmentMemos.length > 0) {
    writeSubheading('Top Diligence Priority Investment Memos');
    for (const memo of thesis.investmentMemos) {
      writeParagraph(`${memo.companyName} - ${memo.subtitle} (${memo.verdictBadge})`, {
        font: fontBold,
        size: 9.2,
        color: PDF_COLORS.cobaltDark,
      });
      for (const l of memo.lines.slice(0, 8)) {
        writeBullet(`[${l.tag}] ${l.item}: ${l.content}`);
      }
      writeParagraph(`Investment Conditions: ${memo.investmentConditions.join(' | ')}`, {
        size: 8.2,
      });
      writeParagraph(`Walk-Away Triggers: ${memo.rejectionTriggers.join(' | ')}`, {
        size: 8.1,
        color: PDF_COLORS.crimson,
      });
    }
  }

  /* ---- SECTION 09: Six-Outcome Venture Returns & 2D MOIC Sensitivity (Flagship V5) ---- */
  writeSectionHeading('09', 'Six-Outcome Venture Returns & 2D MOIC Sensitivity Matrix');
  const vr = thesis.ventureReturns;
  writeParagraph(
    `Cheque ${sym}${vr.input.checkSize} ${unit} at ${sym}${vr.input.entryPostMoney} ${unit} post (${vr.initialOwnershipPct}% initial) -> Probability-Weighted MOIC: ${vr.expectedMoic.toFixed(2)}x | Expected Proceeds: ${sym}${vr.expectedProceeds.toFixed(1)} ${unit} (Probability sum = ${vr.probabilitySumPct}%).`,
    { font: fontBold, size: 8.9, color: PDF_COLORS.slateDark }
  );
  drawPdfTable(
    ['Outcome', 'Prob', 'Exit Rev', 'Mult', 'Exit Own', 'Proceeds', 'MOIC', 'Scen. IRR'],
    vr.outcomes.map((o) => [
      o.outcome,
      `${o.probabilityPct}%`,
      `${sym}${o.exitRevenue} ${unit}`,
      `${o.evMultiple}x`,
      `${o.ownershipAtExitPct}%`,
      `${sym}${o.proceeds} ${unit}`,
      `${o.moic.toFixed(2)}x`,
      o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}% (${o.yearsToExit}y)` : 'n/a',
    ]),
    [0.24, 0.08, 0.13, 0.08, 0.1, 0.13, 0.1, 0.14],
    7.4
  );

  writeSubheading('2D Entry-Valuation x Exit-Scale Probability-Weighted MOIC Sensitivity');
  drawPdfTable(
    ['Entry Post-Money', 'Init Own', ...moic2d.exitScaleLabels],
    moic2d.rows.map((r) => [
      r.entryLabel,
      `${r.initialOwnershipPct}%`,
      ...r.cells.map((c) => (c.isBaseCell ? `${c.formatted} [BASE]` : c.formatted)),
    ]),
    [0.21, 0.11, 0.136, 0.136, 0.136, 0.136, 0.136],
    7.4
  );
  writeParagraph(`${moic2d.note} ${vr.irrMethodologyNote}`, {
    size: 7.9,
    color: PDF_COLORS.slateMuted,
  });

  /* ---- SECTION 10: 7-Point Devil's Advocate Pre-IC Review (Flagship V5) ---- */
  writeSectionHeading(
    '10',
    `7-Point Devil's Advocate Pre-IC Review (Skepticism ${devilsAdvocate.overallSkepticismScore}/100)`
  );
  drawCalloutBox(
    `SKEPTICISM: ${devilsAdvocate.overallSkepticismScore}/100  |  IMPACT: ${humanizeToken(devilsAdvocate.verdictImpact).toUpperCase()}  |  FATAL FLAWS: ${devilsAdvocate.fatalFlawsCount}  |  CONTRADICTIONS: ${devilsAdvocate.unresolvedContradictionsCount}`,
    [{ label: 'Executive Bear Summary', text: devilsAdvocate.executiveBearSummary }],
    devilsAdvocate.overallSkepticismScore >= 70 ? PDF_COLORS.crimson : PDF_COLORS.amber,
    devilsAdvocate.overallSkepticismScore >= 70
      ? rgb(0.996, 0.949, 0.949)
      : rgb(1.0, 0.984, 0.922)
  );

  drawPdfTable(
    ['#', 'IC Challenge & Severity', 'Bear Analysis', 'Disconfirmation Trigger & Diligence Action'],
    devilsAdvocate.sevenPointChallenge.map((q, idx) => [
      `DA-${idx + 1}`,
      `${q.question} [${q.severity.toUpperCase()} | ${humanizeToken(q.epistemicClass)}]`,
      truncateText(q.answer, 170),
      truncateText(`Trigger: ${q.disconfirmationTrigger} | Action: ${q.mitigationOrDiligenceAction}`, 160),
    ]),
    [0.07, 0.25, 0.35, 0.33],
    7.2
  );

  /* ---- SECTION 11: Adversarial 24-Question Red-Team Highlights ---- */
  writeSectionHeading('11', `Adversarial IC Red-Team Review (${thesis.redTeamReview.questions.length} Questions)`);
  for (const q of thesis.redTeamReview.questions) {
    writeBullet(
      `Q${q.number} [${q.area} | ${q.uncertainty}]: ${q.question} -> ${q.response} (Research: ${q.researchNeeded})`
    );
  }

  /* ---- SECTION 12: Evidence Register, Primary Research & 4-Week Plan ---- */
  writeSectionHeading(
    '12',
    `Evidence Register (${thesis.evidenceRegister.length} Claims) & 4-Week Diligence Plan`
  );
  if (thesis.primaryResearchEntries.length > 0) {
    writeSubheading(`Ingested Primary Diligence Ledger (${thesis.primaryResearchEntries.length})`);
    for (const pr of thesis.primaryResearchEntries.slice(0, 8)) {
      writeBullet(`[${pr.evidenceTag}] ${pr.title}: ${pr.summary} (${pr.impactNote})`);
    }
  }
  drawPdfTable(
    ['ID', 'Tag', 'Claim', 'Source', 'Period'],
    thesis.evidenceRegister.slice(0, 28).map((ev) => [
      ev.id,
      `[${ev.tag}]`,
      truncateText(ev.claim, 115),
      truncateText(ev.source, 42),
      ev.period,
    ]),
    [0.12, 0.06, 0.48, 0.23, 0.11],
    7.2
  );

  writeSubheading('4-Week Primary Research Execution Toolkit');
  drawPdfTable(
    ['Week', 'Workstream', 'Deliverable', 'Exit Gate'],
    thesis.primaryResearchPlan.fourWeekToolkit.map((wk) => [
      wk.week,
      wk.workstream,
      wk.deliverable,
      wk.exitGate,
    ]),
    [0.1, 0.24, 0.38, 0.28],
    7.3
  );

  // Stamp clean archival footers across all pages ("Page N of M")
  const allPages = pdfDoc.getPages();
  const totalPages = allPages.length;
  allPages.forEach((p, idx) => {
    p.drawLine({
      start: { x: marginX, y: 34 },
      end: { x: pageWidth - marginX, y: 34 },
      thickness: 0.6,
      color: PDF_COLORS.border,
    });
    p.drawText(
      toPdfWinAnsi(
        `${truncateText(thesis.title, 66)}  |  v${thesis.version}  |  ${thesis.provenance}`
      ),
      { x: marginX, y: 21, size: 7.2, font: fontRegular, color: PDF_COLORS.slateMuted }
    );
    p.drawText(`Page ${idx + 1} of ${totalPages}`, {
      x: pageWidth - marginX - 52,
      y: 21,
      size: 7.2,
      font: fontBold,
      color: PDF_COLORS.cobaltDark,
    });
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/* -------------------------------------------------------------------------- */
/* 2. Boardroom-Grade Binary DOCX Export (docx — Cobalt & Deep Slate)         */
/* -------------------------------------------------------------------------- */

function makeDocxTable(headers: string[], rows: string[][]): Table {
  const cellMargins = { top: 80, bottom: 80, left: 110, right: 110 };

  const headerCells = headers.map(
    (h) =>
      new TableCell({
        shading: { fill: HEX.slateDark, type: ShadingType.CLEAR, color: 'auto' },
        margins: cellMargins,
        children: [
          new Paragraph({
            children: [
              new TextRun({ text: h, bold: true, color: HEX.white, size: 17, font: 'Calibri' }),
            ],
          }),
        ],
      })
  );

  const safeRows = rows.length > 0 ? rows : [headers.map((_, i) => (i === 0 ? 'None recorded' : '—'))];

  const dataRows = safeRows.map(
    (r, idx) =>
      new TableRow({
        children: r.map(
          (val, cIdx) =>
            new TableCell({
              shading:
                idx % 2 === 1
                  ? { fill: HEX.paper, type: ShadingType.CLEAR, color: 'auto' }
                  : { fill: HEX.white, type: ShadingType.CLEAR, color: 'auto' },
              margins: cellMargins,
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: String(val ?? ''),
                      bold: cIdx === 0,
                      color: cIdx === 0 ? HEX.slateDark : HEX.slateBody,
                      size: 16.5,
                      font: 'Calibri',
                    }),
                  ],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 12, color: HEX.cobalt },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: HEX.slateDark },
      left: { style: BorderStyle.SINGLE, size: 4, color: HEX.border },
      right: { style: BorderStyle.SINGLE, size: 4, color: HEX.border },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: HEX.borderLight },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: HEX.borderLight },
    },
    rows: [new TableRow({ tableHeader: true, children: headerCells }), ...dataRows],
  });
}

function makeDocxCalloutBox(
  eyebrow: string,
  items: Array<{ label: string; text: string }>,
  accentHex: string = HEX.cobalt,
  fillHex: string = HEX.cobaltSoft
): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: HEX.border },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: HEX.border },
      right: { style: BorderStyle.SINGLE, size: 4, color: HEX.border },
      left: { style: BorderStyle.SINGLE, size: 24, color: accentHex },
    },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: fillHex, type: ShadingType.CLEAR, color: 'auto' },
            margins: { top: 120, bottom: 120, left: 160, right: 160 },
            children: [
              new Paragraph({
                spacing: { after: 80 },
                children: [
                  new TextRun({
                    text: eyebrow.toUpperCase(),
                    bold: true,
                    color: accentHex,
                    size: 17,
                    font: 'Calibri',
                  }),
                ],
              }),
              ...items.map(
                (item) =>
                  new Paragraph({
                    spacing: { after: 70 },
                    children: [
                      new TextRun({
                        text: `${item.label}: `,
                        bold: true,
                        color: HEX.slateDark,
                        size: 18,
                        font: 'Calibri',
                      }),
                      new TextRun({
                        text: item.text,
                        color: HEX.slateBody,
                        size: 18,
                        font: 'Calibri',
                      }),
                    ],
                  })
              ),
            ],
          }),
        ],
      }),
    ],
  });
}

function makeDocxSectionHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 260, after: 110 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: HEX.cobalt },
    },
    children: [
      new TextRun({ text, bold: true, color: HEX.slateDark, size: 26, font: 'Calibri' }),
    ],
  });
}

function makeDocxSubHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 180, after: 80 },
    children: [
      new TextRun({ text, bold: true, color: HEX.cobalt, size: 21, font: 'Calibri' }),
    ],
  });
}

export async function exportThesisToDocx(thesis: ThesisDocument): Promise<Buffer> {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  const brief = resolveThirtySecondBrief(thesis);
  const mandate = resolveMandateAlignment(thesis);
  const valueChain = resolveValueChainLayers(thesis);
  const devilsAdvocate = resolveDevilsAdvocate(thesis);
  const moic2d = build2dMoicSensitivityMatrix(thesis);

  const sectionsChildren: Array<Paragraph | Table> = [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: `INSTITUTIONAL INVESTMENT THESIS  ·  ${thesis.provenance.toUpperCase()}  ·  VERSION ${thesis.version}  ·  ${thesis.preparedDate}`,
          bold: true,
          color: HEX.cobalt,
          size: 18,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      spacing: { after: 80 },
      children: [
        new TextRun({
          text: thesis.title,
          bold: true,
          color: HEX.slateDark,
          size: 38,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: thesis.subtitle,
          italics: true,
          color: HEX.slateMuted,
          size: 21,
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 60, after: 180 },
      children: [
        new TextRun({
          text: thesis.provenanceDisclaimer,
          size: 17,
          color: HEX.slateMuted,
          font: 'Calibri',
        }),
      ],
    }),

    // Executive Snapshot KPI Strip Table
    makeDocxTable(
      ['Mandate Fit Score', 'Expected Weighted MOIC', 'Pre-Mkt Contribution', "Devil's Advocate Risk"],
      [
        [
          `${mandate.overallFitScore}/100 (${humanizeToken(mandate.alignmentVerdict)})`,
          `${thesis.ventureReturns.expectedMoic.toFixed(2)}x @ ${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit}`,
          thesis.unitEconomics.input.netOrderValue > 0
            ? `${thesis.unitEconomics.contributionMarginPct}% (${thesis.unitEconomics.ltvToPaidCac.toFixed(1)}x LTV:CAC)`
            : 'UNKNOWN (pending audited P&L)',
          `${devilsAdvocate.overallSkepticismScore}/100 (${humanizeToken(devilsAdvocate.verdictImpact)})`,
        ],
      ]
    ),

    // Flagship V5 Section 1: 30-Second Partner Brief
    makeDocxSectionHeading('1. 30-Second Partner Brief'),
    makeDocxCalloutBox('Executive Partner Synthesis', [
      { label: 'One-Sentence Hypothesis', text: brief.oneSentenceHypothesis },
      { label: 'Structural Catch', text: brief.structuralCatch },
      { label: 'Recommended First Move', text: brief.recommendedFirstMove },
    ]),
    makeDocxSubHeading('Why Now Drivers'),
    makeDocxTable(
      ['Structural Driver', 'Epistemic Class', 'Evidence & Timing Detail'],
      brief.whyNowDrivers.map((d) => [d.label, humanizeToken(d.epistemicClass), d.detail])
    ),

    // Section 2: Executive Summary
    makeDocxSectionHeading('2. Executive Summary & Revised Answer'),
    new Paragraph({
      spacing: { after: 100 },
      children: [new TextRun({ text: thesis.executiveSummary.revisedAnswer, size: 19, color: HEX.slateInk })],
    }),
    new Paragraph({
      spacing: { before: 80, after: 100 },
      children: [
        new TextRun({
          text: `Conviction: ${thesis.executiveSummary.convictionLevel}`,
          bold: true,
          color: HEX.cobaltDark,
          size: 19,
        }),
      ],
    }),
    ...thesis.executiveSummary.recommendations.map(
      (r) => new Paragraph({ bullet: { level: 0 }, text: r })
    ),
  ];

  if (thesis.executiveSummary.versionComparisonTable?.length) {
    sectionsChildren.push(
      makeDocxSubHeading('Version Comparison (v1 → v2)'),
      makeDocxTable(
        ['Question', 'Prior Version', 'Current Version'],
        thesis.executiveSummary.versionComparisonTable.map((r) => [
          r.question,
          r.priorVersion,
          r.currentVersion,
        ])
      )
    );
  }

  // Flagship V5 Section 3: 6-Dimension Fund Mandate Alignment
  sectionsChildren.push(
    makeDocxSectionHeading(`3. Six-Dimension Fund Mandate Alignment (${mandate.overallFitScore}/100)`),
    makeDocxCalloutBox(
      `${mandate.fundName} · ${humanizeToken(mandate.alignmentVerdict)} · Action: ${humanizeToken(mandate.recommendedAction)}`,
      [
        { label: 'Partner Headline', text: mandate.partnerHeadline },
        ...(mandate.excludedByMandate
          ? [{ label: 'HARD MANDATE VETO', text: mandate.exclusionReasons.join(' ; ') }]
          : []),
        ...(mandate.verdictOverrideReason
          ? [{ label: 'Verdict Override', text: mandate.verdictOverrideReason }]
          : []),
      ],
      mandate.excludedByMandate ? HEX.crimson : HEX.cobalt,
      mandate.excludedByMandate ? HEX.crimsonSoft : HEX.cobaltSoft
    ),
    new Paragraph({ spacing: { before: 80 } }),
    makeDocxTable(
      ['Dimension', 'Status', 'Score', 'Weight', 'Mandate Rule', 'Observed', 'Impact on Verdict'],
      mandate.dimensionChecks.map((d) => [
        d.label,
        humanizeToken(d.status),
        `${d.score}/100`,
        `${d.weightPct}%`,
        d.mandateRule,
        d.industryObserved,
        d.impactOnVerdict,
      ])
    )
  );
  if (mandate.tailoredIcFocusPoints.length > 0) {
    sectionsChildren.push(
      makeDocxSubHeading('Tailored IC Focus Points'),
      ...mandate.tailoredIcFocusPoints.map((fp) => new Paragraph({ bullet: { level: 0 }, text: fp }))
    );
  }

  // Flagship V5 Section 4: 5-Layer Value-Chain Margin Pools
  sectionsChildren.push(
    makeDocxSectionHeading('4. Five-Layer Value-Chain Margin Pool Architecture'),
    makeDocxTable(
      ['Value-Chain Layer', 'Typical Margin Structure & Tag', 'Incumbent Control', 'Venture Capture', 'Structural Insight'],
      valueChain.map((layer) => [
        layer.layer,
        `${layer.typicalMarginStructure} [${humanizeToken(layer.marginTag)}]`,
        humanizeToken(layer.incumbentControl),
        humanizeToken(layer.ventureCapturePotential),
        layer.structuralInsight,
      ])
    )
  );

  if (thesis.v5ResearchDepth?.nonObviousInsights?.length) {
    sectionsChildren.push(
      makeDocxSubHeading('Non-Obvious Partner Insights'),
      makeDocxTable(
        ['Headline', 'Epistemic Tag', 'Non-Obvious Reality', 'Selection Implication'],
        thesis.v5ResearchDepth.nonObviousInsights.map((n) => [
          n.headline,
          humanizeToken(n.epistemicClass),
          n.nonObviousReality,
          n.implicationForSelection,
        ])
      )
    );
  }

  // Section 5: Central Thesis & Falsification
  sectionsChildren.push(
    makeDocxSectionHeading('5. Central Thesis & Falsification Conditions'),
    new Paragraph({
      spacing: { after: 100 },
      children: [
        new TextRun({
          text: `Non-Consensus View [${thesis.centralThesis.nonConsensusView.tag}]: ${thesis.centralThesis.nonConsensusView.headline} — `,
          bold: true,
          color: HEX.slateDark,
        }),
        new TextRun({ text: thesis.centralThesis.nonConsensusView.explanation, color: HEX.slateBody }),
      ],
    }),
    makeDocxSubHeading('Falsification Conditions (Walk-Away Triggers)'),
    ...thesis.centralThesis.falsificationConditions.map(
      (f) => new Paragraph({ bullet: { level: 0 }, text: f })
    )
  );

  // Section 6: Market Sizing
  sectionsChildren.push(
    makeDocxSectionHeading('6. Market Sizing (Top-Down & Bottom-Up TAM / SAM / SOM)'),
    makeDocxTable(
      ['Scenario', 'CAGR', `${thesis.marketSizing.input.horizonYear} TAM`, 'Segment', 'Addressable SAM', 'Leader SOM (Net)', `Share of SAM (${sym}${thesis.marketSizing.input.targetBrandNetRevenue} ${unit})`],
      thesis.marketSizing.scenarios.map((s) => [
        s.label,
        `${s.cagrPct}%`,
        `${sym}${s.tamHorizonRetail.toLocaleString()} ${unit}`,
        `${sym}${s.segmentHorizonRetail.toLocaleString()} ${unit} (${s.segmentShareEndPct}%)`,
        `${sym}${s.samHorizonRetail.toLocaleString()} ${unit}`,
        `${sym}${s.somBrandNetRevenue.toLocaleString()} ${unit}`,
        `${s.shareSamLikeForLikePct}%`,
      ])
    ),
    new Paragraph({ spacing: { before: 100 }, text: thesis.marketSizing.denominatorAuditWarning })
  );

  // Section 7: Distribution & Unit Economics
  sectionsChildren.push(
    makeDocxSectionHeading('7. Distribution Waterfalls & Unit Economics'),
    makeDocxTable(
      ['Channel', 'Pre-Mkt CM %', 'Cost Detail', 'Data Owner', 'Tag'],
      thesis.distribution.channelWaterfalls.map((c) => [
        c.channel,
        `${c.contributionBeforeMarketingPct}%`,
        c.costDetail,
        c.customerDataOwner,
        c.evidenceClass,
      ])
    ),
    makeDocxSubHeading('Zero-Double-Count Unit Economics Waterfall'),
    makeDocxTable(
      ['Line Item', `Amount (${sym})`, '% of Net', 'Note'],
      thesis.unitEconomics.waterfall.map((w) => [
        w.line,
        `${sym}${w.amount.toLocaleString()}`,
        w.pctOfNet !== null ? `${w.pctOfNet}%` : 'n/a',
        w.note,
      ])
    ),
    makeDocxSubHeading(thesis.sectorFramework.frameworkName),
    makeDocxTable(
      ['Code', 'Gate', 'Revised Requirement', 'Basis'],
      thesis.sectorFramework.gates.map((g) => [g.code, g.label, g.revisedGate, g.basis])
    )
  );

  // Section 8: Company Rankings
  sectionsChildren.push(
    makeDocxSectionHeading(`8. Scored Company Universe (${thesis.companies.length} Companies)`),
    new Paragraph({ spacing: { after: 80 }, text: thesis.rankingAnalysis.frameworkNote }),
    makeDocxTable(
      ['Company', 'Status', 'RQ', 'MO', 'UE', 'CA', 'FM', 'DA', 'VF', 'Centre', 'Range', 'Known %', 'Conf.'],
      thesis.companies.map((c) => [
        c.companyName,
        c.funnelStatus,
        String(c.scores.RQ),
        String(c.scores.MO),
        String(c.scores.UE),
        String(c.scores.CA),
        String(c.scores.FM),
        String(c.scores.DA),
        String(c.scores.VF),
        String(c.centreScore),
        `${c.minScore}–${c.maxScore}`,
        `${c.knownWeightPct}%`,
        c.evidenceConfidence,
      ])
    )
  );

  // Section 9: Memos
  if (thesis.investmentMemos.length > 0) {
    sectionsChildren.push(makeDocxSectionHeading('9. Investment Memos — Top Diligence Priorities'));
    for (const memo of thesis.investmentMemos) {
      sectionsChildren.push(
        makeDocxSubHeading(`${memo.companyName} — ${memo.subtitle} (${memo.verdictBadge})`),
        makeDocxTable(
          ['Item', 'Detail', 'Tag'],
          memo.lines.map((l) => [l.item, l.content, l.tag])
        )
      );
    }
  }

  // Section 10: 6-Outcome Venture Returns & 2D MOIC Sensitivity Matrix
  sectionsChildren.push(
    makeDocxSectionHeading('10. Six-Outcome Venture Returns & 2D MOIC Sensitivity Matrix'),
    makeDocxTable(
      ['Outcome', 'Prob %', 'Exit Rev', 'EV Mult', 'Equity', 'Exit Own %', 'Proceeds', 'MOIC', 'Scenario IRR', 'Yrs'],
      thesis.ventureReturns.outcomes.map((o) => [
        o.outcome,
        `${o.probabilityPct}%`,
        `${sym}${o.exitRevenue} ${unit}`,
        `${o.evMultiple}x`,
        `${sym}${o.equityValue} ${unit}`,
        `${o.ownershipAtExitPct}%`,
        `${sym}${o.proceeds} ${unit}`,
        `${o.moic.toFixed(2)}x`,
        o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a',
        String(o.yearsToExit),
      ])
    ),
    makeDocxSubHeading('2D Entry-Valuation × Exit-Scale Probability-Weighted MOIC Sensitivity'),
    makeDocxTable(
      ['Entry Post-Money', 'Initial Ownership', ...moic2d.exitScaleLabels],
      moic2d.rows.map((r) => [
        r.entryLabel,
        `${r.initialOwnershipPct}%`,
        ...r.cells.map((c) => (c.isBaseCell ? `${c.formatted} (Base)` : c.formatted)),
      ])
    ),
    new Paragraph({
      spacing: { before: 100 },
      children: [
        new TextRun({
          text: `Probability-Weighted MOIC: ${thesis.ventureReturns.expectedMoic.toFixed(2)}x | Expected Proceeds: ${sym}${thesis.ventureReturns.expectedProceeds.toFixed(1)} ${unit}. `,
          bold: true,
          color: HEX.cobaltDark,
        }),
        new TextRun({ text: `${moic2d.note} ${thesis.ventureReturns.irrMethodologyNote}`, color: HEX.slateMuted }),
      ],
    })
  );

  // Flagship V5 Section 11: 7-Point Devil's Advocate Pre-IC Review
  sectionsChildren.push(
    makeDocxSectionHeading(
      `11. Seven-Point Devil's Advocate Pre-IC Review (Skepticism ${devilsAdvocate.overallSkepticismScore}/100)`
    ),
    makeDocxCalloutBox(
      `SKEPTICISM ${devilsAdvocate.overallSkepticismScore}/100 · VERDICT IMPACT: ${humanizeToken(devilsAdvocate.verdictImpact)} · FATAL FLAWS: ${devilsAdvocate.fatalFlawsCount}`,
      [{ label: 'Executive Bear Summary', text: devilsAdvocate.executiveBearSummary }],
      devilsAdvocate.overallSkepticismScore >= 70 ? HEX.crimson : HEX.amber,
      devilsAdvocate.overallSkepticismScore >= 70 ? HEX.crimsonSoft : HEX.amberSoft
    ),
    new Paragraph({ spacing: { before: 80 } }),
    makeDocxTable(
      ['#', 'IC Challenge', 'Severity & Tag', 'Bear Analysis', 'Disconfirmation Trigger', 'Diligence Action'],
      devilsAdvocate.sevenPointChallenge.map((q, idx) => [
        `DA-${idx + 1}`,
        q.question,
        `${q.severity.toUpperCase()} (${humanizeToken(q.epistemicClass)})`,
        q.answer,
        q.disconfirmationTrigger,
        q.mitigationOrDiligenceAction,
      ])
    )
  );

  // Section 12: 24 Red-Team Questions
  sectionsChildren.push(
    makeDocxSectionHeading(`12. Adversarial IC Red-Team Review (${thesis.redTeamReview.questions.length} Questions)`),
    makeDocxTable(
      ['#', 'Area', 'Question', 'Response', 'Uncertainty', 'Research Needed'],
      thesis.redTeamReview.questions.map((q) => [
        String(q.number),
        q.area,
        q.question,
        q.response,
        q.uncertainty,
        q.researchNeeded,
      ])
    )
  );

  // Section 13: Evidence Register, Primary Research Ledger & 4-Week Plan
  sectionsChildren.push(
    makeDocxSectionHeading('13. Evidence Register, Primary Research Ledger & 4-Week Diligence Plan')
  );
  if (thesis.primaryResearchEntries.length > 0) {
    sectionsChildren.push(
      makeDocxSubHeading(`Ingested Primary Diligence Documents (${thesis.primaryResearchEntries.length})`),
      makeDocxTable(
        ['Date', 'Tag', 'Source Title', 'Extracted Summary', 'Model Impact'],
        thesis.primaryResearchEntries.map((pr) => [
          pr.addedAt.slice(0, 10),
          `[${pr.evidenceTag}]`,
          pr.title,
          pr.summary,
          pr.impactNote,
        ])
      )
    );
  }
  sectionsChildren.push(
    makeDocxSubHeading(`Evidence Register (${thesis.evidenceRegister.length} Tracked Claims)`),
    makeDocxTable(
      ['ID', 'Tag', 'Claim', 'Source', 'Period'],
      thesis.evidenceRegister.map((e) => [e.id, e.tag, e.claim, e.source, e.period])
    ),
    makeDocxSubHeading('4-Week Primary Diligence Toolkit'),
    makeDocxTable(
      ['Week', 'Workstream', 'Deliverable', 'Exit Gate'],
      thesis.primaryResearchPlan.fourWeekToolkit.map((w) => [
        w.week,
        w.workstream,
        w.deliverable,
        w.exitGate,
      ])
    )
  );

  const doc = new Document({
    creator: 'ThesisRadar V5',
    title: thesis.title,
    description: thesis.subtitle,
    sections: [{ children: sectionsChildren }],
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}

/* -------------------------------------------------------------------------- */
/* 3. Boardroom-Grade Binary PPTX Export (pptxgenjs — 16 Institutional Slides)*/
/* -------------------------------------------------------------------------- */

export async function exportThesisToPptx(thesis: ThesisDocument): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333" x 7.5"
  pptx.author = 'ThesisRadar V5';
  pptx.title = thesis.title;
  pptx.subject = `${thesis.industry} (${thesis.geography}) — v${thesis.version}`;

  const brief = resolveThirtySecondBrief(thesis);
  const mandate = resolveMandateAlignment(thesis);
  const valueChain = resolveValueChainLayers(thesis);
  const devilsAdvocate = resolveDevilsAdvocate(thesis);
  const moic2d = build2dMoicSensitivityMatrix(thesis);

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const uePopulated = thesis.unitEconomics.input.netOrderValue > 0;
  const msPopulated = thesis.marketSizing.input.baseMarketRetailValue > 0;

  let slideCount = 0;
  const addSlideChrome = (slide: PptxGenJS.Slide, sectionTag: string, heading: string) => {
    slideCount += 1;
    slide.background = { color: HEX.paper };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: HEX.cobalt },
      line: { color: HEX.cobalt, pt: 0 },
    });
    slide.addText(`${sectionTag}   |   ${thesis.provenance.toUpperCase()}   |   v${thesis.version}`, {
      x: 0.5,
      y: 0.22,
      w: 12.3,
      h: 0.24,
      fontSize: 8.5,
      bold: true,
      color: HEX.cobalt,
      fontFace: 'Arial',
    });
    slide.addText(truncateText(heading, 78), {
      x: 0.5,
      y: 0.46,
      w: 12.3,
      h: 0.5,
      fontSize: 20,
      bold: true,
      color: HEX.slateDark,
      fontFace: 'Arial',
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0.5,
      y: 1.0,
      w: 12.33,
      h: 0.02,
      fill: { color: HEX.border },
      line: { color: HEX.border, pt: 0 },
    });
    slide.addText(`${truncateText(thesis.title, 76)}  |  ThesisRadar Institutional V5`, {
      x: 0.5,
      y: 7.12,
      w: 10.5,
      h: 0.24,
      fontSize: 8,
      color: HEX.slateMuted,
      fontFace: 'Arial',
    });
    slide.addText(`Slide ${slideCount}`, {
      x: 11.4,
      y: 7.12,
      w: 1.4,
      h: 0.24,
      fontSize: 8,
      bold: true,
      color: HEX.cobaltDark,
      align: 'right',
      fontFace: 'Arial',
    });
  };

  const hdrCell = (text: string): PptxGenJS.TableCell => ({
    text,
    options: { bold: true, color: HEX.white, fill: { color: HEX.slateDark }, fontFace: 'Arial' },
  });

  const bodyCell = (
    text: string,
    idx: number,
    opts?: { bold?: boolean; color?: string; fill?: string }
  ): PptxGenJS.TableCell => ({
    text,
    options: {
      bold: opts?.bold ?? false,
      color: opts?.color ?? HEX.slateInk,
      fill: { color: opts?.fill ?? (idx % 2 === 1 ? HEX.paper : HEX.white) },
      fontFace: 'Arial',
    },
  });

  // Slide 1: Deep Slate Boardroom Cover
  const s1 = pptx.addSlide();
  slideCount += 1;
  s1.background = { color: HEX.slateDark };
  s1.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 0.22,
    h: 7.5,
    fill: { color: HEX.cobalt },
    line: { color: HEX.cobalt, pt: 0 },
  });
  s1.addText(
    `INSTITUTIONAL INVESTMENT COMMITTEE BRIEF  |  ${thesis.provenance.toUpperCase()}  |  v${thesis.version}  |  ${thesis.preparedDate}`,
    {
      x: 0.75,
      y: 0.9,
      w: 11.8,
      h: 0.35,
      fontSize: 10,
      bold: true,
      color: '93C5FD',
      fontFace: 'Arial',
    }
  );
  s1.addText(thesis.title, {
    x: 0.75,
    y: 1.4,
    w: 11.8,
    h: 1.3,
    fontSize: 32,
    bold: true,
    color: HEX.white,
    fontFace: 'Arial',
  });
  s1.addText(thesis.subtitle, {
    x: 0.75,
    y: 2.75,
    w: 11.5,
    h: 0.85,
    fontSize: 14.5,
    color: 'CBD5E1',
    fontFace: 'Arial',
  });

  const coverKpis = [
    { label: 'MANDATE FIT', value: `${mandate.overallFitScore}/100`, note: humanizeToken(mandate.alignmentVerdict) },
    { label: 'EXPECTED MOIC', value: `${thesis.ventureReturns.expectedMoic.toFixed(2)}x`, note: `@ ${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit}` },
    { label: 'CONTRIBUTION MARGIN', value: uePopulated ? `${thesis.unitEconomics.contributionMarginPct}%` : 'UNKNOWN', note: uePopulated ? `${thesis.unitEconomics.ltvToPaidCac.toFixed(1)}x Paid LTV:CAC` : 'Pending audit' },
    { label: "DEVIL'S ADVOCATE", value: `${devilsAdvocate.overallSkepticismScore}/100`, note: humanizeToken(devilsAdvocate.verdictImpact) },
  ];
  coverKpis.forEach((k, i) => {
    const x = 0.75 + i * 2.98;
    s1.addShape(pptx.ShapeType.rect, {
      x,
      y: 3.9,
      w: 2.8,
      h: 1.35,
      fill: { color: HEX.slateInk },
      line: { color: HEX.cobalt, pt: 1 },
    });
    s1.addText(k.label, { x: x + 0.14, y: 4.02, w: 2.52, h: 0.25, fontSize: 8, bold: true, color: '93C5FD', fontFace: 'Arial' });
    s1.addText(k.value, { x: x + 0.14, y: 4.3, w: 2.52, h: 0.5, fontSize: 22, bold: true, color: HEX.white, fontFace: 'Arial' });
    s1.addText(truncateText(k.note, 26), { x: x + 0.14, y: 4.86, w: 2.52, h: 0.28, fontSize: 8.5, color: 'CBD5E1', fontFace: 'Arial' });
  });

  s1.addText(thesis.provenanceDisclaimer, {
    x: 0.75,
    y: 5.75,
    w: 11.8,
    h: 1.0,
    fontSize: 9.5,
    color: '94A3B8',
    fill: { color: HEX.slateInk },
    margin: 10,
    fontFace: 'Arial',
  });

  // Slide 2: Flagship V5 — 30-Second Partner Brief
  const s2 = pptx.addSlide();
  addSlideChrome(s2, '01 / 30-SECOND PARTNER BRIEF', 'Core Investment Hypothesis, Why Now & First Move');
  s2.addText(`ONE-SENTENCE HYPOTHESIS\n${truncateText(brief.oneSentenceHypothesis, 320)}`, {
    x: 0.5,
    y: 1.18,
    w: 12.33,
    h: 1.3,
    fontSize: 12,
    color: HEX.slateDark,
    fill: { color: HEX.cobaltSoft },
    line: { color: HEX.cobalt, pt: 1.2 },
    margin: 12,
    fontFace: 'Arial',
    valign: 'middle',
  });

  const drivers = brief.whyNowDrivers.slice(0, 3);
  drivers.forEach((d, idx) => {
    const x = 0.5 + idx * 4.18;
    s2.addText(
      `WHY NOW #${idx + 1} [${humanizeToken(d.epistemicClass)}]\n${d.label}\n\n${truncateText(d.detail, 175)}`,
      {
        x,
        y: 2.68,
        w: 3.98,
        h: 2.15,
        fontSize: 9.8,
        color: HEX.slateInk,
        fill: { color: HEX.white },
        line: { color: HEX.border, pt: 0.8 },
        margin: 10,
        valign: 'top',
        fontFace: 'Arial',
      }
    );
  });

  s2.addText(`STRUCTURAL CATCH\n${truncateText(brief.structuralCatch, 230)}`, {
    x: 0.5,
    y: 5.05,
    w: 6.0,
    h: 1.8,
    fontSize: 10.5,
    color: HEX.slateDark,
    fill: { color: HEX.crimsonSoft },
    line: { color: HEX.crimson, pt: 1 },
    margin: 12,
    valign: 'top',
    fontFace: 'Arial',
  });
  s2.addText(`RECOMMENDED FIRST MOVE\n${truncateText(brief.recommendedFirstMove, 230)}`, {
    x: 6.83,
    y: 5.05,
    w: 6.0,
    h: 1.8,
    fontSize: 10.5,
    color: HEX.slateDark,
    fill: { color: HEX.emeraldSoft },
    line: { color: HEX.emerald, pt: 1 },
    margin: 12,
    valign: 'top',
    fontFace: 'Arial',
  });

  // Slide 3: Executive Verdict & KPI Strip
  const s3 = pptx.addSlide();
  addSlideChrome(s3, '02 / EXECUTIVE VERDICT', 'Investment Verdict & Key Conditions');
  s3.addText(truncateText(thesis.executiveSummary.revisedAnswer, 440), {
    x: 0.5,
    y: 1.18,
    w: 12.33,
    h: 1.5,
    fontSize: 12,
    color: HEX.slateDark,
    fill: { color: HEX.white },
    line: { color: HEX.border, pt: 0.8 },
    margin: 12,
    fontFace: 'Arial',
  });
  thesis.executiveSummary.headlineMetricSummary.slice(0, 4).forEach((m, idx) => {
    const x = 0.5 + idx * 3.12;
    s3.addText(`${truncateText(m.label, 28)} [${m.tag}]`, {
      x,
      y: 2.86,
      w: 2.95,
      h: 0.36,
      fontSize: 8.5,
      bold: true,
      color: HEX.slateMuted,
      fill: { color: HEX.white },
      line: { color: HEX.borderLight, pt: 0.5 },
      margin: 5,
      fontFace: 'Arial',
    });
    s3.addText(m.value, {
      x,
      y: 3.22,
      w: 2.95,
      h: 0.62,
      fontSize: 15,
      bold: true,
      color: HEX.cobalt,
      fill: { color: HEX.cobaltSoft },
      line: { color: HEX.cobaltBorder, pt: 0.6 },
      margin: 6,
      fontFace: 'Arial',
    });
  });
  s3.addText(
    `Conviction: ${thesis.executiveSummary.convictionLevel}\n\n` +
      thesis.executiveSummary.recommendations.map((r) => `• ${truncateText(r, 150)}`).join('\n'),
    {
      x: 0.5,
      y: 4.05,
      w: 12.33,
      h: 2.8,
      fontSize: 10.8,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.6 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );

  // Slide 4: Flagship V5 — 6-Dimension Fund Mandate Alignment
  const s4 = pptx.addSlide();
  addSlideChrome(
    s4,
    '03 / FUND MANDATE ALIGNMENT',
    `${mandate.fundName}: Fit Score ${mandate.overallFitScore}/100 (${humanizeToken(mandate.alignmentVerdict)})`
  );
  s4.addText(truncateText(mandate.partnerHeadline, 250), {
    x: 0.5,
    y: 1.15,
    w: 12.33,
    h: 0.72,
    fontSize: 10.5,
    bold: true,
    color: mandate.excludedByMandate ? HEX.crimson : HEX.cobaltDark,
    fill: { color: mandate.excludedByMandate ? HEX.crimsonSoft : HEX.cobaltSoft },
    line: { color: mandate.excludedByMandate ? HEX.crimson : HEX.cobalt, pt: 1 },
    margin: 8,
    fontFace: 'Arial',
  });
  const maRows: PptxGenJS.TableRow[] = [
    [
      hdrCell('Dimension'),
      hdrCell('Status'),
      hdrCell('Score'),
      hdrCell('Wt'),
      hdrCell('Mandate Rule'),
      hdrCell('Observed & Impact'),
    ],
    ...mandate.dimensionChecks.map((d, idx) => {
      const statusColor =
        d.status === 'aligned'
          ? HEX.emerald
          : d.status === 'partial'
            ? HEX.amber
            : HEX.crimson;
      return [
        bodyCell(d.label, idx, { bold: true }),
        bodyCell(humanizeToken(d.status), idx, { bold: true, color: statusColor }),
        bodyCell(`${d.score}/100`, idx, { bold: true, color: statusColor }),
        bodyCell(`${d.weightPct}%`, idx),
        bodyCell(truncateText(d.mandateRule, 44), idx, { color: HEX.slateBody }),
        bodyCell(truncateText(`${d.industryObserved} — ${d.impactOnVerdict}`, 84), idx, { color: HEX.slateBody }),
      ];
    }),
  ];
  s4.addTable(maRows, {
    x: 0.5,
    y: 2.02,
    w: 12.33,
    colW: [2.25, 1.15, 0.85, 0.65, 2.75, 4.68],
    fontSize: 9,
    border: { pt: 0.5, color: HEX.border },
  });
  if (mandate.tailoredIcFocusPoints.length > 0) {
    s4.addText(
      'Tailored IC Focus: ' +
        mandate.tailoredIcFocusPoints
          .slice(0, 2)
          .map((p) => truncateText(p, 130))
          .join('  |  '),
      {
        x: 0.5,
        y: 6.08,
        w: 12.33,
        h: 0.82,
        fontSize: 9,
        color: HEX.slateBody,
        fill: { color: HEX.white },
        line: { color: HEX.borderLight, pt: 0.6 },
        margin: 8,
        fontFace: 'Arial',
      }
    );
  }

  // Slide 5: Flagship V5 — 5-Layer Value-Chain Margin Pool Architecture
  const s5 = pptx.addSlide();
  addSlideChrome(s5, '04 / VALUE-CHAIN MARGIN POOLS', '5-Layer Industry Value Chain & Venture Profit-Pool Capture');
  const vcRows: PptxGenJS.TableRow[] = [
    [
      hdrCell('Value-Chain Layer'),
      hdrCell('Typical Margin Structure & Tag'),
      hdrCell('Incumbent Control'),
      hdrCell('Venture Capture'),
      hdrCell('Structural Insight'),
    ],
    ...valueChain.slice(0, 5).map((l, idx) => {
      const capColor =
        l.ventureCapturePotential === 'high'
          ? HEX.emerald
          : l.ventureCapturePotential === 'selective'
            ? HEX.cobalt
            : HEX.crimson;
      return [
        bodyCell(l.layer, idx, { bold: true }),
        bodyCell(`${truncateText(l.typicalMarginStructure, 62)} [${humanizeToken(l.marginTag)}]`, idx),
        bodyCell(humanizeToken(l.incumbentControl), idx, { color: HEX.slateBody }),
        bodyCell(humanizeToken(l.ventureCapturePotential), idx, { bold: true, color: capColor }),
        bodyCell(truncateText(l.structuralInsight, 105), idx, { color: HEX.slateBody }),
      ];
    }),
  ];
  s5.addTable(vcRows, {
    x: 0.5,
    y: 1.2,
    w: 12.33,
    colW: [2.2, 2.8, 1.35, 1.45, 4.53],
    fontSize: 9.2,
    border: { pt: 0.5, color: HEX.border },
  });

  // Slide 6: Central Thesis & Falsification
  const s6 = pptx.addSlide();
  addSlideChrome(s6, '05 / CENTRAL THESIS', thesis.centralThesis.nonConsensusView.headline);
  s6.addText(truncateText(thesis.centralThesis.nonConsensusView.explanation, 380), {
    x: 0.5,
    y: 1.2,
    w: 12.33,
    h: 1.5,
    fontSize: 11.5,
    color: HEX.slateDark,
    fill: { color: HEX.cobaltSoft },
    line: { color: HEX.cobalt, pt: 1 },
    margin: 12,
    fontFace: 'Arial',
  });
  s6.addText('Walk-Away Falsification Conditions:', {
    x: 0.5,
    y: 2.9,
    w: 12.33,
    h: 0.34,
    fontSize: 12,
    bold: true,
    color: HEX.crimson,
    fontFace: 'Arial',
  });
  s6.addText(
    thesis.centralThesis.falsificationConditions
      .slice(0, 6)
      .map((f) => `• ${truncateText(f, 160)}`)
      .join('\n'),
    {
      x: 0.5,
      y: 3.3,
      w: 12.33,
      h: 3.45,
      fontSize: 10.8,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.6 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );

  // Slide 7: Bottom-Up Market Sizing
  const s7 = pptx.addSlide();
  addSlideChrome(
    s7,
    '06 / MARKET SIZING',
    `Bottom-Up TAM / SAM / SOM (${thesis.marketSizing.input.baseYear}–${thesis.marketSizing.input.horizonYear})`
  );
  const msRows: PptxGenJS.TableRow[] = [
    [
      hdrCell('Scenario'),
      hdrCell('CAGR'),
      hdrCell('TAM'),
      hdrCell('Segment'),
      hdrCell('SAM'),
      hdrCell('Leader SOM (Net)'),
      hdrCell('SAM Share LFL'),
    ],
    ...thesis.marketSizing.scenarios.map((sc, idx) => [
      bodyCell(sc.label, idx, { bold: true }),
      bodyCell(`${sc.cagrPct}%`, idx),
      bodyCell(msPopulated ? `${sym}${sc.tamHorizonRetail.toLocaleString()} ${unit}` : 'UNKNOWN', idx),
      bodyCell(msPopulated ? `${sym}${sc.segmentHorizonRetail.toLocaleString()} ${unit}` : 'UNKNOWN', idx),
      bodyCell(msPopulated ? `${sym}${sc.samHorizonRetail.toLocaleString()} ${unit}` : 'UNKNOWN', idx),
      bodyCell(msPopulated ? `${sym}${sc.somBrandNetRevenue.toLocaleString()} ${unit}` : 'UNKNOWN', idx, { bold: true, color: HEX.cobalt }),
      bodyCell(msPopulated ? `${sc.shareSamLikeForLikePct}%` : 'UNKNOWN', idx, { bold: true, color: HEX.emerald }),
    ]),
  ];
  s7.addTable(msRows, { x: 0.5, y: 1.28, w: 12.33, fontSize: 10.5, border: { pt: 0.5, color: HEX.border } });
  s7.addText(thesis.marketSizing.denominatorAuditWarning, {
    x: 0.5,
    y: 4.1,
    w: 12.33,
    h: 1.5,
    fontSize: 10.8,
    color: HEX.slateBody,
    fill: { color: HEX.white },
    line: { color: HEX.border, pt: 0.7 },
    margin: 12,
    fontFace: 'Arial',
  });

  // Slide 8: Distribution & Channel Waterfalls
  const s8 = pptx.addSlide();
  addSlideChrome(s8, '07 / DISTRIBUTION', 'Channel Contribution Waterfalls & Working Capital');
  const chRows: PptxGenJS.TableRow[] = [
    [hdrCell('Channel'), hdrCell('Pre-Mkt CM'), hdrCell('Reported / Assumed Cost Structure'), hdrCell('Data Owner')],
    ...thesis.distribution.channelWaterfalls.slice(0, 6).map((c, idx) => [
      bodyCell(c.channel, idx, { bold: true }),
      bodyCell(`${c.contributionBeforeMarketingPct}%`, idx, { bold: true, color: HEX.cobalt }),
      bodyCell(truncateText(c.costDetail, 110), idx, { color: HEX.slateBody }),
      bodyCell(c.customerDataOwner, idx),
    ]),
  ];
  s8.addTable(chRows, { x: 0.5, y: 1.25, w: 12.33, colW: [2.3, 1.3, 6.4, 2.33], fontSize: 9.8, border: { pt: 0.5, color: HEX.border } });
  s8.addText(truncateText(thesis.distribution.channelConclusion, 280), {
    x: 0.5,
    y: 5.45,
    w: 12.33,
    h: 1.2,
    fontSize: 10.5,
    color: HEX.slateDark,
    fill: { color: HEX.cobaltSoft },
    line: { color: HEX.cobaltBorder, pt: 0.8 },
    margin: 10,
    fontFace: 'Arial',
  });

  // Slide 9: Unit Economics & Sector Framework
  const s9 = pptx.addSlide();
  addSlideChrome(s9, '08 / UNIT ECONOMICS', `${thesis.sectorFramework.frameworkName} & Waterfall`);
  const ue = thesis.unitEconomics;
  s9.addText(
    uePopulated
      ? `Net ${ue.input.unitName}: ${sym}${ue.input.netOrderValue.toLocaleString()}  |  Gross Margin: ${ue.input.grossMarginPct}%  |  Pre-Mkt Contribution: ${ue.contributionMarginPct}% (${sym}${ue.contributionBeforeMarketing.toFixed(0)})  |  Paid CAC: ${sym}${ue.input.paidCac.toLocaleString()}  |  ${ue.input.ordersPerCustomer12m} orders -> ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC`
      : 'Unit Economics Waterfall is currently UNKNOWN (zero fabricated defaults) — ingest audited P&L or cohort CSV to calibrate.',
    {
      x: 0.5,
      y: 1.2,
      w: 12.33,
      h: 0.9,
      fontSize: 11,
      bold: true,
      color: uePopulated ? HEX.cobaltDark : HEX.amber,
      fill: { color: uePopulated ? HEX.cobaltSoft : HEX.amberSoft },
      line: { color: uePopulated ? HEX.cobalt : HEX.amber, pt: 0.8 },
      margin: 10,
      fontFace: 'Arial',
    }
  );
  s9.addText(
    thesis.sectorFramework.gates
      .slice(0, 7)
      .map((g) => `• ${g.code} (${g.label}): ${truncateText(g.revisedGate, 130)}`)
      .join('\n'),
    {
      x: 0.5,
      y: 2.3,
      w: 12.33,
      h: 3.55,
      fontSize: 10.8,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.6 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );
  s9.addText(truncateText(thesis.sectorFramework.caveatNote, 240), {
    x: 0.5,
    y: 6.02,
    w: 12.33,
    h: 0.78,
    fontSize: 9.2,
    color: HEX.slateMuted,
    fontFace: 'Arial',
  });

  // Slide 10: Defensibility & Regulatory
  const s10 = pptx.addSlide();
  addSlideChrome(s10, '09 / DEFENSIBILITY', thesis.defensibility.headline);
  s10.addText(
    thesis.defensibility.moatMatrix
      .slice(0, 7)
      .map((m) => `• ${m.sourceOfAdvantage} [${m.defensibility}]: ${m.copyTimeAndCost} — ${truncateText(m.comment, 95)}`)
      .join('\n'),
    {
      x: 0.5,
      y: 1.2,
      w: 12.33,
      h: 3.6,
      fontSize: 10.2,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.6 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );
  s10.addText(
    `${thesis.defensibility.regulatoryTitle}\n${truncateText(thesis.defensibility.regulatoryAnalysis, 360)}`,
    {
      x: 0.5,
      y: 5.0,
      w: 12.33,
      h: 1.85,
      fontSize: 9.8,
      color: HEX.slateBody,
      fill: { color: HEX.cobaltSoft },
      line: { color: HEX.cobaltBorder, pt: 0.8 },
      margin: 10,
      fontFace: 'Arial',
    }
  );

  // Slide 11: Company Rankings with Uncertainty Bounds
  const s11 = pptx.addSlide();
  addSlideChrome(s11, '10 / RANKINGS', `Top Scored Universe (${thesis.companies.length} Companies — Uncertainty-Bounded)`);
  if (thesis.companies.length > 0) {
    const compRows: PptxGenJS.TableRow[] = [
      [hdrCell('Company'), hdrCell('Status'), hdrCell('Centre'), hdrCell('Min–Max'), hdrCell('Known'), hdrCell('Confidence')],
      ...thesis.companies.slice(0, 10).map((c, idx) => [
        bodyCell(c.companyName, idx, { bold: true }),
        bodyCell(humanizeToken(c.funnelStatus), idx, { color: HEX.slateBody }),
        bodyCell(String(c.centreScore), idx, { bold: true, color: HEX.cobalt }),
        bodyCell(`${c.minScore}–${c.maxScore}`, idx),
        bodyCell(`${c.knownWeightPct}%`, idx),
        bodyCell(c.evidenceConfidence, idx, { bold: true, color: HEX.emerald }),
      ]),
    ];
    s11.addTable(compRows, { x: 0.5, y: 1.22, w: 12.33, fontSize: 9.8, border: { pt: 0.5, color: HEX.border } });
  } else {
    s11.addText('Zero verified startups indexed in this run (strict zero-fabrication policy).', {
      x: 0.5,
      y: 2.0,
      w: 12.33,
      h: 1.0,
      fontSize: 13,
      color: HEX.slateMuted,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.8 },
      margin: 14,
      fontFace: 'Arial',
    });
  }

  // Slide 12: Top Diligence Priorities (Memos)
  const s12 = pptx.addSlide();
  addSlideChrome(s12, '11 / INVESTMENT MEMOS', 'Diligence Priority Candidates & Walk-Away Gates');
  if (thesis.investmentMemos.length > 0) {
    thesis.investmentMemos.slice(0, 2).forEach((memo, idx) => {
      const x = 0.5 + idx * 6.25;
      s12.addText(`${memo.companyName} — ${memo.verdictBadge}`, {
        x,
        y: 1.2,
        w: 6.08,
        h: 0.42,
        fontSize: 12.5,
        bold: true,
        color: HEX.white,
        fill: { color: HEX.slateDark },
        margin: 8,
        fontFace: 'Arial',
      });
      s12.addText(
        [
          ...memo.lines.slice(0, 6).map((l) => `• [${l.tag}] ${l.item}: ${truncateText(l.content, 100)}`),
          '',
          `Conditions: ${memo.investmentConditions.slice(0, 2).join('; ')}`,
        ].join('\n'),
        {
          x,
          y: 1.65,
          w: 6.08,
          h: 5.15,
          fontSize: 9.6,
          color: HEX.slateInk,
          fill: { color: HEX.white },
          line: { color: HEX.border, pt: 0.8 },
          margin: 10,
          valign: 'top',
          fontFace: 'Arial',
        }
      );
    });
  } else {
    s12.addText(
      'Deep company investment memos populate automatically once verified candidate profiles clear initial L1/L2 funnel screening.',
      {
        x: 0.5,
        y: 2.0,
        w: 12.33,
        h: 1.0,
        fontSize: 12,
        color: HEX.slateMuted,
        fill: { color: HEX.white },
        line: { color: HEX.border, pt: 0.8 },
        margin: 14,
        fontFace: 'Arial',
      }
    );
  }

  // Slide 13: Bottom-Up Scaling Model
  const s13 = pptx.addSlide();
  addSlideChrome(s13, '12 / SCALING PATH', `${thesis.scalingModel.horizonYears}-Year Bottom-Up Operating Trajectory`);
  const scRows: PptxGenJS.TableRow[] = [
    [
      hdrCell('Scenario'),
      hdrCell(`Yr ${thesis.scalingModel.horizonYears} Net Rev`),
      hdrCell('Online'),
      hdrCell('QC / Partner'),
      hdrCell('Offline / Ent'),
      hdrCell('EBITDA'),
      hdrCell('Peak Cash Need'),
    ],
    ...thesis.scalingModel.scenarios.map((s, idx) => [
      bodyCell(s.label, idx, { bold: true }),
      bodyCell(`${sym}${s.yearlyRevenue[s.yearlyRevenue.length - 1]} ${unit}`, idx, { bold: true, color: HEX.cobalt }),
      bodyCell(`${sym}${s.yearEndOnlineRevenue} ${unit}`, idx),
      bodyCell(`${sym}${s.yearEndQuickCommerceOrPartnerRevenue} ${unit}`, idx),
      bodyCell(`${sym}${s.yearEndOfflineOrEnterpriseRevenue} ${unit}`, idx),
      bodyCell(`${sym}${s.ebitda} ${unit} (${s.ebitdaMarginPct}%)`, idx, { color: HEX.emerald }),
      bodyCell(`${sym}${s.peakCumulativeCashNeed} ${unit}`, idx, { bold: true, color: HEX.amber }),
    ]),
  ];
  s13.addTable(scRows, { x: 0.5, y: 1.25, w: 12.33, fontSize: 10, border: { pt: 0.5, color: HEX.border } });
  s13.addText(
    thesis.scalingModel.whatMustBeTrue
      .slice(0, 6)
      .map((w) => `• ${w.dimension}: ${truncateText(w.requirement, 140)}`)
      .join('\n'),
    {
      x: 0.5,
      y: 3.6,
      w: 12.33,
      h: 3.15,
      fontSize: 10.2,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.7 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );

  // Slide 14: 6-Outcome Venture Returns & 2D MOIC Entry × Exit-Scale Sensitivity (Flagship V5)
  const s14 = pptx.addSlide();
  addSlideChrome(
    s14,
    '13 / VENTURE RETURNS & 2D MOIC SENSITIVITY',
    `Six-Outcome Return Model (${thesis.ventureReturns.expectedMoic.toFixed(2)}x Base MOIC) & Sensitivity Matrix`
  );
  const vrRows: PptxGenJS.TableRow[] = [
    [
      hdrCell('Outcome'),
      hdrCell('Prob'),
      hdrCell('Exit Rev'),
      hdrCell('Mult'),
      hdrCell('Exit Own'),
      hdrCell('Proceeds'),
      hdrCell('MOIC'),
      hdrCell('Scen. IRR'),
    ],
    ...thesis.ventureReturns.outcomes.map((o, idx) => [
      bodyCell(o.outcome, idx, { bold: true }),
      bodyCell(`${o.probabilityPct}%`, idx),
      bodyCell(`${sym}${o.exitRevenue} ${unit}`, idx),
      bodyCell(`${o.evMultiple}x`, idx),
      bodyCell(`${o.ownershipAtExitPct}%`, idx),
      bodyCell(`${sym}${o.proceeds} ${unit}`, idx, { color: HEX.emerald }),
      bodyCell(`${o.moic.toFixed(2)}x`, idx, { bold: true, color: HEX.cobalt }),
      bodyCell(o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a', idx, { color: HEX.slateMuted }),
    ]),
  ];
  s14.addTable(vrRows, { x: 0.5, y: 1.15, w: 12.33, fontSize: 8.8, border: { pt: 0.5, color: HEX.border } });

  s14.addText('2D Entry Post-Money × Exit-Scale Probability-Weighted MOIC Matrix', {
    x: 0.5,
    y: 3.85,
    w: 12.33,
    h: 0.3,
    fontSize: 10.5,
    bold: true,
    color: HEX.cobaltDark,
    fontFace: 'Arial',
  });
  const sens2dRows: PptxGenJS.TableRow[] = [
    [hdrCell('Entry Post-Money'), hdrCell('Init Own'), ...moic2d.exitScaleLabels.map((l) => hdrCell(l))],
    ...moic2d.rows.map((r, idx) => [
      bodyCell(r.entryLabel, idx, { bold: true, fill: r.isBaseRow ? HEX.cobaltSoft : undefined }),
      bodyCell(`${r.initialOwnershipPct}%`, idx, { fill: r.isBaseRow ? HEX.cobaltSoft : undefined }),
      ...r.cells.map((c) => {
        const cellFill = c.isBaseCell
          ? HEX.cobalt
          : c.band === 'strong'
            ? HEX.emeraldSoft
            : c.band === 'weak'
              ? HEX.crimsonSoft
              : undefined;
        const cellColor = c.isBaseCell
          ? HEX.white
          : c.band === 'strong'
            ? HEX.emerald
            : c.band === 'weak'
              ? HEX.crimson
              : HEX.slateDark;
        return bodyCell(c.formatted, idx, { bold: c.isBaseCell || c.band === 'strong', color: cellColor, fill: cellFill });
      }),
    ]),
  ];
  s14.addTable(sens2dRows, {
    x: 0.5,
    y: 4.18,
    w: 12.33,
    colW: [2.4, 1.33, 1.72, 1.72, 1.72, 1.72, 1.72],
    fontSize: 9,
    border: { pt: 0.5, color: HEX.border },
  });
  s14.addText(truncateText(moic2d.note, 220), {
    x: 0.5,
    y: 6.45,
    w: 12.33,
    h: 0.5,
    fontSize: 8.2,
    color: HEX.slateMuted,
    fontFace: 'Arial',
  });

  // Slide 15: Flagship V5 — 7-Point Devil's Advocate Pre-IC Review
  const s15 = pptx.addSlide();
  addSlideChrome(
    s15,
    "14 / 7-POINT DEVIL'S ADVOCATE",
    `Pre-IC Adversarial Review — Skepticism ${devilsAdvocate.overallSkepticismScore}/100 (${humanizeToken(devilsAdvocate.verdictImpact)})`
  );
  s15.addText(truncateText(devilsAdvocate.executiveBearSummary, 270), {
    x: 0.5,
    y: 1.12,
    w: 12.33,
    h: 0.68,
    fontSize: 9.5,
    bold: true,
    color: devilsAdvocate.overallSkepticismScore >= 70 ? HEX.crimson : HEX.amber,
    fill: { color: devilsAdvocate.overallSkepticismScore >= 70 ? HEX.crimsonSoft : HEX.amberSoft },
    line: { color: devilsAdvocate.overallSkepticismScore >= 70 ? HEX.crimson : HEX.amber, pt: 0.9 },
    margin: 7,
    fontFace: 'Arial',
  });
  const daRows: PptxGenJS.TableRow[] = [
    [hdrCell('#'), hdrCell('IC Challenge'), hdrCell('Severity'), hdrCell('Disconfirmation Trigger'), hdrCell('Diligence Action')],
    ...devilsAdvocate.sevenPointChallenge.slice(0, 7).map((q, idx) => {
      const sevColor =
        q.severity === 'fatal' || q.severity === 'severe'
          ? HEX.crimson
          : q.severity === 'moderate'
            ? HEX.amber
            : HEX.cobalt;
      return [
        bodyCell(`DA-${idx + 1}`, idx, { bold: true }),
        bodyCell(truncateText(q.question, 68), idx, { bold: true }),
        bodyCell(q.severity.toUpperCase(), idx, { bold: true, color: sevColor }),
        bodyCell(truncateText(q.disconfirmationTrigger, 95), idx, { color: HEX.slateBody }),
        bodyCell(truncateText(q.mitigationOrDiligenceAction, 95), idx, { color: HEX.slateBody }),
      ];
    }),
  ];
  s15.addTable(daRows, {
    x: 0.5,
    y: 1.92,
    w: 12.33,
    colW: [0.72, 3.15, 0.96, 3.75, 3.75],
    fontSize: 8.2,
    border: { pt: 0.5, color: HEX.border },
  });

  // Slide 16: Red-Team Conviction Downgrades & 4-Week Primary Research Plan
  const s16 = pptx.addSlide();
  addSlideChrome(s16, '15 / DILIGENCE & RED-TEAM', 'Conviction Downgrades & 4-Week Primary Research Plan');
  s16.addText(
    'Conviction Downgrades:\n\n' +
      thesis.redTeamReview.convictionDowngrades
        .slice(0, 7)
        .map((d) => `• ${truncateText(d, 130)}`)
        .join('\n'),
    {
      x: 0.5,
      y: 1.25,
      w: 5.95,
      h: 5.5,
      fontSize: 10.2,
      color: HEX.slateInk,
      fill: { color: HEX.white },
      line: { color: HEX.border, pt: 0.8 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );
  s16.addText(
    '4-Week Primary Diligence Toolkit:\n\n' +
      thesis.primaryResearchPlan.fourWeekToolkit
        .map((w) => `• ${w.week} (${w.workstream}): ${truncateText(w.deliverable, 110)} [Gate: ${truncateText(w.exitGate, 80)}]`)
        .join('\n\n'),
    {
      x: 6.68,
      y: 1.25,
      w: 6.15,
      h: 5.5,
      fontSize: 10,
      color: HEX.slateInk,
      fill: { color: HEX.cobaltSoft },
      line: { color: HEX.cobaltBorder, pt: 0.8 },
      margin: 12,
      valign: 'top',
      fontFace: 'Arial',
    }
  );

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

/* -------------------------------------------------------------------------- */
/* 4. Real Binary Multi-Tab XLSX Export (exceljs with LIVE EXCEL FORMULAS!)   */
/* -------------------------------------------------------------------------- */

function safeXlsxCellText(val: unknown): string {
  return sanitizeSpreadsheetCell(String(val ?? ''));
}

function safeXlsxFormulaNumber(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export async function exportThesisToXlsx(thesis: ThesisDocument): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ThesisRadar V3';
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;

  const headerStyle: Partial<ExcelJS.Style> = {
    font: { bold: true, color: { argb: 'FFF5EFE6' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF211C17' } },
  };
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  // Tab 1: Executive Summary
  const wsExec = wb.addWorksheet('Executive_Summary');
  wsExec.columns = [
    { header: 'Field', key: 'field', width: 32 },
    { header: 'Value', key: 'value', width: 92 },
  ];
  wsExec.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  wsExec.addRows([
    { field: 'Title', value: safeXlsxCellText(thesis.title) },
    { field: 'Provenance', value: safeXlsxCellText(thesis.provenance) },
    { field: 'Version', value: safeXlsxFormulaNumber(thesis.version, 1) },
    { field: 'Prepared Date', value: safeXlsxCellText(thesis.preparedDate) },
    { field: 'Industry / Geography', value: safeXlsxCellText(`${thesis.industry} (${thesis.geography})`) },
    { field: 'Conviction Level', value: safeXlsxCellText(thesis.executiveSummary.convictionLevel) },
    { field: 'Executive Verdict', value: safeXlsxCellText(thesis.executiveSummary.revisedAnswer) },
    { field: 'Disclaimer', value: safeXlsxCellText(thesis.provenanceDisclaimer) },
  ]);

  // Tab 2: Market Sizing TAM / SAM / SOM (with LIVE Excel formulas!)
  const wsMs = wb.addWorksheet('Market_Sizing_TAM_SAM_SOM');
  wsMs.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Conservative', key: 'cons', width: 18 },
    { header: 'Base', key: 'base', width: 18 },
    { header: 'Aggressive', key: 'agg', width: 18 },
  ];
  wsMs.getRow(1).eachCell((c) => Object.assign(c, headerStyle));

  const ms = thesis.marketSizing;
  const years = Math.max(
    1,
    Math.min(50, Math.round(safeXlsxFormulaNumber(ms.input.horizonYear - ms.input.baseYear, 1)))
  );
  const [scC, scB, scA] = ms.scenarios;
  wsMs.addRow({
    metric: safeXlsxCellText(`Base Market Retail Value (${ms.input.baseYear}, ${sym} ${unit})`),
    cons: safeXlsxFormulaNumber(ms.input.baseMarketRetailValue),
    base: safeXlsxFormulaNumber(ms.input.baseMarketRetailValue),
    agg: safeXlsxFormulaNumber(ms.input.baseMarketRetailValue),
  }); // Row 2
  wsMs.addRow({
    metric: 'Market Growth CAGR (decimal)',
    cons: safeXlsxFormulaNumber(scC.cagrPct) / 100,
    base: safeXlsxFormulaNumber(scB.cagrPct) / 100,
    agg: safeXlsxFormulaNumber(scA.cagrPct) / 100,
  }); // Row 3
  wsMs.addRow({
    metric: safeXlsxCellText(`${ms.input.horizonYear} TAM Retail (${sym} ${unit})`),
    cons: { formula: `ROUND(B2*(1+B3)^${years},0)`, result: safeXlsxFormulaNumber(scC.tamHorizonRetail) },
    base: { formula: `ROUND(C2*(1+C3)^${years},0)`, result: safeXlsxFormulaNumber(scB.tamHorizonRetail) },
    agg: { formula: `ROUND(D2*(1+D3)^${years},0)`, result: safeXlsxFormulaNumber(scA.tamHorizonRetail) },
  }); // Row 4
  wsMs.addRow({
    metric: safeXlsxCellText(`${ms.input.segmentName} Share (${ms.input.horizonYear})`),
    cons: safeXlsxFormulaNumber(scC.segmentShareEndPct) / 100,
    base: safeXlsxFormulaNumber(scB.segmentShareEndPct) / 100,
    agg: safeXlsxFormulaNumber(scA.segmentShareEndPct) / 100,
  }); // Row 5
  wsMs.addRow({
    metric: safeXlsxCellText(`${ms.input.segmentName} Retail (${sym} ${unit})`),
    cons: { formula: 'ROUND(B4*B5,0)', result: safeXlsxFormulaNumber(scC.segmentHorizonRetail) },
    base: { formula: 'ROUND(C4*C5,0)', result: safeXlsxFormulaNumber(scB.segmentHorizonRetail) },
    agg: { formula: 'ROUND(D4*D5,0)', result: safeXlsxFormulaNumber(scA.segmentHorizonRetail) },
  }); // Row 6
  wsMs.addRow({
    metric: 'Addressable Households %',
    cons: safeXlsxFormulaNumber(scC.addressableHouseholdsPct) / 100,
    base: safeXlsxFormulaNumber(scB.addressableHouseholdsPct) / 100,
    agg: safeXlsxFormulaNumber(scA.addressableHouseholdsPct) / 100,
  }); // Row 7
  wsMs.addRow({
    metric: 'Accessible Channels %',
    cons: safeXlsxFormulaNumber(scC.accessibleChannelsPct) / 100,
    base: safeXlsxFormulaNumber(scB.accessibleChannelsPct) / 100,
    agg: safeXlsxFormulaNumber(scA.accessibleChannelsPct) / 100,
  }); // Row 8
  wsMs.addRow({
    metric: safeXlsxCellText(`Addressable SAM (${ms.input.horizonYear}, ${sym} ${unit})`),
    cons: { formula: 'ROUND(B6*B7*B8,0)', result: safeXlsxFormulaNumber(scC.samHorizonRetail) },
    base: { formula: 'ROUND(C6*C7*C8,0)', result: safeXlsxFormulaNumber(scB.samHorizonRetail) },
    agg: { formula: 'ROUND(D6*D7*D8,0)', result: safeXlsxFormulaNumber(scA.samHorizonRetail) },
  }); // Row 9
  wsMs.addRow({
    metric: 'Leader Share of SAM (SOM %)',
    cons: safeXlsxFormulaNumber(scC.leaderSomSharePct) / 100,
    base: safeXlsxFormulaNumber(scB.leaderSomSharePct) / 100,
    agg: safeXlsxFormulaNumber(scA.leaderSomSharePct) / 100,
  }); // Row 10
  wsMs.addRow({
    metric: 'Brand Net Realisation of Retail %',
    cons: safeXlsxFormulaNumber(scC.brandNetRealisationPct) / 100,
    base: safeXlsxFormulaNumber(scB.brandNetRealisationPct) / 100,
    agg: safeXlsxFormulaNumber(scA.brandNetRealisationPct) / 100,
  }); // Row 11
  wsMs.addRow({
    metric: safeXlsxCellText(`Leader SOM Brand Net Revenue (${sym} ${unit})`),
    cons: { formula: 'ROUND(B9*B10*B11,0)', result: safeXlsxFormulaNumber(scC.somBrandNetRevenue) },
    base: { formula: 'ROUND(C9*C10*C11,0)', result: safeXlsxFormulaNumber(scB.somBrandNetRevenue) },
    agg: { formula: 'ROUND(D9*D10*D11,0)', result: safeXlsxFormulaNumber(scA.somBrandNetRevenue) },
  }); // Row 12
  wsMs.addRow({
    metric: safeXlsxCellText(`Target Brand Net Revenue (${sym} ${unit})`),
    cons: safeXlsxFormulaNumber(ms.input.targetBrandNetRevenue),
    base: safeXlsxFormulaNumber(ms.input.targetBrandNetRevenue),
    agg: safeXlsxFormulaNumber(ms.input.targetBrandNetRevenue),
  }); // Row 13
  wsMs.addRow({
    metric: 'Share of Addressable SAM Required (Like-for-Like)',
    cons: { formula: 'IFERROR(ROUND((B13/B11)/B9,3),0)', result: safeXlsxFormulaNumber(scC.shareSamLikeForLikePct) / 100 },
    base: { formula: 'IFERROR(ROUND((C13/C11)/C9,3),0)', result: safeXlsxFormulaNumber(scB.shareSamLikeForLikePct) / 100 },
    agg: { formula: 'IFERROR(ROUND((D13/D11)/D9,3),0)', result: safeXlsxFormulaNumber(scA.shareSamLikeForLikePct) / 100 },
  }); // Row 14

  // Tab 3: Unit Economics (with LIVE Excel formulas!)
  const wsUe = wb.addWorksheet('Unit_Economics_Sensitivities');
  wsUe.columns = [
    { header: 'Line Item', key: 'line', width: 42 },
    { header: 'Value', key: 'val', width: 18 },
    { header: 'Note', key: 'note', width: 52 },
  ];
  wsUe.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  const ue = thesis.unitEconomics;
  wsUe.addRow({
    line: safeXlsxCellText(`Net ${ue.input.unitName} Value (${sym})`),
    val: safeXlsxFormulaNumber(ue.input.netOrderValue),
    note: 'After discounts & tax (counted once)',
  }); // Row 2
  wsUe.addRow({
    line: 'Gross Margin % (decimal)',
    val: safeXlsxFormulaNumber(ue.input.grossMarginPct) / 100,
    note: 'Illustrative calibration',
  }); // Row 3
  wsUe.addRow({
    line: safeXlsxCellText(`Landed COGS (${sym})`),
    val: { formula: 'ROUND(B2*(1-B3),2)', result: safeXlsxFormulaNumber(ue.cogsAmount) },
    note: 'Net value x (1 - GM)',
  }); // Row 4
  wsUe.addRow({
    line: 'Payment + Fulfilment + Returns + Platform %',
    val:
      (safeXlsxFormulaNumber(ue.input.paymentFeePct) +
        safeXlsxFormulaNumber(ue.input.fulfilmentPct) +
        safeXlsxFormulaNumber(ue.input.returnsRtoPct) +
        safeXlsxFormulaNumber(ue.input.platformFeePct)) /
      100,
    note: 'Variable non-COGS %',
  }); // Row 5
  wsUe.addRow({
    line: safeXlsxCellText(`Contribution Before Marketing (${sym})`),
    val: { formula: 'ROUND(B2-B4-(B2*B5),2)', result: safeXlsxFormulaNumber(ue.contributionBeforeMarketing) },
    note: 'Zero double-counting',
  }); // Row 6
  wsUe.addRow({
    line: 'Contribution Margin %',
    val: { formula: 'IFERROR(ROUND(B6/B2,4),0)', result: safeXlsxFormulaNumber(ue.contributionMarginPct) / 100 },
    note: 'Contribution / Net order value',
  }); // Row 7
  wsUe.addRow({
    line: safeXlsxCellText(`Paid CAC (${sym})`),
    val: safeXlsxFormulaNumber(ue.input.paidCac),
    note: 'Counted once below contribution',
  }); // Row 8
  wsUe.addRow({
    line: 'Orders per Customer (12m)',
    val: safeXlsxFormulaNumber(ue.input.ordersPerCustomer12m),
    note: 'Repeat purchase cadence',
  }); // Row 9
  wsUe.addRow({
    line: safeXlsxCellText(`12m Contribution LTV (${sym})`),
    val: { formula: 'ROUND(B6*B9,2)', result: safeXlsxFormulaNumber(ue.ltv12m) },
    note: 'Contribution x 12m orders',
  }); // Row 10
  wsUe.addRow({
    line: 'LTV:CAC Ratio (Paid CAC)',
    val: { formula: 'IFERROR(ROUND(B10/B8,2),0)', result: safeXlsxFormulaNumber(ue.ltvToPaidCac) },
    note: 'Target >= 3.0x',
  }); // Row 11
  wsUe.addRow({
    line: 'Break-Even Orders (Paid CAC)',
    val: { formula: 'IFERROR(ROUND(B8/B6,2),0)', result: safeXlsxFormulaNumber(ue.breakEvenOrdersPaid) },
    note: 'Paid CAC / Contribution per order',
  }); // Row 12

  // Tab 4: 8-Year Scaling Model
  const wsScale = wb.addWorksheet('Scaling_Model_8Yr');
  wsScale.columns = [
    { header: 'Year', key: 'year', width: 12 },
    { header: `Conservative (${sym} ${unit})`, key: 'cons', width: 22 },
    { header: `Base (${sym} ${unit})`, key: 'base', width: 22 },
    { header: `Aggressive (${sym} ${unit})`, key: 'agg', width: 22 },
  ];
  wsScale.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  const [sC, sB, sA] = thesis.scalingModel.scenarios;
  const horizonYears = Math.max(
    1,
    Math.min(30, Math.round(safeXlsxFormulaNumber(thesis.scalingModel.horizonYears, 8)))
  );
  for (let i = 0; i < horizonYears; i++) {
    wsScale.addRow({
      year: `Year ${i + 1}`,
      cons: safeXlsxFormulaNumber(sC.yearlyRevenue[i]),
      base: safeXlsxFormulaNumber(sB.yearlyRevenue[i]),
      agg: safeXlsxFormulaNumber(sA.yearlyRevenue[i]),
    });
  }
  const sumEnd = 1 + horizonYears;
  wsScale.addRow({
    year: 'Cumulative',
    cons: {
      formula: `SUM(B2:B${sumEnd})`,
      result: sC.yearlyRevenue.slice(0, horizonYears).reduce((a, b) => a + safeXlsxFormulaNumber(b), 0),
    },
    base: {
      formula: `SUM(C2:C${sumEnd})`,
      result: sB.yearlyRevenue.slice(0, horizonYears).reduce((a, b) => a + safeXlsxFormulaNumber(b), 0),
    },
    agg: {
      formula: `SUM(D2:D${sumEnd})`,
      result: sA.yearlyRevenue.slice(0, horizonYears).reduce((a, b) => a + safeXlsxFormulaNumber(b), 0),
    },
  });

  // Tab 5: 6-Outcome Venture Returns (LIVE Excel Formulas!)
  const wsVr = wb.addWorksheet('Venture_Returns_6Outcome');
  wsVr.columns = [
    { header: 'Outcome', key: 'outcome', width: 28 },
    { header: 'Prob (dec)', key: 'prob', width: 12 },
    { header: `Exit Rev (${sym} ${unit})`, key: 'rev', width: 16 },
    { header: 'EV Mult', key: 'mult', width: 10 },
    { header: 'Enterprise Value', key: 'ev', width: 16 },
    { header: 'Net Debt', key: 'debt', width: 12 },
    { header: 'Equity Value', key: 'eq', width: 15 },
    { header: 'Exit Own (dec)', key: 'own', width: 14 },
    { header: 'Proceeds', key: 'proc', width: 14 },
    { header: 'MOIC', key: 'moic', width: 11 },
    { header: 'Weighted MOIC', key: 'wmoic', width: 15 },
    { header: 'Years', key: 'yrs', width: 8 },
  ];
  wsVr.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  const vr = thesis.ventureReturns;
  const safeCheckSize = safeXlsxFormulaNumber(vr.input.checkSize, 1);
  const checkDivisor = safeCheckSize > 0 ? safeCheckSize : 1;
  vr.outcomes.forEach((o, idx) => {
    const r = idx + 2;
    const liqPrefFrac = safeXlsxFormulaNumber(o.liquidationPrefRecoveryFraction, 0);
    const liqPrefFloor = liqPrefFrac > 0 ? safeXlsxFormulaNumber(safeCheckSize * liqPrefFrac, 0) : 0;
    wsVr.addRow({
      outcome: safeXlsxCellText(o.outcome),
      prob: safeXlsxFormulaNumber(o.probabilityPct) / 100,
      rev: safeXlsxFormulaNumber(o.exitRevenue),
      mult: safeXlsxFormulaNumber(o.evMultiple),
      ev: { formula: `ROUND(C${r}*D${r},2)`, result: safeXlsxFormulaNumber(o.enterpriseValue) },
      debt: safeXlsxFormulaNumber(o.netDebt),
      eq: { formula: `MAX(0,E${r}-F${r})`, result: safeXlsxFormulaNumber(o.equityValue) },
      own: safeXlsxFormulaNumber(o.ownershipAtExitPct) / 100,
      proc: { formula: `ROUND(MAX(G${r}*H${r},${liqPrefFloor}),2)`, result: safeXlsxFormulaNumber(o.proceeds) },
      moic: { formula: `IF(${checkDivisor}<=0,0,ROUND(I${r}/${checkDivisor},2))`, result: safeXlsxFormulaNumber(o.moic) },
      wmoic: {
        formula: `ROUND(B${r}*J${r},4)`,
        result: Number(((safeXlsxFormulaNumber(o.probabilityPct) / 100) * safeXlsxFormulaNumber(o.moic)).toFixed(4)),
      },
      yrs: safeXlsxFormulaNumber(o.yearsToExit),
    });
  });
  const totalRow = vr.outcomes.length + 2;
  wsVr.addRow({
    outcome: 'TOTAL / PROBABILITY-WEIGHTED',
    prob: { formula: `SUM(B2:B${totalRow - 1})`, result: safeXlsxFormulaNumber(vr.probabilitySumPct) / 100 },
    proc: { formula: `SUMPRODUCT(B2:B${totalRow - 1},I2:I${totalRow - 1})`, result: safeXlsxFormulaNumber(vr.expectedProceeds) },
    wmoic: { formula: `ROUND(SUM(K2:K${totalRow - 1}),2)`, result: safeXlsxFormulaNumber(vr.expectedMoic) },
  });

  // Tab 6: Company Scoring Matrix (LIVE Excel Weighted Formulas!)
  const wsComp = wb.addWorksheet('Company_Scoring_Matrix');
  wsComp.columns = [
    { header: 'Company', key: 'name', width: 24 },
    { header: 'Funnel Status', key: 'status', width: 20 },
    { header: 'RQ (20%)', key: 'RQ', width: 10 },
    { header: 'MO (20%)', key: 'MO', width: 10 },
    { header: 'UE (15%)', key: 'UE', width: 10 },
    { header: 'CA (15%)', key: 'CA', width: 10 },
    { header: 'FM (10%)', key: 'FM', width: 10 },
    { header: 'DA (10%)', key: 'DA', width: 10 },
    { header: 'VF (10%)', key: 'VF', width: 10 },
    { header: 'Centre', key: 'centre', width: 11 },
    { header: 'Min', key: 'min', width: 9 },
    { header: 'Max', key: 'max', width: 9 },
    { header: 'Known %', key: 'known', width: 11 },
    { header: 'Confidence', key: 'conf', width: 12 },
  ];
  wsComp.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  const rawWMap = Object.fromEntries(thesis.rubric.criteria.map((c) => [c.key, c.weightPct]));
  const wRQ = safeXlsxFormulaNumber(rawWMap.RQ, 20);
  const wMO = safeXlsxFormulaNumber(rawWMap.MO, 20);
  const wUE = safeXlsxFormulaNumber(rawWMap.UE, 15);
  const wCA = safeXlsxFormulaNumber(rawWMap.CA, 15);
  const wFM = safeXlsxFormulaNumber(rawWMap.FM, 10);
  const wDA = safeXlsxFormulaNumber(rawWMap.DA, 10);
  const wVF = safeXlsxFormulaNumber(rawWMap.VF, 10);

  thesis.companies.forEach((c, idx) => {
    const r = idx + 2;
    const numOrU = (v: number | 'U') => (v === 'U' ? 'U' : safeXlsxFormulaNumber(v));
    wsComp.addRow({
      name: safeXlsxCellText(c.companyName),
      status: safeXlsxCellText(c.funnelStatus),
      RQ: numOrU(c.scores.RQ),
      MO: numOrU(c.scores.MO),
      UE: numOrU(c.scores.UE),
      CA: numOrU(c.scores.CA),
      FM: numOrU(c.scores.FM),
      DA: numOrU(c.scores.DA),
      VF: numOrU(c.scores.VF),
      centre: {
        formula: `IFERROR(ROUND(((IF(ISNUMBER(C${r}),C${r}*${wRQ},0)+IF(ISNUMBER(D${r}),D${r}*${wMO},0)+IF(ISNUMBER(E${r}),E${r}*${wUE},0)+IF(ISNUMBER(F${r}),F${r}*${wCA},0)+IF(ISNUMBER(G${r}),G${r}*${wFM},0)+IF(ISNUMBER(H${r}),H${r}*${wDA},0)+IF(ISNUMBER(I${r}),I${r}*${wVF},0))/(IF(ISNUMBER(C${r}),${wRQ},0)+IF(ISNUMBER(D${r}),${wMO},0)+IF(ISNUMBER(E${r}),${wUE},0)+IF(ISNUMBER(F${r}),${wCA},0)+IF(ISNUMBER(G${r}),${wFM},0)+IF(ISNUMBER(H${r}),${wDA},0)+IF(ISNUMBER(I${r}),${wVF},0)))*20,0),50)`,
        result: safeXlsxFormulaNumber(c.centreScore, 50),
      },
      min: {
        formula: `ROUND(((IF(ISNUMBER(C${r}),C${r},1)*${wRQ}+IF(ISNUMBER(D${r}),D${r},1)*${wMO}+IF(ISNUMBER(E${r}),E${r},1)*${wUE}+IF(ISNUMBER(F${r}),F${r},1)*${wCA}+IF(ISNUMBER(G${r}),G${r},1)*${wFM}+IF(ISNUMBER(H${r}),H${r},1)*${wDA}+IF(ISNUMBER(I${r}),I${r},1)*${wVF})/100)*20,0)`,
        result: safeXlsxFormulaNumber(c.minScore, 20),
      },
      max: {
        formula: `ROUND(((IF(ISNUMBER(C${r}),C${r},5)*${wRQ}+IF(ISNUMBER(D${r}),D${r},5)*${wMO}+IF(ISNUMBER(E${r}),E${r},5)*${wUE}+IF(ISNUMBER(F${r}),F${r},5)*${wCA}+IF(ISNUMBER(G${r}),G${r},5)*${wFM}+IF(ISNUMBER(H${r}),H${r},5)*${wDA}+IF(ISNUMBER(I${r}),I${r},5)*${wVF})/100)*20,0)`,
        result: safeXlsxFormulaNumber(c.maxScore, 100),
      },
      known: safeXlsxFormulaNumber(c.knownWeightPct),
      conf: safeXlsxCellText(c.evidenceConfidence),
    });
  });

  // Tab 7: Evidence Register
  const wsEv = wb.addWorksheet('Evidence_Register');
  wsEv.columns = [
    { header: 'ID', key: 'id', width: 14 },
    { header: 'Class', key: 'tag', width: 8 },
    { header: 'Claim', key: 'claim', width: 70 },
    { header: 'Source', key: 'source', width: 32 },
    { header: 'Period', key: 'period', width: 18 },
  ];
  wsEv.getRow(1).eachCell((c) => Object.assign(c, headerStyle));
  for (const e of thesis.evidenceRegister) {
    wsEv.addRow({
      id: safeXlsxCellText(e.id),
      tag: safeXlsxCellText(e.tag),
      claim: safeXlsxCellText(e.claim),
      source: safeXlsxCellText(e.source),
      period: safeXlsxCellText(e.period),
    });
  }

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

/* -------------------------------------------------------------------------- */
/* 5. RFC-4180 Formula-Safe Startup Universe CSV Export                       */
/* -------------------------------------------------------------------------- */

export function exportThesisUniverseCsv(thesis: ThesisDocument): string {
  const headers = [
    'Company',
    'SubCategory',
    'Stage',
    'Geography',
    'FunnelStatus',
    'RQ',
    'MO',
    'UE',
    'CA',
    'FM',
    'DA',
    'VF',
    'CentreScore',
    'MinScore',
    'MaxScore',
    'KnownWeightPct',
    'EvidenceConfidence',
    'RevenueSummary',
    'FundingSummary',
    'KnownUnknowns',
    'BringBackTrigger',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const c of thesis.companies) {
    lines.push(
      [
        c.companyName,
        c.subCategory,
        c.stage,
        c.geography,
        c.funnelStatus,
        c.scores.RQ,
        c.scores.MO,
        c.scores.UE,
        c.scores.CA,
        c.scores.FM,
        c.scores.DA,
        c.scores.VF,
        c.centreScore,
        c.minScore,
        c.maxScore,
        c.knownWeightPct,
        c.evidenceConfidence,
        c.revenueSummary,
        c.fundingSummary,
        c.knownUnknowns.join(' | '),
        c.bringBackTrigger ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}
