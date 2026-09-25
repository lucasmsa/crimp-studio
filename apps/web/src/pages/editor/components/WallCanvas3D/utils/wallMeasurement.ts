import type { Hold, Wall } from '@/stores/wallStore'

/**
 * Whether the wall changed in a way a gesture in progress has to care about.
 * A hold measuring its own geometry writes its collision box to the wall
 * whenever it remounts, and that is not a change to where anything is.
 */
export function wallChangedBeyondMeasurements(next: Wall, previous: Wall): boolean {
  if (next === previous) return false
  if (next.faces !== previous.faces || next.holds.length !== previous.holds.length) return true
  return next.holds.some((hold, index) => !sameHoldIgnoringMeasurement(hold, previous.holds[index]))
}

function sameHoldIgnoringMeasurement(a: Hold, b: Hold): boolean {
  if (a === b) return true
  const { collisionBox: _a, ...restA } = a
  const { collisionBox: _b, ...restB } = b
  const keys = new Set([...Object.keys(restA), ...Object.keys(restB)]) as Set<keyof typeof restA>
  return [...keys].every((key) => restA[key] === restB[key])
}
