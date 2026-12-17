'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  Crosshair,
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
import { useAnimePanelReveal, useAnimeStateConfirm } from '@/lib/motion/animeMotion';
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
      <rect x="0.5" y="0.5" width="27" height="27" rx="7" fill="#1C1B18" stroke="#33302B" />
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
        { id: 'demand-gaps', view: 'demand-gaps', label: 'Demand Gaps', icon: Crosshair },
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

  // Restrained Anime.js v4 active-state confirmation on route switches (skips initial mount)
  const activeNavKey = `${activeView}:${libraryMode}`;
  const prevNavKeyRef = useRef<string>(activeNavKey);
  const [navConfirmKey, setNavConfirmKey] = useState<string | null>(null);
  const activeNavItemRef = useRef<HTMLButtonElement | null>(null);
  const wsPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (prevNavKeyRef.current !== activeNavKey) {
      prevNavKeyRef.current = activeNavKey;
      setNavConfirmKey(activeNavKey);
    }
  }, [activeNavKey]);

  useAnimeStateConfirm(activeNavItemRef, navConfirmKey);
  useAnimePanelReveal(wsPopoverRef, [wsDropdownOpen], {
    y: 5,
    duration: 180,
    disabled: !wsDropdownOpen,
  });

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
        className={`h-14 shrink-0 border-b border-[#E4DFD3] flex items-center ${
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
              <div className="font-display text-[13.5px] font-semibold tracking-[-0.02em] text-[#1C1B18] group-hover:text-[#254EDB] transition-colors duration-150 truncate">
                ThesisRadar
              </div>
              <div className="font-mono text-[9.5px] uppercase tracking-[0.13em] text-[#7D786F] truncate mt-0.5">
                {isSauceActive ? 'Sauce.vc Edition' : 'VC Intelligence OS'}
              </div>
            </div>
          )}
        </button>

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#5C5850] hover:text-[#1C1B18] hover:bg-white/60 interactive-press"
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
        className={`relative shrink-0 border-b border-[#E4DFD3] ${
          isCollapsed ? 'p-2 flex justify-center' : 'px-2.5 py-2.5'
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
                ? 'bg-[#240B26] text-white border-[#3B153E] hover:bg-[#311034] shadow-[0_1px_2px_rgba(36,11,38,0.18)]'
                : 'bg-white text-[#1C1B18] border-[#E4DFD3] hover:border-[#D5CFC2] shadow-[0_1px_3px_rgba(28,27,24,0.06)]'
            }`}
          >
            {isCollapsed ? (
              isSauceActive ? (
                <span className="font-display text-xs font-bold text-white">
                  S<span className="text-[#F97316]">.</span>
                </span>
              ) : (
                <Building2 className="h-4 w-4 text-[#5C5850]" />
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
                      <span className="h-1.5 w-1.5 rounded-full bg-[#157363] shrink-0" />
                      <span className="text-xs font-semibold tracking-[-0.01em] truncate">
                        {activeWorkspace.name === 'Primary Investment Workspace'
                          ? 'General VC Workspace'
                          : activeWorkspace.name}
                      </span>
                    </div>
                  )}
                  <div
                    className={`font-mono text-[10px] truncate mt-0.5 tabular-nums ${
                      isSauceActive ? 'text-white/70' : 'text-[#7D786F]'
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
                  } ${isSauceActive ? 'text-white/70' : 'text-[#7D786F]'}`}
                />
              </>
            )}
          </button>
        </HoverTooltip>

        {/* Fund Organization Switcher Popover */}
        {wsDropdownOpen && (
          <div
            ref={mobileOpen ? (isMobile ? wsPopoverRef : undefined) : !isMobile ? wsPopoverRef : undefined}
            role="listbox"
            aria-label="Switch fund organization"
            className={`absolute ${
              isCollapsed ? 'left-full top-2 ml-2' : 'left-2.5 right-2.5 top-full mt-1.5'
            } w-[272px] max-w-[88vw] rounded-xl bg-white border border-[#E6E1D6] shadow-[0_18px_40px_-14px_rgba(28,27,24,0.18)] overflow-hidden z-50`}
          >
            <div className="px-3 py-2 bg-[#F5F2EB] border-b border-[#E6E1D6] flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7D786F]">
                Fund Environment
              </span>
              <span className="font-mono text-[10px] text-[#7D786F] tabular-nums">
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
                className={`w-full flex items-start justify-between gap-2.5 px-2.5 py-2.5 rounded-lg text-left transition-colors duration-150 border ${
                  isSauceActive
                    ? 'bg-[#240B26] text-white border-[#3B153E]'
                    : 'bg-[#F5F2EB] hover:bg-[#240B26]/[0.05] text-[#1C1B18] border-[#E6E1D6]'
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
                    className={`font-mono text-[10px] tabular-nums ${
                      isSauceActive ? 'text-white/75' : 'text-[#4F4C45]'
                    }`}
                  >
                    India Consumer · ₹4–5 cr · &lt;₹100 cr cap
                  </div>
                </div>
                {isSauceActive && <Check className="h-4 w-4 text-[#34D399] shrink-0 mt-0.5" />}
              </button>

              <div className="px-2 pt-1.5 pb-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[#8A847A]">
                Workspaces
              </div>

              {workspaces.map((ws) => {
                const active = !isSauceActive && ws.id === activeWorkspace.id;
                return (
                  <div
                    key={ws.id}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg transition-colors duration-150 border ${
                      active
                        ? 'bg-[#254EDB]/[0.06] border-[#254EDB]/20'
                        : 'border-transparent hover:bg-[#EFECE4]/75'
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
                          <Check className="h-3.5 w-3.5 text-[#254EDB]" />
                        ) : (
                          <span className="block h-3.5 w-3.5 rounded-full border border-[#D5CFC2]" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[#1C1B18] truncate">{ws.name}</div>
                        <div className="font-mono text-[10px] text-[#7D786F] truncate tabular-nums">
                          {ws.mandate.stageFocus} · {ws.mandate.targetCheckRange}
                        </div>
                      </div>
                    </button>
                    {workspaces.length > 1 && !active && (
                      <button
                        type="button"
                        onClick={() => onDeleteWorkspace(ws.id)}
                        title={`Delete ${ws.name}`}
                        className="p-1 rounded text-[#7D786F] hover:text-[#BE123C] hover:bg-[#FFF1F2] transition-colors shrink-0"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="p-2 border-t border-[#E6E1D6] bg-[#F5F2EB]">
              <button
                type="button"
                onClick={() => {
                  onOpenNewWorkspace();
                  if (isMobile) onCloseMobile();
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-lg bg-white hover:bg-[#1C1B18] text-[#1C1B18] hover:text-white border border-[#E6E1D6] hover:border-[#1C1B18] text-xs font-medium interactive-press"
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
        className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3.5 space-y-5"
      >
        {coreNavGroups.map((group, groupIndex) => (
          <div key={group.label} className="space-y-0.5">
            {isCollapsed ? (
              groupIndex > 0 ? (
                <div
                  aria-hidden="true"
                  className="mx-auto mb-2.5 w-6 h-px bg-[#E4DFD3]"
                />
              ) : null
            ) : (
              <div className="px-2.5 pb-1.5 font-mono text-[9.5px] font-medium uppercase tracking-[0.13em] text-[#8A847A] select-none">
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
                  ref={!isMobile && active ? activeNavItemRef : undefined}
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
                  className={`group/nav relative flex items-center rounded-lg text-[12.5px] leading-snug interactive-press ${
                    isCollapsed
                      ? 'justify-center h-9 w-9 mx-auto px-0 shrink-0'
                      : 'w-full justify-between gap-2 px-2.5 py-[7px]'
                  } ${
                    active
                      ? useSauceTone
                        ? 'bg-[#240B26] text-white font-medium border border-[#3B153E] shadow-[0_1px_3px_rgba(36,11,38,0.18)]'
                        : 'bg-white text-[#1C1B18] font-medium border border-transparent shadow-[0_1px_3px_rgba(28,27,24,0.08),0_0_0_1px_rgba(28,27,24,0.045)]'
                      : 'text-[#5C5850] hover:bg-white/60 hover:text-[#1C1B18] border border-transparent'
                  }`}
                >
                  {/* Refined Left Active Cobalt Accent Indicator */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 ${
                        isCollapsed ? 'top-2 bottom-2' : 'top-1.5 bottom-1.5'
                      } w-[2.5px] rounded-r-full transition-opacity duration-150 ${
                        useSauceTone ? 'bg-[#F97316]' : 'bg-[#254EDB]'
                      }`}
                    />
                  )}
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 transition-[color,transform] duration-150 ${
                        active
                          ? useSauceTone
                            ? 'text-[#F97316] scale-[1.06] motion-reduce:scale-100'
                            : 'text-[#254EDB] scale-[1.06] motion-reduce:scale-100'
                          : 'text-[#7D786F] group-hover/nav:text-[#4F4C45]'
                      }`}
                    />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge && (
                    <span
                      className={`font-mono text-[9.5px] leading-none px-1.5 py-[3px] rounded border tabular-nums shrink-0 tracking-[0.06em] transition-colors duration-150 ${
                        item.heroProduct
                          ? active
                            ? 'bg-[#254EDB] text-white border-[#254EDB] font-semibold'
                            : 'bg-[#254EDB]/[0.07] text-[#254EDB] border-[#254EDB]/20 font-semibold'
                          : active && useSauceTone
                            ? 'bg-white/15 text-white/95 border-white/15'
                            : item.sauceAccent
                              ? 'bg-[#2B0D2C]/[0.06] text-[#2B0D2C] border-[#2B0D2C]/15'
                              : active
                                ? 'bg-[#F5F2EB] text-[#4F4C45] border-[#E6E1D6]'
                                : 'bg-white/70 text-[#7D786F] border-[#E4DFD3]'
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
          <div className="pt-3 border-t border-[#E4DFD3] space-y-0.5">
            <button
              type="button"
              onClick={() => setToolsExpanded((v) => !v)}
              aria-expanded={toolsExpanded}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[9.5px] font-mono font-medium uppercase tracking-[0.13em] text-[#8A847A] hover:text-[#1C1B18] hover:bg-white/60 interactive-press"
            >
              <span>Platform &amp; Tools ({platformToolsItems.length})</span>
              <ChevronRight
                className={`h-3 w-3 transition-transform duration-200 ${
                  toolsExpanded ? 'rotate-90' : ''
                }`}
              />
            </button>

            {toolsExpanded && (
              <div className="space-y-0.5 pt-1 tab-content-enter">
                {platformToolsItems.map((item) => {
                  const Icon = item.icon;
                  const active = isItemActive(item);
                  return (
                    <button
                      key={item.id}
                      ref={!isMobile && active ? activeNavItemRef : undefined}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        onNavigate(item.view, { libraryMode: item.libraryMode });
                        if (isMobile) onCloseMobile();
                      }}
                      className={`group/nav relative w-full flex items-center gap-2.5 px-2.5 py-[6px] rounded-lg text-[12px] leading-snug interactive-press ${
                        active
                          ? 'bg-white text-[#1C1B18] font-medium border border-transparent shadow-[0_1px_3px_rgba(28,27,24,0.08),0_0_0_1px_rgba(28,27,24,0.045)]'
                          : 'text-[#5C5850] hover:bg-white/60 hover:text-[#1C1B18] border border-transparent'
                      }`}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full bg-[#254EDB]"
                        />
                      )}
                      <Icon
                        className={`h-3.5 w-3.5 shrink-0 transition-[color,transform] duration-150 ${
                          active
                            ? 'text-[#254EDB] scale-[1.06] motion-reduce:scale-100'
                            : 'text-[#7D786F] group-hover/nav:text-[#4F4C45]'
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
        <div className="p-2 border-t border-[#E4DFD3] flex justify-center shrink-0">
          <HoverTooltip label="Expand sidebar">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-[#5C5850] hover:text-[#1C1B18] hover:bg-white/60 interactive-press"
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
        className={`hidden lg:flex flex-col shrink-0 bg-[#EFECE4]/90 border-r border-[#E4DFD3] h-screen sticky top-0 z-30 transition-[width] duration-200 ease-out ${
          collapsed ? 'w-[64px]' : 'w-[244px]'
        }`}
      >
        {renderNavBody(collapsed, false)}
      </aside>

      {/* Responsive Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#1C1B18]/35 backdrop-blur-[2px] sauce-overlay-enter"
          onClick={onCloseMobile}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation"
            className="w-[272px] max-w-[85vw] h-full bg-[#EFECE4] border-r border-[#E4DFD3] shadow-[0_24px_60px_-16px_rgba(28,27,24,0.24)] drawer-enter"
            onClick={(e) => e.stopPropagation()}
          >
            {renderNavBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
