import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CM_TO_M, outlineArea } from '@crimp-studio/wall-geometry'
import { getModelVariant } from '../holdModels'
import { volumeFacet, volumeFacets } from '../volumeFacets'

const volume = (variant: string | undefined, size = 10) => ({ type: 'volume' as const, variant, size })

describe('volumeFacets', () => {
  it('lists every flat facet a Plywood volume has', () => {
    expect(volumeFacets(volume('vol_tetra_squat')).map((facet) => facet.index)).toEqual([0, 1, 2, 3, 4])
  })

  it('offers nothing on a Macro volume, which has no flat facets', () => {
    expect(volumeFacets(volume('vol_macro_tetra_squat'))).toEqual([])
  })

  it('offers nothing on a hold that is not a modelled volume', () => {
    expect(volumeFacets(volume(undefined))).toEqual([])
    expect(volumeFacets({ type: 'jug', variant: 'ch1_xs', size: 10 })).toEqual([])
  })

  it('finds a facet by the number it was measured under, gaps and all', () => {
    expect(volumeFacet(volume('vol_tetra_ridge'), 3)?.index).toBe(3)
    expect(volumeFacet(volume('vol_tetra_ridge'), 2)).toBeUndefined()
  })

  it('lays each facet frame on its measured plane, facing out along its normal', () => {
    const model = getModelVariant('volume', 'vol_glass_ramp')!

    for (const facet of volumeFacets(volume('vol_glass_ramp'))) {
      const measured = model.facets!.find((entry) => entry.index === facet.index)!
      const out = new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion)

      expect(out.dot(new THREE.Vector3(...measured.normal).normalize())).toBeCloseTo(1, 6)
      /* Every corner of the flat part comes back where it was measured, to the
         hundredth of a millimetre the data is rounded to */
      for (const [u, v] of facet.polygon) {
        const corner = new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, 0).applyQuaternion(facet.frame.quaternion).add(facet.frame.origin)
        const nearest = Math.min(...measured.polygon.map((point) => corner.distanceTo(new THREE.Vector3(...point))))
        expect(nearest).toBeLessThan(1e-5)
      }
    }
  })

  it('winds every flat part counter-clockwise, as the fit test reads an outline', () => {
    for (const variant of ['vol_tetra_tall', 'vol_box', 'vol_glass_rail_long']) {
      for (const facet of volumeFacets(volume(variant))) {
        expect(outlineArea(facet.polygon)).toBeGreaterThan(0)
      }
    }
  })

  it('scales with the volume, as its geometry does', () => {
    const small = volumeFacet(volume('vol_box', 10), 0)!
    const large = volumeFacet(volume('vol_box', 20), 0)!

    expect(large.frame.origin.length()).toBeCloseTo(small.frame.origin.length() * 2, 6)
    expect(large.polygon[0][0]).toBeCloseTo(small.polygon[0][0] * 2, 6)
  })
})
