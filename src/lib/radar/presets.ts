import type {
  FirmBranding,
  FundWorkspace,
  OutreachNote,
  SourcingMandate,
  StartupCandidateInput,
  TeamMember,
  WebhookConfig,
  WeeklyDigestSchedule,
} from './types';

export interface MandateTemplate {
  id: string;
  label: string;
  badge: string;
  mandate: SourcingMandate;
}

export const MANDATE_TEMPLATES: MandateTemplate[] = [
  {
    id: 'india-consumer-repeat',
    label: 'India Consumer Brands & Repeat Categories',
    badge: 'India · Pre-Seed / Seed',
    mandate: {
      fundName: 'Primary Investment Workspace',
      partnerName: 'Investment Team',
      mandateTitle: 'India Repeat Consumer Brands (Editable Mandate)',
      stageFocus: 'Seed',
      geographyFocus: 'India (India-led, export-optional)',
      thesisStatement:
        'Identify early-stage consumer brands with owned design or formulation IP, >=55% gross margin, verifiable repeat cohort behavior, disciplined channel contribution, and accessible entry valuation.',
      positiveKeywords: [
        'consumable',
        'repeat',
        'gross margin',
        'owned design',
        'formulation',
        'organic',
        'quick-commerce',
        'india',
      ],
      antiThesisExclusions: [
        'dropshipping',
        'white-label',
        'contract manufacturer',
        'discount aggregator',
        'paid-ads-only',
      ],
      minThesisFitScore: 66,
      minVelocityScore: 60,
      targetCheckRange: '₹4 Cr – ₹5 Cr',
    },
  },
  {
    id: 'agentic-vertical-ai',
    label: 'Vertical B2B Software & Regulated Workflows',
    badge: 'US & India · Seed',
    mandate: {
      fundName: 'Primary Investment Workspace',
      partnerName: 'Investment Team',
      mandateTitle: 'Vertical B2B Software & Deterministic Workflows',
      stageFocus: 'Seed',
      geographyFocus: 'US & India',
      thesisStatement:
        'Source pre-consensus technical founders building deterministic, workflow-embedded software in regulated industries (healthcare, fintech, logistics, legal, voice ops) with proprietary data loops and real enterprise pilots.',
      positiveKeywords: [
        'voice agent',
        'workflow',
        'regulated',
        'enterprise',
        'deterministic',
        'ehr',
        'claims',
        'sdk',
        'latency',
        'compliance',
        'telemetry',
        'open-source',
        'api',
        'agentic',
      ],
      antiThesisExclusions: [
        'crypto token',
        'generic chatbot wrapper',
        'prompt marketplace',
        'ai headshot',
        'no-code agency',
        'gambling',
      ],
      minThesisFitScore: 68,
      minVelocityScore: 62,
      targetCheckRange: '$1.5M – $3.5M',
    },
  },
  {
    id: 'oss-devtools-infra',
    label: 'Open-Source DevTools & Cloud Infra',
    badge: 'Global · Pre-Seed / Seed',
    mandate: {
      fundName: 'Primary Investment Workspace',
      partnerName: 'Investment Team',
      mandateTitle: 'Bottom-Up Open-Source Developer Infrastructure',
      stageFocus: 'Seed',
      geographyFocus: 'Global Remote / US / EU / India',
      thesisStatement:
        'Identify high-velocity open-source infrastructure teams (Rust/Go/TypeScript) with rapid GitHub star & contributor acceleration and enterprise self-hosting demand.',
      positiveKeywords: [
        'open-source',
        'rust',
        'kubernetes',
        'observability',
        'sdk',
        'compiler',
        'sandbox',
        'developer',
        'latency',
        'database',
        'postgres',
        'cli',
      ],
      antiThesisExclusions: [
        'generic chatbot wrapper',
        'consulting shop',
        'crypto token',
        'static template pack',
      ],
      minThesisFitScore: 70,
      minVelocityScore: 68,
      targetCheckRange: '$1.0M – $4.0M',
    },
  },
];

export const DEFAULT_MANDATE: SourcingMandate = MANDATE_TEMPLATES[1].mandate;

// STRICT DATA POLICY (Section 3): ZERO fabricated starter startups, fake deals, or fake personas in default workspaces.
export const STARTER_CANDIDATES: StartupCandidateInput[] = [];

export const DEFAULT_WEBHOOK_CONFIG: WebhookConfig = {
  url: '',
  format: 'slack',
  label: 'Partner Sourcing Alerts (Unconfigured)',
};

export const DEFAULT_TEAM_ROSTER: TeamMember[] = [];

export const DEFAULT_DIGEST_SCHEDULE: WeeklyDigestSchedule = {
  enabled: false,
  dayOfWeek: 'Monday',
  timeLocal: '08:00 AM',
  timezone: 'IST (UTC+5:30)',
  recipients: '',
  includeTier2: true,
  includeHypeAudit: true,
};

export const DEFAULT_FIRM_BRANDING: FirmBranding = {
  firmDisplayName: 'ThesisRadar',
  tagline: 'Autonomous Investment Thesis & Startup Sourcing Platform',
  accentBadge: 'V3 · INSTITUTIONAL',
  digestHeaderNote:
    'Add real targets via Autonomous Industry Thesis Generation, Live Public Discovery, or CSV import.',
  reportFooter: 'Prepared on ThesisRadar — Verify all illustrative assumptions against primary filings.',
};

export const SAFFRON_CONSUMER_CANDIDATES: StartupCandidateInput[] = [];

export function createInitialWorkspaces(): FundWorkspace[] {
  return [
    {
      id: 'ws-primary-workspace',
      name: 'Primary Investment Workspace',
      badge: 'Empty Workspace · Ready',
      createdAt: new Date().toISOString(),
      mandate: { ...MANDATE_TEMPLATES[0].mandate },
      candidates: [],
      pipelineStatuses: {},
      dealOwners: {},
      dealNotes: {},
      webhookConfig: { ...DEFAULT_WEBHOOK_CONFIG },
      webhookLogs: [],
    },
  ];
}
