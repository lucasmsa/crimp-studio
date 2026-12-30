import * as THREE from 'three'
import { computeFaceTransforms, faceLocalToWorld, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import type { SurfaceFrame } from '@crimp-studio/wall-geometry'
import type { GenPanel, GenWall, Vec3 } from '@crimp-studio/route-gen'
import type { Wall } from '@/stores/wallStore'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'

const M_TO_CM = 100
const OUT_OF_SURFACE = new THREE.Vector3(0, 0, 1)

/**
 * The wall as the generator reads it: every hold at its world point in cm, floor
 * at y = 0, with the angle of the surface it is bolted to. Holds on a volume's
 * facet take the facet's angle, since that is what the hand meets. A hold whose
 * mount no longer resolves is left out rather than guessed at. The panels go
 * along too.
 */
export function toGenWall(wall: Pick<Wall, 'faces' | 'holds'>): GenWall {
  const transforms = computeFaceTransforms(wall.faces)
  const frameOf = holdFramesOn(wall.holds, transforms)

  const holds = wall.holds.flatMap((hold) => {
    const frame = frameOf(hold)
    if (!frame) return []
    return [{
      id: hold.id,
      type: hold.type,
      /* The editor's size scale is 10 at a hold's catalogue size, the same reference the grade's hold factor uses */
      sizeCm: hold.size,
      ...genPlacement(frame),
    }]
  })

  return { holds, panels: panelsOf(wall.faces, transforms) }
}

/** The sheets of the wall by their corners, for a foot to press on and the body to keep off */
export function panelsOf(faces: Wall['faces'], transforms = computeFaceTransforms(faces)): GenPanel[] {
  return resolveWallSurfaces(faces, transforms).surfaces.map(({ outline, transform }): GenPanel => ({
    outline: outline.map(([u, v]) => inCm(faceLocalToWorld(transform, u, v))),
    panelAngleDeg: steepness(transform.quaternion),
    panelTurnDeg: turn(transform.quaternion),
  }))
}

const inCm = ({ x, y, z }: THREE.Vector3): Vec3 => [x * M_TO_CM, y * M_TO_CM, z * M_TO_CM]

/** A surface frame as the generator reads a place: cm off the floor, and the surface's angle */
export function genPlacement(frame: SurfaceFrame): { position: Vec3; panelAngleDeg: number; panelTurnDeg: number } {
  return { position: inCm(frame.position), panelAngleDeg: steepness(frame.quaternion), panelTurnDeg: turn(frame.quaternion) }
}

/** Degrees the surface is turned about the vertical: 0 faces straight out, positive to the right */
function turn(quaternion: THREE.Quaternion): number {
  const normal = OUT_OF_SURFACE.clone().applyQuaternion(quaternion)
  return THREE.MathUtils.radToDeg(Math.atan2(normal.x, normal.z))
}

/** Degrees from vertical: positive leans out over the climber, negative is slab (as faceSteepness reads a face) */
function steepness(quaternion: THREE.Quaternion): number {
  const normal = OUT_OF_SURFACE.clone().applyQuaternion(quaternion)
  return THREE.MathUtils.radToDeg(Math.atan2(-normal.y, Math.hypot(normal.x, normal.z)))
}
