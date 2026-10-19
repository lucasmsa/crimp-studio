import { holdFitsSurface, holdPlacementIsClear, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { clampHoldToFace } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import type { CollisionBox, Wall } from '../wallStore'
import { wallPlacements } from './holdMounts'

/** The id a planned hold carries while it is only a question, never on the wall */
const PLANNED_HOLD_ID = 'planned-hold'

export interface PlannedPlacement {
  /** Where the hold lands, kept whole on its face */
  u: number
  v: number
  /** Whether the wall has room for it there */
  fits: boolean
}

/**
 * Where a hold with this footprint lands for a click at (u, v) on a face, and
 * whether the wall has room. A placement and the placement glow both ask this,
 * so the ring is red exactly where a click is refused.
 */
export function planHoldPlacement(
  wall: Pick<Wall, 'faces' | 'holds'>,
  faceId: string,
  u: number,
  v: number,
  collisionBox: CollisionBox,
  id: string = PLANNED_HOLD_ID,
): PlannedPlacement | null {
  const face = resolveWallSurfaces(wall.faces).byId[faceId]
  if (!face) return null

  const landed = clampHoldToFace(u, v, collisionBox, face.outline)
  const candidate = { id, faceId, u: landed.u, v: landed.v, collisionBox }
  const fits = holdFitsSurface(face, candidate) && holdPlacementIsClear(wall.faces, wallPlacements(wall.holds), candidate)

  return { u: landed.u, v: landed.v, fits }
}
