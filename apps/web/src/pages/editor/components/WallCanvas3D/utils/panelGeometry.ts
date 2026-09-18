import * as THREE from 'three'
import type { FaceTransform, Point2, WallFace } from '@crimp-studio/wall-geometry'
import { CM_TO_M, WALL_DEPTH, faceLocalToWorld, outlineCentroid } from '@crimp-studio/wall-geometry'

/**
 * A panel as plywood: its outline at the surface, z = 0 in the face frame,
 * extruded backwards through the sheet's thickness. Built in the face frame
 * itself, so a pointer hit converts to face coordinates with no offset. The
 * extrusion leaves metre-space UVs, which the plywood tile is laid over.
 */
export function panelGeometry(outline: Point2[]): THREE.ExtrudeGeometry {
  const geometry = new THREE.ExtrudeGeometry(panelShape(outline), {
    depth: WALL_DEPTH,
    bevelEnabled: false,
  })
  geometry.translate(0, 0, -WALL_DEPTH)
  return geometry
}

/** The outline as a flat shape in metres, for surfaces drawn on the panel */
export function panelShape(outline: Point2[]): THREE.Shape {
  return new THREE.Shape(outline.map(([u, v]) => new THREE.Vector2(u * CM_TO_M, v * CM_TO_M)))
}

/** The fixed section center and moved front center, expressed in the front frame. */
export function panelDepthCue(
  owner: WallFace,
  structural: FaceTransform,
  front: FaceTransform,
): [THREE.Vector3, THREE.Vector3] | null {
  if (!owner.shape || Math.abs(owner.shape.depth) < 1e-6) return null
  const [u, v] = outlineCentroid(owner.outline)
  const fixed = faceLocalToWorld(structural, u, v)
    .sub(front.position).applyQuaternion(front.quaternion.clone().invert())
  return [fixed, new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, 0)]
}
