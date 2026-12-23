import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { add, distance, dot, mix, sub, unit } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'
import { ankleHeight, bend, isHand, linksOf, rootsOf, settle, sideOf, type Body, type Plane } from './body'
import { headAt } from './head'
import { toesAt, type Foot } from './toes'
import { endsOf, planesOf, plannedBody, type Motion, type Move, type RestLimb, type RestPose } from './move'

export interface FigureLimb { root: Vec3; joint: Vec3; end: Vec3; state: 'on' | 'moving' | 'free' }
type Reach = Omit<FigureLimb, 'joint'>
/** Where every joint of the figure is at one moment, in the wall's cm */
interface Joints { body: Body; limbs: Record<Limb, FigureLimb> }
export interface Frame extends Joints {
  step: number
  /** The middle of the head */
  head: Vec3
  /** Ankle to toes, as unit vectors */
  toes: Record<Foot, Vec3>
  /** The point the climber looks at */
  gaze: Vec3
  /** The hold the next hand goes to; null once the last one is caught */
  next: GenHold | null
}

export const ease = (t: number) => t * t * (3 - 2 * t)
export const height = ({ point, normal }: Plane, at: Vec3) => dot(sub(at, point), normal)
const WALL_PASSES = 4
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** How far the moving limb is on its way from one spot to the other */
export const limbShare = ({ lift, land }: Move, share: number) => clamp01((share - lift) / (land - lift))

export function frameAt({ moves, handHolds, seconds, climber }: Motion, at: number): Frame {
  const time = Math.min(seconds, Math.max(0, at))
  const step = Math.max(0, moves.map(move => move.startsAt <= time).lastIndexOf(true))
  const move = moves[step], share = clamp01((time - move.startsAt) / move.seconds)
  const hold = handHolds[step], following = handHolds[step + 1] ?? null
  const caught = clamp01((share - move.land) / (1 - move.land))
  const gaze = mix(hold.position, (following ?? hold).position, ease(caught)), joints = figureAt(move, share, climber)
  return {
    ...joints,
    step,
    head: headAt(move, share, joints.body, gaze, [hold, following ?? hold], climber),
    toes: { LF: toesAt(move, 'LF', share, climber), RF: toesAt(move, 'RF', share, climber) },
    gaze,
    next: caught > 0 ? following : hold,
  }
}

export function figureAt(move: Move, share: number, climber: Climber): Joints {
  const body = bodyAt(move, share, climber), roots = rootsOf(body, climber)
  const limbs = Object.fromEntries(LIMBS.map((limb) => {
    const at = limbAt(move, limb, share, roots[limb], climber)
    return [limb, { ...at, joint: jointOf(limb, at, mix(move.from.poles[limb], move.to.poles[limb], ease(share)), climber) }]
  })) as Record<Limb, FigureLimb>
  return { body, limbs }
}

function bodyAt(move: Move, share: number, climber: Climber): Body {
  const { from, to, planted, lift, land } = move, planes = planesOf(from, planted), planned = plannedBody(move, share)
  if (share <= lift) return settle(planned, endsOf(from, LIMBS), planes, climber)
  if (share >= land) return settle(planned, endsOf(to, LIMBS), planes, climber)
  const way = ease((share - lift) / (land - lift)), free = settle(planned, endsOf(from, planted), planes, climber)
  return settle({ ...free, pelvis: add(free.pelvis, mix(move.leaveShift, move.arriveShift, way)) }, endsOf(from, planted), planes, climber)
}

function limbAt(move: Move, limb: Limb, share: number, root: Vec3, climber: Climber): Reach {
  const from = move.from.limbs[limb], to = move.to.limbs[limb]
  const place = (at: RestLimb): Vec3 => at.held ? at.end : add(root, at.offset)
  if (move.planted.includes(limb)) return { root, end: place(from), state: 'on' }
  if (!from.held && !to.held) return { root, end: withinReach(limb, root, mix(place(from), place(to), ease(share)), climber), state: 'free' }
  if (from.held && share <= move.lift) return { root, end: from.end, state: 'on' }
  if (to.held && share >= move.land) return { root, end: to.end, state: 'on' }
  /* A limb that ends up free is dragged off its hold when the body outruns it, and only then drops */
  const [leaves, arrives] = to.held ? [move.lift, move.land] : [(move.lift + move.land) / 2, 1]
  const way = ease(clamp01((share - leaves) / (arrives - leaves)))
  const a = withinReach(limb, root, place(from), climber), b = place(to)
  const planes = planesOf(move.from, LIMBS).concat(planesOf(move.to, [limb])).filter(plane => height(plane, place(from)) >= MOTION.handOutCm - .01 && height(plane, b) >= MOTION.handOutCm - .01)
  const via = wayRound(limb, move, climber)
  let target = swing(root, a, b, via, way)
  for (let pass = 0; pass < WALL_PASSES; pass++) {
    for (const plane of planes) target = add(target, plane.normal, Math.max(0, MOTION.handOutCm - height(plane, target)))
    target = withinReach(limb, root, target, climber)
  }
  return { root, end: target, state: share === 0 || share === 1 ? 'free' : 'moving' }
}

/** The direction a limb passes through on a wide swing: out to whichever side it already leans. Fixed for the whole move. */
function wayRound(limb: Limb, move: Move, climber: Climber): Vec3 {
  const toward = (pose: RestPose): Vec3 => { const at = pose.limbs[limb]; return unit(at.held ? sub(at.end, rootsOf(pose.body, climber)[limb]) : at.offset) }
  const a = toward(move.from), b = toward(move.to), middle = mix(a, b, .5), own = sideOf(limb), [x, y, z] = MOTION.swingVia
  const side = middle[0] * own < -MOTION.crossesOver ? -own : own
  return unit(add(middle, [side * x, y, z], (1 - dot(a, b)) / 2))
}

/** Around the shoulder or hip at an even pace: a straight line could cross the body */
function swing(root: Vec3, from: Vec3, to: Vec3, via: Vec3, way: number): Vec3 {
  const a = unit(sub(from, root)), b = unit(sub(to, root))
  const direction = turn(turn(a, via, way), turn(via, b, way), way)
  const length = distance(root, from) * (1 - way) + distance(root, to) * way
  return add(add(root, direction, length), [0, 0, 1], Math.min(MOTION.limbOutCm, distance(from, to) / 2) * Math.sin(Math.PI * way) ** 2)
}

/** Part of the way from one direction to another, at an even angle */
function turn(a: Vec3, b: Vec3, way: number): Vec3 {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  if (angle < 1e-3) return unit(mix(a, b, way))
  return unit(add(mix([0, 0, 0], a, Math.sin((1 - way) * angle)), b, Math.sin(way * angle)))
}

function withinReach(limb: Limb, root: Vec3, target: Vec3, climber: Climber): Vec3 {
  const { min, max } = linksOf(limb, climber)
  const above: Vec3 = [target[0], isHand(limb) ? target[1] : Math.max(target[1], ankleHeight(climber)), target[2]]
  return add(root, unit(sub(above, root)), Math.min(max, Math.max(min, distance(root, above))))
}

export function jointOf(limb: Limb, { root, end }: Pick<FigureLimb, 'root' | 'end'>, pole: Vec3, climber: Climber): Vec3 {
  const { upper, lower } = linksOf(limb, climber)
  return bend(root, end, upper, lower, pole)
}
