import {
  discFitsOutline,
  holdFitsSurface,
  holdPlacementIsClear,
  resolveWallSurfaces,
  seatedFootprintRadius,
  type HoldPlacement,
  type Point2,
} from '@crimp-studio/wall-geometry'
import { HOLD_SIZE_STEPS, MIN_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import { clampDiscToOutline, clampHoldToFace } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import type { CollisionBox, Hold, Wall } from '../wallStore'
import { collisionPlacements, seatOn } from './holdMounts'
import { sizeAtStep, sizeStepOf } from './holdResize'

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

/** A facet placement for a hold that shrinks to fit, and the size it takes there */
export interface FittedPlacement extends PlannedPlacement {
  size: number
  collisionBox: CollisionBox
}

/**
 * `planFacetPlacement` for a hold that shrinks to fit the facet (ADR-019): it
 * keeps `preferred` where its ring fits the facet's flat part, and otherwise
 * takes the largest smaller step size whose ring does, down to the smallest.
 * Red, then, only where even the smallest has no room or it runs into
 * something. `footprintAt` measures the hold at a size.
 */
export function planFittedFacetPlacement(
  wall: Pick<Wall, 'faces' | 'holds'>,
  volumeId: string,
  facet: number,
  u: number,
  v: number,
  footprintAt: (size: number) => CollisionBox,
  preferred: number,
  id: string = PLANNED_HOLD_ID,
): FittedPlacement | null {
  const volume = wall.holds.find((hold) => hold.id === volumeId)
  const seat = volume?.type === 'volume' && volume.mount.kind === 'face' ? seatOn(volume, facet) : undefined
  if (!seat) return null

  const size = fittingSize(seat.polygon, u, v, footprintAt, preferred)
  const collisionBox = footprintAt(size)
  const planned = planFacetPlacement(wall, volumeId, facet, u, v, collisionBox, id)
  return planned && { ...planned, size, collisionBox }
}

/** The largest size at most `preferred` whose ring fits this outline near (u, v), or the smallest */
function fittingSize(
  polygon: readonly Point2[],
  u: number,
  v: number,
  footprintAt: (size: number) => CollisionBox,
  preferred: number,
): number {
  const fits = (size: number) => {
    const radius = seatedFootprintRadius(footprintAt(size))
    const landed = clampDiscToOutline(u, v, radius, [...polygon])
    return discFitsOutline(polygon, landed.u, landed.v, radius)
  }
  return sizesDownFrom(preferred).find(fits) ?? MIN_HOLD_SIZE
}

/** `preferred`, then every step size below it down to the smallest */
function sizesDownFrom(preferred: number): number[] {
  const sizes = [preferred]
  for (let step = sizeStepOf(preferred); step >= -HOLD_SIZE_STEPS; step--) {
    const size = sizeAtStep(step)
    if (size < preferred) sizes.push(size)
  }
  return sizes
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
