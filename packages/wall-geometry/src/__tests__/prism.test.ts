import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { boxPrism, convexPolyhedron, polygonPrism, prismsIntersect } from '../prism'

const upright = new THREE.Quaternion()

const boxAt = (x: number, y: number, z: number, half = 0.5, quaternion = upright) =>
  boxPrism(new THREE.Vector3(x, y, z), quaternion, new THREE.Vector3(half, half, half))

const rotated = (degrees: number, axis: THREE.Vector3) =>
  new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(degrees))

const flatFrame = { position: new THREE.Vector3(), quaternion: upright }

describe('prismsIntersect', () => {
  it('finds a box overlapping itself', () => {
    expect(prismsIntersect(boxAt(0, 0, 0), boxAt(0, 0, 0))).toBe(true)
  })

  it('separates boxes that are clear of each other', () => {
    expect(prismsIntersect(boxAt(0, 0, 0), boxAt(3, 0, 0))).toBe(false)
  })

  it('counts a requested gap as contact, which is how holds keep their room', () => {
    const apart = () => [boxAt(0, 0, 0), boxAt(1.02, 0, 0)] as const

    expect(prismsIntersect(...apart(), 0)).toBe(false)
    expect(prismsIntersect(...apart(), 0.05)).toBe(true)
  })

  it('reads orientation, not just position', () => {
    /* A slab standing in the way of a corner: axis aligned it clears, turned
       45 degrees its corner reaches across */
    const slab = boxPrism(new THREE.Vector3(0.7, 0, 0), upright, new THREE.Vector3(0.05, 1, 1))
    const turned = boxPrism(
      new THREE.Vector3(0.7, 0, 0),
      rotated(45, new THREE.Vector3(0, 1, 0)),
      new THREE.Vector3(0.05, 1, 1),
    )
    const wall = boxAt(0, 0, 0, 0.5)

    expect(prismsIntersect(wall, slab)).toBe(false)
    expect(prismsIntersect(wall, turned)).toBe(true)
  })

  it('catches an overlap that no face normal separates', () => {
    /* Two thin plates crossed like an X: every face normal of each plate finds
       the other spread across it, and only an edge cross product tells them
       apart. This is the case a naive axis test gets wrong. */
    const flat = boxPrism(new THREE.Vector3(0, 0, 0), upright, new THREE.Vector3(1, 1, 0.02))
    const crossed = boxPrism(
      new THREE.Vector3(0, 0, 0),
      rotated(90, new THREE.Vector3(1, 0, 0)),
      new THREE.Vector3(1, 1, 0.02),
    )

    expect(prismsIntersect(flat, crossed)).toBe(true)
  })

  it('knows where a triangular panel is not, which a bounding box would not', () => {
    /* A 2m right triangle of plywood. A hold sitting in the cut-away corner is
       inside the triangle's bounding box and outside the triangle */
    const panel = polygonPrism(
      [
        [0, 0],
        [200, 0],
        [0, 200],
      ],
      0.08,
      flatFrame,
    )
    const inTheCorner = boxAt(1.7, 1.7, 0.05, 0.1)
    const onThePlywood = boxAt(0.3, 0.3, 0.05, 0.1)

    expect(prismsIntersect(panel, inTheCorner)).toBe(false)
    expect(prismsIntersect(panel, onThePlywood)).toBe(true)
  })

  it('treats a touching hold as touching, so a tolerance can let it through', () => {
    /* A hold whose back sits exactly on the surface: contact, not penetration */
    const panel = polygonPrism(
      [
        [0, 0],
        [200, 0],
        [200, 200],
        [0, 200],
      ],
      0.08,
      flatFrame,
    )
    const bolted = boxAt(1, 1, 0.1, 0.1)

    expect(prismsIntersect(panel, bolted, 0)).toBe(true)
    expect(prismsIntersect(panel, bolted, -0.001)).toBe(false)
  })
})

/** A unit cube as a polyhedron, faces wound both ways to show winding does not matter */
const CUBE_FACES = [
  [0, 1, 2, 3],
  [7, 6, 5, 4],
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
]

const cubeAt = (x: number, y: number, z: number, half = 0.5, quaternion = upright) => {
  const corners = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
  ].map(([cx, cy, cz]) =>
    new THREE.Vector3(cx * half, cy * half, cz * half).applyQuaternion(quaternion).add(new THREE.Vector3(x, y, z)),
  )
  return convexPolyhedron(corners, CUBE_FACES)
}

const TETRA_FACES = [
  [0, 2, 1],
  [0, 1, 3],
  [1, 2, 3],
  [2, 0, 3],
]

/**
 * A tetrahedron standing on the plane z = 0: a right triangle of base whose
 * long edge runs from (1, 0) to (0, 1), and its peak over the right angle. Its
 * bounding box is the unit cube, most of which is air beside the slope.
 */
const tetra = (dx = 0) =>
  convexPolyhedron(
    [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]].map(([x, y, z]) => new THREE.Vector3(x + dx, y, z)),
    TETRA_FACES,
  )

describe('convexPolyhedron', () => {
  it('answers like a box when it is one, placement by placement', () => {
    const turn = rotated(30, new THREE.Vector3(1, 1, 0).normalize())
    const probes = [
      [0, 0, 0], [0.9, 0, 0], [1.05, 0, 0], [0.8, 0.8, 0], [0.75, 0.75, 0.75], [0.9, 0.9, 0.9], [3, 0, 0],
    ]

    for (const [x, y, z] of probes) {
      for (const quaternion of [upright, turn]) {
        for (const gap of [0, 0.05, -0.001]) {
          expect(prismsIntersect(cubeAt(0, 0, 0), cubeAt(x, y, z, 0.5, quaternion), gap))
            .toBe(prismsIntersect(boxAt(0, 0, 0), boxAt(x, y, z, 0.5, quaternion), gap))
        }
      }
    }
  })

  it('leaves the air beside a slope free, which its bounding box does not', () => {
    const besideTheSlope = boxAt(0.8, 0.8, 0.15, 0.1)

    expect(prismsIntersect(tetra(), besideTheSlope)).toBe(false)
    /* Negative control: the box a volume used to collide as takes that spot */
    expect(prismsIntersect(boxAt(0.5, 0.5, 0.5, 0.5), besideTheSlope)).toBe(true)
  })

  it('still finds a box pushed into the slope', () => {
    expect(prismsIntersect(tetra(), boxAt(0.4, 0.4, 0.15, 0.1))).toBe(true)
  })

  it('tells a distant polyhedron apart by its bounding sphere, and a near one by its axes', () => {
    const far = boxAt(5, 5, 5, 0.1)
    expect(tetra().bound).toBeDefined()
    expect(prismsIntersect(tetra(), far)).toBe(false)
    expect(prismsIntersect(far, tetra())).toBe(false)
    /* Inside the sphere but clear of the slope: the axes still have the last word */
    expect(prismsIntersect(boxAt(0.8, 0.8, 0.15, 0.1), tetra())).toBe(false)
    expect(prismsIntersect(boxAt(0.4, 0.4, 0.15, 0.1), tetra())).toBe(true)
  })

  it('separates two polyhedra only when they are clear', () => {
    expect(prismsIntersect(tetra(), tetra(0.5))).toBe(true)
    expect(prismsIntersect(tetra(), tetra(1.2))).toBe(false)
  })
})
