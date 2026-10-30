import { useEffect, useRef } from 'react'
import type { ComponentRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { N8AO } from '@react-three/postprocessing'
import { contactShadingConfig, contactShadingTiming } from '../config/sceneStyleConfig'
import { contactShadingIntensity } from '../utils/contactShadingFade'
import { onWallPress } from './wallPressTracker'

/**
 * Contact shading only while the wall is still (ADR-022). It costs about 5.5ms
 * of every drawn frame at 2x, so a press anywhere on the canvas or its handles
 * (a drag, an orbit, a resize) and a wheel zoom switch the pass off, and it
 * fades back in a moment after the hand lets go. Hovering keeps it: the
 * placement glow redraws on every move, and shading that blinked with the
 * pointer would read as a bug. Returns the ref for the N8AO pass.
 */
export function useContactShadingWhenStill() {
  const pass = useRef<ComponentRef<typeof N8AO>>(null)
  const { gl, invalidate } = useThree()
  /* null while a hand is on the wall; otherwise when the fade-in started */
  const fadeStart = useRef<number | null>(0)

  useEffect(() => {
    const area = gl.domElement.closest('[data-wall-canvas]') ?? gl.domElement
    let handDown = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = () => {
      clearTimeout(timer)
      fadeStart.current = null
      if (pass.current) pass.current.enabled = false
    }
    const settle = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        fadeStart.current = performance.now()
        invalidate()
      }, contactShadingTiming.stillMs)
    }
    const wheel = () => {
      stop()
      if (!handDown) settle()
    }
    const unsubscribe = onWallPress((pressed) => {
      handDown = pressed
      if (pressed) stop()
      else settle()
    })

    area.addEventListener('wheel', wheel, { capture: true, passive: true })
    return () => {
      clearTimeout(timer)
      unsubscribe()
      area.removeEventListener('wheel', wheel, { capture: true })
    }
  }, [gl, invalidate])

  useFrame(() => {
    const ao = pass.current
    if (!ao || fadeStart.current === null) return
    const elapsed = performance.now() - fadeStart.current
    ao.enabled = true
    ao.configuration.intensity = contactShadingIntensity(elapsed, contactShadingTiming.fadeMs, contactShadingConfig.intensity)
    if (elapsed < contactShadingTiming.fadeMs) invalidate()
  })

  return pass
}
