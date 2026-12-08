'use client';

// Priority 1 — Shared Research Loading & Waiting Experience
// Used by HomeWorkspaceView and NewThesisWizardView.
// Authoritative stage progression (zero fabricated percentages or fake motion when stopped),
// Anime.js v4 SVG progress ring & checkmark draw-ins, Bklit-inspired loading->ready
// signal horizon bar, and immediate non-blocking transition to completed thesis content.

import React, { useEffect, useMemo, useRef } from 'react';
import { animate, cleanInlineStyles } from 'animejs';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import {
  MOTION_TOKENS,
  isReducedMotionPreferred,
  usePrefersReducedMotion,
} from '@/lib/motion/animeMotion';

export interface ResearchStageItem {
  stepIndex: number;
  stepId: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  detail?: string;
  summary?: string;
  durationMs?: number;
}

export interface ResearchProgressStageProps {
  queryLabel: string;
  steps: ResearchStageItem[];
  isStreaming: boolean;
  elapsedMs: number;
  runId?: string | null;
  errorMessage?: string | null;
  completedTitle?: string | null;
  onOpenCompleted?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
  onDismiss?: () => void;
}

function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 1000) return `${Math.round(safe)}ms`;
  return `${(safe / 1000).toFixed(1)}s`;
}

export function ResearchProgressStage({
  queryLabel,
  steps,
  isStreaming,
  elapsedMs,
  runId,
  errorMessage,
  completedTitle,
  onOpenCompleted,
  onCancel,
  onRetry,
  onDismiss,
}: ResearchProgressStageProps) {
  const reducedMotion = usePrefersReducedMotion();
  const ringRef = useRef<SVGCircleElement | null>(null);
  const railRef = useRef<HTMLDivElement | null>(null);
  const prevCompletedRef = useRef<number>(0);

  const totalSteps = Math.max(1, steps.length);
  const completedCount = useMemo(
    () => steps.filter((s) => s.status === 'completed').length,
    [steps]
  );
  const failedStep = useMemo(() => steps.find((s) => s.status === 'failed'), [steps]);
  const runningStep = useMemo(() => steps.find((s) => s.status === 'running'), [steps]);
  const isCompleted = !isStreaming && !errorMessage && !failedStep && completedCount === totalSteps;
  const isPartialOrFailed = !isStreaming && (Boolean(errorMessage) || Boolean(failedStep));

  // Authoritative fraction ONLY from real completed stages (never fabricated percentages)
  const exactFraction = completedCount / totalSteps;
  const ringRadius = 15;
  const circumference = 2 * Math.PI * ringRadius;
  const targetOffset = circumference * (1 - exactFraction);

  // Smooth Anime.js arc transition on actual stage completions
  useEffect(() => {
    const circle = ringRef.current;
    if (!circle) return;
    if (reducedMotion || isReducedMotionPreferred()) {
      circle.style.strokeDashoffset = String(targetOffset);
      return;
    }
    const anim = animate(circle, {
      strokeDashoffset: targetOffset,
      duration: 380,
      ease: MOTION_TOKENS.easeEditorial,
    });
    return () => {
      anim.pause();
    };
  }, [targetOffset, reducedMotion]);

  // Crisp single-shot subtle pulse on newly completed step row
  useEffect(() => {
    if (completedCount > prevCompletedRef.current && railRef.current && !isReducedMotionPreferred()) {
      const newlyCompleted = railRef.current.querySelector<HTMLElement>(
        `[data-stage-idx="${completedCount - 1}"]`
      );
      if (newlyCompleted) {
        const anim = animate(newlyCompleted, {
          opacity: [0.78, 1],
          translateY: [3, 0],
          duration: MOTION_TOKENS.transitionMs,
          ease: MOTION_TOKENS.easeEditorial,
          onComplete: () => cleanInlineStyles(anim),
        });
      }
    }
    prevCompletedRef.current = completedCount;
  }, [completedCount]);

  return (
    <div
      ref={railRef}
      aria-live="polite"
      className="rounded-2xl bg-white border border-[#E6E4DE] shadow-sm overflow-hidden view-enter"
    >
      {/* Top Cockpit Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#FAF9F6] border-b border-[#E6E4DE] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Authoritative SVG Progress Ring */}
          <div className="relative h-9 w-9 shrink-0 flex items-center justify-center">
            <svg className="h-9 w-9 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
              <circle
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke="#E6E4DE"
                strokeWidth="2.5"
              />
              <circle
                ref={ringRef}
                cx="18"
                cy="18"
                r={ringRadius}
                fill="none"
                stroke={
                  isCompleted
                    ? '#0F766E'
                    : isPartialOrFailed
                      ? '#B45309'
                      : '#1D4ED8'
                }
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center">
              {isCompleted ? (
                <Check className="h-3.5 w-3.5 text-[#0F766E]" />
              ) : isPartialOrFailed ? (
                <AlertTriangle className="h-3.5 w-3.5 text-[#B45309]" />
              ) : isStreaming ? (
                <span className="font-mono text-[9.5px] font-bold text-[#1D4ED8] tabular-nums">
                  {completedCount}/{totalSteps}
                </span>
              ) : (
                <span className="font-mono text-[9.5px] font-semibold text-[#71717A] tabular-nums">
                  {completedCount}/{totalSteps}
                </span>
              )}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs sm:text-[13px] font-semibold text-[#111318] truncate">
                {isStreaming
                  ? `Researching · ${queryLabel}`
                  : isCompleted
                    ? `Research Complete · ${completedTitle || queryLabel}`
                    : `Interrupted at Stage ${Math.min(totalSteps, completedCount + 1)} · ${queryLabel}`}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] uppercase tracking-wider font-semibold ${
                  isCompleted
                    ? 'bg-[#0F766E]/10 text-[#0F766E]'
                    : isPartialOrFailed
                      ? 'bg-[#B45309]/10 text-[#B45309]'
                      : 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
                }`}
              >
                {isCompleted ? 'Ready' : isPartialOrFailed ? 'Stopped' : 'Live'}
              </span>
            </div>
            <div className="font-mono text-[10.5px] text-[#71717A] tabular-nums mt-0.5">
              {runningStep && isStreaming
                ? `Current stage: ${runningStep.label}`
                : `${completedCount} of ${totalSteps} stages verified`}
              {' · '}
              Elapsed {formatDuration(elapsedMs)}
              {runId ? ` · run:${runId.slice(0, 12)}` : ''}
            </div>
          </div>
        </div>

        {/* Immediate Actions — never blocked by decorative animations */}
        <div className="flex items-center gap-2 shrink-0">
          {isStreaming && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEF2F2] border border-[#E6E4DE] hover:border-[#B91C1C]/35 text-[11px] font-medium text-[#52525B] hover:text-[#B91C1C] transition interactive-press"
            >
              <Square className="h-3 w-3" />
              <span>Stop</span>
            </button>
          )}
          {isPartialOrFailed && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#111318] hover:bg-[#27272A] text-white text-xs font-semibold transition interactive-press"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry</span>
            </button>
          )}
          {isCompleted && onOpenCompleted && (
            <button
              type="button"
              onClick={onOpenCompleted}
              className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold transition interactive-press"
            >
              <span>Open Thesis Reader</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
          {!isStreaming && onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Hide research stage panel"
              className="p-1.5 rounded-md text-[#71717A] hover:text-[#111318] hover:bg-[#EFECE6] transition"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Bklit-Inspired Segmented Stage Horizon Bar (Strict 1:1 Mapping to Real Stages) */}
      <div
        className="grid gap-1 px-4 sm:px-5 pt-3 pb-1 bg-white"
        style={{ gridTemplateColumns: `repeat(${totalSteps}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {steps.map((s) => (
          <div
            key={s.stepId}
            className="h-1.5 rounded-full bg-[#EFECE6] overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                s.status === 'completed'
                  ? 'w-full bg-[#0F766E]'
                  : s.status === 'failed'
                    ? 'w-full bg-[#B91C1C]'
                    : s.status === 'running' && isStreaming
                      ? `w-3/5 bg-[#1D4ED8] ${reducedMotion ? '' : 'bklit-stage-sweep'}`
                      : 'w-0'
              }`}
            />
          </div>
        ))}
      </div>

      {/* Stage-by-Stage Authoritative Ledger */}
      <div className="divide-y divide-[#F4F2EC] px-4 sm:px-5 py-2">
        {steps.map((step) => {
          const isActive = step.status === 'running' && isStreaming;
          const isDone = step.status === 'completed';
          const isErr = step.status === 'failed';
          return (
            <div
              key={step.stepId}
              data-stage-idx={step.stepIndex}
              className={`py-2.5 flex items-start justify-between gap-3 transition-colors duration-200 ${
                isActive ? 'bg-[#F8FAFF] -mx-4 sm:-mx-5 px-4 sm:px-5' : ''
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {isDone ? (
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0F766E]/12 text-[#0F766E]">
                      <Check className="h-2.5 w-2.5 stroke-[2.5]" />
                    </span>
                  ) : isErr ? (
                    <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#B91C1C]/12 text-[#B91C1C]">
                      <AlertTriangle className="h-2.5 w-2.5" />
                    </span>
                  ) : isActive ? (
                    <Loader2
                      className={`h-4 w-4 text-[#1D4ED8] ${reducedMotion ? '' : 'animate-spin'}`}
                    />
                  ) : (
                    <span className="inline-block h-4 w-4 rounded-full border border-[#D6D3CC] bg-[#FAF9F6]" />
                  )}
                </div>

                <div className="min-w-0">
                  <div
                    className={`text-xs font-medium ${
                      isDone
                        ? 'text-[#111318]'
                        : isActive
                          ? 'text-[#1D4ED8] font-semibold'
                          : isErr
                            ? 'text-[#B91C1C] font-semibold'
                            : 'text-[#71717A]'
                    }`}
                  >
                    {step.label}
                  </div>
                  {(step.summary || step.detail) && (
                    <p className="text-[11px] text-[#52525B] mt-0.5 leading-relaxed">
                      {step.summary || step.detail}
                    </p>
                  )}
                </div>
              </div>

              <div className="font-mono text-[10px] text-[#71717A] tabular-nums shrink-0 pt-0.5">
                {isDone && step.durationMs !== undefined
                  ? formatDuration(step.durationMs)
                  : isActive
                    ? 'running'
                    : isErr
                      ? 'failed'
                      : 'queued'}
              </div>
            </div>
          );
        })}
      </div>

      {/* Explicit Error/Partial Footer (never hidden behind motion) */}
      {errorMessage && !isStreaming && (
        <div
          role="alert"
          className="px-4 sm:px-5 py-2.5 bg-[#FEF2F2] border-t border-[#B91C1C]/20 text-[11.5px] text-[#991B1B]"
        >
          {errorMessage}
        </div>
      )}
    </div>
  );
}
