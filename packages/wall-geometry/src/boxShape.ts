import * as THREE from 'three'
import type { PanelShape, Point2 } from './faceTree'

/** The furthest a front sits off the sheet, in cm: the depth of a frame behind a gym wall */
export const MAX_SHAPE_DEPTH = 60

/** Depths come in these steps, in cm, in or out (ADR-023) */
export const SHAPE_DEPTH_STEP = 5

/** The furthest a front turns on its hinge, in degrees */
export const MAX_FRONT_TILT = 30

/** Tilts come in these steps, in degrees, top in or out (ADR-023) */
export const FRONT_TILT_STEP = 5

/** How far a box's sides may lean in from square, in degrees: square or one of two presets (ADR-023) */
export const SIDE_LEAN_PRESETS = [0, 15, 30] as const

/** Below this a 3x3 system is parallel planes rather than a corner */
const SINGULAR = 1e-9

/**
 * Where a shaped panel's front sits, in the panel's own frame: u and v in cm
 * across the sheet, z in cm out of it toward the climber (ADR-021).
 */
export interface BoxFront {
  /** Corner i is where sides i - 1 and i meet the front plane */
  corners: THREE.Vector3[]
  /** The front's own frame: face-local cm = offset + rotation * (front-local cm) */
  offset: THREE.Vector3
  rotation: THREE.Quaternion
  /** Corners in the front's own frame, the face's own frame when the front is not tilted */
  outline: Point2[]
  /** How high up the sheet the hinge runs, measured along `up` in cm */
  hingeHeight: number
}

/**
 * A recess or prow built as a box from a kit (ADR-023): each side is one flat
 * board standing on its edge of the opening, square or leaning in by one of the
 * presets. The front is where those side planes meet the front plane, which
 * hinges on the front's lowest edge, so every side stays flat for any convex
 * opening and any tilt.
 *
 * Returns undefined when two planes are parallel and a corner does not exist.
 */
export function boxFront(outline: readonly Point2[], up: Point2, shape: PanelShape): BoxFront | undefined {
  const side = Math.sign(shape.depth) || 1
  const slope = Math.tan(THREE.MathUtils.degToRad(shape.lean ?? 0))
  const tiltRad = THREE.MathUtils.degToRad(shape.tilt)
  const rise = Math.tan(tiltRad)
  const sides = outline.map((start, edge) => sidePlane(start, outline[(edge + 1) % outline.length]))

  /* The untilted front is the opening inset by an equal margin, none for square
     sides; its lowest point is the hinge */
  const margin = slope * Math.abs(shape.depth)
  const flatCorners = sides.map((current, edge) => meetInPlane(sides[(edge + sides.length - 1) % sides.length], current, margin))
  if (flatCorners.some((corner) => !corner)) return undefined
  const hingeHeight = Math.min(...flatCorners.map((corner) => corner![0] * up[0] + corner![1] * up[1]))

  const corners: THREE.Vector3[] = []
  for (let edge = 0; edge < sides.length; edge++) {
    const previous = sides[(edge + sides.length - 1) % sides.length]
    const current = sides[edge]
    const matrix = new THREE.Matrix3().set(
      previous.normal[0], previous.normal[1], -slope * side,
      current.normal[0], current.normal[1], -slope * side,
      -rise * up[0], -rise * up[1], 1,
    )
    if (Math.abs(matrix.determinant()) < SINGULAR) return undefined
    const rhs = new THREE.Vector3(previous.offset, current.offset, shape.depth - rise * hingeHeight)
    corners.push(rhs.applyMatrix3(matrix.invert()))
  }

  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(up[1], -up[0], 0).normalize(), tiltRad)
  const hingeOnSheet = new THREE.Vector3(up[0] * hingeHeight, up[1] * hingeHeight, 0)
  const offset = hingeOnSheet.clone().setZ(shape.depth).sub(hingeOnSheet.clone().applyQuaternion(rotation))
  const inverse = rotation.clone().invert()
  const frontOutline = corners.map((corner): Point2 => {
    const local = corner.clone().sub(offset).applyQuaternion(inverse)
    return [local.x, local.y]
  })

  return { corners, offset, rotation, outline: frontOutline, hingeHeight }
}

/** The point where two edges' lines meet after both move inward by `margin` */
function meetInPlane(a: SidePlane, b: SidePlane, margin: number): Point2 | undefined {
  const det = a.normal[0] * b.normal[1] - a.normal[1] * b.normal[0]
  if (Math.abs(det) < SINGULAR) return undefined
  const ca = a.offset + margin
  const cb = b.offset + margin
  return [(ca * b.normal[1] - a.normal[1] * cb) / det, (a.normal[0] * cb - ca * b.normal[0]) / det]
}

interface SidePlane {
  /** Unit normal pointing into the opening, in the sheet */
  normal: Point2
  /** normal . point for points on the edge */
  offset: number
}

function sidePlane(start: Point2, end: Point2): SidePlane {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1
  const normal: Point2 = [-(end[1] - start[1]) / length, (end[0] - start[0]) / length]
  return { normal, offset: normal[0] * start[0] + normal[1] * start[1] }
}

/**
 * Shared by editing and persistence: a depth and a tilt from the kit's lists
 * (ADR-023). The box itself and its overlaps are checked separately.
 */
export function panelShapeParametersAreValid(shape: PanelShape): boolean {
  const { depth, tilt, lean = 0 } = shape
  if (!isStep(depth, SHAPE_DEPTH_STEP, MAX_SHAPE_DEPTH) || !isStep(tilt, FRONT_TILT_STEP, MAX_FRONT_TILT)) return false
  if (!(SIDE_LEAN_PRESETS as readonly number[]).includes(lean)) return false
  return depth !== 0 || (tilt === 0 && lean === 0)
}

/**
 * The nearest kit shape to a depth, tilt and lean, for saves made before the
 * kit. A square box carries no lean, so a save reads the same as one made today.
 */
export function nearestKitShape(depth: number, tilt: number, lean = 0): PanelShape {
  const kitDepth = nearestStep(depth, SHAPE_DEPTH_STEP, MAX_SHAPE_DEPTH)
  if (kitDepth === 0) return { depth: 0, tilt: 0 }
  const kitLean = SIDE_LEAN_PRESETS.reduce((best, preset) => (Math.abs(preset - lean) < Math.abs(best - lean) ? preset : best))
  const kit = { depth: kitDepth, tilt: nearestStep(tilt, FRONT_TILT_STEP, MAX_FRONT_TILT) }
  return kitLean === 0 ? kit : { ...kit, lean: kitLean }
}

/** Paint metadata alone does not change a structural panel's geometry */
export function panelShapeIsActive(shape?: PanelShape): boolean {
  return Boolean(shape && (shape.depth !== 0 || shape.tilt !== 0 || (shape.lean ?? 0) !== 0))
}

function isStep(value: number, step: number, limit: number): boolean {
  return Number.isInteger(value) && Math.abs(value) <= limit && value % step === 0
}

/* Halves round away from zero, so 45 in and 45 out land on the same step; 0 + x
   because a rounded -0 would otherwise be saved as -0 */
function nearestStep(value: number, step: number, limit: number): number {
  const steps = Math.sign(value) * Math.round(Math.abs(value) / step)
  return 0 + Math.max(-limit, Math.min(limit, steps * step))
}
