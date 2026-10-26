import * as THREE from 'three'
import { CM_TO_M, findHoldObstructions, seatedFootprintRadius, type FaceTree } from '@crimp-studio/wall-geometry'
import { holdChangesFit, withChangedHolds } from '@/pages/editor/components/WallCanvas3D/utils/holdRefit'
import { clampDiscToOutline } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import { facetUnderRay } from '@/pages/editor/components/WallCanvas3D/utils/facetHit'
import { volumeFacet, volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import type { Hold } from '../wallStore'
import type { ResizePlan } from './holdResize'
import { collisionPlacements, holdsMountedOn } from './holdMounts'

/** Far enough out along a facet's normal to start a ray outside any volume, metres */
const RAY_START = 1

/**
 * What changing some holds' models would do to the wall, the holds bolted to
 * a swapped volume included (ADR-018). Each of those is re-seated on the new
 * model's facet under it, the first one met looking back along its old facet's
 * normal, its ring kept on the flat part. One with no facet under it comes
 * off, as does one that fitted and no longer fits or clears the wall; a swap
 * to Macro, which has no flat facets, takes them all. Nothing is shrunk to
 * stay, as with a resize (ADR-019).
 */
export function planSwap(faces: FaceTree, holds: Hold[], changed: Hold[]): ResizePlan {
  const byId = new Map(holds.map((hold) => [hold.id, hold]))
  const swapped = changed.filter((hold) => hold.type === 'volume' && byId.get(hold.id)?.variant !== hold.variant)

  const reseated: Hold[] = []
  const lost: Hold[] = []
  for (const volume of swapped) {
    for (const rider of holdsMountedOn(new Set([volume.id]), holds)) {
      const moved = reseatedOn(byId.get(volume.id)!, volume, rider)
      if (moved) reseated.push(moved)
      else lost.push(rider)
    }
  }

  const next = withChangedHolds(holds, [...changed, ...reseated])
  /* Only what no longer fits comes off: a hold that already clipped is left as it was */
  const ids = reseated.map((hold) => hold.id)
  const before = findHoldObstructions(faces, collisionPlacements(holds), ids)
  const after = findHoldObstructions(faces, collisionPlacements(next), ids)
  const misfits = reseated.filter((hold) => before.get(hold.id)?.clear && !after.get(hold.id)?.clear)

  const dropped = new Set([...lost, ...misfits].map((hold) => hold.id))
  const staying = holds.filter((hold) => !dropped.has(hold.id))
  const kept = [...changed, ...reseated.filter((hold) => !dropped.has(hold.id))]
  return {
    holds: withChangedHolds(staying, kept),
    clear: changed.length > 0 && holdChangesFit(faces, staying, kept),
    blockedHoldIds: [],
    droppedHoldIds: [...dropped],
    droppedHolds: [...lost, ...misfits],
    changed: changed.length > 0,
  }
}

/** A hold on `before` moved onto the facet of `after` under the same spot, or null when it has none */
function reseatedOn(before: Hold, after: Hold, hold: Hold): Hold | null {
  if (hold.mount.kind !== 'volume') return null
  const from = volumeFacet(before, hold.mount.facet)
  if (!from) return null

  /* Both models share the volume's pose, so the volume's own frame compares them */
  const point = new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, 0).applyQuaternion(from.frame.quaternion).add(from.frame.origin)
  const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(from.frame.quaternion)
  const ray = new THREE.Ray(point.clone().addScaledVector(normal, RAY_START), normal.negate())
  const hit = facetUnderRay(ray, new THREE.Matrix4(), volumeFacets(after))
  if (!hit) return null

  const radius = hold.collisionBox ? seatedFootprintRadius(hold.collisionBox) : 0
  const landed = clampDiscToOutline(hit.u, hit.v, radius, [...hit.polygon])
  return { ...hold, mount: { kind: 'volume', volumeId: after.id, facet: hit.index }, u: landed.u, v: landed.v }
}
