import { describe, expect, it } from 'vitest'
import { stepDifficulty } from '../beta/difficulty'
import { fitPose } from '../beta/skeleton'
import { solveBeta } from '../beta/solve'
import { isWallSpot, type Contacts, type WallSpot } from '../beta/types'
import { wallSpots } from '../beta/wallSpots'
import { BETA } from '../config/beta'
import { TYPE_DIFFICULTY } from '../config/grading'
import { add, distance, sub } from '../geometry'
import { createRng } from '../rng'
import { soleLength } from '../motion/body'
import { frameAt } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import { meetsStyle } from '../styleCheck'
import type { GenHold, GenPanel, GenWall, HoldType, ProblemHold, Vec3 } from '../types'
import { CLIMBER } from './fixtures'

const radians = (degrees: number) => degrees * Math.PI / 180
/** A point this far up a flat wall that leans by `angleDeg` from the floor */
const upWall = (x: number, up: number, angleDeg: number): Vec3 => [x, up * Math.cos(radians(angleDeg)), up * Math.sin(radians(angleDeg))]
const panelAt = (angleDeg: number, [left, right] = [-200, 200], [low, high] = [0, 400]): GenPanel =>
  ({ panelAngleDeg: angleDeg, outline: [[left, low], [right, low], [right, high], [left, high]].map(([x, up]) => upWall(x, up, angleDeg)) })
const holdAt = (id: string, x: number, up: number, angleDeg = 0, type: HoldType = 'jug'): GenHold => ({ id, type, sizeCm: 10, position: upWall(x, up, angleDeg), panelAngleDeg: angleDeg })

/** Hands go up a ladder with no footholds at all */
function ladder(angleDeg: number, panels?: GenPanel[]): { wall: GenWall; problem: ProblemHold[] } {
  const holds = [holdAt('s', 0, 130, angleDeg), holdAt('a', 25, 175, angleDeg), holdAt('b', -25, 220, angleDeg), holdAt('t', 10, 265, angleDeg)]
  return {
    wall: { holds, ...(panels ? { panels } : {}) },
    problem: [{ holdId: 's', role: 'start', hands: 2 }, { holdId: 'a', role: 'hand' }, { holdId: 'b', role: 'hand' }, { holdId: 't', role: 'top' }],
  }
}
function solved({ wall, problem }: ReturnType<typeof ladder>) {
  const result = solveBeta(problem, wall, CLIMBER)
  if (!result.ok) throw new Error(result.reason)
  return result
}
const spotsIn = (stances: Contacts[]) => stances.flatMap(({ LF, RF }) => [LF, RF]).filter(isWallSpot)
const stancesOf = (beta: ReturnType<typeof solved>) => [beta.start, ...beta.steps.map(step => step.stance)]

describe('feet on bare wall (ADR-029, amended 2026-12-29)', { timeout: 60_000 }, () => {
  it.each([['vertical', 0], ['slab', -15]])('presses a foot on the wall on %s', (_, angleDeg) => {
    expect(spotsIn(stancesOf(solved(ladder(angleDeg, [panelAt(angleDeg)])))).length).toBeGreaterThan(0)
  })
  it('leaves fewer feet on nothing than the same wall without its panels', () => {
    const onNothing = (beta: ReturnType<typeof solved>) => stancesOf(beta).filter(({ LF, RF }) => LF === 'hanging' || RF === 'hanging').length / beta.steps.length

    expect(onNothing(solved(ladder(0, [panelAt(0)])))).toBeLessThan(onNothing(solved(ladder(0))))
  })
  it('never presses on an overhang, or on a wall whose panels are not known', () => {
    expect(spotsIn(stancesOf(solved(ladder(10, [panelAt(10)]))))).toEqual([])
    expect(spotsIn(stancesOf(solved(ladder(0))))).toEqual([])
  })
  it('keeps a spot until that foot moves, and never puts both feet on one', () => {
    const beta = solved(ladder(0, [panelAt(0)])), stances = stancesOf(beta)

    beta.steps.forEach((step, i) => {
      for (const foot of ['LF', 'RF'] as const) if (step.limb !== foot) expect(step.stance[foot]).toEqual(stances[i][foot])
    })
    for (const { LF, RF } of stances) if (isWallSpot(LF) && isWallSpot(RF)) expect(LF.id).not.toBe(RF.id)
  })
  const nameOf = (contact: Contacts['LF']) => typeof contact === 'string' ? contact : contact.id
  /** Every stance of a beta has a body in it: a still one, or on the way of the jump that ends there */
  function bodiless(wall: GenWall, problem: ProblemHold[]) {
    const beta = solveBeta(problem, wall, CLIMBER)
    if (!beta.ok) return []
    const before = [beta.start, ...beta.steps.map(step => step.stance)]
    return beta.steps.flatMap(({ limb, to, dynamic, stance }, i) => {
      const others = (['LH', 'RH', 'LF', 'RF'] as const).filter(at => at !== limb)
      const oneLimbMoved = others.every(at => stance[at] === before[i][at]) && stance[limb] === to && before[i][limb] !== to
      const body = dynamic ? fitPose(stance, CLIMBER, CLIMBER.heightCm * BETA.jumpReachPerHeight, limb) : fitPose(stance, CLIMBER)
      return body && oneLimbMoved ? [] : [`step ${i}: ${limb}${dynamic ? ' jumps' : ''} ${body ? 'goes nowhere' : 'has no body'}, ${nameOf(before[i][limb])} to ${nameOf(to)}`]
    })
  }
  it('moves one limb at a time through stances a body can hold, jumps and walls of random holds included', () => {
    const rng = createRng(1), broken: string[] = []
    let jumps = 0, presses = 0
    for (let i = 0; i < 150; i++) {
      const angleDeg = -rng.int(20), at = (id: string, x: number, up: number) => holdAt(id, x, up, angleDeg)
      const holds = [at('s', 0, 100 + rng.int(60)), at('a', rng.int(160) - 80, 150 + rng.int(120)), at('b', rng.int(160) - 80, 200 + rng.int(120)), at('t', rng.int(120) - 60, 270 + rng.int(110)), at('f', rng.int(120) - 60, 30 + rng.int(150))]
      const wall = { holds, panels: [panelAt(angleDeg)] }
      const problem: ProblemHold[] = [{ holdId: 's', role: 'start', hands: 2 }, { holdId: 'a', role: 'hand' }, { holdId: 'b', role: 'hand' }, { holdId: 't', role: 'top' }, { holdId: 'f', role: 'foot' }]
      broken.push(...bodiless(wall, problem).map(at => `wall ${i}, ${at}`))
      const beta = solveBeta(problem, wall, CLIMBER)
      if (beta.ok) { jumps += beta.steps.filter(step => step.dynamic).length; presses += beta.steps.filter(step => isWallSpot(step.to)).length }
    }

    expect(broken).toEqual([])
    expect(jumps).toBeGreaterThan(5)
    expect(presses).toBeGreaterThan(50)
  })
})

describe('where a foot may press', () => {
  const hips: Vec3 = [3, 140, 20]
  const spotOn = (panels: GenPanel[], holds: GenHold[] = [], pelvis = hips) => wallSpots({ holds, panels }, new Set(), CLIMBER)('LF', { pelvis, turnDeg: 0 }, 'hanging')[0] ?? null

  it('is on the grid, on the panel, below the hip within a bent leg', () => {
    const spot = spotOn([panelAt(-15)], [], [3, 140, -20])!

    expect(spot.position[0] % BETA.wallSpot.gridCm).toBeCloseTo(0)
    expect(spot.position[1] % BETA.wallSpot.gridCm).toBeCloseTo(0)
    expect(spot.position[2]).toBeCloseTo(-spot.position[1] * Math.tan(radians(15)))
    expect(spot.panelAngleDeg).toBe(-15)
    expect(spot.position[1]).toBeLessThan(140)
    expect(Math.abs(spot.position[0] - hips[0])).toBeLessThanOrEqual(BETA.wallSpot.gridCm)
  })
  it('stays inside the edges of the panel', () => {
    expect(spotOn([panelAt(0, [60, 200])])).toBeNull()
    expect(spotOn([panelAt(0, [-200, 200], [110, 400])])).toBeNull()
  })
  it('stays off every hold on the wall, further from a volume than from a crimp', () => {
    const { position } = spotOn([panelAt(0)])!
    const gapFrom = (type: HoldType) => { const spot = spotOn([panelAt(0)], [{ ...holdAt('h', 0, 0, 0, type), position }]); return spot ? distance(spot.position, position) : Infinity }

    expect(gapFrom('crimp')).toBeGreaterThan(4)
    expect(gapFrom('volume')).toBeGreaterThan(30)
  })
  it('passes over a new hold that is only offered, not in the problem', () => {
    const free = spotOn([panelAt(0)])!, offered: GenHold = { ...holdAt('new', 0, 0), position: free.position, slotId: 'slot' }

    expect(spotOn([panelAt(0)], [offered])).toEqual(free)
    expect(wallSpots({ holds: [offered], panels: [panelAt(0)] }, new Set(['new']), CLIMBER)('LF', { pelvis: hips, turnDeg: 0 }, 'hanging')[0]).not.toEqual(free)
  })
  it('takes the panel in front where two overlap, and none when that one overhangs', () => {
    const behind = panelAt(0), inFront = { ...panelAt(0), outline: panelAt(0).outline.map(([x, y]): Vec3 => [x, y, 15]) }

    expect(spotOn([behind, inFront])!.position[2]).toBeCloseTo(15)
    expect(spotOn([behind, { ...inFront, panelAngleDeg: 20 }])).toBeNull()
  })
  it('does not put a foot where the other one is, or across it', () => {
    const find = wallSpots({ holds: [], panels: [panelAt(0)] }, new Set(), CLIMBER), left = find('LF', { pelvis: hips, turnDeg: 0 }, 'hanging')[0]

    const right = find('RF', { pelvis: [left.position[0], 140, 20], turnDeg: 0 }, left)
    expect(right.length).toBeGreaterThan(0)
    for (const { id, position } of right) {
      expect(id).not.toBe(left.id)
      expect(position[0]).toBeGreaterThanOrEqual(left.position[0])
    }
  })
})

describe('what a foot on bare wall is worth', () => {
  const spotAt = (angleDeg: number): WallSpot => ({ kind: 'wall', id: 'wall:0:60', position: upWall(-10, 60, angleDeg), panelAngleDeg: angleDeg })
  const difficultyOn = (LF: Contacts['LF'], angleDeg = 0) => {
    const stance: Contacts = { LH: holdAt('l', -15, 150, angleDeg), RH: holdAt('r', 15, 150, angleDeg), LF, RF: 'hanging' }
    return stepDifficulty(stance, fitPose({ ...stance, LF: spotAt(angleDeg) }, CLIMBER)!, 'LH', false, CLIMBER)
  }
  const worstFoothold = (angleDeg: number): GenHold => ({ ...holdAt('f', -10, 60, angleDeg, (Object.keys(TYPE_DIFFICULTY) as HoldType[]).reduce((a, b) => TYPE_DIFFICULTY[a] > TYPE_DIFFICULTY[b] ? a : b)), sizeCm: 1 })

  it.each([0, -10, -30, -60])('beats a foot on nothing and loses to the worst foothold, at %s degrees', (angleDeg) => {
    expect(difficultyOn(spotAt(angleDeg), angleDeg)).toBeLessThan(difficultyOn('hanging', angleDeg))
    expect(difficultyOn(spotAt(angleDeg), angleDeg)).toBeGreaterThan(difficultyOn(worstFoothold(angleDeg), angleDeg))
  })
  it('carries more the further the wall leans back', () => {
    const helps = (angleDeg: number) => difficultyOn('hanging', angleDeg) - difficultyOn(spotAt(angleDeg), angleDeg)

    expect(helps(-15)).toBeGreaterThan(helps(0))
  })
  it('counts as a small foothold for Technical', () => {
    const start = holdAt('s', 0, 130), top = holdAt('t', 0, 210)
    const stance: Contacts = { LH: top, RH: start, LF: spotAt(0), RF: 'hanging' }
    const problem: ProblemHold[] = [{ holdId: 's', role: 'start', hands: 2 }, { holdId: 't', role: 'top' }]

    expect(meetsStyle('technical', problem, { holds: [start, top] }, { steps: [{ limb: 'LH', to: top, difficulty: 3, dynamic: false, stance }], cruxIndex: 0 }, CLIMBER)).toBe(true)
  })
})

it('draws the toes on the wall where the foot presses', { timeout: 60_000 }, () => {
  const beta = solved(ladder(0, [panelAt(0)])), motion = planMotion(beta, CLIMBER)
  const pressed = beta.steps.flatMap(({ limb, to }, i) => isWallSpot(to) && (limb === 'LF' || limb === 'RF') ? [{ limb, to, at: motion.moves[i].land }] : [])

  expect(pressed.length).toBeGreaterThan(0)
  for (const { limb, to, at } of pressed) {
    const { limbs, toes } = frameAt(motion, at), toe = add(limbs[limb].end, toes[limb], soleLength(CLIMBER))
    const [x, y, z] = sub(toe, to.position)
    expect(Math.hypot(x, y)).toBeLessThan(.5)
    expect(z).toBeGreaterThan(0)
    expect(z).toBeLessThan(3)
  }
})
