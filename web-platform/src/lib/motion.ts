import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let registered = false;

/** Registers GSAP ScrollTrigger once per app lifecycle (`advanced-init-once`). */
export function ensureGsapPlugins(): typeof gsap {
  if (!registered && typeof window !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
  return gsap;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Smooth 60fps digital counter helper for Landing Page & dashboard KPIs.
 * Instantly snaps to target value when `prefers-reduced-motion` is enabled.
 */
export function animateDigitalCounter(options: {
  element: HTMLElement;
  to: number;
  from?: number;
  duration?: number;
  suffix?: string;
}): gsap.core.Tween | null {
  const { element, to, from = 0, duration = 1.4, suffix = '' } = options;

  if (prefersReducedMotion()) {
    element.textContent = `${Math.round(to).toLocaleString('tk-TM')}${suffix}`;
    return null;
  }

  ensureGsapPlugins();
  const state = { val: from };
  return gsap.to(state, {
    val: to,
    duration,
    ease: 'power3.out',
    onUpdate: () => {
      element.textContent = `${Math.round(state.val).toLocaleString('tk-TM')}${suffix}`;
    },
  });
}

export { gsap, ScrollTrigger };
