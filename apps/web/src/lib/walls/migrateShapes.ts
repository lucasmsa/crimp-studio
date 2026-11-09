import * as THREE from 'three'
import type { FaceTree, PanelShape, Point2, ResolvedWallSurfaces, WallFace } from '@crimp-studio/wall-geometry'
import {
  CM_TO_M,
  computeFaceTransforms,
  faceLocalToWorld,
  faceMount,
  nearestKitShape,
  outlineCentroid,
  panelShapeParametersAreValid,
  resolveWallSurfaces,
  sheetUp,
  sideSurfaceId,
  validatePanelShape,
} from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { wallPlacements } from '@/stores/utils/holdMounts'

/**
 * A shape as versions 3 and 4 wrote it: the front scaled about its middle by
 * `taper`, tilted about a line through its middle, and two triangles per side.
 */
export interface LegacyPanelShape {
  depth: number
  taper: number
  tilt: number
  sideColors?: Record<string, string>
}

/** A shape as version 5 wrote it: a box whose sides leaned in by `lean` degrees (ADR-021) */
export interface LeaningPanelShape {
  depth: number
  lean: number
  tilt: number
  sideColors?: Record<string, string>
}

type Migrated = { faces: FaceTree; holds: Hold[]; shapesChanged: number }
type SideHolds = Map<string, { ownerId: string; edge: number; world: THREE.Vector3 }>

const LEGACY_SIDE = /^(.+):side:(\d+):([01])$/
const BOX_SIDE = /^(.+):side:(\d+)$/

const FLAT: PanelShape = { depth: 0, tilt: 0 }

/**
 * Version 4 shapes rebuilt from the kit (ADR-021, ADR-023): depth and tilt round
 * to the nearest kit size, tilt now hinged at the front's bottom edge, and the
 * front takes the whole opening. Paint and holds on the old triangles move to
 * the side on the same edge, or onto the panel when that side is gone, at the
 * point they were nearest. A shape that then fails validation loads flat.
 *
 * Returns how many shapes changed beyond their side panels being rebuilt.
 */
export function migrateLegacyShapes(faces: FaceTree, holds: Hold[]): Migrated {
  const structural = computeFaceTransforms(faces)
  const sideHolds: SideHolds = new Map()
  for (const hold of holds) {
    if (hold.mount.kind !== 'face') continue
    const match = LEGACY_SIDE.exec(hold.mount.faceId)
    const owner = match && faces.byId[match[1]]
    if (!match || !owner) continue
    const world = legacySidePoint(faces, owner, Number(match[2]), Number(match[3]), hold.u, hold.v, structural[owner.id])
    if (world) sideHolds.set(hold.id, { ownerId: owner.id, edge: Number(match[2]), world })
  }

  const changed = new Set<string>()
  const byId: Record<string, WallFace> = {}
  for (const face of Object.values(faces.byId)) {
    const legacy = face.shape as unknown as LegacyPanelShape | undefined
    if (!legacy) {
      byId[face.id] = face
      continue
    }
    const kit = legacyIsActive(legacy) ? nearestKitShape(legacy.depth, legacy.tilt) : FLAT
    if (legacyIsActive(legacy) && (kit.depth !== legacy.depth || kit.tilt !== legacy.tilt || legacy.taper !== 1)) changed.add(face.id)
    const sideColors = migratedSideColors(face.id, legacy.sideColors)
    byId[face.id] = { ...face, shape: { ...kit, ...(sideColors && { sideColors }) } }
  }

  return settled({ rootId: faces.rootId, byId }, holds, sideHolds, changed)
}

/**
 * Version 5 shapes rebuilt from the kit (ADR-023): depth, tilt and lean round to
 * the nearest kit size, a lean to square or one of the two presets. A hold on a
 * side is measured where it sat on the old box, then lands on the same side of
 * the new one, or on the panel when that side is gone.
 */
export function migrateLeaningShapes(faces: FaceTree, holds: Hold[]): Migrated {
  /* A version 5 recipe resolves as it is: depth, lean and tilt, only unrounded */
  const before = resolveWallSurfaces(faces)
  const sideHolds: SideHolds = new Map()
  for (const hold of holds) {
    if (hold.mount.kind !== 'face') continue
    const match = BOX_SIDE.exec(hold.mount.faceId)
    const side = match && before.byId[hold.mount.faceId]
    if (!match || !side) continue
    sideHolds.set(hold.id, { ownerId: match[1], edge: Number(match[2]), world: faceLocalToWorld(side.transform, hold.u, hold.v) })
  }

  const changed = new Set<string>()
  const byId: Record<string, WallFace> = {}
  for (const face of Object.values(faces.byId)) {
    const leaning = face.shape as unknown as LeaningPanelShape | undefined
    if (!leaning) {
      byId[face.id] = face
      continue
    }
    const kit = nearestKitShape(leaning.depth, leaning.tilt, leaning.lean)
    if (kit.depth !== leaning.depth || kit.tilt !== leaning.tilt || (kit.lean ?? 0) !== leaning.lean) changed.add(face.id)
    byId[face.id] = { ...face, shape: { ...kit, ...(leaning.sideColors && { sideColors: leaning.sideColors }) } }
  }
  return settled({ rootId: faces.rootId, byId }, holds, sideHolds, changed)
}

/** Flattening one shape can only take plywood away, so this settles */
function settled(tree: FaceTree, holds: Hold[], sideHolds: SideHolds, changed: Set<string>): Migrated {
  let placed = rehomed(holds, sideHolds, tree)
  for (;;) {
    const placements = wallPlacements(placed)
    const failing = Object.values(tree.byId).filter((face) => face.shape && face.shape.depth !== 0 &&
      !(panelShapeParametersAreValid(face.shape) && validatePanelShape(tree, placements, face.id, face.shape).clear))
    if (!failing.length) break
    tree = { ...tree, byId: { ...tree.byId } }
    for (const face of failing) {
      tree.byId[face.id] = { ...face, shape: { ...FLAT, ...(face.shape?.sideColors && { sideColors: face.shape.sideColors }) } }
      changed.add(face.id)
    }
    placed = rehomed(holds, sideHolds, tree)
  }
  return { faces: tree, holds: placed, shapesChanged: changed.size }
}

function legacyIsActive(shape: LegacyPanelShape): boolean {
  return shape.depth !== 0 || shape.taper !== 1 || shape.tilt !== 0
}

/** Old paint keyed per triangle becomes paint per side; the first triangle's paint wins */
function migratedSideColors(faceId: string, colors?: Record<string, string>): Record<string, string> | undefined {
  if (!colors) return undefined
  const migrated: Record<string, string> = {}
  for (const [id, color] of Object.entries(colors).sort(([a], [b]) => b.localeCompare(a))) {
    const match = LEGACY_SIDE.exec(id)
    if (match && match[1] === faceId) migrated[sideSurfaceId(faceId, Number(match[2]))] = color
  }
  return Object.keys(migrated).length ? migrated : undefined
}

/** Holds from old sides, mounted where they now land: on the new side for that edge, or on the panel */
function rehomed(holds: Hold[], sideHolds: SideHolds, tree: FaceTree): Hold[] {
  const resolved = resolveWallSurfaces(tree)
  return holds.map((hold) => {
    const old = sideHolds.get(hold.id)
    if (!old) return hold
    const surfaceId = resolved.byId[sideSurfaceId(old.ownerId, old.edge)] ? sideSurfaceId(old.ownerId, old.edge) : old.ownerId
    const [u, v] = surfaceLocal(resolved, surfaceId, old.world)
    return { ...hold, mount: faceMount(surfaceId), u, v }
  })
}

function surfaceLocal(resolved: ResolvedWallSurfaces, surfaceId: string, world: THREE.Vector3): Point2 {
  const { position, quaternion } = resolved.byId[surfaceId].transform
  const local = world.clone().sub(position).applyQuaternion(quaternion.clone().invert())
  return [local.x / CM_TO_M, local.y / CM_TO_M]
}

/**
 * Where a hold on one of the old triangles sat, rebuilt from the old recipe.
 * Triangle 0 ran from the edge to the front corner past its end; triangle 1
 * from the edge's start to both front corners.
 */
function legacySidePoint(
  tree: FaceTree,
  face: WallFace,
  edge: number,
  triangle: number,
  u: number,
  v: number,
  structural: { position: THREE.Vector3; quaternion: THREE.Quaternion },
): THREE.Vector3 | undefined {
  const legacy = face.shape as unknown as LegacyPanelShape
  if (edge >= face.outline.length) return undefined
  const center = outlineCentroid(face.outline)
  const up = sheetUp(tree, face.id)
  const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(up[1], -up[0], 0).normalize(), THREE.MathUtils.degToRad(legacy.tilt))
  const centerPoint = new THREE.Vector3(center[0] * CM_TO_M, center[1] * CM_TO_M, 0)
  const offset = centerPoint.clone().sub(centerPoint.clone().applyQuaternion(rotation))
  offset.z += legacy.depth * CM_TO_M
  const moved = (index: number) => {
    const [pu, pv] = face.outline[index]
    return new THREE.Vector3(
      (center[0] + (pu - center[0]) * legacy.taper) * CM_TO_M,
      (center[1] + (pv - center[1]) * legacy.taper) * CM_TO_M,
      0,
    ).applyQuaternion(rotation).add(offset)
  }
  const base = (index: number) => new THREE.Vector3(face.outline[index][0] * CM_TO_M, face.outline[index][1] * CM_TO_M, 0)
  const next = (edge + 1) % face.outline.length
  const [origin, along, third] = triangle === 0
    ? [base(edge), base(next), moved(next)]
    : [base(edge), moved(next), moved(edge)]
  const x = along.clone().sub(origin)
  const z = x.clone().cross(third.clone().sub(origin))
  if (z.lengthSq() < 1e-14) return undefined
  x.normalize()
  const y = z.normalize().clone().cross(x).normalize()
  const local = origin.add(x.multiplyScalar(u * CM_TO_M)).add(y.multiplyScalar(v * CM_TO_M))
  return faceLocalToWorld(structural, local.x / CM_TO_M, local.y / CM_TO_M, local.z)
}
