import * as THREE from 'three'
import type { FaceTree, Point2, WallFace } from './faceTree'
import type { FaceTransform, FaceTransforms } from './faceTransform'
import { computeFaceTransforms } from './faceTransform'
import type { FacetFrame, MountedHold, SurfaceFrame } from './holdMount'
import { faceMount, holdSurfaceFrame } from './holdMount'
import type { Prism } from './prism'
import { boxPrism, convexPolyhedron, discPrism, movedPrism, polygonPrism } from './prism'
import { CM_TO_M, WALL_DEPTH } from './units'
import { resolveWallSurfaces, seatedFootprintRadius } from './resolvedSurfaces'

/**
 * A volume's real shape (ADR-018): a convex polyhedron in the hold's own frame,
 * in cm, already turned with the hold. x runs along the panel's u, y along its
 * v, z out of the surface from the volume's base.
 */
export interface HoldHull {
  vertices: readonly (readonly [number, number, number])[]
  /** Corner indices around each face */
  faces: readonly (readonly number[])[]
}

/** A hold's footprint on its panel, in cm, plus how far it stands off it */
export interface HoldBox {
  halfW: number
  halfH: number
  /** How far the hold protrudes from the surface, cm */
  depth: number
  /** A volume collides as this instead of the box; the box still bounds its footprint */
  hull?: HoldHull
  /**
   * How far the outline seen from the front reaches from the bolt, cm, whatever
   * the turn. On a volume facet the hold takes up this disc (ADR-019)
   */
  reach?: number
}

/** What the geometry layer needs to know about a hold. The store's holds fit this */
export interface HoldPlacement {
  id: string
  /** The face it is bolted to, or for a seated hold the face its volume is bolted to */
  faceId: string
  /** cm on the face, or for a seated hold on its facet from the facet's middle */
  u: number
  v: number
  collisionBox?: HoldBox
  /** Bolted to a volume's facet rather than to the face (ADR-018) */
  seat?: VolumeSeat
}

/**
 * Where a hold on a volume sits, as collision needs it: the volume's own
 * placement on the face, the facet's frame in the volume's model frame, and the
 * facet's flat part. Carried whole, so a bend or a turn of the volume moves
 * the hold with it without the store's help.
 */
export interface VolumeSeat {
  volume: { id: string; u: number; v: number; rotation?: number }
  facet: FacetFrame
  /** The facet's flat part in the facet's own frame, cm, convex and counter-clockwise */
  polygon: readonly Point2[]
}

/** A solid and what it belongs to, so a refusal can point at the thing in the way */
export interface WallSolid {
  solid: Prism
  kind: 'panel' | 'hold' | 'floor'
  /** Face id for a panel, hold id for a hold, undefined for the floor */
  id?: string
  /** The face a hold is bolted to, so its own panel is not a collision */
  faceId?: string
  /** The volume a seated hold is bolted to, so its own volume is not a collision */
  volumeId?: string
}

/** Until a hold reports its measured box, it reserves this much plywood */
const FALLBACK_BOX: HoldBox = { halfW: 15, halfH: 15, depth: 10 }

/** How far off the surface a hold's solid begins, in metres */
const SURFACE_CLEARANCE = 0.001

/**
 * The floor, as a slab wide enough that no wall reaches past it. Its top face is
 * the plane the root panel stands on.
 */
const FLOOR_HALF_SPAN = 50
const FLOOR_HALF_THICKNESS = 0.5

/**
 * A panel as a solid: its outline at the surface, extruded backwards through
 * the plywood's thickness.
 */
export function panelSolid(face: WallFace, transform: FaceTransform): WallSolid {
  return {
    solid: polygonPrism(face.outline, WALL_DEPTH, transform),
    kind: 'panel',
    id: face.id,
  }
}

/**
 * A hold as a solid: the part of it that stands out of the wall.
 *
 * It starts a hair in front of the surface rather than at it. A hold is bolted
 * flush, so its solid and the plywood of a panel flush with its own would
 * otherwise touch along a seam and read as a collision on a perfectly flat wall.
 * The couple of millimetres it is sunk into its own panel to stop z-fighting are
 * not part of its volume either.
 *
 * The box is not turned with the hold's rotation: the stored extents are already
 * measured at that rotation, so turning it here would count it twice.
 */
export function holdSolid(hold: HoldPlacement, transform: FaceTransform): WallSolid {
  const box = hold.collisionBox ?? FALLBACK_BOX
  if (hold.seat) return seatedHoldSolid(hold, hold.seat, box, transform)
  if (box.hull) return { solid: hullSolid(hold, box.hull, transform), kind: 'hold', id: hold.id, faceId: hold.faceId }

  const center = new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, standoffOf(box))
    .applyQuaternion(transform.quaternion)
    .add(transform.position)

  return {
    solid: boxPrism(center, transform.quaternion, halfExtentsOf(box)),
    kind: 'hold',
    id: hold.id,
    faceId: hold.faceId,
  }
}

/**
 * A hold on a volume facet: the disc its ring draws, as deep as its box, stood
 * on the facet instead of the face, through the chain a rendered hold takes
 * (face, volume, facet). It
 * keeps its volume's face for the floor's sake but answers for the plywood
 * there like anything else, since it is not bolted to it.
 */
function seatedHoldSolid(hold: HoldPlacement, seat: VolumeSeat, box: HoldBox, transform: FaceTransform): WallSolid {
  const frame = seatFrame(hold, seat, transform)
  const center = new THREE.Vector3(0, 0, standoffOf(box)).applyQuaternion(frame.quaternion).add(frame.position)

  return {
    solid: discPrism(center, frame.quaternion, seatedFootprintRadius(box) * CM_TO_M, (box.depth * CM_TO_M) / 2),
    kind: 'hold',
    id: hold.id,
    faceId: hold.faceId,
    volumeId: seat.volume.id,
  }
}

/** Where a seated hold's (u, v) lands in the world, with the facet's orientation */
export function seatFrame(hold: HoldPlacement, seat: VolumeSeat, transform: FaceTransform): SurfaceFrame {
  const volume: MountedHold = { ...seat.volume, mount: faceMount(hold.faceId) }
  const mounted: MountedHold = { id: hold.id, mount: { kind: 'volume', volumeId: volume.id, facet: 0 }, u: hold.u, v: hold.v }
  return holdSurfaceFrame(mounted, { [hold.faceId]: transform }, new Map([[volume.id, volume]]), () => seat.facet)!
}

function standoffOf(box: HoldBox): number {
  return SURFACE_CLEARANCE + (box.depth * CM_TO_M) / 2
}

function halfExtentsOf(box: HoldBox): THREE.Vector3 {
  return new THREE.Vector3(box.halfW * CM_TO_M, box.halfH * CM_TO_M, (box.depth * CM_TO_M) / 2)
}

/**
 * A volume as the polyhedron it really is, rather than the box around it: a
 * tapered volume's box reserves the air beside its slopes. Raised off the
 * surface by the same hair as a box, for the same reason.
 */
function hullSolid(hold: HoldPlacement, hull: HoldHull, transform: FaceTransform): Prism {
  const origin = new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, 0)
    .applyQuaternion(transform.quaternion)
    .add(transform.position)
  return movedPrism(hullAtOrigin(hull), placement.compose(origin, transform.quaternion, UNIT_SCALE))
}

/* A hull's polyhedron at the hold's own origin, built once per hull: the app hands
   back the same hull object for the same model, size and turn */
const hullsAtOrigin = new WeakMap<HoldHull, Prism>()
const placement = new THREE.Matrix4()
const UNIT_SCALE = new THREE.Vector3(1, 1, 1)

function hullAtOrigin(hull: HoldHull): Prism {
  const cached = hullsAtOrigin.get(hull)
  if (cached) return cached

  const vertices = hull.vertices.map(([x, y, z]) =>
    new THREE.Vector3(x * CM_TO_M, y * CM_TO_M, SURFACE_CLEARANCE + z * CM_TO_M))
  const prism = convexPolyhedron(vertices, hull.faces)
  hullsAtOrigin.set(hull, prism)
  return prism
}

export function floorSolid(): WallSolid {
  return {
    solid: boxPrism(
      new THREE.Vector3(0, -FLOOR_HALF_THICKNESS, 0),
      new THREE.Quaternion(),
      new THREE.Vector3(FLOOR_HALF_SPAN, FLOOR_HALF_THICKNESS, FLOOR_HALF_SPAN),
    ),
    kind: 'floor',
  }
}

/** Every solid the wall is made of, in one world space */
export function collectWallSolids(
  faces: FaceTree,
  holds: HoldPlacement[],
  transforms: FaceTransforms = computeFaceTransforms(faces),
): WallSolid[] {
  const resolved = resolveWallSurfaces(faces, transforms)
  const solids = resolved.surfaces.map((face) => panelSolid(face, face.transform))

  for (const hold of holds) {
    const transform = resolved.transforms[hold.faceId]
    if (transform) solids.push(holdSolid(hold, transform))
  }

  solids.push(floorSolid())

  return solids
}
