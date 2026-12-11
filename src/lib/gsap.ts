import gsap from 'gsap';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function animateStaggerEntrance(
  container: HTMLElement | null,
  selector = '[data-gsap-card]',
  opts?: { y?: number; duration?: number; stagger?: number }
) {
  if (!container || prefersReducedMotion()) return () => {};
  const ctx = gsap.context(() => {
    const targets = container.querySelectorAll(selector);
    if (!targets.length) return;
    gsap.fromTo(
      targets,
      { opacity: 0.94, y: opts?.y ?? 6 },
      {
        opacity: 1,
        y: 0,
        duration: opts?.duration ?? 0.22,
        stagger: opts?.stagger ?? 0.02,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      }
    );
  }, container);
  return () => ctx.revert();
}

export function animateNumberCounter(
  el: HTMLElement | null,
  endValue: number,
  formatter: (val: number) => string,
  duration = 0.75
) {
  if (!el) return () => {};
  if (prefersReducedMotion()) {
    el.textContent = formatter(endValue);
    return () => {};
  }
  const obj = { value: 0 };
  const tween = gsap.to(obj, {
    value: endValue,
    duration,
    ease: 'power2.out',
    onUpdate: () => {
      el.textContent = formatter(obj.value);
    },
  });
  return () => {
    tween.kill();
  };
}

export { gsap };
