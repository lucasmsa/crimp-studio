import { MOTION } from '../config/motion'
import { RELAXED } from '../config/grips'
import type { Limb } from '../beta/types'
import { add, clamp, distance, mix, sub, unit } from '../geometry'
import type { Vec3 } from '../types'
import { heightOver, isHand, linksOf, nearestPlane, sideOf } from './body'
import { facing, type HandPose } from './hand'
import { offBody } from './limbs'
import type { Motion } from './planMotion'
import type { Trunk } from './posture'
import { openLength } from './residuals'

/** A relaxed hand: on from the forearm, its back turned out */
export const looseHand = (elbow: Vec3, wrist: Vec3, { chest }: Trunk): HandPose => facing(sub(wrist, elbow), chest.back, RELAXED)

/** A relaxed foot: on from the shin, half dropped, in the plane the knee bends in */
export function looseToes(root: Vec3, knee: Vec3, ankle: Vec3, pole: Vec3): Vec3 {
  const shin = unit(sub(ankle, knee)), front = unit(add(pole, sub(knee, mix(root, ankle, .5)), .02))
  return unit(add(shin, front, MOTION.looseFoot))
}

/** Clear of the body, then of the wall, within the limb's length */
export function passing(limb: Limb, trunk: Trunk, end: Vec3, way: number, motion: Motion): Vec3 {
  const root = trunk.roots[limb], open = keptOpen(limb, trunk, end, way, motion), clear = nearestPlane(motion.planes, open).normal
  return keptWithin(limb, root, add(open, clear, Math.max(0, MOTION.handOutCm - heightOver(motion.planes, open))), motion)
}

/** A limb passing its own shoulder or hip goes round it rather than folding flat and out again */
function keptOpen(limb: Limb, { roots, right, back }: Trunk, end: Vec3, way: number, { climber }: Motion): Vec3 {
  const root = roots[limb], short = openLength(linksOf(limb, climber).max, way) - distance(root, end)
  if (short <= 0) return end
  const [out, up, off] = isHand(limb) ? MOTION.handPasses : MOTION.footPasses
  return add(root, unit(add(sub(end, root), offBody(right, back, sideOf(limb) * out, up, off), short)), distance(root, end) + short)
}

function keptWithin(limb: Limb, root: Vec3, end: Vec3, { climber }: Motion): Vec3 {
  const { min, max } = linksOf(limb, climber)
  return add(root, unit(sub(end, root)), clamp(distance(root, end), min, max))
}
