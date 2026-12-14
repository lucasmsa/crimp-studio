import { describe, expect, it } from 'vitest'
import { meetsStyle, disabledStyles } from '../styleCheck'
import type { BetaStep } from '../beta/types'
import type { GenHold, ProblemHold } from '../types'
import { CLIMBER } from './fixtures'

const hold = (id: string, y = 100): GenHold => ({ id, position: [0, y, 0], type: 'crimp', sizeCm: 10, panelAngleDeg: 0 })
const start = hold('start'), top = hold('top', 210), foot = hold('foot', 30)
const problem: ProblemHold[] = [{ holdId: 'start', role: 'start', hands: 2 }, { holdId: 'top', role: 'top' }, { holdId: 'foot', role: 'foot' }]
const step: BetaStep = { limb: 'LH', to: top, difficulty: 3, dynamic: false, stance: { LH: top, RH: start, LF: foot, RF: foot } }
const check = (style: Parameters<typeof meetsStyle>[0], steps = [step], holds = [start, top, foot], cruxIndex = 0) =>
  meetsStyle(style, problem, { holds }, { steps, cruxIndex }, CLIMBER)

describe('meetsStyle', () => {
  it('always accepts random, including an empty beta', () => {
    expect(check('random')).toBe(true)
    expect(check('random', [], [], -1)).toBe(true)
  })
  it.each(['crimps', 'slopers'] as const)('counts distinct hands including starts and top for %s', style => {
    const type = style === 'crimps' ? 'crimp' : 'sloper'
    const holds: GenHold[] = [start, top, foot].map(h => ({ ...h, type: h === foot ? 'jug' as const : type }))
    expect(check(style, [step], holds)).toBe(true)
    expect(check(style, [step], [holds[0], { ...top, type: 'jug' }, holds[2]])).toBe(false)
    expect(meetsStyle(style, [...problem, problem[0]], { holds: [holds[0], { ...top, type: 'jug' }, holds[2]] }, { steps: [step], cruxIndex: 0 }, CLIMBER)).toBe(false)
  })
  it('requires a dynamic step anywhere in the beta', () => {
    expect(check('dynamic')).toBe(false)
    expect(check('dynamic', [step, { ...step, dynamic: true }])).toBe(true)
  })
  it('requires a big hand pull at the overhanging crux, including the first move', () => {
    const steep = { ...top, panelAngleDeg: 20 }
    const pull = { ...step, to: steep, stance: { ...step.stance, LH: steep } }
    expect(check('power', [pull])).toBe(true)
    const atThreshold = { ...steep, position: [0, 187.5, 0] as const }
    expect(check('power', [{ ...pull, to: atThreshold, stance: { ...pull.stance, LH: atThreshold } }])).toBe(true)
    const below = { ...atThreshold, position: [0, 187.49, 0] as const }
    expect(check('power', [{ ...pull, to: below, stance: { ...pull.stance, LH: below } }])).toBe(false)
    expect(check('power', [{ ...step, limb: 'RF', stance: { ...step.stance, LH: start } }, pull], undefined, 1)).toBe(true)
    expect(check('power')).toBe(false)
    expect(check('power', [{ ...pull, limb: 'LF' }])).toBe(false)
    expect(check('power', [pull, pull], undefined, 1)).toBe(false)
    expect(meetsStyle('power', problem, { holds: [start, top, foot] }, { steps: [pull], cruxIndex: 0 }, { heightCm: 300, apeIndexCm: 0 })).toBe(false)
  })
  it('requires non-dynamic balance on small supporting feet and non-overhanging hands', () => {
    expect(check('technical')).toBe(true)
    expect(check('technical', [{ ...step, dynamic: true }])).toBe(false)
    expect(check('technical', [step], [start, { ...top, panelAngleDeg: 1 }, foot])).toBe(false)
    for (const LF of ['floor', 'hanging', { ...foot, sizeCm: 30 }] as const) {
      expect(check('technical', [{ ...step, stance: { ...step.stance, LF, RF: 'hanging' } }])).toBe(false)
    }
    expect(check('technical', [{ ...step, limb: 'LF', stance: { ...step.stance, LF: { ...foot, sizeCm: 30 } } }])).toBe(true)
    expect(check('technical', [{ ...step, stance: { ...step.stance, RF: 'hanging' } }])).toBe(true)
    expect(check('technical', [], undefined, -1)).toBe(false)
  })
})

it('reports missing panel angles from holds and slots', () => {
  expect(disabledStyles({ holds: [start] })).toEqual({ power: 'no-overhang' })
  expect(disabledStyles({ holds: [{ ...start, panelAngleDeg: 20 }] })).toEqual({ technical: 'no-vertical-or-slab' })
  expect(disabledStyles({ holds: [] })).toEqual({ power: 'no-overhang', technical: 'no-vertical-or-slab' })
  expect(disabledStyles({ holds: [start] }, [{ id: 'slot', position: [0, 0, 0], panelAngleDeg: 1 }])).toEqual({})
  expect(disabledStyles({ holds: [{ ...start, panelAngleDeg: 20 }] }, [{ id: 'slot', position: [0, 0, 0], panelAngleDeg: -10 }])).toEqual({})
})
