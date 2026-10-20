import * as THREE from 'three'
import { CM_TO_M, footprintFitsOutline } from '@crimp-studio/wall-geometry'
import type { EditorMode, Hold, HoldType } from '@/stores/wallStore'
import { volumeFacets, type PlacedFacet } from './volumeFacets'
import { volumeModelMatrix } from './seatedHolds'
import { resolveWallTap } from './wallGesture'

/** Where a ray meets a volume's facet, and that facet's frame in the world */
export interface FacetHit {
  /** The facet's number, as a hold mounted on it stores it */
  index: number
  /** cm from the facet's middle along its own axes */
  u: number
  v: number
  /** World point on the facet */
  point: THREE.Vector3
  /** The facet's frame in the world: origin at its middle, +Z out of it */
  frame: { origin: THREE.Vector3; quaternion: THREE.Quaternion }
  /** Its flat part in its own frame, cm */
  polygon: PlacedFacet['polygon']
}

const NO_BOX = { halfW: 0, halfH: 0 }

/**
 * The facet a ray meets first on its flat part, measured on the facets rather
 * than the mesh: a hit on a bevel or a seen-from-behind face is no facet.
 * `model` places the volume's model frame (its scaled geometry) in the world.
 */
export function facetUnderRay(ray: THREE.Ray, model: THREE.Matrix4, facets: readonly PlacedFacet[]): FacetHit | null {
  const position = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  model.decompose(position, turn, new THREE.Vector3())

  let nearest: FacetHit | null = null
  let nearestDistance = Infinity

  for (const facet of facets) {
    const origin = facet.frame.origin.clone().applyMatrix4(model)
    const quaternion = turn.clone().multiply(facet.frame.quaternion)
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(quaternion)
    if (ray.direction.dot(normal) >= 0) continue

    const point = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin), new THREE.Vector3())
    if (!point) continue
    const distance = point.distanceTo(ray.origin)
    if (distance >= nearestDistance) continue

    const local = point.clone().sub(origin).applyQuaternion(quaternion.clone().invert())
    const u = local.x / CM_TO_M
    const v = local.y / CM_TO_M
    if (!footprintFitsOutline(facet.polygon, u, v, NO_BOX)) continue

    nearest = { index: facet.index, u, v, point, frame: { origin, quaternion }, polygon: facet.polygon }
    nearestDistance = distance
  }

  return nearest
}

/**
 * The facet of a volume under the pointer, from the volume's hit area: its
 * parent is the group that places the volume on its panel, and the volume's
 * own turn is applied on top, as its mesh applies it. Null for anything that
 * is not a volume with facets, or a pointer on no facet's flat part.
 */
export function facetUnderPointer(
  volume: Pick<Hold, 'type' | 'variant' | 'size' | 'rotation'> | undefined,
  ray: THREE.Ray,
  hitArea: THREE.Object3D,
): FacetHit | null {
  if (!volume) return null
  const facets = volumeFacets(volume)
  if (facets.length === 0) return null
  const placement = hitArea.parent
  if (!placement) return null

  placement.updateWorldMatrix(true, false)
  const turn = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(volume.rotation ?? 0))
  return facetUnderRay(ray, placement.matrixWorld.clone().multiply(turn), facets)
}

/**
 * The facet a ray meets first among the volumes bolted to the wall, and how
 * far along the ray: a carried hold goes onto it when nothing is nearer.
 * Each volume is placed from its panel's world frame, so this needs no mesh.
 */
export function facetOnWallUnderRay(
  ray: THREE.Ray,
  holds: readonly Hold[],
  panelWorldOf: (faceId: string) => THREE.Matrix4 | undefined,
): { volumeId: string; hit: FacetHit; distance: number } | null {
  let nearest: { volumeId: string; hit: FacetHit; distance: number } | null = null

  for (const volume of holds) {
    if (volume.type !== 'volume' || volume.mount.kind !== 'face') continue
    const facets = volumeFacets(volume)
    const panelWorld = facets.length > 0 ? panelWorldOf(volume.mount.faceId) : undefined
    if (!panelWorld) continue

    const hit = facetUnderRay(ray, volumeModelMatrix(volume, panelWorld), facets)
    const distance = hit ? hit.point.distanceTo(ray.origin) : Infinity
    if (hit && distance < (nearest?.distance ?? Infinity)) nearest = { volumeId: volume.id, hit, distance }
  }

  return nearest
}

interface PlacingState {
  editorMode: EditorMode
  selectedHoldType: HoldType
  selectedHoldIds: string[]
  placedHoldId: string | null
}

/**
 * Whether a click on a volume's facet would bolt a hold to it: the same rule
 * as a click on a panel, for any type but a volume, which never sits on one
 */
export function placesOnFacets(state: PlacingState): boolean {
  if (state.selectedHoldType === 'volume') return false
  const tap = resolveWallTap({ mode: state.editorMode, selectedHoldIds: state.selectedHoldIds, placedHoldId: state.placedHoldId, hitFaceId: '' })
  return tap === 'place'
}
