import { MOTION } from '../config/motion'
import { SEGMENTS as S } from '../config/skeleton'
import type { Limb } from '../beta/types'
import { add, combine, distance, dot, ease, sub, turnedRight, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { isHand, linksOf, sideOf, soleLength, wallOut, wallRight, wallUp, type Spot } from './body'

/**
 * A posture as numbers the solver can move: the pelvis in cm, then angles in
 * radians. The spine leans off the wall, tilts along it and turns about itself;
 * the chest bends, sides and twists on the pelvis; each knee and elbow swivels
 * about the line from its hip or shoulder to its foot or hand.
 */
export const DOF = { x: 0, y: 1, z: 2, lean: 3, tilt: 4, turn: 5, bend: 6, side: 7, twist: 8, LF: 9, RF: 10, LH: 11, RH: 12 } as const
export const DOFS = 13
/** A planned posture has one more number after those: which way the climber faces, in radians. It is given to the solver, not found by it. */
export const FACING = DOFS
export type Posture = ArrayLike<number>

/** A body segment: where it starts and which way it faces. `back` points away from the wall when the climber faces it. */
export interface Segment { at: Vec3; right: Vec3; up: Vec3; back: Vec3 }
/** `right` and `back` are the climber's own before the trunk leans or turns: level, and square to the way they face */
export interface Trunk { pelvis: Segment; chest: Segment; roots: Record<Limb, Vec3>; right: Vec3; back: Vec3 }

/** Tips the segment's top off the wall, then along it to the left, then turns its right side toward the wall */
function turned({ at, right, up, back }: Segment, off: number, along: number, about: number): Segment {
  const upOff = combine(up, Math.cos(off), back, Math.sin(off)), backOff = combine(back, Math.cos(off), up, -Math.sin(off))
  const rightAlong = combine(right, Math.cos(along), upOff, Math.sin(along)), upAlong = combine(upOff, Math.cos(along), right, -Math.sin(along))
  return { at, up: upAlong, right: combine(rightAlong, Math.cos(about), backOff, -Math.sin(about)), back: combine(backOff, Math.cos(about), rightAlong, Math.sin(about)) }
}

/** Pelvis, chest, hips and shoulders. A shoulder rides up toward its hand as the arm goes overhead. */
export function trunkOf(q: Posture, hands: Record<'LH' | 'RH', Vec3>, climber: Climber, facing: number): Trunk {
  const h = climber.heightCm, right = wallRight(facing), back = turnedRight([0, 0, 1], facing)
  const pelvis = turned({ at: [q[DOF.x], q[DOF.y], q[DOF.z]], right, up: [0, 1, 0], back }, q[DOF.lean], q[DOF.tilt], q[DOF.turn])
  const waist = add(pelvis.at, pelvis.up, h * MOTION.waistUp)
  const chest = turned({ ...pelvis, at: waist }, q[DOF.bend], q[DOF.side], q[DOF.twist])
  const neck = add(waist, chest.up, h * (S.hipToShoulder - MOTION.waistUp))
  const shoulder = (hand: 'LH' | 'RH') => {
    const rest = add(neck, chest.right, sideOf(hand) * h * S.biacromialWidth / 2)
    const overhead = dot(sub(hands[hand], rest), chest.up) / linksOf(hand, climber).max
    return add(rest, chest.up, h * MOTION.shoulderRise * ease(overhead))
  }
  const hip = (foot: 'LF' | 'RF') => add(pelvis.at, pelvis.right, sideOf(foot) * h * S.hipWidth / 2)
  return { pelvis, chest, roots: { LH: shoulder('LH'), RH: shoulder('RH'), LF: hip('LF'), RF: hip('RF') }, right, back }
}

/** A usual reach, and at a right angle to it the way a joint bends at zero and at a quarter turn: each as own side, up, ahead */
interface Hinge { reach: Vec3; atZero: Vec3; atQuarter: Vec3 }
const squareTo = (axis: Vec3, a: Vec3): Vec3 => unit(add(a, axis, -dot(a, axis)))
function hinge(reach: Vec3, atZero: Vec3, atQuarter: Vec3): Hinge {
  const along = unit(reach), first = squareTo(along, atZero)
  return { reach: along, atZero: first, atQuarter: squareTo(along, squareTo(first, atQuarter)) }
}
const ELBOW = hinge(MOTION.elbowHinge.reach, MOTION.elbowHinge.atZero, MOTION.elbowHinge.atQuarter)
const KNEE = hinge(MOTION.kneeHinge.reach, MOTION.kneeHinge.atZero, MOTION.kneeHinge.atQuarter)

/**
 * Which way a knee or elbow points when its limb reaches toward a place. The
 * direction is set at a usual reach and carried along by the shortest turn from
 * there, so it only has no answer straight behind that reach, where no limb goes.
 */
export function poleOf(limb: Limb, q: Posture, { pelvis, chest, roots }: Trunk, toward: Vec3): Vec3 {
  const { right, up, back } = isHand(limb) ? chest : pelvis, { reach, atZero, atQuarter } = isHand(limb) ? ELBOW : KNEE
  const side = sideOf(limb), angle = q[DOF[limb]], away = unit(sub(toward, roots[limb]))
  const now: Vec3 = [side * dot(away, right), dot(away, up), -dot(away, back)]
  const bent = combine(atZero, Math.cos(angle), atQuarter, Math.sin(angle))
  const carried = add(bent, add(reach, now), -dot(bent, now) / Math.max(.02, 1 + dot(reach, now)))
  return add(combine(right, side * carried[0], up, carried[1]), back, -carried[2])
}

/** The elbow or knee of a two-link limb, bent toward the pole */
export function bend(root: Vec3, end: Vec3, upper: number, lower: number, pole: Vec3): Vec3 {
  const direction = unit(sub(end, root)), length = Math.min(distance(root, end), upper + lower)
  const along = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length)
  const out = unit(add(pole, direction, -dot(pole, direction)))
  return add(add(root, direction, along), out, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
}

export interface FootPose { ankle: Vec3; toes: Vec3 }


/** A foot on its toes: it turns with the knee, and the heel comes up as the leg runs out of length */
export function footOn(foot: 'LF' | 'RF', { point, angle, turn, floor, toeUp = 0, shared }: Spot, hip: Vec3, knee: Vec3, climber: Climber): FootPose {
  const up = wallUp(angle, turn), out = wallOut(angle, turn), right = wallRight(turn), length = soleLength(climber), limit = shared ? MOTION.footTurnShared : MOTION.footTurnMax
  const aside = Math.atan2(dot(knee, right), Math.max(MOTION.footTurnFloor, -dot(knee, out)))
  const yaw = limit * Math.tanh(MOTION.footTurnShare * aside / limit)
  const pitched = (pitch: number): FootPose => {
    const level: Vec3 = combine(right, Math.sin(yaw), out, -Math.cos(yaw))
    const toes = combine(level, Math.cos(pitch), up, -Math.sin(pitch))
    return { toes, ankle: add(add(point, toes, -length), combine(level, Math.sin(pitch), up, Math.cos(pitch)), -toeUp) }
  }
  const [low, high] = floor ? MOTION.floorHeel : MOTION.toeHeel
  const reach = distance(hip, pitched(low).ankle) / linksOf(foot, climber).max
  return pitched(low + (high - low) * ease((reach - MOTION.heelUpFrom) / (MOTION.heelUpTo - MOTION.heelUpFrom)))
}

export const byLimb = <T>(make: (limb: Limb) => T): Record<Limb, T> => ({ LH: make('LH'), RH: make('RH'), LF: make('LF'), RF: make('RF') })
