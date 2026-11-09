import * as THREE from 'three'
import type { FaceTree, Point2, WallFace } from './faceTree'
import { listFaces, sheetUp } from './faceTree'
import { boxFront, panelShapeIsActive } from './boxShape'
import type { FaceTransform, FaceTransforms } from './faceTransform'
import { computeFaceTransforms, faceLocalToWorld } from './faceTransform'
import type { HoldPlacement } from './wallSolids'
import { CM_TO_M } from './units'

export interface ResolvedSurface extends WallFace {
  ownerId: string
  kind: 'front' | 'side'
  transform: FaceTransform
}

export interface ResolvedWallSurfaces {
  surfaces: ResolvedSurface[]
  byId: Record<string, ResolvedSurface>
  transforms: FaceTransforms
}

/** Structural frames stay unchanged: shaping one face must not move its children. */
export function resolveWallSurfaces(
  tree: FaceTree,
  structuralTransforms = computeFaceTransforms(tree),
): ResolvedWallSurfaces {
  const surfaces = listFaces(tree).flatMap((face) => resolveFace(tree, face, structuralTransforms[face.id]))
  return {
    surfaces,
    byId: Object.fromEntries(surfaces.map((surface) => [surface.id, surface])),
    transforms: Object.fromEntries(surfaces.map((surface) => [surface.id, surface.transform])),
  }
}

export function getSurface(tree: FaceTree, surfaceId: string): ResolvedSurface | undefined {
  return resolveWallSurfaces(tree).byId[surfaceId]
}

function resolveFace(tree: FaceTree, face: WallFace, structural: FaceTransform): ResolvedSurface[] {
  const front: ResolvedSurface = { ...face, ownerId: face.id, kind: 'front', transform: structural }
  if (!face.shape || !panelShapeIsActive(face.shape)) return [front]
  const { depth, tilt, lean = 0 } = face.shape
  if (![depth, tilt, lean].every(Number.isFinite)) return [front]
  const box = boxFront(face.outline, sheetUp(tree, face.id), face.shape)
  if (!box) return [front]

  front.outline = box.outline
  front.transform = {
    position: box.offset.clone().multiplyScalar(CM_TO_M).applyQuaternion(structural.quaternion).add(structural.position),
    quaternion: structural.quaternion.clone().multiply(box.rotation),
  }

  const base = face.outline.map(([u, v]) => faceLocalToWorld(structural, u, v))
  const corners = box.corners.map((corner) => faceLocalToWorld(structural, corner.x, corner.y, corner.z * CM_TO_M))
  const surfaces = [front]
  for (let edge = 0; edge < base.length; edge++) {
    const next = (edge + 1) % base.length
    const side = sideSurface(face, [base[edge], base[next], corners[next], corners[edge]], edge)
    if (side) surfaces.push(side)
  }
  return surfaces
}

/**
 * One flat sheet from an edge of the opening to the matching edge of the front.
 * Its frame starts at the edge's first corner with u along the edge, so a side
 * keeps its frame while the front moves.
 */
function sideSurface(owner: WallFace, vertices: THREE.Vector3[], edge: number): ResolvedSurface | undefined {
  const [origin, along] = vertices
  const x = along.clone().sub(origin)
  const z = newellNormal(vertices)
  if (x.lengthSq() < 1e-14 || z.lengthSq() < 1e-14) return undefined
  x.normalize()
  z.normalize()
  const y = z.clone().cross(x).normalize()
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  const id = sideSurfaceId(owner.id, edge)
  const outline = vertices.map((vertex): Point2 => {
    const offset = vertex.clone().sub(origin)
    return [offset.dot(x) / CM_TO_M, offset.dot(y) / CM_TO_M]
  })
  return {
    id,
    ownerId: owner.id,
    kind: 'side',
    parentId: null,
    seamEdge: null,
    childIds: [],
    angle: 0,
    color: owner.shape?.sideColors?.[id] ?? owner.color,
    outline: withoutRepeatedCorners(outline),
    transform: { position: origin.clone(), quaternion },
  }
}

/** The polygon's normal by Newell's method, which stays sound when one corner sits on an edge */
function newellNormal(vertices: THREE.Vector3[]): THREE.Vector3 {
  const normal = new THREE.Vector3()
  vertices.forEach((current, index) => {
    const next = vertices[(index + 1) % vertices.length]
    normal.x += (current.y - next.y) * (current.z + next.z)
    normal.y += (current.z - next.z) * (current.x + next.x)
    normal.z += (current.x - next.x) * (current.y + next.y)
  })
  return normal
}

/** A side whose front edge shrank to a point is a triangle, not a quad with a doubled corner */
function withoutRepeatedCorners(outline: Point2[]): Point2[] {
  return outline.filter(([u, v], index) => {
    const [nu, nv] = outline[(index + 1) % outline.length]
    return Math.hypot(nu - u, nv - v) > 1e-6
  })
}

/** Every corner must stay within this one convex panel, including diagonal seams. */
export function holdFitsSurface(surface: WallFace, hold: HoldPlacement): boolean {
  return footprintFitsOutline(surface.outline, hold.u, hold.v, hold.collisionBox ?? { halfW: 15, halfH: 15 })
}

/**
 * Whether a footprint centred at (u, v) lies wholly inside a convex,
 * counter-clockwise outline: a panel, or the flat part of a volume facet.
 */
export function footprintFitsOutline(
  outline: readonly Point2[],
  u: number,
  v: number,
  box: { halfW: number; halfH: number },
): boolean {
  if (![u, v, box.halfW, box.halfH].every(Number.isFinite)) return false
  return outline.every(([au, av], index) => {
    const [bu, bv] = outline[(index + 1) % outline.length]
    const du = bu - au
    const dv = bv - av
    const inside = du * (v - av) - dv * (u - au)
    const extent = Math.abs(du) * box.halfH + Math.abs(dv) * box.halfW
    return inside >= extent - 1e-6
  })
}

/**
 * A hold on a volume facet takes up the disc its placement ring draws (ADR-018):
 * the disc its outline reaches across, so the whole hold stays on the facet's
 * flat part at any turn and the ring shows exactly what is checked (ADR-019).
 * A box with no measured reach takes the disc around its corners, which holds
 * the outline too.
 */
export function seatedFootprintRadius(box: { halfW: number; halfH: number; reach?: number }): number {
  return box.reach ?? Math.hypot(box.halfW, box.halfH)
}

/** Whether a disc centred at (u, v) lies wholly inside a convex, counter-clockwise outline */
export function discFitsOutline(outline: readonly Point2[], u: number, v: number, radius: number): boolean {
  if (![u, v, radius].every(Number.isFinite)) return false
  return outline.every(([au, av], index) => {
    const [bu, bv] = outline[(index + 1) % outline.length]
    const length = Math.hypot(bu - au, bv - av)
    if (length === 0) return true
    const inside = ((bu - au) * (v - av) - (bv - av) * (u - au)) / length
    return inside >= radius - 1e-6
  })
}

/** One side per edge of the opening; the id also keeps a side's paint while the panel is flat */
export function sideSurfaceId(ownerId: string, edge: number): string {
  return `${ownerId}:side:${edge}`
}
