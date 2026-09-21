import type { HeldHold, Hold } from '@/stores/wallStore'

/** Draw carried positions without writing them to the saved wall. */
export function heldHoldsOnFace(holds: Hold[], held: HeldHold[], faceId: string): Hold[] {
  return holds.map((hold) => {
    const position = held.find((candidate) => candidate.id === hold.id)
    return position ? { ...hold, faceId: position.faceId, u: position.u, v: position.v } : hold
  }).filter((hold) => hold.faceId === faceId)
}

/** A blocked member rejects the entire gesture; light the group and its blockers. */
export function heldHoldWarnings(held: HeldHold[]): string[] {
  if (held.every((hold) => hold.clear)) return []
  return [...new Set(held.flatMap((hold) => [hold.id, ...hold.blockedHoldIds]))]
}
