import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { add, clamp, distance, dot, ease, mix, sub, turnedRight, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { ankleEase } from './ankle'
import { heightOver, isHand, linksOf, sideOf, type Plane } from './body'
import { onSpot, onTheWay, type LimbEnd } from './limbs'
import { weightOf } from './balance'
import { overlapsOf, type Bones } from './offItself'
import { bend, DOF, poleOf, trunkOf, type Posture } from './posture'
import { angleOf, postureFor, type Shape } from './shape'
import type { Phase } from './timeline'
import type { WeightSense } from './weightSense'

/** Everything the solver knows about one moment before it picks a posture. `facing` is which way the climber stands square to, in radians. `pushCm` is how far the hips are to be over their usual height, and `thrownCm` how high they are in a jump that holds nothing on its way. `swing` is how far the hips are thrown past hanging still, after a jump that cut the feet. `weight` is null while no foot is on: the body flies or hangs. */
export interface Moment { phases: Record<Limb, Phase>; seconds: number; planes: Plane[]; facing: number; pushCm: number; thrownCm: number | null; dangling: boolean; swing: Vec3 | null; weight: WeightSense | null }
export const MOST_RESIDUALS = 128

const W = MOTION.weigh


/** Where a hand is or is heading, before the body is known; null when it is free */
function handAt(phase: Phase, seconds: number): Vec3 | null {
  return phase.kind === 'free' ? null : towardIn(phase, seconds)
}

/** The shortest a limb folds to as it passes its shoulder or hip, part of the way to a hold */
export const openLength = (max: number, way: number) => MOTION.openWhilePassing * max * Math.min(1, 1.7 * Math.sin(Math.PI * way))

export const wayOf = (phase: Phase, seconds: number) => clamp((seconds - phase.startsAt) / (phase.endsAt - phase.startsAt), 0, 1)

/** Roughly where a limb on or on its way to a hold is */
export function towardIn(phase: Exclude<Phase, { kind: 'free' }>, seconds: number): Vec3 {
  if (phase.kind === 'on') return phase.spot.point
  return phase.from ? mix(phase.from.point, phase.to.point, ease(wayOf(phase, seconds))) : phase.to.point
}

/** What a moment asks of the body, worked out once: where the hands are, and the shape real climbers take over such holds */
export interface Prepared extends Moment { hands: Record<'LH' | 'RH', Vec3 | null>; shape: Shape }

export function prepare(moment: Moment, climber: Climber): Prepared {
  const { phases, seconds, facing } = moment
  const hands = { LH: handAt(phases.LH, seconds), RH: handAt(phases.RH, seconds) }
  /* The fit of real climbers is in their own axes */
  const seen = (at: Vec3 | null) => at && turnedRight(at, -facing)
  const toes = (foot: 'LF' | 'RF'): Vec3 | null => {
    const phase = phases[foot]
    return phase.kind === 'free' ? null : seen(towardIn(phase, seconds))
  }
  const inUse = LIMBS.map(limb => phases[limb]).flatMap(phase => phase.kind === 'on' && !phase.spot.floor ? [phase.spot] : phase.kind === 'moving' ? [phase.to] : [])
  const shape = postureFor({ LH: seen(hands.LH), RH: seen(hands.RH) }, { LF: toes('LF'), RF: toes('RF') }, angleOf(inUse), climber)
  return { ...moment, hands, shape: { ...shape, hands: turnedRight(shape.hands, facing) } }
}

/** How far a posture is from a good one at this moment, as misses to be squared and summed. Answers with how many it wrote. */
export function residualsAt(q: Posture, moment: Prepared, climber: Climber, out: Float64Array): number {
  const { phases, seconds, planes, shape, hands, dangling, facing } = moment
  let n = 0
  const put = (miss: number) => { out[n++] = miss }
  const over = (value: number, limit: number, size: number) => put(Math.max(0, value - limit) / size)
  const within = (value: number, [low, high]: readonly [number, number], size: number) => put((Math.max(0, value - high) - Math.max(0, low - value)) / size)

  const spare = hands.LH ?? hands.RH ?? [q[0], q[1] + 100, q[2]] as Vec3
  const trunk = trunkOf(q, { LH: hands.LH ?? spare, RH: hands.RH ?? spare }, climber, facing), { pelvis, chest, roots, right, back } = trunk

  const bones: Record<Limb, Bones | null> = { LH: null, RH: null, LF: null, RF: null }
  let longest = 0, shortest = 0, lowestHand = Infinity
  for (const limb of LIMBS) {
    const phase = phases[limb], { upper, lower, min, max } = linksOf(limb, climber), root = roots[limb]
    if (phase.kind === 'free') continue
    const pole = poleOf(limb, q, trunk, towardIn(phase, seconds))
    let at: LimbEnd, slack = 1
    if (phase.kind === 'on') at = onSpot(limb, phase.spot, root, pole, climber)
    else {
      const to = onSpot(limb, phase.to, root, pole, climber), way = wayOf(phase, seconds)
      at = phase.from ? onTheWay(limb, onSpot(limb, phase.from, root, pole, climber), phase.from, to, phase.to, way, climber) : to
      slack = phase.from ? 1 : Math.max(.05, way ** 3)
    }
    const { end } = at, length = distance(root, end), size = (phase.kind === 'on' ? W.reachCm : W.movingReachCm) / slack
    over(length, max * MOTION.reachMargin, size)
    over(phase.kind === 'moving' ? Math.max(min * 1.05, openLength(max, wayOf(phase, seconds))) : min * 1.05, length, size)
    const stretched = length / (upper + lower)
    if (isHand(limb) && phase.kind === 'on') lowestHand = Math.min(lowestHand, end[1])
    if (isHand(limb)) put(phase.kind === 'on' ? Math.max(0, W.bentArmFrom - stretched) / W.straightArm + Math.max(0, stretched - W.lockedArmFrom) / W.lockedArm : 0)
    else if (phase.kind === 'on') { shortest = Math.min(shortest || stretched, stretched); longest = Math.max(longest, stretched) }
    const joint = bend(root, end, upper, lower, poleOf(limb, q, trunk, end)), along = unit(sub(joint, root)), reach = unit(sub(end, root)), side = sideOf(limb)
    bones[limb] = { root, joint, end }
    over((isHand(limb) ? MOTION.clear.elbow : MOTION.clear.knee) - heightOver(planes, joint), 0, W.wallCm / slack)
    if (isHand(limb)) {
      over(dot(reach, chest.back), .3, W.direction)
      over(-side * dot(reach, chest.right), .75, W.direction)
      put(0); put(0); put(0)
    } else {
      over(dot(along, pelvis.up), .55, W.direction)
      over(dot(along, pelvis.back), .3, W.direction)
      over(-side * dot(along, pelvis.right), .35, W.direction)
      over(side * dot(along, pelvis.right), .85, W.direction)
      over(Math.cos(MOTION.ankle.easy), ankleEase(at.toes, root, joint, end), W.ankle / slack)
    }
  }

  overlapsOf(bones, trunk, cm => over(cm, 0, W.itselfCm))

  if (moment.weight) for (const miss of moment.weight(weightOf(trunk))) put(miss)
  over(pelvis.at[1] + MOTION.hipsUnderHandCm, lowestHand, W.overHandCm)

  /* One leg stands nearly straight while the other bends */
  put(longest ? (longest - W.standingLength) / W.standingLeg : 0)
  put(shortest < longest ? (shortest - W.bentLength) / W.bentLeg : 0)

  over(MOTION.clear.pelvis - heightOver(planes, pelvis.at), 0, W.wallCm)
  over(MOTION.clear.chest - heightOver(planes, mix(roots.LH, roots.RH, .5)), 0, W.wallCm)
  for (const limb of LIMBS) over(MOTION.clear.root - heightOver(planes, roots[limb]), 0, W.wallCm)

  within(q[DOF.lean], MOTION.leanRange, W.limit)
  within(q[DOF.tilt], MOTION.tiltRange, W.limit)
  within(q[DOF.turn], MOTION.turnRange, W.limit)
  within(q[DOF.bend], MOTION.bendRange, W.limit)
  within(q[DOF.side], MOTION.sideRange, W.limit)
  within(q[DOF.twist], MOTION.twistRange, W.limit)
  for (const knee of [DOF.LF, DOF.RF]) { within(q[knee], MOTION.kneeRange, W.limit); put((q[knee] - MOTION.kneeRest) / W.knee) }
  for (const elbow of [DOF.LH, DOF.RH]) { within(q[elbow], MOTION.elbowRange, W.limit); put((q[elbow] - MOTION.elbowRest) / W.elbow) }

  const thrown = moment.thrownCm
  if (thrown !== null) put((pelvis.at[1] - thrown) / W.thrownCm)

  const loose = dangling ? 3 : 1
  put((q[DOF.turn] - shape.turn) / W.turn / loose)
  put((q[DOF.bend] - shape.bend) / W.bend)
  put((q[DOF.side] - shape.side) / W.side)
  put((q[DOF.twist] - shape.twist) / W.twist)
  if (dangling) {
    /* On its hands alone the trunk lines up with the pull */
    const pull = sub(shape.hands, pelvis.at)
    put((q[DOF.lean] - Math.atan2(dot(pull, back), Math.max(20, pull[1]))) / W.lean)
    put((q[DOF.tilt] + Math.atan2(dot(pull, right), Math.max(20, pull[1]))) / W.tilt)
  } else {
    put((q[DOF.lean] - shape.lean) / W.lean)
    put((q[DOF.tilt] - shape.tilt) / W.tilt)
    put((heightOver(planes, pelvis.at) - shape.offWall) / W.offWallCm)
    const middle = add(pelvis.at, sub(mix(roots.LH, roots.RH, .5), pelvis.at), .35)
    put((dot(middle, right) - shape.over) / W.balanceCm)
    put(thrown === null ? (pelvis.at[1] - shape.hipHeight - moment.pushCm) / W.hipHeightCm : 0)
  }
  return n
}

export const freshPosture = (pelvis: Vec3, leanDeg: number): number[] =>
  [...pelvis, leanDeg * Math.PI / 180, 0, 0, 0, 0, 0, MOTION.kneeRest, MOTION.kneeRest, MOTION.elbowRest, MOTION.elbowRest]
