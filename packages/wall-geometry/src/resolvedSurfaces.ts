import * as THREE from 'three'
import type { FaceTree, Point2, WallFace } from './faceTree'
import { listFaces, outlineCentroid, sheetUp } from './faceTree'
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
  if (!face.shape) return [front]

  const { depth, taper, tilt } = face.shape
  if (![depth, taper, tilt].every(Number.isFinite)) return [front]
  const center = outlineCentroid(face.outline)
  const up = sheetUp(tree, face.id)
  const rotation = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(up[1], -up[0], 0).normalize(),
    THREE.MathUtils.degToRad(tilt),
  )
  const centerPoint = new THREE.Vector3(center[0] * CM_TO_M, center[1] * CM_TO_M, 0)
  const offset = centerPoint.clone().sub(centerPoint.clone().applyQuaternion(rotation))
  offset.z += depth * CM_TO_M
  front.outline = face.outline.map(([u, v]): Point2 => [
    center[0] + (u - center[0]) * taper,
    center[1] + (v - center[1]) * taper,
  ])
  front.transform = {
    position: offset.applyQuaternion(structural.quaternion).add(structural.position),
    quaternion: structural.quaternion.clone().multiply(rotation),
  }

  const base = face.outline.map(([u, v]) => faceLocalToWorld(structural, u, v))
  const moved = front.outline.map(([u, v]) => faceLocalToWorld(front.transform, u, v))
  const surfaces = [front]
  for (let edge = 0; edge < base.length; edge++) {
    const next = (edge + 1) % base.length
    // The diagonal always connects the base edge's start to the front edge's end.
    const triangles = [
      [base[edge], base[next], moved[next]],
      [base[edge], moved[next], moved[edge]],
    ]
    triangles.forEach((vertices, triangle) => {
      const side = sideSurface(face, vertices, edge, triangle)
      if (side) surfaces.push(side)
    })
  }
  return surfaces
}

function sideSurface(
  owner: WallFace,
  vertices: THREE.Vector3[],
  edge: number,
  triangle: number,
): ResolvedSurface | undefined {
  const [origin, b, c] = vertices
  const x = b.clone().sub(origin)
  const toC = c.clone().sub(origin)
  const z = x.clone().cross(toC)
  if (z.lengthSq() < 1e-14) return undefined
  x.normalize()
  z.normalize()
  const y = z.clone().cross(x).normalize()
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  const id = sideSurfaceId(owner.id, edge, triangle)
  return {
    id,
    ownerId: owner.id,
    kind: 'side',
    parentId: null,
    seamEdge: null,
    childIds: [],
    angle: 0,
    color: owner.shape?.sideColors?.[id] ?? owner.color,
    outline: [[0, 0], [b.distanceTo(origin) / CM_TO_M, 0], [toC.dot(x) / CM_TO_M, toC.dot(y) / CM_TO_M]],
    transform: { position: origin.clone(), quaternion },
  }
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

/** Stable identity also used to retain side paint while the side is collapsed. */
export function sideSurfaceId(ownerId: string, edge: number, triangle: number): string {
  return `${ownerId}:side:${edge}:${triangle}`
}
