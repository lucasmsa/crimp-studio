import { describe, expect, it } from 'vitest'
import { formatGrade, gradeProblem, holdDifficulty } from '../grade'
import { DEFAULT_WEIGHTS } from '../config/grading'
import type { GenWall, HoldType, ProblemHold } from '../types'
import { CLIMBER, gridWall } from './fixtures'

/* Straight up the second column, row by row, with feet two rows down */
const PROBLEM: ProblemHold[] = [
  { holdId: 'h0-1', role: 'start', hands: 2 },
  { holdId: 'h2-1', role: 'hand' },
  { holdId: 'h4-1', role: 'hand' },
  { holdId: 'h6-1', role: 'top' },
  { holdId: 'h0-2', role: 'foot' },
  { holdId: 'h2-2', role: 'foot' },
]

const wallOf = (type: HoldType, angleDeg = 0, sizeCm = 10): GenWall => gridWall({ typeAt: () => type, angleDeg, sizeCm })

describe('gradeProblem', () => {
  it('adds up: the factor shares sum to the grade, and the move weights to one', () => {
    const breakdown = gradeProblem(PROBLEM, gridWall(), CLIMBER)

    const shares = Object.values(breakdown.factors).reduce((sum, share) => sum + share, 0)
    const weights = breakdown.moves.reduce((sum, move) => sum + move.weight, 0)
    expect(shares).toBeCloseTo(breakdown.grade)
    expect(weights).toBeCloseTo(1)
  })

  it('says which weights and which body it assumed', () => {
    const breakdown = gradeProblem(PROBLEM, gridWall(), CLIMBER)

    expect(breakdown.weights).toEqual(DEFAULT_WEIGHTS)
    expect(breakdown.climber).toEqual(CLIMBER)
  })

  it('grades the same moves harder on crimps than on jugs', () => {
    const onJugs = gradeProblem(PROBLEM, wallOf('jug'), CLIMBER).grade
    const onCrimps = gradeProblem(PROBLEM, wallOf('crimp'), CLIMBER).grade

    expect(onCrimps).toBeGreaterThan(onJugs)
  })

  it('grades a smaller hold of the same type harder', () => {
    const big = gradeProblem(PROBLEM, wallOf('crimp', 0, 16), CLIMBER).grade
    const small = gradeProblem(PROBLEM, wallOf('crimp', 0, 6), CLIMBER).grade

    expect(small).toBeGreaterThan(big)
  })

  it('grades the same moves harder on an overhang than on a vertical panel', () => {
    const vertical = gradeProblem(PROBLEM, wallOf('pinch', 0), CLIMBER).grade
    const overhang = gradeProblem(PROBLEM, wallOf('pinch', 40), CLIMBER).grade

    expect(overhang).toBeGreaterThan(vertical)
  })

  it('grades the same moves easier for a climber with a longer reach', () => {
    const even = gradeProblem(PROBLEM, gridWall(), CLIMBER).grade
    const longArms = gradeProblem(PROBLEM, gridWall(), { heightCm: 175, apeIndexCm: 12 }).grade

    expect(longArms).toBeLessThan(even)
  })

  it('takes adjusted weights', () => {
    const plain = gradeProblem(PROBLEM, gridWall(), CLIMBER).grade
    const reachHeavy = gradeProblem(PROBLEM, gridWall(), CLIMBER, { reach: DEFAULT_WEIGHTS.reach * 2 })

    expect(reachHeavy.grade).toBeGreaterThan(plain)
    expect(reachHeavy.weights.reach).toBe(DEFAULT_WEIGHTS.reach * 2)
  })
})

describe('formatGrade', () => {
  it('labels in V by default and in Font on request', () => {
    expect(formatGrade(4.3)).toBe('V4')
    expect(formatGrade(4.3, 'Font')).toBe('6B+')
    expect(formatGrade(-0.4)).toBe('V0')
  })
})

describe('the floor under a low start (ADR-028)', () => {
  const hold = (id: string, y: number) => ({ id, type: 'jug' as const, sizeCm: 10, position: [200, y, 0] as const, panelAngleDeg: 0 })
  const wall: GenWall = { holds: [hold('s', 120), hold('a', 160), hold('b', 230), hold('t', 300)] }
  const line: ProblemHold[] = [
    { holdId: 's', role: 'start', hands: 2 },
    { holdId: 'a', role: 'hand' },
    { holdId: 'b', role: 'hand' },
    { holdId: 't', role: 'top' },
  ]

  it('holds the climber up for the first move, so it costs nothing for feet', () => {
    const [first] = gradeProblem(line, wall, CLIMBER).moves

    expect(first.contributions.feet).toBeCloseTo(0)
  })

  it('stops counting once the hands have left the start', () => {
    const [, second] = gradeProblem(line, wall, CLIMBER).moves

    expect(second.contributions.feet).toBeCloseTo(DEFAULT_WEIGHTS.feet)
  })

  it('does not reach a start too high to stand under', () => {
    const high: GenWall = { holds: [hold('s', 230), hold('a', 270), hold('b', 330), hold('t', 400)] }

    const [first] = gradeProblem(line, high, CLIMBER).moves

    expect(first.contributions.feet).toBeCloseTo(DEFAULT_WEIGHTS.feet)
  })
})

describe('a measured hold difficulty (ADR-028)', () => {
  it('takes the place of the estimate from type and size', () => {
    const measured = { id: 'x', type: 'jug' as const, sizeCm: 10, position: [0, 100, 0] as const, panelAngleDeg: 0, difficulty: 0.9 }

    expect(holdDifficulty(measured)).toBe(0.9)
    expect(holdDifficulty({ ...measured, difficulty: undefined })).toBe(0)
  })
})
