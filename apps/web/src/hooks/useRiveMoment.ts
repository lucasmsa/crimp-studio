import { useCallback, useEffect, useRef, useState } from 'react'
import type { Rive } from '@rive-app/canvas'
import { loadRiveRuntime } from '@/lib/rive/loadRiveRuntime'
import type { RiveMomentSpec } from '@/lib/rive/moments'
import { usePrefersReducedMotion } from './usePrefersReducedMotion'
import { useRivePlayback } from './useRivePlayback'

export type RiveMomentStatus = 'loading' | 'ready' | 'failed'

export interface RiveMomentControls {
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  status: RiveMomentStatus
  /** Fires a trigger on the moment's view model, such as `stamp` or `enter` */
  fire: (name: string) => void
  setNumber: (name: string, value: number) => void
  setBoolean: (name: string, value: boolean) => void
  /** Replaces a text run, such as the stamp word in the current locale */
  setText: (run: string, value: string) => void
}

/**
 * Plays one Rive moment on a canvas: loads the runtime on first use, keeps
 * `reduceMotion` in step with the system setting, and pauses whenever
 * useRivePlayback says nobody can see it or the wall needs the frames.
 * A moment's spec is fixed for its lifetime; key the component by `src` to swap one.
 */
export function useRiveMoment(spec: RiveMomentSpec): RiveMomentControls {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const riveRef = useRef<Rive | null>(null)
  const [status, setStatus] = useState<RiveMomentStatus>('loading')
  const reduceMotion = usePrefersReducedMotion()
  const playing = useRivePlayback(canvasRef)

  useEffect(() => {
    let cancelled = false
    let rive: Rive | null = null
    loadRiveRuntime()
      .then(({ Rive, Layout, Fit }) => {
        const canvas = canvasRef.current
        if (cancelled || !canvas) return
        rive = new Rive({
          src: spec.src,
          canvas,
          artboard: spec.artboard,
          stateMachine: spec.stateMachine,
          autoplay: true,
          autoBind: true,
          layout: new Layout({ fit: spec.fit === 'cover' ? Fit.Cover : Fit.Contain }),
          onLoad: () => {
            if (cancelled || !rive) return
            rive.resizeDrawingSurfaceToCanvas()
            setStatus('ready')
          },
          onLoadError: () => {
            if (!cancelled) setStatus('failed')
          },
        })
        riveRef.current = rive
      })
      .catch(() => {
        if (!cancelled) setStatus('failed')
      })
    return () => {
      cancelled = true
      rive?.cleanup()
      riveRef.current = null
    }
  }, [spec.src, spec.artboard, spec.stateMachine, spec.fit])

  /* Runs again once the moment is ready, so its first frames already follow the setting */
  useEffect(() => {
    const reduce = riveRef.current?.viewModelInstance?.boolean('reduceMotion')
    if (reduce) reduce.value = reduceMotion
  }, [reduceMotion, status])

  useEffect(() => {
    const rive = riveRef.current
    if (!rive || status !== 'ready') return
    if (playing) rive.play()
    else rive.pause()
  }, [playing, status])

  const fire = useCallback((name: string) => riveRef.current?.viewModelInstance?.trigger(name)?.trigger(), [])
  const setNumber = useCallback((name: string, value: number) => {
    const property = riveRef.current?.viewModelInstance?.number(name)
    if (property) property.value = value
  }, [])
  const setBoolean = useCallback((name: string, value: boolean) => {
    const property = riveRef.current?.viewModelInstance?.boolean(name)
    if (property) property.value = value
  }, [])
  const setText = useCallback((run: string, value: string) => riveRef.current?.setTextRunValue(run, value), [])

  return { canvasRef, status, fire, setNumber, setBoolean, setText }
}
