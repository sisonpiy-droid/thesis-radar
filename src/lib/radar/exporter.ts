import type {
  DiscoveryRunResult,
  FirmBranding,
  MeridianIcHandoffPacket,
  OutreachNote,
  PipelineStatus,
  RankedStartupDossier,
  SourcingMandate,
  TeamMember,
} from './types';

export type DigestInput = Pick<
  DiscoveryRunResult,
  | 'runId'
  | 'traceId'
  | 'engineVersion'
  | 'mode'
  | 'providerUsed'
  | 'createdAt'
  | 'mandate'
  | 'deconstructedVectors'
  | 'rankedDossiers'
  | 'summary'
>;

export function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * RFC-4180 CSV escaping with spreadsheet formula-injection neutralization.
 */
export function csvEscape(value: string | number | boolean | undefined | null): string {
  let text = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function tierBadgeLabel(tier: RankedStartupDossier['convictionTier']): string {
  if (tier === 'TIER_1_MEET_NOW') return 'TIER 1 · MEET NOW';
  if (tier === 'TIER_2_WATCHLIST') return 'TIER 2 · WATCHLIST';
  return 'FILTERED · ANTI-THESIS';
}

function timingLabel(window: RankedStartupDossier['timingWindow']): string {
  if (window === 'PRE_CONSENSUS_STEALTH') return 'Pre-Consensus Stealth';
  if (window === 'INFLECTION_POINT') return 'Inflection Point';
  return 'Crowded Consensus';
}

/**
 * Builds Partner-ready Weekly Sourcing Digest in Markdown.
 */
export function buildWeeklyDigestMarkdown(data: DigestInput): string {
  const { mandate, summary, rankedDossiers, createdAt, runId } = data;
  const tier1 = rankedDossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW');
  const tier2 = rankedDossiers.filter((d) => d.convictionTier === 'TIER_2_WATCHLIST');
  const filtered = rankedDossiers.filter((d) => d.convictionTier === 'FILTERED_ANTI_THESIS');

  const lines: string[] = [
    `# ${mandate.fundName} — Weekly Sourcing Radar Digest`,
    `**Mandate:** ${mandate.mandateTitle} (${mandate.stageFocus} · ${mandate.geographyFocus} · Check ${mandate.targetCheckRange})`,
    `**Partner Desk:** ${mandate.partnerName} · **Run:** \`${runId}\` · **Generated:** ${createdAt}`,
    '',
    '## Pipeline Telemetry',
    `- **Total Scanned:** ${summary.totalScanned} startups`,
    `- **Tier 1 (Meet Now):** ${summary.tier1Count} · **Tier 2 (Watchlist):** ${summary.tier2Count} · **Filtered Anti-Thesis:** ${summary.filteredOutCount}`,
    `- **Hype Traps Caught:** ${summary.hypeTrapsCaught} · **Skeptic Re-Rank Triggered:** ${summary.skepticRerankTriggered ? 'Yes' : 'No'}`,
    `- **Average Thesis Fit:** ${summary.avgThesisFit}/100 · **Average Momentum Velocity:** ${summary.avgVelocity}/100`,
    '',
    '## Tier 1 — Immediate Partner Meetings',
  ];

  if (tier1.length === 0) {
    lines.push('_No candidates met Tier 1 conviction thresholds under current mandate filters._', '');
  } else {
    for (const d of tier1) {
      lines.push(
        `### ${d.candidate.companyName} — Conviction ${d.compositeConvictionScore}/100 (${timingLabel(d.timingWindow)})`,
        `- **Profile:** ${d.candidate.sector} · ${d.candidate.stage} · ${d.candidate.geography} · Status: \`${d.pipelineStatus}\``,
        `- **Scores:** Thesis Fit **${d.thesisFitScore}** | Velocity **${d.momentumVelocityScore}** | Pedigree **${d.dimensions.founderPedigree}** | Market Pull **${d.dimensions.marketPull}**`,
        `- **Why Now:** ${d.whyNowSummary}`,
        `- **Cited Signals:** ${d.signals.map((s) => `\`[${s.id}]\` ${s.label}: ${s.evidence}`).join(' ; ')}`,
        `- **Warm-Intro Path (${d.warmIntro.bestPathType}):** ${d.warmIntro.mutualBridgeHint}`,
        `- **Partner Cold Note:** "${d.warmIntro.partnerColdNote}"`,
        `- **IC Diligence Hooks:** ${d.diligenceHooks.join(' | ')}`,
        ''
      );
    }
  }

  lines.push('## Tier 2 — Active Watchlist');
  if (tier2.length === 0) {
    lines.push('_None in watchlist for this run._', '');
  } else {
    lines.push('| Company | Sector | Conviction | Fit | Velocity | Timing | Skeptic Note |');
    lines.push('|---|---|---:|---:|---:|---|---|');
    for (const d of tier2) {
      const note =
        d.hypeTrapFlags.length > 0
          ? d.hypeTrapFlags.join(', ')
          : d.candidate.tractionNote?.slice(0, 72) || 'Monitor next inflection';
      lines.push(
        `| ${d.candidate.companyName} | ${d.candidate.sector} | ${d.compositeConvictionScore} | ${d.thesisFitScore} | ${d.momentumVelocityScore} | ${timingLabel(d.timingWindow)} | ${note} |`
      );
    }
    lines.push('');
  }

  lines.push('## Filtered — Anti-Thesis & Hype-Trap Demotions');
  if (filtered.length === 0) {
    lines.push('_No candidates filtered out._', '');
  } else {
    for (const d of filtered) {
      const reasons = [...d.antiThesisHits.map((h) => `Anti-Thesis: ${h}`), ...d.hypeTrapFlags];
      lines.push(
        `- **${d.candidate.companyName}** (Score ${d.compositeConvictionScore}/100) — ${reasons.length > 0 ? reasons.join(' · ') : 'Below thesis threshold'}`
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Builds a print-ready HTML Weekly Partner Sourcing Digest (`@media print` styled).
 */
export function buildWeeklyDigestHtml(data: DigestInput): string {
  const { mandate, summary, rankedDossiers, createdAt, runId, mode, providerUsed } = data;
  const tier1 = rankedDossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW');
  const tier2 = rankedDossiers.filter((d) => d.convictionTier === 'TIER_2_WATCHLIST');
  const filtered = rankedDossiers.filter((d) => d.convictionTier === 'FILTERED_ANTI_THESIS');

  const tier1Cards =
    tier1.length === 0
      ? `<p class="empty">No candidates cleared Tier 1 Partner Meeting thresholds in this scan.</p>`
      : tier1
          .map(
            (d) => `
      <article class="dossier-card">
        <div class="dossier-head">
          <div>
            <div class="eyebrow">${escapeHtml(d.candidate.sector)} · ${escapeHtml(d.candidate.stage)} · ${escapeHtml(d.candidate.geography)}</div>
            <h3>${escapeHtml(d.candidate.companyName)}</h3>
          </div>
          <div class="score-pill">
            <span class="score-num">${d.compositeConvictionScore}</span>
            <span class="score-lbl">CONVICTION</span>
          </div>
        </div>
        <div class="meta-strip">
          <span><strong>Thesis Fit:</strong> ${d.thesisFitScore}/100</span>
          <span><strong>Velocity:</strong> ${d.momentumVelocityScore}/100</span>
          <span><strong>Pedigree:</strong> ${d.dimensions.founderPedigree}/100</span>
          <span><strong>Market Pull:</strong> ${d.dimensions.marketPull}/100</span>
          <span class="timing-tag">${escapeHtml(timingLabel(d.timingWindow))}</span>
        </div>
        <p class="why-now"><strong>Why Now:</strong> ${escapeHtml(d.whyNowSummary)}</p>
        <div class="signals-list">
          ${d.signals
            .map(
              (s) =>
                `<div class="sig-row"><span class="sig-id">[${escapeHtml(s.id)}]</span> <strong>${escapeHtml(s.label)}:</strong> ${escapeHtml(s.evidence)}</div>`
            )
            .join('')}
        </div>
        <div class="intro-box">
          <div class="intro-head">Warm-Intro Strategy · ${escapeHtml(d.warmIntro.bestPathType)} · Buzzword-Free Verified</div>
          <div class="bridge"><strong>Bridge:</strong> ${escapeHtml(d.warmIntro.mutualBridgeHint)}</div>
          <div class="subject"><strong>Subject:</strong> ${escapeHtml(d.warmIntro.outreachSubject)}</div>
          <blockquote>${escapeHtml(d.warmIntro.partnerColdNote)}</blockquote>
        </div>
        <div class="hooks">
          <strong>IC Diligence Hooks:</strong>
          <ul>${d.diligenceHooks.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
        </div>
      </article>`
          )
          .join('\n');

  const tier2Rows =
    tier2.length === 0
      ? `<tr><td colspan="6" class="empty">No candidates currently on Tier 2 Watchlist.</td></tr>`
      : tier2
          .map(
            (d) => `
        <tr>
          <td><strong>${escapeHtml(d.candidate.companyName)}</strong><br/><span class="muted">${escapeHtml(d.candidate.sector)}</span></td>
          <td>${d.compositeConvictionScore}</td>
          <td>${d.thesisFitScore}</td>
          <td>${d.momentumVelocityScore}</td>
          <td>${escapeHtml(timingLabel(d.timingWindow))}</td>
          <td>${escapeHtml(d.hypeTrapFlags.length > 0 ? d.hypeTrapFlags.join(', ') : d.whyNowSummary.slice(0, 110))}</td>
        </tr>`
          )
          .join('');

  const filteredRows =
    filtered.length === 0
      ? `<tr><td colspan="4" class="empty">No candidates filtered out by Anti-Thesis or Skeptic Loop.</td></tr>`
      : filtered
          .map((d) => {
            const flags = [
              ...d.antiThesisHits.map((h) => `Anti-Thesis: ${h}`),
              ...d.hypeTrapFlags,
            ];
            return `
        <tr>
          <td><strong>${escapeHtml(d.candidate.companyName)}</strong></td>
          <td>${d.compositeConvictionScore}/100</td>
          <td>${d.reRankedBySkeptic ? 'Skeptic Demoted' : 'Off-Mandate'}</td>
          <td>${escapeHtml(flags.length > 0 ? flags.join(' · ') : 'Below thesis alignment cutoff')}</td>
        </tr>`;
          })
          .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(mandate.fundName)} — Weekly Sourcing Digest</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, Roboto, sans-serif;
      background: #f8fafc;
      color: #0f172a;
      line-height: 1.5;
      padding: 32px;
    }
    .sheet {
      max-width: 960px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 36px 40px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.05);
    }
    header {
      border-bottom: 2px solid #0f172a;
      padding-bottom: 18px;
      margin-bottom: 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      flex-wrap: wrap;
    }
    .fund-kicker {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #b45309;
      margin-bottom: 4px;
    }
    h1 { font-size: 24px; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; }
    .subhead { font-size: 13px; color: #475569; margin-top: 4px; }
    .run-meta { text-align: right; font-size: 11px; color: #64748b; font-family: ui-monospace, SFMono-Regular, monospace; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      margin-bottom: 28px;
    }
    .kpi {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 12px;
    }
    .kpi-val { font-size: 22px; font-weight: 800; color: #0f172a; }
    .kpi-val.emerald { color: #047857; }
    .kpi-val.rose { color: #be123c; }
    .kpi-lbl { font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
    h2 {
      font-size: 15px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      color: #1e293b;
      margin: 26px 0 12px;
      padding-bottom: 6px;
      border-bottom: 1px solid #e2e8f0;
    }
    .dossier-card {
      border: 1px solid #cbd5e1;
      border-left: 4px solid #059669;
      border-radius: 8px;
      padding: 18px 20px;
      margin-bottom: 16px;
      break-inside: avoid;
    }
    .dossier-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
    .eyebrow { font-size: 11px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em; }
    .dossier-card h3 { font-size: 19px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .score-pill {
      background: #0f172a;
      color: #ffffff;
      border-radius: 8px;
      padding: 6px 12px;
      text-align: center;
      min-width: 84px;
    }
    .score-num { display: block; font-size: 20px; font-weight: 800; line-height: 1.1; color: #34d399; }
    .score-lbl { font-size: 9px; letter-spacing: 0.08em; color: #cbd5e1; }
    .meta-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      font-size: 12px;
      color: #334155;
      margin: 10px 0 12px;
      padding: 8px 10px;
      background: #f8fafc;
      border-radius: 6px;
    }
    .timing-tag {
      margin-left: auto;
      font-weight: 700;
      color: #0369a1;
      background: #e0f2fe;
      padding: 1px 8px;
      border-radius: 999px;
    }
    .why-now { font-size: 13.5px; color: #1e293b; margin-bottom: 10px; }
    .signals-list {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      margin-bottom: 12px;
      font-size: 12px;
    }
    .sig-row { margin-bottom: 4px; color: #334155; }
    .sig-row:last-child { margin-bottom: 0; }
    .sig-id { font-family: ui-monospace, monospace; font-weight: 700; color: #0f766e; }
    .intro-box {
      background: #fffbeb;
      border: 1px solid #fde68a;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 10px;
      font-size: 12.5px;
    }
    .intro-head { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #92400e; margin-bottom: 4px; }
    .bridge, .subject { color: #334155; margin-bottom: 4px; }
    blockquote {
      margin-top: 6px;
      padding-left: 10px;
      border-left: 3px solid #d97706;
      color: #0f172a;
      font-style: italic;
    }
    .hooks { font-size: 12px; color: #334155; }
    .hooks ul { margin-left: 18px; margin-top: 4px; }
    .hooks li { margin-bottom: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 12px; }
    th, td { text-align: left; padding: 9px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #475569; background: #f8fafc; }
    .muted { color: #64748b; font-size: 11px; }
    .empty { color: #64748b; font-style: italic; font-size: 13px; padding: 10px 0; }
    footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { box-shadow: none; border: none; padding: 12px; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header>
      <div>
        <div class="fund-kicker">${escapeHtml(mandate.fundName)} · Weekly Partner Sourcing Digest</div>
        <h1>${escapeHtml(mandate.mandateTitle)}</h1>
        <div class="subhead">${escapeHtml(mandate.stageFocus)} · ${escapeHtml(mandate.geographyFocus)} · Target Check ${escapeHtml(mandate.targetCheckRange)} · Desk: ${escapeHtml(mandate.partnerName)}</div>
      </div>
      <div class="run-meta">
        <div>Run ID: ${escapeHtml(runId)}</div>
        <div>Mode: ${escapeHtml(mode)} (${escapeHtml(providerUsed)})</div>
        <div>Generated: ${escapeHtml(createdAt)}</div>
      </div>
    </header>

    <section class="kpi-grid">
      <div class="kpi"><div class="kpi-val">${summary.totalScanned}</div><div class="kpi-lbl">Scanned</div></div>
      <div class="kpi"><div class="kpi-val emerald">${summary.tier1Count}</div><div class="kpi-lbl">Tier 1 Meet Now</div></div>
      <div class="kpi"><div class="kpi-val">${summary.tier2Count}</div><div class="kpi-lbl">Tier 2 Watchlist</div></div>
      <div class="kpi"><div class="kpi-val rose">${summary.hypeTrapsCaught}</div><div class="kpi-lbl">Hype Traps Caught</div></div>
      <div class="kpi"><div class="kpi-val">${summary.avgThesisFit}</div><div class="kpi-lbl">Avg Thesis Fit</div></div>
    </section>

    <h2>Tier 1 · Immediate Partner Meetings</h2>
    ${tier1Cards}

    <h2>Tier 2 · Active Watchlist</h2>
    <table>
      <thead>
        <tr><th>Startup</th><th>Score</th><th>Fit</th><th>Velocity</th><th>Timing</th><th>Watchlist Rationale</th></tr>
      </thead>
      <tbody>${tier2Rows}</tbody>
    </table>

    <h2>Filtered · Anti-Thesis &amp; Hype-Trap Audit Log</h2>
    <table>
      <thead>
        <tr><th>Startup</th><th>Score</th><th>Action</th><th>Exclusion / Hype Reason</th></tr>
      </thead>
      <tbody>${filteredRows}</tbody>
    </table>

    <footer>
      <span>ThesisRadar Autonomous VC Sourcing Engine v${escapeHtml(data.engineVersion)}</span>
      <span>Trace ID: ${escapeHtml(data.traceId)}</span>
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Generates an Affinity / Airtable VC CRM import CSV.
 */
export function buildAffinityCrmCsv(
  dossiers: RankedStartupDossier[],
  mandate: SourcingMandate
): string {
  const headers = [
    'Organization Name',
    'Website',
    'GitHub Repo',
    'Conviction Tier',
    'Pipeline Status',
    'Composite Score',
    'Thesis Fit Score',
    'Momentum Velocity Score',
    'Timing Window',
    'Stage',
    'Sector',
    'Geography',
    'Founder Pedigree Score',
    'Product Velocity Score',
    'Market Pull Score',
    'Hype Trap Flags',
    'Anti-Thesis Hits',
    'Re-Ranked By Skeptic',
    'Best Intro Path',
    'Mutual Bridge Hint',
    'Partner Outreach Subject',
    'Cited Signals',
    'Why Now Summary',
    'Mandate Title',
  ];

  const rows = dossiers.map((d) => [
    d.candidate.companyName,
    d.candidate.websiteUrl ?? '',
    d.candidate.githubRepo ?? '',
    tierBadgeLabel(d.convictionTier),
    d.pipelineStatus,
    d.compositeConvictionScore,
    d.thesisFitScore,
    d.momentumVelocityScore,
    d.timingWindow,
    d.candidate.stage,
    d.candidate.sector,
    d.candidate.geography,
    d.dimensions.founderPedigree,
    d.dimensions.productVelocity,
    d.dimensions.marketPull,
    d.hypeTrapFlags.join('; '),
    d.antiThesisHits.join('; '),
    d.reRankedBySkeptic ? 'YES' : 'NO',
    d.warmIntro.bestPathType,
    d.warmIntro.mutualBridgeHint,
    d.warmIntro.outreachSubject,
    d.warmIntro.citedSignalIds.join(', '),
    d.whyNowSummary,
    mandate.mandateTitle,
  ]);

  return [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ].join('\n');
}

/**
 * Builds crisp Slack mrkdwn alert summary for #deal-sourcing.
 */
export function buildSlackAlertMarkdown(
  dossiers: RankedStartupDossier[],
  mandate: SourcingMandate,
  summary: DiscoveryRunResult['summary']
): string {
  const tier1 = dossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW');
  const lines: string[] = [
    `*[ThesisRadar] ${mandate.fundName} · ${mandate.mandateTitle}*`,
    `Scanned *${summary.totalScanned}* startups → *${summary.tier1Count} Tier 1 Meet Now* | *${summary.tier2Count} Watchlist* | *${summary.hypeTrapsCaught} Hype Traps Caught*`,
    '',
  ];

  for (const d of tier1.slice(0, 5)) {
    const topSignals = d.signals
      .slice(0, 2)
      .map((s) => `[${s.id}] ${s.label}`)
      .join(' · ');
    lines.push(
      `• *${d.candidate.companyName}* (${d.compositeConvictionScore}/100 · ${timingLabel(d.timingWindow)}) — Fit ${d.thesisFitScore} / Vel ${d.momentumVelocityScore} | ${topSignals} | Intro: _${d.warmIntro.bestPathType}_`
    );
  }

  if (summary.skepticRerankTriggered) {
    const demoted = dossiers.filter((d) => d.reRankedBySkeptic).map((d) => d.candidate.companyName);
    lines.push('', `_Skeptic Guard demoted/filtered:_ ${demoted.join(', ')}`);
  }

  return lines.join('\n');
}

/**
 * Formats outbound webhook JSON for Slack Block Kit, Affinity CRM, or Airtable REST API.
 */
export function buildWebhookPayload(
  format: 'slack' | 'affinity' | 'airtable',
  params: {
    mandate: SourcingMandate;
    dossiers: RankedStartupDossier[];
    summary?: DiscoveryRunResult['summary'];
    runId?: string;
  }
): Record<string, unknown> {
  const { mandate, dossiers, runId } = params;
  const tier1 = dossiers.filter((d) => d.convictionTier === 'TIER_1_MEET_NOW');
  const summary: DiscoveryRunResult['summary'] = params.summary ?? {
    totalScanned: dossiers.length,
    tier1Count: tier1.length,
    tier2Count: dossiers.filter((d) => d.convictionTier === 'TIER_2_WATCHLIST').length,
    filteredOutCount: dossiers.filter((d) => d.convictionTier === 'FILTERED_ANTI_THESIS').length,
    hypeTrapsCaught: dossiers.filter((d) => d.hypeTrapFlags.length > 0).length,
    skepticRerankTriggered: dossiers.some((d) => d.reRankedBySkeptic),
    avgThesisFit:
      dossiers.length > 0
        ? Math.round(dossiers.reduce((a, b) => a + b.thesisFitScore, 0) / dossiers.length)
        : 0,
    avgVelocity:
      dossiers.length > 0
        ? Math.round(dossiers.reduce((a, b) => a + b.momentumVelocityScore, 0) / dossiers.length)
        : 0,
    sourceMix: [],
  };

  if (format === 'slack') {
    const blocks: Array<Record<string, unknown>> = [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `ThesisRadar · ${mandate.fundName} Deal Sourcing Alert`,
          emoji: true,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Mandate:* ${mandate.mandateTitle} (${mandate.stageFocus} · ${mandate.geographyFocus})\n*Scanned:* ${summary.totalScanned} · *Tier 1:* ${summary.tier1Count} · *Watchlist:* ${summary.tier2Count} · *Hype Traps Caught:* ${summary.hypeTrapsCaught}`,
        },
      },
      { type: 'divider' },
    ];

    for (const d of tier1.slice(0, 5)) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*${d.candidate.companyName}* — Conviction *${d.compositeConvictionScore}/100* (${timingLabel(d.timingWindow)})\n${d.whyNowSummary}\n_Warm Intro (${d.warmIntro.bestPathType}):_ ${d.warmIntro.mutualBridgeHint}`,
        },
        fields: [
          { type: 'mrkdwn', text: `*Thesis Fit:* ${d.thesisFitScore}/100` },
          { type: 'mrkdwn', text: `*Velocity:* ${d.momentumVelocityScore}/100` },
        ],
      });
    }

    blocks.push({
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `ThesisRadar v1.0.0 · Run \`${runId ?? 'manual'}\` · Skeptic Re-Rank: ${summary.skepticRerankTriggered ? 'Triggered' : 'Clean'}`,
        },
      ],
    });

    return {
      text: buildSlackAlertMarkdown(dossiers, mandate, summary),
      blocks,
    };
  }

  if (format === 'affinity') {
    return {
      source: 'thesis-radar',
      schema: 'affinity-list-entries-v1',
      runId: runId ?? 'manual',
      generatedAt: new Date().toISOString(),
      fundName: mandate.fundName,
      mandateTitle: mandate.mandateTitle,
      entries: dossiers.map((d) => ({
        organization: {
          name: d.candidate.companyName,
          domain: d.candidate.websiteUrl ?? null,
          github_repo: d.candidate.githubRepo ?? null,
        },
        fields: {
          conviction_tier: d.convictionTier,
          pipeline_status: d.pipelineStatus,
          composite_conviction_score: d.compositeConvictionScore,
          thesis_fit_score: d.thesisFitScore,
          momentum_velocity_score: d.momentumVelocityScore,
          timing_window: d.timingWindow,
          re_ranked_by_skeptic: d.reRankedBySkeptic,
          hype_trap_flags: d.hypeTrapFlags,
          anti_thesis_hits: d.antiThesisHits,
          best_intro_path: d.warmIntro.bestPathType,
          mutual_bridge_hint: d.warmIntro.mutualBridgeHint,
        },
        note: {
          subject: d.warmIntro.outreachSubject,
          why_now: d.whyNowSummary,
          partner_cold_note: d.warmIntro.partnerColdNote,
          cited_signals: d.warmIntro.citedSignalIds,
        },
      })),
    };
  }

  // Airtable REST records format
  return {
    records: dossiers.slice(0, 10).map((d) => ({
      fields: {
        Company: d.candidate.companyName,
        Website: d.candidate.websiteUrl ?? '',
        GitHub: d.candidate.githubRepo ?? '',
        Tier: tierBadgeLabel(d.convictionTier),
        'Pipeline Status': d.pipelineStatus,
        'Conviction Score': d.compositeConvictionScore,
        'Thesis Fit': d.thesisFitScore,
        'Momentum Velocity': d.momentumVelocityScore,
        'Timing Window': d.timingWindow,
        Sector: d.candidate.sector,
        Stage: d.candidate.stage,
        Geography: d.candidate.geography,
        'Skeptic Re-Ranked': d.reRankedBySkeptic,
        'Hype Flags': d.hypeTrapFlags.join(', '),
        'Anti-Thesis Hits': d.antiThesisHits.join(', '),
        'Intro Path': d.warmIntro.bestPathType,
        'Why Now': d.whyNowSummary,
        'Partner Cold Note': d.warmIntro.partnerColdNote,
      },
    })),
  };
}

/**
 * Builds a clean, pre-formatted MeridianVC Investment Committee (IC) Handoff Packet JSON
 * for startups that have advanced to PARTNER_MEETING or SENT_TO_IC.
 */
export function buildMeridianIcHandoffPacket(params: {
  dossier: RankedStartupDossier;
  pipelineStatus: PipelineStatus;
  mandate: SourcingMandate;
  workspaceId: string;
  workspaceName: string;
  partnerOwner: TeamMember | null;
  notes: OutreachNote[];
  firmBranding?: FirmBranding;
}): MeridianIcHandoffPacket {
  const {
    dossier,
    pipelineStatus,
    mandate,
    workspaceId,
    workspaceName,
    partnerOwner,
    notes,
    firmBranding,
  } = params;

  return {
    schema: 'meridian-vc-ic-handoff-v1',
    source: 'ThesisRadar',
    exportedAt: new Date().toISOString(),
    firm: {
      firmDisplayName: firmBranding?.firmDisplayName || mandate.fundName,
      reportFooter:
        firmBranding?.reportFooter ||
        'Confidential — Prepared for Investment Committee Diligence',
    },
    workspace: {
      id: workspaceId,
      name: workspaceName,
      fundName: mandate.fundName,
      mandateTitle: mandate.mandateTitle,
      stageFocus: mandate.stageFocus,
      geographyFocus: mandate.geographyFocus,
      targetCheckRange: mandate.targetCheckRange,
    },
    deal: {
      id: dossier.id,
      companyName: dossier.candidate.companyName,
      websiteUrl: dossier.candidate.websiteUrl,
      githubRepo: dossier.candidate.githubRepo,
      sector: dossier.candidate.sector,
      stage: dossier.candidate.stage,
      geography: dossier.candidate.geography,
      foundedYear: dossier.candidate.foundedYear,
      pipelineStatus,
      convictionTier: dossier.convictionTier,
      timingWindow: dossier.timingWindow,
      partnerOwner,
    },
    scoring: {
      compositeConvictionScore: dossier.compositeConvictionScore,
      thesisFitScore: dossier.thesisFitScore,
      momentumVelocityScore: dossier.momentumVelocityScore,
      dimensions: dossier.dimensions,
      sparkline6m: dossier.sparkline6m,
      reRankedBySkeptic: dossier.reRankedBySkeptic,
      hypeTrapFlags: dossier.hypeTrapFlags,
      antiThesisHits: dossier.antiThesisHits,
    },
    diligenceBrief: {
      whyNowSummary: dossier.whyNowSummary,
      founderSummary: dossier.candidate.founderSummary,
      priorCompanies: dossier.candidate.priorCompanies,
      pitchDescription: dossier.candidate.pitchDescription,
      tractionNote: dossier.candidate.tractionNote,
      pricingSignal: dossier.candidate.pricingSignal,
      icDiligenceHooks: dossier.diligenceHooks,
      citedSignals: dossier.signals,
      liveHarvest: dossier.liveHarvest,
    },
    warmIntroStrategy: dossier.warmIntro,
    collaborativeNotes: notes,
  };
}
