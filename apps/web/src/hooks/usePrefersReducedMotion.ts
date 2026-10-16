import { useSyncExternalStore } from 'react'
import { prefersReducedMotion, subscribeReducedMotion } from '@/lib/motion'

/**
 * Whether the system asks for reduced motion, following the setting live.
 * Under it travel stops (springs land at once, the camera jumps, the cord hangs
 * straight) while colour changes that carry meaning still play.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false)
}
