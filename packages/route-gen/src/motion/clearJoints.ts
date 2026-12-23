import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import { add, clamp, cross, dot, sub, unit } from '../geometry'
import type { Vec3 } from '../types'
import { heightOver, isHand, nearestPlane, type Plane } from './body'
import type { FigureLimb } from './frameAt'

const STEP = 1 / 30
const TURN = 2 * Math.PI

/**
 * How far each knee or elbow swivels about its limb to stay out of the wall, one
 * angle every STEP seconds. Planned over the whole climb: decided frame by frame,
 * a joint pointing at the wall could go round one way and then the other.
 */
export function clearingOf(limb: Limb, seconds: number, limbAt: (seconds: number) => FigureLimb, planes: Plane[]): number[] {
  const needed: number[] = []
  for (let k = 0; k <= Math.ceil(seconds / STEP); k++) needed.push(leastTurn(limb, limbAt(Math.min(seconds, k * STEP)), planes, needed[k - 1] ?? 0))
  const most = MOTION.clearingTurn * STEP
  const early = [...needed]
  for (let k = early.length - 2; k >= 0; k--) early[k] = further(early[k], shrunk(early[k + 1], most))
  for (let k = 1; k < early.length; k++) early[k] = further(early[k], shrunk(early[k - 1], most))
  for (let k = 1; k < early.length; k++) early[k] = clamp(early[k], early[k - 1] - most, early[k - 1] + most)
  return early
}

export function clearingAt(turns: number[], seconds: number): number {
  if (!turns.length) return 0
  const at = clamp(seconds / STEP, 0, turns.length - 1), i = Math.floor(at)
  return turns[i] + ((turns[i + 1] ?? turns[i]) - turns[i]) * (at - i)
}

export function swivelled({ root, joint, end }: Pick<FigureLimb, 'root' | 'joint' | 'end'>, turn: number): Vec3 {
  if (turn === 0) return joint
  const axis = unit(sub(end, root)), arm = sub(joint, root), along = dot(arm, axis), bent = add(arm, axis, -along)
  return add(add(add(root, axis, along), bent, Math.cos(turn)), cross(axis, bent), Math.sin(turn))
}

const further = (a: number, b: number) => Math.abs(a) >= Math.abs(b) ? a : b
const shrunk = (turn: number, by: number) => Math.sign(turn) * Math.max(0, Math.abs(turn) - by)

/** The nearest turn to the one before that brings the joint clear; none when it already is */
function leastTurn(limb: Limb, { root, joint, end }: FigureLimb, planes: Plane[], before: number): number {
  const least = isHand(limb) ? MOTION.freeElbowOutCm : MOTION.freeKneeOutCm, height = heightOver(planes, joint)
  if (height >= least) return 0
  const axis = unit(sub(end, root)), square = (a: Vec3) => add(a, axis, -dot(a, axis))
  const { normal } = nearestPlane(planes, joint), out = square(normal), bent = square(sub(joint, root)), lift = Math.hypot(...out), radius = Math.hypot(...bent)
  if (lift < .05 || radius < .5) return before
  /* Height as it turns: middle + radius * lift * cos(turn - straight) */
  const straight = Math.atan2(dot(cross(bent, out), axis), dot(bent, out)), middle = height - dot(bent, normal)
  const slack = Math.acos(clamp((least - middle) / (radius * lift), -1, 1))
  const nearest = [straight - slack, straight + slack].map(turn => turn + TURN * Math.round((before - turn) / TURN))
  return Math.abs(nearest[0] - before) <= Math.abs(nearest[1] - before) ? nearest[0] : nearest[1]
}
