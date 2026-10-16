/**
 * Motion tokens: every duration, easing and spring the app animates with
 * (ADR-017). Colours live beside this in colors.ts; CSS reads the same values
 * from index.css, and a test keeps the two in step.
 */

export const DURATION = {
  /** Hover, press, toggles */
  fast: 150,
  /** Popovers, dialogs, overlay and theme fades */
  base: 200,
  /** One-off highlights, such as the seam flash after a cut */
  emphasis: 350,
  /** Objects leaving the scene, such as a trimmed piece falling */
  exit3d: 700,
} as const

/** CSS easing curves; index.css declares the same as --ease-standard and --ease-exit */
export const EASE_CSS = {
  standard: 'cubic-bezier(0.4, 0, 0.2, 1)',
  exit: 'cubic-bezier(0.11, 0, 0.5, 0)',
} as const

export interface SpringConfig {
  tension: number
  friction: number
}

/**
 * Mass-1 springs, the units react-spring uses. Damping ratio is
 * friction / (2 * sqrt(tension)); nothing here goes under 0.72, below which a
 * spring visibly wobbles.
 */
export const SPRING = {
  /** Hold scale, position and rotation: 2.7% overshoot, settles in about 0.38s */
  hold: { tension: 300, friction: 26 },
  /** Panel angles and the blade's settle: no overshoot, about 0.62s */
  panel: { tension: 90, friction: 18 },
  /** Framing, Reset view and the swing toward a panel: no overshoot, about 0.52s */
  camera: { tension: 220, friction: 32 },
} as const satisfies Record<string, SpringConfig>

export const MIN_DAMPING_RATIO = 0.72

export function dampingRatio({ tension, friction }: SpringConfig): number {
  return friction / (2 * Math.sqrt(tension))
}

export interface SpringState {
  value: number
  velocity: number
}

/* Small enough that the stiffest token stays stable even over a long frame */
const MAX_SUBSTEP = 1 / 240

/**
 * Advances a mass-1 spring toward its target, in substeps so a long frame or a
 * slow device cannot make it overshoot or blow up.
 */
export function stepSpring(state: SpringState, target: number, spring: SpringConfig, deltaSeconds: number): void {
  const steps = Math.max(1, Math.ceil(deltaSeconds / MAX_SUBSTEP))
  const h = deltaSeconds / steps
  for (let i = 0; i < steps; i++) {
    const acceleration = spring.tension * (target - state.value) - spring.friction * state.velocity
    state.velocity += acceleration * h
    state.value += state.velocity * h
  }
}

export function springAtRest(state: SpringState, target: number, epsilon: number): boolean {
  return Math.abs(target - state.value) < epsilon && Math.abs(state.velocity) < epsilon
}

/** Easing functions for JS-driven durations, matching EASE_CSS */
export const EASING = {
  standard: cubicBezier(0.4, 0, 0.2, 1),
  exit: (t: number) => t * t,
} as const

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)'

/** The reduced-motion switch outside React; components use usePrefersReducedMotion */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia(REDUCED_QUERY).matches
}

export function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(REDUCED_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** A CSS cubic-bezier as a function of progress, solved for x by Newton's method */
function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  const at = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t ** 2 + t ** 3
  const slope = (a: number, b: number, t: number) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * (1 - t) * t + 3 * (1 - b) * t ** 2
  return (x: number) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t)
      if (Math.abs(d) < 1e-6) break
      t -= (at(x1, x2, t) - x) / d
    }
    return at(y1, y2, Math.min(1, Math.max(0, t)))
  }
}
