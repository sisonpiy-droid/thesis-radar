'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Cpu,
  Dna,
  FileOutput,
  FlaskConical,
  Globe,
  History,
  Home,
  Kanban,
  Layers,
  Library,
  ListChecks,
  PanelLeftOpen,
  Plug,
  Plus,
  Radar,
  Radio,
  Scale,
  ServerCog,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Webhook,
  X,
} from 'lucide-react';
import type { ActiveView } from '@/components/CommandPalette';
import type { LibraryMode } from '@/components/ResearchLibraryView';
import { SauceBrandMark } from '@/components/sauce/SauceBrandMark';
import { HoverTooltip } from '@/components/ui/DesignPrimitives';
import type { FundWorkspace } from '@/lib/radar/types';

export interface SidebarNavItem {
  id: string;
  view: ActiveView;
  libraryMode?: LibraryMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
  sauceAccent?: boolean;
  heroProduct?: boolean;
}

export interface SidebarNavGroup {
  label: string;
  items: SidebarNavItem[];
}

export function RadarApertureEmblem({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="0.5" y="0.5" width="27" height="27" rx="7" fill="#111318" stroke="#27272A" />
      <circle cx="14" cy="14" r="8.25" stroke="white" strokeOpacity="0.28" strokeWidth="1.25" />
      <circle cx="14" cy="14" r="4.5" stroke="white" strokeOpacity="0.68" strokeWidth="1.25" />
      <path d="M14 14L19.6 8.4" stroke="#60A5FA" strokeWidth="1.65" strokeLinecap="round" />
      <circle cx="14" cy="14" r="1.8" fill="white" />
    </svg>
  );
}

export interface AppSidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeView: ActiveView;
  libraryMode: LibraryMode;
  isSauceActive: boolean;
  orgThesesCount: number;
  workspaces: FundWorkspace[];
  activeWorkspace: FundWorkspace;
  wsDropdownOpen: boolean;
  onToggleWsDropdown: () => void;
  onActivateSauce: () => void;
  onSwitchWorkspace: (id: string) => void;
  onDeleteWorkspace: (id: string) => void;
  onOpenNewWorkspace: () => void;
  onNavigate: (view: ActiveView, opts?: { libraryMode?: LibraryMode }) => void;
  wsDropdownRef: React.RefObject<HTMLDivElement | null>;
}

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  activeView,
  libraryMode,
  isSauceActive,
  orgThesesCount,
  workspaces,
  activeWorkspace,
  wsDropdownOpen,
  onToggleWsDropdown,
  onActivateSauce,
  onSwitchWorkspace,
  onDeleteWorkspace,
  onOpenNewWorkspace,
  onNavigate,
  wsDropdownRef,
}: AppSidebarProps) {
  const coreNavGroups: SidebarNavGroup[] = [
    {
      label: 'Flagship',
      items: [
        {
          id: 'tracker',
          view: 'tracker',
          label: 'Thesis Tracker',
          icon: ListChecks,
          badge: 'HERO',
          heroProduct: true,
        },
        { id: 'overview', view: 'home', label: 'Overview', icon: Home },
        {
          id: 'library',
          view: 'library',
          libraryMode: 'saved',
          label: 'Thesis Library',
          icon: Library,
          badge: orgThesesCount > 0 ? String(orgThesesCount) : undefined,
        },
        { id: 'create', view: 'new-thesis', label: 'Create Thesis', icon: Plus },
        { id: 'compare', view: 'library', libraryMode: 'compare', label: 'Compare Theses', icon: Scale },
        {
          id: 'sauce',
          view: 'sauce',
          label: 'Sauce.vc Desk',
          icon: Compass,
          badge: isSauceActive ? 'Active' : undefined,
          sauceAccent: true,
        },
        { id: 'industries', view: 'industries', label: 'Industries', icon: Layers },
        { id: 'companies', view: 'company-profiles', label: 'Companies', icon: Building2 },
        { id: 'fund-dna', view: 'fund-dna', label: 'Fund DNA', icon: Dna },
      ],
    },
    {
      label: 'Investment Suite',
      items: [
        {
          id: 'commercial-signals',
          view: 'commercial-signals',
          label: 'Commercial Signal Radar',
          icon: Radio,
        },
        {
          id: 'deal-intelligence',
          view: 'deal-intelligence',
          label: 'Deal Intelligence',
          icon: Briefcase,
        },
        {
          id: 'financial-modelling',
          view: 'financial-modelling',
          label: 'IC Financial Modelling',
          icon: Calculator,
        },
        {
          id: 'ic-pack',
          view: 'ic-pack',
          label: 'IC Pack & Exports',
          icon: FileOutput,
        },
      ],
    },
    {
      label: 'Governance & Settings',
      items: [
        {
          id: 'security',
          view: 'security',
          label: 'Security & Trust Centre',
          icon: ShieldCheck,
        },
        { id: 'settings', view: 'settings', label: 'Settings', icon: SlidersHorizontal },
      ],
    },
  ];

  const platformToolsItems: SidebarNavItem[] = [
    { id: 'research', view: 'research-workspace', label: 'Live Research', icon: Activity },
    { id: 'radar', view: 'radar', label: 'Discovery Radar', icon: Radar },
    { id: 'scout', view: 'scout', label: 'Live Scout', icon: Globe },
    { id: 'pipeline', view: 'pipeline', label: 'Pipeline CRM', icon: Kanban },
    { id: 'rubrics', view: 'rubrics', label: 'Rubric Studio', icon: Scale },
    { id: 'backtest', view: 'backtest', label: 'Backtest Lab', icon: History },
    { id: 'providers', view: 'providers', label: 'Providers', icon: ServerCog },
    { id: 'sources', view: 'sources', label: 'Data Sources', icon: Plug },
    { id: 'integrations', view: 'integrations', label: 'Webhooks & CRM', icon: Webhook },
    { id: 'evals', view: 'evals', label: 'Quality Benchmarks', icon: FlaskConical },
    { id: 'architecture', view: 'architecture', label: 'System Architecture', icon: Cpu },
    { id: 'guide', view: 'guide', label: 'Workspace Guide', icon: BookOpen },
  ];

  const isToolRouteActive = platformToolsItems.some((item) => activeView === item.view);
  const [toolsExpanded, setToolsExpanded] = useState(isToolRouteActive);

  useEffect(() => {
    if (isToolRouteActive) setToolsExpanded(true);
  }, [isToolRouteActive]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !wsDropdownOpen) {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, wsDropdownOpen, onCloseMobile]);

  const isItemActive = (item: SidebarNavItem): boolean => {
    if (item.view === 'library') {
      if (item.libraryMode === 'compare') {
        return activeView === 'library' && libraryMode === 'compare';
      }
      return (activeView === 'library' && libraryMode === 'saved') || activeView === 'reader';
    }
    return activeView === item.view;
  };

  const renderNavBody = (isCollapsed: boolean, isMobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      {/* Top Brand Lockup */}
      <div
        className={`h-14 shrink-0 border-b border-[#E6E4DE] flex items-center ${
          isCollapsed ? 'justify-center px-2' : 'justify-between px-3.5'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onNavigate('home');
            if (isMobile) onCloseMobile();
          }}
          className="flex items-center gap-2.5 min-w-0 group text-left interactive-press"
          title="ThesisRadar Overview"
        >
          <RadarApertureEmblem size={26} />
          {!isCollapsed && (
            <div className="min-w-0 leading-tight">
              <div className="font-display text-[14px] font-semibold tracking-tight text-[#111318] group-hover:text-[#1D4ED8] transition-colors duration-150 truncate">
                ThesisRadar
              </div>
              <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#71717A] truncate">
                {isSauceActive ? 'Sauce.vc Edition' : 'VC Intelligence OS'}
              </div>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#52525B] hover:text-[#111318] hover:bg-[#ECEAE3] interactive-press"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Fund / Organization Switcher (First-Class Sauce.vc Selector) */}
      <div
        ref={mobileOpen ? (isMobile ? wsDropdownRef : undefined) : !isMobile ? wsDropdownRef : undefined}
        data-ws-dropdown-container="true"
        className={`relative shrink-0 border-b border-[#E6E4DE] ${
          isCollapsed ? 'p-2 flex justify-center' : 'p-2.5'
        }`}
      >
        <HoverTooltip
          label={isSauceActive ? 'Active Fund: Sauce.vc' : `Active Fund: ${activeWorkspace.name}`}
          disabled={!isCollapsed}
        >
          <button
            type="button"
            onClick={onToggleWsDropdown}
            aria-expanded={wsDropdownOpen}
            aria-haspopup="listbox"
            className={`flex items-center interactive-press rounded-lg border ${
              isCollapsed ? 'justify-center h-9 w-9 p-0 shrink-0' : 'w-full justify-between gap-2 px-2.5 py-2'
            } ${
              isSauceActive
                ? 'bg-[#240B26] text-white border-[#3B153E] hover:bg-[#311034]'
                : 'bg-white text-[#111318] border-[#E2DFD7] hover:border-[#CFCBC0]'
            }`}
          >
            {isCollapsed ? (
              isSauceActive ? (
                <span className="font-display text-xs font-bold text-white">
                  S<span className="text-[#F97316]">.</span>
                </span>
              ) : (
                <Building2 className="h-4 w-4 text-[#52525B]" />
              )
            ) : (
              <>
                <div className="min-w-0 text-left flex-1">
                  {isSauceActive ? (
                    <div className="flex items-center gap-2">
                      <SauceBrandMark tone="light" height={13} />
                      <span className="h-1.5 w-1.5 rounded-full bg-[#34D399] shrink-0" />
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#0F766E] shrink-0" />
                      <span className="text-xs font-semibold truncate">
                        {activeWorkspace.name === 'Primary Investment Workspace'
                          ? 'General VC Workspace'
                          : activeWorkspace.name}
                      </span>
                    </div>
                  )}
                  <div
                    className={`font-mono text-[10px] truncate mt-0.5 ${
                      isSauceActive ? 'text-white/70' : 'text-[#71717A]'
                    }`}
                  >
                    {isSauceActive
                      ? 'India Consumer · ₹4–5 cr'
                      : `${activeWorkspace.mandate.stageFocus} · ${activeWorkspace.mandate.geographyFocus}`}
                  </div>
                </div>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                    wsDropdownOpen ? 'rotate-180' : ''
                  } ${isSauceActive ? 'text-white/70' : 'text-[#71717A]'}`}
                />
              </>
            )}
          </button>
        </HoverTooltip>

        {/* Fund Organization Switcher Popover */}
        {wsDropdownOpen && (
          <div
            role="listbox"
            aria-label="Switch fund organization"
            className={`absolute ${
              isCollapsed ? 'left-full top-2 ml-2' : 'left-2.5 right-2.5 top-full mt-1.5'
            } w-[272px] max-w-[88vw] rounded-xl bg-white border border-[#E2DFD7] shadow-[0_18px_40px_-14px_rgba(17,19,24,0.22)] overflow-hidden z-50 view-enter`}
          >
            <div className="px-3 py-2 bg-[#FAF9F6] border-b border-[#E6E4DE] flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
                Fund Environment
              </span>
              <span className="font-mono text-[10px] text-[#71717A]">
                {workspaces.length + 1} available
              </span>
            </div>

            <div className="p-1.5 space-y-1 max-h-72 overflow-y-auto">
              {/* Featured Institutional Partner Workspace: Sauce.vc */}
              <button
                type="button"
                role="option"
                aria-selected={isSauceActive}
                onClick={() => {
                  onActivateSauce();
                  if (isMobile) onCloseMobile();
                }}
                className={`w-full flex items-start justify-between gap-2.5 px-2.5 py-2.5 rounded-lg text-left transition border ${
                  isSauceActive
                    ? 'bg-[#240B26] text-white border-[#3B153E]'
                    : 'bg-[#FAF9F6] hover:bg-[#240B26]/[0.06] text-[#111318] border-[#E6E4DE]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <SauceBrandMark tone={isSauceActive ? 'light' : 'dark'} height={14} />
                    <span
                      className={`font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        isSauceActive
                          ? 'bg-white/15 text-[#F97316]'
                          : 'bg-[#2B0D2C]/10 text-[#2B0D2C]'
                      }`}
                    >
                      Partner Fund
                    </span>
                  </div>
                  <div
                    className={`font-mono text-[10px] ${
                      isSauceActive ? 'text-white/75' : 'text-[#52525B]'
                    }`}
                  >
                    India Consumer · ₹4–5 cr · &lt;₹100 cr cap
                  </div>
                </div>
                {isSauceActive && <Check className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5" />}
              </button>

              <div className="px-2 pt-1.5 pb-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#A1A1AA]">
                Workspaces
              </div>

              {workspaces.map((ws) => {
                const active = !isSauceActive && ws.id === activeWorkspace.id;
                return (
                  <div
                    key={ws.id}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg transition border ${
                      active
                        ? 'bg-[#1D4ED8]/[0.06] border-[#1D4ED8]/25'
                        : 'border-transparent hover:bg-[#F4F2EC]'
                    }`}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onSwitchWorkspace(ws.id);
                        if (isMobile) onCloseMobile();
                      }}
                      className="flex-1 min-w-0 text-left flex items-start gap-2"
                    >
                      <span className="mt-0.5 shrink-0">
                        {active ? (
                          <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                        ) : (
                          <span className="block h-3.5 w-3.5 rounded-full border border-[#D4D4D8]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#111318] truncate">{ws.name}</div>
                        <div className="font-mono text-[10px] text-[#71717A] truncate tabular-nums">
                          {ws.mandate.stageFocus} · {ws.mandate.targetCheckRange}
                        </div>
                      </div>
                    </button>
                    {workspaces.length > 1 && !active && (
                      <button
                        type="button"
                        onClick={() => onDeleteWorkspace(ws.id)}
                        title={`Delete ${ws.name}`}
                        className="p-1 rounded text-[#71717A] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-2 border-t border-[#E6E4DE] bg-[#FAF9F6]">
              <button
                type="button"
                onClick={() => {
                  onOpenNewWorkspace();
                  if (isMobile) onCloseMobile();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-white hover:bg-[#111318] text-[#111318] hover:text-white border border-[#E2DFD7] text-xs font-medium interactive-press"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Fund Workspace</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Navigation Groups */}
      <nav
        aria-label="Workspace navigation"
        className="flex-1 min-h-0 overflow-y-auto px-2 py-3 space-y-4"
      >
        {coreNavGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            {!isCollapsed && (
              <div className="px-2.5 pb-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#8E8C84]">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              const useSauceTone = Boolean(item.sauceAccent && (active || isSauceActive));

              const btn = (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (item.view === 'sauce' && !isSauceActive) {
                      onActivateSauce();
                    } else {
                      onNavigate(item.view, { libraryMode: item.libraryMode });
                    }
                    if (isMobile) onCloseMobile();
                  }}
                  className={`relative flex items-center rounded-lg text-[12.5px] interactive-press ${
                    isCollapsed
                      ? 'justify-center h-9 w-9 mx-auto px-0 shrink-0'
                      : 'w-full justify-between gap-2 px-2.5 py-1.5'
                  } ${
                    active
                      ? useSauceTone
                        ? 'bg-[#240B26] text-white font-medium shadow-xs'
                        : item.heroProduct
                          ? 'bg-white text-[#111318] font-medium border border-[#0F766E]/25 shadow-[0_1px_2px_rgba(15,118,110,0.06)]'
                          : 'bg-white text-[#111318] font-medium border border-[#E6E4DE] shadow-[0_1px_2px_rgba(17,19,24,0.04)]'
                      : 'text-[#52525B] hover:text-[#111318] hover:bg-[#EAE8E1]/75 border border-transparent'
                  }`}
                >
                  {/* Crisp 2px Left Active Hairline Bar */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 ${
                        isCollapsed ? 'top-2 bottom-2' : 'top-1.5 bottom-1.5'
                      } w-[2px] rounded-r-full transition-opacity duration-150 ${
                        useSauceTone
                          ? 'bg-[#F97316]'
                          : item.heroProduct
                            ? 'bg-[#0F766E]'
                            : 'bg-[#111318]'
                      }`}
                    />
                  )}
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 transition-colors duration-150 ${
                        active
                          ? useSauceTone
                            ? 'text-[#F97316]'
                            : item.heroProduct
                              ? 'text-[#0F766E]'
                              : 'text-[#111318]'
                          : 'text-[#71717A]'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge && (
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded tabular-nums shrink-0 transition-colors duration-150 ${
                        item.heroProduct
                          ? active
                            ? 'bg-[#0F766E] text-white font-semibold'
                            : 'bg-[#0F766E]/12 text-[#0F766E] font-semibold'
                          : active && useSauceTone
                            ? 'bg-white/15 text-white'
                            : item.sauceAccent
                              ? 'bg-[#2B0D2C]/10 text-[#2B0D2C]'
                              : 'bg-[#ECEAE3] text-[#52525B]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );

              return (
                <HoverTooltip key={item.id} label={item.label} disabled={!isCollapsed}>
                  {btn}
                </HoverTooltip>
              );
            })}
          </div>
        ))}

        {/* Progressive Disclosure: Specialist Sourcing & Platform Tools */}
        {!isCollapsed && (
          <div className="pt-2 border-t border-[#E6E4DE]/80 space-y-0.5">
            <button
              type="button"
              onClick={() => setToolsExpanded((v) => !v)}
              aria-expanded={toolsExpanded}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-mono uppercase tracking-[0.12em] text-[#71717A] hover:text-[#111318] hover:bg-[#EAE8E1]/60 interactive-press"
            >
              <span>Platform &amp; Tools ({platformToolsItems.length})</span>
              <ChevronRight
                className={`h-3 w-3 transition-transform duration-200 ${
                  toolsExpanded ? 'rotate-90' : ''
                }`}
              />
            </button>

            {toolsExpanded && (
              <div className="space-y-0.5 pt-0.5 tab-content-enter">
                {platformToolsItems.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        onNavigate(item.view, { libraryMode: item.libraryMode });
                        if (isMobile) onCloseMobile();
                      }}
                      className={`relative w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12px] interactive-press ${
                        active
                          ? 'bg-white text-[#111318] font-medium border border-[#E6E4DE] shadow-[0_1px_2px_rgba(17,19,24,0.04)]'
                          : 'text-[#64748B] hover:text-[#111318] hover:bg-[#EAE8E1]/75 border border-transparent'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-r-full bg-[#111318]"
                        />
                      )}
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 transition-colors duration-150 ${
                          active ? 'text-[#111318]' : 'text-[#8E8C84]'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Bottom Collapse Expand Control (when collapsed) */}
      {!isMobile && isCollapsed && (
        <div className="p-2 border-t border-[#E6E4DE] flex justify-center shrink-0">
          <HoverTooltip label="Expand sidebar">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#52525B] hover:text-[#111318] hover:bg-[#ECEAE3] interactive-press"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </HoverTooltip>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Persistent Collapsible Desktop Institutional Sidebar */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden lg:flex flex-col shrink-0 bg-[#F5F4EF] border-r border-[#E6E4DE] h-screen sticky top-0 z-30 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[64px]' : 'w-[244px]'
        }`}
      >
        {renderNavBody(collapsed, false)}
      </aside>

      {/* Responsive Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#111318]/45 backdrop-blur-[2px] sauce-overlay-enter"
          onClick={onCloseMobile}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="w-[272px] max-w-[85vw] h-full bg-[#F5F4EF] border-r border-[#E6E4DE] shadow-2xl drawer-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
