import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Inverted-hull outline geometry: vertices displaced along smoothed normals
 * by a world-unit thickness.
 *
 * Scaling a hull about the origin breaks on flat-shaded meshes (uneven rims,
 * cracks at sharp edges). Instead: strip to positions only so welding ignores
 * split per-face normals, weld, average the normals, and bake the offset.
 * One uniform stroke on any geometry, no shader.
 */
export interface OutlineOptions {
  /**
   * Floor for displaced z values, for wall-mounted meshes (base at their
   * lowest z). Base-rim normals point outward AND backward, so the displaced
   * hull dips behind the wall plane, the wall depth-wins, and the stroke
   * detaches from the silhouette at glancing angles.
   */
  minZ?: number
}

/** How close to the lowest z a corner must be to count as on the base */
const BASE_PLANE_EPSILON = 1e-4

export function createOutlineGeometry(
  source: THREE.BufferGeometry,
  thickness: number,
  { minZ }: OutlineOptions = {},
): THREE.BufferGeometry {
  const bare = new THREE.BufferGeometry()
  bare.setAttribute('position', source.getAttribute('position').clone())
  if (source.index) bare.setIndex(source.index.clone())

  const welded = mergeVertices(bare, 1e-4)
  const mounted = minZ !== undefined
  if (mounted) computeNormalsAboveBase(welded)
  else welded.computeVertexNormals()

  const positions = welded.getAttribute('position') as THREE.BufferAttribute
  const normals = welded.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i) + normals.getZ(i) * thickness
    positions.setXYZ(
      i,
      positions.getX(i) + normals.getX(i) * thickness,
      positions.getY(i) + normals.getY(i) * thickness,
      mounted ? Math.max(minZ, z) : z,
    )
  }
  positions.needsUpdate = true

  return welded
}

/**
 * Area-weighted vertex normals that skip faces lying in the base plane.
 *
 * A mounted mesh's base is pressed against the wall and never seen, but it is
 * the largest face, so it tipped every rim normal toward -z and the stroke
 * along the base thinned to nothing (remeshed volumes worst, whose flattened
 * base is many small folded triangles). A vertex touching only base faces
 * gets a zero normal and stays put.
 */
function computeNormalsAboveBase(geometry: THREE.BufferGeometry): void {
  const positions = geometry.getAttribute('position')
  const index = geometry.index!.array
  geometry.computeBoundingBox()
  const baseZ = geometry.boundingBox!.min.z + BASE_PLANE_EPSILON

  const sums = new Float32Array(positions.count * 3)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let f = 0; f < index.length; f += 3) {
    const corners = [index[f], index[f + 1], index[f + 2]]
    if (corners.every((i) => positions.getZ(i) <= baseZ)) continue

    a.fromBufferAttribute(positions, corners[0])
    b.fromBufferAttribute(positions, corners[1])
    c.fromBufferAttribute(positions, corners[2])
    const faceNormal = c.sub(b).cross(a.sub(b))
    for (const i of corners) {
      sums[i * 3] += faceNormal.x
      sums[i * 3 + 1] += faceNormal.y
      sums[i * 3 + 2] += faceNormal.z
    }
  }

  const normal = new THREE.Vector3()
  for (let i = 0; i < positions.count; i++) {
    normal.fromArray(sums, i * 3).normalize()
    normal.toArray(sums, i * 3)
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(sums, 3))
}
