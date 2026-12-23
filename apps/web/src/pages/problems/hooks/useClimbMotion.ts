import { useEffect, useState } from 'react'
import type { Beta, Motion } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER } from '../config/problemsConfig'
import type { MotionReply, MotionRequest } from '../utils/motion.worker'

/** The climb of a beta, planned in its own worker; null until it is ready. A new beta drops the plan still running. */
export function useClimbMotion(beta: Beta | null): Motion | null {
  const [planned, setPlanned] = useState<{ beta: Beta; motion: Motion } | null>(null)

  useEffect(() => {
    if (!beta) return
    const worker = new Worker(new URL('../utils/motion.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<MotionReply>) => {
      setPlanned({ beta, motion: data })
      worker.terminate()
    }
    worker.postMessage({ beta, climber: DEFAULT_CLIMBER } satisfies MotionRequest)
    return () => worker.terminate()
  }, [beta])

  return planned && planned.beta === beta ? planned.motion : null
}
