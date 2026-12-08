// Module 5 — IC Pack & Exports
// Dedicated Investment Committee material studio:
//   A. 1-Page Investment Pre-Read PDF (pdf-lib)
//   B. 10-Slide IC Presentation PPTX (pptxgenjs)
//   C. Formula-Driven Financial Excel Workbook XLSX (exceljs)
// Assembles from persisted Thesis + Commercial Signal Radar + Deal Intelligence + IC Financial Modelling
// OR standalone manual authoring, with full version history & export audit trail.

import crypto from 'node:crypto';
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';
import {
  getDomainRecord,
  insertSingleAuditLogRow,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import { getCompanyProfile } from '@/lib/radar/startupDiscoveryV4';
import { getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ThesisDocument } from '@/lib/radar/v3Types';
import { getCommercialSignalProfile, computeCommercialSignalSummary } from './commercialSignals';
import { getDealRoom } from './dealIntelligence';
import {
  DEFAULT_FINANCIAL_MODEL_INPUTS,
  computeIcFinancialModel,
  generateFinancialModelXlsxBuffer,
  getFinancialModel,
  sanitizeFinancialModelInputs,
  type IcFinancialModelRecord,
} from './financialModelling';
import { resolveOrCreateCanonicalCompany } from './sharedIntelligence';

export const IC_PACK_RECORD_TYPE = 'ic_pack';
const SAFE_PACK_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;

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

export interface IcPackSourceVersions {
  thesisVersion?: number;
  dealVersion?: number;
  modelVersion?: number;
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
  sourceVersions?: IcPackSourceVersions;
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
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/₹/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, '-')
    .replace(/·/g, '|')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/×/g, 'x')
    .replace(/★/g, ' stars')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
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
    refreshFromSources?: boolean;
  }
): Promise<IcPackRecord> {
  const cleanClientId = input.id !== undefined ? input.id.trim() : undefined;
  if (cleanClientId !== undefined && !SAFE_PACK_ID_RE.test(cleanClientId)) {
    throw new Error(
      'Invalid IC Pack ID format (allowed: 3-80 alphanumeric, underscore, or hyphen characters).'
    );
  }

  const existing = cleanClientId ? await getIcPack(principal, cleanClientId) : null;
  if (input.refreshFromSources && !existing) {
    throw new Error('NOT_FOUND: IC Pack not found.');
  }

  // Validate explicitly provided linked IDs exist in principal.orgId
  const requestedThesisId = input.linkedThesisId?.trim() || undefined;
  const thesisId = requestedThesisId ?? existing?.linkedThesisId;
  let thesisDoc: ThesisDocument | null = null;
  if (thesisId) {
    thesisDoc = await getOrgThesis(principal, thesisId);
    if (requestedThesisId && !thesisDoc) {
      throw new Error(`NOT_FOUND: Referenced thesis "${requestedThesisId}" not found in your organisation.`);
    }
  }

  const requestedDealId = input.linkedDealId?.trim() || undefined;
  const dealId = requestedDealId ?? existing?.linkedDealId;
  const dealRoom = dealId ? await getDealRoom(principal, dealId) : null;
  if (requestedDealId && !dealRoom) {
    throw new Error(`NOT_FOUND: Referenced deal room "${requestedDealId}" not found in your organisation.`);
  }

  const requestedModelId = input.linkedModelId?.trim() || undefined;
  const modelId = requestedModelId ?? existing?.linkedModelId;
  const finModel = modelId ? await getFinancialModel(principal, modelId) : null;
  if (requestedModelId && !finModel) {
    throw new Error(`NOT_FOUND: Referenced financial model "${requestedModelId}" not found in your organisation.`);
  }

  const requestedCompanyId = input.companyId?.trim() || undefined;
  if (requestedCompanyId) {
    const compProfile = await getCompanyProfile(principal, requestedCompanyId);
    if (!compProfile) {
      throw new Error(`NOT_FOUND: Referenced company "${requestedCompanyId}" not found in your organisation.`);
    }
  }

  const resolvedCompanyName =
    input.companyName?.trim() ||
    dealRoom?.companyName ||
    finModel?.companyName ||
    existing?.companyName ||
    (thesisDoc ? `${thesisDoc.industry} — Sector Pack` : 'Standalone IC Pack');

  let companyId = requestedCompanyId ?? dealRoom?.companyId ?? finModel?.companyId ?? existing?.companyId;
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

  // Prefer the latest 'observed' commercial signal over 'not_found_publicly' scan misses
  const latestObservedSignal = commProfile?.observations
    .filter((o) => o.status === 'observed')
    .sort((a, b) => (b.observedAt || '').localeCompare(a.observedAt || ''))[0];
  const fallbackSignal = commProfile?.observations
    .slice()
    .sort((a, b) => (b.observedAt || '').localeCompare(a.observedAt || ''))[0];
  const featuredSignal = latestObservedSignal ?? fallbackSignal;

  // Live financial model computation — label accurately by active case + Bear/Base/Bull summary
  const liveFinComputed = finModel
    ? computeIcFinancialModel(sanitizeFinancialModelInputs(finModel.inputs), finModel.activeCase)
    : null;
  let tractionSummary: string;
  if (finModel && liveFinComputed) {
    const activeSc = liveFinComputed.activeScenario;
    const bearSc = liveFinComputed.scenarios.find((s) => s.caseName === 'Bear');
    const baseSc = liveFinComputed.scenarios.find((s) => s.caseName === 'Base');
    const bullSc = liveFinComputed.scenarios.find((s) => s.caseName === 'Bull');
    const rangeLine =
      bearSc && baseSc && bullSc
        ? ` Scenarios: Bear ${bearSc.moic}x (${bearSc.irrPct}% IRR) | Base ${baseSc.moic}x (${baseSc.irrPct}% IRR) | Bull ${bullSc.moic}x (${bullSc.irrPct}% IRR).`
        : '';
    tractionSummary = `${activeSc.caseName} Case Model (${finModel.title}): Entry ₹${finModel.inputs.preMoneyValuationCr} cr pre-money, ₹${finModel.inputs.investmentAmountCr} cr cheque (${activeSc.entryOwnershipPct}% entry / ${activeSc.dilutedOwnershipPct}% diluted), Exit ₹${activeSc.exitValuationCr} cr -> ${activeSc.moic}x MOIC / ${activeSc.irrPct}% IRR.${rangeLine}`;
  } else if (dealRoom && dealRoom.extractedMetrics.length > 0) {
    tractionSummary = `${dealRoom.extractedMetrics.length} metrics cited across ${dealRoom.documents.length} uploaded document(s). ${dealRoom.contradictions.length} contradiction(s) flagged.`;
  } else {
    tractionSummary =
      'Connect Deal Intelligence or IC Financial Modelling to import cited traction and return scenarios.';
  }

  // Guard recommendation & next step against not_investable / weak_research_flagged / mandate exclusions
  const thesisVerdict =
    thesisDoc?.investabilityVerdict ?? thesisDoc?.v4Assassination?.investabilityVerdict;
  const thesisExcluded = Boolean(thesisDoc?.v5MandateAlignment?.excludedByMandate);
  const thesisNotInvestable = thesisVerdict === 'not_investable';
  const thesisWeakResearch =
    thesisDoc?.v5QualityAudit?.readinessStatus === 'weak_research_flagged';
  const hasHighContradiction = Boolean(
    dealRoom?.contradictions.some((c) => c.severity === 'high')
  );

  let autoRecommendation: string;
  let autoSuggestedNextStep: string;
  if (thesisExcluded) {
    const reasons = thesisDoc?.v5MandateAlignment?.exclusionReasons?.slice(0, 2).join('; ');
    autoRecommendation = `Pass — Outside Mandate${reasons ? ` (${reasons})` : ''}`;
    autoSuggestedNextStep =
      'Pass unless IC grants an explicit mandate exception addressing the hard exclusion.';
  } else if (thesisNotInvestable) {
    autoRecommendation =
      'Pass — Outside Mandate (Linked thesis verdict is Not Investable)';
    autoSuggestedNextStep =
      'Do not advance to Partner Meeting unless thesis falsification conditions reverse.';
  } else if (thesisWeakResearch) {
    autoRecommendation = `Hold / Deep Diligence Required (Linked thesis flagged weak research quality: ${thesisDoc?.v5QualityAudit?.overallQualityScore ?? 0}/100)`;
    autoSuggestedNextStep =
      'Complete primary verification and resolve open thesis quality flags before Partner Meeting.';
  } else {
    const dealStep = dealRoom?.partnerPreRead.suggestedNextStep;
    if (dealStep && dealStep !== 'Advance to Partner Meeting') {
      autoRecommendation = dealStep;
      autoSuggestedNextStep = dealStep;
    } else if (dealStep === 'Advance to Partner Meeting' && hasHighContradiction) {
      autoRecommendation =
        'Hold / Deep Diligence Required (High-severity deal-room metric contradictions must be reconciled)';
      autoSuggestedNextStep =
        'Reconcile flagged pitch deck vs MIS discrepancies prior to Partner Meeting.';
    } else if (dealStep === 'Advance to Partner Meeting') {
      autoRecommendation = dealStep;
      autoSuggestedNextStep = dealStep;
    } else if (liveFinComputed?.activeScenario.clearsTargetMoic) {
      autoRecommendation = 'Advance to Partner Meeting';
      autoSuggestedNextStep =
        'Close open primary diligence items and review live financial model in Monday IC.';
    } else {
      autoRecommendation = 'Targeted Diligence First';
      autoSuggestedNextStep =
        'Close open primary diligence items and review live financial model in Monday IC.';
    }
  }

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
    tractionAndUnitEconomics: tractionSummary,
    commercialSignals:
      commProfile && commSummary
        ? `${commSummary.observedChannelsCount}/${11} India commercial channels observed (${commSummary.marketplacesObserved} marketplace, ${commSummary.qcommObserved} Q-comm, ${commSummary.regulatoryObserved} regulatory; ${commSummary.manualVerifiedCount} analyst-verified). Latest${latestObservedSignal ? ' observed' : ''}: ${
            featuredSignal ? `[${featuredSignal.channelLabel}] ${featuredSignal.summary}` : 'None recorded'
          }`
        : 'No Commercial Signal Radar scan linked yet. Open Commercial Signal Radar to log marketplace, Q-comm & regulatory checks.',
    mandateFit:
      dealRoom
        ? dealRoom.mandateEvaluation.map((g) => `${g.gate}: ${g.status.toUpperCase()} (${g.observed})`).join(' · ')
        : thesisDoc?.v5MandateAlignment
          ? `${thesisDoc.v5MandateAlignment.fundName} Mandate Fit: ${thesisDoc.v5MandateAlignment.overallFitScore}/100 (${thesisDoc.v5MandateAlignment.alignmentVerdict.replace(/_/g, ' ')}). ${thesisDoc.v5MandateAlignment.partnerHeadline} ${thesisDoc.v5MandateAlignment.dimensionChecks
              .map((d) => `${d.label}: ${d.status.toUpperCase()} (${d.score}/100)`)
              .join(' · ')}`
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
    recommendation: autoRecommendation,
    suggestedNextStep: autoSuggestedNextStep,
  };

  const liveSourceVersions: IcPackSourceVersions = {
    ...(thesisDoc ? { thesisVersion: thesisDoc.version } : {}),
    ...(dealRoom ? { dealVersion: dealRoom.version } : {}),
    ...(finModel ? { modelVersion: finModel.version } : {}),
  };

  const linksChanged =
    Boolean(existing) &&
    ((requestedThesisId && requestedThesisId !== existing?.linkedThesisId) ||
      (requestedDealId && requestedDealId !== existing?.linkedDealId) ||
      (requestedModelId && requestedModelId !== existing?.linkedModelId));

  const nextSourceVersions: IcPackSourceVersions =
    !existing || input.refreshFromSources || linksChanged
      ? {
          ...(existing?.sourceVersions ?? {}),
          ...liveSourceVersions,
        }
      : existing.sourceVersions ?? liveSourceVersions;

  const mergedSections: IcPackSections = input.refreshFromSources
    ? {
        ...autoSections,
        ...(input.sections ?? {}),
      }
    : {
        ...autoSections,
        ...(existing?.sections ?? {}),
        ...(input.sections ?? {}),
      };

  const now = new Date().toISOString();
  const packId = existing?.id ?? cleanClientId ?? `icp_${crypto.randomBytes(5).toString('hex')}`;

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
    sourceVersions: nextSourceVersions,
    sections: mergedSections,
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
    action: input.refreshFromSources
      ? 'ic_pack.refreshed_from_sources'
      : existing
        ? 'ic_pack.updated'
        : 'ic_pack.created',
    resourceType: IC_PACK_RECORD_TYPE,
    resourceId: packId,
    details: {
      title: record.title,
      companyName: record.companyName,
      version: saved.version,
      sourceVersions: nextSourceVersions,
    },
  });

  return { ...saved.payload, version: saved.version, updatedAt: saved.updatedAt };
}

export async function refreshIcPackFromSources(
  principal: RequestPrincipal,
  packId: string,
  opts?: {
    expectedVersion?: number;
    linkedThesisId?: string;
    linkedDealId?: string;
    linkedModelId?: string;
  }
): Promise<IcPackRecord> {
  return createOrSaveIcPack(principal, {
    id: packId,
    expectedVersion: opts?.expectedVersion,
    linkedThesisId: opts?.linkedThesisId,
    linkedDealId: opts?.linkedDealId,
    linkedModelId: opts?.linkedModelId,
    refreshFromSources: true,
  });
}

function truncateLineToWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string {
  const clean = asciiClean(text).replace(/\n+/g, ' ').trim();
  if (!clean) return '';
  if (font.widthOfTextAtSize(clean, fontSize) <= maxWidth) return clean;
  const ellipsis = '...';
  const ellipsisW = font.widthOfTextAtSize(ellipsis, fontSize);
  let end = clean.length;
  while (end > 0 && font.widthOfTextAtSize(clean.slice(0, end).trimEnd(), fontSize) + ellipsisW > maxWidth) {
    end -= 1;
  }
  return end > 0 ? `${clean.slice(0, end).trimEnd()}${ellipsis}` : ellipsis;
}

function wrapTextByWidth(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
  maxLines?: number
): string[] {
  const cleaned = asciiClean(text);
  if (!cleaned) return [];

  const paragraphs = cleaned.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    const words = trimmedPara.split(' ').filter(Boolean);
    let current = '';

    const pushUnbrokenToken = (token: string) => {
      let remaining = token;
      while (remaining.length > 0) {
        if (font.widthOfTextAtSize(remaining, fontSize) <= maxWidth) {
          current = remaining;
          return;
        }
        let splitIdx = remaining.length;
        while (
          splitIdx > 1 &&
          font.widthOfTextAtSize(remaining.slice(0, splitIdx), fontSize) > maxWidth
        ) {
          splitIdx -= 1;
        }
        lines.push(remaining.slice(0, splitIdx));
        remaining = remaining.slice(splitIdx);
      }
    };

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
          current = word;
        } else {
          pushUnbrokenToken(word);
        }
      }
    }
    if (current) {
      lines.push(current);
    }
  }

  if (typeof maxLines === 'number' && maxLines > 0 && lines.length > maxLines) {
    const capped = lines.slice(0, maxLines);
    const lastIdx = capped.length - 1;
    const baseLast = capped[lastIdx];
    const ellipsis = '...';
    let trimmed = baseLast;
    while (
      trimmed.length > 0 &&
      font.widthOfTextAtSize(`${trimmed}${ellipsis}`, fontSize) > maxWidth
    ) {
      trimmed = trimmed.slice(0, -1).trimEnd();
    }
    capped[lastIdx] = trimmed ? `${trimmed}${ellipsis}` : ellipsis;
    return capped;
  }

  return lines;
}

/** A. 1-Page Investment Pre-Read PDF (pdf-lib) */
export async function generateIcPreReadPdfBuffer(pack: IcPackRecord): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 36;
  const contentWidth = pageWidth - marginX * 2;
  const page = pdf.addPage([pageWidth, pageHeight]);
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdf.embedFont(StandardFonts.Helvetica);

  // Header band with non-overlapping vertical spacing
  const headerHeight = 76;
  const headerBottom = pageHeight - headerHeight; // 765.89
  page.drawRectangle({
    x: 0,
    y: headerBottom,
    width: pageWidth,
    height: headerHeight,
    color: rgb(0.067, 0.075, 0.094),
  });
  page.drawText('THESISRADAR | INVESTMENT COMMITTEE PRE-READ', {
    x: marginX,
    y: pageHeight - 20,
    size: 8,
    font: fontBold,
    color: rgb(0.62, 0.68, 0.78),
  });
  const headerTitle = truncateLineToWidth(
    `${pack.companyName} — ${pack.sector}`,
    fontBold,
    13.5,
    contentWidth
  );
  page.drawText(headerTitle, {
    x: marginX,
    y: pageHeight - 43,
    size: 13.5,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  const headerMeta = truncateLineToWidth(
    `v${pack.version} | ${pack.updatedAt.slice(0, 10)} | Next Step: ${pack.sections.suggestedNextStep}`,
    fontReg,
    7.6,
    contentWidth
  );
  page.drawText(headerMeta, {
    x: marginX,
    y: pageHeight - 62,
    size: 7.6,
    font: fontReg,
    color: rgb(0.78, 0.82, 0.88),
  });

  const blocks: Array<{ heading: string; body: string; maxLines: number }> = [
    { heading: '1. COMPANY OVERVIEW', body: pack.sections.companyOverview, maxLines: 3 },
    { heading: '2. MARKET OPPORTUNITY', body: pack.sections.marketOpportunity, maxLines: 3 },
    { heading: '3. INVESTMENT THESIS', body: pack.sections.investmentThesis, maxLines: 3 },
    { heading: '4. COMPETITION', body: pack.sections.competition, maxLines: 2 },
    { heading: '5. BUSINESS MODEL', body: pack.sections.businessModel, maxLines: 2 },
    { heading: '6. TRACTION & UNIT ECONOMICS', body: pack.sections.tractionAndUnitEconomics, maxLines: 3 },
    { heading: '7. COMMERCIAL SIGNALS', body: pack.sections.commercialSignals, maxLines: 3 },
    { heading: '8. MANDATE FIT', body: pack.sections.mandateFit, maxLines: 3 },
    { heading: '9. KEY RISKS & CONTRADICTIONS', body: pack.sections.risks, maxLines: 3 },
    {
      heading: '10. TOP DILIGENCE QUESTIONS',
      body: (pack.sections.diligenceQuestions ?? [])
        .slice(0, 4)
        .map((q, i) => `${i + 1}) ${q}`)
        .join('  '),
      maxLines: 3,
    },
    {
      heading: '11. RECOMMENDATION & SUGGESTED NEXT STEP',
      body: `${pack.sections.recommendation} — ${pack.sections.suggestedNextStep}`,
      maxLines: 3,
    },
  ];

  const bodySize = 8;
  const lineStep = 10.2;
  let y = headerBottom - 16;

  for (const block of blocks) {
    if (y < 52) break;
    page.drawText(block.heading, {
      x: marginX,
      y,
      size: 8.2,
      font: fontBold,
      color: rgb(0.06, 0.46, 0.43),
    });
    y -= 11;
    const lines = wrapTextByWidth(block.body, fontReg, bodySize, contentWidth, block.maxLines);
    for (const ln of lines) {
      if (y < 38) break;
      page.drawText(ln, {
        x: marginX,
        y,
        size: bodySize,
        font: fontReg,
        color: rgb(0.15, 0.16, 0.18),
      });
      y -= lineStep;
    }
    y -= 5;
  }

  page.drawText(
    truncateLineToWidth(
      'Generated from persisted ThesisRadar workspace data — verify all company-reported figures prior to IC commitment.',
      fontReg,
      7,
      contentWidth
    ),
    {
      x: marginX,
      y: 20,
      size: 7,
      font: fontReg,
      color: rgb(0.45, 0.45, 0.48),
    }
  );

  return Buffer.from(await pdf.save());
}

/** B. 10-Slide Investment Committee Presentation PPTX (pptxgenjs) */
export async function generateIcDeckPptxBuffer(
  pack: IcPackRecord,
  finModel?: IcFinancialModelRecord | null
): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = pack.lastEditedByName || pack.createdByName || 'ThesisRadar';
  pptx.title = pack.title;

  const liveFin = finModel
    ? computeIcFinancialModel(sanitizeFinancialModelInputs(finModel.inputs), finModel.activeCase)
    : null;

  const slidesSpec: Array<{ num: string; title: string; body: string; footer: string }> = [
    {
      num: '01',
      title: 'Opportunity',
      body: `${pack.companyName} (${pack.sector})\n\n${pack.sections.investmentThesis}\n\nNext Step: ${pack.sections.suggestedNextStep}`,
      footer: 'ThesisRadar IC Pack · Slide 1/10',
    },
    { num: '02', title: 'Company', body: pack.sections.companyOverview, footer: 'Company Profile & Stage' },
    { num: '03', title: 'Market', body: pack.sections.marketOpportunity, footer: 'Sector Opportunity & Sizing' },
    { num: '04', title: 'Competition', body: pack.sections.competition, footer: 'Competitive Landscape & Moat' },
    { num: '05', title: 'Business Model', body: pack.sections.businessModel, footer: 'Revenue Architecture & Economics' },
    { num: '06', title: 'Traction & Unit Economics', body: pack.sections.tractionAndUnitEconomics, footer: 'Cited Metrics & Financial Model' },
    { num: '07', title: 'Commercial Signals', body: pack.sections.commercialSignals, footer: 'Commercial Signal Radar Observations' },
    { num: '08', title: 'Mandate Fit', body: pack.sections.mandateFit, footer: 'Configured Fund Mandate Alignment' },
    {
      num: '09',
      title: 'Risks & Open Diligence',
      body: `Key Risks:\n${pack.sections.risks}\n\nDiligence Questions:\n${(pack.sections.diligenceQuestions ?? []).map((q, i) => `${i + 1}. ${q}`).join('\n')}`,
      footer: "Devil's Advocate & Diligence Queue",
    },
    {
      num: '10',
      title: 'Recommendation',
      body: `Decision Posture: ${pack.sections.recommendation}\n\nSuggested Next Step:\n${pack.sections.suggestedNextStep}`,
      footer: `Pack v${pack.version} · ${pack.updatedAt.slice(0, 10)}`,
    },
  ];

  for (const s of slidesSpec) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FAF9F6' };
    slide.addShape('rect', { x: 0, y: 0, w: 10, h: 0.72, fill: { color: '111318' } });
    slide.addText(`${s.num}  |  ${s.title.toUpperCase()}`, {
      x: 0.5,
      y: 0.16,
      w: 7.1,
      h: 0.4,
      fontSize: 16,
      bold: true,
      color: 'FFFFFF',
      fontFace: 'Helvetica',
    });
    slide.addText(asciiClean(pack.companyName).replace(/\n+/g, ' ').slice(0, 32), {
      x: 7.6,
      y: 0.2,
      w: 2.0,
      h: 0.32,
      fontSize: 10,
      color: 'A1A1AA',
      align: 'right',
      fontFace: 'Helvetica',
    });

    const showScenarioTable = s.num === '06' && Boolean(liveFin);
    const bodyLines = asciiClean(s.body).split('\n');
    const textRuns: PptxGenJS.TextProps[] = bodyLines.map((line, idx) => ({
      text: line || ' ',
      options: {
        breakLine: idx < bodyLines.length - 1,
      },
    }));

    slide.addText(textRuns, {
      x: 0.55,
      y: 0.95,
      w: 8.9,
      h: showScenarioTable ? 1.8 : 4.0,
      fontSize: showScenarioTable ? 11.5 : 12.5,
      color: '18181B',
      valign: 'top',
      fontFace: 'Helvetica',
      lineSpacingMultiple: 1.2,
      fit: 'shrink',
    });

    // Slide 06: Render Bear / Base / Bull scenario mini-table when a Financial Model is linked
    if (showScenarioTable && liveFin && finModel) {
      const hdrCell = (text: string): PptxGenJS.TableCell => ({
        text,
        options: {
          bold: true,
          color: 'FFFFFF',
          fill: { color: '111318' },
          fontFace: 'Helvetica',
          fontSize: 9,
          align: 'center',
        },
      });
      const scenarioRows: PptxGenJS.TableRow[] = [
        [
          hdrCell('Scenario'),
          hdrCell('Rev CAGR'),
          hdrCell('Exit Mult'),
          hdrCell('Dilution'),
          hdrCell('Exit Rev (Cr)'),
          hdrCell('Exit Val (Cr)'),
          hdrCell('MOIC'),
          hdrCell('IRR'),
        ],
        ...liveFin.scenarios.slice(0, 3).map((sc) => {
          const isActive = sc.caseName === liveFin.activeScenario.caseName;
          const rowFill = isActive ? 'ECFDF5' : 'FFFFFF';
          const rowBold = isActive;
          const cell = (text: string, opts?: { color?: string; align?: 'left' | 'center' | 'right' }): PptxGenJS.TableCell => ({
            text,
            options: {
              bold: rowBold,
              color: opts?.color ?? '18181B',
              fill: { color: rowFill },
              fontFace: 'Helvetica',
              fontSize: 9.5,
              align: opts?.align ?? 'center',
            },
          });
          return [
            cell(isActive ? `${sc.caseName} *` : sc.caseName, { align: 'left' }),
            cell(`${sc.revenueCagrPct}%`),
            cell(`${sc.exitMultiple}x`),
            cell(`${sc.futureDilutionPct}%`),
            cell(`INR ${sc.projectedExitRevenueCr}`),
            cell(`INR ${sc.exitValuationCr}`),
            cell(`${sc.moic}x`, { color: sc.clearsTargetMoic ? '0F766E' : 'B45309' }),
            cell(`${sc.irrPct}%`, { color: '1D4ED8' }),
          ];
        }),
      ];

      slide.addTable(scenarioRows, {
        x: 0.55,
        y: 2.95,
        w: 8.9,
        colW: [1.15, 1.0, 1.0, 0.95, 1.35, 1.4, 1.0, 1.05],
        border: { pt: 0.5, color: 'D4D4D8' },
        rowH: 0.42,
      });
    }

    slide.addText(asciiClean(s.footer).replace(/\n+/g, ' '), {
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

/** C. Export IC Pack artifact + persist Export History WITHOUT incrementing pack.version */
export async function exportIcPackArtifact(
  principal: RequestPrincipal,
  packId: string,
  format: IcPackExportFormat
): Promise<{ buffer: Buffer; contentType: string; fileName: string; pack: IcPackRecord }> {
  const pack = await getIcPack(principal, packId);
  if (!pack) throw new Error('IC Pack not found.');

  const safeSlug =
    sanitizeExportFilename(pack.companyName || pack.title, 'ic-pack')
      .toLowerCase()
      .slice(0, 40) || 'ic-pack';

  let buffer: Buffer;
  let contentType: string;
  let fileName: string;

  const linkedModel: IcFinancialModelRecord | null = pack.linkedModelId
    ? await getFinancialModel(principal, pack.linkedModelId)
    : null;

  if (format === 'preread-pdf') {
    buffer = await generateIcPreReadPdfBuffer(pack);
    contentType = 'application/pdf';
    fileName = `${safeSlug}-ic-preread-v${pack.version}.pdf`;
  } else if (format === 'deck-pptx') {
    buffer = await generateIcDeckPptxBuffer(pack, linkedModel);
    contentType = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    fileName = `${safeSlug}-ic-deck-10slides-v${pack.version}.pptx`;
  } else {
    let model: IcFinancialModelRecord | null = linkedModel;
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

  // Preserve pack.version on read-only exports so downloading never triggers spurious 409 conflicts
  const updated: IcPackRecord = {
    ...pack,
    exportHistory: [entry, ...(pack.exportHistory ?? [])].slice(0, 40),
    version: pack.version,
    updatedAt: pack.updatedAt,
  };
  await upsertDomainRecord(principal, IC_PACK_RECORD_TYPE, pack.id, updated, undefined, {
    preserveVersion: true,
  });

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
