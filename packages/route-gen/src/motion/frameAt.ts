import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { add, clamp, distance, dot, ease, mix, sub, unit } from '../geometry'
import type { GenHold, Vec3 } from '../types'
import { linksOf } from './body'
import { clearingAt, swivelled } from './clearJoints'
import { asideAt } from './limbAside'
import { freeEndAt, keptClear } from './freeLimbs'
import { G } from './gravity'
import { headAt } from './head'
import { looseHand, looseToes, passing } from './looseLimbs'
import { mixGrip, mixHand, type HandPose } from './hand'
import { isHandLimb, onlyEnd, onSpot, onTheWay, roundShoulder, type LimbEnd } from './limbs'
import type { Motion } from './planMotion'
import { bend, byLimb, DOF, FACING, poleOf, trunkOf, type Segment, type Trunk } from './posture'
import { towardIn, wayOf } from './residuals'
import { phaseAt } from './timeline'

/** `bendsTo` is the side the knee or elbow points to, known even when the limb is straight */
export interface FigureLimb { root: Vec3; joint: Vec3; end: Vec3; bendsTo: Vec3; state: 'on' | 'moving' | 'free' }
/** Where every joint of the figure is at one moment, in the wall's cm */
export interface Frame {
  step: number
  pelvis: Segment
  chest: Segment
  limbs: Record<Limb, FigureLimb>
  /** The middle of the head */
  head: Vec3
  /** Ankle to toes, as unit vectors */
  toes: Record<'LF' | 'RF', Vec3>
  /** How each hand lies and grips, from its wrist */
  hands: Record<'LH' | 'RH', HandPose>
  /** The point the climber looks at */
  gaze: Vec3
  /** The hold the next hand goes to; null once the last one is caught */
  next: GenHold | null
}

const SETTLE_PASSES = 60

export function frameAt(motion: Motion, at: number): Frame {
  const { moves, handHolds, seconds } = motion, time = clamp(at, 0, seconds)
  const step = Math.max(0, moves.map(move => move.startsAt <= time).lastIndexOf(true)), move = moves[step]
  const hold = handHolds[step], following = handHolds[step + 1] ?? null
  const caught = clamp((time - move.land) / (move.startsAt + move.seconds - move.land), 0, 1)
  const gaze = mix(hold.position, (following ?? hold).position, ease(caught))
  const { trunk, limbs } = figureAt(motion, time)
  return {
    step, limbs, gaze, pelvis: trunk.pelvis, chest: trunk.chest,
    head: headAt(motion, time, trunk, gaze, [hold, following ?? hold], ease(caught)), toes: { LF: limbs.LF.toes, RF: limbs.RF.toes }, hands: { LH: limbs.LH.hand!, RH: limbs.RH.hand! },
    next: caught > 0 ? following : hold,
  }
}

/** Between two samples the posture follows a curve through its neighbours, so nothing jerks at a sample. Beside a fall the hips go as fast as the fall starts or ends. */
export function postureAt({ postures, falls }: Motion, seconds: number): number[] {
  const at = clamp(seconds / MOTION.sampleSeconds, 0, postures.length - 1), i = Math.min(Math.floor(at), Math.max(0, postures.length - 2)), t = at - i
  const sample = (k: number) => postures[clamp(k, 0, postures.length - 1)]
  const slope = (k: number, j: number) => {
    const before = sample(k)[j] - sample(k - 1)[j], after = sample(k + 1)[j] - sample(k)[j], fallen = j === DOF.y ? G * MOTION.sampleSeconds ** 2 / 2 : 0
    if (j > DOF.z || Boolean(falls[k - 1]) === falls[k]) return (before + after) / 2
    return falls[k] ? after + fallen : before - fallen
  }
  const [b, c] = [sample(i), sample(i + 1)]
  return Array.from({ length: FACING + 1 }, (_, j) => {
    const from = slope(i, j), to = slope(i + 1, j), gone = c[j] - b[j]
    return b[j] + from * t + (3 * gone - 2 * from - to) * t * t + (from + to - 2 * gone) * t ** 3
  })
}

/** Where a hand is going, so the shoulder can rise to it, before the arm is known */
function handOf(motion: Motion, limb: 'LH' | 'RH', seconds: number): Vec3 | null {
  const phase = phaseAt(motion.tracks[limb], seconds)
  if (phase.kind === 'on') return phase.spot.point
  if (phase.kind === 'free') return freeFor(motion, limb, seconds)
  const from = phase.from?.point ?? freeFor(motion, limb, seconds)
  return from && mix(from, phase.to.point, ease(wayOf(phase, seconds)))
}

/** Roughly where a limb is, to tell which way it bends before it is placed */
function towardAt(motion: Motion, limb: Limb, seconds: number): Vec3 {
  const phase = phaseAt(motion.tracks[limb], seconds)
  if (phase.kind === 'on' || (phase.kind === 'moving' && phase.from)) return towardIn(phase, seconds)
  const loose = freeFor(motion, limb, seconds) ?? [0, 0, 0]
  return phase.kind === 'moving' ? mix(loose, phase.to.point, ease(wayOf(phase, seconds))) : loose
}

function freeFor(motion: Motion, limb: Limb, seconds: number): Vec3 | null {
  const begun = motion.free[limb].filter(({ startsAt }) => startsAt <= seconds + 1e-6)
  return begun.length ? freeEndAt(begun[begun.length - 1], seconds) : null
}

/** The body at a moment, nudged the last fraction of a cm so every held limb reaches exactly */
export function bodyAt(motion: Motion, seconds: number): { q: number[]; trunk: Trunk } {
  const { climber, tracks } = motion, q = postureAt(motion, seconds)
  const lh = handOf(motion, 'LH', seconds), rh = handOf(motion, 'RH', seconds), spare: Vec3 = lh ?? rh ?? [q[0], q[1], q[2]]
  const hands = { LH: lh ?? spare, RH: rh ?? spare }
  let trunk = trunkOf(q, hands, climber, q[FACING])
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    let moved = 0
    for (const limb of LIMBS) {
      const phase = phaseAt(tracks[limb], seconds)
      if (phase.kind !== 'on') continue
      const { min, max } = linksOf(limb, climber), root = trunk.roots[limb], { end } = onSpot(limb, phase.spot, root, poleOf(limb, q, trunk, phase.spot.point), climber)
      const length = distance(root, end), pull = length - clamp(length, min, max)
      if (Math.abs(pull) < 1e-6) continue
      const toward = unit(sub(end, root))
      for (const axis of [0, 1, 2]) q[axis] += toward[axis] * pull
      moved += Math.abs(pull)
      trunk = trunkOf(q, hands, climber, q[FACING])
    }
    if (moved < 1e-4) break
  }
  return { q, trunk }
}

/** How far out of reach of its hold a limb is, for the body as it was planned and before it is nudged back */
export function outOfReach(motion: Motion, limb: Limb, seconds: number): number {
  const { climber, tracks } = motion, phase = phaseAt(tracks[limb], seconds), q = postureAt(motion, seconds)
  if (phase.kind !== 'on') return 0
  const spare: Vec3 = [q[0], q[1], q[2]], hands = { LH: handOf(motion, 'LH', seconds) ?? spare, RH: handOf(motion, 'RH', seconds) ?? spare }
  const trunk = trunkOf(q, hands, climber, q[FACING]), root = trunk.roots[limb]
  return distance(root, onSpot(limb, phase.spot, root, poleOf(limb, q, trunk, phase.spot.point), climber).end) - linksOf(limb, climber).max
}

/** The knee or elbow of a limb that ends here, before it is kept out of the wall */
export function rawJoint(motion: Motion, limb: Limb, end: Vec3, seconds: number): Vec3 {
  const { q, trunk } = bodyAt(motion, seconds), { upper, lower } = linksOf(limb, motion.climber)
  return bend(trunk.roots[limb], end, upper, lower, poleOf(limb, q, trunk, end))
}

export const limbsAt = (motion: Motion, seconds: number) => figureAt(motion, seconds).limbs

function figureAt(motion: Motion, seconds: number): { trunk: Trunk; limbs: Record<Limb, FigureLimb & Pick<LimbEnd, 'toes' | 'hand'>> } {
  const { climber, tracks, planes } = motion, { q, trunk } = bodyAt(motion, seconds)
  const limbs = byLimb((limb) => {
    const phase = phaseAt(tracks[limb], seconds), root = trunk.roots[limb], pole = poleOf(limb, q, trunk, towardAt(motion, limb, seconds)), { upper, lower } = linksOf(limb, climber)
    const joined = ({ end: line, toes, hand }: LimbEnd, state: FigureLimb['state']) => {
      const aside = state === 'on' ? null : asideAt(motion.aside[limb], seconds)
      const end = aside && Math.hypot(...aside) > 1e-6 ? keptClear(limb, root, add(line, aside), planes, climber) : line
      const towards = poleOf(limb, q, trunk, end), turn = clearingAt(motion.clearing[limb], seconds), axis = unit(sub(end, root))
      const swivel = (joint: Vec3) => swivelled({ root, joint, end }, turn)
      const bendsTo = unit(sub(swivel(add(root, add(towards, axis, -dot(towards, axis)))), root))
      return { root, end, toes, hand, state, bendsTo, joint: swivel(bend(root, end, upper, lower, towards)) }
    }
    if (phase.kind === 'on') return joined(onSpot(limb, phase.spot, root, pole, climber), 'on')
    const loose = (): LimbEnd => {
      const end = keptClear(limb, root, freeFor(motion, limb, seconds) ?? root, planes, climber)
      const joint = bend(root, end, upper, lower, poleOf(limb, q, trunk, end))
      return isHandLimb(limb) ? { ...onlyEnd(end), hand: looseHand(joint, end, trunk) } : { end, toes: looseToes(root, joint, end, pole), hand: null }
    }
    if (phase.kind === 'free') return joined(blendedOff(motion, limb, seconds, loose(), root, pole), 'free')
    if (!phase.from && isHandLimb(limb)) {
      const way = wayOf(phase, seconds), from = loose(), to = onSpot(limb, phase.to, root, pole, climber)
      const { hand } = onTheWay(limb, from, null, to, phase.to, way, climber)
      return joined({ ...to, hand, end: passing(limb, trunk, roundShoulder(limb, trunk, from.end, to.end, way, climber), way, motion) }, 'moving')
    }
    const from = phase.from ? onSpot(limb, phase.from, root, pole, climber) : loose()
    const between = onTheWay(limb, from, phase.from, onSpot(limb, phase.to, root, pole, climber), phase.to, wayOf(phase, seconds), climber)
    return joined({ ...between, end: passing(limb, trunk, between.end, wayOf(phase, seconds), motion) }, 'moving')
  })
  return { trunk, limbs }
}

/** The toes come off their hold and drop, or the fingers open, over the first moments of being free */
function blendedOff(motion: Motion, limb: Limb, seconds: number, loose: LimbEnd, root: Vec3, pole: Vec3): LimbEnd {
  const track = motion.tracks[limb], i = track.indexOf(phaseAt(track, seconds)), before = track[i - 1]
  if (before?.kind !== 'on') return loose
  const gone = ease((seconds - track[i].startsAt) / MOTION.letGoSeconds), held = onSpot(limb, before.spot, root, pole, motion.climber)
  return { end: loose.end, toes: unit(mix(held.toes, loose.toes, gone)), hand: held.hand && loose.hand && mixHand(held.hand, loose.hand, gone, mixGrip(held.hand.grip, loose.hand.grip, gone)) }
}
