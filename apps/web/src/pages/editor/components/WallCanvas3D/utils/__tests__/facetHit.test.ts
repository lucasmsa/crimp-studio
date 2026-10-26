import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { faceMount } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { facetOnWallUnderRay, facetUnderPointer, facetUnderRay, placesOnFacets } from '../facetHit'
import { volumeFacets, type PlacedFacet } from '../volumeFacets'
import { volumeModelMatrix } from '../seatedHolds'

/* A 60cm box volume 20cm deep: its top facing out of the wall, and its +X side */
const top: PlacedFacet = {
  index: 4,
  frame: { origin: new THREE.Vector3(0, 0, 0.2), quaternion: new THREE.Quaternion() },
  polygon: [[-25, -25], [25, -25], [25, 25], [-25, 25]],
}
const side: PlacedFacet = {
  index: 7,
  frame: {
    origin: new THREE.Vector3(0.3, 0, 0.1),
    quaternion: new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
    ),
  },
  polygon: [[-25, -8], [25, -8], [25, 8], [-25, 8]],
}
const facets = [top, side]

/** A ray from in front of the wall at (x, y), looking straight at it */
const straightOn = (x: number, y: number) => new THREE.Ray(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1))

describe('facetUnderRay', () => {
  it('finds the facet a ray meets on its flat part, and where on it in cm from its middle', () => {
    const hit = facetUnderRay(straightOn(0.1, -0.05), new THREE.Matrix4(), facets)

    expect(hit?.index).toBe(4)
    expect(hit?.u).toBeCloseTo(10, 6)
    expect(hit?.v).toBeCloseTo(-5, 6)
    expect(hit?.point.z).toBeCloseTo(0.2, 6)
  })

  it('misses where the ray crosses the plane outside the flat part, on a bevel or past the volume', () => {
    expect(facetUnderRay(straightOn(0.27, 0), new THREE.Matrix4(), [top])).toBeNull()
  })

  it('takes the nearer facet when a ray crosses two flat parts', () => {
    const lower: PlacedFacet = { ...top, index: 9, frame: { ...top.frame, origin: new THREE.Vector3(0, 0, 0.1) } }

    expect(facetUnderRay(straightOn(0, 0), new THREE.Matrix4(), [lower, top])?.index).toBe(4)
  })

  it('finds a side facet from the side', () => {
    const ray = new THREE.Ray(new THREE.Vector3(2, 0, 0.12), new THREE.Vector3(-1, 0, 0))

    expect(facetUnderRay(ray, new THREE.Matrix4(), facets)?.index).toBe(7)
  })

  it('ignores a facet seen from behind', () => {
    const fromInside = new THREE.Ray(new THREE.Vector3(0, 0, 0.1), new THREE.Vector3(0, 0, 1))

    expect(facetUnderRay(fromInside, new THREE.Matrix4(), [top])).toBeNull()
  })

  it('follows the volume where it stands and how it is turned', () => {
    const model = new THREE.Matrix4().compose(
      new THREE.Vector3(2, 3, 0),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2),
      new THREE.Vector3(1, 1, 1),
    )

    /* Turned a quarter, the top's +x runs up the wall: 10cm along it is 10cm up */
    const hit = facetUnderRay(straightOn(2, 3.1), model, facets)

    expect(hit?.index).toBe(4)
    expect(hit?.u).toBeCloseTo(10, 6)
    expect(hit?.v).toBeCloseTo(0, 6)
    expect(new THREE.Vector3(1, 0, 0).applyQuaternion(hit!.frame.quaternion).y).toBeCloseTo(1, 6)
    expect(hit!.frame.origin.distanceTo(new THREE.Vector3(2, 3, 0.2))).toBeLessThan(1e-9)
  })
})

describe('facetUnderPointer', () => {
  /** A hit area under a group standing the volume at (x, y) on a flat panel, sunk as a mesh is */
  function hitAreaAt(x: number, y: number) {
    const placement = new THREE.Group()
    placement.position.set(x, y, -0.002)
    const hitArea = new THREE.Mesh()
    placement.add(hitArea)
    return hitArea
  }
  const box = { type: 'volume' as const, variant: 'vol_box', size: 10 }

  it('finds a box volume top under a pointer straight in front of the volume', () => {
    const hit = facetUnderPointer(box, straightOn(1, 2), hitAreaAt(1, 2))

    expect(hit).not.toBeNull()
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(hit!.frame.quaternion).z).toBeGreaterThan(0.99)
  })

  it('finds nothing on a Macro volume or a hold that is not a volume', () => {
    expect(facetUnderPointer({ ...box, variant: 'vol_macro_box' }, straightOn(1, 2), hitAreaAt(1, 2))).toBeNull()
    expect(facetUnderPointer({ type: 'jug', variant: 'ch1_xs', size: 10 }, straightOn(1, 2), hitAreaAt(1, 2))).toBeNull()
  })

  it('turns with the volume, as its mesh does', () => {
    const turned = facetUnderPointer({ ...box, rotation: 90 }, straightOn(1, 2.05), hitAreaAt(1, 2))
    const level = facetUnderPointer(box, straightOn(1.05, 2), hitAreaAt(1, 2))

    expect(turned!.index).toBe(level!.index)
    expect(turned!.u).toBeCloseTo(level!.u, 6)
    expect(turned!.v).toBeCloseTo(level!.v, 6)
  })
})

describe('placesOnFacets', () => {
  const placing = { editorMode: 'holds' as const, selectedHoldType: 'crimp' as const, selectedHoldIds: [] as string[], placedHoldId: null }

  it('places where a click on the wall would', () => {
    expect(placesOnFacets(placing)).toBe(true)
    expect(placesOnFacets({ ...placing, selectedHoldIds: ['a'], placedHoldId: 'a' })).toBe(true)
  })

  it('does not where a click would deselect, or with another tool, or with a volume armed', () => {
    expect(placesOnFacets({ ...placing, selectedHoldIds: ['a'] })).toBe(false)
    expect(placesOnFacets({ ...placing, editorMode: 'select' })).toBe(false)
    expect(placesOnFacets({ ...placing, selectedHoldType: 'volume' })).toBe(false)
  })
})

describe('facetOnWallUnderRay', () => {
  const volume = (id: string, u: number, v: number, variant = 'vol_box') =>
    ({ id, type: 'volume', variant, mount: faceMount('face'), u, v, size: 10 }) as Hold
  const crimp = { id: 'crimp', type: 'crimp', mount: faceMount('face'), u: 0, v: 0, size: 10 } as Hold
  const panel = new THREE.Matrix4()
  const outward = (facet: PlacedFacet) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z

  /** A ray straight at the middle of a volume's most outward facet */
  const atTopOf = (volumeHold: Hold) => {
    const top = volumeFacets(volumeHold).reduce((best, facet) => (outward(facet) > outward(best) ? facet : best))
    const point = top.frame.origin.clone().applyMatrix4(volumeModelMatrix(volumeHold, panel))
    return { ray: new THREE.Ray(point.clone().setZ(5), new THREE.Vector3(0, 0, -1)), index: top.index }
  }

  it('finds the volume and facet the ray meets, placing each volume from its panel', () => {
    const right = volume('right', 200, 100)
    const { ray, index } = atTopOf(right)

    const found = facetOnWallUnderRay(ray, [crimp, volume('left', 50, 100), right], () => panel)

    expect(found?.volumeId).toBe('right')
    expect(found?.hit.index).toBe(index)
    expect(found?.distance).toBeGreaterThan(0)
  })

  it('finds nothing on a Macro volume, beside a volume, or on a panel it cannot place', () => {
    const box = volume('box', 200, 100)
    const { ray } = atTopOf(box)
    const beside = new THREE.Ray(new THREE.Vector3(1.2, 1, 5), new THREE.Vector3(0, 0, -1))

    expect(facetOnWallUnderRay(ray, [volume('macro', 200, 100, 'vol_macro_box')], () => panel)).toBeNull()
    expect(facetOnWallUnderRay(beside, [box], () => panel)).toBeNull()
    expect(facetOnWallUnderRay(ray, [box], () => undefined)).toBeNull()
  })
})
