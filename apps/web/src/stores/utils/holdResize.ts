import { findHoldObstructions, seatedFootprintRadius, type FaceTree } from '@crimp-studio/wall-geometry'
import {
  DEFAULT_HOLD_SIZE,
  HOLD_SIZE_RANGE,
  HOLD_SIZE_STEPS,
} from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { refitHold, withChangedHolds } from '@/pages/editor/components/WallCanvas3D/utils/holdRefit'
import { clampDiscToOutline } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import type { Hold } from '../wallStore'
import { collisionPlacements, holdsMountedOn, seatOn } from './holdMounts'

const clampStep = (step: number) => Math.min(HOLD_SIZE_STEPS, Math.max(-HOLD_SIZE_STEPS, step))

/** The resize step a size is nearest, from the smallest (-12) through the default (0) to the largest (12) */
export function sizeStepOf(size: number): number {
  return clampStep(Math.round((Math.log(size / DEFAULT_HOLD_SIZE) / Math.log(HOLD_SIZE_RANGE)) * HOLD_SIZE_STEPS))
}

/** The size at a resize step, the ends included exactly */
export function sizeAtStep(step: number): number {
  return DEFAULT_HOLD_SIZE * HOLD_SIZE_RANGE ** (clampStep(step) / HOLD_SIZE_STEPS)
}

/** A size moved by whole steps, held at the ends */
export function steppedSize(size: number, steps: number): number {
  return sizeAtStep(sizeStepOf(size) + steps)
}

/** The step size nearest any size, which is what a handle drag shows and keeps */
export function snappedSize(size: number): number {
  return sizeAtStep(sizeStepOf(size))
}

/** What resizing some holds at once would do to the wall */
export interface ResizePlan {
  /** The wall's holds with the resize in place and the holds that come off left out */
  holds: Hold[]
  /** The resized holds fit what they are bolted to and clear everything else */
  clear: boolean
  /** What the resized holds would run into */
  blockedHoldIds: string[]
  /** Holds bolted to a resized volume that no longer fit their facet or clear the wall, and come off */
  droppedHoldIds: string[]
  /** Those holds as they would be, still carried by the resized volume, for drawing them leaving */
  droppedHolds: Hold[]
  /** Any hold's size would change */
  changed: boolean
}

/**
 * Resizes holds around their own middles. A hold on a panel is pulled back
 * onto it as a turn is, and one on a facet is pulled back onto the facet's flat
 * part. A volume's own holds keep their spot on their facet, the facet growing
 * or shrinking under them, and those that fitted and no longer fit it or clear
 * the wall come off; they are not shrunk to stay (ADR-019).
 */
export function planResize(faces: FaceTree, holds: Hold[], sizes: ReadonlyMap<string, number>): ResizePlan {
  const targets = holds.filter((hold) => sizes.has(hold.id) && sizes.get(hold.id) !== hold.size)
  if (targets.length === 0) {
    return { holds, clear: true, blockedHoldIds: [], droppedHoldIds: [], droppedHolds: [], changed: false }
  }

  const volumes = targets.filter((hold) => hold.type === 'volume')
  const withVolumes = withChangedHolds(holds, [
    ...volumes.map((volume) => refitHold(faces, volume, footprintAt(volume, sizes.get(volume.id)!), { size: sizes.get(volume.id)! })),
    ...ridersScaled(holds, volumes, sizes),
  ])
  const others = targets
    .filter((hold) => hold.type !== 'volume')
    .map((hold) => resizedHold(faces, withVolumes, withVolumes.find((h) => h.id === hold.id)!, sizes.get(hold.id)!))
  const resized = withChangedHolds(withVolumes, others)

  /* Only what no longer fits comes off: a hold that already clipped (a loaded wall,
     a mesh measured a hair wider than its plan) is left as it was, not dropped */
  const riderIds = holdsMountedOn(new Set(volumes.map((volume) => volume.id)), resized).map((hold) => hold.id)
  const before = findHoldObstructions(faces, collisionPlacements(holds), riderIds)
  const after = findHoldObstructions(faces, collisionPlacements(resized), riderIds)
  const dropped = new Set(riderIds.filter((id) => before.get(id)?.clear && !after.get(id)?.clear))
  const kept = dropped.size ? resized.filter((hold) => !dropped.has(hold.id)) : resized

  const checked = targets.map((hold) => hold.id).filter((id) => !dropped.has(id))
  const found = findHoldObstructions(faces, collisionPlacements(kept), checked)
  return {
    holds: kept,
    clear: checked.every((id) => found.get(id)?.clear),
    blockedHoldIds: [...new Set(checked.flatMap((id) => found.get(id)?.holdIds ?? []))],
    droppedHoldIds: [...dropped],
    droppedHolds: resized.filter((hold) => dropped.has(hold.id)),
    changed: true,
  }
}

/** A hold at a new size, re-measured and kept on what it is bolted to */
export function resizedHold(faces: FaceTree, holds: readonly Hold[], hold: Hold, size: number): Hold {
  const collisionBox = footprintAt(hold, size)
  if (hold.mount.kind === 'face') return refitHold(faces, hold, collisionBox, { size })

  const { volumeId, facet } = hold.mount
  const volume = holds.find((candidate) => candidate.id === volumeId)
  const seat = volume && seatOn(volume, facet)
  if (!seat) return { ...hold, size, collisionBox }
  const landed = clampDiscToOutline(hold.u, hold.v, seatedFootprintRadius(collisionBox), [...seat.polygon])
  return { ...hold, size, collisionBox, u: landed.u, v: landed.v }
}

function footprintAt(hold: Hold, size: number) {
  return measureHoldFootprint(hold.type, hold.variant, size, hold.rotation)
}

/* A facet's middle is its frame's origin and the facet scales with its volume, so a
   hold keeps its spot on it by scaling its distance from that middle */
function ridersScaled(holds: Hold[], volumes: Hold[], sizes: ReadonlyMap<string, number>): Hold[] {
  const ratios = new Map(volumes.map((volume) => [volume.id, sizes.get(volume.id)! / volume.size]))
  return holds.flatMap((hold) => {
    const ratio = hold.mount.kind === 'volume' ? ratios.get(hold.mount.volumeId) : undefined
    return ratio === undefined ? [] : [{ ...hold, u: hold.u * ratio, v: hold.v * ratio }]
  })
}
