import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { sanitizeExportFilename } from '@/lib/platform/uploadGuard';
import {
  exportThesisToDocx,
  exportThesisToPdf,
  exportThesisToPptx,
  exportThesisToXlsx,
  exportThesisUniverseCsv,
} from '@/lib/radar/documentExports';
import { ensureThesisHandlersRegistered, getOrgThesis } from '@/lib/radar/thesisGenerator';
import type { ThesisDocument } from '@/lib/radar/v3Types';

import { withPolicy } from '@/lib/platform/routePolicy';
export const runtime = 'nodejs';

function escapeMdCell(raw: string): string {
  return String(raw ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function buildExecutiveExportSummary(thesis: ThesisDocument) {
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const msPop = thesis.marketSizing.input.baseMarketRetailValue > 0;
  const uePop = thesis.unitEconomics.input.netOrderValue > 0;
  const baseScen = thesis.marketSizing.scenarios[1];

  const brief = thesis.v5ResearchDepth?.thirtySecondBrief ?? {
    oneSentenceHypothesis: thesis.executiveSummary.revisedAnswer,
    whyNowDrivers: thesis.centralThesis.whatIsChanging.slice(0, 3).map((w) => ({
      label: w.shift,
      detail: w.evidence,
      epistemicClass: 'investment_opinion' as const,
    })),
    structuralCatch:
      thesis.v4Assassination?.fatalFlaws[0] ?? thesis.distribution.channelConclusion,
    recommendedFirstMove:
      thesis.v4InformationValue?.prioritizedQuestions[0]?.question ??
      thesis.primaryResearchPlan.outstandingItems[0] ??
      'Validate audited unit economics and repeat cohorts.',
  };

  return {
    exportedAt: new Date().toISOString(),
    thesisId: thesis.id,
    slug: thesis.slug,
    title: thesis.title,
    version: thesis.version,
    preparedDate: thesis.preparedDate,
    provenance: thesis.provenance,
    industry: thesis.industry,
    subSector: thesis.subSector,
    geography: thesis.geography,
    researchMode: thesis.researchMode ?? 'deep_research',
    investabilityVerdict:
      thesis.investabilityVerdict ??
      thesis.v4Assassination?.investabilityVerdict ??
      'investable_conditional',
    convictionLevel: thesis.executiveSummary.convictionLevel,
    thirtySecondPartnerBrief: brief,
    mandateAlignment: thesis.v5MandateAlignment
      ? {
          fundName: thesis.v5MandateAlignment.fundName,
          currency: thesis.v5MandateAlignment.currency,
          overallFitScore: thesis.v5MandateAlignment.overallFitScore,
          alignmentVerdict: thesis.v5MandateAlignment.alignmentVerdict,
          recommendedAction: thesis.v5MandateAlignment.recommendedAction,
          excludedByMandate: thesis.v5MandateAlignment.excludedByMandate,
          exclusionReasons: thesis.v5MandateAlignment.exclusionReasons,
          partnerHeadline: thesis.v5MandateAlignment.partnerHeadline,
          verdictOverrideReason: thesis.v5MandateAlignment.verdictOverrideReason,
          dimensionChecks: thesis.v5MandateAlignment.dimensionChecks,
          tailoredIcFocusPoints: thesis.v5MandateAlignment.tailoredIcFocusPoints,
        }
      : null,
    devilsAdvocateReview: thesis.v5DevilsAdvocate
      ? {
          overallSkepticismScore: thesis.v5DevilsAdvocate.overallSkepticismScore,
          verdictImpact: thesis.v5DevilsAdvocate.verdictImpact,
          fatalFlawsCount: thesis.v5DevilsAdvocate.fatalFlawsCount,
          unresolvedContradictionsCount: thesis.v5DevilsAdvocate.unresolvedContradictionsCount,
          executiveBearSummary: thesis.v5DevilsAdvocate.executiveBearSummary,
          sevenPointChallenge: thesis.v5DevilsAdvocate.sevenPointChallenge,
        }
      : null,
    financialSnapshot: {
      baseTamRetail: msPop
        ? `${sym}${thesis.marketSizing.input.baseMarketRetailValue.toLocaleString()} ${unit}`
        : 'UNKNOWN',
      horizonBaseLeaderSom: msPop
        ? `${sym}${baseScen.somBrandNetRevenue.toLocaleString()} ${unit}`
        : 'UNKNOWN',
      shareSamLikeForLikePct: msPop ? `${baseScen.shareSamLikeForLikePct}%` : 'UNKNOWN',
      contributionMarginPct: uePop ? `${thesis.unitEconomics.contributionMarginPct}%` : 'UNKNOWN',
      ltvToPaidCac:
        uePop && thesis.unitEconomics.input.paidCac > 0
          ? `${thesis.unitEconomics.ltvToPaidCac.toFixed(2)}x`
          : 'UNKNOWN',
      expectedMoic: `${thesis.ventureReturns.expectedMoic.toFixed(2)}x`,
      entryPostMoney: `${sym}${thesis.ventureReturns.input.entryPostMoney} ${unit}`,
    },
    telemetry: thesis.v5Telemetry ?? null,
  };
}

function buildThesisMarkdownExport(
  thesis: ThesisDocument,
  mode: 'full' | 'executive'
): string {
  const summary = buildExecutiveExportSummary(thesis);
  const sym = thesis.rubric.fundParameters.currencySymbol;
  const unit = thesis.rubric.fundParameters.unitLabel;
  const lines: string[] = [];

  lines.push(`# ${thesis.title}`);
  if (thesis.subtitle) {
    lines.push(`*${thesis.subtitle}*`);
  }
  lines.push('');
  lines.push(
    `**Version:** v${thesis.version} | **Prepared:** ${thesis.preparedDate} | **Industry:** ${thesis.industry} | **Geography:** ${thesis.geography}`
  );
  lines.push(
    `**Provenance:** ${thesis.provenance} | **Verdict:** \`${summary.investabilityVerdict}\` | **Conviction:** ${thesis.executiveSummary.convictionLevel}`
  );
  lines.push('');

  // 1. 30-Second Partner Brief
  lines.push('## 1. 30-Second Partner Brief');
  lines.push('');
  lines.push(`> **One-Sentence Hypothesis:** ${summary.thirtySecondPartnerBrief.oneSentenceHypothesis}`);
  lines.push('');
  if (summary.thirtySecondPartnerBrief.whyNowDrivers.length > 0) {
    lines.push('### Why Now Drivers');
    for (const d of summary.thirtySecondPartnerBrief.whyNowDrivers) {
      lines.push(`- **${d.label}** (\`${d.epistemicClass}\`): ${d.detail}`);
    }
    lines.push('');
  }
  lines.push(`- **Structural Catch:** ${summary.thirtySecondPartnerBrief.structuralCatch}`);
  lines.push(`- **Recommended First Move:** ${summary.thirtySecondPartnerBrief.recommendedFirstMove}`);
  lines.push('');

  // 2. Mandate Alignment Fit Score
  lines.push('## 2. Mandate Alignment & Fund DNA Fit Score');
  lines.push('');
  if (thesis.v5MandateAlignment) {
    const ma = thesis.v5MandateAlignment;
    lines.push(
      `**Fund:** ${ma.fundName} | **Mandate Fit Score:** **${ma.overallFitScore}/100** | **Alignment Verdict:** \`${ma.alignmentVerdict}\` | **Recommended Action:** \`${ma.recommendedAction}\``
    );
    lines.push('');
    lines.push(`> ${ma.partnerHeadline}`);
    lines.push('');
    if (ma.excludedByMandate) {
      lines.push(`- **HARD MANDATE EXCLUSION TRIGGERED:** ${ma.exclusionReasons.join('; ')}`);
    }
    if (ma.verdictOverrideReason) {
      lines.push(`- **Verdict Override Note:** ${ma.verdictOverrideReason}`);
    }
    lines.push('');
    lines.push('| Dimension | Status | Score | Weight | Mandate Rule | Observed | Impact |');
    lines.push('|---|---|---:|---:|---|---|---|');
    for (const dim of ma.dimensionChecks) {
      lines.push(
        `| ${escapeMdCell(dim.label)} | \`${dim.status}\` | ${dim.score}/100 | ${dim.weightPct}% | ${escapeMdCell(dim.mandateRule)} | ${escapeMdCell(dim.industryObserved)} | ${escapeMdCell(dim.impactOnVerdict)} |`
      );
    }
    if (ma.tailoredIcFocusPoints.length > 0) {
      lines.push('');
      lines.push('### Tailored IC Focus Points');
      for (const fp of ma.tailoredIcFocusPoints) {
        lines.push(`- ${fp}`);
      }
    }
  } else {
    lines.push(
      `Evaluated under rubric **${thesis.rubric.name}** (${thesis.rubric.fundParameters.fundName}, ${thesis.rubric.fundParameters.stageFocus}, ${thesis.rubric.fundParameters.geographyFocus}, cheque ${sym}${thesis.rubric.fundParameters.checkSize}${unit} @ ${sym}${thesis.rubric.fundParameters.entryPostMoney}${unit} post-money).`
    );
  }
  lines.push('');

  // 3. 7-Point Devil's Advocate Review
  lines.push("## 3. 7-Point Devil's Advocate Review");
  lines.push('');
  if (thesis.v5DevilsAdvocate) {
    const da = thesis.v5DevilsAdvocate;
    lines.push(
      `**Overall Skepticism Score:** **${da.overallSkepticismScore}/100** | **Verdict Impact:** \`${da.verdictImpact}\` | **Fatal Flaws:** ${da.fatalFlawsCount} | **Unresolved Contradictions:** ${da.unresolvedContradictionsCount}`
    );
    lines.push('');
    lines.push(`> **Executive Bear Summary:** ${da.executiveBearSummary}`);
    lines.push('');
    da.sevenPointChallenge.forEach((item, idx) => {
      lines.push(`### ${idx + 1}. ${item.question}`);
      lines.push(
        `- **Severity:** \`${item.severity.toUpperCase()}\` | **Epistemic Class:** \`${item.epistemicClass}\`${item.supportingEvidenceIds.length > 0 ? ` | **Evidence:** ${item.supportingEvidenceIds.map((evId) => `[${evId}]`).join(', ')}` : ''}`
      );
      lines.push(`- **Bear Analysis:** ${item.answer}`);
      lines.push(`- **Disconfirmation Trigger:** ${item.disconfirmationTrigger}`);
      lines.push(`- **Diligence Action:** ${item.mitigationOrDiligenceAction}`);
      lines.push('');
    });
  } else if (thesis.v4Assassination) {
    lines.push(`**Assassination Verdict:** \`${thesis.v4Assassination.investabilityVerdict}\``);
    lines.push('');
    lines.push(thesis.v4Assassination.verdictRationale);
    lines.push('');
  } else {
    lines.push("No Devil's Advocate challenge report recorded on this thesis version.");
    lines.push('');
  }

  // 4. Headline Metrics & Deterministic Financial Snapshot
  lines.push('## 4. Headline Metrics & Deterministic Financial Snapshot');
  lines.push('');
  lines.push('| Metric | Value | Epistemic Tag |');
  lines.push('|---|---|---|');
  for (const hm of thesis.executiveSummary.headlineMetricSummary) {
    lines.push(`| ${escapeMdCell(hm.label)} | ${escapeMdCell(hm.value)} | \`[${hm.tag}]\` |`);
  }
  lines.push(
    `| Base Retail TAM | ${summary.financialSnapshot.baseTamRetail} | \`${summary.financialSnapshot.baseTamRetail === 'UNKNOWN' ? '[U]' : '[I]'}\` |`
  );
  lines.push(
    `| Horizon Base Leader SOM | ${summary.financialSnapshot.horizonBaseLeaderSom} | \`${summary.financialSnapshot.horizonBaseLeaderSom === 'UNKNOWN' ? '[U]' : '[I]'}\` |`
  );
  lines.push(
    `| Pre-Marketing Contribution Margin | ${summary.financialSnapshot.contributionMarginPct} | \`${summary.financialSnapshot.contributionMarginPct === 'UNKNOWN' ? '[U]' : '[A]'}\` |`
  );
  lines.push(
    `| 12m LTV : Paid CAC | ${summary.financialSnapshot.ltvToPaidCac} | \`${summary.financialSnapshot.ltvToPaidCac === 'UNKNOWN' ? '[U]' : '[A]'}\` |`
  );
  lines.push(
    `| Expected Weighted MOIC (${summary.financialSnapshot.entryPostMoney} post) | ${summary.financialSnapshot.expectedMoic} | \`[A]\` |`
  );
  lines.push('');

  if (mode === 'executive') {
    if (thesis.executiveSummary.recommendations.length > 0) {
      lines.push('## 5. Partner Recommendations');
      lines.push('');
      for (const rec of thesis.executiveSummary.recommendations) {
        lines.push(`- ${rec}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }

  if (thesis.v5ResearchDepth?.valueChainLayers.length) {
    lines.push('## 5. Value-Chain Margin Pools & Non-Obvious Insights');
    lines.push('');
    lines.push('| Value Chain Layer | Margin Structure | Incumbent Control | Venture Capture | Structural Insight |');
    lines.push('|---|---|---|---|---|');
    for (const layer of thesis.v5ResearchDepth.valueChainLayers) {
      lines.push(
        `| ${escapeMdCell(layer.layer)} | ${escapeMdCell(layer.typicalMarginStructure)} (\`${layer.marginTag}\`) | \`${layer.incumbentControl}\` | \`${layer.ventureCapturePotential}\` | ${escapeMdCell(layer.structuralInsight)} |`
      );
    }
    if (thesis.v5ResearchDepth.nonObviousInsights.length > 0) {
      lines.push('');
      lines.push('### Non-Obvious Partner Insights');
      for (const noi of thesis.v5ResearchDepth.nonObviousInsights) {
        lines.push(
          `- **${noi.headline}** (\`${noi.epistemicClass}\`): ${noi.nonObviousReality} *Selection Implication:* ${noi.implicationForSelection}`
        );
      }
    }
    lines.push('');
  }

  lines.push('## 6. Screened Startup Universe & Safe Bucket');
  lines.push('');
  if (thesis.companies.length === 0) {
    lines.push('*Zero verified startups indexed in this thesis universe (zero fabricated startups).*');
  } else {
    lines.push('| Company | Stage | Status | Centre Score | Uncertainty Band | Known Weight | Confidence |');
    lines.push('|---|---|---|---:|---|---:|---|');
    for (const c of thesis.companies.slice(0, 15)) {
      lines.push(
        `| ${escapeMdCell(c.companyName)} | ${escapeMdCell(c.stage)} | \`${c.funnelStatus}\` | ${c.centreScore} | [${c.minScore}–${c.maxScore}] | ${c.knownWeightPct}% | ${c.evidenceConfidence} |`
      );
    }
  }
  if (thesis.rankingAnalysis.safeBucket.length > 0) {
    lines.push('');
    lines.push('### Safe Bucket & Re-Entry Triggers');
    for (const sb of thesis.rankingAnalysis.safeBucket) {
      lines.push(`- **${sb.companyName}** *(cut at: ${sb.cutAt})* — Bring-Back Trigger: ${sb.bringBackTrigger}`);
    }
  }
  lines.push('');

  lines.push('## 7. Kill Conditions & Priority VOI Diligence Questions');
  lines.push('');
  if (thesis.centralThesis.falsificationConditions.length > 0) {
    lines.push('### Falsification / Kill Conditions');
    for (const kc of thesis.centralThesis.falsificationConditions) {
      lines.push(`- ${kc}`);
    }
    lines.push('');
  }
  if (thesis.v4InformationValue?.prioritizedQuestions.length) {
    lines.push('### Highest Value-of-Information (VOI) Questions');
    for (const q of thesis.v4InformationValue.prioritizedQuestions.slice(0, 5)) {
      lines.push(
        `- **[VOI ${q.voiScore}]** ${q.question} *(Channel: \`${q.recommendedChannel}\`; Document: ${q.requiredDocument})*`
      );
    }
    lines.push('');
  }

  lines.push(`## 8. Evidence Register (${thesis.evidenceRegister.length} Tracked Items)`);
  lines.push('');
  lines.push('| ID | Tag | Claim | Source | Period |');
  lines.push('|---|---|---|---|---|');
  for (const ev of thesis.evidenceRegister.slice(0, 30)) {
    lines.push(
      `| ${escapeMdCell(ev.id)} | \`[${ev.tag}]\` | ${escapeMdCell(ev.claim)} | ${escapeMdCell(ev.source)} | ${escapeMdCell(ev.period)} |`
    );
  }
  lines.push('');

  if (thesis.v5Telemetry) {
    const t = thesis.v5Telemetry;
    lines.push('## 9. Pipeline Execution Telemetry');
    lines.push('');
    lines.push(
      `- **Total Elapsed:** ${t.totalElapsedMs} ms | **Gateway Mode:** \`${t.gatewayMode}\` | **Cache Hits / Misses:** ${t.cacheHits} / ${t.cacheMisses} | **LLM Calls:** ${t.llmCallsCount} | **Est. Cost:** $${t.estimatedCostUsd.toFixed(4)}`
    );
    if (t.modelsUsed.length > 0) {
      lines.push(`- **Models Used:** ${t.modelsUsed.join(', ')}`);
    }
    lines.push('');
  }

  lines.push('---');
  lines.push(`*${thesis.provenanceDisclaimer}*`);

  return lines.join('\n');
}

async function logThesisExportAudit(
  principal: RequestPrincipal,
  thesis: ThesisDocument,
  format: string,
  fileName: string
): Promise<void> {
  await insertSingleAuditLogRow({
    orgId: principal.orgId,
    actorId: principal.userId,
    actorRole: principal.role,
    action: 'thesis.exported',
    resourceType: 'investment_thesis',
    resourceId: thesis.id,
    details: {
      format,
      fileName,
      version: thesis.version,
      title: thesis.title,
    },
  });
}

async function renderExportResponse(
  principal: RequestPrincipal,
  thesis: ThesisDocument,
  format: string
): Promise<NextResponse> {
  const safeSlug = sanitizeExportFilename(thesis.slug || thesis.id, 'thesis').toLowerCase();

  try {
    switch (format) {
      case 'pdf': {
        const buf = await exportThesisToPdf(thesis);
        const fileName = `${safeSlug}-v${thesis.version}.pdf`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'docx': {
        const buf = await exportThesisToDocx(thesis);
        const fileName = `${safeSlug}-v${thesis.version}.docx`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'pptx': {
        const buf = await exportThesisToPptx(thesis);
        const fileName = `${safeSlug}-v${thesis.version}.pptx`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'xlsx': {
        const buf = await exportThesisToXlsx(thesis);
        const fileName = `${safeSlug}-v${thesis.version}-model.xlsx`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(new Uint8Array(buf), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'csv': {
        const csv = exportThesisUniverseCsv(thesis);
        const fileName = `${safeSlug}-v${thesis.version}-universe.csv`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'md':
      case 'markdown': {
        const md = buildThesisMarkdownExport(thesis, 'full');
        const fileName = `${safeSlug}-v${thesis.version}.md`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(md, {
          status: 200,
          headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'summary':
      case 'executive': {
        const md = buildThesisMarkdownExport(thesis, 'executive');
        const fileName = `${safeSlug}-v${thesis.version}-executive-brief.md`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(md, {
          status: 200,
          headers: {
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      case 'json': {
        const payload = {
          ...thesis,
          executiveExportSummary: buildExecutiveExportSummary(thesis),
        };
        const fileName = `${safeSlug}-v${thesis.version}.json`;
        await logThesisExportAudit(principal, thesis, format, fileName);
        return new NextResponse(JSON.stringify(payload, null, 2), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Cache-Control': 'no-store',
          },
        });
      }
      default:
        return NextResponse.json(
          {
            error: `Unsupported export format "${format}". Supported: pdf, docx, pptx, xlsx, csv, md, markdown, summary, json.`,
          },
          { status: 400 }
        );
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Export generation failed.' },
      { status: 500 }
    );
  }
}

async function handleGET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const cleanId = (id ?? '').trim();
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const format = (searchParams?.get('format') || 'pdf').toLowerCase();
  const principal = await resolvePrincipal(req);

  const thesis = await getOrgThesis(principal, cleanId);
  if (!thesis) {
    return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
  }

  return renderExportResponse(principal, thesis, format);
}

async function handlePOST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = verifySameOriginRequest(req);
  if (!originCheck.ok) {
    return NextResponse.json(
      { error: originCheck.reason || 'Forbidden cross-origin request.' },
      { status: 403 }
    );
  }

  ensureThesisHandlersRegistered();
  const { id } = await context.params;
  const cleanId = (id ?? '').trim();
  if (!cleanId) {
    return NextResponse.json({ error: 'Invalid thesis ID.' }, { status: 400 });
  }

  let body: { format?: string; thesisSnapshot?: ThesisDocument };
  try {
    body = (await req.json()) as { format?: string; thesisSnapshot?: ThesisDocument };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const searchParams =
    req?.nextUrl?.searchParams ?? (req?.url ? new URL(req.url).searchParams : undefined);
  const format = (body.format || searchParams?.get('format') || 'pdf').toLowerCase();
  const principal = await resolvePrincipal(req);

  let thesis = await getOrgThesis(principal, cleanId);
  if (
    !thesis &&
    !principal.authenticated &&
    body.thesisSnapshot &&
    body.thesisSnapshot.id === cleanId &&
    body.thesisSnapshot.orgId === principal.orgId
  ) {
    thesis = body.thesisSnapshot;
  }
  if (!thesis) {
    return NextResponse.json({ error: 'Thesis not found or access denied.' }, { status: 404 });
  }

  return renderExportResponse(principal, thesis, format);
}

export const GET = withPolicy('GET /api/theses/[id]/export', 'demo-read', handleGET);

export const POST = withPolicy('POST /api/theses/[id]/export', 'write', handlePOST);
