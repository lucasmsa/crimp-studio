import { CRUX_TEMPERATURE, DEFAULT_WEIGHTS, FONT_BY_V, REFERENCE_SIZE_CM, SIZE_SCALE, TYPE_DIFFICULTY } from './config/grading'
import { clamp, distance } from './geometry'
import { problemMoves, type Move } from './moves'
import { BODY, FLOOR_Y } from './config/body'
import { geometricReach } from './reach'
import type { Climber, GenHold, GenWall, GradeBreakdown, GradeFactor, GradeWeights, MoveBreakdown, ProblemHold } from './types'

const FACTORS: GradeFactor[] = ['reach', 'hold', 'angle', 'feet']

/** Modelled: reach costs little on short moves and climbs fast near full span */
const REACH_EXPONENT = 2

/** Modelled: how much an overhang takes off a foot hold's worth at 90 degrees (PRD row 3, Bonelli et al. 2025) */
const OVERHANG_FOOT_LOSS = 0.6

/** How hard a hold is to hold, 0 for a big jug; smaller holds of a type are harder (PRD row 2) */
export function holdDifficulty(hold: GenHold): number {
  if (hold.difficulty !== undefined) return hold.difficulty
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
  /** How sharply the hardest moves dominate; a calibration may set it (ADR-028) */
  cruxTemperature: number = CRUX_TEMPERATURE,
): GradeBreakdown {
  const weights = { ...DEFAULT_WEIGHTS, ...overrides }
  const reach = geometricReach(climber)

  const handMoves = problemMoves(holds, wall, climber).filter((move) => move.from)
  const scored = handMoves.map((move, i) => {
    const from = move.from!
    const contributions: Record<GradeFactor, number> = {
      reach: weights.reach * (distance(from.position, move.to.position) / reach.moveSpanCm) ** REACH_EXPONENT,
      hold: weights.hold * holdDifficulty(move.to),
      angle: weights.angle * steepness(move.to),
      feet: weights.feet * (1 - footSupport(i === 0 ? withFloor(move, climber) : move.stance.feet)),
    }
    return { fromHoldId: from.id, toHoldId: move.to.id, contributions, score: sumOf(contributions) }
  })

  const top = Math.max(0, ...scored.map((move) => move.score))
  const pull = scored.map((move) => Math.exp((move.score - top) / cruxTemperature))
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

/**
 * The first move off a start low enough to stand under keeps the feet on the
 * floor (ADR-028): the floor counts as two good feet, behind any foot holds the
 * problem gives that stance. It is only the grade's view; reach still asks for
 * the problem's own holds.
 */
function withFloor(move: Move, climber: Climber): GenHold[] {
  const [x, y] = move.from!.position
  if (y - FLOOR_Y > climber.heightCm * BODY.footBelowHandPerHeight) return move.stance.feet
  const floor = (side: number): GenHold => ({ id: `floor${side}`, type: 'jug', sizeCm: 10, position: [x + side * 20, FLOOR_Y, 0], panelAngleDeg: 0 })
  return [...move.stance.feet, floor(-1), floor(1)].slice(0, 2)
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
