import { CRUX_TEMPERATURE, DEFAULT_WEIGHTS, FONT_BY_V, REFERENCE_SIZE_CM, SIZE_SCALE, TYPE_DIFFICULTY } from './config/grading'
import { clamp, distance } from './geometry'
import { problemMoves } from './moves'
import { geometricReach } from './reach'
import type { Climber, GenHold, GenWall, GradeBreakdown, GradeFactor, GradeWeights, MoveBreakdown, ProblemHold } from './types'

const FACTORS: GradeFactor[] = ['reach', 'hold', 'angle', 'feet']

/** Modelled: reach costs little on short moves and climbs fast near full span */
const REACH_EXPONENT = 2

/** Modelled: how much an overhang takes off a foot hold's worth at 90 degrees (PRD row 3, Bonelli et al. 2025) */
const OVERHANG_FOOT_LOSS = 0.6

/** How hard a hold is to hold, 0 for a big jug; smaller holds of a type are harder (PRD row 2) */
export function holdDifficulty(hold: GenHold): number {
  return TYPE_DIFFICULTY[hold.type] * clamp(REFERENCE_SIZE_CM / hold.sizeCm, SIZE_SCALE.min, SIZE_SCALE.max)
}

/** How steep a hold's panel is, 0 for vertical or slab, 1 for a roof */
function steepness(hold: GenHold): number {
  return clamp(hold.panelAngleDeg / 90, 0, 1)
}

/** How much the feet carry, 0 for none, 1 for two good feet on a vertical panel */
function footSupport(feet: GenHold[]): number {
  const worth = (foot: GenHold) => clamp(1 - holdDifficulty(foot) / 2, 0, 1) * (1 - OVERHANG_FOOT_LOSS * steepness(foot))
  return feet.reduce((sum, foot) => sum + worth(foot), 0) / 2
}

/**
 * The grade of a problem, taken apart. Each hand move scores its factors in V
 * grades; the grade is a weighted mean of the moves in which the hardest count
 * most, since a problem is graded by its crux. The factor shares therefore add
 * up to the grade exactly.
 */
export function gradeProblem(
  holds: ProblemHold[],
  wall: GenWall,
  climber: Climber,
  overrides: Partial<GradeWeights> = {},
): GradeBreakdown {
  const weights = { ...DEFAULT_WEIGHTS, ...overrides }
  const reach = geometricReach(climber)

  const scored = problemMoves(holds, wall, climber).flatMap((move) => {
    if (!move.from) return []
    const contributions: Record<GradeFactor, number> = {
      reach: weights.reach * (distance(move.from.position, move.to.position) / reach.moveSpanCm) ** REACH_EXPONENT,
      hold: weights.hold * holdDifficulty(move.to),
      angle: weights.angle * steepness(move.to),
      feet: weights.feet * (1 - footSupport(move.stance.feet)),
    }
    return [{ fromHoldId: move.from.id, toHoldId: move.to.id, contributions, score: sumOf(contributions) }]
  })

  const top = Math.max(0, ...scored.map((move) => move.score))
  const pull = scored.map((move) => Math.exp((move.score - top) / CRUX_TEMPERATURE))
  const total = pull.reduce((sum, value) => sum + value, 0)
  const moves: MoveBreakdown[] = scored.map(({ fromHoldId, toHoldId, contributions }, i) => ({
    fromHoldId,
    toHoldId,
    contributions,
    weight: pull[i] / total,
  }))

  const factors = Object.fromEntries(
    FACTORS.map((factor) => [factor, moves.reduce((sum, move) => sum + move.weight * move.contributions[factor], 0)]),
  ) as Record<GradeFactor, number>

  return { grade: sumOf(factors), factors, moves, weights, climber }
}

function sumOf(values: Record<GradeFactor, number>): number {
  return FACTORS.reduce((sum, factor) => sum + values[factor], 0)
}

export type GradeScale = 'V' | 'Font'

/** A grade as a label, V by default */
export function formatGrade(grade: number, scale: GradeScale = 'V'): string {
  const v = clamp(Math.round(grade), 0, FONT_BY_V.length - 1)
  return scale === 'V' ? `V${v}` : FONT_BY_V[v]
}
