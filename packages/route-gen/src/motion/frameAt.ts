import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { add, clamp, distance, ease, mix, sub, unit } from '../geometry'
import type { GenHold, Vec3 } from '../types'
import { heightOver, isHand, linksOf, nearestPlane, sideOf, wallOut } from './body'
import { freeEndAt, keptClear } from './freeLimbs'
import { headAt } from './head'
import { onSpot, onTheWay, roundShoulder, type LimbEnd } from './limbs'
import type { Motion } from './planMotion'
import { bend, byLimb, DOFS, poleOf, trunkOf, type Segment, type Trunk } from './posture'
import { towardIn, wayOf } from './residuals'
import { phaseAt } from './timeline'

export interface FigureLimb { root: Vec3; joint: Vec3; end: Vec3; state: 'on' | 'moving' | 'free' }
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
    head: headAt(motion, time, trunk, gaze), toes: { LF: limbs.LF.toes, RF: limbs.RF.toes },
    next: caught > 0 ? following : hold,
  }
}

/** Between two samples the posture follows a curve through its neighbours, so nothing jerks at a sample */
function postureAt({ postures }: Motion, seconds: number): number[] {
  const at = clamp(seconds / MOTION.sampleSeconds, 0, postures.length - 1), i = Math.min(Math.floor(at), Math.max(0, postures.length - 2)), t = at - i
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map(k => postures[clamp(k, 0, postures.length - 1)])
  return Array.from({ length: DOFS }, (_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))
}

/** Where a hand is going, so the shoulder can rise to it, before the arm is known */
function handOf(motion: Motion, limb: 'LH' | 'RH', seconds: number): Vec3 | null {
  const phase = phaseAt(motion.tracks[limb], seconds)
  if (phase.kind === 'on') return phase.spot.point
  if (phase.kind === 'free') return freeFor(motion, limb, seconds)
  const from = phase.from?.point ?? freeFor(motion, limb, seconds)
  return from && onTheWay(limb, plain(from), wallOut(phase.from?.angle ?? phase.to.angle), plain(phase.to.point), phase.to, wayOf(phase, seconds), motion.climber).end
}

/** Roughly where a limb is, to tell which way it bends before it is placed */
function towardAt(motion: Motion, limb: Limb, seconds: number): Vec3 {
  const phase = phaseAt(motion.tracks[limb], seconds)
  if (phase.kind === 'on' || (phase.kind === 'moving' && phase.from)) return towardIn(phase, seconds)
  const loose = freeFor(motion, limb, seconds) ?? [0, 0, 0]
  return phase.kind === 'moving' ? mix(loose, phase.to.point, ease(wayOf(phase, seconds))) : loose
}

const plain = (end: Vec3): LimbEnd => ({ end, toes: [0, -1, 0] })

function freeFor(motion: Motion, limb: Limb, seconds: number): Vec3 | null {
  const begun = motion.free[limb].filter(({ startsAt }) => startsAt <= seconds + 1e-6)
  return begun.length ? freeEndAt(begun[begun.length - 1], seconds) : null
}

/** The body at a moment, nudged the last fraction of a cm so every held limb reaches exactly */
export function bodyAt(motion: Motion, seconds: number): { q: number[]; trunk: Trunk } {
  const { climber, tracks } = motion, q = postureAt(motion, seconds)
  const lh = handOf(motion, 'LH', seconds), rh = handOf(motion, 'RH', seconds), spare: Vec3 = lh ?? rh ?? [q[0], q[1], q[2]]
  const hands = { LH: lh ?? spare, RH: rh ?? spare }
  let trunk = trunkOf(q, hands, climber)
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
      trunk = trunkOf(q, hands, climber)
    }
    if (moved < 1e-4) break
  }
  return { q, trunk }
}

export const limbsAt = (motion: Motion, seconds: number) => figureAt(motion, seconds).limbs

function figureAt(motion: Motion, seconds: number): { trunk: Trunk; limbs: Record<Limb, FigureLimb & { toes: Vec3 }> } {
  const { climber, tracks, planes } = motion, { q, trunk } = bodyAt(motion, seconds)
  const limbs = byLimb((limb) => {
    const phase = phaseAt(tracks[limb], seconds), root = trunk.roots[limb], pole = poleOf(limb, q, trunk, towardAt(motion, limb, seconds)), { upper, lower } = linksOf(limb, climber)
    const joined = ({ end, toes }: LimbEnd, state: FigureLimb['state']) => {
      const bends = poleOf(limb, q, trunk, end), joint = bend(root, end, upper, lower, bends)
      return { root, end, toes, state, joint: state === 'on' ? joint : bend(root, end, upper, lower, offTheWall(motion, limb, root, end, joint, bends)) }
    }
    if (phase.kind === 'on') return joined(onSpot(limb, phase.spot, root, pole, climber), 'on')
    const loose = (): LimbEnd => {
      const end = keptClear(limb, root, freeFor(motion, limb, seconds) ?? root, planes, climber)
      return { end, toes: looseToes(root, bend(root, end, upper, lower, poleOf(limb, q, trunk, end)), end, pole) }
    }
    if (phase.kind === 'free') return joined(blendedOff(motion, limb, seconds, loose(), root, pole), 'free')
    if (!phase.from && (limb === 'LH' || limb === 'RH')) {
      const way = wayOf(phase, seconds)
      return joined(plain(passing(limb, root, roundShoulder(limb, root, loose().end, phase.to.point, way, climber), way, motion)), 'moving')
    }
    const from = phase.from ? onSpot(limb, phase.from, root, pole, climber) : loose()
    const between = onTheWay(limb, from, wallOut(phase.from?.angle ?? phase.to.angle), onSpot(limb, phase.to, root, pole, climber), phase.to, wayOf(phase, seconds), climber)
    return joined({ ...between, end: passing(limb, root, between.end, wayOf(phase, seconds), motion) }, 'moving')
  })
  return { trunk, limbs }
}

/** The toes come off their hold and drop over the first moments of being free */
function blendedOff(motion: Motion, limb: Limb, seconds: number, loose: LimbEnd, root: Vec3, pole: Vec3): LimbEnd {
  const track = motion.tracks[limb], i = track.indexOf(phaseAt(track, seconds)), before = track[i - 1]
  if (before?.kind !== 'on') return loose
  const gone = ease((seconds - track[i].startsAt) / MOTION.toesDropSeconds)
  return { end: loose.end, toes: unit(mix(onSpot(limb, before.spot, root, pole, motion.climber).toes, loose.toes, gone)) }
}

/** A relaxed foot: on from the shin, half dropped, in the plane the knee bends in */
function looseToes(root: Vec3, knee: Vec3, ankle: Vec3, pole: Vec3): Vec3 {
  const shin = unit(sub(ankle, knee)), front = unit(add(pole, sub(knee, mix(root, ankle, .5)), .02))
  return unit(add(shin, front, MOTION.looseFoot))
}

/** Clear of the body, then of the wall, within the limb's length */
function passing(limb: Limb, root: Vec3, end: Vec3, way: number, motion: Motion): Vec3 {
  const open = keptOpen(limb, root, end, way, motion), clear = nearestPlane(motion.planes, open).normal
  return keptWithin(limb, root, add(open, clear, Math.max(0, MOTION.handOutCm - heightOver(motion.planes, open))), motion)
}

/** A limb passing its own shoulder or hip goes round it rather than folding flat and out again */
function keptOpen(limb: Limb, root: Vec3, end: Vec3, way: number, { climber }: Motion): Vec3 {
  const short = MOTION.openWhilePassing * linksOf(limb, climber).max * Math.min(1, 1.7 * Math.sin(Math.PI * way)) - distance(root, end)
  if (short <= 0) return end
  const [out, up, off] = isHand(limb) ? MOTION.handPasses : MOTION.footPasses
  return add(root, unit(add(sub(end, root), [sideOf(limb) * out, up, off], short)), distance(root, end) + short)
}

/** The bend direction of a limb nothing holds, turned until its knee or elbow is out of the wall */
function offTheWall({ planes, climber }: Motion, limb: Limb, root: Vec3, end: Vec3, joint: Vec3, pole: Vec3): Vec3 {
  const { upper, lower } = linksOf(limb, climber)
  let turned = pole, at = joint
  for (let pass = 0; pass < 12; pass++) {
    const inside = (isHand(limb) ? MOTION.freeElbowOutCm : MOTION.freeKneeOutCm) - heightOver(planes, at)
    if (inside <= 0) return turned
    const out = nearestPlane(planes, at).normal, bent = Math.max(4, distance(at, mix(root, end, .5)))
    turned = unit(add(turned, out, inside / bent))
    at = bend(root, end, upper, lower, turned)
  }
  return turned
}

function keptWithin(limb: Limb, root: Vec3, end: Vec3, { climber }: Motion): Vec3 {
  const { min, max } = linksOf(limb, climber)
  return add(root, unit(sub(end, root)), clamp(distance(root, end), min, max))
}
