import type { FaceTree } from '@crimp-studio/wall-geometry'
import { holdFitsSurface, holdPlacementIsClear, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import type { CollisionBox, Hold } from '@/stores/wallStore'
import { clampHoldToFace } from './holdBounds'
import { measureHoldFootprint } from './holdFootprint'
import { getNextRotation } from './holdActions'
import { placementOf, wallPlacements } from '@/stores/utils/holdMounts'

/**
 * A hold as it would be wearing a different box.
 *
 * Changing a hold's type or model changes how much plywood it covers, so the
 * hold is pulled back onto its face when the new box would hang past an edge,
 * the way turning one already does. Whether it then clears its neighbours is a
 * separate question, for the geometry package. A hold on a volume keeps its
 * spot until facets carry outlines to pull it back onto (ADR-018).
 */
export function refitHold(
  faces: FaceTree,
  hold: Hold,
  collisionBox: CollisionBox,
  changes: Partial<Hold> = {},
): Hold {
  if (hold.mount.kind !== 'face') return { ...hold, ...changes, collisionBox }
  const face = resolveWallSurfaces(faces).byId[hold.mount.faceId]
  const { u, v } = clampHoldToFace(hold.u, hold.v, collisionBox, face.outline)

  return { ...hold, ...changes, collisionBox, u, v }
}

/** A hold turned one step on its own bolt, re-measured for the plywood it now covers */
export function rotatedHold(faces: FaceTree, hold: Hold): Hold {
  const rotation = getNextRotation(hold.rotation)
  const collisionBox = measureHoldFootprint(hold.type, hold.variant, hold.size, rotation)
  return refitHold(faces, hold, collisionBox, { rotation })
}

/** The wall's holds with some of them swapped for changed copies */
export function withChangedHolds(holds: Hold[], changed: Hold[]): Hold[] {
  const byId = new Map(changed.map((hold) => [hold.id, hold]))
  return holds.map((hold) => byId.get(hold.id) ?? hold)
}

/**
 * Whether every changed hold fits its panel and clears the wall with all the
 * changes in place at once, so two members of a group cannot each fit beside
 * the other's old self and then collide. Holds on volumes are not wall
 * placements yet (ADR-018), so only the ones on plywood are asked.
 */
export function holdChangesFit(faces: FaceTree, holds: Hold[], changed: Hold[]): boolean {
  const next = wallPlacements(withChangedHolds(holds, changed))
  const surfaces = resolveWallSurfaces(faces).byId
  return changed.every((hold) => {
    const placement = placementOf(hold)
    if (!placement) return true
    const surface = surfaces[placement.faceId]
    return Boolean(surface) && holdFitsSurface(surface, placement) && holdPlacementIsClear(faces, next, placement)
  })
}
