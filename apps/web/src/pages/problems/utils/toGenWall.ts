import * as THREE from 'three'
import { computeFaceTransforms } from '@crimp-studio/wall-geometry'
import type { GenWall } from '@crimp-studio/route-gen'
import type { Wall } from '@/stores/wallStore'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'

const M_TO_CM = 100
const OUT_OF_SURFACE = new THREE.Vector3(0, 0, 1)

/**
 * The wall as the generator reads it: every hold at its world point in cm, floor
 * at y = 0, with the angle of the surface it is bolted to. Holds on a volume's
 * facet take the facet's angle, since that is what the hand meets. A hold whose
 * mount no longer resolves is left out rather than guessed at.
 */
export function toGenWall(wall: Pick<Wall, 'faces' | 'holds'>): GenWall {
  const frameOf = holdFramesOn(wall.holds, computeFaceTransforms(wall.faces))

  const holds = wall.holds.flatMap((hold) => {
    const frame = frameOf(hold)
    if (!frame) return []
    const { x, y, z } = frame.position
    return [{
      id: hold.id,
      type: hold.type,
      /* The editor's size scale is 10 at a hold's catalogue size, the same reference the grade's hold factor uses */
      sizeCm: hold.size,
      position: [x * M_TO_CM, y * M_TO_CM, z * M_TO_CM] as const,
      panelAngleDeg: steepness(frame.quaternion),
    }]
  })

  return { holds }
}

/** Degrees from vertical: positive leans out over the climber, negative is slab (as faceSteepness reads a face) */
function steepness(quaternion: THREE.Quaternion): number {
  const normal = OUT_OF_SURFACE.clone().applyQuaternion(quaternion)
  return THREE.MathUtils.radToDeg(Math.atan2(-normal.y, Math.hypot(normal.x, normal.z)))
}
