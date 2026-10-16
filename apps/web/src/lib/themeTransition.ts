import { prefersReducedMotion } from './motion'

/** On the root while a theme switch lands: stops every control's own colour fade */
export const THEME_SWITCHING_CLASS = 'theme-switching'

/**
 * Applies a theme change as one picture. Controls fade their colours on their
 * own (transition-all), so a plain swap showed a frame of dark page under light
 * buttons; their transitions are off until the new theme has painted. Where the
 * browser has view transitions and motion is allowed, the whole page then
 * cross-fades over duration.base (index.css); otherwise it swaps at once.
 */
export function switchTheme(update: () => void): void {
  const root = document.documentElement
  root.classList.add(THEME_SWITCHING_CLASS)
  const release = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove(THEME_SWITCHING_CLASS)))

  if (!prefersReducedMotion() && typeof document.startViewTransition === 'function') {
    document.startViewTransition(update).finished.finally(release)
    return
  }

  update()
  release()
}
