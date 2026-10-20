import type { HeldHold, Hold } from '@/stores/wallStore'
import { atHeldPosition, holdsMountedOn, isOnFace } from '@/stores/utils/holdMounts'

/**
 * Every hold where it is drawn: carried ones where the drag holds them, on a
 * panel or seated on the facet they are over, without writing to the saved wall.
 */
export function holdsAsHeld(holds: Hold[], held: HeldHold[]): Hold[] {
  if (held.length === 0) return holds
  return holds.map((hold) => {
    const position = held.find((candidate) => candidate.id === hold.id)
    return position ? atHeldPosition(hold, position) : hold
  })
}

/** The holds drawn bolted straight to this panel, carried ones where the drag holds them */
export function heldHoldsOnFace(holds: Hold[], held: HeldHold[], faceId: string): Hold[] {
  return holdsAsHeld(holds, held).filter((hold) => isOnFace(hold, faceId))
}

/**
 * A blocked member rejects the entire gesture; light the group, the holds its
 * volumes carry (ADR-018) and its blockers.
 */
export function heldHoldWarnings(held: HeldHold[], holds: readonly Hold[]): string[] {
  if (held.every((hold) => hold.clear)) return []
  const carried = holdsMountedOn(new Set(held.map((hold) => hold.id)), holds).map((hold) => hold.id)
  return [...new Set([...held.flatMap((hold) => [hold.id, ...hold.blockedHoldIds]), ...carried])]
}
