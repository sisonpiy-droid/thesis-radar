// ThesisRadar V3 — Real Binary Document & Financial Workbook Export Engine
// Generates real downloadable binary .pdf (pdf-lib), .docx (docx), .pptx (pptxgenjs),
// .xlsx (exceljs with LIVE Excel formulas across 7 tabs), and formula-safe RFC-4180 .csv
// — all sourced from the EXACT SAME validated ThesisDocument object.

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
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import type { ThesisDocument } from './v3Types';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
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
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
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

/* -------------------------------------------------------------------------- */
/* 1. Real Binary PDF Export (pdf-lib)                                        */
/* -------------------------------------------------------------------------- */

export async function exportThesisToPdf(thesis: ThesisDocument): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(toPdfWinAnsi(thesis.title));
  pdfDoc.setAuthor('ThesisRadar V3 — Autonomous Investment Thesis Platform');
  pdfDoc.setSubject(toPdfWinAnsi(`${thesis.industry} (${thesis.geography}) — v${thesis.version}`));

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 46;
  const contentWidth = pageWidth - marginX * 2;

  const ink = rgb(0.11, 0.1, 0.09);
  const muted = rgb(0.42, 0.39, 0.35);
  const accent = rgb(0.76, 0.36, 0.25);
  const ruleColor = rgb(0.84, 0.81, 0.77);

  let page: PDFPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 54;
  let pageNum = 1;

  const drawFooter = (p: PDFPage, num: number) => {
    p.drawLine({
      start: { x: marginX, y: 36 },
      end: { x: pageWidth - marginX, y: 36 },
      thickness: 0.6,
      color: ruleColor,
    });
    p.drawText(
      toPdfWinAnsi(`${thesis.title} | v${thesis.version} | ${thesis.provenance}`),
      { x: marginX, y: 22, size: 7.5, font: fontRegular, color: muted }
    );
    p.drawText(`Page ${num}`, {
      x: pageWidth - marginX - 36,
      y: 22,
      size: 7.5,
      font: fontBold,
      color: muted,
    });
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      drawFooter(page, pageNum);
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      pageNum += 1;
      y = pageHeight - 54;
    }
  };

  const writeHeading = (text: string, size = 13) => {
    ensureSpace(size + 18);
    y -= 6;
    page.drawText(toPdfWinAnsi(text), { x: marginX, y, size, font: fontBold, color: accent });
    y -= 4;
    page.drawLine({
      start: { x: marginX, y },
      end: { x: pageWidth - marginX, y },
      thickness: 0.7,
      color: ruleColor,
    });
    y -= 13;
  };

  const writeParagraph = (text: string, font: PDFFont = fontRegular, size = 9.2, maxChars = 94, color = ink) => {
    const lines = wrapTextLines(text, maxChars);
    for (const line of lines) {
      ensureSpace(size + 5);
      page.drawText(line, { x: marginX, y, size, font, color });
      y -= size + 3.6;
    }
    y -= 3;
  };

  const writeBullet = (text: string) => {
    const lines = wrapTextLines(text, 90);
    lines.forEach((line, idx) => {
      ensureSpace(13);
      page.drawText(idx === 0 ? `- ${line}` : `  ${line}`, {
        x: marginX + 6,
        y,
        size: 9,
        font: fontRegular,
        color: ink,
      });
      y -= 12.2;
    });
  };

  // Cover Header Banner
  page.drawRectangle({
    x: marginX,
    y: y - 78,
    width: contentWidth,
    height: 86,
    color: rgb(0.96, 0.94, 0.91),
    borderColor: accent,
    borderWidth: 1,
  });
  page.drawText(
    toPdfWinAnsi(`PROVENANCE: ${thesis.provenance.toUpperCase()}  |  VERSION ${thesis.version}  |  ${thesis.preparedDate}`),
    { x: marginX + 12, y: y - 10, size: 8, font: fontBold, color: accent }
  );
  const titleLines = wrapTextLines(thesis.title, 62);
  let ty = y - 28;
  for (const tl of titleLines.slice(0, 2)) {
    page.drawText(tl, { x: marginX + 12, y: ty, size: 15, font: fontBold, color: ink });
    ty -= 18;
  }
  page.drawText(toPdfWinAnsi(thesis.subtitle).slice(0, 96), {
    x: marginX + 12,
    y: y - 68,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });
  y -= 98;

  // Provenance Disclaimer
  writeParagraph(`Notice: ${thesis.provenanceDisclaimer}`, fontRegular, 8.2, 104, muted);

  // Section 1: Executive Summary
  writeHeading('1. Executive Verdict & Recommendations');
  writeParagraph(thesis.executiveSummary.revisedAnswer);
  writeParagraph(`Conviction Level: ${thesis.executiveSummary.convictionLevel}`, fontBold, 9.2);
  for (const rec of thesis.executiveSummary.recommendations) {
    writeBullet(rec);
  }

  // Section 2: Central Thesis & Falsification
  writeHeading('2. Central Thesis & Falsification Conditions');
  writeParagraph(`Non-Consensus View (${thesis.centralThesis.nonConsensusView.tag}): ${thesis.centralThesis.nonConsensusView.headline}`, fontBold, 9.5);
  writeParagraph(thesis.centralThesis.nonConsensusView.explanation);
  writeParagraph('What Would Invalidate the Thesis:', fontBold, 9.2);
  for (const f of thesis.centralThesis.falsificationConditions) {
    writeBullet(f);
  }

  // Section 3: Bottom-Up Market Sizing
  writeHeading('3. Bottom-Up Market Sizing (TAM / SAM / SOM)');
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  for (const sc of thesis.marketSizing.scenarios) {
    writeBullet(
      `${sc.label} (${sc.cagrPct}% CAGR): ${thesis.marketSizing.input.horizonYear} TAM ${sym}${sc.tamHorizonRetail.toLocaleString()} ${unit} | Segment ${sym}${sc.segmentHorizonRetail.toLocaleString()} ${unit} (${sc.segmentShareEndPct}%) | SAM ${sym}${sc.samHorizonRetail.toLocaleString()} ${unit} | Leader SOM ${sym}${sc.somBrandNetRevenue.toLocaleString()} ${unit} (${sc.leaderSomSharePct}% SAM x ${sc.brandNetRealisationPct}% net) | Share for ${sym}${thesis.marketSizing.input.targetBrandNetRevenue.toLocaleString()} ${unit}: ${sc.shareSamLikeForLikePct}% SAM LFL.`
    );
  }
  writeParagraph(thesis.marketSizing.denominatorAuditWarning, fontRegular, 8.5, 98, muted);

  // Section 4: Distribution & Unit Economics
  writeHeading('4. Channel Contribution & Zero-Double-Count Unit Economics');
  for (const ch of thesis.distribution.channelWaterfalls) {
    writeBullet(`${ch.channel}: ${ch.contributionBeforeMarketingPct}% pre-mkt CM (${ch.evidenceClass}) - ${ch.costDetail}`);
  }
  const ue = thesis.unitEconomics;
  writeParagraph(
    `Unit Waterfall (${ue.input.unitName}): Net ${sym}${ue.input.netOrderValue.toLocaleString()} | GM ${ue.input.grossMarginPct}% | Contribution ${ue.contributionMarginPct}% (${sym}${ue.contributionBeforeMarketing.toFixed(0)}) | Paid CAC ${sym}${ue.input.paidCac.toLocaleString()} | ${ue.input.ordersPerCustomer12m} orders -> ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC (Break-even ${ue.breakEvenOrdersPaid.toFixed(1)} orders).`,
    fontBold,
    9
  );
  writeParagraph(`Framework: ${thesis.sectorFramework.frameworkName}`, fontBold, 9.2);
  for (const g of thesis.sectorFramework.gates) {
    writeBullet(`${g.code} (${g.label}): ${g.revisedGate}`);
  }

  // Section 5: Company Universe & Uncertainty-Bounded Rankings
  writeHeading(`5. Company Universe & Uncertainty-Bounded Rankings (${thesis.companies.length} Companies)`);
  writeParagraph(thesis.rankingAnalysis.frameworkNote, fontRegular, 8.5, 98, muted);
  for (const c of thesis.companies.slice(0, 18)) {
    writeBullet(
      `${c.companyName} [${c.funnelStatus}]: Centre ${c.centreScore} (Range ${c.minScore}-${c.maxScore}, Known ${c.knownWeightPct}%, Conf: ${c.evidenceConfidence}) | RQ:${c.scores.RQ} MO:${c.scores.MO} UE:${c.scores.UE} CA:${c.scores.CA} FM:${c.scores.FM} DA:${c.scores.DA} VF:${c.scores.VF}`
    );
  }

  // Section 6: Top Investment Memos
  if (thesis.investmentMemos.length > 0) {
    writeHeading('6. Top Diligence Priority Investment Memos');
    for (const memo of thesis.investmentMemos) {
      writeParagraph(`${memo.companyName} — ${memo.subtitle} (${memo.verdictBadge})`, fontBold, 9.5);
      for (const l of memo.lines.slice(0, 9)) {
        writeBullet(`[${l.tag}] ${l.item}: ${l.content}`);
      }
      writeParagraph(`Investment Conditions: ${memo.investmentConditions.join(' | ')}`, fontRegular, 8.6);
      writeParagraph(`Walk-Away Rejection Triggers: ${memo.rejectionTriggers.join(' | ')}`, fontRegular, 8.6, 98, muted);
    }
  }

  // Section 7: 6-Outcome Venture Returns & Entry Sensitivity
  writeHeading('7. Six-Outcome Venture Return & Fund Economics');
  const vr = thesis.ventureReturns;
  writeParagraph(
    `Cheque ${sym}${vr.input.checkSize} ${unit} at ${sym}${vr.input.entryPostMoney} ${unit} post (${vr.initialOwnershipPct}% initial) -> Probability-Weighted MOIC: ${vr.expectedMoic.toFixed(2)}x | Expected Proceeds: ${sym}${vr.expectedProceeds.toFixed(1)} ${unit} (Probability sum = ${vr.probabilitySumPct}%).`,
    fontBold,
    9.2
  );
  for (const o of vr.outcomes) {
    writeBullet(
      `${o.outcome} (${o.probabilityPct}%): Exit Rev ${sym}${o.exitRevenue} ${unit} @ ${o.evMultiple}x = EV ${sym}${o.enterpriseValue} ${unit} | Exit Own ${o.ownershipAtExitPct}% | Proceeds ${sym}${o.proceeds} ${unit} | MOIC ${o.moic.toFixed(2)}x | Scenario IRR ${o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a'} (${o.yearsToExit} yrs)`
    );
  }
  writeParagraph(vr.irrMethodologyNote, fontRegular, 8.2, 100, muted);
  writeParagraph(
    `Entry Valuation Sensitivity: ${vr.entryPriceSensitivity.map((e) => `${sym}${e.entryPostMoney} ${unit} -> ${e.expectedMoic.toFixed(2)}x`).join('  |  ')}`,
    fontBold,
    8.8
  );

  // Section 8: Adversarial 24-Question Red-Team Highlights
  writeHeading('8. Adversarial Investment Committee Red-Team Review (24 Questions)');
  for (const q of thesis.redTeamReview.questions) {
    writeBullet(`Q${q.number} [${q.area} | ${q.uncertainty}]: ${q.question} -> Response: ${q.response} (Research: ${q.researchNeeded})`);
  }

  // Section 9: Evidence Register & Outstanding Primary Research
  writeHeading(`9. Evidence Register (${thesis.evidenceRegister.length} Claims) & 4-Week Diligence Plan`);
  for (const ev of thesis.evidenceRegister.slice(0, 26)) {
    writeBullet(`[${ev.tag}] ${ev.id}: ${ev.claim} (${ev.source}, ${ev.period})`);
  }
  writeParagraph('4-Week Primary Research Execution Plan:', fontBold, 9.2);
  for (const wk of thesis.primaryResearchPlan.fourWeekToolkit) {
    writeBullet(`${wk.week} - ${wk.workstream}: ${wk.deliverable} (Exit gate: ${wk.exitGate})`);
  }

  drawFooter(page, pageNum);
  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

/* -------------------------------------------------------------------------- */
/* 2. Real Binary DOCX Export (docx)                                          */
/* -------------------------------------------------------------------------- */

function makeDocxTable(headers: string[], rows: string[][]): Table {
  const headerCells = headers.map(
    (h) =>
      new TableCell({
        shading: { fill: '211C17', type: ShadingType.CLEAR, color: 'auto' },
        children: [
          new Paragraph({
            children: [new TextRun({ text: h, bold: true, color: 'F5EFE6', size: 18 })],
          }),
        ],
      })
  );

  const dataRows = rows.map(
    (r, idx) =>
      new TableRow({
        children: r.map(
          (val) =>
            new TableCell({
              shading:
                idx % 2 === 1
                  ? { fill: 'F7F4EF', type: ShadingType.CLEAR, color: 'auto' }
                  : undefined,
              children: [
                new Paragraph({
                  children: [new TextRun({ text: String(val ?? ''), size: 17 })],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CFC6BC' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CFC6BC' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CFC6BC' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CFC6BC' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'E2DAD0' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'E2DAD0' },
    },
    rows: [new TableRow({ tableHeader: true, children: headerCells }), ...dataRows],
  });
}

export async function exportThesisToDocx(thesis: ThesisDocument): Promise<Buffer> {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  const sectionsChildren: Array<Paragraph | Table> = [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: `${thesis.provenance.toUpperCase()} · VERSION ${thesis.version} · ${thesis.preparedDate}`,
          bold: true,
          color: 'B8573E',
          size: 18,
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.TITLE,
      children: [new TextRun({ text: thesis.title, bold: true, size: 36 })],
    }),
    new Paragraph({
      children: [new TextRun({ text: thesis.subtitle, italics: true, color: '555555', size: 21 })],
    }),
    new Paragraph({
      spacing: { before: 120, after: 180 },
      children: [new TextRun({ text: thesis.provenanceDisclaimer, size: 17, color: '666666' })],
    }),

    // Section 1
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '1. Executive Summary & Revised Answer' }),
    new Paragraph({ text: thesis.executiveSummary.revisedAnswer }),
    new Paragraph({
      spacing: { before: 100, after: 100 },
      children: [new TextRun({ text: `Conviction: ${thesis.executiveSummary.convictionLevel}`, bold: true })],
    }),
    ...thesis.executiveSummary.recommendations.map(
      (r) => new Paragraph({ bullet: { level: 0 }, text: r })
    ),
  ];

  if (thesis.executiveSummary.versionComparisonTable?.length) {
    sectionsChildren.push(
      new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Version Comparison (v1 → v2)' }),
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

  // Section 2
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '2. Central Thesis & Falsification Conditions' }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Non-Consensus View [${thesis.centralThesis.nonConsensusView.tag}]: ${thesis.centralThesis.nonConsensusView.headline} — `,
          bold: true,
        }),
        new TextRun({ text: thesis.centralThesis.nonConsensusView.explanation }),
      ],
    }),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Falsification Conditions (Walk-Away Triggers)' }),
    ...thesis.centralThesis.falsificationConditions.map(
      (f) => new Paragraph({ bullet: { level: 0 }, text: f })
    )
  );

  // Section 3: Market Sizing
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '3. Market Sizing (Top-Down & Bottom-Up TAM / SAM / SOM)' }),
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

  // Section 4: Distribution & Unit Economics
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '4. Distribution Waterfalls & Unit Economics' }),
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
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Zero-Double-Count Unit Economics Waterfall' }),
    makeDocxTable(
      ['Line Item', `Amount (${sym})`, '% of Net', 'Note'],
      thesis.unitEconomics.waterfall.map((w) => [
        w.line,
        `${sym}${w.amount.toLocaleString()}`,
        w.pctOfNet !== null ? `${w.pctOfNet}%` : 'n/a',
        w.note,
      ])
    ),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: thesis.sectorFramework.frameworkName }),
    makeDocxTable(
      ['Code', 'Gate', 'Revised Requirement', 'Basis'],
      thesis.sectorFramework.gates.map((g) => [g.code, g.label, g.revisedGate, g.basis])
    )
  );

  // Section 5: Company Rankings
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: `5. Scored Company Universe (${thesis.companies.length} Companies)` }),
    new Paragraph({ text: thesis.rankingAnalysis.frameworkNote }),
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

  // Section 6: Memos
  if (thesis.investmentMemos.length > 0) {
    sectionsChildren.push(new Paragraph({ heading: HeadingLevel.HEADING_1, text: '6. Investment Memos — Top Diligence Priorities' }));
    for (const memo of thesis.investmentMemos) {
      sectionsChildren.push(
        new Paragraph({ heading: HeadingLevel.HEADING_2, text: `${memo.companyName} — ${memo.subtitle}` }),
        makeDocxTable(
          ['Item', 'Detail', 'Tag'],
          memo.lines.map((l) => [l.item, l.content, l.tag])
        )
      );
    }
  }

  // Section 7: 6-Outcome Venture Returns
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '7. Six-Outcome Venture Return & Fund Economics' }),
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
    new Paragraph({
      spacing: { before: 100 },
      children: [
        new TextRun({
          text: `Probability-Weighted MOIC: ${thesis.ventureReturns.expectedMoic.toFixed(2)}x | Expected Proceeds: ${sym}${thesis.ventureReturns.expectedProceeds.toFixed(1)} ${unit}. `,
          bold: true,
        }),
        new TextRun({ text: thesis.ventureReturns.irrMethodologyNote }),
      ],
    })
  );

  // Section 8: 24 Red-Team Questions
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '8. Adversarial IC Red-Team Review (24 Questions)' }),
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

  // Section 9: Evidence Register & 4-Week Plan
  sectionsChildren.push(
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: '9. Complete Evidence Register & Primary Research Plan' }),
    makeDocxTable(
      ['ID', 'Tag', 'Claim', 'Source', 'Period'],
      thesis.evidenceRegister.map((e) => [e.id, e.tag, e.claim, e.source, e.period])
    ),
    new Paragraph({ heading: HeadingLevel.HEADING_2, text: '4-Week Primary Diligence Toolkit' }),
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
    creator: 'ThesisRadar V3',
    title: thesis.title,
    description: thesis.subtitle,
    sections: [{ children: sectionsChildren }],
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}

/* -------------------------------------------------------------------------- */
/* 3. Real Binary PPTX Export (pptxgenjs — 12 Institutional IC Slides)        */
/* -------------------------------------------------------------------------- */

export async function exportThesisToPptx(thesis: ThesisDocument): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'ThesisRadar V3';
  pptx.title = thesis.title;
  pptx.subject = `${thesis.industry} (${thesis.geography}) — v${thesis.version}`;

  const BG = '0E0C0A';
  const CARD = '171411';
  const FG = 'F5EFE6';
  const MUTED = 'B8ADA0';
  const ACCENT = 'E07A5F';
  const TEAL = '2EC4B6';

  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;

  const addHeader = (slide: PptxGenJS.Slide, sectionTag: string, heading: string) => {
    slide.background = { color: BG };
    slide.addText(`${sectionTag}  ·  ${thesis.provenance.toUpperCase()}  ·  v${thesis.version}`, {
      x: 0.5,
      y: 0.28,
      w: 12.3,
      h: 0.28,
      fontSize: 9,
      bold: true,
      color: ACCENT,
      fontFace: 'Arial',
    });
    slide.addText(heading, {
      x: 0.5,
      y: 0.58,
      w: 12.3,
      h: 0.55,
      fontSize: 22,
      bold: true,
      color: FG,
      fontFace: 'Arial',
    });
    slide.addText(`${thesis.title} · ThesisRadar V3`, {
      x: 0.5,
      y: 7.05,
      w: 12.3,
      h: 0.25,
      fontSize: 8,
      color: MUTED,
      fontFace: 'Arial',
    });
  };

  // Slide 1: Cover
  const s1 = pptx.addSlide();
  s1.background = { color: BG };
  s1.addText(`${thesis.provenance.toUpperCase()}  ·  VERSION ${thesis.version}  ·  ${thesis.preparedDate}`, {
    x: 0.7,
    y: 1.4,
    w: 11.8,
    h: 0.35,
    fontSize: 11,
    bold: true,
    color: ACCENT,
  });
  s1.addText(thesis.title, {
    x: 0.7,
    y: 1.9,
    w: 11.8,
    h: 1.3,
    fontSize: 34,
    bold: true,
    color: FG,
  });
  s1.addText(thesis.subtitle, {
    x: 0.7,
    y: 3.35,
    w: 11.5,
    h: 0.9,
    fontSize: 16,
    color: MUTED,
  });
  s1.addText(thesis.provenanceDisclaimer, {
    x: 0.7,
    y: 5.5,
    w: 11.8,
    h: 1.1,
    fontSize: 10,
    color: MUTED,
    fill: { color: CARD },
    margin: 12,
  });

  // Slide 2: Executive Verdict & KPI Strip
  const s2 = pptx.addSlide();
  addHeader(s2, '01 / EXECUTIVE VERDICT', 'Investment Verdict & Key Conditions');
  s2.addText(thesis.executiveSummary.revisedAnswer, {
    x: 0.5,
    y: 1.3,
    w: 12.3,
    h: 1.6,
    fontSize: 13,
    color: FG,
    fill: { color: CARD },
    margin: 14,
  });
  thesis.executiveSummary.headlineMetricSummary.slice(0, 4).forEach((m, idx) => {
    const x = 0.5 + idx * 3.12;
    s2.addText(`${m.label} [${m.tag}]`, { x, y: 3.1, w: 2.95, h: 0.35, fontSize: 9, color: MUTED, fill: { color: CARD }, margin: 6 });
    s2.addText(m.value, { x, y: 3.45, w: 2.95, h: 0.65, fontSize: 16, bold: true, color: TEAL, fill: { color: CARD }, margin: 6 });
  });
  s2.addText(
    thesis.executiveSummary.recommendations.map((r) => `• ${r}`).join('\n'),
    { x: 0.5, y: 4.35, w: 12.3, h: 2.5, fontSize: 11.5, color: FG, valign: 'top' }
  );

  // Slide 3: Central Thesis & Falsification
  const s3 = pptx.addSlide();
  addHeader(s3, '02 / CENTRAL THESIS', thesis.centralThesis.nonConsensusView.headline);
  s3.addText(thesis.centralThesis.nonConsensusView.explanation, {
    x: 0.5,
    y: 1.3,
    w: 12.3,
    h: 1.5,
    fontSize: 12.5,
    color: FG,
    fill: { color: CARD },
    margin: 12,
  });
  s3.addText('What Would Invalidate This Thesis:', { x: 0.5, y: 3.0, w: 12.3, h: 0.35, fontSize: 13, bold: true, color: ACCENT });
  s3.addText(
    thesis.centralThesis.falsificationConditions.map((f) => `• ${f}`).join('\n'),
    { x: 0.5, y: 3.45, w: 12.3, h: 3.3, fontSize: 11.5, color: FG, valign: 'top' }
  );

  // Slide 4: Bottom-Up Market Sizing
  const s4 = pptx.addSlide();
  addHeader(s4, '03 / MARKET SIZING', `Bottom-Up TAM / SAM / SOM (${thesis.marketSizing.input.baseYear}–${thesis.marketSizing.input.horizonYear})`);
  const msRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Scenario', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'CAGR', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'TAM', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Segment', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'SAM', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'SOM (Net)', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'SAM Share LFL', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
    ],
    ...thesis.marketSizing.scenarios.map((sc) => [
      { text: sc.label, options: { color: FG, fill: { color: CARD } } },
      { text: `${sc.cagrPct}%`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${sc.tamHorizonRetail.toLocaleString()} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${sc.segmentHorizonRetail.toLocaleString()} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${sc.samHorizonRetail.toLocaleString()} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${sc.somBrandNetRevenue.toLocaleString()} ${unit}`, options: { bold: true, color: TEAL, fill: { color: CARD } } },
      { text: `${sc.shareSamLikeForLikePct}%`, options: { bold: true, color: ACCENT, fill: { color: CARD } } },
    ]),
  ];
  s4.addTable(msRows, { x: 0.5, y: 1.4, w: 12.3, fontSize: 11, border: { pt: 0.5, color: '3A3128' } });
  s4.addText(thesis.marketSizing.denominatorAuditWarning, { x: 0.5, y: 4.1, w: 12.3, h: 1.4, fontSize: 11.5, color: MUTED, fill: { color: CARD }, margin: 12 });

  // Slide 5: Distribution & Channel Waterfalls
  const s5 = pptx.addSlide();
  addHeader(s5, '04 / DISTRIBUTION', 'Channel Contribution Waterfalls & Working Capital');
  const chRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Channel', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Pre-Mkt CM', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Reported / Assumed Cost Structure', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Data Owner', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
    ],
    ...thesis.distribution.channelWaterfalls.slice(0, 6).map((c) => [
      { text: c.channel, options: { color: FG, fill: { color: CARD } } },
      { text: `${c.contributionBeforeMarketingPct}%`, options: { bold: true, color: TEAL, fill: { color: CARD } } },
      { text: c.costDetail.slice(0, 110), options: { color: MUTED, fill: { color: CARD } } },
      { text: c.customerDataOwner, options: { color: FG, fill: { color: CARD } } },
    ]),
  ];
  s5.addTable(chRows, { x: 0.5, y: 1.35, w: 12.3, fontSize: 10, border: { pt: 0.5, color: '3A3128' } });
  s5.addText(thesis.distribution.channelConclusion, { x: 0.5, y: 5.5, w: 12.3, h: 1.1, fontSize: 11, color: FG, fill: { color: CARD }, margin: 10 });

  // Slide 6: Unit Economics & Sector Framework
  const s6 = pptx.addSlide();
  addHeader(s6, '05 / UNIT ECONOMICS', `${thesis.sectorFramework.frameworkName} & Waterfall`);
  const ue = thesis.unitEconomics;
  s6.addText(
    `Net ${ue.input.unitName}: ${sym}${ue.input.netOrderValue.toLocaleString()} | Gross Margin: ${ue.input.grossMarginPct}% | Pre-Mkt Contribution: ${ue.contributionMarginPct}% (${sym}${ue.contributionBeforeMarketing.toFixed(0)}) | Paid CAC: ${sym}${ue.input.paidCac.toLocaleString()} | ${ue.input.ordersPerCustomer12m} orders -> ${ue.ltvToPaidCac.toFixed(1)}x LTV:CAC (Break-even ${ue.breakEvenOrdersPaid.toFixed(1)} orders)`,
    { x: 0.5, y: 1.35, w: 12.3, h: 0.9, fontSize: 11.5, bold: true, color: TEAL, fill: { color: CARD }, margin: 10 }
  );
  s6.addText(
    thesis.sectorFramework.gates.map((g) => `• ${g.code} (${g.label}): ${g.revisedGate}`).join('\n'),
    { x: 0.5, y: 2.5, w: 12.3, h: 3.4, fontSize: 11.5, color: FG, valign: 'top' }
  );
  s6.addText(thesis.sectorFramework.caveatNote, { x: 0.5, y: 6.0, w: 12.3, h: 0.8, fontSize: 9.5, color: MUTED });

  // Slide 7: Defensibility & Regulatory
  const s7 = pptx.addSlide();
  addHeader(s7, '06 / DEFENSIBILITY', thesis.defensibility.headline);
  s7.addText(
    thesis.defensibility.moatMatrix
      .slice(0, 8)
      .map((m) => `• ${m.sourceOfAdvantage} [${m.defensibility}]: ${m.copyTimeAndCost} — ${m.comment}`)
      .join('\n'),
    { x: 0.5, y: 1.35, w: 12.3, h: 3.6, fontSize: 10.5, color: FG, valign: 'top' }
  );
  s7.addText(`${thesis.defensibility.regulatoryTitle}\n${thesis.defensibility.regulatoryAnalysis}`, {
    x: 0.5,
    y: 5.1,
    w: 12.3,
    h: 1.7,
    fontSize: 10,
    color: MUTED,
    fill: { color: CARD },
    margin: 10,
  });

  // Slide 8: Company Rankings with Uncertainty Bounds
  const s8 = pptx.addSlide();
  addHeader(s8, '07 / RANKINGS', `Top Scored Universe (${thesis.companies.length} Companies — Uncertainty-Bounded)`);
  const compRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Company', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Status', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Centre', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Min–Max', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Known', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Conf.', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
    ],
    ...thesis.companies.slice(0, 10).map((c) => [
      { text: c.companyName, options: { bold: true, color: FG, fill: { color: CARD } } },
      { text: c.funnelStatus, options: { color: MUTED, fill: { color: CARD } } },
      { text: String(c.centreScore), options: { bold: true, color: TEAL, fill: { color: CARD } } },
      { text: `${c.minScore}–${c.maxScore}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${c.knownWeightPct}%`, options: { color: FG, fill: { color: CARD } } },
      { text: c.evidenceConfidence, options: { color: ACCENT, fill: { color: CARD } } },
    ]),
  ];
  s8.addTable(compRows, { x: 0.5, y: 1.35, w: 12.3, fontSize: 10, border: { pt: 0.5, color: '3A3128' } });

  // Slide 9: Top Diligence Priorities (Memos)
  const s9 = pptx.addSlide();
  addHeader(s9, '08 / INVESTMENT MEMOS', 'Diligence Priority Candidates & Walk-Away Gates');
  thesis.investmentMemos.slice(0, 2).forEach((memo, idx) => {
    const x = 0.5 + idx * 6.25;
    s9.addText(`${memo.companyName} — ${memo.verdictBadge}`, {
      x,
      y: 1.35,
      w: 6.0,
      h: 0.45,
      fontSize: 13,
      bold: true,
      color: ACCENT,
    });
    s9.addText(
      [
        ...memo.lines.slice(0, 6).map((l) => `• [${l.tag}] ${l.item}: ${l.content.slice(0, 105)}`),
        '',
        `Conditions: ${memo.investmentConditions.slice(0, 2).join('; ')}`,
      ].join('\n'),
      { x, y: 1.85, w: 6.0, h: 4.9, fontSize: 9.8, color: FG, fill: { color: CARD }, margin: 10, valign: 'top' }
    );
  });

  // Slide 10: Bottom-Up Scaling Model
  const s10 = pptx.addSlide();
  addHeader(s10, '09 / SCALING PATH', `${thesis.scalingModel.horizonYears}-Year Bottom-Up Operating Trajectory`);
  const scRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Scenario', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: `Yr ${thesis.scalingModel.horizonYears} Net Rev`, options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Online', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'QC / Partner', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Offline / Ent', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'EBITDA', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Peak Cash Need', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
    ],
    ...thesis.scalingModel.scenarios.map((s) => [
      { text: s.label, options: { bold: true, color: FG, fill: { color: CARD } } },
      { text: `${sym}${s.yearlyRevenue[s.yearlyRevenue.length - 1]} ${unit}`, options: { bold: true, color: TEAL, fill: { color: CARD } } },
      { text: `${sym}${s.yearEndOnlineRevenue} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${s.yearEndQuickCommerceOrPartnerRevenue} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${s.yearEndOfflineOrEnterpriseRevenue} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${s.ebitda} ${unit} (${s.ebitdaMarginPct}%)`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${s.peakCumulativeCashNeed} ${unit}`, options: { color: ACCENT, fill: { color: CARD } } },
    ]),
  ];
  s10.addTable(scRows, { x: 0.5, y: 1.4, w: 12.3, fontSize: 10.5, border: { pt: 0.5, color: '3A3128' } });
  s10.addText(
    thesis.scalingModel.whatMustBeTrue.map((w) => `• ${w.dimension}: ${w.requirement}`).join('\n'),
    { x: 0.5, y: 3.7, w: 12.3, h: 3.0, fontSize: 10.5, color: FG, fill: { color: CARD }, margin: 12, valign: 'top' }
  );

  // Slide 11: 6-Outcome Venture Returns
  const s11 = pptx.addSlide();
  addHeader(s11, '10 / VENTURE RETURNS', `Six-Outcome Return Model (${thesis.ventureReturns.expectedMoic.toFixed(2)}x Expected MOIC)`);
  const vrRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Outcome', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Prob', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Exit Rev', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Mult', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Exit Own', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Proceeds', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'MOIC', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
      { text: 'Scen. IRR', options: { bold: true, color: FG, fill: { color: '2A241E' } } },
    ],
    ...thesis.ventureReturns.outcomes.map((o) => [
      { text: o.outcome, options: { color: FG, fill: { color: CARD } } },
      { text: `${o.probabilityPct}%`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${o.exitRevenue} ${unit}`, options: { color: FG, fill: { color: CARD } } },
      { text: `${o.evMultiple}x`, options: { color: FG, fill: { color: CARD } } },
      { text: `${o.ownershipAtExitPct}%`, options: { color: FG, fill: { color: CARD } } },
      { text: `${sym}${o.proceeds} ${unit}`, options: { color: TEAL, fill: { color: CARD } } },
      { text: `${o.moic.toFixed(2)}x`, options: { bold: true, color: ACCENT, fill: { color: CARD } } },
      { text: o.scenarioIrrPct !== null ? `${o.scenarioIrrPct}%` : 'n/a', options: { color: MUTED, fill: { color: CARD } } },
    ]),
  ];
  s11.addTable(vrRows, { x: 0.5, y: 1.35, w: 12.3, fontSize: 10, border: { pt: 0.5, color: '3A3128' } });
  s11.addText(
    `Entry Price Sensitivity: ${thesis.ventureReturns.entryPriceSensitivity.map((e) => `${sym}${e.entryPostMoney} ${unit} → ${e.expectedMoic.toFixed(2)}x`).join('   |   ')}\n${thesis.ventureReturns.irrMethodologyNote}`,
    { x: 0.5, y: 5.25, w: 12.3, h: 1.4, fontSize: 10, color: MUTED, fill: { color: CARD }, margin: 10 }
  );

  // Slide 12: Red-Team & 4-Week Primary Research Plan
  const s12 = pptx.addSlide();
  addHeader(s12, '11 / DILIGENCE & RED-TEAM', 'Conviction Downgrades & 4-Week Primary Research Plan');
  s12.addText(
    'Conviction Downgrades:\n' +
      thesis.redTeamReview.convictionDowngrades.map((d) => `• ${d}`).join('\n'),
    { x: 0.5, y: 1.35, w: 5.9, h: 5.3, fontSize: 10.5, color: FG, fill: { color: CARD }, margin: 12, valign: 'top' }
  );
  s12.addText(
    '4-Week Primary Diligence Toolkit:\n' +
      thesis.primaryResearchPlan.fourWeekToolkit
        .map((w) => `• ${w.week} (${w.workstream}): ${w.deliverable} [Gate: ${w.exitGate}]`)
        .join('\n\n'),
    { x: 6.65, y: 1.35, w: 6.15, h: 5.3, fontSize: 10.2, color: FG, fill: { color: CARD }, margin: 12, valign: 'top' }
  );

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}

/* -------------------------------------------------------------------------- */
/* 4. Real Binary Multi-Tab XLSX Export (exceljs with LIVE EXCEL FORMULAS!)   */
/* -------------------------------------------------------------------------- */

export async function exportThesisToXlsx(thesis: ThesisDocument): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ThesisRadar V3';
  wb.created = new Date();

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
    { field: 'Title', value: thesis.title },
    { field: 'Provenance', value: thesis.provenance },
    { field: 'Version', value: thesis.version },
    { field: 'Prepared Date', value: thesis.preparedDate },
    { field: 'Industry / Geography', value: `${thesis.industry} (${thesis.geography})` },
    { field: 'Conviction Level', value: thesis.executiveSummary.convictionLevel },
    { field: 'Executive Verdict', value: thesis.executiveSummary.revisedAnswer },
    { field: 'Disclaimer', value: thesis.provenanceDisclaimer },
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
  const years = Math.max(1, ms.input.horizonYear - ms.input.baseYear);
  const [scC, scB, scA] = ms.scenarios;
  wsMs.addRow({ metric: `Base Market Retail Value (${ms.input.baseYear}, ${sym} ${unit})`, cons: ms.input.baseMarketRetailValue, base: ms.input.baseMarketRetailValue, agg: ms.input.baseMarketRetailValue }); // Row 2
  wsMs.addRow({ metric: 'Market Growth CAGR (decimal)', cons: scC.cagrPct / 100, base: scB.cagrPct / 100, agg: scA.cagrPct / 100 }); // Row 3
  wsMs.addRow({
    metric: `${ms.input.horizonYear} TAM Retail (${sym} ${unit})`,
    cons: { formula: `ROUND(B2*(1+B3)^${years},0)`, result: scC.tamHorizonRetail },
    base: { formula: `ROUND(C2*(1+C3)^${years},0)`, result: scB.tamHorizonRetail },
    agg: { formula: `ROUND(D2*(1+D3)^${years},0)`, result: scA.tamHorizonRetail },
  }); // Row 4
  wsMs.addRow({ metric: `${ms.input.segmentName} Share (${ms.input.horizonYear})`, cons: scC.segmentShareEndPct / 100, base: scB.segmentShareEndPct / 100, agg: scA.segmentShareEndPct / 100 }); // Row 5
  wsMs.addRow({
    metric: `${ms.input.segmentName} Retail (${sym} ${unit})`,
    cons: { formula: 'ROUND(B4*B5,0)', result: scC.segmentHorizonRetail },
    base: { formula: 'ROUND(C4*C5,0)', result: scB.segmentHorizonRetail },
    agg: { formula: 'ROUND(D4*D5,0)', result: scA.segmentHorizonRetail },
  }); // Row 6
  wsMs.addRow({ metric: 'Addressable Households %', cons: scC.addressableHouseholdsPct / 100, base: scB.addressableHouseholdsPct / 100, agg: scA.addressableHouseholdsPct / 100 }); // Row 7
  wsMs.addRow({ metric: 'Accessible Channels %', cons: scC.accessibleChannelsPct / 100, base: scB.accessibleChannelsPct / 100, agg: scA.accessibleChannelsPct / 100 }); // Row 8
  wsMs.addRow({
    metric: `Addressable SAM (${ms.input.horizonYear}, ${sym} ${unit})`,
    cons: { formula: 'ROUND(B6*B7*B8,0)', result: scC.samHorizonRetail },
    base: { formula: 'ROUND(C6*C7*C8,0)', result: scB.samHorizonRetail },
    agg: { formula: 'ROUND(D6*D7*D8,0)', result: scA.samHorizonRetail },
  }); // Row 9
  wsMs.addRow({ metric: 'Leader Share of SAM (SOM %)', cons: scC.leaderSomSharePct / 100, base: scB.leaderSomSharePct / 100, agg: scA.leaderSomSharePct / 100 }); // Row 10
  wsMs.addRow({ metric: 'Brand Net Realisation of Retail %', cons: scC.brandNetRealisationPct / 100, base: scB.brandNetRealisationPct / 100, agg: scA.brandNetRealisationPct / 100 }); // Row 11
  wsMs.addRow({
    metric: `Leader SOM Brand Net Revenue (${sym} ${unit})`,
    cons: { formula: 'ROUND(B9*B10*B11,0)', result: scC.somBrandNetRevenue },
    base: { formula: 'ROUND(C9*C10*C11,0)', result: scB.somBrandNetRevenue },
    agg: { formula: 'ROUND(D9*D10*D11,0)', result: scA.somBrandNetRevenue },
  }); // Row 12
  wsMs.addRow({ metric: `Target Brand Net Revenue (${sym} ${unit})`, cons: ms.input.targetBrandNetRevenue, base: ms.input.targetBrandNetRevenue, agg: ms.input.targetBrandNetRevenue }); // Row 13
  wsMs.addRow({
    metric: 'Share of Addressable SAM Required (Like-for-Like)',
    cons: { formula: 'ROUND((B13/B11)/B9,3)', result: scC.shareSamLikeForLikePct / 100 },
    base: { formula: 'ROUND((C13/C11)/C9,3)', result: scB.shareSamLikeForLikePct / 100 },
    agg: { formula: 'ROUND((D13/D11)/D9,3)', result: scA.shareSamLikeForLikePct / 100 },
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
  wsUe.addRow({ line: `Net ${ue.input.unitName} Value (${sym})`, val: ue.input.netOrderValue, note: 'After discounts & tax (counted once)' }); // Row 2
  wsUe.addRow({ line: 'Gross Margin % (decimal)', val: ue.input.grossMarginPct / 100, note: 'Illustrative calibration' }); // Row 3
  wsUe.addRow({ line: `Landed COGS (${sym})`, val: { formula: 'ROUND(B2*(1-B3),2)', result: ue.cogsAmount }, note: 'Net value x (1 - GM)' }); // Row 4
  wsUe.addRow({ line: 'Payment + Fulfilment + Returns + Platform %', val: (ue.input.paymentFeePct + ue.input.fulfilmentPct + ue.input.returnsRtoPct + ue.input.platformFeePct) / 100, note: 'Variable non-COGS %' }); // Row 5
  wsUe.addRow({ line: `Contribution Before Marketing (${sym})`, val: { formula: 'ROUND(B2-B4-(B2*B5),2)', result: ue.contributionBeforeMarketing }, note: 'Zero double-counting' }); // Row 6
  wsUe.addRow({ line: 'Contribution Margin %', val: { formula: 'ROUND(B6/B2,4)', result: ue.contributionMarginPct / 100 }, note: 'Contribution / Net order value' }); // Row 7
  wsUe.addRow({ line: `Paid CAC (${sym})`, val: ue.input.paidCac, note: 'Counted once below contribution' }); // Row 8
  wsUe.addRow({ line: 'Orders per Customer (12m)', val: ue.input.ordersPerCustomer12m, note: 'Repeat purchase cadence' }); // Row 9
  wsUe.addRow({ line: `12m Contribution LTV (${sym})`, val: { formula: 'ROUND(B6*B9,2)', result: ue.ltv12m }, note: 'Contribution x 12m orders' }); // Row 10
  wsUe.addRow({ line: 'LTV:CAC Ratio (Paid CAC)', val: { formula: 'ROUND(B10/B8,2)', result: ue.ltvToPaidCac }, note: 'Target >= 3.0x' }); // Row 11
  wsUe.addRow({ line: 'Break-Even Orders (Paid CAC)', val: { formula: 'ROUND(B8/B6,2)', result: ue.breakEvenOrdersPaid }, note: 'Paid CAC / Contribution per order' }); // Row 12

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
  for (let i = 0; i < thesis.scalingModel.horizonYears; i++) {
    wsScale.addRow({
      year: `Year ${i + 1}`,
      cons: sC.yearlyRevenue[i] ?? 0,
      base: sB.yearlyRevenue[i] ?? 0,
      agg: sA.yearlyRevenue[i] ?? 0,
    });
  }
  const sumEnd = 1 + thesis.scalingModel.horizonYears;
  wsScale.addRow({
    year: 'Cumulative',
    cons: { formula: `SUM(B2:B${sumEnd})`, result: sC.yearlyRevenue.reduce((a, b) => a + b, 0) },
    base: { formula: `SUM(C2:C${sumEnd})`, result: sB.yearlyRevenue.reduce((a, b) => a + b, 0) },
    agg: { formula: `SUM(D2:D${sumEnd})`, result: sA.yearlyRevenue.reduce((a, b) => a + b, 0) },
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
  vr.outcomes.forEach((o, idx) => {
    const r = idx + 2;
    wsVr.addRow({
      outcome: o.outcome,
      prob: o.probabilityPct / 100,
      rev: o.exitRevenue,
      mult: o.evMultiple,
      ev: { formula: `ROUND(C${r}*D${r},2)`, result: o.enterpriseValue },
      debt: o.netDebt,
      eq: { formula: `MAX(0,E${r}-F${r})`, result: o.equityValue },
      own: o.ownershipAtExitPct / 100,
      proc: { formula: `ROUND(MAX(G${r}*H${r},${o.liquidationPrefRecoveryFraction ? vr.input.checkSize * o.liquidationPrefRecoveryFraction : 0}),2)`, result: o.proceeds },
      moic: { formula: `ROUND(I${r}/${vr.input.checkSize},2)`, result: o.moic },
      wmoic: { formula: `ROUND(B${r}*J${r},4)`, result: Number(((o.probabilityPct / 100) * o.moic).toFixed(4)) },
      yrs: o.yearsToExit,
    });
  });
  const totalRow = vr.outcomes.length + 2;
  wsVr.addRow({
    outcome: 'TOTAL / PROBABILITY-WEIGHTED',
    prob: { formula: `SUM(B2:B${totalRow - 1})`, result: vr.probabilitySumPct / 100 },
    proc: { formula: `SUMPRODUCT(B2:B${totalRow - 1},I2:I${totalRow - 1})`, result: vr.expectedProceeds },
    wmoic: { formula: `ROUND(SUM(K2:K${totalRow - 1}),2)`, result: vr.expectedMoic },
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
  const wMap = Object.fromEntries(thesis.rubric.criteria.map((c) => [c.key, c.weightPct]));
  thesis.companies.forEach((c, idx) => {
    const r = idx + 2;
    const numOrU = (v: number | 'U') => (v === 'U' ? 'U' : v);
    wsComp.addRow({
      name: c.companyName,
      status: c.funnelStatus,
      RQ: numOrU(c.scores.RQ),
      MO: numOrU(c.scores.MO),
      UE: numOrU(c.scores.UE),
      CA: numOrU(c.scores.CA),
      FM: numOrU(c.scores.FM),
      DA: numOrU(c.scores.DA),
      VF: numOrU(c.scores.VF),
      centre: {
        formula: `IFERROR(ROUND(((IF(ISNUMBER(C${r}),C${r}*${wMap.RQ},0)+IF(ISNUMBER(D${r}),D${r}*${wMap.MO},0)+IF(ISNUMBER(E${r}),E${r}*${wMap.UE},0)+IF(ISNUMBER(F${r}),F${r}*${wMap.CA},0)+IF(ISNUMBER(G${r}),G${r}*${wMap.FM},0)+IF(ISNUMBER(H${r}),H${r}*${wMap.DA},0)+IF(ISNUMBER(I${r}),I${r}*${wMap.VF},0))/(IF(ISNUMBER(C${r}),${wMap.RQ},0)+IF(ISNUMBER(D${r}),${wMap.MO},0)+IF(ISNUMBER(E${r}),${wMap.UE},0)+IF(ISNUMBER(F${r}),${wMap.CA},0)+IF(ISNUMBER(G${r}),${wMap.FM},0)+IF(ISNUMBER(H${r}),${wMap.DA},0)+IF(ISNUMBER(I${r}),${wMap.VF},0)))*20,0),50)`,
        result: c.centreScore,
      },
      min: {
        formula: `ROUND(((IF(ISNUMBER(C${r}),C${r},1)*${wMap.RQ}+IF(ISNUMBER(D${r}),D${r},1)*${wMap.MO}+IF(ISNUMBER(E${r}),E${r},1)*${wMap.UE}+IF(ISNUMBER(F${r}),F${r},1)*${wMap.CA}+IF(ISNUMBER(G${r}),G${r},1)*${wMap.FM}+IF(ISNUMBER(H${r}),H${r},1)*${wMap.DA}+IF(ISNUMBER(I${r}),I${r},1)*${wMap.VF})/100)*20,0)`,
        result: c.minScore,
      },
      max: {
        formula: `ROUND(((IF(ISNUMBER(C${r}),C${r},5)*${wMap.RQ}+IF(ISNUMBER(D${r}),D${r},5)*${wMap.MO}+IF(ISNUMBER(E${r}),E${r},5)*${wMap.UE}+IF(ISNUMBER(F${r}),F${r},5)*${wMap.CA}+IF(ISNUMBER(G${r}),G${r},5)*${wMap.FM}+IF(ISNUMBER(H${r}),H${r},5)*${wMap.DA}+IF(ISNUMBER(I${r}),I${r},5)*${wMap.VF})/100)*20,0)`,
        result: c.maxScore,
      },
      known: c.knownWeightPct,
      conf: c.evidenceConfidence,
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
    wsEv.addRow(e);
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
