import * as THREE from 'three'
import { CM_TO_M } from '@crimp-studio/wall-geometry'

/** Where the toon key sits for a close-up, above-right and raked well off the wall (why: EditorLights) */
export const KEY_LIGHT_POSITION = [8, 12, 5] as const

/** The same key's direction, which the wall's fitted key keeps */
export const KEY_LIGHT_DIRECTION = new THREE.Vector3(...KEY_LIGHT_POSITION).normalize()

/** Room past the wall's extremes so a shadow thrown off an edge is not clipped, in metres */
const SHADOW_MARGIN = 0.5
/** How far the light sits back from the edge of its shadow box, in metres */
const KEY_STANDOFF = 2

export interface KeyLightFit {
  /** World point the key aims at: the middle of the wall's profile */
  target: THREE.Vector3
  position: THREE.Vector3
  /** Half the width and height of the key's orthographic shadow box, in metres */
  halfSpan: number
  near: number
  far: number
}

/**
 * Aims the key at the middle of the wall and sizes its shadow box to the
 * sphere around the wall, so a wall of any length casts and receives shadows
 * everywhere, at any orbit. A fixed box left the far panels of a long chain
 * outside it, unshadowed past a hard line.
 */
export function keyLightFit(
  boundsCm: { min: readonly number[]; max: readonly number[] },
  centeringOffset: THREE.Vector3,
): KeyLightFit {
  const { min, max } = boundsCm
  const target = new THREE.Vector3(
    (min[0] + max[0]) / 2,
    (min[1] + max[1]) / 2,
    (min[2] + max[2]) / 2,
  ).multiplyScalar(CM_TO_M).add(centeringOffset)
  const halfSpan = (Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2) * CM_TO_M + SHADOW_MARGIN
  const distance = halfSpan + KEY_STANDOFF

  return {
    target,
    position: target.clone().addScaledVector(KEY_LIGHT_DIRECTION, distance),
    halfSpan,
    near: 0.1,
    far: distance + halfSpan + KEY_STANDOFF,
  }
}
