import { FLOOR_Y } from '../config/body'
import { MOTION } from '../config/motion'
import { JOINTS, SEGMENTS as S } from '../config/skeleton'
import { intoView, outOfView } from '../beta/facing'
import { holdDifficulty } from '../grade'
import { armLength, limbFits, rootsAt } from '../beta/skeleton'
import { isHold, isOnWall, type Limb, type WallSpot } from '../beta/types'

export { isHold, isOnWall }
type OnWall = GenHold | WallSpot
import { add, clamp, cross, distance, dot, radians, sub, turnedRight, unit } from '../geometry'
import type { Climber, GenHold, GenPanel, HoldType, Vec3 } from '../types'
import type { HandPose } from './hand'

/** The coarse body the hip search uses: square to the way it faces, with one lean */
export interface Body { pelvis: Vec3; leanDeg: number; turnDeg: number }
/** One side of a sheet: `inward` points across the sheet from it */
interface Edge { from: Vec3; along: Vec3; length: number; inward: Vec3 }
/** A wall plane with its normal toward the climber: through a hold and without end, or a sheet of the wall with its edges */
export interface Plane { point: Vec3; normal: Vec3; edges?: Edge[] }
/** A hand settled on a hold's real shape: how it lies, and its wrist */
export interface Grasp { pose: HandPose; wrist: Vec3 }
/**
 * A place for a limb: where its fingertips or toes go, on a wall leaning by `angle` and turned by `turn` radians, and the type of hold there;
 * null where a foot is on the wall itself or the `floor`. `hardness` is how hard that hold is to hold. On a hold whose shape is known a hand has its grasp, a foot turns about the ball of its toes, which is
 * `toeUp` over the sole's line, and a limb comes and goes by way of `clear`. A `shared` hold has the other hand or foot on it too.
 */
export interface Spot { point: Vec3; angle: number; turn: number; type: HoldType | null; hardness: number; floor?: true; grasp?: Grasp; toeUp?: number; clear?: Vec3; shared?: boolean }

export const isHand = (limb: Limb) => limb.endsWith('H')
export const sideOf = (limb: Limb) => limb.startsWith('L') ? -1 : 1
export const ankleHeight = (climber: Climber) => FLOOR_Y + climber.heightCm * S.footHeight
export const wallUp = (angle: number, turn = 0): Vec3 => turnedRight([0, Math.cos(angle), Math.sin(angle)], turn)
export const wallOut = (angle: number, turn = 0): Vec3 => turnedRight([0, -Math.sin(angle), Math.cos(angle)], turn)
export const wallRight = (turn: number): Vec3 => turnedRight([1, 0, 0], turn)
export const planeOf = (hold: OnWall): Plane => ({ point: hold.position, normal: wallOut(radians(hold.panelAngleDeg), radians(hold.panelTurnDeg ?? 0)) })

export function sheetOf({ outline }: GenPanel): Plane {
  const area = outline.reduce<Vec3>((sum, at, i) => add(sum, cross(sub(at, outline[0]), sub(outline[(i + 1) % outline.length], outline[0]))), [0, 0, 0])
  /* The front is the side seen from the room; edge-on to it, the corners' own order decides */
  const facing = area[2] < -1e-6 ? -1 : 1, normal = unit(add([0, 0, 0], area, facing))
  const edges = outline.flatMap((from, i): Edge[] => {
    const to = outline[(i + 1) % outline.length], length = distance(from, to), along = unit(sub(to, from))
    return length > 1e-6 ? [{ from, along, length, inward: add([0, 0, 0], cross(normal, along), facing) }] : []
  })
  return { point: outline[0], normal, edges }
}

export const soleLength = (climber: Climber) => climber.heightCm * MOTION.ankleToToes

export function nearestPlane(planes: Plane[], at: Vec3): Plane {
  if (planes[0]?.edges) return nearestOnSheets(planes, at)
  let nearest = planes[0], least = Infinity
  for (const plane of planes) { const far = distance(plane.point, at); if (far < least) { least = far; nearest = plane } }
  return nearest
}

/** Two sheets this close to equally near share the edge between them */
const SHARED_CM = 1e-3

/** The plane that touches the wall where a point is nearest it. Off the edge two sheets share it faces the point, so a body goes round a corner and not through it. */
function nearestOnSheets(sheets: Plane[], at: Vec3): Plane {
  let nearest: Plane = sheets[0], closest = nearest, gap = Infinity, sharing = 0, isInFront = false, onEdge = false
  for (const sheet of sheets) {
    const height = dot(sub(at, sheet.point), sheet.normal), over = overSheet(sheet, at)
    const far = over ? distance(at, over) : Math.abs(height)
    if (far > gap + SHARED_CM) continue
    if (far < gap - SHARED_CM) { sharing = 0; isInFront = false; gap = far; onEdge = true; nearest = closest = sheet }
    sharing++
    isInFront ||= height >= 0
    if (!over && onEdge) { nearest = sheet; onEdge = false }
    else if (over && onEdge) nearest = { point: over, normal: sheet.normal }
  }
  /* Past the outside edge of the wall its sheet counts as going on, so a loose leg does not swing round behind it */
  if (onEdge && sharing === 1) return closest
  if (!onEdge || gap < SHARED_CM) return nearest
  return { point: nearest.point, normal: unit(isInFront ? sub(at, nearest.point) : sub(nearest.point, at)) }
}

/** The nearest point of the sheet's edge for a point that is not straight in front of it or behind it; null for one that is */
function overSheet({ edges }: Plane, at: Vec3): Vec3 | null {
  if (edges!.every(({ from, inward }) => dot(sub(at, from), inward) >= -1e-6)) return null
  let nearest = at, least = Infinity
  for (const { from, along, length } of edges!) {
    const on = add(from, along, clamp(dot(sub(at, from), along), 0, length)), far = distance(on, at)
    if (far < least) { least = far; nearest = on }
  }
  return nearest
}

/** How far a point is off the wall, or as a negative how far inside it. Where no panels are given, by the plane of the hold nearest it: all the climb knows of the wall there. */
export function heightOver(planes: Plane[], at: Vec3): number {
  const { point, normal } = nearestPlane(planes, at)
  return dot(sub(at, point), normal)
}

/** `beside` when the other hand or foot shares the hold, so each keeps to its own side */
export function spotOf(limb: Limb, hold: OnWall, beside = false): Spot {
  const angle = radians(hold.panelAngleDeg), turn = radians(hold.panelTurnDeg ?? 0)
  if (!isHold(hold)) return { point: add(hold.position, wallOut(angle, turn), MOTION.toeOnWallCm), angle, turn, type: null, hardness: 0 }
  const off = add(hold.position, wallOut(angle, turn), isHand(limb) ? MOTION.handOutCm : MOTION.toeOutCm)
  /* Fingers go over the top of a hold, not onto its middle */
  const over = isHand(limb) ? Math.min(MOTION.handOverMostCm, hold.sizeCm * MOTION.handOver) : 0
  return { point: add(add(off, wallRight(turn), beside ? sideOf(limb) * MOTION.besideCm : 0), wallUp(angle, turn), over), angle, turn, type: hold.type, hardness: holdDifficulty(hold), shared: beside }
}

/** Where the arm or leg ends on a hold: its fingers, or an ankle behind toes that point straight in */
export function gripPoint(limb: Limb, hold: OnWall, climber: Climber): Vec3 {
  const { point, angle, turn } = spotOf(limb, hold)
  if (isHand(limb)) return point
  const length = soleLength(climber), [pitch] = MOTION.toeHeel
  return add(add(point, wallOut(angle, turn), length * Math.cos(pitch)), wallUp(angle, turn), length * Math.sin(pitch))
}

export function rootsOf(body: Body, climber: Climber): Record<Limb, Vec3> {
  const length = climber.heightCm * S.hipToShoulder, lean = radians(body.leanDeg)
  const { LH, RH, LF, RF } = rootsAt(intoView(body.pelvis, body.turnDeg), length * Math.cos(lean), length * Math.sin(lean), climber.heightCm, S.biacromialWidth), out = (at: Vec3) => outOfView(at, body.turnDeg)
  return { LH: out(LH), RH: out(RH), LF: out(LF), RF: out(RF) }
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

/** Whether the limb reaches its end with a natural bend and direction, for a body square to the axes it is given in */
export function reaches(limb: Limb, body: Body, end: Vec3, climber: Climber): boolean {
  const { upper, lower, max } = linksToTips(limb, climber)
  const root = rootsOf(body, climber)[limb], sign = isHand(limb) ? 1 : -1, lean = radians(body.leanDeg)
  return distance(root, end) <= max && limbFits(root, end, upper, lower, isHand(limb) ? JOINTS.elbow : JOINTS.knee,
    isHand(limb) ? JOINTS.shoulderDirection : JOINTS.hipDirection, [0, sign * Math.cos(lean), sign * Math.sin(lean)], 0)
}
