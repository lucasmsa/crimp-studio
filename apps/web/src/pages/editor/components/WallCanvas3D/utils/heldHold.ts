import type { HeldHold, Hold } from '@/stores/wallStore'
import { holdsMountedOn, isOnFace, onFace } from '@/stores/utils/holdMounts'

/** Draw carried positions without writing them to the saved wall. */
export function heldHoldsOnFace(holds: Hold[], held: HeldHold[], faceId: string): Hold[] {
  return holds.map((hold) => {
    const position = held.find((candidate) => candidate.id === hold.id)
    return position ? onFace(hold, position.faceId, position.u, position.v) : hold
  }).filter((hold) => isOnFace(hold, faceId))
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
