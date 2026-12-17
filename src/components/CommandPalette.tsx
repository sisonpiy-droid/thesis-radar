'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  BookOpen,
  Radar,
  Scale,
  Globe,
  Kanban,
  Webhook,
  FlaskConical,
  Cpu,
  SlidersHorizontal,
  Play,
  Download,
  FileSpreadsheet,
  Compass,
  CornerDownLeft,
  X,
  Building2,
  Plus,
  Home,
  Library,
  History,
  Plug,
  Dna,
  Activity,
  ServerCog,
  Layers,
} from 'lucide-react';
import { MANDATE_TEMPLATES } from '@/lib/radar/presets';
import type { FundWorkspace, RankedStartupDossier, SourcingMandate } from '@/lib/radar/types';

export type ActiveView =
  | 'home'
  | 'industries'
  | 'new-thesis'
  | 'library'
  | 'reader'
  | 'research-workspace'
  | 'tracker'
  | 'sauce'
  | 'demand-gaps'
  | 'commercial-signals'
  | 'deal-intelligence'
  | 'financial-modelling'
  | 'ic-pack'
  | 'security'
  | 'company-profiles'
  | 'fund-dna'
  | 'rubrics'
  | 'backtest'
  | 'providers'
  | 'sources'
  | 'guide'
  | 'radar'
  | 'studio'
  | 'scout'
  | 'pipeline'
  | 'integrations'
  | 'evals'
  | 'architecture'
  | 'settings';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  workspaces: FundWorkspace[];
  activeWorkspaceId: string;
  isSauceActive?: boolean;
  dossiers: RankedStartupDossier[];
  onSwitchWorkspace: (workspaceId: string) => void;
  onActivateSauce?: () => void;
  onOpenNewWorkspaceModal: () => void;
  onNavigate: (view: ActiveView) => void;
  onOpenCompare?: () => void;
  onSelectDossier: (dossier: RankedStartupDossier) => void;
  onRunScan: () => void;
  onApplyMandate: (mandate: SourcingMandate) => void;
  onDownloadDigest: () => void;
  onExportCsv: () => void;
}

interface PaletteItem {
  id: string;
  group: 'Actions' | 'Fund Workspaces' | 'Navigation' | 'Ranked Startups' | 'Starter Mandates';
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  workspaces,
  activeWorkspaceId,
  isSauceActive = false,
  dossiers,
  onSwitchWorkspace,
  onActivateSauce,
  onOpenNewWorkspaceModal,
  onNavigate,
  onOpenCompare,
  onSelectDossier,
  onRunScan,
  onApplyMandate,
  onDownloadDigest,
  onExportCsv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const navViaKeyboardRef = useRef(false);

  const items = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      ...(onActivateSauce
        ? [
            {
              id: 'act-sauce-workspace',
              group: 'Actions' as const,
              title: isSauceActive
                ? 'Open Sauce.vc Institutional Desk (Active)'
                : 'Enter Sauce.vc Fund Workspace',
              subtitle:
                'Activate Sauce.vc mandate (₹4–5 cr cheque, <₹100 cr cap, PLAY scorecard & Toys case)',
              keywords: 'sauce vc ventures consumer brands toys mandate switch fund workspace',
              icon: Compass,
              accent: '#2B0D2C',
              onSelect: onActivateSauce,
            },
          ]
        : []),
      {
        id: 'act-compare-theses',
        group: 'Actions',
        title: 'Compare Theses Side-by-Side',
        subtitle: 'Launch deterministic side-by-side matrix & evidence-adjusted capital-allocation ranker',
        keywords: 'compare theses side by side matrix capital allocation moic voi',
        icon: Scale,
        accent: '#1D4ED8',
        onSelect: () => {
          if (onOpenCompare) {
            onOpenCompare();
          } else {
            onNavigate('library');
          }
        },
      },
      {
        id: 'act-scan',
        group: 'Actions',
        title: 'Run Full 7-Node Sourcing Discovery Scan',
        subtitle: 'Re-score all workspace startups against your active mandate',
        keywords: 'scan run discover refresh thesisradar',
        icon: Play,
        accent: '#1D4ED8',
        onSelect: () => {
          onRunScan();
          onNavigate('radar');
        },
      },
      {
        id: 'act-new-ws',
        group: 'Actions',
        title: 'Create New Fund / Thesis Workspace',
        subtitle: 'Launch an isolated sourcing universe, pipeline CRM & team notes',
        keywords: 'new workspace fund mandate create add',
        icon: Plus,
        accent: '#0F766E',
        onSelect: onOpenNewWorkspaceModal,
      },
      {
        id: 'act-digest',
        group: 'Actions',
        title: 'Download Printable Weekly Partner Digest (HTML)',
        subtitle: 'Formatted Monday Partner Meeting sourcing briefing',
        keywords: 'download html digest partner report print',
        icon: Download,
        accent: '#B45309',
        onSelect: onDownloadDigest,
      },
      {
        id: 'act-csv',
        group: 'Actions',
        title: 'Export Affinity CRM CSV',
        subtitle: 'Structured deal pipeline sheet ready for Affinity import',
        keywords: 'csv export affinity crm spreadsheet',
        icon: FileSpreadsheet,
        accent: '#0F766E',
        onSelect: onExportCsv,
      },
    ];

    const workspaceItems: PaletteItem[] = workspaces.map((ws) => ({
      id: `ws-${ws.id}`,
      group: 'Fund Workspaces',
      title: `${ws.name}${ws.id === activeWorkspaceId ? ' (Active)' : ''}`,
      subtitle: `${ws.badge} · ${ws.candidates.length} startups · ${ws.mandate.targetCheckRange}`,
      keywords: `workspace fund switch ${ws.name} ${ws.badge} ${ws.mandate.fundName}`,
      icon: Building2,
      accent: ws.id === activeWorkspaceId ? '#0F766E' : '#475569',
      onSelect: () => onSwitchWorkspace(ws.id),
    }));

    const nav: PaletteItem[] = [
      {
        id: 'nav-home',
        group: 'Navigation',
        title: 'Research Command Home & Live Streaming Omnibar',
        subtitle: 'Investigate any industry live with 7 specialized agents, financial lab & reference study',
        keywords: 'home workspace start thesis reference case toys overview stream',
        icon: Home,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('home'),
      },
      {
        id: 'nav-industries',
        group: 'Navigation',
        title: 'Industries & Sector Coverage',
        subtitle: 'Explore curated benchmarks, Sauce consumer verticals & workspace theses by sector',
        keywords: 'industries sectors verticals coverage toys food beverage personal care pet',
        icon: Layers,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('industries'),
      },
      {
        id: 'nav-new-thesis',
        group: 'Navigation',
        title: 'Create New Investment Thesis (5-Step Wizard)',
        subtitle: 'Autonomous any-industry 25-section research run with deterministic financial models',
        keywords: 'new thesis wizard generate autonomous industry pet nutrition snacks saas',
        icon: Plus,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('new-thesis'),
      },
      {
        id: 'nav-library',
        group: 'Navigation',
        title: 'Library & Compare Studio',
        subtitle: 'Browse saved workspace theses, compare side-by-side & clone the isolated Reference Study',
        keywords: 'library theses archive documents reference case compare',
        icon: Library,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('library'),
      },
      {
        id: 'nav-research-workspace',
        group: 'Navigation',
        title: 'Live Research Workspace (Engine 2.0)',
        subtitle: 'Dynamic plans, 23-category source routing, real control-plane runs & evidence graph',
        keywords: 'live research workspace runs control plane evidence graph plan engine v4',
        icon: Activity,
        accent: '#0F766E',
        onSelect: () => onNavigate('research-workspace'),
      },
      {
        id: 'nav-sauce',
        group: 'Navigation',
        title: 'Sauce Desk',
        subtitle: 'Sauce.vc workspace: pick an industry, get a thesis in the fund frame',
        keywords: 'sauce vc desk industry thesis toys kids play scorecard kill criteria',
        icon: Plus,
        onSelect: () => onNavigate('sauce'),
      },
      {
        id: 'nav-tracker',
        group: 'Navigation',
        title: 'Thesis Tracker (Hero Product)',
        subtitle: 'Flagship thesis tracking, falsification gates, catalysts & conviction history',
        keywords: 'tracker thesis falsification catalyst conviction monitor stale review hero',
        icon: Activity,
        onSelect: () => onNavigate('tracker'),
      },
      {
        id: 'nav-commercial-signals',
        group: 'Navigation',
        title: 'Commercial Signal Radar',
        subtitle: 'India consumer brand marketplace, Q-comm, ad & regulatory signal observations',
        keywords: 'commercial signal radar amazon blinkit zepto nykaa flipkart fssai bis mca traction',
        icon: Radar,
        onSelect: () => onNavigate('commercial-signals'),
      },
      {
        id: 'nav-deal-intelligence',
        group: 'Navigation',
        title: 'Deal Intelligence',
        subtitle: 'Document-driven Deal Rooms: pitch deck, MIS & call notes extraction, contradictions & pre-read',
        keywords: 'deal intelligence room pitch deck mis excel pdf extraction contradiction diligence pre-read',
        icon: FileSpreadsheet,
        onSelect: () => onNavigate('deal-intelligence'),
      },
      {
        id: 'nav-financial-modelling',
        group: 'Navigation',
        title: 'IC Financial Modelling',
        subtitle: 'Ownership, dilution, Bear/Base/Bull exit scenarios, MOIC, IRR, sensitivity & formula XLSX',
        keywords: 'financial model valuation moic irr dilution sensitivity excel workbook scenario',
        icon: Scale,
        onSelect: () => onNavigate('financial-modelling'),
      },
      {
        id: 'nav-ic-pack',
        group: 'Navigation',
        title: 'IC Pack & Exports',
        subtitle: 'Generate & version 1-page Pre-Read PDF, 10-slide IC PPTX & formula Excel workbooks',
        keywords: 'ic pack export pdf pptx deck memo pre-read investment committee presentation',
        icon: Download,
        onSelect: () => onNavigate('ic-pack'),
      },
      {
        id: 'nav-security',
        group: 'Navigation',
        title: 'Security & Trust Centre',
        subtitle: 'Verified PostgreSQL durability, org isolation, RBAC, ACLs, encryption & audit logs',
        keywords: 'security trust centre rbac acl encryption audit logs backup compliance',
        icon: SlidersHorizontal,
        onSelect: () => onNavigate('security'),
      },
      {
        id: 'nav-company-profiles',
        group: 'Navigation',
        title: 'Startup Discovery 2.0 & Living Profiles',
        subtitle: '5-axis evidence scores, comparison matrix, team overrides & reconsideration watchlist',
        keywords: 'companies profiles startup discovery comparison matrix watchlist stealth v4',
        icon: Building2,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('company-profiles'),
      },
      {
        id: 'nav-fund-dna',
        group: 'Navigation',
        title: '23-Parameter Fund DNA Studio',
        subtitle: 'Fund economics, confirmation-gated PDF extraction & visual ranking sandbox',
        keywords: 'fund dna 23 parameters mandate sandbox confirmation version history',
        icon: Dna,
        accent: '#1D4ED8',
        onSelect: () => onNavigate('fund-dna'),
      },
      {
        id: 'nav-providers',
        group: 'Navigation',
        title: 'Provider & Source Center',
        subtitle: 'AI, Research & VC provider readiness matrix with live connection tests',
        keywords: 'providers api keys openrouter tavily neon exa tracxn harmonic test connection',
        icon: ServerCog,
        accent: '#0F766E',
        onSelect: () => onNavigate('providers'),
      },
      {
        id: 'nav-rubrics',
        group: 'Navigation',
        title: 'Investment Mandate & Rubric Studio',
        subtitle: 'Edit 7-criterion weights, hard gates, exclusions & upload mandate PDFs',
        keywords: 'rubric mandate studio weights pdf extractor criteria gates',
        icon: Scale,
        onSelect: () => onNavigate('rubrics'),
      },
      {
        id: 'nav-backtest',
        group: 'Navigation',
        title: 'Historical Backtesting Lab',
        subtitle: 'Point-in-time anti-lookahead retrospective evaluator (Recall@K, Precision@K)',
        keywords: 'backtest historical point in time recall precision lookahead',
        icon: History,
        onSelect: () => onNavigate('backtest'),
      },
      {
        id: 'nav-sources',
        group: 'Navigation',
        title: 'Source Connection Centre',
        subtitle: 'Live public adapters (HN/GitHub/Web) vs unconnected private registries (MCA21/Tracxn)',
        keywords: 'sources adapters mca21 tracxn blinkit github hn coverage',
        icon: Plug,
        onSelect: () => onNavigate('sources'),
      },
      {
        id: 'nav-guide',
        group: 'Navigation',
        title: 'How to Use & Firm Launch Checklist',
        subtitle: 'Universal Smart Sourcing Bar, 3-step launch checklist & Monday playbook',
        keywords: 'how to use home guide onboarding playbook checklist',
        icon: BookOpen,
        onSelect: () => onNavigate('guide'),
      },
      {
        id: 'nav-radar',
        group: 'Navigation',
        title: 'Discovery Radar',
        subtitle: '4-quadrant matrix, ranked dossiers, skeptic audit & OTel trace',
        keywords: 'radar discovery matrix scatter dossiers',
        icon: Radar,
        onSelect: () => onNavigate('radar'),
      },
      {
        id: 'nav-studio',
        group: 'Navigation',
        title: 'Thesis & Compare Studio',
        subtitle: 'Thesis compiler & critique, real GitHub/HN harvest, side-by-side compare, portfolio conflicts & MeridianVC sync',
        keywords: 'thesis critique compare studio weights sensitivity portfolio overlap meridian handoff github hn',
        icon: Scale,
        onSelect: () => onNavigate('studio'),
      },
      {
        id: 'nav-scout',
        group: 'Navigation',
        title: 'Live Scout & CSV',
        subtitle: '1-line smart URL/GitHub scout & batch associate CSV importer',
        keywords: 'live scout github scrape url csv import',
        icon: Globe,
        onSelect: () => onNavigate('scout'),
      },
      {
        id: 'nav-pipeline',
        group: 'Navigation',
        title: 'Pipeline CRM',
        subtitle: 'Partner owners, outreach logs, deal stages & MeridianVC IC handoff',
        keywords: 'pipeline crm kanban deal flow status meridian ic handoff notes',
        icon: Kanban,
        onSelect: () => onNavigate('pipeline'),
      },
      {
        id: 'nav-integrations',
        group: 'Navigation',
        title: 'Integrations',
        subtitle: 'SSRF-safe Slack, Affinity & Airtable sourcing alerts',
        keywords: 'slack webhook affinity airtable integration',
        icon: Webhook,
        onSelect: () => onNavigate('integrations'),
      },
      {
        id: 'nav-evals',
        group: 'Navigation',
        title: 'AI Trust & Evals',
        subtitle: '3-arm ablation study & 24-case hype-filter audit suite',
        keywords: 'ai trust research evals ablation benchmark accuracy',
        icon: FlaskConical,
        onSelect: () => onNavigate('evals'),
      },
      {
        id: 'nav-architecture',
        group: 'Navigation',
        title: 'Architecture',
        subtitle: '7-node ThesisRadar sourcing & skeptic hype-filter schematic',
        keywords: 'architecture diagram pipeline topology',
        icon: Cpu,
        onSelect: () => onNavigate('architecture'),
      },
      {
        id: 'nav-settings',
        group: 'Navigation',
        title: 'Settings & Team',
        subtitle: 'Thesis mandate, team roster, digest schedule, branding & BYOK AI',
        keywords: 'settings team roster digest branding mandate byok gemini openai anthropic',
        icon: SlidersHorizontal,
        onSelect: () => onNavigate('settings'),
      },
    ];

    const startups: PaletteItem[] = dossiers.map((d) => ({
      id: `startup-${d.id}`,
      group: 'Ranked Startups',
      title: d.candidate.companyName,
      subtitle: `${d.candidate.sector} · Fit ${d.thesisFitScore} · Vel ${d.momentumVelocityScore} · ${d.convictionTier.replaceAll('_', ' ')}`,
      keywords: `${d.candidate.companyName} ${d.candidate.sector} ${d.candidate.geography} ${d.candidate.githubRepo ?? ''}`,
      icon: Building2,
      accent:
        d.convictionTier === 'TIER_1_MEET_NOW'
          ? '#0F766E'
          : d.convictionTier === 'TIER_2_WATCHLIST'
            ? '#B45309'
            : '#B91C1C',
      onSelect: () => {
        onNavigate('radar');
        onSelectDossier(d);
      },
    }));

    const templates: PaletteItem[] = MANDATE_TEMPLATES.map((tpl) => ({
      id: `tpl-${tpl.id}`,
      group: 'Starter Mandates',
      title: `Apply Template to Current Workspace: ${tpl.label}`,
      subtitle: `${tpl.mandate.fundName} · ${tpl.badge} · ${tpl.mandate.targetCheckRange}`,
      keywords: `mandate template preset ${tpl.label} ${tpl.mandate.fundName}`,
      icon: SlidersHorizontal,
      accent: '#B45309',
      onSelect: () => {
        onApplyMandate(tpl.mandate);
        onNavigate('radar');
      },
    }));

    return [...actions, ...workspaceItems, ...nav, ...startups, ...templates];
  }, [
    workspaces,
    activeWorkspaceId,
    isSauceActive,
    dossiers,
    onSwitchWorkspace,
    onActivateSauce,
    onOpenNewWorkspaceModal,
    onNavigate,
    onOpenCompare,
    onSelectDossier,
    onRunScan,
    onApplyMandate,
    onDownloadDigest,
    onExportCsv,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.subtitle.toLowerCase().includes(q) ||
        i.keywords.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        navViaKeyboardRef.current = true;
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        navViaKeyboardRef.current = true;
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !navViaKeyboardRef.current) return;
    navViaKeyboardRef.current = false;
    const activeEl = listRef.current?.querySelector<HTMLElement>('[data-palette-active="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  if (!open) return null;

  const groupedOrder: PaletteItem['group'][] = [
    'Actions',
    'Fund Workspaces',
    'Ranked Startups',
    'Navigation',
    'Starter Mandates',
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-[#0F172A]/40 backdrop-blur-sm sauce-overlay-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ThesisRadar Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-white border border-[#E5E7EB] shadow-2xl overflow-hidden sauce-card-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E5E7EB]">
          <Search className="h-[18px] w-[18px] text-[#1D4ED8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, compare theses, inspect a startup dossier, or switch workspace..."
            className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F3F4F6] interactive-press"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              No commands or startups match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groupedOrder.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (!groupItems.length) return null;
              return (
                <div key={group}>
                  <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#64748B]">
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIdx = filtered.indexOf(item);
                      const isActive = flatIdx === activeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-palette-active={isActive ? 'true' : undefined}
                          onMouseEnter={() => {
                            navViaKeyboardRef.current = false;
                            setActiveIndex(flatIdx);
                          }}
                          onClick={() => {
                            item.onSelect();
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors duration-150 interactive-press ${
                            isActive
                              ? 'bg-[#1D4ED8]/[0.06] border border-[#1D4ED8]/30'
                              : 'border border-transparent hover:bg-[#F3F4F6]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors duration-150 ${
                                isActive
                                  ? 'bg-white border-[#1D4ED8]/25'
                                  : 'bg-[#F9FAFB] border-[#E5E7EB]'
                              }`}
                              style={{ color: item.accent ?? '#475569' }}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#0F172A] truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[#64748B] truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          {isActive && (
                            <CornerDownLeft className="h-3.5 w-3.5 text-[#1D4ED8] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#E5E7EB] bg-[#F9FAFB] text-[11px] font-mono text-[#64748B]">
          <span>↑↓ Navigate · ↵ Select · Esc Close</span>
          <span>ThesisRadar Command</span>
        </div>
      </div>
    </div>
  );
}
