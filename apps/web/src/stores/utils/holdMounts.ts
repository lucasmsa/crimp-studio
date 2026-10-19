import { faceMount, type HoldPlacement } from '@crimp-studio/wall-geometry'
import type { Hold } from '../wallStore'

/* One conversion per holds array: the store replaces the array on every change,
   so a pointer move over an unchanged wall reuses the last answer */
const placementsByHolds = new WeakMap<readonly Hold[], HoldPlacement[]>()

/**
 * The holds bolted straight to a wall surface, as the geometry layer places and
 * collides them. A hold on a volume rides its volume and is not one of these
 * until placing on facets lands (ADR-018).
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

/** A hold as a wall placement, or undefined for a hold on a volume */
export function placementOf(hold: Hold): HoldPlacement | undefined {
  if (hold.mount.kind !== 'face') return undefined
  return { id: hold.id, faceId: hold.mount.faceId, u: hold.u, v: hold.v, collisionBox: hold.collisionBox }
}

/** A hold moved to (u, v) on a wall surface; a hold on a volume leaves its volume */
export function onFace(hold: Hold, faceId: string, u: number, v: number): Hold {
  return { ...hold, mount: faceMount(faceId), u, v }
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
