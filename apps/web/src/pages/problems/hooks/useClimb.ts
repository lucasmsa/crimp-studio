import { useCallback, useRef, useState } from 'react'
import type { Motion } from '@crimp-studio/route-gen'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { LONGEST_FRAME_S, type ClimbAction, type ClimbPhase } from '../config/climberConfig'
import { shownSeconds } from '../utils/shownSeconds'

export interface Climb {
  motion: Motion
  phase: ClimbPhase
  act: (action: ClimbAction) => void
  /** Moves the climb on by a frame and answers with the moment of it to draw */
  advance: (deltaSeconds: number) => number
}

/** Plays a planned climb once: it waits at the start, climbs on Play and stops at the top. A new motion waits again. */
export function useClimb(motion: Motion | null): Climb | null {
  const reduced = usePrefersReducedMotion()
  const [at, setAt] = useState<{ motion: Motion | null; phase: ClimbPhase }>({ motion: null, phase: 'waiting' })
  const clock = useRef(0)
  const phase = at.motion === motion ? at.phase : 'waiting'

  const act = useCallback((action: ClimbAction) => {
    if (action === 'replay' || (action === 'play' && phase !== 'paused')) clock.current = 0
    setAt({ motion, phase: action === 'pause' ? 'paused' : 'climbing' })
  }, [motion, phase])

  const advance = useCallback((deltaSeconds: number) => {
    if (!motion || phase === 'waiting') return 0
    if (phase === 'climbing') {
      clock.current = Math.min(motion.seconds, clock.current + Math.min(deltaSeconds, LONGEST_FRAME_S))
      if (clock.current === motion.seconds) setAt({ motion, phase: 'done' })
    }
    return shownSeconds(motion, clock.current, reduced)
  }, [motion, phase, reduced])

  return motion && { motion, phase, act, advance }
}
