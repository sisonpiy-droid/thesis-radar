// ThesisRadar <-> MeridianVC Cross-Product Handoff Contract & Discovery Precision Engine
// Implements exact schemaVersion: 'ascension-handoff-1.0' packet serializer and feedback analytics.

import crypto from 'node:crypto';
import type { EvidenceRecord } from '../platform/types';
import type { EvaluatedOpportunity } from './opportunityEngine';
import type { RankedStartupDossier, StartupCandidateInput } from './types';
import type { InvestmentRubric, ScoredCompanyRecord, ThesisDocument } from './v3Types';

export interface ThesisMeridianTransferBundle {
  thesisId: string;
  thesisTitle: string;
  thesisVersion: number;
  provenance: string;
  industry: string;
  geography: string;
  convictionLevel: string;
  rubric: {
    name: string;
    version: number;
    criteria: InvestmentRubric['criteria'];
    mandatoryGates: string[];
    exclusions: string[];
  };
  financialSummary: {
    currencySymbol: string;
    unitLabel: string;
    baseSomRevenue: number;
    shareOfSamForTargetPct: number;
    contributionMarginPct: number;
    ltvToPaidCac: number;
    expectedMoic: number;
    entryPostMoney: number;
    checkSize: number;
  };
  evidenceRegister: Array<{ id: string; tag: string; claim: string; source: string; period: string }>;
  hypotheses: string[];
  diligenceQuestions: string[];
  redTeamHighlights: Array<{ area: string; question: string; uncertainty: string; researchNeeded: string }>;
  deepLinkPath: string;
}

export interface ThesisRadarMeridianHandoffPacket {
  schemaVersion: 'ascension-handoff-1.0';
  packetId: string;
  sentAt: string;
  sourceOrgName: string;
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector: string;
  stage: string;
  geography: string;
  founderSummary: string;
  pitchSummary: string;
  thesisMatchScore: number;
  researchConfidence: number;
  signals: Array<{
    id: string;
    channel: string;
    label: string;
    evidence: string;
  }>;
  knownUnknowns: string[];
  researchPriorities: string[];
  recommendedCheckM?: number;
  thesisTransfer?: ThesisMeridianTransferBundle;
}

export type MeridianFeedbackStatus =
  | 'progressed'
  | 'rejected'
  | 'thesis_mismatch'
  | 'missing_evidence'
  | 'mandate_update';

export interface MeridianFeedbackToRadar {
  packetId: string;
  companyName: string;
  status: MeridianFeedbackStatus;
  reason: string;
  missingEvidence?: string[];
  updatedAt: string;
}

export interface DiscoveryPrecisionMetrics {
  totalPromoted: number;
  totalFeedbackReceived: number;
  progressedCount: number;
  rejectedCount: number;
  thesisMismatchCount: number;
  missingEvidenceCount: number;
  mandateUpdateCount: number;
  icProgressionRatePct: number | null;
  thesisPrecisionPct: number | null;
  recurringMissingEvidence: Array<{ item: string; count: number }>;
  recentFeedback: MeridianFeedbackToRadar[];
}

export const VALID_MERIDIAN_FEEDBACK_STATUSES: readonly MeridianFeedbackStatus[] = [
  'progressed',
  'rejected',
  'thesis_mismatch',
  'missing_evidence',
  'mandate_update',
] as const;

export function buildAscensionHandoffPacket(input: {
  sourceOrgName: string;
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector: string;
  stage: string;
  geography: string;
  founderSummary: string;
  pitchSummary: string;
  thesisMatchScore: number;
  researchConfidence: number;
  signals?: Array<{ id: string; channel: string; label: string; evidence: string }>;
  knownUnknowns?: string[];
  researchPriorities?: string[];
  recommendedCheckM?: number;
  evidenceRecords?: EvidenceRecord[];
  thesisTransfer?: ThesisMeridianTransferBundle;
}): ThesisRadarMeridianHandoffPacket {
  const baseSignals = [...(input.signals ?? [])];

  // Append verified org evidence records if not already represented
  for (const ev of (input.evidenceRecords ?? []).slice(0, 6)) {
    if (!baseSignals.some((s) => s.id === ev.id)) {
      baseSignals.push({
        id: ev.id,
        channel: ev.sourceType,
        label: `${ev.documentRef} (${ev.classification})`,
        evidence: `${ev.claim} — "${ev.excerpt}"`,
      });
    }
  }

  const knownUnknowns = Array.from(
    new Set(
      (input.knownUnknowns ?? []).filter((x) => Boolean(x && x.trim()))
    )
  );
  if (knownUnknowns.length === 0) {
    knownUnknowns.push('Audited financial statements and cap table terms require IC verification.');
  }

  const researchPriorities = Array.from(
    new Set(
      (input.researchPriorities ?? []).filter((x) => Boolean(x && x.trim()))
    )
  );
  if (researchPriorities.length === 0) {
    researchPriorities.push('Verify customer cohort retention, NRR, and competitive defensibility.');
  }

  return {
    schemaVersion: 'ascension-handoff-1.0',
    packetId: `pkt_${crypto.randomBytes(6).toString('hex')}`,
    sentAt: new Date().toISOString(),
    sourceOrgName: input.sourceOrgName.trim() || 'ThesisRadar Workspace',
    companyName: input.companyName.trim(),
    websiteUrl: input.websiteUrl?.trim() || undefined,
    githubRepo: input.githubRepo?.trim() || undefined,
    sector: input.sector.trim() || 'Technology',
    stage: input.stage.trim() || 'Seed',
    geography: input.geography.trim() || 'Global',
    founderSummary: input.founderSummary.trim(),
    pitchSummary: input.pitchSummary.trim(),
    thesisMatchScore: Math.max(0, Math.min(100, Math.round(input.thesisMatchScore))),
    researchConfidence: Math.max(0, Math.min(100, Math.round(input.researchConfidence))),
    signals: baseSignals,
    knownUnknowns,
    researchPriorities,
    recommendedCheckM:
      typeof input.recommendedCheckM === 'number' && Number.isFinite(input.recommendedCheckM)
        ? Number(input.recommendedCheckM.toFixed(2))
        : undefined,
    thesisTransfer: input.thesisTransfer,
  };
}

export function buildHandoffFromThesis(params: {
  sourceOrgName: string;
  thesis: ThesisDocument;
  company?: ScoredCompanyRecord;
  evidenceRecords?: EvidenceRecord[];
}): ThesisRadarMeridianHandoffPacket {
  const { thesis } = params;
  const targetCompany =
    params.company ??
    thesis.companies.find((c) => c.funnelStatus === 'diligence_priority') ??
    thesis.companies[0];

  const fp = thesis.rubric.fundParameters;
  const baseScen = thesis.marketSizing.scenarios[1];
  const memo = targetCompany
    ? thesis.investmentMemos.find((m) => m.companyId === targetCompany.id)
    : thesis.investmentMemos[0];

  const thesisTransfer: ThesisMeridianTransferBundle = {
    thesisId: thesis.id,
    thesisTitle: thesis.title,
    thesisVersion: thesis.version,
    provenance: thesis.provenance,
    industry: thesis.industry,
    geography: thesis.geography,
    convictionLevel: thesis.executiveSummary.convictionLevel,
    rubric: {
      name: thesis.rubric.name,
      version: thesis.rubric.version,
      criteria: thesis.rubric.criteria,
      mandatoryGates: thesis.rubric.mandatoryGates.map((g) => `${g.label}: ${g.expression}`),
      exclusions: thesis.rubric.exclusions.map((e) => `${e.label}: ${e.expression}`),
    },
    financialSummary: {
      currencySymbol: fp.currencySymbol,
      unitLabel: fp.unitLabel,
      baseSomRevenue: baseScen.somBrandNetRevenue,
      shareOfSamForTargetPct: baseScen.shareSamLikeForLikePct,
      contributionMarginPct: thesis.unitEconomics.contributionMarginPct,
      ltvToPaidCac: thesis.unitEconomics.ltvToPaidCac,
      expectedMoic: thesis.ventureReturns.expectedMoic,
      entryPostMoney: thesis.ventureReturns.input.entryPostMoney,
      checkSize: thesis.ventureReturns.input.checkSize,
    },
    evidenceRegister: thesis.evidenceRegister.slice(0, 30).map((e) => ({
      id: e.id,
      tag: e.tag,
      claim: e.claim,
      source: e.source,
      period: e.period,
    })),
    hypotheses: [
      thesis.centralThesis.nonConsensusView.headline,
      ...thesis.rubric.exploratoryHypotheses.map((h) => `${h.label}: ${h.expression}`),
    ],
    diligenceQuestions: [
      ...(memo?.investmentConditions ?? []),
      ...thesis.primaryResearchPlan.outstandingItems,
    ],
    redTeamHighlights: thesis.redTeamReview.questions.slice(0, 10).map((q) => ({
      area: q.area,
      question: q.question,
      uncertainty: q.uncertainty,
      researchNeeded: q.researchNeeded,
    })),
    deepLinkPath: `/deals/import?source=thesis-radar&thesisId=${encodeURIComponent(thesis.id)}`,
  };

  const signals = thesis.evidenceRegister.slice(0, 8).map((e) => ({
    id: e.id,
    channel: `evidence:${e.tag}`,
    label: `${e.source} (${e.period})`,
    evidence: e.claim,
  }));

  const knownUnknowns = Array.from(
    new Set([
      ...(targetCompany?.knownUnknowns ?? []),
      ...thesis.consumerEvidence.unvalidatableWithoutPrimary,
    ])
  );

  const researchPriorities = Array.from(
    new Set([
      ...(memo?.investmentConditions ?? []),
      ...thesis.primaryResearchPlan.outstandingItems,
    ])
  );

  return buildAscensionHandoffPacket({
    sourceOrgName: params.sourceOrgName,
    companyName: targetCompany?.companyName ?? `${thesis.industry} Thesis Deal`,
    websiteUrl: targetCompany?.websiteUrl,
    githubRepo: targetCompany?.githubRepo,
    sector: thesis.industry,
    stage: targetCompany?.stage ?? fp.stageFocus,
    geography: targetCompany?.geography ?? thesis.geography,
    founderSummary:
      memo?.lines.find((l) => l.item.toLowerCase().includes('founder'))?.content ??
      'Founder background requires primary diligence verification.',
    pitchSummary: targetCompany?.revenueSummary ?? thesis.executiveSummary.revisedAnswer,
    thesisMatchScore: targetCompany?.centreScore ?? 65,
    researchConfidence: targetCompany?.knownWeightPct ?? 50,
    signals,
    knownUnknowns,
    researchPriorities,
    recommendedCheckM:
      fp.currency === 'USD_M' ? fp.checkSize : Number((fp.checkSize / (fp.fxInrPerUsd / 10)).toFixed(2)),
    evidenceRecords: params.evidenceRecords,
    thesisTransfer,
  });
}

export function buildHandoffFromDossier(params: {
  sourceOrgName: string;
  dossier: RankedStartupDossier;
  evaluated?: EvaluatedOpportunity;
  recommendedCheckM?: number;
  evidenceRecords?: EvidenceRecord[];
}): ThesisRadarMeridianHandoffPacket {
  const c: StartupCandidateInput = params.dossier.candidate;
  return buildAscensionHandoffPacket({
    sourceOrgName: params.sourceOrgName,
    companyName: c.companyName,
    websiteUrl: c.websiteUrl,
    githubRepo: c.githubRepo,
    sector: c.sector,
    stage: c.stage,
    geography: c.geography,
    founderSummary: c.founderSummary,
    pitchSummary: c.pitchDescription,
    thesisMatchScore: params.evaluated?.opportunityQuality ?? params.dossier.thesisFitScore,
    researchConfidence: params.evaluated?.researchConfidence ?? 72,
    signals: params.dossier.signals.map((s) => ({
      id: s.id,
      channel: s.channel,
      label: s.label,
      evidence: s.evidence,
    })),
    knownUnknowns: params.evaluated?.knownUnknowns ?? [
      'Audited financials, gross margin cohort breakdown, and cap table unverified.',
    ],
    researchPriorities:
      params.evaluated?.researchPriorities ?? params.dossier.diligenceHooks,
    recommendedCheckM: params.recommendedCheckM,
    evidenceRecords: params.evidenceRecords,
  });
}

export function computeDiscoveryPrecisionMetrics(
  packets: ThesisRadarMeridianHandoffPacket[],
  feedbackLog: MeridianFeedbackToRadar[]
): DiscoveryPrecisionMetrics {
  const progressedCount = feedbackLog.filter((f) => f.status === 'progressed').length;
  const rejectedCount = feedbackLog.filter((f) => f.status === 'rejected').length;
  const thesisMismatchCount = feedbackLog.filter((f) => f.status === 'thesis_mismatch').length;
  const missingEvidenceCount = feedbackLog.filter((f) => f.status === 'missing_evidence').length;
  const mandateUpdateCount = feedbackLog.filter((f) => f.status === 'mandate_update').length;

  const totalDecided = progressedCount + rejectedCount + thesisMismatchCount;
  const icProgressionRatePct =
    totalDecided > 0 ? Number(((progressedCount / totalDecided) * 100).toFixed(1)) : null;

  const totalEvaluatedForFit = progressedCount + rejectedCount + thesisMismatchCount + missingEvidenceCount;
  const thesisPrecisionPct =
    totalEvaluatedForFit > 0
      ? Number((((totalEvaluatedForFit - thesisMismatchCount) / totalEvaluatedForFit) * 100).toFixed(1))
      : null;

  const missingCounts = new Map<string, number>();
  for (const fb of feedbackLog) {
    for (const item of fb.missingEvidence ?? []) {
      const key = item.trim();
      if (!key) continue;
      missingCounts.set(key, (missingCounts.get(key) ?? 0) + 1);
    }
  }
  const recurringMissingEvidence = Array.from(missingCounts.entries())
    .map(([item, count]) => ({ item, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalPromoted: packets.length,
    totalFeedbackReceived: feedbackLog.length,
    progressedCount,
    rejectedCount,
    thesisMismatchCount,
    missingEvidenceCount,
    mandateUpdateCount,
    icProgressionRatePct,
    thesisPrecisionPct,
    recurringMissingEvidence,
    recentFeedback: feedbackLog.slice(0, 20),
  };
}
