'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { SAUCE_MANDATE } from '@/lib/radar/sauce/lens';

/**
 * Authentic Sauce.vc wordmark bundled from https://sauce.vc/wp-content/uploads/2026/06/sauce-logo.svg
 * Gracefully degrades to a crisp typographic mark if the image asset cannot be loaded.
 */
export function SauceBrandMark({
  tone = 'dark',
  height = 18,
  className = '',
}: {
  tone?: 'dark' | 'light';
  height?: number;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const src =
    tone === 'light'
      ? '/brands/sauce-logo-light.svg'
      : '/brands/sauce-logo-dark.svg';
  const width = Math.round((height / 30) * 126);

  if (imgFailed) {
    return (
      <span
        className={`inline-flex items-baseline font-display font-bold tracking-tight ${
          tone === 'light' ? 'text-white' : 'text-[#2B0D2C]'
        } ${className}`}
        style={{ fontSize: `${Math.max(12, Math.round(height * 0.85))}px` }}
      >
        sauce
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#D93A0F] ml-0.5" />
      </span>
    );
  }

  return (
    <img
      src={src}
      alt="Sauce.vc"
      width={width}
      height={height}
      onError={() => setImgFailed(true)}
      className={`inline-block shrink-0 select-none ${className}`}
      style={{ height: `${height}px`, width: 'auto' }}
    />
  );
}

/**
 * Refined, restrained institutional transition card shown briefly when activating the Sauce.vc workspace.
 * Displays authentic Sauce.vc identity and actual configured mandate parameters (never fabricated).
 */
export function SauceWorkspaceTransitionOverlay({
  visible,
  onComplete,
}: {
  visible: boolean;
  onComplete: () => void;
}) {
  useEffect(() => {
    if (!visible) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduced ? 120 : 880;
    const timer = window.setTimeout(onComplete, duration);
    return () => window.clearTimeout(timer);
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Entering Sauce.vc institutional workspace"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#140715]/55 backdrop-blur-[6px] p-4 sauce-overlay-enter"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#240B26] border border-white/15 shadow-2xl p-7 text-white space-y-5 sauce-card-enter">
        <div className="flex items-center justify-between">
          <SauceBrandMark tone="light" height={24} />
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/15 font-mono text-[10px] uppercase tracking-wider text-white/90">
            <ShieldCheck className="h-3 w-3 text-[#F97316]" />
            Fund Workspace
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="editorial-heading text-[22px] leading-snug text-white">
            Entering Sauce.vc Investment Desk
          </div>
          <p className="text-xs text-white/75 leading-relaxed">
            Activating India-first consumer brand filters, PLAY scorecard gates, and calibrated return thresholds.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
          <div className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-2">
            <div className="text-white/60 text-[10px]">First Cheque</div>
            <div className="font-semibold text-white mt-0.5">
              ₹{SAUCE_MANDATE.firstChequeCr[0]}–{SAUCE_MANDATE.firstChequeCr[1]} cr
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-2">
            <div className="text-white/60 text-[10px]">Val Cap</div>
            <div className="font-semibold text-white mt-0.5">
              &lt; ₹{SAUCE_MANDATE.valuationCapCr} cr
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.06] border border-white/10 px-2.5 py-2">
            <div className="text-white/60 text-[10px]">Margin Floor</div>
            <div className="font-semibold text-white mt-0.5">
              &gt;{SAUCE_MANDATE.brandGrossMarginMin}% GM
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px] text-white/75">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
            Mandate &amp; PLAY rubric synchronized
          </span>
          <span className="font-mono text-[10px] text-white/55">India Consumer</span>
        </div>
      </div>
    </div>
  );
}
