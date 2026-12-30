import { describe, expect, it } from 'vitest'
import type { BetaStep, GenHold, HoldType, ProblemHold } from '@crimp-studio/route-gen'
import { closestFirst } from '../closestFirst'
import { cruxOf } from '../crux'

const hold = (id: string, x: number, type: HoldType = 'jug', panelAngleDeg = 0): GenHold =>
  ({ id, type, sizeCm: 10, position: [x, 100, 0], panelAngleDeg })

const a = hold('a', 0)
const b = hold('b', 40)
const c = hold('c', 20, 'crimp')
const d = hold('d', 20)
const holds = new Map([a, b, c, d].map((h) => [h.id, h]))
const problem: ProblemHold[] = [{ holdId: 'b', role: 'start', hands: 1 }, { holdId: 'a', role: 'start', hands: 1 }]

const step = (limb: BetaStep['limb'], to: BetaStep['to'], difficulty: number, extra: Partial<BetaStep> = {}): BetaStep => ({
  limb, to, difficulty, dynamic: false, stance: { LH: a, RH: b, LF: 'floor', RF: 'floor' }, ...extra,
})

describe('cruxOf', () => {
  it('picks the hardest hand step, ignoring a harder foot step, and counts hand moves only', () => {
    const crux = cruxOf(problem, holds, [step('LF', d, 9), step('LH', c, 3), step('RH', d, 1), step('LH', d, 1)])

    expect(crux).toMatchObject({ toHoldId: 'c', place: { kind: 'first' }, reasons: ['hold'] })
  })

  it('starts the first move from that hand’s start hold, left hand on the left one', () => {
    expect(cruxOf(problem, holds, [step('RH', c, 3)])?.fromHoldId).toBe('b')
    expect(cruxOf(problem, holds, [step('LH', c, 3)])?.fromHoldId).toBe('a')
  })

  it('starts a later move from where the hand was in the step before', () => {
    const before = step('LH', c, 1, { stance: { LH: c, RH: b, LF: 'floor', RF: 'floor' } })

    expect(cruxOf(problem, holds, [before, step('LH', d, 5)])).toMatchObject({ fromHoldId: 'c', place: { kind: 'last' } })
  })

  it('blames at most two things, a jump first, and a long reach when nothing else stands out', () => {
    const hard = step('LH', c, 3, { dynamic: true, stance: { LH: hold('s', 0, 'jug', 30), RH: b, LF: 'hanging', RF: 'hanging' } })

    expect(cruxOf(problem, holds, [hard])?.reasons).toEqual(['jump', 'hold'])
    expect(cruxOf(problem, holds, [step('LH', d, 3)])?.reasons).toEqual(['reach'])
  })

  it('blames the feet when neither is on a foothold, even with one pressed on the bare wall', () => {
    const wall = { kind: 'wall' as const, id: 'wall:0:40', position: [0, 40, 0] as const, panelAngleDeg: 0 }
    const reasonsOn = (LF: BetaStep['stance']['LF'], RF: BetaStep['stance']['RF']) => cruxOf(problem, holds, [step('LH', d, 3, { stance: { LH: a, RH: b, LF, RF } })])?.reasons

    expect(reasonsOn(wall, { ...wall, id: 'wall:20:40' })).toEqual(['feet'])
    expect(reasonsOn(wall, d)).toEqual(['reach'])
  })

  it('has no crux without a hand move', () => {
    expect(cruxOf(problem, holds, [step('LF', d, 1)])).toBeNull()
  })
})

describe('closestFirst', () => {
  it('puts the candidate nearest the asked grade first and keeps ties in order', () => {
    const ordered = closestFirst([{ grade: 4.83 }, { grade: 3.83 }, { grade: 4.17 }], 4)

    expect(ordered.map((candidate) => candidate.grade)).toEqual([3.83, 4.17, 4.83])
  })
})
