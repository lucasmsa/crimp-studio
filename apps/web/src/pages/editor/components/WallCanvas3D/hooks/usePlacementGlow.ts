import { useCallback, useEffect, useRef } from 'react'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import type { WallState } from '@/stores/wallStore'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { deviceHasNoHover } from '@/lib/rive/moments'
import { useEditorLoading } from '../../../hooks/useEditorLoading'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { landingRingRadius, showsEmptyWallGlow } from '../utils/placementGlow'
import { placementGlowDriver as driver } from './placementGlowDriver'

const glowVisible = (state: WallState) => showsEmptyWallGlow(state.wall.holds.length, state.editorMode)
const ringRadiusOf = (state: WallState) => landingRingRadius(state.selectedHoldType, state.variantByType[state.selectedHoldType])

/** Whether the empty-wall glow may show right now */
export function useEmptyWallGlowVisible(): boolean {
  return useWallStore(glowVisible)
}

/**
 * The pointer glow on an empty wall: T-nuts near the pointer darken and a
 * dashed ring marks where the next hold lands. Reads the store at event time
 * and through subscriptions, not selectors, so it never re-renders the wall.
 * It never handles a click.
 */
export function usePlacementGlow() {
  const reduced = usePrefersReducedMotion()
  const wallRef = useRef<THREE.Group>(null)

  useEffect(() => driver.setReduced(reduced), [reduced])

  useEffect(() => {
    driver.setRingRadius(ringRadiusOf(useWallStore.getState()))
    const unsubscribe = useWallStore.subscribe((state, previous) => {
      if (ringRadiusOf(state) !== ringRadiusOf(previous)) driver.setRingRadius(ringRadiusOf(state))
      if (!glowVisible(state) && glowVisible(previous)) driver.fadeTo(0, PLACEMENT_GLOW.fadeMs)
    })
    return () => {
      unsubscribe()
      driver.stop()
    }
  }, [])

  const onPointerMove = useCallback((e: ThreeEvent<PointerEvent>) => {
    if (e.pointerType === 'touch' || !glowVisible(useWallStore.getState())) return
    driver.aim(e.point, e.object)
  }, [])

  const onPointerLeave = useCallback(() => driver.fadeTo(0, PLACEMENT_GLOW.fadeMs), [])

  return { wallRef, onPointerMove, onPointerLeave }
}

/**
 * Where nothing can hover, the glow grows once from the wall's centre after
 * the editor has loaded, holds and fades, so the cue is not lost on touch.
 */
export function useEmptyWallTouchCue(wallRef: React.RefObject<THREE.Group | null>) {
  const visible = useEmptyWallGlowVisible()
  const { gone: loaded } = useEditorLoading()
  const played = useRef(false)

  useEffect(() => {
    if (!visible || !loaded || played.current || !deviceHasNoHover() || !wallRef.current) return
    played.current = true
    driver.growFrom(new THREE.Box3().setFromObject(wallRef.current).getCenter(new THREE.Vector3()))
    const timer = setTimeout(
      () => driver.fadeTo(0, PLACEMENT_GLOW.touch.fadeMs),
      PLACEMENT_GLOW.touch.growMs + PLACEMENT_GLOW.touch.holdMs,
    )
    return () => clearTimeout(timer)
  }, [visible, loaded, wallRef])
}
