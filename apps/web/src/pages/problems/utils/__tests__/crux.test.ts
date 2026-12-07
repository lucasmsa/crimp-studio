import { describe, expect, it } from 'vitest'
import type { Candidate, GradeBreakdown, MoveBreakdown } from '@crimp-studio/route-gen'
import { closestFirst, cruxOf } from '../crux'

const WEIGHTS = { reach: 6, hold: 5, angle: 4, feet: 3 }

const move = (to: string, weight: number, contributions: Partial<MoveBreakdown['contributions']>): MoveBreakdown => ({
  fromHoldId: 'a',
  toHoldId: to,
  weight,
  contributions: { reach: 0, hold: 0, angle: 0, feet: 0, ...contributions },
})

const breakdown = (moves: MoveBreakdown[]): GradeBreakdown => ({
  grade: 4,
  factors: { reach: 0, hold: 0, angle: 0, feet: 0 },
  moves,
  weights: WEIGHTS,
  climber: { heightCm: 175, apeIndexCm: 0 },
})

const candidate = (grade: number): Candidate => ({ holds: [], newHolds: [], grade, breakdown: breakdown([]) })

describe('cruxOf', () => {
  it('picks the move that counts most toward the grade', () => {
    const moves = [move('h1', 0.2, { reach: 1 }), move('h2', 0.5, { hold: 3 }), move('h3', 0.3, { reach: 2 })]

    const crux = cruxOf(breakdown(moves))

    expect(crux?.move.toHoldId).toBe('h2')
    expect(crux?.place).toEqual({ kind: 'nth', n: 2 })
  })

  it('names the factors that use a good part of their weight, hardest first', () => {
    const moves = [move('h1', 1, { reach: 2.08, hold: 0, feet: 1.95 })]

    expect(cruxOf(breakdown(moves))?.reasons).toEqual(['feet', 'reach'])
  })

  it('names the biggest factor when none is strong on its own', () => {
    const moves = [move('h1', 1, { reach: 0.6, hold: 0.9 })]

    expect(cruxOf(breakdown(moves))?.reasons).toEqual(['hold'])
  })

  it('says first and last rather than a number at the ends', () => {
    const first = cruxOf(breakdown([move('h1', 0.6, { reach: 2 }), move('h2', 0.4, { reach: 1 })]))
    const last = cruxOf(breakdown([move('h1', 0.4, { reach: 1 }), move('h2', 0.6, { reach: 2 })]))

    expect(first?.place).toEqual({ kind: 'first' })
    expect(last?.place).toEqual({ kind: 'last' })
  })

  it('has no crux without a hand move', () => {
    expect(cruxOf(breakdown([]))).toBeNull()
  })
})

describe('closestFirst', () => {
  it('puts the candidate nearest the asked grade first and keeps ties in order', () => {
    const ordered = closestFirst([candidate(4.83), candidate(3.83), candidate(4.17)], 4)

    expect(ordered.map((c) => c.grade)).toEqual([3.83, 4.17, 4.83])
  })
})
