import { useLayoutEffect, useMemo, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { computeFaceTransforms } from '@crimp-studio/wall-geometry'
import { useWallStore } from '@/stores/wallStore'
import { computeWallProfile } from '../utils/faceProfile'
import { keyLightFit } from '../utils/keyLightFit'
import { wallCenteringOffset } from '../utils/wallCentering'

/**
 * Keeps the editor's key light aimed at the wall and its shadow box around all
 * of it, refitting whenever the wall changes shape or size. Returns the ref to
 * put on the directional light.
 */
export function useKeyLightFit() {
  const faces = useWallStore((state) => state.wall.faces)
  const width = useWallStore((state) => state.wall.width)
  const height = useWallStore((state) => state.wall.height)
  const { scene, invalidate } = useThree()
  const light = useRef<THREE.DirectionalLight>(null)

  const fit = useMemo(
    () => keyLightFit(computeWallProfile(faces, computeFaceTransforms(faces)).boundsCm, wallCenteringOffset(width, height)),
    [faces, width, height],
  )

  useLayoutEffect(() => {
    const key = light.current
    if (!key) return
    key.position.copy(fit.position)
    key.target.position.copy(fit.target)
    /* A directional light aims at its target's world position, so the target has to be in the scene */
    scene.add(key.target)
    const box = key.shadow.camera
    box.left = -fit.halfSpan
    box.right = fit.halfSpan
    box.top = fit.halfSpan
    box.bottom = -fit.halfSpan
    box.near = fit.near
    box.far = fit.far
    box.updateProjectionMatrix()
    key.shadow.needsUpdate = true
    invalidate()
    return () => {
      scene.remove(key.target)
    }
  }, [fit, scene, invalidate])

  return light
}
