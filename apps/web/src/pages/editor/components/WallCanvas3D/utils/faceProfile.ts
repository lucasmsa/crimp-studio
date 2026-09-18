import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { FaceTransforms, FaceTree } from '@crimp-studio/wall-geometry'
import { outlineArea, faceLocalToWorld, resolveWallSurfaces } from '@crimp-studio/wall-geometry'

export interface WallProfile {
  /** Actual resolved surface bounds in structural wall space, cm. */
  boundsCm: { min: [number, number, number]; max: [number, number, number] }
  /** Floor to the highest point, cm */
  heightCm: number
  /** Floor space the profile occupies, cm. Panels can fold either way from the
      base, so this is the whole depth span and not the forward reach alone */
  depthCm: number
  /** Plywood across every face, cm^2 */
  surfaceAreaCm2: number
}

/**
 * What the wall measures once it is bent. Bending preserves plywood, not
 * height, so both numbers fall out of the face corners rather than the
 * sheet size.
 */
export function computeWallProfile(tree: FaceTree, transforms: FaceTransforms): WallProfile {
  const min: [number, number, number] = [Infinity, Infinity, Infinity]
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]

  const resolved = resolveWallSurfaces(tree, transforms)
  for (const face of resolved.surfaces) {
    const transform = resolved.transforms[face.id]

    for (const [u, v] of face.outline) {
      const world = faceLocalToWorld(transform, u, v)
      min[0] = Math.min(min[0], world.x / CM_TO_M)
      min[1] = Math.min(min[1], world.y / CM_TO_M)
      min[2] = Math.min(min[2], world.z / CM_TO_M)
      max[0] = Math.max(max[0], world.x / CM_TO_M)
      max[1] = Math.max(max[1], world.y / CM_TO_M)
      max[2] = Math.max(max[2], world.z / CM_TO_M)
    }
  }

  return {
    boundsCm: { min, max },
    heightCm: max[1],
    depthCm: max[2] - min[2],
    surfaceAreaCm2: resolved.surfaces.reduce((area, face) => area + outlineArea(face.outline), 0),
  }
}
