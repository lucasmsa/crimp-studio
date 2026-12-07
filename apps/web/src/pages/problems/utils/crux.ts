import type { Candidate, GradeBreakdown, GradeFactor, MoveBreakdown } from '@crimp-studio/route-gen'

export type CruxPlace = { kind: 'first' } | { kind: 'last' } | { kind: 'nth'; n: number }

export interface Crux {
  move: MoveBreakdown
  place: CruxPlace
  /** What makes the move hard, hardest first: one or two factors */
  reasons: GradeFactor[]
}

/** A factor names the crux when it uses at least this much of what its weight can add */
const REASON_SHARE = 0.25
const MAX_REASONS = 2

/**
 * The crux is the move that counts most toward the grade: the breakdown already
 * weighs moves by how hard they are, so the heaviest one is where the problem is
 * hard. Null for a problem with no hand move.
 */
export function cruxOf(breakdown: GradeBreakdown): Crux | null {
  const { moves, weights } = breakdown
  if (moves.length === 0) return null

  const index = moves.reduce((best, move, i) => (move.weight > moves[best].weight ? i : best), 0)
  const move = moves[index]
  const share = (factor: GradeFactor) => (weights[factor] > 0 ? move.contributions[factor] / weights[factor] : 0)
  const ranked = (Object.keys(move.contributions) as GradeFactor[]).sort((a, b) => share(b) - share(a))
  const strong = ranked.filter((factor) => share(factor) >= REASON_SHARE).slice(0, MAX_REASONS)

  return { move, place: placeOf(index, moves.length), reasons: strong.length > 0 ? strong : ranked.slice(0, 1) }
}

function placeOf(index: number, count: number): CruxPlace {
  if (index === 0) return { kind: 'first' }
  if (index === count - 1) return { kind: 'last' }
  return { kind: 'nth', n: index + 1 }
}

/** Candidates closest to the asked grade first; ties keep the generator's order */
export function closestFirst(candidates: Candidate[], target: number): Candidate[] {
  return candidates
    .map((candidate, i) => ({ candidate, i, off: Math.abs(candidate.grade - target) }))
    .sort((a, b) => a.off - b.off || a.i - b.i)
    .map(({ candidate }) => candidate)
}
