import { describe, expect, it, vi } from 'vitest'
import { solveBeta } from '../beta/solve'
import { createRng } from '../rng'
import { MinHeap } from '../beta/heap'
import { avoidanceOf, stepCost, stepDifficulty } from '../beta/difficulty'
import { BETA } from '../config/beta'
import { SEGMENTS } from '../config/skeleton'
import { distance } from '../geometry'
import * as skeleton from '../beta/skeleton'
import { CRUX_TEMPERATURE } from '../config/grading'
import type { GenHold, GenWall, ProblemHold } from '../types'
import { CLIMBER } from './fixtures'

const { performance, console } = globalThis as unknown as { performance: { now(): number }; console: { info(message: string): void } }

function fixture(points: [string, number, number, ProblemHold['role']][]) {
  const wall: GenWall = { holds: points.map(([id, x, y]) => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })) }
  const problem: ProblemHold[] = points.map(([holdId, , , role]) => ({ holdId, role, ...(role === 'start' ? { hands: 2 as const } : {}) }))
  return { wall, problem }
}
const ladder = fixture([
  ['s', -25, 110, 'start'], ['a', 25, 165, 'hand'], ['b', -25, 220, 'hand'], ['t', 25, 275, 'top'],
  ['f1', -20, 45, 'foot'], ['f2', 20, 100, 'foot'], ['f3', -20, 155, 'foot'],
])
/** Wider than the climber's 175 cm span, so the hands have to meet in the middle */
const traverse = fixture([['s', 0, 140, 'start'], ['a', 92, 150, 'hand'], ['t', 185, 140, 'top'], ['f1', 40, 45, 'foot'], ['f2', 135, 45, 'foot']])
const match = fixture([['s', 0, 110, 'start'], ['t', 25, 175, 'top']])
const highFoot = fixture([['s', 0, 160, 'start'], ['t', 0, 270, 'top'], ['high', 15, 100, 'foot']])
const skipped = fixture([['s', 0, 110, 'start'], ['unused', 600, 180, 'hand'], ['t', 25, 175, 'top']])
const unreachable = fixture([['s', 0, 110, 'start'], ['t', 0, 600, 'top']])
function run(name: string, input: typeof ladder, maxExpansions?: number) {
  const start = performance.now()
  const result = solveBeta(input.problem, input.wall, CLIMBER, { maxExpansions })
  console.info(`${name}: ${result.expansions} expansions, ${(performance.now() - start).toFixed(1)} ms`)
  if (result.ok) console.info(result.steps.map(step => `${step.limb}:${typeof step.to === 'string' ? step.to : step.to.id}(${step.difficulty.toFixed(2)}${step.dynamic ? ' jump' : ''})`).join(' '))
  return result
}
function solved(result: ReturnType<typeof solveBeta>) {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.reason)
  return result
}
describe('beta solver', { timeout: 30_000 }, () => {
  it('fits no pose twice when two solves share a pose cache', () => {
    const fit = vi.spyOn(skeleton, 'fitPose')
    const poses = new Map()
    const first = solveBeta(ladder.problem, ladder.wall, CLIMBER, { poses })
    expect(fit).toHaveBeenCalled()
    fit.mockClear()

    expect(solveBeta(ladder.problem, ladder.wall, CLIMBER, { poses })).toEqual(first)
    expect(fit).not.toHaveBeenCalled()
    fit.mockRestore()
  })
  it('alternates upward on a ladder and ends matched on top', () => {
    const result = solved(run('ladder', ladder))
    const hands = result.steps.filter(step => step.limb.endsWith('H'))
    expect(hands.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < hands.length; i++) {
      expect(hands[i].limb).not.toBe(hands[i - 1].limb)
      expect((hands[i].to as GenHold).position[1]).toBeGreaterThanOrEqual((hands[i - 1].to as GenHold).position[1])
    }
    expect(hands.at(-1)!.stance.LH.id).toBe('t')
    expect(hands.at(-1)!.stance.RH.id).toBe('t')
    expect(result.steps.some(step => step.limb.endsWith('F'))).toBe(true)
    const max = Math.max(...hands.map(step => step.difficulty))
    const weights = hands.map(step => Math.exp((step.difficulty - max) / CRUX_TEMPERATURE))
    expect(result.grade).toBeCloseTo(hands.reduce((sum, step, i) => sum + step.difficulty * weights[i], 0) / weights.reduce((a, b) => a + b))
    expect(result.steps[result.cruxIndex].difficulty).toBe(Math.max(...result.steps.map(step => step.difficulty)))
  })
  it('traverses sideways through the intermediate hold', () => {
    const result = solved(run('traverse', traverse))
    expect(result.handOrder).toEqual(['s', 's', 'a', 'a', 't', 't'])
  })
  it('matches both hands on one top hold', () => {
    const result = solved(run('match', match))
    expect(result.steps.at(-1)!.stance.LH.id).toBe('t')
    expect(result.steps.at(-1)!.stance.RH.id).toBe('t')
  })
  it('uses the high foot for a big static move; removing it requires a jump or fails', () => {
    const result = solved(run('high foot', highFoot))
    expect(result.steps.some(step => step.limb.endsWith('F') && typeof step.to !== 'string' && step.to.id === 'high')).toBe(true)
    expect(result.steps.some(step => step.dynamic)).toBe(false)
    const without = run('without high foot', { ...highFoot, problem: highFoot.problem.filter(hold => hold.role !== 'foot') })
    expect(!without.ok || without.steps.some(step => step.dynamic)).toBe(true)
  })
  it('reports a skipped hold', () => {
    expect(solved(run('skipped', skipped)).skippedHoldIds).toContain('unused')
  })
  it('fails an unreachable top', () => {
    expect(run('unreachable', unreachable)).toMatchObject({ ok: false, reason: 'unreachable' })
  })
  it('reports exhaustion of a tiny expansion budget', () => {
    expect(run('tiny budget', ladder, 1)).toEqual({ ok: false, reason: 'budget', expansions: 1 })
  })
  it('is identical across runs without mutating inputs', () => {
    const before = JSON.parse(JSON.stringify(ladder))
    expect(run('repeat 1', ladder)).toEqual(run('repeat 2', ladder))
    expect(ladder).toEqual(before)
  })
  it('grades a physically tilted copy harder than the vertical wall', () => {
    const angle = 30 * Math.PI / 180
    const steep = { ...match, wall: { holds: match.wall.holds.map(hold => ({ ...hold, panelAngleDeg: 30, position: [hold.position[0], hold.position[1] * Math.cos(angle), hold.position[1] * Math.sin(angle)] as const })) } }
    expect(solved(run('overhang', steep)).grade).toBeGreaterThan(solved(run('vertical', match)).grade)
  })
  it('changes one limb per step and keeps feet off occupied hand holds', () => {
    const result = solved(run('contact invariants', ladder))
    for (const [i, step] of result.steps.entries()) {
      for (const foot of [step.stance.LF, step.stance.RF]) {
        if (typeof foot !== 'string') expect([step.stance.LH.id, step.stance.RH.id]).not.toContain(foot.id)
      }
      if (i) {
        const previous = result.steps[i - 1].stance
        expect((['LH', 'RH', 'LF', 'RF'] as const).filter(limb => JSON.stringify(previous[limb]) !== JSON.stringify(step.stance[limb]))).toEqual([step.limb])
      }
    }
  })
})
describe('jointed pose fitting', () => {
  it('fits bent limbs and keeps the body on the positive z side', () => {
    const hold = match.wall.holds[0]
    const pose = skeleton.fitPose({ LH: hold, RH: hold, LF: 'floor', RF: 'floor' }, CLIMBER)
    expect(pose).not.toBeNull()
    expect(pose!.pelvis[2]).toBeGreaterThan(0)
    expect(pose!.shoulders.LH[2]).toBeGreaterThan(0)
    expect(pose!.centreOfMass.every(Number.isFinite)).toBe(true)
  })
  it('spans about as far as the climber is tall', () => {
    const apart = (cm: number) => skeleton.fitPose({ LH: { ...match.wall.holds[0], position: [0, 140, 0] }, RH: { ...match.wall.holds[0], position: [cm, 140, 0] }, LF: 'floor', RF: 'floor' }, CLIMBER)

    expect(apart(CLIMBER.heightCm * .95)).not.toBeNull()
    expect(apart(CLIMBER.heightCm * 1.03)).toBeNull()
  })
  it('rejects hands beyond two arms and shoulder span', () => {
    expect(skeleton.fitPose({ LH: unreachable.wall.holds[0], RH: unreachable.wall.holds[1], LF: 'hanging', RF: 'hanging' }, CLIMBER)).toBeNull()
  })
})


describe('search mechanics', () => {
  it('uses a convex difficulty cost', () => {
    expect(stepCost(6)).toBeGreaterThan(3 * stepCost(2))
    expect(stepCost(0)).toBe(BETA.baseCost)
  })
  it('pops priorities in order with stable ties after interleaved insertion', () => {
    const heap = new MinHeap<{ priority: number; sequence: number }>()
    const entries = [5, 1, 3, 1, 9, 2, 4].map((priority, sequence) => ({ priority, sequence }))
    entries.forEach(entry => heap.push(entry))
    expect(heap.pop()).toEqual(entries[1])
    heap.push({ priority: 0, sequence: 7 })
    const out = []
    while (heap.size) out.push(heap.pop())
    expect(out).toEqual([{ priority: 0, sequence: 7 }, ...entries.filter(entry => entry !== entries[1]).sort((a, b) => a.priority - b.priority || a.sequence - b.sequence)])
  })
  it('returns a bounded jump only when the static destination cannot fit', () => {
    const jump = fixture([['s', 0, 160, 'start'], ['t', 0, 310, 'top'], ['f', 15, 130, 'foot']])
    const result = solved(run('jump', jump))
    const jumps = result.steps.filter(step => step.dynamic)
    expect(jumps.length).toBeGreaterThan(0)
    for (const step of jumps) {
      expect(skeleton.fitPose(step.stance, CLIMBER)).toBeNull()
      expect(skeleton.fitPose(step.stance, CLIMBER, CLIMBER.heightCm * BETA.jumpReachPerHeight, step.limb)).not.toBeNull()
    }
  })
  it('fits a genuinely bent knee rather than requiring straight limbs', () => {
    const hold = match.wall.holds[0]
    const pose = skeleton.fitPose({ LH: hold, RH: hold, LF: 'floor', RF: 'floor' }, CLIMBER)!
    const ankle = [pose.hips.LF[0], CLIMBER.heightCm * SEGMENTS.footHeight, pose.hips.LF[2]] as const
    expect(distance(pose.hips.LF, ankle)).toBeLessThan(CLIMBER.heightCm * (SEGMENTS.thigh + SEGMENTS.shank))
  })
  it('rejects missing hold references and invalid start assignments', () => {
    expect(solveBeta([{ holdId: 'missing', role: 'top' }], match.wall, CLIMBER)).toMatchObject({ ok: false, reason: 'unreachable' })
    expect(solveBeta(match.problem.map(hold => ({ ...hold, hands: 1 })), match.wall, CLIMBER)).toMatchObject({ ok: false, reason: 'unreachable' })
  })
})


it('keeps torso joints outside a tilted panel and rejects non-finite geometry', () => {
  const angle = Math.PI / 6
  const hold: GenHold = { ...match.wall.holds[0], panelAngleDeg: 30, position: [0, 110 * Math.cos(angle), 110 * Math.sin(angle)] }
  const contacts = { LH: hold, RH: hold, LF: 'floor' as const, RF: 'floor' as const }
  const pose = skeleton.fitPose(contacts, CLIMBER)!
  expect(pose).not.toBeNull()
  for (const root of [pose.pelvis, ...Object.values(pose.shoulders), ...Object.values(pose.hips)]) {
    expect((root[2] - hold.position[2]) * Math.cos(angle) - (root[1] - hold.position[1]) * Math.sin(angle)).toBeGreaterThanOrEqual(BETA.clearanceCm)
  }
  expect(skeleton.fitPose({ ...contacts, LH: { ...hold, position: [0, Infinity, 0] } }, CLIMBER)).toBeNull()
})


it('keeps the stationary hand as support when matching with hanging feet', () => {
  const hold = match.wall.holds[1]
  const stance = { LH: hold, RH: hold, LF: 'hanging' as const, RF: 'hanging' as const }
  const pose = skeleton.fitPose(stance, CLIMBER)!
  expect(pose).not.toBeNull()
  expect(Number.isFinite(stepDifficulty(stance, pose, 'LH', false, CLIMBER))).toBe(true)
})

describe('ADR-029 limb rules', () => {
  const walls = [100, 120, 130, 145].flatMap(y => [250, 265, 285, 325].map(top =>
    fixture([['s', 0, 160, 'start'], ['a', 20, y, 'hand'], ['t', 0, top, 'top']])))
  const rng = createRng(1)
  for (let i = 0; i < 60; i++) walls.push(fixture([['s', 0, 150, 'start'], ['a', rng.int(160) - 80, 90 + rng.int(200), 'hand'],
    ['b', rng.int(160) - 80, 90 + rng.int(200), 'hand'], ['t', rng.int(120) - 60, 230 + rng.int(110), 'top']]))
  const results = walls.flatMap(input => {
    const result = solveBeta(input.problem, input.wall, CLIMBER)
    return result.ok ? [{ input, result }] : []
  })

  it('puts a foot on a hand hold only below both hands', () => {
    for (const { result } of results) for (const step of result.steps) {
      for (const foot of [step.stance.LF, step.stance.RF]) {
        if (typeof foot !== 'string') expect(foot.position[1]).toBeLessThan(Math.min(step.stance.LH.position[1], step.stance.RH.position[1]))
      }
    }
  })
  it('only jumps with a hand', () => {
    for (const { result } of results) for (const step of result.steps) if (step.dynamic) expect(step.limb).toMatch(/H$/)
  })
  it('reports a hand hold no hand takes as skipped, even when a foot uses it', () => {
    const stepped = results.filter(({ result }) => !result.handOrder.includes('a'))
    expect(stepped.some(({ result }) => result.steps.some(step => typeof step.to !== 'string' && step.to.id === 'a'))).toBe(true)
    for (const { result } of stepped) expect(result.skippedHoldIds).toContain('a')
  })
})

describe('awkward positions (ADR-029, amended 2026-12-29)', () => {
  const at = (id: string, x: number, y: number, type: GenHold['type'] = 'jug', sizeCm = 10): GenHold => ({ id, type, sizeCm, position: [x, y, 0], panelAngleDeg: 0 })
  const difficultyOf = (stance: Parameters<typeof stepDifficulty>[0]) => stepDifficulty(stance, skeleton.fitPose(stance, CLIMBER)!, 'LH', false, CLIMBER)
  const hands = (type: GenHold['type'], sizeCm = 10) => [at('a', 0, 150, type, sizeCm), at('b', 0, 150, type, sizeCm)] as const
  const feet = { LF: at('l', -15, 60), RF: at('r', 15, 60) }
  /** What putting both hands on one hold adds, against two holds alike in the same place */
  const matchAdds = (type: GenHold['type'], sizeCm = 10) => {
    const [a, b] = hands(type, sizeCm)
    return difficultyOf({ LH: a, RH: a, ...feet }) - difficultyOf({ LH: a, RH: b, ...feet })
  }

  it('makes a match harder the smaller the hold, and free on a jug', () => {
    expect(matchAdds('jug')).toBe(0)
    expect(matchAdds('crimp')).toBeGreaterThan(0)
    expect(matchAdds('crimp', 7)).toBeGreaterThan(matchAdds('crimp'))
  })
  it('makes two feet on one small hold harder, and free on a jug', () => {
    const [a, b] = hands('jug')
    const shareAdds = (type: GenHold['type']) => {
      const one = at('f', 0, 60, type), twin = at('g', 0, 60, type)
      return difficultyOf({ LH: a, RH: b, LF: one, RF: one }) - difficultyOf({ LH: a, RH: b, LF: one, RF: twin })
    }

    expect(shareAdds('jug')).toBe(0)
    expect(shareAdds('crimp')).toBeGreaterThan(0)
  })
  it('makes crossed feet harder', () => {
    const [a, b] = hands('jug')
    const uncrossed = { LH: a, RH: b, ...feet }, pose = skeleton.fitPose(uncrossed, CLIMBER)!
    const inThatPose = (stance: typeof uncrossed) => stepDifficulty(stance, pose, 'LH', false, CLIMBER)

    expect(inThatPose({ ...uncrossed, LF: feet.RF, RF: feet.LF })).toBeGreaterThan(inThatPose(uncrossed))
  })
  it('avoids a match or a shared foothold even on a jug, without grading it harder', () => {
    const [a, b] = hands('jug')

    expect(avoidanceOf({ LH: a, RH: b, ...feet }, { turnDeg: 0 })).toBe(0)
    expect(avoidanceOf({ LH: a, RH: a, ...feet }, { turnDeg: 0 })).toBeGreaterThan(0)
    expect(avoidanceOf({ LH: a, RH: b, LF: feet.LF, RF: feet.LF }, { turnDeg: 0 })).toBeGreaterThan(0)
  })
  it('avoids crossed hands without grading them harder', () => {
    const stance = { LH: at('l', -20, 150), RH: at('r', 20, 150), ...feet }, crossed = { ...stance, LH: stance.RH, RH: stance.LH }

    expect(avoidanceOf(stance, { turnDeg: 0 })).toBe(0)
    expect(avoidanceOf(crossed, { turnDeg: 0 })).toBeGreaterThan(0)
  })
  it('stands on two footholds instead of putting both feet on one', () => {
    const { steps } = solved(run('ladder feet', ladder))

    const shared = steps.filter(({ stance: { LF, RF } }) => typeof LF !== 'string' && typeof RF !== 'string' && LF.id === RF.id)
    expect(shared).toEqual([])
  })
})
