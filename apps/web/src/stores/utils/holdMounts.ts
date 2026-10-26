import {
  faceMount,
  findHoldObstructions,
  type FaceTree,
  type HoldObstruction,
  type HoldPlacement,
  type VolumeSeat,
} from '@crimp-studio/wall-geometry'
import { volumeFacet } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import type { HeldHold, Hold } from '../wallStore'

/* One conversion per holds array: the store replaces the array on every change,
   so a pointer move over an unchanged wall reuses the last answer */
const placementsByHolds = new WeakMap<readonly Hold[], HoldPlacement[]>()
const collisionsByHolds = new WeakMap<readonly Hold[], HoldPlacement[]>()

/**
 * The holds bolted straight to a wall surface, as the geometry layer places
 * them on a panel. A hold on a volume rides its volume and is not one of these:
 * anything that reads a placement as a spot on a panel (a shape, a drag, a box
 * selection) wants only these.
 */
export function wallPlacements(holds: readonly Hold[]): HoldPlacement[] {
  const cached = placementsByHolds.get(holds)
  if (cached) return cached

  const placements: HoldPlacement[] = []
  for (const hold of holds) {
    const placement = placementOf(hold)
    if (placement) placements.push(placement)
  }
  placementsByHolds.set(holds, placements)
  return placements
}

/**
 * Every hold as collision sees it: those on a panel, and those seated on a
 * volume facet, which take up room on the wall like any other (ADR-018). A
 * hold whose volume or facet is missing has nowhere to be and is left out.
 */
export function collisionPlacements(holds: readonly Hold[]): HoldPlacement[] {
  const cached = collisionsByHolds.get(holds)
  if (cached) return cached

  const byId = new Map(holds.map((hold) => [hold.id, hold]))
  const placements: HoldPlacement[] = []
  for (const hold of holds) {
    const placement = placementOf(hold) ?? seatedPlacementOf(hold, byId)
    if (placement) placements.push(placement)
  }
  collisionsByHolds.set(holds, placements)
  return placements
}

/** A hold on a volume facet as a collision placement, or undefined when it has no seat */
export function seatedPlacementOf(hold: Hold, holdsById: ReadonlyMap<string, Hold>): HoldPlacement | undefined {
  if (hold.mount.kind !== 'volume') return undefined
  const volume = holdsById.get(hold.mount.volumeId)
  if (!volume || volume.mount.kind !== 'face') return undefined
  const seat = seatOn(volume, hold.mount.facet)
  if (!seat) return undefined
  return { id: hold.id, faceId: volume.mount.faceId, u: hold.u, v: hold.v, collisionBox: hold.collisionBox, seat }
}

/** Where a hold on this volume's facet sits, or undefined for a facet it does not have */
export function seatOn(volume: Hold, facetIndex: number): VolumeSeat | undefined {
  const facet = volumeFacet(volume, facetIndex)
  if (!facet) return undefined
  return {
    volume: { id: volume.id, u: volume.u, v: volume.v, rotation: volume.rotation },
    facet: facet.frame,
    polygon: facet.polygon,
  }
}

/** A hold as a placement on its panel, or undefined for a hold on a volume */
export function placementOf(hold: Hold): HoldPlacement | undefined {
  if (hold.mount.kind !== 'face') return undefined
  return { id: hold.id, faceId: hold.mount.faceId, u: hold.u, v: hold.v, collisionBox: hold.collisionBox }
}

/** A hold moved to (u, v) on a wall surface; a hold on a volume leaves its volume */
export function onFace(hold: Hold, faceId: string, u: number, v: number): Hold {
  return { ...hold, mount: faceMount(faceId), u, v }
}

/** A hold where a drag holds it: on a panel, or bolted to the facet it is over */
export function atHeldPosition(hold: Hold, held: Pick<HeldHold, 'faceId' | 'u' | 'v' | 'seat' | 'size' | 'collisionBox'>): Hold {
  if (!held.seat) return onFace(hold, held.faceId, held.u, held.v)
  const shrunk = held.size !== undefined && held.collisionBox ? { size: held.size, collisionBox: held.collisionBox } : {}
  return { ...hold, mount: { kind: 'volume', volumeId: held.seat.volumeId, facet: held.seat.facet }, u: held.u, v: held.v, ...shrunk }
}

/** Whether a drag would leave a hold where it already is */
export function heldWhereItIs(hold: Hold, held: Pick<HeldHold, 'faceId' | 'u' | 'v' | 'seat' | 'size'>): boolean {
  if (hold.u !== held.u || hold.v !== held.v) return false
  if (held.size !== undefined && held.size !== hold.size) return false
  if (held.seat) return hold.mount.kind === 'volume' && hold.mount.volumeId === held.seat.volumeId && hold.mount.facet === held.seat.facet
  return isOnFace(hold, held.faceId)
}

/** The panel a hold is on, or for one on a volume, the panel its volume is on */
export function homeFaceId(hold: Hold, holds: readonly Hold[]): string | undefined {
  if (hold.mount.kind === 'face') return hold.mount.faceId
  const { volumeId } = hold.mount
  const volume = holds.find((candidate) => candidate.id === volumeId)
  return volume?.mount.kind === 'face' ? volume.mount.faceId : undefined
}

/** Whether a hold is bolted straight to this wall surface */
export function isOnFace(hold: Hold, faceId: string): boolean {
  return hold.mount.kind === 'face' && hold.mount.faceId === faceId
}

/**
 * The holds left once every hold whose volume is gone, is no longer a volume, or
 * is itself on a volume has been taken off with it (ADR-018). The same array when
 * nothing goes, so an unchanged wall stays the same object.
 */
export function withoutOrphanedMounts(holds: Hold[]): Hold[] {
  const volumes = new Set(holds.filter((hold) => hold.type === 'volume' && hold.mount.kind === 'face').map((hold) => hold.id))
  const kept = holds.filter((hold) => hold.mount.kind === 'face' || volumes.has(hold.mount.volumeId))
  return kept.length === holds.length ? holds : kept
}

/** The holds bolted to any of these volumes */
export function holdsMountedOn(volumeIds: ReadonlySet<string>, holds: readonly Hold[]): Hold[] {
  return holds.filter((hold) => hold.mount.kind === 'volume' && volumeIds.has(hold.mount.volumeId))
}

/**
 * Whether the holds bolted to each of these volumes are clear where `holds`
 * puts their volumes, and what they run into: a volume moves or turns only if
 * every hold it carries could stay there too (ADR-018). A volume carrying
 * nothing is clear. One build of the wall's solids for all of them.
 */
export function carriedObstructions(
  faces: FaceTree,
  holds: readonly Hold[],
  volumeIds: ReadonlySet<string>,
): Map<string, HoldObstruction> {
  const result = new Map<string, HoldObstruction>([...volumeIds].map((id) => [id, { clear: true, holdIds: [] }]))
  const carried = holdsMountedOn(volumeIds, holds)
  if (carried.length === 0) return result

  const found = findHoldObstructions(faces, collisionPlacements(holds), carried.map((hold) => hold.id), { collisionsOnly: true })
  for (const hold of carried) {
    const obstruction = found.get(hold.id)
    if (hold.mount.kind !== 'volume' || !obstruction || obstruction.clear) continue
    const before = result.get(hold.mount.volumeId)!
    result.set(hold.mount.volumeId, { clear: false, holdIds: [...new Set([...before.holdIds, ...obstruction.holdIds])] })
  }
  return result
}

/** `carriedObstructions` for one volume */
export function carriedObstruction(faces: FaceTree, holds: readonly Hold[], volumeId: string): HoldObstruction {
  return carriedObstructions(faces, holds, new Set([volumeId])).get(volumeId)!
}
