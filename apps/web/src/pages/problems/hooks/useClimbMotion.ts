import { useEffect, useEffectEvent, useState } from 'react'
import type { Beta, Motion } from '@crimp-studio/route-gen'
import { useWallStore } from '@/stores/wallStore'
import { DEFAULT_CLIMBER } from '../config/problemsConfig'
import { climbShapes } from '../utils/climbShapes'
import { panelsOf } from '../utils/toGenWall'
import type { MotionReply, MotionRequest } from '../utils/motion.worker'
import type { ShownProblem } from './useShownProblem'

/** The climb of the shown problem, planned in its own worker; null until it is ready. A new beta drops the plan still running. */
export function useClimbMotion(shown: Pick<ShownProblem, 'beta' | 'ghosts'> | null): Motion | null {
  const beta = shown?.beta ?? null
  const [planned, setPlanned] = useState<{ beta: Beta; motion: Motion } | null>(null)
  /* Read as the beta arrives: keeping a problem turns its ghosts into holds, and the climb on show goes on */
  const shapesOf = useEffectEvent((climbed: Beta) => climbShapes(climbed, useWallStore.getState().wall, shown?.ghosts ?? []))

  const panelsNow = useEffectEvent(() => panelsOf(useWallStore.getState().wall.faces))

  useEffect(() => {
    if (!beta) return
    let dropped = false, worker: Worker | null = null
    const panels = panelsNow()
    void shapesOf(beta).then((shapes) => {
      if (dropped) return
      worker = new Worker(new URL('../utils/motion.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<MotionReply>) => {
        setPlanned({ beta, motion: data })
        worker?.terminate()
      }
      worker.postMessage({ beta, climber: DEFAULT_CLIMBER, shapes, panels } satisfies MotionRequest)
    })
    return () => {
      dropped = true
      worker?.terminate()
    }
  }, [beta])

  return planned && planned.beta === beta ? planned.motion : null
}
