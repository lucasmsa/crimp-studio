// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { ConvexHull } from 'three/addons/math/ConvexHull.js'
import { holdModelVariants, type HoldModelVariant } from '../../config/holdModelConfig.generated'
import { RETIRED_FACETS } from '@/pages/editor/config/retiredFacets'

const PUBLIC = resolve(__dirname, '../../../../../../../public')
/* Facets stay in the generator's data until mounting reads them (ADR-018 increment 3) */
const VOLUMES_JSON = resolve(__dirname, '../../../../../../../../../tools/holds/volumes.json')

/** Rounding in the exported numbers, metres */
const ROUNDING = 5e-5
/** The generator cuts every corner standing further out than this, metres */
const HULL_TOLERANCE = 0.004
/** ...unless the hull reaches this many faces first */
const HULL_MAX_FACES = 64
/**
 * Macro's rough surface reaches the face cap first; measured 5.3 to 8.4mm when
 * generated (2026-10-18). A bound, so a regenerated Macro that fits worse fails.
 */
const MACRO_OVERSHOOT = 0.009
/**
 * How deep below a facet's plane the model's surface may lie and still carry a
 * hold, metres, the generator's own bands. A facet rests on the highest point
 * over it: a Plywood one can sit up to a millimetre above its flat part on a
 * stray vertex, a Fibre one on the high points of its 2.2mm surface noise.
 */
const FACET_BAND = { plywood: 0.0015, fibre: 0.003 }
/** Share of a facet's area the model must fill on its plane: bolt and T-nut bores are holes in it */
const FACET_SUPPORT = 0.8
/** Grid the support is sampled on, metres, the same as the generator's */
const SAMPLE_SPACING = 0.004
/** Each check walks a whole model, slow on a loaded machine */
const GLB_TEST_TIMEOUT = 60_000

interface Model {
  points: THREE.Vector3[]
  triangles: THREE.Triangle[]
}

async function loadModel(path: string): Promise<Model> {
  const file = readFileSync(resolve(PUBLIC, `.${path}`))
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const gltf = await new GLTFLoader().parseAsync(data, '')
  let geometry: THREE.BufferGeometry | null = null
  gltf.scene.traverse((child) => {
    if (!geometry && (child as THREE.Mesh).isMesh) geometry = (child as THREE.Mesh).geometry
  })
  if (!geometry) throw new Error(`no mesh in ${path}`)

  const mesh = geometry as THREE.BufferGeometry
  const position = mesh.getAttribute('position')
  const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i))
  const index = mesh.getIndex()!
  const triangles = Array.from({ length: index.count / 3 }, (_, i) =>
    new THREE.Triangle(points[index.getX(i * 3)], points[index.getX(i * 3 + 1)], points[index.getX(i * 3 + 2)]))
  return { points, triangles }
}

interface Facet {
  normal: [number, number, number]
  polygon: [number, number, number][]
}

/**
 * How a facet sits on the model, over its footprint: how far the model rises
 * above the facet's plane (a hold would sink into that), and what share of the
 * footprint is model surface lying on the plane within `band` (what carries it).
 */
function facetSupport(facet: Facet, model: Model, band: number): { rise: number; support: number } {
  const normal = new THREE.Vector3(...facet.normal)
  const u = new THREE.Vector3().crossVectors(normal, Math.abs(normal.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0)).normalize()
  const w = new THREE.Vector3().crossVectors(normal, u)
  const flat = (point: THREE.Vector3) => new THREE.Vector2(point.dot(u), point.dot(w))
  const corners = facet.polygon.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const outline = corners.map(flat)
  const plane = normal.dot(corners[0])

  const inside = (p: THREE.Vector2) => {
    let sign = 0
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i]
      const b = outline[(i + 1) % outline.length]
      const side = Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x))
      if (side !== 0 && sign !== 0 && side !== sign) return false
      if (side !== 0) sign = side
    }
    return true
  }

  let rise = -Infinity
  for (const point of model.points) {
    if (inside(flat(point))) rise = Math.max(rise, normal.dot(point) - plane)
  }

  /* Sampled as the generator does: at each point, the highest triangle over it is
     the surface a hold rests on there, and a bore is a hole down to a deeper one */
  const box = new THREE.Box2().setFromPoints(outline)
  const nearby = model.triangles
    .map((triangle) => ({
      flat: [triangle.a, triangle.b, triangle.c].map(flat),
      heights: [triangle.a, triangle.b, triangle.c].map((corner) => normal.dot(corner)),
    }))
    .filter(({ flat: corners, heights }) =>
      Math.max(...heights) >= plane - 2 * band - 0.01 &&
      new THREE.Box2().setFromPoints(corners).intersectsBox(box))

  let samples = 0
  let flush = 0
  for (let x = box.min.x; x < box.max.x; x += SAMPLE_SPACING) {
    for (let y = box.min.y; y < box.max.y; y += SAMPLE_SPACING) {
      const sample = new THREE.Vector2(x, y)
      if (!inside(sample)) continue
      samples++
      let top = -Infinity
      for (const { flat: [a, b, c], heights } of nearby) {
        const v0 = b.clone().sub(a)
        const v1 = c.clone().sub(a)
        const r = sample.clone().sub(a)
        const denom = v0.x * v1.y - v1.x * v0.y
        if (Math.abs(denom) < 1e-14) continue
        const s1 = (r.x * v1.y - v1.x * r.y) / denom
        const s2 = (v0.x * r.y - r.x * v0.y) / denom
        if (s1 < -1e-9 || s2 < -1e-9 || s1 + s2 > 1 + 1e-9) continue
        top = Math.max(top, heights[0] + s1 * (heights[1] - heights[0]) + s2 * (heights[2] - heights[0]))
      }
      if (plane - top <= band) flush++
    }
  }
  return { rise, support: samples ? flush / samples : 0 }
}

/** Each hull face as an outward unit normal and offset */
function hullPlanes(hull: NonNullable<HoldModelVariant['hull']>): { normal: THREE.Vector3; offset: number }[] {
  const corners = hull.vertices.map(([x, y, z]) => new THREE.Vector3(x, y, z))
  const centre = corners.reduce((sum, corner) => sum.add(corner), new THREE.Vector3()).divideScalar(corners.length)

  return hull.faces.map((face) => {
    const ring = face.map((index) => corners[index])
    const normal = new THREE.Vector3()
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length]
      normal.x += (a.y - b.y) * (a.z + b.z)
      normal.y += (a.z - b.z) * (a.x + b.x)
      normal.z += (a.x - b.x) * (a.y + b.y)
    })
    normal.normalize()
    if (normal.dot(ring[0].clone().sub(centre)) < 0) normal.negate()
    return { normal, offset: Math.max(...ring.map((corner) => normal.dot(corner))) }
  })
}

/** How far the hull's corners stand outside the exact convex hull of the model, metres */
function cornerOvershoot(vertices: [number, number, number][], points: THREE.Vector3[]): number {
  const exact = new ConvexHull().setFromPoints(points)
  let worst = -Infinity
  for (const [x, y, z] of vertices) {
    const corner = new THREE.Vector3(x, y, z)
    for (const face of exact.faces) worst = Math.max(worst, face.normal.dot(corner) - face.constant)
  }
  return worst
}

const volumes = holdModelVariants.volume ?? []
const facetsByVariant = new Map<string, (Facet & { index: number })[]>(
  (JSON.parse(readFileSync(VOLUMES_JSON, 'utf8')) as { variant: string; facets: (Facet & { index: number })[] }[])
    .map((entry) => [entry.variant, entry.facets]),
)
const facetsOf = (model: HoldModelVariant) => facetsByVariant.get(model.variant)!
/** Two facets this close in direction and height are one flat face measured twice */
const SAME_FACE_DOT = Math.cos(THREE.MathUtils.degToRad(5))
const SAME_FACE_GAP = 0.005

/** Whether a point on a facet's plane lies inside its convex polygon */
function insideFacet(facet: Facet, point: THREE.Vector3): boolean {
  const normal = new THREE.Vector3(...facet.normal)
  const signs = facet.polygon.map((corner, index) => {
    const a = new THREE.Vector3(...corner)
    const b = new THREE.Vector3(...facet.polygon[(index + 1) % facet.polygon.length])
    return Math.sign(b.clone().sub(a).cross(point.clone().sub(a)).dot(normal))
  })
  return signs.every((sign) => sign >= 0) || signs.every((sign) => sign <= 0)
}

const centroidOf = (facet: Facet) =>
  facet.polygon.reduce((sum, corner) => sum.add(new THREE.Vector3(...corner)), new THREE.Vector3()).divideScalar(facet.polygon.length)

/** Same plane, and one's middle on the other: a hold there would belong to both */
function sharesFace(a: Facet, b: Facet): boolean {
  const normal = new THREE.Vector3(...a.normal)
  if (normal.dot(new THREE.Vector3(...b.normal)) < SAME_FACE_DOT) return false
  if (Math.abs(normal.dot(centroidOf(b)) - normal.dot(centroidOf(a))) > SAME_FACE_GAP) return false
  return insideFacet(a, centroidOf(b)) || insideFacet(b, centroidOf(a))
}

const isMacro = (model: HoldModelVariant) => model.variant.startsWith('vol_macro_')
const isFibre = (model: HoldModelVariant) => model.variant.startsWith('vol_glass_')
const byName = (name: string) => volumes.find((model) => model.variant === name)!

describe('volume collision data (ADR-018)', () => {
  it('gives every volume a hull of a few dozen faces at most', () => {
    expect(volumes.length).toBe(18)
    for (const model of volumes) {
      expect(model.hull, model.variant).toBeDefined()
      expect(model.hull!.faces.length, model.variant).toBeLessThanOrEqual(HULL_MAX_FACES)
    }
  })

  it.each(volumes.map((model) => [model.variant, model] as const))(
    '%s: the hull holds every vertex of the shipped model and fits it to the cut tolerance',
    async (_variant, model) => {
      const { points } = await loadModel(model.path)

      let outside = 0
      for (const { normal, offset } of hullPlanes(model.hull!)) {
        for (const point of points) outside = Math.max(outside, normal.dot(point) - offset)
      }
      expect(outside).toBeLessThan(ROUNDING)

      const allowed = isMacro(model) ? MACRO_OVERSHOOT : HULL_TOLERANCE
      expect(cornerOvershoot(model.hull!.vertices, points)).toBeLessThan(allowed + ROUNDING)
    },
    GLB_TEST_TIMEOUT,
  )

  it('measures a box around a volume as overshooting, so the fit check can fail', async () => {
    const { points } = await loadModel(byName('vol_tetra_tall').path)
    const box = new THREE.Box3().setFromPoints(points)
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [
      i & 1 ? box.max.x : box.min.x,
      i & 2 ? box.max.y : box.min.y,
      i & 4 ? box.max.z : box.min.z,
    ] as [number, number, number])

    expect(cornerOvershoot(corners, points)).toBeGreaterThan(0.05)
  })

  it('lists each flat face once: no two facets of a volume share a plane and overlap', () => {
    const sharing: string[] = []
    for (const model of volumes) {
      const facets = facetsOf(model)
      facets.forEach((a, i) => facets.slice(i + 1).forEach((b) => {
        if (sharesFace(a, b)) sharing.push(`${model.variant} facets ${a.index} and ${b.index}`)
      }))
    }

    expect(sharing).toEqual([])
  })

  it('has dropped every facet a saved wall is moved off, and kept the one it is moved onto', () => {
    for (const retired of RETIRED_FACETS) {
      const indices = facetsOf(byName(retired.variant)).map((facet) => facet.index)

      expect(indices, retired.variant).not.toContain(retired.facet)
      expect(indices, retired.variant).toContain(retired.keptFacet)
    }
  })

  it('leaves Macro without facets, since its surface has no flat part', () => {
    for (const model of volumes.filter(isMacro)) expect(facetsOf(model), model.variant).toEqual([])
  })

  it.each(volumes.filter((model) => !isMacro(model)).map((model) => [model.variant, model] as const))(
    '%s: every facet sits flush on the model, inside its bounds',
    async (_variant, model) => {
      const shipped = await loadModel(model.path)
      const band = isFibre(model) ? FACET_BAND.fibre : FACET_BAND.plywood
      /* A facet seated on Fibre's noise peaks can stand that far past the box at an edge */
      const bounds = new THREE.Box3().setFromPoints(shipped.points).expandByScalar(band + ROUNDING)
      expect(facetsOf(model).length).toBeGreaterThan(0)

      for (const facet of facetsOf(model)) {
        const label = `${model.variant} facet ${facet.index}`
        for (const [x, y, z] of facet.polygon) expect(bounds.containsPoint(new THREE.Vector3(x, y, z)), label).toBe(true)

        const { rise, support } = facetSupport(facet, shipped, band)
        expect(rise, label).toBeLessThan(ROUNDING)
        expect(support, label).toBeGreaterThan(FACET_SUPPORT)
      }
    },
    GLB_TEST_TIMEOUT,
  )

  it('finds no support under a facet lifted off the model, nor room under one sunk into it', async () => {
    const model = byName('vol_box')
    const shipped = await loadModel(model.path)
    const facet = facetsOf(model)[0]
    const moved = (by: number): Facet => ({
      normal: facet.normal,
      polygon: facet.polygon.map(([x, y, z]) => [
        x + facet.normal[0] * by, y + facet.normal[1] * by, z + facet.normal[2] * by,
      ] as [number, number, number]),
    })

    expect(facetSupport(moved(0.005), shipped, FACET_BAND.plywood).support).toBeLessThan(FACET_SUPPORT)
    expect(facetSupport(moved(-0.005), shipped, FACET_BAND.plywood).rise).toBeGreaterThan(ROUNDING)
  })
})
