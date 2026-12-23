import { useCallback, useRef, useState } from 'react'
import type { Motion } from '@crimp-studio/route-gen'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { LONGEST_FRAME_S, type ClimbAction, type ClimbPhase } from '../config/climberConfig'
import { rowAt, type ClimbRow } from '../utils/climbRows'
import { shownSeconds } from '../utils/shownSeconds'

export interface Climb {
  motion: Motion
  phase: ClimbPhase
  /** The move the climber is on or last made; 0 on the start holds */
  row: number
  act: (action: ClimbAction) => void
  /** Plays one move and stops at its end; the start row puts the climber back on the start holds */
  playRow: (row: number) => void
  /** Moves the climb on by a frame and answers with the moment of it to draw */
  advance: (deltaSeconds: number) => number
}

interface At {
  motion: Motion | null
  phase: ClimbPhase
  row: number
}

/** Plays a planned climb: it waits at the start, climbs on Play and stops at the top, or plays one move at a time. A new motion waits again. */
export function useClimb(motion: Motion | null, rows: Pick<ClimbRow, 'startsAt' | 'endsAt'>[]): Climb | null {
  const reduced = usePrefersReducedMotion()
  const [at, setAt] = useState<At>({ motion: null, phase: 'waiting', row: 0 })
  const clock = useRef(0)
  /** Where a single move ends; null when climbing to the top */
  const stopAt = useRef<number | null>(null)
  const { phase, row } = at.motion === motion ? at : { phase: 'waiting' as const, row: 0 }

  const act = useCallback((action: ClimbAction) => {
    if (action === 'replay' || (action === 'play' && phase !== 'paused')) clock.current = 0
    if (action !== 'pause') stopAt.current = null
    setAt({ motion, phase: action === 'pause' ? 'paused' : 'climbing', row: rowAt(rows, clock.current) })
  }, [motion, phase, rows])

  const playRow = useCallback((next: number) => {
    clock.current = rows[next].startsAt
    stopAt.current = rows[next].endsAt
    setAt({ motion, phase: next === 0 ? 'waiting' : 'climbing', row: next })
  }, [motion, rows])

  const advance = useCallback((deltaSeconds: number) => {
    if (!motion || phase === 'waiting') return 0
    if (phase === 'climbing') {
      const end = stopAt.current ?? motion.seconds
      clock.current = Math.min(end, clock.current + Math.min(deltaSeconds, LONGEST_FRAME_S))
      const now = clock.current < end ? 'climbing' : end === motion.seconds ? 'done' : 'paused'
      const nowRow = rowAt(rows, clock.current)
      if (now !== phase || nowRow !== row) setAt({ motion, phase: now, row: nowRow })
    }
    return shownSeconds(motion, clock.current, reduced)
  }, [motion, phase, row, rows, reduced])

  return motion && { motion, phase, row, act, playRow, advance }
}
