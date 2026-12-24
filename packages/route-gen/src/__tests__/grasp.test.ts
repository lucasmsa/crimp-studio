import { describe, expect, it } from 'vitest'
import type { Contacts } from '../beta/types'
import { LOADED } from '../config/grips'
import { distance, radians } from '../geometry'
import { distanceField } from '../grasp/distanceField'
import { standFoot } from '../grasp/footStand'
import { fingertipsOf, graspHand } from '../grasp/handGrasp'
import type { HoldShape } from '../grasp/holdShape'
import { wallOut, wallUp } from '../motion/body'
import { frameAt } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import type { GenHold, HoldType, Vec3 } from '../types'
import { CLIMBER } from './fixtures'

/** A block on the wall: this wide, tall and deep, centred on its bolt */
function block([wide, tall, deep]: Vec3, at: Vec3 = [0, 0, 0], angleDeg = 0): HoldShape {
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => [(i & 1 ? .5 : -.5) * wide, (i & 2 ? .5 : -.5) * tall, i & 4 ? deep : 0])
  const sides = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]
  return {
    frame: { at, right: [1, 0, 0], up: wallUp(radians(angleDeg)), out: wallOut(radians(angleDeg)) },
    corners: Float32Array.from(corners), triangles: Uint16Array.from(sides.flatMap(([a, b, c, d]) => [a, b, c, a, c, d])),
  }
}
const TIP_RADIUS = .75, TOE_RADIUS = 1.8
const EDGE = block([18, 5, 6]), ARMS = [{ shoulder: [-10, -50, 30] as Vec3, pole: [.6, -.6, .3] as Vec3 }]
const grab = (type: HoldType, hand: 'LH' | 'RH' = 'RH', aside = 0, shape = EDGE) => graspHand(distanceField(shape), { hand, type, arms: ARMS, aside, climber: CLIMBER })

describe('the distance to a hold', () => {
  const { at, normal } = distanceField(block([10, 6, 8]))

  it('is exact beside a side, past an edge and inside', () => {
    expect(at(0, 5, 4)).toBeCloseTo(2, 1)
    expect(at(6, 4, 4)).toBeCloseTo(Math.SQRT2, 1)
    expect(at(0, 0, 7)).toBeCloseTo(-1, 1)
    expect(at(0, 0, 60)).toBeGreaterThan(45)
  })

  it('counts the wall behind the hold as solid', () => {
    expect(at(40, 0, 1.5)).toBeCloseTo(1.5, 5)
    expect(at(40, 0, -1)).toBeLessThan(0)
  })

  it('points straight out of the nearest side', () => {
    expect(normal([0, 3.2, 4])[1]).toBeGreaterThan(.98)
  })

  it('still knows inside from outside when the mesh misses a triangle', () => {
    const whole = block([10, 6, 8]), torn = distanceField({ ...whole, triangles: whole.triangles.slice(3) })
    expect(torn.at(1, -1, 3)).toBeLessThan(0)
    expect(torn.at(1, -1, 10)).toBeGreaterThan(0)
  })
})

describe('a hand on a real shape', () => {
  it.each(['jug', 'crimp', 'sloper', 'pinch', 'volume'] as const)('lays the fingertips that carry a %s on it, none inside', (type) => {
    const field = distanceField(EDGE), tips = fingertipsOf('RH', grab(type), CLIMBER)
    tips.forEach(tip => expect(field.at(...tip)).toBeGreaterThan(TIP_RADIUS - .5))
    for (const finger of LOADED[type] ?? [0, 1, 2, 3]) expect(field.at(...tips[finger])).toBeLessThan(TIP_RADIUS + .5)
  })

  it('goes over the top of an edge, not under it', () => {
    expect(grab('crimp').tips[1]).toBeGreaterThan(2)
  })

  it('does not turn to an undercling when the shoulder is above the hold', () => {
    const above = graspHand(distanceField(EDGE), { hand: 'RH', type: 'jug', arms: [{ shoulder: [-10, 45, 35], pole: [.6, -.6, .3] }], aside: 0, climber: CLIMBER })
    expect(above.tips[1]).toBeGreaterThan(2)
  })

  it('leaves the other half of a shared hold free', () => {
    const [left, right] = (['LH', 'RH'] as const).map(hand => fingertipsOf(hand, grab('jug', hand, 4.6, block([24, 5, 6])), CLIMBER).map(([x]) => x))
    expect(Math.max(...left)).toBeLessThan(Math.min(...right))
  })
})

describe('a foot on a real shape', () => {
  it('stands the ball of its toes on the top of an edge', () => {
    const field = distanceField(EDGE), ball = standFoot(field, { worldUp: [0, 1, 0], across: 0, climber: CLIMBER })
    expect(field.at(...ball)).toBeCloseTo(TOE_RADIUS, 0)
    expect(ball[1]).toBeGreaterThan(2.5 + TOE_RADIUS - .3)
  })
})

describe('a climb on real shapes', () => {
  const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
  const start: Contacts = { LH: hold('a', -20, 130), RH: hold('b', 20, 130), LF: hold('c', -20, 45), RF: hold('d', 20, 45) }
  const to = hold('e', 30, 175), stance = { ...start, RH: to }, beta = { start, steps: [{ limb: 'RH' as const, to, dynamic: false, difficulty: 1, stance }], cruxIndex: -1 }
  const shapes = Object.fromEntries([...Object.values(start), to].map(each => { const { id, position } = each as GenHold; return [id, block([18, 5, 6], position)] }))
  const motion = planMotion(beta, CLIMBER, shapes), { startsAt, lift, land } = motion.moves[0]

  it('keeps a hand still on its hold while the body moves', () => {
    const wrists = [startsAt, lift, land, motion.seconds].map(seconds => frameAt(motion, seconds).limbs.LH.end)
    wrists.forEach(wrist => expect(distance(wrist, wrists[0])).toBeLessThan(1e-9))
  })

  it('takes the moving hand off one shape and onto the next without a jump', () => {
    for (let now = lift; now < land; now += 1 / 60) expect(distance(frameAt(motion, now).limbs.RH.end, frameAt(motion, now + 1 / 60).limbs.RH.end)).toBeLessThan(8)
    expect(frameAt(motion, land).hands.RH.grip).toEqual(motion.tracks.RH.flatMap(phase => phase.kind === 'on' && phase.startsAt > 0 ? [phase.spot.grasp?.pose.grip] : [])[0])
  })

  it('holds a hold whose shape is not known at its usual distance', () => {
    expect(planMotion(beta, CLIMBER, {})).toEqual(planMotion(beta, CLIMBER))
  })
})
