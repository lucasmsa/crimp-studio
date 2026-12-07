import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, faceMount, seatedFootprintRadius } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { planFacetPlacement } from '../utils/holdPlacement'
import { collisionPlacements } from '../utils/holdMounts'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { holdChangesFit } from '@/pages/editor/components/WallCanvas3D/utils/holdRefit'

const state = () => useWallStore.getState()
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId

function volumeHold(id: string, variant: string, u = 150, v = 250): Hold {
  return { id, type: 'volume', variant, mount: faceMount(ROOT), u, v, size: 10, collisionBox: measureHoldFootprint('volume', variant, 10) }
}

/** The facet that faces most squarely out of the wall: a box volume's top */
function topFacet(variant: string): number {
  const facets = volumeFacets({ type: 'volume', variant, size: 10 })
  const outward = (facet: (typeof facets)[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
  return facets.reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index
}

function seed(holds: Hold[]) {
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 500, faces: FACES, holds, problems: [] },
    selectedHoldIds: [], selectedFaceId: null, placedHoldId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
    editorMode: 'holds', selectedHoldType: 'crimp', variantByType: { crimp: 'bh_5x5_01' },
  })
  useWallStore.temporal.getState().clear()
}

const CRIMP = measureHoldFootprint('crimp', 'bh_5x5_01', 10)

describe('placing a hold on a volume facet (ADR-018)', () => {
  beforeEach(() => seed([volumeHold('box', 'vol_box')]))

  it('bolts the armed hold to the facet, selects it, and one undo takes it off', () => {
    const facet = topFacet('vol_box')

    state().addHoldOnFacet('box', facet, 0, 0)

    const placed = state().wall.holds.find((hold) => hold.id !== 'box')!
    expect(placed.mount).toEqual({ kind: 'volume', volumeId: 'box', facet })
    expect(placed.type).toBe('crimp')
    expect([placed.u, placed.v]).toEqual([0, 0])
    expect(state().selectedHoldIds).toEqual([placed.id])

    undo()

    expect(state().wall.holds.map((hold) => hold.id)).toEqual(['box'])
  })

  it('keeps the hold whole on the flat part when the click is at its edge', () => {
    const facet = topFacet('vol_box')
    const polygon = volumeFacets({ type: 'volume', variant: 'vol_box', size: 10 }).find((entry) => entry.index === facet)!.polygon
    const farthest = Math.max(...polygon.map(([u]) => u))

    const plan = planFacetPlacement(state().wall, 'box', facet, farthest, 0, CRIMP)

    expect(plan!.fits).toBe(true)
    expect(plan!.u).toBeLessThanOrEqual(farthest - CRIMP.halfW + 1e-6)
  })

  it('has no room on top of a hold already on the facet', () => {
    const facet = topFacet('vol_box')
    state().addHoldOnFacet('box', facet, 0, 0)
    const before = state().wall.holds

    state().addHoldOnFacet('box', facet, 1, 1)

    expect(state().wall.holds).toBe(before)
    expect(planFacetPlacement(state().wall, 'box', facet, 1, 1, CRIMP)!.fits).toBe(false)
  })

  it('never puts a volume on a volume', () => {
    useWallStore.setState({ selectedHoldType: 'volume', variantByType: { volume: 'vol_box' } })
    const before = state().wall.holds

    state().addHoldOnFacet('box', topFacet('vol_box'), 0, 0)

    expect(state().wall.holds).toBe(before)
  })

  it('offers nothing on a Macro volume or on a facet the volume does not have', () => {
    seed([volumeHold('macro', 'vol_macro_box'), volumeHold('ridge', 'vol_tetra_ridge', 150, 100)])

    expect(planFacetPlacement(state().wall, 'macro', 0, 0, 0, CRIMP)).toBeNull()
    expect(planFacetPlacement(state().wall, 'ridge', 2, 0, 0, CRIMP)).toBeNull()
    expect(planFacetPlacement(state().wall, 'ridge', 3, 0, 0, CRIMP)).not.toBeNull()
  })
})

/** How far inside every edge of a counter-clockwise outline a point is: a disc of that radius fits there */
function roomAround(outline: readonly (readonly [number, number])[], u: number, v: number): number {
  return Math.min(...outline.map(([au, av], index) => {
    const [bu, bv] = outline[(index + 1) % outline.length]
    return ((bu - au) * (v - av) - (bv - av) * (u - au)) / Math.hypot(bu - au, bv - av)
  }))
}

/** The point of a facet with the most room around it, found on a 1cm grid */
function roomiestPoint(outline: readonly (readonly [number, number])[]): { u: number; v: number; room: number } {
  const us = outline.map(([u]) => u)
  const vs = outline.map(([, v]) => v)
  let best = { u: 0, v: 0, room: -Infinity }
  for (let u = Math.min(...us); u <= Math.max(...us); u += 1) {
    for (let v = Math.min(...vs); v <= Math.max(...vs); v += 1) {
      const room = roomAround(outline, u, v)
      if (room > best.room) best = { u, v, room }
    }
  }
  return best
}

describe('the ring is the footprint on a facet', () => {
  const PLACEABLE = ['vol_tetra_squat', 'vol_tetra_tall', 'vol_tetra_ridge', 'vol_glass_tetra_squat', 'vol_glass_ramp']

  it('takes the hold wherever the ring lies wholly on the facet, and refuses it where the ring crosses the edge', () => {
    const radius = seatedFootprintRadius(CRIMP)
    const roomy: string[] = []
    const tight: string[] = []
    const refused: string[] = []

    for (const variant of PLACEABLE) {
      seed([volumeHold('vol', variant, 150, 350)])
      for (const facet of volumeFacets({ type: 'volume', variant, size: 10 })) {
        const roomiest = roomiestPoint(facet.polygon)
        const plan = planFacetPlacement(state().wall, 'vol', facet.index, roomiest.u, roomiest.v, CRIMP)!
        const name = `${variant} facet ${facet.index}`
        if (roomiest.room >= radius + 0.5) roomy.push(name)
        if (roomiest.room <= radius - 0.5) tight.push(name)
        if (!plan.fits) refused.push(name)
      }
    }

    expect(refused.filter((name) => roomy.includes(name))).toEqual([])
    expect(tight.filter((name) => !refused.includes(name))).toEqual([])
    expect(roomy.length).toBeGreaterThan(0)
    expect(tight.length).toBeGreaterThan(0)
  })
})

describe('holds on a facet take up room on the wall', () => {
  beforeEach(() => seed([volumeHold('box', 'vol_box')]))

  it('are among the placements collision sees, seated on their volume', () => {
    state().addHoldOnFacet('box', topFacet('vol_box'), 0, 0)
    const placed = state().wall.holds.find((hold) => hold.id !== 'box')!

    const seated = collisionPlacements(state().wall.holds).find((placement) => placement.id === placed.id)!

    expect(seated.faceId).toBe(ROOT)
    expect(seated.seat?.volume).toEqual({ id: 'box', u: 150, v: 250, rotation: undefined })
  })

  it('refuse a model change that would hang the hold off its facet', () => {
    const facet = topFacet('vol_box')
    const polygon = volumeFacets({ type: 'volume', variant: 'vol_box', size: 10 }).find((entry) => entry.index === facet)!.polygon
    const edge = Math.max(...polygon.map(([u]) => u)) - CRIMP.halfW
    state().addHoldOnFacet('box', facet, edge, 0)
    const placed = state().wall.holds.find((hold) => hold.id !== 'box')!
    /* A stated box: a procedural sloper's measured footprint varies run to run */
    const wider = { ...placed, type: 'sloper' as const, variant: undefined, collisionBox: { ...CRIMP, halfW: CRIMP.halfW + 10, reach: seatedFootprintRadius(CRIMP) + 10 } }

    expect(holdChangesFit(state().wall.faces, state().wall.holds, [placed])).toBe(true)
    expect(holdChangesFit(state().wall.faces, state().wall.holds, [wider])).toBe(false)
  })

  it('cannot become a volume', () => {
    state().addHoldOnFacet('box', topFacet('vol_box'), 0, 0)
    const placed = state().wall.holds.find((hold) => hold.id !== 'box')!

    expect(holdChangesFit(state().wall.faces, state().wall.holds, [{ ...placed, type: 'volume', variant: 'vol_tetra_tall' }])).toBe(false)
  })
})
