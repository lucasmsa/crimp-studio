import * as THREE from 'three'

/** One finish texture tile covers this much hold surface, in metres */
export const FINISH_TILE_M = 0.12

/**
 * How far a face must turn upward, in the hold's own frame, to count as the
 * grip side. Hold frames put +Y up the wall, so a face whose normal climbs past
 * this is one a hand lands on; turning the hold turns the grip side with it.
 */
export const GRIP_NORMAL_Y = 0.35

export interface SurfaceGeometry {
  /** Every triangle, with UVs, so the hold keeps its full shape for picking */
  full: THREE.BufferGeometry
  /** Only the upward-facing triangles, for layers that belong on the grip side */
  grip: THREE.BufferGeometry
}

/**
 * The hold's geometry with UVs a finish texture can sample.
 *
 * Hold models come from print STLs and carry no UVs, so each triangle is
 * projected onto the plane its face normal points at most (box projection) in
 * the hold's local frame, scaled by FINISH_TILE_M so a texture keeps its real
 * size on a jug and a volume alike. Triangles are unshared so neighbours that
 * project onto different planes do not drag each other's UVs. The smooth
 * vertex normals are kept, so toon shading bands exactly as on the plain hold.
 */
export function buildSurfaceGeometry(source: THREE.BufferGeometry): SurfaceGeometry {
  const flat = source.index ? source.toNonIndexed() : source
  const positions = flat.getAttribute('position')
  const normals = flat.getAttribute('normal')
  const triangleCount = positions.count / 3

  const full = { position: [] as number[], normal: [] as number[], uv: [] as number[] }
  const grip = { position: [] as number[], normal: [] as number[], uv: [] as number[] }
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const faceNormal = new THREE.Vector3()

  for (let triangle = 0; triangle < triangleCount; triangle += 1) {
    const first = triangle * 3
    a.fromBufferAttribute(positions, first)
    b.fromBufferAttribute(positions, first + 1)
    c.fromBufferAttribute(positions, first + 2)
    THREE.Triangle.getNormal(a, b, c, faceNormal)
    const project = projectionFor(faceNormal)
    const onGripSide = faceNormal.y > GRIP_NORMAL_Y

    for (const [index, vertex] of [a, b, c].entries()) {
      const [u, v] = project(vertex)
      for (const target of onGripSide ? [full, grip] : [full]) {
        target.position.push(vertex.x, vertex.y, vertex.z)
        if (normals) target.normal.push(normals.getX(first + index), normals.getY(first + index), normals.getZ(first + index))
        target.uv.push(u / FINISH_TILE_M, v / FINISH_TILE_M)
      }
    }
  }

  if (flat !== source) flat.dispose()
  return { full: toGeometry(full), grip: toGeometry(grip) }
}

/** The hold's larger on-wall dimension in metres, which sizes its chalk */
export function measureFootprint(geometry: THREE.BufferGeometry): number {
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const size = geometry.boundingBox!.getSize(new THREE.Vector3())
  return Math.max(size.x, size.y)
}

function projectionFor(normal: THREE.Vector3): (vertex: THREE.Vector3) => [number, number] {
  const x = Math.abs(normal.x)
  const y = Math.abs(normal.y)
  const z = Math.abs(normal.z)
  if (x >= y && x >= z) return (vertex) => [vertex.z, vertex.y]
  if (y >= z) return (vertex) => [vertex.x, vertex.z]
  return (vertex) => [vertex.x, vertex.y]
}

function toGeometry(arrays: { position: number[]; normal: number[]; uv: number[] }): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(arrays.position, 3))
  if (arrays.normal.length) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(arrays.normal, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(arrays.uv, 2))
  return geometry
}
