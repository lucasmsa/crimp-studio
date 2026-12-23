import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import { add, ease, mix, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { isHand, linksOf, sideOf, soleLength, wallOut, type Spot } from './body'
import { footOn } from './posture'

/** Where a limb ends, its toes for a foot, and which way that foot points */
export interface LimbEnd { end: Vec3; toes: Vec3 }

const DOWN: Vec3 = [0, -1, 0]

export function onSpot(limb: Limb, spot: Spot, root: Vec3, pole: Vec3, climber: Climber): LimbEnd {
  if (limb === 'LH' || limb === 'RH') return { end: spot.point, toes: DOWN }
  const { ankle, toes } = footOn(limb, spot, root, pole, climber)
  return { end: ankle, toes }
}

/** A free hand on its way to a hold: round its shoulder, since the straight line could pass through it */
export function roundShoulder(hand: 'LH' | 'RH', shoulder: Vec3, from: Vec3, to: Vec3, way: number, climber: Climber): Vec3 {
  const share = ease(way), [out, up, off] = MOTION.handRound, arm = linksOf(hand, climber).max
  const round = add(shoulder, [sideOf(hand) * out, up, off], arm)
  return mix(mix(from, round, share), mix(round, to, share), share)
}

/** Part of the way from one place to a spot: off the wall, across, and back in */
export function onTheWay(limb: Limb, from: LimbEnd, fromOut: Vec3, to: LimbEnd, spot: Spot, way: number, climber: Climber): LimbEnd {
  const share = ease(way), out = unit(mix(fromOut, wallOut(spot.angle), share)), bulge = MOTION.limbOutCm * Math.sin(Math.PI * way) ** 2
  if (isHand(limb)) return { end: add(add(mix(from.end, to.end, share), out, bulge), [sideOf(limb), 0, 0], bulge * MOTION.handAside), toes: DOWN }
  const length = soleLength(climber), toes = unit(mix(from.toes, to.toes, share))
  const tip = mix(add(from.end, from.toes, length), add(to.end, to.toes, length), share)
  return { end: add(add(tip, out, bulge), toes, -length), toes }
}
