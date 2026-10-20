import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, discFitsOutline, faceMount, seatedFootprintRadius } from '@crimp-studio/wall-geometry'
import type { Hold } from '../wallStore'
import { planResize, sizeAtStep, sizeStepOf, snappedSize, steppedSize } from '../utils/holdResize'
import { planFacetPlacement, planFittedFacetPlacement } from '../utils/holdPlacement'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { MAX_HOLD_SIZE, MIN_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'

const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId

const jug = (id: string, u: number, v: number, size = 10): Hold =>
  ({ id, type: 'jug', variant: 'ch1_xs', mount: faceMount(ROOT), u, v, size, collisionBox: measureHoldFootprint('jug', 'ch1_xs', size) })
const volume = (id: string, variant: string, u = 150, v = 250, size = 10): Hold =>
  ({ id, type: 'volume', variant, mount: faceMount(ROOT), u, v, size, collisionBox: measureHoldFootprint('volume', variant, size) })
const crimpOn = (id: string, volumeId: string, facet: number, u = 0, v = 0, size = 10): Hold =>
  ({ id, type: 'crimp', variant: 'bh_5x5_01', mount: { kind: 'volume', volumeId, facet }, u, v, size, collisionBox: measureHoldFootprint('crimp', 'bh_5x5_01', size) })

/** The facet that faces most squarely out of the wall */
function topFacet(variant: string, size = 10) {
  const facets = volumeFacets({ type: 'volume', variant, size })
  const outward = (facet: (typeof facets)[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
  return facets.reduce((best, facet) => (outward(facet) > outward(best) ? facet : best))
}

describe('resize steps (ADR-019)', () => {
  it('runs from a third of the default to three times it in 12 steps each way, the default a whole step', () => {
    expect(sizeAtStep(0)).toBe(10)
    expect(sizeAtStep(-12)).toBeCloseTo(MIN_HOLD_SIZE, 12)
    expect(sizeAtStep(12)).toBeCloseTo(MAX_HOLD_SIZE, 12)
    expect(sizeAtStep(1) / sizeAtStep(0)).toBeCloseTo(1.0959, 4)
  })

  it('steps a size and holds it at the ends', () => {
    expect(steppedSize(10, 1)).toBeCloseTo(10.959, 3)
    expect(steppedSize(10, -1)).toBeCloseTo(9.125, 3)
    expect(steppedSize(MAX_HOLD_SIZE, 1)).toBeCloseTo(MAX_HOLD_SIZE, 12)
    expect(steppedSize(MIN_HOLD_SIZE, -1)).toBeCloseTo(MIN_HOLD_SIZE, 12)
  })

  it('snaps any size to its nearest step, so a dragged handle only ever shows step sizes', () => {
    expect(snappedSize(10.4)).toBe(10)
    expect(snappedSize(10.6)).toBeCloseTo(sizeAtStep(1), 12)
    expect(sizeStepOf(1000)).toBe(12)
  })
})

describe('planResize (ADR-019)', () => {
  it('grows a hold around its middle where there is room', () => {
    const holds = [jug('a', 150, 250)]

    const plan = planResize(FACES, holds, new Map([['a', sizeAtStep(3)]]))

    const grown = plan.holds[0]
    expect(plan.clear).toBe(true)
    expect(grown.size).toBeCloseTo(sizeAtStep(3), 12)
    expect([grown.u, grown.v]).toEqual([150, 250])
    expect(grown.collisionBox!.halfW).toBeGreaterThan(holds[0].collisionBox!.halfW)
  })

  it('is not clear when the grown hold would reach a neighbour, and names it', () => {
    const holds = [jug('a', 150, 250), jug('b', 175, 250)]

    const plan = planResize(FACES, holds, new Map([['a', sizeAtStep(12)]]))

    expect(plan.clear).toBe(false)
    expect(plan.blockedHoldIds).toEqual(['b'])
  })

  it('pulls a grown hold back onto its panel at the edge', () => {
    const holds = [jug('a', 10, 250)]

    const plan = planResize(FACES, holds, new Map([['a', sizeAtStep(12)]]))

    expect(plan.holds[0].u).toBeGreaterThanOrEqual(plan.holds[0].collisionBox!.halfW - 1e-6)
  })

  it('changes nothing for a size it already has', () => {
    const holds = [jug('a', 150, 250)]

    expect(planResize(FACES, holds, new Map([['a', 10]]))).toMatchObject({ holds, changed: false, clear: true })
  })

  it('carries a volume\'s holds to the same spot on the grown facet', () => {
    const facet = topFacet('vol_box')
    const holds = [volume('box', 'vol_box'), crimpOn('c', 'box', facet.index, 2, -1)]

    const plan = planResize(FACES, holds, new Map([['box', sizeAtStep(3)]]))

    const ratio = sizeAtStep(3) / 10
    const rider = plan.holds.find((hold) => hold.id === 'c')!
    expect(plan.clear).toBe(true)
    expect(plan.droppedHoldIds).toEqual([])
    expect(rider.u).toBeCloseTo(2 * ratio, 9)
    expect(rider.v).toBeCloseTo(-1 * ratio, 9)
    expect(rider.size).toBe(10)
  })

  it('takes off the holds a shrunk volume\'s facets no longer fit, and keeps the rest', () => {
    const facet = topFacet('vol_box')
    const holds = [
      volume('one', 'vol_box', 80, 250),
      volume('two', 'vol_box', 220, 250),
      crimpOn('big', 'one', facet.index, 0, 0),
      crimpOn('small', 'two', facet.index, 0, 0, sizeAtStep(-12)),
    ]

    const plan = planResize(FACES, holds, new Map([['one', sizeAtStep(-6)], ['two', sizeAtStep(-6)]]))

    expect(plan.clear).toBe(true)
    expect(plan.droppedHoldIds).toEqual(['big'])
    expect(plan.holds.map((hold) => hold.id)).toEqual(['one', 'two', 'small'])
  })

  it('keeps a hold that already did not fit its facet before the resize, rather than taking it off for it', () => {
    const facet = topFacet('vol_box')
    /* Over the facet's edge from the start, as a loaded wall or a mesh measured a hair wide can leave one */
    const holds = [volume('box', 'vol_box'), crimpOn('over', 'box', facet.index, 15, 0)]

    const plan = planResize(FACES, holds, new Map([['box', sizeAtStep(2)]]))

    expect(plan.droppedHoldIds).toEqual([])
    expect(plan.holds.map((hold) => hold.id)).toEqual(['box', 'over'])
  })

  it('is not clear when the grown volume would reach a hold beside it', () => {
    const holds = [volume('box', 'vol_box', 150, 250), jug('near', 150, 300)]

    const plan = planResize(FACES, holds, new Map([['box', sizeAtStep(6)]]))

    expect(plan.clear).toBe(false)
    expect(plan.blockedHoldIds).toContain('near')
  })
})

describe('shrinking to fit a facet (ADR-019)', () => {
  const crimpAt = (size: number) => measureHoldFootprint('crimp', 'bh_5x5_01', size)
  const wall = { faces: FACES, holds: [volume('squat', 'vol_tetra_squat')] }
  const facets = volumeFacets({ type: 'volume', variant: 'vol_tetra_squat', size: 10 })

  it('places a crimp on a Plywood SQUAT face that refused it at its own size, shrunk until its ring fits', () => {
    const refusedBefore = facets.filter((facet) => !planFacetPlacement(wall, 'squat', facet.index, 0, 0, crimpAt(10))!.fits)
    expect(refusedBefore.length).toBeGreaterThan(0)

    for (const facet of refusedBefore) {
      const plan = planFittedFacetPlacement(wall, 'squat', facet.index, 0, 0, crimpAt, 10)!

      expect(plan.fits).toBe(true)
      expect(plan.size).toBeLessThan(10)
      expect(plan.size).toBeGreaterThanOrEqual(MIN_HOLD_SIZE - 1e-9)
      expect(discFitsOutline(facet.polygon, plan.u, plan.v, seatedFootprintRadius(plan.collisionBox))).toBe(true)
      /* The largest that fits: one step up does not */
      const larger = crimpAt(steppedSize(plan.size, 1))
      if (plan.size < 10) {
        const up = planFacetPlacement(wall, 'squat', facet.index, 0, 0, larger)!
        expect(discFitsOutline(facet.polygon, up.u, up.v, seatedFootprintRadius(larger))).toBe(false)
      }
    }
  })

  it('keeps its size on a face with room for it', () => {
    const roomy = facets.find((facet) => planFacetPlacement(wall, 'squat', facet.index, 0, 0, crimpAt(10))!.fits)!

    expect(planFittedFacetPlacement(wall, 'squat', roomy.index, 0, 0, crimpAt, 10)!.size).toBe(10)
  })

  it('is red where it runs into a hold, without shrinking for it', () => {
    const facet = topFacet('vol_box')
    const crowded = { faces: FACES, holds: [volume('box', 'vol_box'), crimpOn('there', 'box', facet.index, 0, 0, 30)] }

    const plan = planFittedFacetPlacement(crowded, 'box', facet.index, 0, 0, crimpAt, 10)!

    expect(plan.size).toBe(10)
    expect(plan.fits).toBe(false)
  })
})
