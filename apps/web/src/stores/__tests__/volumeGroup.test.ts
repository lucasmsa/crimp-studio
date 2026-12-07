import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'

const state = () => useWallStore.getState()
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId
const CRIMP = measureHoldFootprint('crimp', 'bh_5x5_01', 10)

function volumeHold(id: string, u: number, v: number): Hold {
  return { id, type: 'volume', variant: 'vol_box', mount: faceMount(ROOT), u, v, size: 10, collisionBox: measureHoldFootprint('volume', 'vol_box', 10) }
}

function crimp(id: string, mount: Hold['mount'], u: number, v: number): Hold {
  return { id, type: 'crimp', variant: 'bh_5x5_01', mount, u, v, size: 10, collisionBox: CRIMP }
}

/** The facet that faces most squarely out of the wall: a box volume's top */
function topFacet(): number {
  const facets = volumeFacets({ type: 'volume', variant: 'vol_box', size: 10 })
  const outward = (facet: (typeof facets)[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
  return facets.reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index
}

const TOP = topFacet()
const onTop = (volumeId: string) => ({ kind: 'volume' as const, volumeId, facet: TOP })

function seed(holds: Hold[]) {
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 500, faces: FACES, holds, problems: [] },
    selectedHoldIds: holds.map((hold) => hold.id), selectedFaceId: null, placedHoldId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
    editorMode: 'holds', selectedHoldType: 'crimp',
  })
  useWallStore.temporal.getState().clear()
}

const holdById = (id: string) => state().wall.holds.find((hold) => hold.id === id)!

describe('a group drag with holds on volumes (ADR-018)', () => {
  beforeEach(() => seed([
    volumeHold('box', 100, 300),
    volumeHold('other', 220, 300),
    crimp('seated', onTop('box'), 0, 0),
    crimp('wall', faceMount(ROOT), 150, 100),
  ]))

  it('slides a hold along its facet with the rest of the group, and one undo puts both back', () => {
    const before = state().wall

    state().holdGroup([
      { id: 'wall', faceId: ROOT, u: 160, v: 100, onWall: true },
      { id: 'seated', faceId: ROOT, u: 1, v: -1, onWall: true, seat: { volumeId: 'box', facet: TOP } },
    ])

    expect(state().heldHolds).toMatchObject([
      { id: 'wall', clear: true },
      { id: 'seated', seat: { volumeId: 'box', facet: TOP }, clear: true },
    ])

    state().dropHold()

    expect(holdById('wall')).toMatchObject({ mount: faceMount(ROOT), u: 160, v: 100 })
    expect(holdById('seated')).toMatchObject({ mount: onTop('box'), u: 1, v: -1 })

    undo()

    expect(state().wall.holds).toEqual(before.holds)
  })

  it('takes a hold off its volume onto the wall, and seats a wall hold on a facet, in one drop', () => {
    state().holdGroup([
      { id: 'wall', faceId: ROOT, u: 0, v: 0, onWall: true, seat: { volumeId: 'other', facet: TOP } },
      { id: 'seated', faceId: ROOT, u: 150, v: 150, onWall: true },
    ])
    state().dropHold()

    expect(holdById('wall')).toMatchObject({ mount: onTop('other'), u: 0, v: 0 })
    expect(holdById('seated')).toMatchObject({ mount: faceMount(ROOT), u: 150, v: 150 })
  })

  it('refuses a seat on a volume the same drag is moving', () => {
    const before = state().wall

    state().holdGroup([
      { id: 'box', faceId: ROOT, u: 100, v: 250, onWall: true },
      { id: 'wall', faceId: ROOT, u: 0, v: 0, onWall: true, seat: { volumeId: 'box', facet: TOP } },
    ])

    expect(state().heldHolds.find((held) => held.id === 'wall')?.clear).toBe(false)

    state().dropHold()

    expect(state().wall).toBe(before)
  })

  it('names the hold a seated member runs into, and lands nothing', () => {
    seed([
      volumeHold('box', 100, 300),
      crimp('seated', onTop('box'), 0, 0),
      crimp('wall', faceMount(ROOT), 150, 100),
      crimp('far', faceMount(ROOT), 250, 100),
    ])
    const before = state().wall

    state().holdGroup([
      { id: 'wall', faceId: ROOT, u: 2, v: 2, onWall: true, seat: { volumeId: 'box', facet: TOP } },
      { id: 'far', faceId: ROOT, u: 240, v: 100, onWall: true },
    ])

    expect(state().heldHolds.find((held) => held.id === 'wall')).toMatchObject({ clear: false, blockedHoldIds: ['seated'] })

    state().dropHold()

    expect(state().wall).toBe(before)
  })

  it('moves members whose volume is held along with it, their mounts unchanged', () => {
    state().holdGroup([{ id: 'box', faceId: ROOT, u: 100, v: 250, onWall: true }])
    state().dropHold()

    expect(holdById('box')).toMatchObject({ u: 100, v: 250 })
    expect(holdById('seated')).toMatchObject({ mount: onTop('box'), u: 0, v: 0 })
  })
})
