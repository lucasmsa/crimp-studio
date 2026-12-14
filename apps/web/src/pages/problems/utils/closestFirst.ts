/** Candidates closest to the asked grade first; ties keep the generator's order */
export function closestFirst<T extends { grade: number }>(candidates: T[], target: number): T[] {
  return [...candidates].sort((a, b) => Math.abs(a.grade - target) - Math.abs(b.grade - target))
}
