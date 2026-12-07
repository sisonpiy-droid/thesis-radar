// Module 5 — IC Pack & Exports
// Dedicated Investment Committee material studio:
//   A. 1-Page Investment Pre-Read PDF (pdf-lib)
//   B. 10-Slide IC Presentation PPTX (pptxgenjs)
//   C. Formula-Driven Financial Excel Workbook XLSX (exceljs)
// Assembles from persisted Thesis + Commercial Signal Radar + Deal Intelligence + IC Financial Modelling
// OR standalone manual authoring, with full version history & export audit trail.

import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { getToysReferenceCase } from '@/lib/radar/toysReferenceCase';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import { getCommercialSignalProfile, computeCommercialSignalSummary } from './commercialSignals';
import { getDealRoom } from './dealIntelligence';
import {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  computeIcFinancialModel,
  generateFinancialModelXlsxBuffer,
  getFinancialModel,
  type IcFinancialModelRecord,
} from './financialModelling';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const IC_PACK_RECORD_TYPE = 'ic_pack';

export type IcPackExportFormat = 'preread-pdf' | 'deck-pptx' | 'model-xlsx';

export interface IcPackExportHistoryEntry {
  id: string;
  format: IcPackExportFormat;
  fileName: string;
  packVersion: number;
  exportedBy: string;
  exportedAt: string;
}

export interface IcPackSections {
  companyOverview: string;
  marketOpportunity: string;
  investmentThesis: string;
  competition: string;
  businessModel: string;
  tractionAndUnitEconomics: string;
  commercialSignals: string;
  mandateFit: string;
  risks: string;
  diligenceQuestions: string[];
  recommendation: string;
  suggestedNextStep: string;
}

export interface IcPackRecord {
  id: string;
  title: string;
  companyId?: string;
  companyName: string;
  sector: string;
  linkedThesisId?: string;
  linkedThesisTitle?: string;
  linkedDealId?: string;
  linkedModelId?: string;
  sections: IcPackSections;
  exportHistory: IcPackExportHistoryEntry[];
  version: number;
  createdBy: string;
  createdByName: string;
  lastEditedBy?: string;
  lastEditedByName?: string;
  createdAt: string;
  updatedAt: string;
}

function asciiClean(text: string): string {
  return String(text || '')
    .replace(/₹/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function listIcPacks(principal: RequestPrincipal): Promise<IcPackRecord[]> {
  const rows = await listDomainRecords<IcPackRecord>(principal, IC_PACK_RECORD_TYPE);
  return rows
    .map((r) => ({ ...r.payload, version: r.version, updatedAt: r.updatedAt }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getIcPack(
  principal: RequestPrincipal,
  packId: string
): Promise<IcPackRecord | null> {
  const row = await getDomainRecord<IcPackRecord>(principal, IC_PACK_RECORD_TYPE, packId);
  if (!row) return null;
  return { ...row.payload, version: row.version, updatedAt: row.updatedAt };
}

export async function createOrSaveIcPack(
  principal: RequestPrincipal,
  input: {
    id?: string;
    title?: string;
    companyId?: string;
    companyName?: string;
    sector?: string;
    linkedThesisId?: string;
    linkedDealId?: string;
    linkedModelId?: string;
    sections?: Partial<IcPackSections>;
    expectedVersion?: number;
  }
): Promise<IcPackRecord> {
  const existing = input.id ? await getIcPack(principal, input.id) : null;

  // Hydrate live persisted context from linked modules (zero fabricated filler!)
  let thesisDoc: ThesisDocument | null = null;
  const thesisId = input.linkedThesisId ?? existing?.linkedThesisId;
  if (thesisId) {
    if (thesisId === 'ref_indian_kids_toys_2026_12_02') {
      thesisDoc = getToysReferenceCase();
    } else {
      const thRow = await getDomainRecord<ThesisDocument>(principal, 'thesis_document', thesisId);
      thesisDoc = thRow?.payload ?? null;
    }
  }

  const dealId = input.linkedDealId ?? existing?.linkedDealId;
  const dealRoom = dealId ? await getDealRoom(principal, dealId) : null;

  const modelId = input.linkedModelId ?? existing?.linkedModelId;
  const finModel = modelId ? await getFinancialModel(principal, modelId) : null;

  const resolvedCompanyName =
    input.companyName?.trim() ||
    dealRoom?.companyName ||
    finModel?.companyName ||
    existing?.companyName ||
    (thesisDoc ? `${thesisDoc.industry} — Sector Pack` : 'Standalone IC Pack');

  let companyId = input.companyId ?? dealRoom?.companyId ?? finModel?.companyId ?? existing?.companyId;
  if (!companyId && input.companyName?.trim()) {
    const canonical = await resolveOrCreateCanonicalCompany(principal, {
      companyName: input.companyName.trim(),
      sector: input.sector || thesisDoc?.industry || 'Indian Consumer Brands',
      historySummary: `Linked to IC Pack: ${input.title || resolvedCompanyName}.`,
    });
    companyId = canonical?.id;
  }

  const commProfile = companyId ? await getCommercialSignalProfile(principal, companyId) : null;
  const commSummary = commProfile ? computeCommercialSignalSummary(commProfile) : null;

  const autoSections: IcPackSections = {
    companyOverview:
      dealRoom
        ? `${dealRoom.companyName} (${dealRoom.sector} · ${dealRoom.geography} · Stage: ${dealRoom.stage}). ${dealRoom.partnerPreRead.executiveTakeaway}`
        : `${resolvedCompanyName} — ${input.sector || thesisDoc?.industry || 'Consumer Sector'} investment evaluation.`,
    marketOpportunity:
      thesisDoc
        ? `${thesisDoc.industry} (${thesisDoc.geography}): ${thesisDoc.executiveSummary?.revisedAnswer || thesisDoc.subtitle}`
        : 'Attach an Investment Thesis from Thesis Tracker or enter verified market sizing here.',
    investmentThesis:
      thesisDoc?.v5ResearchDepth?.thirtySecondBrief?.oneSentenceHypothesis ||
      thesisDoc?.executiveSummary?.revisedAnswer ||
      'State the core structural investment hypothesis and why right now.',
    competition:
      thesisDoc
        ? `${thesisDoc.companies.length} peer companies mapped in ${thesisDoc.industry}. Top comparators: ${thesisDoc.companies
            .slice(0, 4)
            .map((c) => c.companyName)
            .join(', ')}.`
        : 'Summarise incumbent landscape, structural differentiation, and moat durability.',
    businessModel:
      dealRoom && dealRoom.extractedMetrics.length > 0
        ? dealRoom.extractedMetrics
            .slice(0, 6)
            .map((m) => `${m.label}: ${m.formattedValue} [${m.citation.documentName} ${m.citation.location}]`)
            .join(' · ')
        : 'Document revenue model, channel split (D2C / Amazon / Q-commerce), pricing architecture & unit economics.',
    tractionAndUnitEconomics:
      finModel
        ? `Base Case Model (${finModel.title}): Entry ₹${finModel.inputs.preMoneyValuationCr} cr pre-money, ₹${finModel.inputs.investmentAmountCr} cr cheque (${finModel.computed.activeScenario.entryOwnershipPct}% entry / ${finModel.computed.activeScenario.dilutedOwnershipPct}% diluted), Exit ₹${finModel.computed.activeScenario.exitValuationCr} cr -> ${finModel.computed.activeScenario.moic}x MOIC / ${finModel.computed.activeScenario.irrPct}% IRR.`
        : dealRoom && dealRoom.extractedMetrics.length > 0
          ? `${dealRoom.extractedMetrics.length} metrics cited across ${dealRoom.documents.length} uploaded document(s). ${dealRoom.contradictions.length} contradiction(s) flagged.`
          : 'Connect Deal Intelligence or IC Financial Modelling to import cited traction and return scenarios.',
    commercialSignals:
      commProfile && commSummary
        ? `${commSummary.observedChannelsCount}/${11} India commercial channels observed (${commSummary.marketplacesObserved} marketplace, ${commSummary.qcommObserved} Q-comm, ${commSummary.regulatoryObserved} regulatory; ${commSummary.manualVerifiedCount} analyst-verified). Latest: ${
            commProfile.observations[0]?.summary ?? 'None recorded'
          }`
        : 'No Commercial Signal Radar scan linked yet. Open Commercial Signal Radar to log marketplace, Q-comm & regulatory checks.',
    mandateFit:
      dealRoom
        ? dealRoom.mandateEvaluation.map((g) => `${g.gate}: ${g.status.toUpperCase()} (${g.observed})`).join(' · ')
        : 'Evaluate against configured Sauce.vc criteria (₹4–5 cr cheque, <₹100 cr valuation cap, >50% GM, <=12m payback, ₹500 cr revenue bar).',
    risks:
      [
        ...(dealRoom?.contradictions.map((c) => `Contradiction: ${c.summary}`) ?? []),
        ...(thesisDoc?.v4Assassination?.fatalFlaws?.slice(0, 3) ?? []),
      ].join(' | ') || 'Document primary thesis kill-risks, distribution concentration, and cohort verification gaps.',
    diligenceQuestions:
      dealRoom && dealRoom.diligenceQuestions.length > 0
        ? dealRoom.diligenceQuestions.slice(0, 6).map((q) => q.question)
        : [
            'Verify net gross margin excluding promotional discounting and Q-commerce ad spend.',
            'Audit 6-month and 12-month organic customer repeat cohorts from raw order data.',
            'Confirm statutory compliance (BIS / FSSAI / IP India trademark status) and cap table.',
          ],
    recommendation:
      dealRoom?.partnerPreRead.suggestedNextStep ||
      (finModel?.computed.activeScenario.clearsTargetMoic ? 'Advance to Partner Meeting' : 'Targeted Diligence First'),
    suggestedNextStep:
      dealRoom?.partnerPreRead.suggestedNextStep ||
      'Close open primary diligence items and review live financial model in Monday IC.',
  };

  const now = new Date().toISOString();
  const packId = existing?.id ?? input.id ?? `icp_${crypto.randomBytes(5).toString('hex')}`;

  const record: IcPackRecord = {
    id: packId,
    title:
      input.title?.trim() ||
      existing?.title ||
      `${resolvedCompanyName} — IC Investment Pack`,
    companyId,
    companyName: resolvedCompanyName,
    sector: input.sector?.trim() || thesisDoc?.industry || dealRoom?.sector || existing?.sector || 'Indian Consumer Brands',
    linkedThesisId: thesisId,
    linkedThesisTitle: thesisDoc?.title ?? existing?.linkedThesisTitle,
    linkedDealId: dealId,
    linkedModelId: modelId,
    sections: {
      ...autoSections,
      ...(existing?.sections ?? {}),
      ...(input.sections ?? {}),
    },
    exportHistory: existing?.exportHistory ?? [],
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
    IC_PACK_RECORD_TYPE,
    packId,
    record,
    undefined,
    typeof input.expectedVersion === 'number' ? { expectedVersion: input.expectedVersion } : undefined
  );

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: existing ? 'ic_pack.updated' : 'ic_pack.created',
    resourceType: IC_PACK_RECORD_TYPE,
    resourceId: packId,
    details: { title: record.title, companyName: record.companyName, version: saved.version },
  });

  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}

function wrapText(text: string, maxChars: number): string[] {
  const words = asciiClean(text).split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) lines.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur.trim());
  return lines;
}

/** A. 1-Page Investment Pre-Read PDF (pdf-lib) */
export async function generateIcPreReadPdfBuffer(pack: IcPackRecord): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

  // Header band
  page.drawRectangle({ x: 0, y: 780, width: 595.28, height: 62, color: rgb(0.067, 0.075, 0.094) });
  page.drawText('THESISRADAR | INVESTMENT COMMITTEE PRE-READ', {
    x: 36,
    y: 818,
    size: 8.5,
    font: fontBold,
    color: rgb(0.62, 0.68, 0.78),
  });
  page.drawText(asciiClean(`${pack.companyName} — ${pack.sector}`).slice(0, 72), {
    x: 36,
    y: 796,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`v${pack.version} | ${pack.updatedAt.slice(0, 10)} | Next Step: ${asciiClean(pack.sections.suggestedNextStep)}`, {
    x: 36,
    y: 785,
    size: 7.5,
    font: fontReg,
    color: rgb(0.78, 0.82, 0.88),
  });

  const blocks: Array<[string, string]> = [
    ['1. COMPANY OVERVIEW', pack.sections.companyOverview],
    ['2. MARKET OPPORTUNITY', pack.sections.marketOpportunity],
    ['3. INVESTMENT THESIS', pack.sections.investmentThesis],
    ['4. TRACTION & UNIT ECONOMICS', pack.sections.tractionAndUnitEconomics],
    ['5. COMMERCIAL SIGNALS', pack.sections.commercialSignals],
    ['6. MANDATE FIT', pack.sections.mandateFit],
    ['7. KEY RISKS & CONTRADICTIONS', pack.sections.risks],
    ['8. TOP DILIGENCE QUESTIONS', pack.sections.diligenceQuestions.slice(0, 4).map((q, i) => `${i + 1}) ${q}`).join('  ')],
    ['9. RECOMMENDATION & SUGGESTED NEXT STEP', `${pack.sections.recommendation} — ${pack.sections.suggestedNextStep}`],
  ];

  let y = 762;
  for (const [heading, body] of blocks) {
    if (y < 60) break;
    page.drawText(heading, { x: 36, y, size: 8.5, font: fontBold, color: rgb(0.06, 0.46, 0.43) });
    y -= 12;
    const lines = wrapText(body, 96).slice(0, 4);
    for (const ln of lines) {
      if (y < 42) break;
      page.drawText(ln, { x: 36, y, size: 8.5, font: fontReg, color: rgb(0.15, 0.16, 0.18) });
      y -= 11;
    }
    y -= 6;
  }

  page.drawText('Generated from persisted ThesisRadar workspace data — verify all company-reported figures prior to IC commitment.', {
    x: 36,
    y: 22,
    size: 7,
    font: fontReg,
    color: rgb(0.45, 0.45, 0.48),
  });

  return Buffer.from(await pdf.save());
}

/** B. 10-Slide Investment Committee Presentation PPTX (pptxgenjs) */
export async function generateIcDeckPptxBuffer(pack: IcPackRecord): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = pack.lastEditedByName || pack.createdByName || 'ThesisRadar';
  pptx.title = pack.title;

  const slidesSpec: Array<{ num: string; title: string; body: string; footer: string }> = [
    { num: '01', title: 'Opportunity', body: `${pack.companyName} (${pack.sector})\n\n${pack.sections.investmentThesis}\n\nNext Step: ${pack.sections.suggestedNextStep}`, footer: 'ThesisRadar IC Pack · Slide 1/10' },
    { num: '02', title: 'Company', body: pack.sections.companyOverview, footer: 'Company Profile & Stage' },
    { num: '03', title: 'Market', body: pack.sections.marketOpportunity, footer: 'Sector Opportunity & Sizing' },
    { num: '04', title: 'Competition', body: pack.sections.competition, footer: 'Competitive Landscape & Moat' },
    { num: '05', title: 'Business Model', body: pack.sections.businessModel, footer: 'Revenue Architecture & Economics' },
    { num: '06', title: 'Traction & Unit Economics', body: pack.sections.tractionAndUnitEconomics, footer: 'Cited Metrics & Financial Model' },
    { num: '07', title: 'Commercial Signals', body: pack.sections.commercialSignals, footer: 'Commercial Signal Radar Observations' },
    { num: '08', title: 'Mandate Fit', body: pack.sections.mandateFit, footer: 'Configured Fund Mandate Alignment' },
    { num: '09', title: 'Risks & Open Diligence', body: `Key Risks:\n${pack.sections.risks}\n\nDiligence Questions:\n${pack.sections.diligenceQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`, footer: 'Devil’s Advocate & Diligence Queue' },
    { num: '10', title: 'Recommendation', body: `Decision Posture: ${pack.sections.recommendation}\n\nSuggested Next Step:\n${pack.sections.suggestedNextStep}`, footer: `Pack v${pack.version} · ${pack.updatedAt.slice(0, 10)}` },
  ];

  for (const s of slidesSpec) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FAF9F6' };
    slide.addShape('rect', { x: 0, y: 0, w: 10, h: 0.72, fill: { color: '111318' } });
    slide.addText(`${s.num}  |  ${s.title.toUpperCase()}`, {
      x: 0.5,
      y: 0.16,
      w: 7.5,
      h: 0.4,
      fontSize: 16,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Helvetica',
    });
    slide.addText(asciiClean(pack.companyName).slice(0, 32), {
      x: 7.6,
      y: 0.2,
      w: 2.0,
      h: 0.32,
      fontSize: 10,
      color: 'A1A1AA',
      align: 'right',
      fontFace: 'Helvetica',
    });
    slide.addText(asciiClean(s.body), {
      x: 0.55,
      y: 1.05,
      w: 8.9,
      h: 3.9,
      fontSize: 13,
      color: '18181B',
      valign: 'top',
      fontFace: 'Helvetica',
      lineSpacingMultiple: 1.25,
    });
    slide.addText(asciiClean(s.footer), {
      x: 0.55,
      y: 5.2,
      w: 8.9,
      h: 0.3,
      fontSize: 8.5,
      color: '71717A',
      fontFace: 'Helvetica',
    });
  }

  const buf = (await pptx.write({ outputType: 'nodebuffer' })) as Buffer;
  return Buffer.from(buf);
}

/** C. Export IC Pack artifact + persist Export History record in PostgreSQL */
export async function exportIcPackArtifact(
  principal: RequestPrincipal,
  packId: string,
  format: IcPackExportFormat
): Promise<{ buffer: Buffer; contentType: string; fileName: string; pack: IcPackRecord }> {
  const pack = await getIcPack(principal, packId);
  if (!pack) throw new Error('IC Pack not found.');

  const safeSlug = pack.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'ic-pack';
  let buffer: Buffer;
  let contentType: string;
  let fileName: string;

  if (format === 'preread-pdf') {
    buffer = await generateIcPreReadPdfBuffer(pack);
    contentType = 'application/pdf';
    fileName = `${safeSlug}-ic-preread-v${pack.version}.pdf`;
  } else if (format === 'deck-pptx') {
    buffer = await generateIcDeckPptxBuffer(pack);
    contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    fileName = `${safeSlug}-ic-deck-10slides-v${pack.version}.pptx`;
  } else {
    let model: IcFinancialModelRecord | null = pack.linkedModelId
      ? await getFinancialModel(principal, pack.linkedModelId)
      : null;
    if (!model) {
      const now = new Date().toISOString();
      model = {
        id: `fin_inline_${pack.id}`,
        title: `${pack.companyName} — Financial Workbook`,
        standalone: !pack.companyId,
        companyId: pack.companyId,
        companyName: pack.companyName,
        activeCase: 'Base',
        inputs: DEFAULT_FINANCIAL_MODEL_INPUTS,
        provenance: [
          {
            field: 'All inputs',
            tag: 'user_assumption',
            originNote: 'Baseline IC model template (attach a saved Financial Model in Module 4 to override).',
          },
        ],
        computed: computeIcFinancialModel(DEFAULT_FINANCIAL_MODEL_INPUTS, 'Base'),
        version: pack.version,
        createdBy: principal.userId,
        createdByName: principal.displayName,
        createdAt: now,
        updatedAt: now,
      };
    }
    buffer = await generateFinancialModelXlsxBuffer(model);
    contentType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    fileName = `${safeSlug}-financial-model-v${pack.version}.xlsx`;
  }

  const now = new Date().toISOString();
  const entry: IcPackExportHistoryEntry = {
    id: `exp_${crypto.randomBytes(4).toString('hex')}`,
    format,
    fileName,
    packVersion: pack.version,
    exportedBy: principal.displayName,
    exportedAt: now,
  };

  const updated: IcPackRecord = {
    ...pack,
    exportHistory: [entry, ...(pack.exportHistory ?? [])].slice(0, 40),
    updatedAt: now,
  };
  await upsertDomainRecord(principal, IC_PACK_RECORD_TYPE, pack.id, updated);

  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'ic_pack.exported',
    resourceType: IC_PACK_RECORD_TYPE,
    resourceId: pack.id,
    details: { format, fileName, packVersion: pack.version },
  });

  return { buffer, contentType, fileName, pack: updated };
}
