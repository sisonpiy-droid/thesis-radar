'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { BreadcrumbCrumb } from '@/lib/navigation/routes';

/* -------------------------------------------------------------------------- */
/* ThesisRadar Institutional Design System Primitives                         */
/* Cohesive Linear × Stripe × Ramp × Notion institutional light language      */
/* -------------------------------------------------------------------------- */

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'sauce';
export type ButtonSize = 'xs' | 'sm' | 'md';

const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[#111318] hover:bg-[#1E3A8A] text-white border border-transparent shadow-xs',
  secondary:
    'bg-white hover:bg-[#F4F2EC] text-[#111318] border border-[#E2DFD7] hover:border-[#CFCBC0]',
  ghost:
    'bg-transparent hover:bg-[#F4F2EC] text-[#3F3F46] hover:text-[#111318] border border-transparent',
  danger:
    'bg-white hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#B91C1C]/30',
  sauce:
    'bg-[#2B0D2C] hover:bg-[#3F1441] text-white border border-transparent shadow-xs',
};

const BTN_SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[11px] rounded-md gap-1.5',
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-xs rounded-lg gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const pressClass = className.includes('interactive-press') ? '' : 'interactive-press';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium ${pressClass} disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap ${BTN_VARIANTS[variant]} ${BTN_SIZES[size]} ${className}`}
      {...props}
    />
  );
}

export type BadgeTone = 'neutral' | 'cobalt' | 'verified' | 'assumption' | 'risk' | 'sauce';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-[#F4F2EC] text-[#3F3F46] border-[#E6E4DE]',
  cobalt: 'bg-[#1D4ED8]/[0.08] text-[#1D4ED8] border-[#1D4ED8]/20',
  verified: 'bg-[#0F766E]/[0.08] text-[#0F766E] border-[#0F766E]/25',
  assumption: 'bg-[#B45309]/[0.08] text-[#B45309] border-[#B45309]/25',
  risk: 'bg-[#B91C1C]/[0.08] text-[#B91C1C] border-[#B91C1C]/25',
  sauce: 'bg-[#2B0D2C]/[0.08] text-[#2B0D2C] border-[#2B0D2C]/20',
};

export function Badge({
  tone = 'neutral',
  mono = false,
  className = '',
  children,
}: {
  tone?: BadgeTone;
  mono?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium leading-tight ${
        mono ? 'font-mono tabular-nums text-[10px]' : ''
      } ${BADGE_TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function SurfaceCard({
  className = '',
  interactive = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={`bg-white border border-[#E6E4DE] rounded-xl shadow-[0_1px_2px_rgba(17,19,24,0.03)] ${
        interactive
          ? 'transition duration-150 hover:border-[#CFCBC0] hover:shadow-[0_10px_28px_-16px_rgba(17,19,24,0.12)]'
          : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  actions,
  className = '',
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#E6E4DE] ${className}`}>
      <div className="space-y-1 min-w-0">
        {eyebrow && (
          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#71717A]">
            {eyebrow}
          </div>
        )}
        <h1 className="editorial-heading text-[26px] sm:text-[30px] leading-tight font-normal text-[#111318]">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-[13px] text-[#52525B] max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function BreadcrumbTrail({
  items,
  onNavigateHref,
}: {
  items: BreadcrumbCrumb[];
  onNavigateHref: (href: string) => void;
}) {
  const lastCrumb = items[items.length - 1];
  const parentCrumb = items.length > 1 ? items[items.length - 2] : null;

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 min-w-0 text-xs">
      {/* Compact mobile breadcrumb (parent + current) prevents cramped multi-ellipsis */}
      <div className="flex sm:hidden items-center gap-1 min-w-0">
        {parentCrumb?.href && (
          <>
            <button
              type="button"
              onClick={() => onNavigateHref(parentCrumb.href!)}
              className="text-[#71717A] hover:text-[#111318] transition truncate max-w-[90px] rounded px-1 py-0.5 hover:bg-[#F4F2EC]"
            >
              {parentCrumb.label}
            </button>
            <ChevronRight className="h-3 w-3 text-[#A1A1AA] shrink-0" aria-hidden="true" />
          </>
        )}
        {lastCrumb && (
          <span aria-current="page" className="font-medium text-[#111318] truncate max-w-[165px] px-0.5">
            {lastCrumb.label}
          </span>
        )}
      </div>

      {/* Full desktop breadcrumb trail */}
      <ol className="hidden sm:flex items-center gap-1 min-w-0 overflow-hidden">
        {items.map((crumb, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${crumb.label}-${idx}`} className="flex items-center gap-1 min-w-0">
              {idx > 0 && (
                <ChevronRight className="h-3 w-3 text-[#A1A1AA] shrink-0" aria-hidden="true" />
              )}
              {crumb.href && !isLast ? (
                <button
                  type="button"
                  onClick={() => onNavigateHref(crumb.href!)}
                  className="text-[#71717A] hover:text-[#111318] transition truncate max-w-[140px] md:max-w-[200px] rounded px-1 py-0.5 hover:bg-[#F4F2EC]"
                >
                  {crumb.label}
                </button>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className="font-medium text-[#111318] truncate max-w-[180px] md:max-w-[280px] px-1 py-0.5"
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse motion-reduce:animate-none rounded-lg bg-[#EFECE6] ${className}`}
    />
  );
}

export function ThesisReaderSkeleton() {
  return (
    <div
      className="space-y-6 tab-content-enter motion-reduce:animate-none"
      aria-busy="true"
      aria-label="Loading investment thesis"
    >
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <SkeletonBlock className="h-4 w-44" />
          <SkeletonBlock className="h-7 w-28" />
        </div>
        <SkeletonBlock className="h-8 w-3/4" />
        <SkeletonBlock className="h-4 w-1/2" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <SkeletonBlock className="h-16 w-full" />
          <SkeletonBlock className="h-16 w-full" />
          <SkeletonBlock className="h-16 w-full" />
          <SkeletonBlock className="h-16 w-full" />
        </div>
      </SurfaceCard>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <SurfaceCard className="p-5 lg:col-span-2 space-y-3">
          <SkeletonBlock className="h-5 w-40" />
          <SkeletonBlock className="h-3.5 w-full" />
          <SkeletonBlock className="h-3.5 w-11/12" />
          <SkeletonBlock className="h-3.5 w-4/5" />
          <SkeletonBlock className="h-40 w-full mt-2" />
        </SurfaceCard>
        <SurfaceCard className="p-5 space-y-3">
          <SkeletonBlock className="h-5 w-32" />
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-12 w-full" />
          <SkeletonBlock className="h-12 w-full" />
        </SurfaceCard>
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-dashed border-[#D6D3CC] bg-white/70 px-6 py-12 text-center space-y-3">
      <div className="mx-auto h-10 w-10 rounded-full bg-[#F4F2EC] border border-[#E6E4DE] flex items-center justify-center text-[#52525B]">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <h3 className="text-sm font-semibold text-[#111318]">{title}</h3>
        <p className="text-xs text-[#71717A] leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-2 flex justify-center">{action}</div>}
    </div>
  );
}

/** Accessible hover/focus tooltip positioned in fixed viewport coordinates (never clipped by overflow-y-auto nav) */
export function HoverTooltip({
  label,
  disabled = false,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!coords) return;
    const dismiss = () => setCoords(null);
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [coords]);

  if (disabled) return <>{children}</>;

  const showTooltip = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const top = Math.max(18, Math.min(window.innerHeight - 18, rect.top + rect.height / 2));
    setCoords({
      top,
      left: rect.right + 10,
    });
  };

  const hideTooltip = () => setCoords(null);

  return (
    <div
      ref={triggerRef}
      className="relative flex items-center"
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
    >
      {children}
      {coords && (
        <span
          role="tooltip"
          style={{ top: coords.top, left: coords.left }}
          className="pointer-events-none fixed -translate-y-1/2 z-[70]"
        >
          <span
            style={{ animationDuration: '140ms' }}
            className="block px-2.5 py-1 rounded-md bg-[#111318] text-white text-[11px] font-medium whitespace-nowrap shadow-md tab-content-enter transition-opacity duration-150 motion-reduce:animate-none"
          >
            {label}
          </span>
        </span>
      )}
    </div>
  );
}
