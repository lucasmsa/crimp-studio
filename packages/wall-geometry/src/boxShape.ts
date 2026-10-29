import * as THREE from 'three'
import type { PanelShape, Point2 } from './faceTree'

/** The steepest a side may lean in, in degrees. Past it a tilted front can dip below its own hinge */
export const MAX_SIDE_LEAN = 60

/** The furthest a front sits off the sheet, in cm: the depth of a frame behind a gym wall */
export const MAX_SHAPE_DEPTH = 60

/** The furthest a front turns on its hinge, in degrees */
export const MAX_FRONT_TILT = 30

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
  /** Corners in the front's own frame, which matches the face's frame when the front is not tilted */
  outline: Point2[]
  /** How high up the sheet the hinge runs, measured along `up` in cm */
  hingeHeight: number
}

/**
 * A recess or prow built as a box: each side is one flat sheet standing on its
 * edge of the opening and leaning in toward the middle by `lean`. The front is
 * where those planes meet the front plane, which hinges on the front's lowest
 * edge, so every side stays flat for any convex opening and any tilt.
 *
 * Returns undefined when two planes are parallel and a corner does not exist.
 */
export function boxFront(outline: readonly Point2[], up: Point2, shape: PanelShape): BoxFront | undefined {
  const side = Math.sign(shape.depth) || 1
  const slope = Math.tan(THREE.MathUtils.degToRad(shape.lean))
  const tiltRad = THREE.MathUtils.degToRad(shape.tilt)
  const rise = Math.tan(tiltRad)
  const sides = outline.map((start, edge) => sidePlane(start, outline[(edge + 1) % outline.length]))

  /* The untilted front is the opening inset by an equal margin; its lowest point is the hinge */
  const margin = slope * Math.abs(shape.depth)
  const flatCorners = sides.map((current, edge) => {
    const previous = sides[(edge + sides.length - 1) % sides.length]
    return meetInPlane(previous, current, margin)
  })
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

/** Front width across the sheet and height up it, in cm, as the slider reads them */
export function frontSize(front: BoxFront, up: Point2): { width: number; height: number } {
  const across = front.outline.map(([u, v]) => u * up[1] - v * up[0])
  const along = front.outline.map(([u, v]) => u * up[0] + v * up[1])
  return {
    width: Math.max(...across) - Math.min(...across),
    height: Math.max(...along) - Math.min(...along),
  }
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

/** The point where two edges' lines meet after both move inward by `margin` */
function meetInPlane(a: SidePlane, b: SidePlane, margin: number): Point2 | undefined {
  const det = a.normal[0] * b.normal[1] - a.normal[1] * b.normal[0]
  if (Math.abs(det) < SINGULAR) return undefined
  const ca = a.offset + margin
  const cb = b.offset + margin
  return [(ca * b.normal[1] - a.normal[1] * cb) / det, (a.normal[0] * cb - ca * b.normal[0]) / det]
}

/** Shared by editing and persistence; the box itself and its overlaps are checked separately */
export function panelShapeParametersAreValid(shape: PanelShape): boolean {
  const { depth, lean, tilt } = shape
  if (![depth, lean, tilt].every(Number.isFinite)) return false
  if (Math.abs(depth) > MAX_SHAPE_DEPTH || lean < 0 || lean > MAX_SIDE_LEAN || Math.abs(tilt) > MAX_FRONT_TILT) return false
  return depth !== 0 || (lean === 0 && tilt === 0)
}

/** Paint metadata alone does not change a structural panel's geometry */
export function panelShapeIsActive(shape?: PanelShape): boolean {
  return Boolean(shape && (shape.depth !== 0 || shape.lean !== 0 || shape.tilt !== 0))
}
