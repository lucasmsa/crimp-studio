import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import type { Climber, GenHold, Vec3 } from '../types'
import { add } from '../geometry'
import { mixBody, type Body, type Ends, type Plane } from './body'

/** A limb at rest: held where it ends, or free at an offset from its shoulder or hip */
export type RestLimb = { held: true; end: Vec3; plane: Plane | null } | { held: false; offset: Vec3 }
export interface RestPose {
  body: Body
  limbs: Record<Limb, RestLimb>
  /** Which way each elbow and knee points */
  poles: Record<Limb, Vec3>
}
export interface Move {
  startsAt: number
  seconds: number
  from: RestPose
  to: RestPose
  /** Limbs that stay on the same spot for the whole move */
  planted: Limb[]
  /** Shares of the move at which the moving limb leaves and arrives */
  lift: number
  land: number
  /** How far the taut moving limb holds the body back as it leaves, and pulls it ahead as it arrives */
  leaveShift: Vec3
  arriveShift: Vec3
  sinkCm: number
}
/** The body between its two rests, before its limbs pull it into place: it leans over what holds it, then goes; a jump sinks first */
export function plannedBody({ from, to, planted, lift, land, sinkCm }: Pick<Move, 'from' | 'to' | 'planted' | 'lift' | 'land' | 'sinkCm'>, share: number): Body {
  const along = mixBody(from.body, to.body, progress(lift, land, share)), holding = Object.values(endsOf(from, planted))
  if (sinkCm) return { ...along, pelvis: add(along.pelvis, [0, share < lift ? -sinkCm * Math.sin(Math.PI * share / lift) ** 2 : 0, 0]) }
  const support = holding.reduce((sum, end) => sum + end[0], 0) / (holding.length || 1)
  const aside = holding.length ? Math.max(-1, Math.min(1, (support - from.body.pelvis[0]) / MOTION.weightShiftCm)) * MOTION.weightShiftCm : 0
  return { ...along, pelvis: add(along.pelvis, [aside * Math.sin(Math.PI * share) ** 2, 0, 0]) }
}

export function endsOf(pose: RestPose, limbs: readonly Limb[]): Ends {
  return Object.fromEntries(limbs.flatMap((limb) => { const at = pose.limbs[limb]; return at.held ? [[limb, at.end]] : [] }))
}

export function planesOf(pose: RestPose, limbs: readonly Limb[]): Plane[] {
  return limbs.flatMap((limb) => { const at = pose.limbs[limb]; return at.held && at.plane ? [at.plane] : [] })
}

/** The body's way through a move: a smooth, never backward curve that starts before the limb leaves and settles after it lands */
export function progress(lift: number, land: number, share: number): number {
  const xs = [0, lift, land, 1], ys = [0, MOTION.shiftBeforeLift, MOTION.shiftBeforeLand, 1]
  const slope = (i: number) => (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i])
  const tangent = (i: number) => i === 0 || i === 3 ? 0 : 2 * slope(i - 1) * slope(i) / (slope(i - 1) + slope(i))
  const i = share < lift ? 0 : share < land ? 1 : 2
  const width = xs[i + 1] - xs[i], t = Math.min(1, Math.max(0, (share - xs[i]) / width))
  return ys[i] * (1 + 2 * t) * (1 - t) ** 2 + tangent(i) * width * t * (1 - t) ** 2 + ys[i + 1] * t * t * (3 - 2 * t) + tangent(i + 1) * width * t * t * (t - 1)
}

/** One move per beta step, in order */
export interface Motion {
  moves: Move[]
  /** For each move, the hold a hand goes to next: its own, or for a foot move the one after it */
  handHolds: GenHold[]
  seconds: number
  climber: Climber
}
