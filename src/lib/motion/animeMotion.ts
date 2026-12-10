'use client';

// Central Anime.js v4 Motion Design System for ThesisRadar
// Single source of truth for restrained institutional motion, SVG draw-ins,
// staggered reveals, tab indicators, and strict prefers-reduced-motion compliance.

import { useEffect, useState, type DependencyList, type RefObject } from 'react';
import {
  animate,
  cleanInlineStyles,
  createScope,
  cubicBezier,
  stagger,
  svg,
} from 'animejs';

export const MOTION_TOKENS = {
  /** Micro-interactions: buttons, pills, tabs, badges (120–200ms) */
  microMs: 160,
  /** Small transitions: drawers, modals, inline panels (180–280ms) */
  transitionMs: 240,
  /** Section/module entrances: calm translateY + opacity (250–400ms) */
  sectionMs: 340,
  /** Chart clip-reveal & SVG path draw-in (500–900ms, inspired by Bklit) */
  chartRevealMs: 720,
  /** Stagger interval between sibling elements (30–70ms) */
  staggerMs: 42,
  /** Cap total stagger delay so large lists remain snappy */
  maxTotalStaggerMs: 260,
  /** Primary smooth deceleration curve */
  easeOut: 'out(3)',
  /** Editorial deceleration curve (Linear/Stripe restraint) */
  easeEditorial: cubicBezier(0.22, 1, 0.36, 1),
  /** Bklit-signature chart clip-reveal curve */
  easeChartReveal: cubicBezier(0.85, 0, 0.15, 1),
} as const;

export function isReducedMotionPreferred(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Reactive prefers-reduced-motion hook that responds live to OS/browser media toggles. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(true); // server + first client render agree; real value is read in the effect below

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

/**
 * Controlled staggered entrance for sibling cards, metric tiles, or list rows.
 * Uses GPU-composited transform + opacity only, cleans inline styles on completion,
 * and reverts cleanly via Anime.js v4 Scope on unmount.
 */
export function useAnimeStaggerReveal(
  containerRef: RefObject<HTMLElement | null>,
  selector = '[data-motion-item]',
  deps: DependencyList = [],
  opts?: {
    y?: number;
    duration?: number;
    staggerMs?: number;
    fromOpacity?: number;
    disabled?: boolean;
  }
) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || opts?.disabled || isReducedMotionPreferred()) return;

    const nodes = root.querySelectorAll(selector);
    if (!nodes.length) return;

    const count = nodes.length;
    const rawStep = opts?.staggerMs ?? MOTION_TOKENS.staggerMs;
    const step =
      count > 1
        ? Math.min(rawStep, Math.floor(MOTION_TOKENS.maxTotalStaggerMs / (count - 1)))
        : rawStep;

    const scope = createScope({
      root,
      mediaQueries: { reduceMotion: '(prefers-reduced-motion: reduce)' },
    }).add((self) => {
      if (self?.matches?.reduceMotion) return;
      const anim = animate(selector, {
        opacity: [opts?.fromOpacity ?? 0.01, 1],
        translateY: [opts?.y ?? 8, 0],
        duration: opts?.duration ?? MOTION_TOKENS.sectionMs,
        delay: stagger(step),
        ease: MOTION_TOKENS.easeEditorial,
        onComplete: () => {
          cleanInlineStyles(anim);
        },
      });
    });

    return () => {
      scope.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Hairline SVG path draw-in via Anime.js v4 svg.createDrawable().
 * Used for research stage progress rings, checkmarks, and subtle diagram connectors.
 */
export function useAnimeSvgDraw(
  containerRef: RefObject<HTMLElement | SVGElement | null>,
  selector = '[data-motion-draw]',
  deps: DependencyList = [],
  opts?: {
    duration?: number;
    staggerMs?: number;
    disabled?: boolean;
  }
) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || opts?.disabled || isReducedMotionPreferred()) return;

    const paths = root.querySelectorAll<SVGGeometryElement>(selector);
    if (!paths.length) return;

    const scope = createScope({
      root,
      mediaQueries: { reduceMotion: '(prefers-reduced-motion: reduce)' },
    }).add((self) => {
      if (self?.matches?.reduceMotion) return;
      try {
        const drawables = svg.createDrawable(paths);
        animate(drawables, {
          draw: ['0 0', '0 1'],
          duration: opts?.duration ?? 540,
          delay: stagger(opts?.staggerMs ?? 55),
          ease: MOTION_TOKENS.easeEditorial,
        });
      } catch {
        // Non-geometry SVG element fallback: keep static crisp render
      }
    });

    return () => {
      scope.revert();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Single-shot crisp confirmation accent when a state value or stage transitions.
 * Never loops continuously.
 */
export function useAnimeStateConfirm(
  targetRef: RefObject<HTMLElement | null>,
  triggerKey: string | number | null | undefined
) {
  useEffect(() => {
    const el = targetRef.current;
    if (!el || triggerKey === null || triggerKey === undefined || isReducedMotionPreferred()) {
      return;
    }
    const anim = animate(el, {
      opacity: [0.84, 1],
      scale: [0.988, 1],
      duration: MOTION_TOKENS.transitionMs,
      ease: MOTION_TOKENS.easeEditorial,
      onComplete: () => cleanInlineStyles(anim),
    });
    return () => {
      anim.pause();
      cleanInlineStyles(anim);
    };
  }, [targetRef, triggerKey]);
}

/**
 * Measures the active tab element inside a horizontal tab strip and glides a hairline
 * indicator smoothly via Anime.js transform + width.
 */
export function useAnimeTabIndicator(
  stripRef: RefObject<HTMLElement | null>,
  indicatorRef: RefObject<HTMLElement | null>,
  activeKey: string
) {
  useEffect(() => {
    const strip = stripRef.current;
    const indicator = indicatorRef.current;
    if (!strip || !indicator) return;

    const updateIndicator = (instant: boolean) => {
      const escapedKey =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(activeKey)
          : activeKey.replace(/"/g, '\\"');
      const activeEl = strip.querySelector<HTMLElement>(`[data-tab-key="${escapedKey}"]`);
      if (!activeEl) {
        indicator.style.opacity = '0';
        return;
      }
      const left = activeEl.offsetLeft;
      const width = activeEl.offsetWidth;
      if (instant || isReducedMotionPreferred()) {
        indicator.style.opacity = '1';
        indicator.style.transform = `translateX(${left}px)`;
        indicator.style.width = `${width}px`;
        return;
      }
      animate(indicator, {
        opacity: 1,
        translateX: left,
        width,
        duration: MOTION_TOKENS.microMs + 40,
        ease: MOTION_TOKENS.easeEditorial,
      });
    };

    updateIndicator(false);
    const onResize = () => updateIndicator(true);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [stripRef, indicatorRef, activeKey]);
}

/**
 * Lightweight institutional panel reveal for route views, cards, and modals.
 * Smooth 220ms opacity (0.88 -> 1) + subtle translateY(6 -> 0), cleans inline styles
 * on completion, and acts as an instant no-op under prefers-reduced-motion.
 */
export function useAnimePanelReveal(
  ref: RefObject<HTMLElement | null>,
  deps: DependencyList = [],
  opts?: {
    y?: number;
    duration?: number;
    fromOpacity?: number;
    disabled?: boolean;
  }
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || opts?.disabled || isReducedMotionPreferred()) return;

    const anim = animate(el, {
      opacity: [opts?.fromOpacity ?? 0.88, 1],
      translateY: [opts?.y ?? 6, 0],
      duration: opts?.duration ?? 220,
      ease: MOTION_TOKENS.easeEditorial,
      onComplete: () => {
        cleanInlineStyles(anim);
      },
    });

    return () => {
      anim.pause();
      cleanInlineStyles(anim);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
