import { FLOOR_Y } from '../config/body'
import { MOTION } from '../config/motion'
import { JOINTS, SEGMENTS as S } from '../config/skeleton'
import { armLength, limbFits, rootsAt } from '../beta/skeleton'
import { isHold, isOnWall, type Limb, type WallSpot } from '../beta/types'

export { isHold, isOnWall }
type OnWall = GenHold | WallSpot
import { add, distance, dot, radians, sub } from '../geometry'
import type { Climber, GenHold, HoldType, Vec3 } from '../types'
import type { HandPose } from './hand'

/** The coarse body the hip search uses: square to the wall, with one lean */
export interface Body { pelvis: Vec3; leanDeg: number }
/** A wall plane through a hold, with its normal toward the climber */
export interface Plane { point: Vec3; normal: Vec3 }
/** A hand settled on a hold's real shape: how it lies, and its wrist */
export interface Grasp { pose: HandPose; wrist: Vec3 }
/**
 * A place for a limb: where its fingertips or toes go, on a wall leaning by `angle` radians, and the type of hold there;
 * null where a foot is on the wall itself or the `floor`. On a hold whose shape is known a hand has its grasp, a foot turns about the ball of its toes, which is
 * `toeUp` over the sole's line, and a limb comes and goes by way of `clear`.
 */
export interface Spot { point: Vec3; angle: number; type: HoldType | null; floor?: true; grasp?: Grasp; toeUp?: number; clear?: Vec3 }

export const isHand = (limb: Limb) => limb.endsWith('H')
export const sideOf = (limb: Limb) => limb.startsWith('L') ? -1 : 1
export const ankleHeight = (climber: Climber) => FLOOR_Y + climber.heightCm * S.footHeight
export const wallUp = (angle: number): Vec3 => [0, Math.cos(angle), Math.sin(angle)]
export const wallOut = (angle: number): Vec3 => [0, -Math.sin(angle), Math.cos(angle)]
export const planeOf = (hold: OnWall): Plane => ({ point: hold.position, normal: wallOut(radians(hold.panelAngleDeg)) })
export const soleLength = (climber: Climber) => climber.heightCm * MOTION.ankleToToes

export function nearestPlane(planes: Plane[], at: Vec3): Plane {
  let nearest = planes[0], least = Infinity
  for (const plane of planes) { const far = distance(plane.point, at); if (far < least) { least = far; nearest = plane } }
  return nearest
}

/** How far a point is off the wall, by the plane of the hold nearest it: all the climb knows of the wall there */
export function heightOver(planes: Plane[], at: Vec3): number {
  const { point, normal } = nearestPlane(planes, at)
  return dot(sub(at, point), normal)
}

/** `beside` when the other hand or foot shares the hold, so each keeps to its own side */
export function spotOf(limb: Limb, hold: OnWall, beside = false): Spot {
  const angle = radians(hold.panelAngleDeg)
  if (!isHold(hold)) return { point: add(hold.position, wallOut(angle), MOTION.toeOnWallCm), angle, type: null }
  const off = add(hold.position, wallOut(angle), isHand(limb) ? MOTION.handOutCm : MOTION.toeOutCm)
  /* Fingers go over the top of a hold, not onto its middle */
  const over = isHand(limb) ? Math.min(MOTION.handOverMostCm, hold.sizeCm * MOTION.handOver) : 0
  return { point: add(add(off, [1, 0, 0], beside ? sideOf(limb) * MOTION.besideCm : 0), wallUp(angle), over), angle, type: hold.type }
}

/** Where the arm or leg ends on a hold: its fingers, or an ankle behind toes that point straight in */
export function gripPoint(limb: Limb, hold: OnWall, climber: Climber): Vec3 {
  const { point, angle } = spotOf(limb, hold)
  if (isHand(limb)) return point
  const length = soleLength(climber), [pitch] = MOTION.toeHeel
  return add(add(point, wallOut(angle), length * Math.cos(pitch)), wallUp(angle), length * Math.sin(pitch))
}

export function rootsOf(body: Body, climber: Climber): Record<Limb, Vec3> {
  const length = climber.heightCm * S.hipToShoulder, lean = radians(body.leanDeg)
  return rootsAt(body.pelvis, length * Math.cos(lean), length * Math.sin(lean), climber.heightCm, S.biacromialWidth)
}

export interface Links { upper: number; lower: number; min: number; max: number }

/** The two long bones of a limb: to the wrist, or to the ankle */
export function linksOf(limb: Limb, climber: Climber): Links {
  return linksTo(limb, isHand(limb) ? armLength(climber) - climber.heightCm * (S.upperArm + S.hand) : climber.heightCm * S.shank, climber)
}

/** As the coarse search sees an arm: straight on through a hand that is half closed */
export function linksToTips(limb: Limb, climber: Climber): Links {
  return isHand(limb) ? linksTo(limb, armLength(climber) - climber.heightCm * (S.upperArm + S.hand * S.handClosedShare), climber) : linksOf(limb, climber)
}

function linksTo(limb: Limb, lower: number, climber: Climber): Links {
  const upper = climber.heightCm * (isHand(limb) ? S.upperArm : S.thigh)
  const flex = radians(isHand(limb) ? JOINTS.elbow.max : JOINTS.knee.max)
  return { upper, lower, min: Math.sqrt(upper ** 2 + lower ** 2 + 2 * upper * lower * Math.cos(flex)), max: (upper + lower) * MOTION.straightest }
}

/** Whether the limb reaches its end with a natural bend and direction */
export function reaches(limb: Limb, body: Body, end: Vec3, climber: Climber): boolean {
  const { upper, lower, max } = linksToTips(limb, climber)
  const root = rootsOf(body, climber)[limb], sign = isHand(limb) ? 1 : -1, lean = radians(body.leanDeg)
  return distance(root, end) <= max && limbFits(root, end, upper, lower, isHand(limb) ? JOINTS.elbow : JOINTS.knee,
    isHand(limb) ? JOINTS.shoulderDirection : JOINTS.hipDirection, [0, sign * Math.cos(lean), sign * Math.sin(lean)], 0)
}
