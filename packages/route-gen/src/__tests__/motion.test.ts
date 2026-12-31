import { describe, expect, it } from 'vitest'
import { solveBeta } from '../beta/solve'
import { isWallSpot, LIMBS, type BetaStep, type Contacts, type Limb } from '../beta/types'
import { MOTION } from '../config/motion'
import { generateSolved } from '../generate'
import { add, distance, dot, sub, unit } from '../geometry'
import { ankleEase } from '../motion/ankle'
import { isHold, isOnWall, linksOf, planeOf, soleLength, spotOf } from '../motion/body'
import { frameAt, type Frame } from '../motion/frameAt'
import { fingertipsAt } from '../motion/hand'
import { planMotion, type Beta } from '../motion/planMotion'
import type { GenHold, GenWall, Vec3 } from '../types'
import { CLIMBER, gridWall } from './fixtures'

const FPS = 60
/** A joint going faster than this in one frame reads as a pop: 8 cm at 60 fps is 4.8 m/s */
const POP_CM = 8

const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
const step = (limb: BetaStep['limb'], to: BetaStep['to'], before: Contacts, dynamic = false): BetaStep =>
  ({ limb, to, difficulty: 1, dynamic, stance: { ...before, [limb]: to } as Contacts })

function solvedOn(wall: GenWall, targetGrade: number, seed: number): Beta {
  const result = generateSolved({ wall, climber: CLIMBER, targetGrade, seed })
  if (!result.ok) throw new Error(result.reason)
  return result.candidates[0]
}

function framesOf(beta: Beta): Frame[] {
  const motion = planMotion(beta, CLIMBER)
  return Array.from({ length: Math.ceil(motion.seconds * FPS) + 1 }, (_, i) => frameAt(motion, i / FPS))
}

const joints = (frame: Frame): Vec3[] => LIMBS.flatMap(limb => [frame.limbs[limb].root, frame.limbs[limb].joint, frame.limbs[limb].end])

/** The toes, or the fingertips that carry a hold of this type */
const tipOf = ({ limbs, toes, hands }: Frame, limb: Limb, type: GenHold['type'] | null = null): Vec3 =>
  limb === 'LF' || limb === 'RF' ? add(limbs[limb].end, toes[limb], soleLength(CLIMBER)) : fingertipsAt(limb, hands[limb], type, limbs[limb].end, CLIMBER)

const jointName = (j: number) => `${LIMBS[Math.floor(j / 3)]} ${['root', 'joint', 'end'][j % 3]}`

/** Everything wrong with any frame of a climb, worst first per kind; empty when it holds up */
function faults(beta: Beta): string[] {
  const frames = framesOf(beta), stances = [beta.start, ...beta.steps.map(s => s.stance)]
  const holds = stances.flatMap(stance => LIMBS.map(limb => stance[limb])).filter(isOnWall)
  const worst = new Map<string, { by: number; at: string }>()
  const note = (kind: string, by: number, limit: number, at: string) => { if (by > limit && by > (worst.get(kind)?.by ?? 0)) worst.set(kind, { by, at }) }
  frames.forEach((frame, i) => {
    const at = `frame ${i}, step ${frame.step} (${beta.steps[frame.step].limb}${beta.steps[frame.step].dynamic ? ', a jump' : ''}), ${LIMBS.map(limb => `${limb} ${frame.limbs[limb].state} ${sub(frame.limbs[limb].end, frame.limbs[limb].root).map(Math.round)}`).join('; ')}`
    for (const limb of LIMBS) {
      const { root, joint, end, state } = frame.limbs[limb], { upper, lower } = linksOf(limb, CLIMBER)
      note(`${limb} upper bone length`, Math.abs(distance(root, joint) - upper), .1, at)
      note(`${limb} lower bone length`, Math.abs(distance(joint, end) - lower), .1, at)
      if (state !== 'on') continue
      const misses = [stances[frame.step][limb], stances[frame.step + 1][limb]].map(contact =>
        isOnWall(contact) ? Math.min(...[false, true].map(shared => distance(spotOf(limb, contact, shared).point, tipOf(frame, limb, isHold(contact) ? contact.type : null)))) : contact === 'floor' ? Math.abs(tipOf(frame, limb)[1]) : Infinity)
      note(`${limb} off its hold`, Math.min(...misses), .01, at)
    }
    /* A panel only bounds the body where its holds are, so each joint is checked against the nearest hold */
    joints(frame).forEach((point, j) => {
      const nearest = holds.reduce((a, b) => distance(a.position, point) <= distance(b.position, point) ? a : b)
      const plane = planeOf(nearest)
      note(`${jointName(j)} inside the wall`, -dot(sub(point, plane.point), plane.normal), 0, at)
    })
    const nearest = holds.reduce((a, b) => distance(a.position, frame.head) <= distance(b.position, frame.head) ? a : b)
    note('head into the wall', MOTION.headOutCm - dot(sub(frame.head, nearest.position), planeOf(nearest).normal), 1, at)
    if (i > 0) note('head pops', distance(frames[i - 1].head, frame.head), POP_CM, at)
    if (i > 0) joints(frames[i - 1]).forEach((was, j) => note(`${jointName(j)} pops`, distance(was, joints(frame)[j]), POP_CM, at))
  })
  return [...worst].map(([kind, { by, at }]) => `${kind}: ${by.toFixed(1)} cm at ${at}`)
}

describe('climber motion', { timeout: 60_000 }, () => {
  const kicked: GenWall = { holds: gridWall({ angleDeg: 0 }).holds.map(h => h.position[1] < 100 ? h
    : { ...h, panelAngleDeg: 25, position: [h.position[0], 100 + (h.position[1] - 100) * Math.cos(25 * Math.PI / 180), (h.position[1] - 100) * Math.sin(25 * Math.PI / 180)] }) }
  const leaning = (angleDeg: number, spacingCm?: number): GenWall => ({ holds: gridWall({ angleDeg, spacingCm }).holds.map(h => {
    const a = angleDeg * Math.PI / 180
    return { ...h, position: [h.position[0], h.position[1] * Math.cos(a), h.position[1] * Math.sin(a)] }
  }) })

  const walls = [['vertical', gridWall(), 3], ['a 30 degree overhang', leaning(30), 4], ['a slab', leaning(-12), 2], ['a kickboard under an overhang', kicked, 4]] as const
  it.each(walls.flatMap(([name, wall, grade]) => [[1, 2, 3], [4, 5, 6]].map(seeds => ({ name, wall, grade, seeds }))))('keeps every frame whole on $name, seeds $seeds', ({ wall, grade, seeds }) => {
    expect(seeds.flatMap(seed => faults(solvedOn(wall, grade, seed)).map(fault => `seed ${seed}: ${fault}`))).toEqual([])
  })

  const withPanel = (wall: GenWall, angleDeg: number): GenWall => {
    const at = (x: number, up: number): Vec3 => [x, up * Math.cos(angleDeg * Math.PI / 180), up * Math.sin(angleDeg * Math.PI / 180)]
    return { ...wall, panels: [{ panelAngleDeg: angleDeg, outline: [at(-100, 0), at(600, 0), at(600, 700), at(-100, 700)] }] }
  }
  it.each([
    ['vertical', withPanel(gridWall(), 0), 3], ['a slab with few holds', withPanel(leaning(-12, 60), -12), 4],
  ] as const)('keeps every frame whole with feet on the bare wall on %s', (_, wall, grade) => {
    const betas = [1, 2, 3, 4].map(seed => solvedOn(wall, grade, seed))

    expect(betas.flatMap(beta => beta.steps).filter(({ to }) => isWallSpot(to)).length).toBeGreaterThan(3)
    expect(betas.flatMap((beta, i) => faults(beta).map(fault => `seed ${i + 1}: ${fault}`))).toEqual([])
  })

  const s1 = hold('s1', -20, 130), s2 = hold('s2', 20, 130)
  const start: Contacts = { LH: s1, RH: s2, LF: hold('f1', -20, 45), RF: hold('f2', 20, 45) }

  it('cuts the feet loose on a jump they cannot follow, and keeps every frame whole', () => {
    const far = step('RH', hold('far', 30, 262), start, true)
    const beta = { start, steps: [far, step('LH', far.to, far.stance)], cruxIndex: 0 }
    const motion = planMotion(beta, CLIMBER), landed = frameAt(motion, motion.moves[1].startsAt)

    expect(landed.limbs.RH.state).toBe('on')
    expect([landed.limbs.LF.state, landed.limbs.RF.state]).toEqual(['free', 'free'])
    expect(faults(beta)).toEqual([])
  })

  it('lets the lower hand go when the jump lands too far from it', () => {
    const far = step('RH', hold('far', 60, 330), start, true)
    const beta = { start, steps: [far, step('LH', far.to, far.stance)], cruxIndex: 0 }
    const motion = planMotion(beta, CLIMBER), landed = frameAt(motion, motion.moves[1].startsAt)

    expect([landed.limbs.RH.state, landed.limbs.LH.state]).toEqual(['on', 'free'])
    expect(faults(beta)).toEqual([])
  })

  it('does not leap on a long jump, wherever it lands', () => {
    const jumps = [[60, 330], [40, 300], [0, 320], [80, 310]].map(([x, y]) => {
      const far = step('RH', hold('far', x, y), start, true)
      return { start, steps: [far, step('LH', far.to, far.stance)], cruxIndex: 0 }
    })

    expect(jumps.flatMap(beta => faults(beta))).toEqual([])
  })

  it('keeps every frame whole on the longest jumps the solver sets', () => {
    const jumps = [[0, 282], [40, 282], [80, 282], [120, 260]].map(([x, y]) => {
      const far = step('RH', hold('far', x, y), start, true)
      return { start, steps: [far, step('LH', far.to, far.stance)], cruxIndex: 0 }
    })

    expect(jumps.flatMap(beta => faults(beta))).toEqual([])
  })

  it('swings from the hands after the feet cut loose, the legs trailing and then passing the hips, and settles', () => {
    const steep = (id: string, x: number, up: number): GenHold => ({ ...hold(id, x, 0), panelAngleDeg: 40, position: [x, 30 + up * Math.cos(40 * Math.PI / 180), up * Math.sin(40 * Math.PI / 180)] })
    const low: Contacts = { LH: steep('a', -15, 150), RH: steep('b', 15, 150), LF: steep('c', -20, 30), RF: steep('d', 20, 30) }
    const beta = { start: low, steps: [step('RH', steep('far', 15, 262), low, true)], cruxIndex: -1 }
    const motion = planMotion(beta, CLIMBER), { land } = motion.moves[0]
    const swing = Array.from({ length: Math.floor((motion.seconds - land) * FPS) }, (_, i) => frameAt(motion, land + i / FPS))
    const hips = swing.map(({ pelvis }) => pelvis.at[2]), feet = swing.map(({ limbs }) => (limbs.LF.end[2] + limbs.RF.end[2]) / 2)
    const furthest = (values: number[]) => values.indexOf(Math.max(...values)), ends = hips[hips.length - 1]

    expect(Math.max(...hips) - ends).toBeGreaterThan(8)
    expect(Math.min(...hips.slice(furthest(hips)))).toBeLessThan(ends)
    expect(hips[0] - feet[0]).toBeGreaterThan(10)
    expect(Math.max(...feet.map((foot, i) => foot - hips[i]))).toBeGreaterThan(10)
  })

  it('keeps the hips moving through foot moves instead of stopping at each', () => {
    const motions = [1, 2, 3].map(seed => planMotion(solvedOn(gridWall(), 3, seed), CLIMBER))
    const speeds = motions.flatMap(motion => motion.moves.slice(1).map(({ startsAt }) => distance(frameAt(motion, startsAt - .05).pelvis.at, frameAt(motion, startsAt + .05).pelvis.at) / .1))
    const stopped = speeds.filter(speed => speed < 3).length

    expect(stopped / speeds.length, speeds.map(Math.round).join(' ')).toBeLessThan(.2)
  })

  it('shifts the body before the hand leaves', () => {
    const beta = { start, steps: [step('RH', hold('n', 45, 185), start)], cruxIndex: -1 }
    const motion = planMotion(beta, CLIMBER)
    const before = frameAt(motion, 0), leaving = frameAt(motion, motion.moves[0].lift)

    expect(leaving.limbs.RH.state).toBe('on')
    expect(distance(before.pelvis.at, leaving.pelvis.at)).toBeGreaterThan(2)
  })

  it('brings the hips under the hands instead of leaving them behind', () => {
    const right = { ...start, LH: hold('r1', 100, 190), RH: hold('r2', 140, 190), LF: hold('g1', 100, 50), RF: hold('g2', 140, 50) }
    const steps: BetaStep[] = []
    let at = start
    for (const limb of ['RH', 'RF', 'LH', 'LF'] as const) { steps.push(step(limb, right[limb], at)); at = steps.at(-1)!.stance }
    const { limbs, pelvis } = frameAt(planMotion({ start, steps, cruxIndex: -1 }, CLIMBER), Infinity)

    expect(Math.abs(pelvis.at[0] - 120)).toBeLessThan(20)
    expect(Math.max(...(['LH', 'RH'] as const).map(hand => distance(limbs[hand].root, limbs[hand].end) / linksOf(hand, CLIMBER).max))).toBeGreaterThan(.8)
  })

  it('plans a saved beta the same as a fresh one, though its holds are no longer the same objects', () => {
    const next = step('RF', start.LF, start), beta = { start, steps: [next, step('RH', hold('n', 45, 185), next.stance)], cruxIndex: -1 }

    expect(planMotion(JSON.parse(JSON.stringify(beta)) as Beta, CLIMBER)).toEqual(planMotion(beta, CLIMBER))
  })

  it('slows down on the crux', () => {
    const steps = [step('RH', hold('n', 45, 185), start)]
    expect(planMotion({ start, steps, cruxIndex: 0 }, CLIMBER).seconds).toBeGreaterThan(planMotion({ start, steps, cruxIndex: -1 }, CLIMBER).seconds)
  })

  describe('what the figure shows beside its joints', () => {
    const a = hold('a', 45, 185), b = hold('b', -5, 215), foot = hold('g', 30, 80)
    const first = step('RH', a, start), second = step('RF', foot, first.stance), third = step('LH', b, second.stance)
    const motion = planMotion({ start, steps: [first, second, third], cruxIndex: -1 }, CLIMBER)
    const at = (move: number, share: number) => frameAt(motion, motion.moves[move].startsAt + motion.moves[move].seconds * share)

    it('names the hold the next hand goes to, until the last one is caught', () => {
      expect(at(0, 0).next?.id).toBe('a')
      expect(frameAt(motion, motion.moves[0].land + .01).next?.id).toBe('b')
      expect(at(1, .5).next?.id).toBe('b')
      expect(frameAt(motion, motion.moves[2].land - .01).next?.id).toBe('b')
      expect(at(2, 1).next).toBeNull()
    })

    it('looks at that hold, turns to the following one smoothly, and ends on the top', () => {
      expect(at(0, .5).gaze).toEqual(a.position)
      expect(at(1, .5).gaze).toEqual(b.position)
      expect(at(2, 1).gaze).toEqual(b.position)
      const turning = Array.from({ length: 101 }, (_, k) => at(0, k / 100).gaze)
      for (let k = 1; k < turning.length; k++) expect(distance(turning[k - 1], turning[k])).toBeLessThan(5)
    })

    it('puts the toes of a standing foot on its hold', () => {
      expect(distance(tipOf(at(1, 1), 'RF'), foot.position)).toBeLessThan(MOTION.sideCm + MOTION.toeOutCm)
    })

    it('never flips a foot between two frames', () => {
      const frames = framesOf(solvedOn(leaning(30), 4, 1))
      for (let i = 1; i < frames.length; i++) for (const limb of ['LF', 'RF'] as const)
        expect(dot(frames[i - 1].toes[limb], frames[i].toes[limb])).toBeGreaterThan(.95)
    })
  })

  it('gets the starting contacts from the solver', () => {
    const wall = { holds: [s1, s2, hold('t', 10, 190)] }
    const result = solveBeta([{ holdId: 's1', role: 'start' }, { holdId: 's2', role: 'start' }, { holdId: 't', role: 'top' }], wall, CLIMBER)
    expect(result.ok && result.start).toEqual({ LH: s1, RH: s2, LF: 'floor', RF: 'floor' })
  })
})

describe('a foot stays on its leg', { timeout: 60_000 }, () => {
  /** A wall that really leans, unlike gridWall's, whose holds lean one by one */
  const wallAt = (angleDeg: number): GenWall => ({ holds: gridWall({ angleDeg }).holds.map(h => {
    const a = angleDeg * Math.PI / 180, up = h.position[1] - 30
    return { ...h, position: [h.position[0], 30 + up * Math.cos(a), up * Math.sin(a)] }
  }) })

  it('is seldom turned further from its shin than an ankle goes', () => {
    const frames = [0, 15, 30].flatMap(angle => [1, 2, 3].flatMap(seed => framesOf(solvedOn(wallAt(angle), 4, seed))))
    const strains = frames.flatMap(frame => (['LF', 'RF'] as const).filter(foot => frame.limbs[foot].state !== 'free').map(foot =>
      Math.acos(Math.min(1, ankleEase(frame.toes[foot], frame.limbs[foot].root, frame.limbs[foot].joint, frame.limbs[foot].end))) * 180 / Math.PI)).sort((a, b) => a - b)
    const at = (share: number) => strains[Math.floor(strains.length * share)]

    expect(at(.9)).toBeLessThan(64)
    expect(at(.99)).toBeLessThan(90)
  })

  it('knows which way every knee and elbow points, along the bend and steady when the limb is straight', () => {
    const frames = framesOf(solvedOn(wallAt(30), 4, 1))

    for (const limb of LIMBS) frames.forEach((frame, i) => {
      const { root, joint, end, bendsTo } = frame.limbs[limb], axis = unit(sub(end, root)), arm = sub(joint, root), bent = add(arm, axis, -dot(arm, axis))
      if (Math.hypot(...bent) > 1) expect(dot(unit(bent), bendsTo)).toBeGreaterThan(.999)
      if (i > 0) expect(dot(bendsTo, frames[i - 1].limbs[limb].bendsTo)).toBeGreaterThan(Math.cos(25 * Math.PI / 180))
    })
  })
})
