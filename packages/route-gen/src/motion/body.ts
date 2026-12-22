import { FLOOR_Y } from '../config/body'
import { MOTION } from '../config/motion'
import { JOINTS, SEGMENTS as S } from '../config/skeleton'
import { armLength, limbFits, rootsAt } from '../beta/skeleton'
import { LIMBS, type FootContact, type Limb } from '../beta/types'
import { add, distance, dot, mix, sub, unit } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'

const radians = (degrees: number) => degrees * Math.PI / 180

export interface Body { pelvis: Vec3; leanDeg: number }
/** A wall plane through a hold, with its normal toward the climber */
export interface Plane { point: Vec3; normal: Vec3 }
export type Ends = Partial<Record<Limb, Vec3>>

export const isHand = (limb: Limb) => limb.endsWith('H')
export const sideOf = (limb: Limb) => limb.startsWith('L') ? -1 : 1
export const isHold = (contact: FootContact): contact is GenHold => typeof contact !== 'string'
export const ankleHeight = (climber: Climber) => FLOOR_Y + climber.heightCm * S.footHeight

export function planeOf(hold: GenHold): Plane {
  const angle = radians(hold.panelAngleDeg)
  return { point: hold.position, normal: [0, -Math.sin(angle), Math.cos(angle)] }
}

/** Where the arm or leg ends on a hold: fingers just off the wall, or an ankle behind its toes */
export function gripPoint(limb: Limb, hold: GenHold, climber: Climber): Vec3 {
  const off = add(hold.position, planeOf(hold).normal, isHand(limb) ? MOTION.handOutCm : MOTION.ankleOutCm)
  return add(off, [sideOf(limb) * MOTION.sideCm, isHand(limb) ? 0 : climber.heightCm * S.footHeight, 0])
}

function trunk(leanDeg: number, climber: Climber) {
  const length = climber.heightCm * S.hipToShoulder
  return { dy: length * Math.cos(radians(leanDeg)), dz: length * Math.sin(radians(leanDeg)) }
}

export function rootsOf(body: Body, climber: Climber): Record<Limb, Vec3> {
  const { dy, dz } = trunk(body.leanDeg, climber)
  return rootsAt(body.pelvis, dy, dz, climber.heightCm)
}

export function linksOf(limb: Limb, climber: Climber): { upper: number; lower: number; min: number; max: number } {
  const upper = climber.heightCm * (isHand(limb) ? S.upperArm : S.thigh)
  const lower = isHand(limb) ? armLength(climber) - upper : climber.heightCm * S.shank
  const flex = radians(isHand(limb) ? JOINTS.elbow.max : JOINTS.knee.max)
  return { upper, lower, min: Math.sqrt(upper ** 2 + lower ** 2 + 2 * upper * lower * Math.cos(flex)), max: (upper + lower) * MOTION.straightest }
}

/** Whether the limb reaches its end with a natural bend and direction */
export function reaches(limb: Limb, body: Body, end: Vec3, climber: Climber): boolean {
  const { upper, lower, max } = linksOf(limb, climber)
  const root = rootsOf(body, climber)[limb], sign = isHand(limb) ? 1 : -1, lean = radians(body.leanDeg)
  return distance(root, end) <= max && limbFits(root, end, upper, lower, isHand(limb) ? JOINTS.elbow : JOINTS.knee,
    isHand(limb) ? JOINTS.shoulderDirection : JOINTS.hipDirection, [0, sign * Math.cos(lean), sign * Math.sin(lean)], 0)
}

/** How far the limb's length is from what its bones allow */
export function stretch(limb: Limb, body: Body, end: Vec3, climber: Climber): number {
  const { min, max } = linksOf(limb, climber), length = distance(rootsOf(body, climber)[limb], end)
  return Math.max(0, length - max, min - length)
}

/** Nudges the body until every held limb fits its bones and the trunk is off the wall. A body that already fits stays put. */
export function settle(body: Body, ends: Ends, planes: Plane[], climber: Climber): Body {
  let pelvis = body.pelvis
  for (let pass = 0; pass < 200; pass++) {
    let moved = 0
    for (const { point, normal } of planes) for (const root of Object.values(rootsOf({ ...body, pelvis }, climber))) {
      const gap = MOTION.clearanceCm - dot(sub(root, point), normal)
      if (gap <= 0) continue
      pelvis = add(pelvis, normal, gap)
      moved += gap
    }
    for (const limb of LIMBS) {
      const end = ends[limb]
      if (!end) continue
      const { min, max } = linksOf(limb, climber), root = rootsOf({ ...body, pelvis }, climber)[limb], length = distance(root, end)
      const pull = length > max ? length - max : length < min ? length - min : 0
      if (pull === 0) continue
      pelvis = add(pelvis, unit(sub(end, root)), pull)
      moved += Math.abs(pull)
    }
    if (moved < 1e-4) break
  }
  return { ...body, pelvis }
}

/** The elbow or knee of a two-link limb, bent toward the pole */
export function bend(root: Vec3, end: Vec3, upper: number, lower: number, pole: Vec3): Vec3 {
  const direction = unit(sub(end, root)), length = Math.min(distance(root, end), upper + lower)
  const along = (upper ** 2 - lower ** 2 + length ** 2) / (2 * length)
  const out = unit(add(pole, direction, -dot(pole, direction)))
  return add(add(root, direction, along), out, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)))
}

export const mixBody = (a: Body, b: Body, t: number): Body => ({ pelvis: mix(a.pelvis, b.pelvis, t), leanDeg: a.leanDeg + (b.leanDeg - a.leanDeg) * t })
