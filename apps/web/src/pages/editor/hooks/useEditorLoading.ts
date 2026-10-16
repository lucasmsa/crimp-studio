import { useEffect, useState } from 'react'
import { useProgress } from '@react-three/drei'
import { DURATION } from '@/lib/motion'

/** Quiet time before the preload counts as finished, in ms */
const SETTLE_MS = 400

/**
 * Tracks the hold-model preload (drei's global loading manager) for the
 * editor entry overlay. Ready = no active loads for a 400ms grace window,
 * which covers both the pre-start gap and the fully-cached case where
 * no load ever becomes active. Once ready the overlay fades for duration.base
 * and is then gone, rather than cutting out in one frame.
 */
export function useEditorLoading() {
  const { active, progress } = useProgress()
  const [ready, setReady] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (active) return
    const timer = setTimeout(() => setReady(true), SETTLE_MS)
    return () => clearTimeout(timer)
  }, [active])

  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => setGone(true), DURATION.base)
    return () => clearTimeout(timer)
  }, [ready])

  return { ready, gone, progress: Math.round(progress) }
}
