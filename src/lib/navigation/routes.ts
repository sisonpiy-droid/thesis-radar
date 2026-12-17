import type { ActiveView } from '@/components/CommandPalette';
import type { LibraryMode } from '@/components/ResearchLibraryView';

export interface BreadcrumbCrumb {
  label: string;
  href?: string;
}

export interface ParsedAppRoute {
  view: ActiveView;
  libraryMode: LibraryMode;
  thesisId: string | null;
  readerTab: string | null;
  sauceIndustry: string | null;
  sauceTab: string | null;
  companyId: string | null;
  companyName: string | null;
  dealId: string | null;
  modelId: string | null;
  packId: string | null;
}

export interface RouteMeta {
  path: string;
  title: string;
  section: string;
  subtitle: string;
}

export const VIEW_ROUTE_META: Record<ActiveView, RouteMeta> = {
  home: {
    path: '/dashboard',
    title: 'Overview',
    section: 'Workspace',
    subtitle: 'Institutional research command desk & live thesis stream',
  },
  sauce: {
    path: '/sauce',
    title: 'Sauce.vc Desk',
    section: 'Workspace',
    subtitle: 'Dedicated Sauce Ventures India consumer brands workspace',
  },
  'demand-gaps': {
    path: '/demand-gaps',
    title: 'Demand Gaps',
    section: 'Workspace',
    subtitle: 'Pockets of underserved demand across consumer brands, mobile and SMB AI',
  },
  industries: {
    path: '/industries',
    title: 'Industries',
    section: 'Workspace',
    subtitle: 'Curated & generated sector intelligence coverage',
  },
  'new-thesis': {
    path: '/thesis/create',
    title: 'Create Thesis',
    section: 'Investment Thesis',
    subtitle: '5-step autonomous institutional research configurator',
  },
  library: {
    path: '/thesis',
    title: 'Thesis Library',
    section: 'Investment Thesis',
    subtitle: 'Private workspace theses, reference cases & comparison matrix',
  },
  reader: {
    path: '/thesis',
    title: 'Investment Thesis',
    section: 'Investment Thesis',
    subtitle: '25-section IC-grade research memo, financial lab & red-team audit',
  },
  'research-workspace': {
    path: '/thesis/research',
    title: 'Live Research',
    section: 'Research',
    subtitle: 'Dynamic plans, multi-source runs & evidence graph lineage',
  },
  tracker: {
    path: '/thesis/tracker',
    title: 'Thesis Tracker',
    section: 'Thesis Tracker (Hero)',
    subtitle: 'Flagship thesis tracking, falsification gates, catalysts & conviction history',
  },
  'commercial-signals': {
    path: '/commercial-signals',
    title: 'Commercial Signal Radar',
    section: 'Product Modules',
    subtitle: 'India consumer marketplace, Q-commerce, brand activity & regulatory traction signals',
  },
  'deal-intelligence': {
    path: '/deal-intelligence',
    title: 'Deal Intelligence',
    section: 'Product Modules',
    subtitle: 'Document-driven Deal Rooms: pitch deck, MIS & call notes extraction, reconciliation & pre-read',
  },
  'financial-modelling': {
    path: '/financial-modelling',
    title: 'IC Financial Modelling',
    section: 'Product Modules',
    subtitle: 'Transparent VC ownership, dilution, Bear/Base/Bull exit scenarios, MOIC, IRR & formula XLSX',
  },
  'ic-pack': {
    path: '/ic-pack',
    title: 'IC Pack & Exports',
    section: 'Product Modules',
    subtitle: 'Decision-ready 1-page Pre-Read PDF, 10-slide IC Deck PPTX & formula Excel workbooks',
  },
  security: {
    path: '/security',
    title: 'Security & Trust Centre',
    section: 'Administration',
    subtitle: 'Verified multi-tenant isolation, RBAC, ACLs, encryption posture, AI disclosures & audit logs',
  },
  'company-profiles': {
    path: '/companies',
    title: 'Startup Discovery',
    section: 'Startups',
    subtitle: 'Living company profiles, 5-axis evidence scores & watchlist',
  },
  radar: {
    path: '/companies/radar',
    title: 'Discovery Radar',
    section: 'Startups',
    subtitle: '4-quadrant mandate fit × velocity matrix & ranked dossiers',
  },
  scout: {
    path: '/companies/scout',
    title: 'Live Scout & CSV',
    section: 'Startups',
    subtitle: 'Direct URL / GitHub target scouting & associate batch import',
  },
  pipeline: {
    path: '/companies/pipeline',
    title: 'Pipeline CRM',
    section: 'Startups',
    subtitle: 'Deal stages, partner ownership, outreach notes & IC handoff',
  },
  'fund-dna': {
    path: '/fund-dna',
    title: 'Fund DNA',
    section: 'Mandate & Evaluation',
    subtitle: '23-parameter fund economics, exclusions & visual ranking sandbox',
  },
  rubrics: {
    path: '/fund-dna/rubrics',
    title: 'Rubric Studio',
    section: 'Mandate & Evaluation',
    subtitle: '7-criterion weights, hard gates & mandate PDF extraction',
  },
  backtest: {
    path: '/fund-dna/backtest',
    title: 'Backtest Lab',
    section: 'Mandate & Evaluation',
    subtitle: 'Point-in-time retrospective evaluation (Recall@K & Precision@K)',
  },
  studio: {
    path: '/fund-dna/studio',
    title: 'Sourcing Studio',
    section: 'Mandate & Evaluation',
    subtitle: 'Thesis compiler, portfolio overlap & MeridianVC handoff sync',
  },
  evals: {
    path: '/evaluation',
    title: 'AI Trust & Evals',
    section: 'Mandate & Evaluation',
    subtitle: 'Ablation benchmarks, grounding audits & hype-filter telemetry',
  },
  providers: {
    path: '/providers',
    title: 'Providers & Sources',
    section: 'Platform',
    subtitle: 'Live AI gateway, search providers & database readiness',
  },
  sources: {
    path: '/sources',
    title: 'Source Probe',
    section: 'Platform',
    subtitle: 'Public live adapters vs private licensed registry coverage',
  },
  integrations: {
    path: '/integrations',
    title: 'Webhooks & CRM',
    section: 'Platform',
    subtitle: 'SSRF-guarded Slack, Affinity & Airtable sourcing alerts',
  },
  architecture: {
    path: '/architecture',
    title: 'Architecture',
    section: 'Platform',
    subtitle: '7-agent deterministic research & verification schematic',
  },
  settings: {
    path: '/settings',
    title: 'Settings',
    section: 'Platform',
    subtitle: 'Workspaces, team roster, digest schedule & model preferences',
  },
  guide: {
    path: '/guide',
    title: 'Playbook & Guide',
    section: 'Platform',
    subtitle: 'Workspace launch checklist & Monday IC research workflow',
  },
};

export const READER_TAB_LABELS: Record<string, string> = {
  executive: 'Executive Memo',
  financials: 'Financial Lab',
  companies: 'Startup Funnel',
  assassination: "Devil's Advocate",
  voi: 'Information Value',
  redteam: 'Red-Team Q&A',
  evidence: 'Evidence Ledger',
  versions: 'Version History',
  icprep: 'IC Prep Pack',
  handoff: 'MeridianVC Handoff',
};

export const SAUCE_TAB_LABELS: Record<string, string> = {
  home: 'Command Center',
  report: 'Sauce Report',
  research: 'Deep Research',
  overview: 'Overview',
  fit: 'Fit with Sauce',
  hesitations: 'Four Hesitations',
  thesis: 'Thesis & Tests',
  dash: 'Charts & Calculators',
  gdash: 'Charts & Calculators',
  market: 'Market Headroom',
  growth: "What's Growing",
  plays: 'Which Play Wins',
  gtm: 'Go-to-Market',
  pipeline: '21-Startup Screen',
  proof: 'Proof & Right to Win',
  v3: 'Investment Call & Gates',
  decide: 'PLAY Scorecard',
  returns: 'Returns & Exit',
  risks: 'Risks & Limits',
  method: 'Methodology',
  gen: 'Generated Thesis',
  'gen-companies': 'Discovered Companies',
};

/**
 * Parse a real browser pathname + URLSearchParams into canonical application state.
 * Handles direct deep links, page refreshes, and browser Back/Forward seamlessly.
 */
export function parseAppRoute(
  pathname: string,
  searchParams?: URLSearchParams | null
): ParsedAppRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const tab = searchParams?.get('tab') || null;
  const modeParam = searchParams?.get('mode') || null;
  const industry = searchParams?.get('industry') || null;

  const base: ParsedAppRoute = {
    view: 'home',
    libraryMode: modeParam === 'compare' ? 'compare' : 'saved',
    thesisId: searchParams?.get('thesisId') || null,
    readerTab: tab,
    sauceIndustry: industry,
    sauceTab: tab,
    companyId: searchParams?.get('companyId') || null,
    companyName: searchParams?.get('company') || null,
    dealId: searchParams?.get('dealId') || null,
    modelId: searchParams?.get('modelId') || null,
    packId: searchParams?.get('packId') || null,
  };

  if (cleanPath === '/' || cleanPath === '/dashboard') {
    return { ...base, view: 'home' };
  }
  if (cleanPath === '/sauce') {
    return { ...base, view: 'sauce' };
  }
  if (cleanPath === '/demand-gaps') {
    return { ...base, view: 'demand-gaps' };
  }
  if (cleanPath === '/commercial-signals') {
    return { ...base, view: 'commercial-signals' };
  }
  if (cleanPath === '/deal-intelligence') {
    return { ...base, view: 'deal-intelligence' };
  }
  if (cleanPath === '/financial-modelling') {
    return { ...base, view: 'financial-modelling' };
  }
  if (cleanPath === '/ic-pack') {
    return { ...base, view: 'ic-pack' };
  }
  if (cleanPath === '/security') {
    return { ...base, view: 'security' };
  }
  if (cleanPath === '/industries') {
    return { ...base, view: 'industries' };
  }
  if (cleanPath === '/thesis' || cleanPath === '/thesis/results') {
    return { ...base, view: 'library', libraryMode: modeParam === 'compare' ? 'compare' : 'saved' };
  }
  if (cleanPath === '/thesis/create') {
    return { ...base, view: 'new-thesis' };
  }
  if (cleanPath === '/thesis/compare') {
    return { ...base, view: 'library', libraryMode: 'compare' };
  }
  if (cleanPath === '/thesis/research') {
    return { ...base, view: 'research-workspace' };
  }
  if (cleanPath === '/thesis/tracker') {
    return { ...base, view: 'tracker' };
  }
  if (cleanPath.startsWith('/thesis/')) {
    const rawId = cleanPath.slice('/thesis/'.length).split('/')[0] || '';
    const thesisId = rawId ? decodeURIComponent(rawId) : null;
    if (thesisId) {
      return { ...base, view: 'reader', thesisId };
    }
    return { ...base, view: 'library' };
  }
  if (cleanPath === '/companies') {
    return { ...base, view: 'company-profiles' };
  }
  if (cleanPath === '/companies/radar') {
    return { ...base, view: 'radar' };
  }
  if (cleanPath === '/companies/scout') {
    return { ...base, view: 'scout' };
  }
  if (cleanPath === '/companies/pipeline') {
    return { ...base, view: 'pipeline' };
  }
  if (cleanPath === '/fund-dna') {
    return { ...base, view: 'fund-dna' };
  }
  if (cleanPath === '/fund-dna/rubrics') {
    return { ...base, view: 'rubrics' };
  }
  if (cleanPath === '/fund-dna/backtest') {
    return { ...base, view: 'backtest' };
  }
  if (cleanPath === '/fund-dna/studio') {
    return { ...base, view: 'studio' };
  }
  if (cleanPath === '/evaluation') {
    return { ...base, view: 'evals' };
  }
  if (cleanPath === '/providers') {
    return { ...base, view: 'providers' };
  }
  if (cleanPath === '/sources') {
    return { ...base, view: 'sources' };
  }
  if (cleanPath === '/integrations') {
    return { ...base, view: 'integrations' };
  }
  if (cleanPath === '/architecture') {
    return { ...base, view: 'architecture' };
  }
  if (cleanPath === '/settings') {
    return { ...base, view: 'settings' };
  }
  if (cleanPath === '/guide') {
    return { ...base, view: 'guide' };
  }

  return base;
}

/** Build a clean canonical URL for any view & contextual parameters. */
export function buildAppHref(
  view: ActiveView,
  opts?: {
    libraryMode?: LibraryMode;
    thesisId?: string | null;
    tab?: string | null;
    industry?: string | null;
    companyId?: string | null;
    companyName?: string | null;
    dealId?: string | null;
    modelId?: string | null;
    packId?: string | null;
  }
): string {
  if (view === 'library' && opts?.libraryMode === 'compare') {
    return '/thesis/compare';
  }
  if (view === 'reader' && opts?.thesisId) {
    const base = `/thesis/${encodeURIComponent(opts.thesisId)}`;
    return opts.tab ? `${base}?tab=${encodeURIComponent(opts.tab)}` : base;
  }
  if (view === 'sauce') {
    const sp = new URLSearchParams();
    if (opts?.industry) sp.set('industry', opts.industry);
    if (opts?.tab) sp.set('tab', opts.tab);
    const qs = sp.toString();
    return qs ? `/sauce?${qs}` : '/sauce';
  }
  if (
    view === 'commercial-signals' ||
    view === 'deal-intelligence' ||
    view === 'financial-modelling' ||
    view === 'ic-pack' ||
    view === 'tracker'
  ) {
    const sp = new URLSearchParams();
    if (opts?.companyId) sp.set('companyId', opts.companyId);
    if (opts?.companyName) sp.set('company', opts.companyName);
    if (opts?.thesisId) sp.set('thesisId', opts.thesisId);
    if (opts?.dealId) sp.set('dealId', opts.dealId);
    if (opts?.modelId) sp.set('modelId', opts.modelId);
    if (opts?.packId) sp.set('packId', opts.packId);
    const qs = sp.toString();
    const base = VIEW_ROUTE_META[view]?.path ?? '/dashboard';
    return qs ? `${base}?${qs}` : base;
  }
  return VIEW_ROUTE_META[view]?.path ?? '/dashboard';
}

/** Build semantic, clickable institutional breadcrumbs for the top navigation header. */
export function buildBreadcrumbs(params: {
  view: ActiveView;
  libraryMode: LibraryMode;
  activeThesisTitle?: string | null;
  activeThesisIndustry?: string | null;
  activeThesisId?: string | null;
  readerTab?: string | null;
  sauceIndustry?: string | null;
  sauceTab?: string | null;
  isSauceActive?: boolean;
}): BreadcrumbCrumb[] {
  const {
    view,
    libraryMode,
    activeThesisTitle,
    activeThesisIndustry,
    activeThesisId,
    readerTab,
    sauceIndustry,
    sauceTab,
    isSauceActive,
  } = params;

  const rootLabel = isSauceActive ? 'Sauce.vc' : 'Overview';
  const rootHref = isSauceActive ? '/sauce' : '/dashboard';

  if (view === 'home') {
    return [{ label: 'Overview' }];
  }

  if (view === 'sauce') {
    const crumbs: BreadcrumbCrumb[] = [
      { label: 'Overview', href: '/dashboard' },
      { label: 'Sauce.vc Desk', href: sauceIndustry ? '/sauce' : undefined },
    ];
    if (sauceIndustry) {
      crumbs.push({
        label: sauceIndustry,
        href: sauceTab ? buildAppHref('sauce', { industry: sauceIndustry }) : undefined,
      });
    }
    if (sauceTab && SAUCE_TAB_LABELS[sauceTab]) {
      crumbs.push({ label: SAUCE_TAB_LABELS[sauceTab] });
    }
    return crumbs;
  }

  if (view === 'reader') {
    const crumbs: BreadcrumbCrumb[] = [
      { label: rootLabel, href: rootHref },
      { label: 'Thesis Library', href: '/thesis' },
    ];
    if (activeThesisIndustry) {
      crumbs.push({
        label: activeThesisIndustry,
        href: activeThesisId ? `/thesis/${encodeURIComponent(activeThesisId)}` : undefined,
      });
    } else if (activeThesisTitle) {
      crumbs.push({
        label: activeThesisTitle.length > 36 ? `${activeThesisTitle.slice(0, 34)}…` : activeThesisTitle,
        href: activeThesisId ? `/thesis/${encodeURIComponent(activeThesisId)}` : undefined,
      });
    }
    if (readerTab && READER_TAB_LABELS[readerTab]) {
      crumbs.push({ label: READER_TAB_LABELS[readerTab] });
    } else {
      crumbs.push({ label: 'Investment Thesis' });
    }
    return crumbs;
  }

  if (view === 'library') {
    if (libraryMode === 'compare') {
      return [
        { label: rootLabel, href: rootHref },
        { label: 'Thesis Library', href: '/thesis' },
        { label: 'Compare Theses' },
      ];
    }
    return [{ label: rootLabel, href: rootHref }, { label: 'Thesis Library' }];
  }

  const meta = VIEW_ROUTE_META[view];
  if (view === 'new-thesis' || view === 'research-workspace' || view === 'tracker') {
    return [
      { label: rootLabel, href: rootHref },
      { label: 'Thesis Library', href: '/thesis' },
      { label: meta.title },
    ];
  }
  if (view === 'radar' || view === 'scout' || view === 'pipeline') {
    return [
      { label: rootLabel, href: rootHref },
      { label: 'Startup Discovery', href: '/companies' },
      { label: meta.title },
    ];
  }
  if (view === 'rubrics' || view === 'backtest' || view === 'studio') {
    return [
      { label: rootLabel, href: rootHref },
      { label: 'Fund DNA', href: '/fund-dna' },
      { label: meta.title },
    ];
  }

  return [{ label: rootLabel, href: rootHref }, { label: meta.title }];
}
