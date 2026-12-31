import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import { add, clamp, distance, dot, ease, mix, sub, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { ankleHeight, heightOver, isHand, linksOf, nearestPlane, sideOf, type Plane } from './body'
import { offBody } from './limbs'
import type { Trunk } from './posture'

/** The path of a limb while nothing holds it, sampled every `step` seconds from when it lets go */
export interface FreePath { startsAt: number; step: number; ends: Vec3[] }

const STEP = .02

/**
 * A free limb trails the body like a weight on a spring: legs hanging under a
 * swinging body swing late and settle, a leg held out for balance follows tightly.
 * It starts still, as it was on its hold.
 */
export function freePath(limb: Limb, starts: Vec3 | null, from: number, to: number, trunkAt: (seconds: number) => Trunk, jointAt: (end: Vec3, seconds: number) => Vec3, otherFootOn: (seconds: number) => boolean, planes: Plane[], climber: Climber): FreePath {
  const dt = STEP, ends: Vec3[] = []
  let at = starts ?? restOf(limb, trunkAt(from), otherFootOn(from), climber).end, speed: Vec3 = [0, 0, 0], before = trunkAt(from).roots[limb]
  for (let seconds = from; ; seconds += dt) {
    ends.push(at)
    if (seconds >= to) return { startsAt: from, step: dt, ends }
    const trunk = trunkAt(seconds + dt), root = trunk.roots[limb], { end, rate, damping } = restOf(limb, trunk, otherFootOn(seconds), climber)
    const carried = add([0, 0, 0], sub(root, before), 1 / dt)
    const push = add(add([0, 0, 0], sub(end, at), rate ** 2), sub(speed, carried), -2 * damping * rate)
    speed = add(speed, push, dt)
    const free = add(at, speed, dt), opened = isHand(limb) ? MOTION.freeHandOpen * ease((seconds + dt - from) / MOTION.freeHandOpensIn) : 0
    let held = keptClear(limb, root, free, planes, climber, opened)
    /* Its knee or elbow stays out of the wall too: the whole limb drifts off it */
    let room = MOTION.freeOutCmPerSecond * dt
    for (let pass = 0; pass < 3 && room > 0; pass++) {
      const joint = jointAt(held, seconds + dt), short = (isHand(limb) ? MOTION.freeElbowOutCm : MOTION.freeKneeOutCm) - heightOver(planes, joint)
      if (short <= 0) break
      held = keptClear(limb, root, add(held, nearestPlane(planes, joint).normal, Math.min(short, room)), planes, climber, opened)
      room -= short
    }
    /* What it runs into only stops it: the speed into that goes, and none is gained */
    if (distance(held, free) > 1e-9) { const off = unit(sub(held, free)); speed = add(speed, off, Math.max(0, dot(sub(carried, speed), off))) }
    at = held
    before = root
  }
}

function restOf(limb: Limb, { roots, pelvis, right, back }: Trunk, otherFootOn: boolean, climber: Climber): { end: Vec3; rate: number; damping: number } {
  const kind = isHand(limb) ? 'freeHand' : otherFootOn ? 'flag' : 'hang', [out, up, off] = MOTION[kind], h = climber.heightCm
  const { rate, damping } = MOTION.follow[kind], quicker = limb === 'RF' && kind === 'hang' ? 1 + MOTION.legsApart : 1
  /* Hips are stiff enough to carry a hanging leg part of the way with the trunk */
  const line = kind === 'hang' ? unit(mix([0, 1, 0], pelvis.up, MOTION.legsFollowTrunk)) : [0, 1, 0] as Vec3
  return { end: add(add(roots[limb], line, h * up), offBody(right, back, sideOf(limb) * h * out, 0, h * off)), rate: rate * quicker, damping }
}

/** Within the limb's length, off the floor and off the wall, and no more folded than `opened`, a share of its length */
export function keptClear(limb: Limb, root: Vec3, end: Vec3, planes: Plane[], climber: Climber, opened = 0): Vec3 {
  const { min, max } = linksOf(limb, climber)
  let at = end
  for (let pass = 0; pass < 4; pass++) {
    if (!isHand(limb)) at = [at[0], Math.max(at[1], ankleHeight(climber)), at[2]]
    at = add(at, nearestPlane(planes, at).normal, Math.max(0, MOTION.freeOutCm - heightOver(planes, at)))
    at = add(root, unit(sub(at, root)), clamp(distance(root, at), Math.max(min, opened * max), max * MOTION.reachMargin))
  }
  return at
}

export function freeEndAt({ startsAt, step, ends }: FreePath, seconds: number): Vec3 {
  const at = clamp((seconds - startsAt) / step, 0, ends.length - 1), i = Math.min(Math.floor(at), ends.length - 2)
  return ends.length < 2 ? ends[0] : mix(ends[i], ends[i + 1], at - i)
}
