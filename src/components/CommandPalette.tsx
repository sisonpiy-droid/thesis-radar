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
  Sparkles,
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
} from 'lucide-react';
import { MANDATE_TEMPLATES } from '@/lib/radar/presets';
import type { FundWorkspace, RankedStartupDossier, SourcingMandate } from '@/lib/radar/types';

export type ActiveView =
  | 'home'
  | 'new-thesis'
  | 'library'
  | 'reader'
  | 'research-workspace'
  | 'tracker'
  | 'sauce'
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
  dossiers: RankedStartupDossier[];
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenNewWorkspaceModal: () => void;
  onNavigate: (view: ActiveView) => void;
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
  dossiers,
  onSwitchWorkspace,
  onOpenNewWorkspaceModal,
  onNavigate,
  onSelectDossier,
  onRunScan,
  onApplyMandate,
  onDownloadDigest,
  onExportCsv,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const actions: PaletteItem[] = [
      {
        id: 'act-scan',
        group: 'Actions',
        title: 'Run Full 7-Node Sourcing Discovery Scan',
        subtitle: 'Re-score all workspace startups against your active mandate',
        keywords: 'scan run discover refresh thesisradar',
        icon: Play,
        accent: '#D93A0F',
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
        accent: '#17694A',
        onSelect: onOpenNewWorkspaceModal,
      },
      {
        id: 'act-digest',
        group: 'Actions',
        title: 'Download Printable Weekly Partner Digest (HTML)',
        subtitle: 'Formatted Monday Partner Meeting sourcing briefing',
        keywords: 'download html digest partner report print',
        icon: Download,
        accent: '#8A5A12',
        onSelect: onDownloadDigest,
      },
      {
        id: 'act-csv',
        group: 'Actions',
        title: 'Export Affinity CRM CSV',
        subtitle: 'Structured deal pipeline sheet ready for Affinity import',
        keywords: 'csv export affinity crm spreadsheet',
        icon: FileSpreadsheet,
        accent: '#17694A',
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
      accent: ws.id === activeWorkspaceId ? '#17694A' : '#8A5A12',
      onSelect: () => onSwitchWorkspace(ws.id),
    }));

    const nav: PaletteItem[] = [
      {
        id: 'nav-home',
        group: 'Navigation',
        title: 'Home Workspace & Isolated Reference Case',
        subtitle: 'Create new autonomous theses, inspect Toys Reference Case v2 & verified outcomes',
        keywords: 'home workspace start thesis reference case toys overview',
        icon: Home,
        accent: '#D93A0F',
        onSelect: () => onNavigate('home'),
      },
      {
        id: 'nav-new-thesis',
        group: 'Navigation',
        title: 'Create New Investment Thesis (5-Step Wizard)',
        subtitle: 'Autonomous any-industry 25-section research run with deterministic financial models',
        keywords: 'new thesis wizard generate autonomous industry pet nutrition snacks saas',
        icon: Plus,
        accent: '#17694A',
        onSelect: () => onNavigate('new-thesis'),
      },
      {
        id: 'nav-library',
        group: 'Navigation',
        title: 'Research Library & Thesis Archive',
        subtitle: 'Browse tenant-scoped theses and clone the isolated Toys Reference Case',
        keywords: 'library theses archive documents reference case',
        icon: Library,
        onSelect: () => onNavigate('library'),
      },
      {
        id: 'nav-research-workspace',
        group: 'Navigation',
        title: 'Live Research Workspace (Engine 2.0)',
        subtitle: 'Dynamic plans, 23-category source routing, real control-plane runs & evidence graph',
        keywords: 'live research workspace runs control plane evidence graph plan engine v4',
        icon: Activity,
        accent: '#17694A',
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
        title: 'Thesis Tracker',
        subtitle: 'Falsification scorecard, catalyst calendar and conviction log for a thesis',
        keywords: 'tracker thesis falsification catalyst conviction monitor stale review',
        icon: Activity,
        onSelect: () => onNavigate('tracker'),
      },
      {
        id: 'nav-company-profiles',
        group: 'Navigation',
        title: 'Startup Discovery 2.0 & Living Profiles',
        subtitle: '5-axis evidence scores, comparison matrix, team overrides & reconsideration watchlist',
        keywords: 'companies profiles startup discovery comparison matrix watchlist stealth v4',
        icon: Building2,
        accent: '#D93A0F',
        onSelect: () => onNavigate('company-profiles'),
      },
      {
        id: 'nav-fund-dna',
        group: 'Navigation',
        title: '23-Parameter Fund DNA Studio',
        subtitle: 'Fund economics, confirmation-gated PDF extraction & visual ranking sandbox',
        keywords: 'fund dna 23 parameters mandate sandbox confirmation version history',
        icon: Dna,
        accent: '#D93A0F',
        onSelect: () => onNavigate('fund-dna'),
      },
      {
        id: 'nav-providers',
        group: 'Navigation',
        title: 'Provider & Source Center (Section 32)',
        subtitle: 'AI, Research & VC provider readiness matrix with live connection tests',
        keywords: 'providers api keys openrouter tavily neon exa tracxn harmonic test connection',
        icon: ServerCog,
        accent: '#17694A',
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
      icon: Sparkles,
      accent:
        d.convictionTier === 'TIER_1_MEET_NOW'
          ? '#D93A0F'
          : d.convictionTier === 'TIER_2_WATCHLIST'
            ? '#8A5A12'
            : '#B3122A',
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
      accent: '#8A5A12',
      onSelect: () => {
        onApplyMandate(tpl.mandate);
        onNavigate('radar');
      },
    }));

    return [...actions, ...workspaceItems, ...nav, ...startups, ...templates];
  }, [
    workspaces,
    activeWorkspaceId,
    dossiers,
    onSwitchWorkspace,
    onOpenNewWorkspaceModal,
    onNavigate,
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
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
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
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/75 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="ThesisRadar Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#FBFAF6] border border-[#A5B9AF] shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#BECEC6]">
          <Search className="h-[18px] w-[18px] text-[#D93A0F] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, inspect a startup dossier, switch mandate, or export..."
            className="w-full bg-transparent text-sm text-[#14171A] placeholder:text-[#626A66] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[#626A66] hover:text-[#14171A] hover:bg-[#DFE6E2]"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#626A66]">
              No commands or startups match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groupedOrder.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (!groupItems.length) return null;
              return (
                <div key={group}>
                  <div className="px-3 py-1 text-[10px] font-mono uppercase tracking-wider text-[#626A66]">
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
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={() => {
                            item.onSelect();
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                            isActive
                              ? 'bg-[#D7E1DC] border border-[#D93A0F]/45'
                              : 'border border-transparent hover:bg-[#DFE6E2]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0 bg-[#DFE6E2] border border-[#BECEC6]"
                              style={{ color: item.accent ?? '#3F4542' }}
                            >
                              <Icon className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-medium text-[#14171A] truncate">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-[#626A66] truncate">
                                {item.subtitle}
                              </div>
                            </div>
                          </div>
                          {isActive && (
                            <CornerDownLeft className="h-3.5 w-3.5 text-[#D93A0F] shrink-0" />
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

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-[#BECEC6] bg-[#ECF1EE] text-[11px] font-mono text-[#626A66]">
          <span>↑↓ Navigate · ↵ Select · Esc Close</span>
          <span>ThesisRadar Terminal</span>
        </div>
      </div>
    </div>
  );
}
