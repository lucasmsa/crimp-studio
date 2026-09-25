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
  const keys = new Set([...Object.keys(a), ...Object.keys(b)] as Array<keyof Hold>)
  keys.delete('collisionBox')
  return [...keys].every((key) => a[key] === b[key])
}
