import { MOTION } from '../config/motion'
import { RELAXED } from '../config/grips'
import type { Limb } from '../beta/types'
import { add, ease, mix, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { linksOf, sideOf, soleLength, wallOut, wallRight, type Spot } from './body'
import { fingertipsAt, gripOn, gripOnTheWay, handOn, mixHand, wristFor, type Hand, type HandPose } from './hand'
import { footOn, type Trunk } from './posture'

/** Where a limb's bones end, at the wrist or the ankle, and how the hand or foot past it lies */
export interface LimbEnd { end: Vec3; toes: Vec3; hand: HandPose | null }

export const isHandLimb = (limb: Limb): limb is Hand => limb === 'LH' || limb === 'RH'
export const onlyEnd = (end: Vec3): LimbEnd => ({ end, toes: [0, -1, 0], hand: null })

export function onSpot(limb: Limb, spot: Spot, root: Vec3, pole: Vec3, climber: Climber): LimbEnd {
  if (isHandLimb(limb)) {
    if (spot.grasp) return { end: spot.grasp.wrist, toes: [0, -1, 0], hand: spot.grasp.pose }
    const hand = handOn(spot, root, gripOn(spot.type))
    return { end: wristFor(limb, hand, spot.type, spot.point, climber), toes: [0, -1, 0], hand }
  }
  const { ankle, toes } = footOn(limb, spot, root, pole, climber)
  return { end: ankle, toes, hand: null }
}

/** A free hand on its way to a hold: round its shoulder, since the straight line could pass through it */
export function roundShoulder(hand: Hand, { roots, right, back }: Trunk, from: Vec3, to: Vec3, way: number, climber: Climber): Vec3 {
  const share = ease(way), [out, up, off] = MOTION.handRound, arm = linksOf(hand, climber).max
  const round = add(roots[hand], offBody(right, back, sideOf(hand) * out, up, off), arm)
  return mix(mix(from, round, share), mix(round, to, share), share)
}

/** So far to the climber's right, up and away from what they face */
export const offBody = (right: Vec3, back: Vec3, x: number, up: number, off: number): Vec3 => add(add([0, up, 0], right, x), back, off)

/** Up and out of the hold it leaves over the first half, and down onto the next from there over the second, so fingers do not cut through a lip */
function overHolds(start: Spot | null, spot: Spot, way: number): Vec3 {
  const clear = way < .5 ? start?.clear : spot.clear, near = Math.min(way, 1 - way)
  /* Off the hold before going across: fully clear by a fifth of the way, and back to the straight line by the middle */
  return clear ? add([0, 0, 0], clear, ease(near / .2) * (1 - ease((near - .2) / .3))) : [0, 0, 0]
}

/** Part of the way from one place to a spot: off the wall, across, and back in, fingers or toes leading */
export function onTheWay(limb: Limb, from: LimbEnd, start: Spot | null, to: LimbEnd, spot: Spot, way: number, climber: Climber): LimbEnd {
  const share = ease(way), out = unit(mix(wallOut((start ?? spot).angle, (start ?? spot).turn), wallOut(spot.angle, spot.turn), share)), bulge = MOTION.limbOutCm * Math.sin(Math.PI * way) ** 2, over = overHolds(start, spot, way)
  if (isHandLimb(limb)) {
    if (!to.hand) return to
    const hand = mixHand(from.hand ?? to.hand, to.hand, share, gripOnTheWay(from.hand?.grip ?? RELAXED, to.hand.grip, way))
    const left = start ? start.point : fingertipsAt(limb, from.hand ?? to.hand, null, from.end, climber)
    const tips = add(add(add(mix(left, spot.point, share), over), out, bulge), wallRight(spot.turn), sideOf(limb) * bulge * MOTION.handAside)
    /* The loaded fingers can differ between the two holds, so the wrist blends from one to the other */
    const wrist = mix(wristFor(limb, hand, start?.type ?? null, tips, climber), wristFor(limb, hand, spot.type, tips, climber), share)
    return { end: wrist, toes: [0, -1, 0], hand }
  }
  const length = soleLength(climber), toes = unit(mix(from.toes, to.toes, share))
  const tip = mix(add(from.end, from.toes, length), add(to.end, to.toes, length), share)
  return { end: add(add(add(tip, over), out, bulge), toes, -length), toes, hand: null }
}
