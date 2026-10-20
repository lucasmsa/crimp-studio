import {
  holdFitsSurface,
  holdPlacementIsClear,
  resolveWallSurfaces,
  seatedFootprintRadius,
  type HoldPlacement,
} from '@crimp-studio/wall-geometry'
import { clampDiscToOutline, clampHoldToFace } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import type { CollisionBox, Hold, Wall } from '../wallStore'
import { collisionPlacements, seatOn } from './holdMounts'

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
  const fits = holdFitsSurface(face, candidate) && holdPlacementIsClear(wall.faces, collisionPlacements(wall.holds), candidate)

  return { u: landed.u, v: landed.v, fits }
}

/**
 * The same question for a click at (u, v) on a volume's facet, in cm from the
 * facet's middle (ADR-018): where the hold lands, its ring kept whole on the
 * facet's flat part, and whether there is room. On a facet the footprint is the
 * ring's disc, so the ring is red exactly where it crosses the facet's edge or
 * meets something. Null where the volume has no such facet.
 */
export function planFacetPlacement(
  wall: Pick<Wall, 'faces' | 'holds'>,
  volumeId: string,
  facet: number,
  u: number,
  v: number,
  collisionBox: CollisionBox,
  id: string = PLANNED_HOLD_ID,
): PlannedPlacement | null {
  const candidate = seatedCandidate(wall.holds, volumeId, facet, u, v, collisionBox, id)
  if (!candidate) return null

  const fits = holdPlacementIsClear(wall.faces, collisionPlacements(wall.holds), candidate)
  return { u: candidate.u, v: candidate.v, fits }
}

/**
 * A hold with this footprint seated on a volume's facet near (u, v), its ring
 * kept whole on the facet's flat part, as collision sees it. Null for a volume
 * that is gone, is on a volume itself, or has no such facet.
 */
export function seatedCandidate(
  holds: readonly Hold[],
  volumeId: string,
  facet: number,
  u: number,
  v: number,
  collisionBox: CollisionBox,
  id: string,
): HoldPlacement | null {
  const volume = holds.find((hold) => hold.id === volumeId)
  const seat = volume?.type === 'volume' && volume.mount.kind === 'face' ? seatOn(volume, facet) : undefined
  if (!volume || volume.mount.kind !== 'face' || !seat) return null

  const landed = clampDiscToOutline(u, v, seatedFootprintRadius(collisionBox), [...seat.polygon])
  return { id, faceId: volume.mount.faceId, u: landed.u, v: landed.v, collisionBox, seat }
}
