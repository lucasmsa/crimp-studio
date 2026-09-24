import type { Hold, HoldType } from '../wallStore'

/** The type every hold in the list is, or null when they differ or there are none */
export function sharedHoldType(holds: Hold[]): HoldType | null {
  if (holds.length === 0) return null
  return holds.every((hold) => hold.type === holds[0].type) ? holds[0].type : null
}
