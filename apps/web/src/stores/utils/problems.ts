import type { Hold, Problem } from '../wallStore'

/**
 * Problems as the holds now on the wall allow: a hold that left takes its place
 * in every problem with it, and a problem left without a start or a top is no
 * longer a problem (ADR-026). Returns the same array when nothing changed, so an
 * edit that touched no problem keeps the wall's identity.
 */
export function prunedProblems(problems: Problem[], holds: Pick<Hold, 'id'>[]): Problem[] {
  const onWall = new Set(holds.map((hold) => hold.id))
  let changed = false
  const kept = problems.flatMap((problem) => {
    const problemHolds = problem.holds.filter((hold) => onWall.has(hold.holdId))
    if (problemHolds.length === problem.holds.length) return [problem]
    changed = true
    const stillAProblem = problemHolds.some((hold) => hold.role === 'start') && problemHolds.some((hold) => hold.role === 'top')
    return stillAProblem ? [{ ...problem, holds: problemHolds }] : []
  })
  return changed ? kept : problems
}
