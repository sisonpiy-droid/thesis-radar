// Shared TypeScript contract for ThesisRadar — Autonomous VC Sourcing & Stealth Discovery Engine

export type LlmProvider = 'local' | 'gemini' | 'openai' | 'anthropic';
export type SourcingStage = 'Pre-Seed' | 'Seed' | 'Series A' | 'Series B';
export type PipelineStatus =
  | 'DISCOVERED'
  | 'CONTACTED'
  | 'INTRO_REQUESTED'
  | 'PARTNER_MEETING'
  | 'SENT_TO_IC'
  | 'PASSED';

export type ConvictionTier = 'TIER_1_MEET_NOW' | 'TIER_2_WATCHLIST' | 'FILTERED_ANTI_THESIS';
export type TimingWindow = 'PRE_CONSENSUS_STEALTH' | 'INFLECTION_POINT' | 'CROWDED_CONSENSUS';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey?: string;
  model?: string;
}

export interface SourcingMandate {
  fundName: string;
  partnerName: string;
  mandateTitle: string;
  stageFocus: SourcingStage;
  geographyFocus: string;
  thesisStatement: string;
  positiveKeywords: string[];
  antiThesisExclusions: string[];
  minThesisFitScore: number; // Default 70
  minVelocityScore: number; // Default 65
  targetCheckRange: string;
}

export interface StartupCandidateInput {
  id: string;
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string; // e.g., "vercel/ai" or full URL
  sector: string;
  stage: SourcingStage;
  geography: string;
  foundedYear: number;
  founderSummary: string;
  priorCompanies: string[]; // e.g., ["Stripe", "IIT Bombay", "Razorpay"]
  pitchDescription: string;
  githubStars?: number;
  githubStarGrowth30dPct?: number;
  weeklyCommits?: number;
  hiringRolesOpen?: number;
  hiringVelocityPct?: number;
  pricingSignal?: string;
  tractionNote?: string;
  sourceChannel: 'github' | 'live-web' | 'stealth-departure' | 'hiring-spike' | 'csv-import';
}

export interface LiveHarvestResult {
  companyName: string;
  websiteFetched: boolean;
  websiteUrl?: string;
  websiteTitle?: string;
  websiteMeta?: string;
  websiteSignals: string[];
  githubFetched: boolean;
  githubRepo?: string;
  githubStars?: number;
  githubForks?: number;
  githubOpenIssues?: number;
  githubLanguage?: string;
  githubPushedAt?: string;
  latencyMs: number;
  note: string;
}

export interface SourcingSignalCitation {
  id: string; // S1, S2...
  channel: 'github' | 'live-web' | 'founder-graph' | 'hiring' | 'market-timing';
  label: string;
  evidence: string;
  weightDelta: number;
}

export interface SignalDimensionScores {
  founderPedigree: number; // 0-100
  productVelocity: number;
  marketPull: number;
  thesisAlignment: number;
}

export interface WarmIntroPlan {
  bestPathType: 'ALUMNI_OPERATOR' | 'ANGEL_COINVESTOR' | 'OSS_COMMUNITY' | 'DIRECT_PARTNER_NOTE';
  mutualBridgeHint: string;
  outreachSubject: string;
  partnerColdNote: string;
  citedSignalIds: string[];
  buzzwordCheckPassed: boolean;
}

export interface RankedStartupDossier {
  id: string;
  candidate: StartupCandidateInput;
  liveHarvest?: LiveHarvestResult;
  thesisFitScore: number; // 0-100
  momentumVelocityScore: number; // 0-100
  compositeConvictionScore: number; // 0-100
  dimensions: SignalDimensionScores;
  timingWindow: TimingWindow;
  convictionTier: ConvictionTier;
  hypeTrapFlags: string[];
  antiThesisHits: string[];
  reRankedBySkeptic: boolean;
  signals: SourcingSignalCitation[];
  whyNowSummary: string;
  diligenceHooks: string[];
  warmIntro: WarmIntroPlan;
  pipelineStatus: PipelineStatus;
  sparkline6m: number[]; // 6-month composite momentum index (0-100)
}

export interface TraceSpan {
  spanId: string;
  nodeName: string;
  agent: string;
  startOffsetMs: number;
  durationMs: number;
  tokensEstimate: number;
  costUsd: number;
  status: 'ok' | 'retry' | 'warn';
  summary: string;
  payloadPreview: Record<string, unknown>;
}

export interface DiscoveryRunResult {
  runId: string;
  traceId: string;
  engineVersion: string;
  mode: 'local-signal-engine' | 'live-llm';
  providerUsed: string;
  createdAt: string;
  mandate: SourcingMandate;
  deconstructedVectors: {
    positiveVectors: string[];
    antiThesisGuards: string[];
    targetStage: SourcingStage;
    targetGeo: string;
  };
  rankedDossiers: RankedStartupDossier[];
  summary: {
    totalScanned: number;
    tier1Count: number;
    tier2Count: number;
    filteredOutCount: number;
    hypeTrapsCaught: number;
    skepticRerankTriggered: boolean;
    avgThesisFit: number;
    avgVelocity: number;
    sourceMix: Array<{ channel: string; count: number }>;
  };
  weeklyDigestMarkdown: string;
  weeklyDigestHtml: string;
  affinityCrmCsv: string;
  slackAlertMarkdown: string;
  spans: TraceSpan[];
  totalLatencyMs: number;
  totalTokensEstimate: number;
  totalCostUsd: number;
}

export interface AblationArm {
  id: string;
  label: string;
  subtitle: string;
  casesEvaluated: number;
  precisionAt5Pct: number;
  hypeRejectionPct: number;
  antiThesisCatchPct: number;
  citationGroundingPct: number;
  avgLatencyMs: number;
}

export interface EvalCaseRow {
  id: string;
  name: string;
  category: 'pre-consensus-gem' | 'hype-trap' | 'anti-thesis' | 'live-harvest' | 'outreach-grounding';
  passed: boolean;
  expected: string;
  observed: string;
  latencyMs: number;
}

export interface EvalReport {
  generatedAt: string;
  engineVersion: string;
  totalCases: number;
  passedCases: number;
  passRatePct: number;
  ablationStudy: AblationArm[];
  cases: EvalCaseRow[];
}

export interface WebhookConfig {
  url: string;
  format: 'slack' | 'affinity' | 'airtable';
  label: string;
}

export interface WebhookDeliveryLog {
  id: string;
  timestamp: string;
  url: string;
  format: 'slack' | 'affinity' | 'airtable';
  dryRun: boolean;
  ok: boolean;
  httpStatus: number;
  message: string;
}

export type TeamRole =
  | 'Managing Partner'
  | 'General Partner'
  | 'Principal'
  | 'Associate'
  | 'Scout';

export interface TeamMember {
  id: string;
  name: string;
  role: TeamRole;
  initials: string;
  email: string;
}

export type OutreachNoteKind = 'outreach' | 'meeting' | 'diligence' | 'ic-prep';

export interface OutreachNote {
  id: string;
  authorId: string;
  authorName: string;
  authorInitials: string;
  timestamp: string;
  text: string;
  kind: OutreachNoteKind;
}

export interface WeeklyDigestSchedule {
  enabled: boolean;
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  timeLocal: string;
  timezone: string;
  recipients: string;
  includeTier2: boolean;
  includeHypeAudit: boolean;
}

export interface FirmBranding {
  firmDisplayName: string;
  tagline: string;
  accentBadge: string;
  digestHeaderNote: string;
  reportFooter: string;
}

export interface FundWorkspace {
  id: string;
  name: string;
  badge: string;
  createdAt: string;
  mandate: SourcingMandate;
  candidates: StartupCandidateInput[];
  pipelineStatuses: Record<string, PipelineStatus>;
  dealOwners: Record<string, string>;
  dealNotes: Record<string, OutreachNote[]>;
  webhookConfig: WebhookConfig;
  webhookLogs: WebhookDeliveryLog[];
}

export interface LaunchChecklistProgress {
  configuredMandate: boolean;
  scoutedOrScanned: boolean;
  assignedOwner: boolean;
  movedDeal: boolean;
}

export interface MeridianIcHandoffPacket {
  schema: 'meridian-vc-ic-handoff-v1';
  source: 'ThesisRadar';
  exportedAt: string;
  firm: {
    firmDisplayName: string;
    reportFooter: string;
  };
  workspace: {
    id: string;
    name: string;
    fundName: string;
    mandateTitle: string;
    stageFocus: SourcingStage;
    geographyFocus: string;
    targetCheckRange: string;
  };
  deal: {
    id: string;
    companyName: string;
    websiteUrl?: string;
    githubRepo?: string;
    sector: string;
    stage: SourcingStage;
    geography: string;
    foundedYear: number;
    pipelineStatus: PipelineStatus;
    convictionTier: ConvictionTier;
    timingWindow: TimingWindow;
    partnerOwner: TeamMember | null;
  };
  scoring: {
    compositeConvictionScore: number;
    thesisFitScore: number;
    momentumVelocityScore: number;
    dimensions: SignalDimensionScores;
    sparkline6m: number[];
    reRankedBySkeptic: boolean;
    hypeTrapFlags: string[];
    antiThesisHits: string[];
  };
  diligenceBrief: {
    whyNowSummary: string;
    founderSummary: string;
    priorCompanies: string[];
    pitchDescription: string;
    tractionNote?: string;
    pricingSignal?: string;
    icDiligenceHooks: string[];
    citedSignals: SourcingSignalCitation[];
    liveHarvest?: LiveHarvestResult;
  };
  warmIntroStrategy: WarmIntroPlan;
  collaborativeNotes: OutreachNote[];
}
