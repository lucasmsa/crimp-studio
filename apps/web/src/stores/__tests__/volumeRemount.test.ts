import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'

/** The k-th T-nut from the panel's corner, in cm: where a hold dropped on the wall bolts (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

const state = () => useWallStore.getState()
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId
const CRIMP = measureHoldFootprint('crimp', 'bh_5x5_01', 10)

function volumeHold(id: string, variant: string, u: number, v: number): Hold {
  return { id, type: 'volume', variant, mount: faceMount(ROOT), u, v, size: 10, collisionBox: measureHoldFootprint('volume', variant, 10) }
}

function crimp(id: string, mount: Hold['mount'], u: number, v: number): Hold {
  return { id, type: 'crimp', variant: 'bh_5x5_01', mount, u, v, size: 10, collisionBox: CRIMP }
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
    editorMode: 'holds', selectedHoldType: 'crimp',
  })
  useWallStore.temporal.getState().clear()
}

const holdById = (id: string) => state().wall.holds.find((hold) => hold.id === id)!
const BOX_TOP = topFacet('vol_box')

describe('dragging a hold onto, off and across volumes (ADR-018)', () => {
  beforeEach(() => seed([
    volumeHold('box', 'vol_box', 100, 300),
    volumeHold('other', 'vol_box', 220, 300),
    crimp('wall', faceMount(ROOT), 150, 100),
  ]))

  it('seats a wall hold on the facet it is let go over, and one undo puts it back on the wall', () => {
    state().holdHoldOnFacet('wall', 'box', BOX_TOP, 0, 0)

    expect(state().heldHolds).toMatchObject([{ id: 'wall', seat: { volumeId: 'box', facet: BOX_TOP }, clear: true }])

    state().dropHold()

    expect(holdById('wall')).toMatchObject({ mount: { kind: 'volume', volumeId: 'box', facet: BOX_TOP }, u: 0, v: 0 })
    expect(state().heldHolds).toEqual([])

    undo()

    expect(holdById('wall')).toMatchObject({ mount: faceMount(ROOT), u: 150, v: 100 })
  })

  it('takes a hold off its volume onto the wall', () => {
    seed([volumeHold('box', 'vol_box', 100, 300), crimp('seated', { kind: 'volume', volumeId: 'box', facet: BOX_TOP }, 0, 0)])

    state().holdHold('seated', 150, 100, ROOT)
    state().dropHold()

    expect(holdById('seated')).toMatchObject({ mount: faceMount(ROOT), u: expect.closeTo(nut(9), 6), v: expect.closeTo(nut(6), 6) })
  })

  it('moves a hold from one volume to another', () => {
    seed([
      volumeHold('box', 'vol_box', 100, 300),
      volumeHold('other', 'vol_box', 220, 300),
      crimp('seated', { kind: 'volume', volumeId: 'box', facet: BOX_TOP }, 0, 0),
    ])

    state().holdHoldOnFacet('seated', 'other', BOX_TOP, 1, -1)
    const { u, v } = state().heldHolds[0]
    state().dropHold()

    expect(holdById('seated')).toMatchObject({ mount: { kind: 'volume', volumeId: 'other', facet: BOX_TOP }, u, v })
  })

  it('keeps its ring on the facet: a pointer at the edge seats it inside', () => {
    const polygon = volumeFacets({ type: 'volume', variant: 'vol_box', size: 10 }).find((facet) => facet.index === BOX_TOP)!.polygon
    const edge = Math.max(...polygon.map(([u]) => u))

    state().holdHoldOnFacet('wall', 'box', BOX_TOP, edge, 0)

    expect(state().heldHolds[0].u).toBeLessThanOrEqual(edge - Math.max(CRIMP.halfW, CRIMP.halfH) + 1e-6)
    expect(state().heldHolds[0].clear).toBe(true)
  })

  it('says what it runs into on the facet, and springs back when let go there', () => {
    seed([
      volumeHold('box', 'vol_box', 100, 300),
      crimp('seated', { kind: 'volume', volumeId: 'box', facet: BOX_TOP }, 0, 0),
      crimp('wall', faceMount(ROOT), 150, 100),
    ])
    const before = state().wall

    state().holdHoldOnFacet('wall', 'box', BOX_TOP, 2, 2)

    expect(state().heldHolds).toMatchObject([{ id: 'wall', clear: false, blockedHoldIds: ['seated'] }])

    state().dropHold()

    expect(state().wall).toBe(before)
    expect(state().heldHolds).toEqual([])
  })

  it('never seats a volume, and finds no facet on a Macro volume', () => {
    seed([volumeHold('box', 'vol_box', 100, 300), volumeHold('macro', 'vol_macro_box', 220, 300), crimp('wall', faceMount(ROOT), 150, 100)])

    state().holdHoldOnFacet('box', 'box', BOX_TOP, 0, 0)
    state().holdHoldOnFacet('wall', 'macro', 0, 0, 0)

    expect(state().heldHolds).toEqual([])
  })

  it('lands nowhere new when let go where it already is', () => {
    seed([volumeHold('box', 'vol_box', 100, 300), crimp('seated', { kind: 'volume', volumeId: 'box', facet: BOX_TOP }, 0, 0)])
    const before = state().wall

    state().holdHoldOnFacet('seated', 'box', BOX_TOP, 0, 0)
    state().dropHold()

    expect(state().wall).toBe(before)
  })
})
