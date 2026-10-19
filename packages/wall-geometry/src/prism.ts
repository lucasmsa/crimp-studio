import * as THREE from 'three'
import type { Point2 } from './faceTree'
import type { FaceTransform } from './faceTransform'
import { faceLocalToWorld, faceNormal } from './faceTransform'

/**
 * A convex solid in world space.
 *
 * Mostly a convex polygon with a thickness: panels are plywood cut to a convex
 * outline and holds are measured as boxes, the four-vertex case. A volume is a
 * general convex polyhedron (ADR-018), which fits the same record: what the
 * separating axis test below needs is one face normal, the other face normals,
 * the edge directions and every corner.
 */
export interface Prism {
  /** Unit, out of the front face; for a polyhedron, its first face */
  normal: THREE.Vector3
  /** Unit edge directions, parallels merged; a prism's include its normal, which its side edges run along */
  edgeDirs: THREE.Vector3[]
  /** Unit normals of every other face, parallels merged */
  sideNormals: THREE.Vector3[]
  /** Every corner; a prism's front corners then its back corners */
  vertices: THREE.Vector3[]
  /** A polyhedron's bounding sphere, so a distant pair skips its dozens of axes */
  bound?: THREE.Sphere
}

/** Cross products of near-parallel edges are noise rather than an axis */
const PARALLEL_EPSILON = 1e-8

/** Two unit directions this close are the same axis */
const SAME_AXIS = 1 - 1e-6

/* Scratch, so a test inside the frame loop allocates nothing */
const crossAxis = new THREE.Vector3()

/** Corners of the polygon standing in for a disc: inscribed, so it never reaches past the disc */
const DISC_SIDES = 8

/** A disc of `radius` with half its thickness either side of `center`, as an inscribed octagon, facing +Z of the frame */
export function discPrism(
  center: THREE.Vector3,
  quaternion: THREE.Quaternion,
  radius: number,
  halfDepth: number,
): Prism {
  const corner = (index: number, sz: number) => {
    const angle = (index / DISC_SIDES) * Math.PI * 2
    return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, sz * halfDepth)
      .applyQuaternion(quaternion)
      .add(center)
  }
  const indices = Array.from({ length: DISC_SIDES }, (_, index) => index)

  return buildPrism(
    indices.map((index) => corner(index, 1)),
    indices.map((index) => corner(index, -1)),
    new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion),
  )
}

/** A box from a frame: its centre, its orientation, and its half extents */
export function boxPrism(
  center: THREE.Vector3,
  quaternion: THREE.Quaternion,
  halfExtents: THREE.Vector3,
): Prism {
  const corner = (sx: number, sy: number, sz: number) =>
    new THREE.Vector3(sx * halfExtents.x, sy * halfExtents.y, sz * halfExtents.z)
      .applyQuaternion(quaternion)
      .add(center)

  return buildPrism(
    [corner(-1, -1, 1), corner(1, -1, 1), corner(1, 1, 1), corner(-1, 1, 1)],
    [corner(-1, -1, -1), corner(1, -1, -1), corner(1, 1, -1), corner(-1, 1, -1)],
    new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion),
  )
}

/**
 * A panel as a solid. The outline is the climbing surface at z = 0 in the
 * face frame, and the plywood extrudes backwards by `depth` metres.
 */
export function polygonPrism(outline: Point2[], depth: number, transform: FaceTransform): Prism {
  return buildPrism(
    outline.map(([u, v]) => faceLocalToWorld(transform, u, v, 0)),
    outline.map(([u, v]) => faceLocalToWorld(transform, u, v, -depth)),
    faceNormal(transform),
  )
}

function buildPrism(front: THREE.Vector3[], back: THREE.Vector3[], normal: THREE.Vector3): Prism {
  const edgeDirs: THREE.Vector3[] = []
  const sideNormals: THREE.Vector3[] = []

  for (let i = 0; i < front.length; i++) {
    const dir = front[(i + 1) % front.length].clone().sub(front[i])
    if (dir.lengthSq() < PARALLEL_EPSILON) continue
    dir.normalize()

    /* The outline runs counter-clockwise seen from the front, so edge x normal
       points out of the side; the test only reads the axis, not its sign */
    addAxis(sideNormals, dir.clone().cross(normal).normalize())
    addAxis(edgeDirs, dir)
  }
  edgeDirs.push(normal)

  return { normal, edgeDirs, sideNormals, vertices: [...front, ...back] }
}

/**
 * A convex polyhedron from its corners and faces, each face a list of corner
 * indices around it. The winding does not matter: the test reads axes, not
 * which way they point.
 */
export function convexPolyhedron(vertices: THREE.Vector3[], faces: readonly (readonly number[])[]): Prism {
  const normals: THREE.Vector3[] = []
  const edgeDirs: THREE.Vector3[] = []

  for (const face of faces) {
    const normal = polygonNormal(face.map((index) => vertices[index]))
    if (normal) addAxis(normals, normal)

    for (let i = 0; i < face.length; i++) {
      const dir = vertices[face[(i + 1) % face.length]].clone().sub(vertices[face[i]])
      if (dir.lengthSq() < PARALLEL_EPSILON) continue
      addAxis(edgeDirs, dir.normalize())
    }
  }

  const [normal, ...sideNormals] = normals
  return { normal, edgeDirs, sideNormals, vertices, bound: new THREE.Sphere().setFromPoints(vertices) }
}

/**
 * A solid moved by a rigid transform (rotation and translation, no scale): its
 * corners and sphere moved, its axes turned. Building a polyhedron's axes means
 * merging every parallel edge, so a shape that only moves is built once.
 */
export function movedPrism(prism: Prism, transform: THREE.Matrix4): Prism {
  return {
    normal: prism.normal.clone().transformDirection(transform),
    edgeDirs: prism.edgeDirs.map((dir) => dir.clone().transformDirection(transform)),
    sideNormals: prism.sideNormals.map((axis) => axis.clone().transformDirection(transform)),
    vertices: prism.vertices.map((vertex) => vertex.clone().applyMatrix4(transform)),
    bound: prism.bound?.clone().applyMatrix4(transform),
  }
}

/** Newell's method: robust for a polygon whose corners are a little off one plane */
function polygonNormal(corners: THREE.Vector3[]): THREE.Vector3 | null {
  const normal = new THREE.Vector3()
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]
    const b = corners[(i + 1) % corners.length]
    normal.x += (a.y - b.y) * (a.z + b.z)
    normal.y += (a.z - b.z) * (a.x + b.x)
    normal.z += (a.x - b.x) * (a.y + b.y)
  }
  return normal.lengthSq() < PARALLEL_EPSILON ? null : normal.normalize()
}

function addAxis(axes: THREE.Vector3[], axis: THREE.Vector3): void {
  if (!axes.some((known) => Math.abs(known.dot(axis)) > SAME_AXIS)) axes.push(axis)
}

/**
 * Whether two solids come within `gap` metres of each other.
 *
 * The separating-axis theorem: two convex bodies are apart exactly when some
 * axis exists on which their projections do not meet. For two convex
 * polyhedra, prisms included, it is enough to test each body's face normals
 * and the cross products of their edge directions. One separating axis proves
 * they are clear, so two distant panels usually exit on the first axis.
 *
 * The gap widens the first body's projection, which is exact along its face
 * axes and slightly conservative near a corner. A wall that keeps a centimetre
 * of air is the point rather than the last millimetre of it. A negative gap is
 * a tolerance: bodies that only touch are not counted as meeting.
 *
 * A pair with a polyhedron first compares bounding spheres: spheres further
 * apart than the gap prove the bodies are, and a distant volume would otherwise
 * project its hundred-odd corners on every one of its axes.
 */
export function prismsIntersect(a: Prism, b: Prism, gap = 0): boolean {
  if ((a.bound || b.bound) && spheresApart(a, b, gap)) return false
  if (separatedAlong(a.normal, a, b, gap) || separatedAlong(b.normal, a, b, gap)) return false

  for (const axis of a.sideNormals) {
    if (separatedAlong(axis, a, b, gap)) return false
  }

  for (const axis of b.sideNormals) {
    if (separatedAlong(axis, a, b, gap)) return false
  }

  for (const own of a.edgeDirs) {
    for (const other of b.edgeDirs) {
      crossAxis.copy(own).cross(other)
      if (crossAxis.lengthSq() < PARALLEL_EPSILON) continue

      crossAxis.normalize()
      if (separatedAlong(crossAxis, a, b, gap)) return false
    }
  }

  return true
}

/* Scratch for the sphere of a solid that has none; only one side can lack it */
const scratchSphere = new THREE.Sphere()

function spheresApart(a: Prism, b: Prism, gap: number): boolean {
  const first = a.bound ?? scratchSphere.setFromPoints(a.vertices)
  const second = b.bound ?? scratchSphere.setFromPoints(b.vertices)
  return first.center.distanceTo(second.center) > first.radius + second.radius + gap
}

function separatedAlong(axis: THREE.Vector3, a: Prism, b: Prism, gap: number): boolean {
  let aMin = Infinity
  let aMax = -Infinity
  for (const vertex of a.vertices) {
    const along = vertex.dot(axis)
    if (along < aMin) aMin = along
    if (along > aMax) aMax = along
  }

  let bMin = Infinity
  let bMax = -Infinity
  for (const vertex of b.vertices) {
    const along = vertex.dot(axis)
    if (along < bMin) bMin = along
    if (along > bMax) bMax = along
  }

  return aMax + gap < bMin || bMax < aMin - gap
}
