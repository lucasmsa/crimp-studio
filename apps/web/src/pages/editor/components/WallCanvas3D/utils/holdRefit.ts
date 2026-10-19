import type { FaceTree } from '@crimp-studio/wall-geometry'
import { holdFitsSurface, holdPlacementIsClear, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import type { CollisionBox, Hold } from '@/stores/wallStore'
import { clampHoldToFace } from './holdBounds'
import { measureHoldFootprint } from './holdFootprint'
import { getNextRotation } from './holdActions'
import { carriedObstructions, collisionPlacements } from '@/stores/utils/holdMounts'

/**
 * A hold as it would be wearing a different box.
 *
 * Changing a hold's type or model changes how much plywood it covers, so the
 * hold is pulled back onto its face when the new box would hang past an edge,
 * the way turning one already does. Whether it then clears its neighbours is a
 * separate question, for the geometry package. A hold on a volume keeps its
 * spot, and a change that would hang it off its facet is refused instead.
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
 * Whether every changed hold fits what it is bolted to and clears the wall
 * with all the changes in place at once, so two members of a group cannot each
 * fit beside the other's old self and then collide. A hold on a volume must
 * stay on its facet's flat part, and cannot become a volume itself; a changed
 * volume's own holds turn with it and must clear the wall too (ADR-018).
 */
export function holdChangesFit(faces: FaceTree, holds: Hold[], changed: Hold[]): boolean {
  const nextHolds = withChangedHolds(holds, changed)
  const next = collisionPlacements(nextHolds)
  const byId = new Map(next.map((placement) => [placement.id, placement]))
  const surfaces = resolveWallSurfaces(faces).byId
  const volumeIds = new Set(changed.filter((hold) => hold.type === 'volume').map((hold) => hold.id))
  if ([...carriedObstructions(faces, nextHolds, volumeIds).values()].some((riders) => !riders.clear)) return false
  return changed.every((hold) => {
    if (hold.type === 'volume' && hold.mount.kind === 'volume') return false
    const placement = byId.get(hold.id)
    if (!placement) return false
    if (!placement.seat) {
      const surface = surfaces[placement.faceId]
      if (!surface || !holdFitsSurface(surface, placement)) return false
    }
    return holdPlacementIsClear(faces, next, placement)
  })
}
