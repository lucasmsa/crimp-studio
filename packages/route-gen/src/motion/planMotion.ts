import { MOTION } from '../config/motion'
import { LIMBS, type BetaStep, type Contacts, type Limb } from '../beta/types'
import { add, distance, dot, sub } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'
import { ankleHeight, gripPoint, isHand, isHold, planeOf, rootsOf, settle, sideOf, stretch, type Body, type Ends, type Plane } from './body'
import { bendsFor } from './bends'
import { figureAt } from './frameAt'
import { hipPath, type Rest } from './hipPath'
import { endsOf, planesOf, plannedBody, type Motion, type Move, type RestLimb, type RestPose } from './move'

export interface Beta { start: Contacts; steps: BetaStep[]; cruxIndex: number }

const TOLERANCE_CM = .05
const PACE_SAMPLES = 120
/** Stands in until bendsFor picks them, once every shoulder, hip and end is known */
const NO_POLES: RestPose['poles'] = { LH: [0, 0, 1], RH: [0, 0, 1], LF: [0, 0, 1], RF: [0, 0, 1] }

/** Turns a solved beta into one continuous climb, to be read with frameAt */
export function planMotion({ start, steps, cruxIndex }: Beta, climber: Climber): Motion {
  const stances = [start, ...steps.map(step => step.stance)]
  const rests = hipPath(stances, [null, ...steps.map(step => step.limb)], climber)
  const poses: RestPose[] = []
  rests.forEach((rest, i) => poses.push(poseAt(stances[i], rest, poses[i - 1] ?? null, climber)))
  const rough = steps.map((step, i) => moveBetween(poses[i], poses[i + 1], step, climber))
  const poles = bendsFor(rough, climber)
  let seconds = 0
  const moves = rough.map((move, i) => {
    const bent = { ...move, from: { ...move.from, poles: poles[i] }, to: { ...move.to, poles: poles[i + 1] } }
    const timed = { ...bent, startsAt: seconds, seconds: secondsFor(bent, steps[i], i === cruxIndex, climber) }
    seconds += timed.seconds
    return timed
  })
  return { moves, handHolds: handHoldsFrom(steps), seconds, climber }
}

function handHoldsFrom(steps: BetaStep[]): GenHold[] {
  const holds: GenHold[] = []
  let next = steps[steps.length - 1].stance.LH
  for (let i = steps.length - 1; i >= 0; i--) {
    const { limb, to } = steps[i]
    if (isHand(limb) && isHold(to)) next = to
    holds.unshift(next)
  }
  return holds
}

/** Fixes where each limb is, then settles the body onto them. A foot on the floor stays on its spot while the leg reaches it. */
function poseAt(stance: Contacts, { body: planned, released }: Rest, before: RestPose | null, climber: Climber): RestPose {
  const held = LIMBS.filter(limb => !released.includes(limb) && stance[limb] !== 'hanging')
  const planes = held.map(limb => stance[limb]).filter(isHold).map(planeOf)
  const onHolds: Ends = {}
  for (const limb of held) { const at = stance[limb]; if (isHold(at)) onHolds[limb] = gripPoint(limb, at, climber) }
  const onFloor = held.filter(limb => stance[limb] === 'floor')
  const floorEnds = (body: Body, stay: boolean): Ends => Object.fromEntries(onFloor.map((limb) => {
    const was = before?.limbs[limb], root = rootsOf(body, climber)[limb]
    const stays = stay && was?.held && !was.plane
    return [limb, stays ? was.end : [root[0] + sideOf(limb) * MOTION.sideCm, ankleHeight(climber), root[2]]]
  }))
  let ends: Ends = { ...onHolds, ...floorEnds(planned, true) }
  let body = settle(planned, ends, planes, climber)
  const strained = () => onFloor.length > 0 && held.some(limb => stretch(limb, body, ends[limb]!, climber) > TOLERANCE_CM)
  for (let rise = 0; strained() && rise <= MOTION.tiptoeCm; rise += 2) {
    const raised = Object.entries(floorEnds(planned, false)).map(([limb, end]) => [limb, add(end, [0, rise, 0])])
    ends = { ...onHolds, ...Object.fromEntries(raised) }
    body = settle(planned, ends, planes, climber)
  }
  const roots = rootsOf(body, climber)
  const limbs = Object.fromEntries(LIMBS.map((limb): [Limb, RestLimb] => {
    const end = ends[limb], at = stance[limb]
    if (end) return [limb, { held: true, end, plane: isHold(at) ? planeOf(at) : null }]
    const otherFootOn = Boolean(ends[limb === 'LF' ? 'RF' : 'LF'])
    return [limb, { held: false, offset: freeOffset(limb, roots[limb], otherFootOn, planes, climber) }]
  })) as Record<Limb, RestLimb>
  return { body, limbs, poles: NO_POLES }
}

/** A free foot flags out to the side when the other one is on, and hangs when neither is */
function freeOffset(limb: Limb, root: Vec3, otherFootOn: boolean, planes: Plane[], climber: Climber): Vec3 {
  const h = climber.heightCm, side = sideOf(limb)
  const offset = isHand(limb) ? MOTION.freeHand : otherFootOn ? MOTION.flag : MOTION.hang
  let end = add(root, [side * h * offset[0], h * offset[1], h * offset[2]])
  for (const { point, normal } of planes) end = add(end, normal, Math.max(0, MOTION.ankleOutCm - dot(sub(end, point), normal)))
  return sub([end[0], Math.max(end[1], ankleHeight(climber)), end[2]], root)
}

function moveBetween(from: RestPose, to: RestPose, step: BetaStep, climber: Climber): Move {
  const planted = LIMBS.filter((limb) => {
    const a = from.limbs[limb], b = to.limbs[limb]
    return a.held && b.held && a.end.every((value, axis) => value === b.end[axis])
  })
  const [lift, land] = step.dynamic ? [MOTION.jumpLift, MOTION.jumpLand] : [MOTION.lift, MOTION.land]
  const move = { startsAt: 0, seconds: 1, from, to, planted, lift, land, sinkCm: step.dynamic ? MOTION.jumpSinkCm : 0 }
  const slack = (share: number, pose: RestPose): Vec3 => {
    const body = plannedBody(move, share), planes = planesOf(from, planted)
    return sub(settle(body, endsOf(pose, LIMBS), planes, climber).pelvis, settle(body, endsOf(from, planted), planes, climber).pelvis)
  }
  return { ...move, leaveShift: slack(lift, from), arriveShift: slack(land, to) }
}

/** The usual time for such a step, longer on the crux, and longer again when a joint would otherwise snap across */
function secondsFor(move: Move, step: BetaStep, isCrux: boolean, climber: Climber): number {
  const { seconds, fastestCmPerSecond } = MOTION
  const usual = step.dynamic ? seconds.jump : isHand(step.limb) ? seconds.hand : seconds.foot
  const limit = step.dynamic ? fastestCmPerSecond.jump : fastestCmPerSecond.reach
  return Math.max(usual * (isCrux ? MOTION.cruxSlowdown : 1), fastest(move, climber) / limit)
}

/** The top speed of any joint, in cm per second, if the move took one second */
function fastest(move: Move, climber: Climber): number {
  let top = 0, before = figureAt(move, 0, climber)
  for (let k = 1; k <= PACE_SAMPLES; k++) {
    const now = figureAt(move, k / PACE_SAMPLES, climber)
    for (const limb of LIMBS) for (const part of ['root', 'joint', 'end'] as const)
      top = Math.max(top, distance(before.limbs[limb][part], now.limbs[limb][part]) * PACE_SAMPLES)
    before = now
  }
  return top
}

