import { beforeEach, describe, expect, it } from 'vitest'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { redo, undo } from '../wallHistory'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'

const WIDTH = 300
const HEIGHT = 400
const state = () => useWallStore.getState()
const ids = () => state().wall.holds.map((hold) => hold.id)

const onVolume = (id: string, facet = 1): Hold => ({
  id, type: 'crimp', mount: { kind: 'volume', volumeId: 'vol', facet }, u: 3, v: -2, size: 10,
})

/**
 * A plain wall with a volume high on the root panel, a jug low down, and two
 * crimps bolted to the volume's facets, placed directly as ADR-018's later
 * increments will place them.
 */
function seedVolumeWithHolds() {
  const faces = createRootFaceTree(WIDTH, HEIGHT, '#E8D5B7')
  useWallStore.setState({
    wall: {
      id: 'test', name: 'My Wall', width: WIDTH, height: HEIGHT, faces,
      holds: [
        { id: 'jug', type: 'jug', mount: faceMount(faces.rootId), u: 150, v: 60, size: 10,
          collisionBox: { halfW: 5, halfH: 5, depth: 5 } },
        { id: 'vol', type: 'volume', variant: getModelVariants('volume')[0].variant,
          mount: faceMount(faces.rootId), u: 150, v: 300, size: 10,
          collisionBox: { halfW: 20, halfH: 20, depth: 15 } },
        onVolume('crimp_a', 0),
        onVolume('crimp_b', 1),
      ],
      problems: [],
    },
    selectedHoldIds: [], selectedFaceId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
  })
  useWallStore.temporal.getState().clear()
}

describe('holds mounted on a volume (ADR-018)', () => {
  beforeEach(seedVolumeWithHolds)

  it('go with the volume when it is deleted, and one undo brings all three back', () => {
    state().removeHold('vol')

    expect(ids()).toEqual(['jug'])

    undo()

    expect(ids()).toEqual(['jug', 'vol', 'crimp_a', 'crimp_b'])
    expect(state().wall.holds.find((hold) => hold.id === 'crimp_b')!.mount)
      .toEqual({ kind: 'volume', volumeId: 'vol', facet: 1 })
  })

  it('go with the volume in a group delete too', () => {
    state().removeHolds(['vol'])

    expect(ids()).toEqual(['jug'])
    expect(state().leavingHolds.map((hold) => hold.id).sort()).toEqual(['crimp_a', 'crimp_b', 'vol'])
  })

  it('stay when only one of them is deleted', () => {
    state().removeHold('crimp_a')

    expect(ids()).toEqual(['jug', 'vol', 'crimp_b'])
  })

  it('go when the volume stops being a volume, and come back on undo', () => {
    state().setHoldType('vol', 'jug')

    expect(ids()).toEqual(['jug', 'vol'])

    undo()

    expect(ids()).toEqual(['jug', 'vol', 'crimp_a', 'crimp_b'])
  })

  it('go with the offcut when a trim takes their volume', () => {
    state().beginSeam('trim', state().wall.faces.rootId, [150, 150])
    state().aimSeam([250, 150])
    expect(state().drawnSeam!.leavingHoldIds.sort()).toEqual(['crimp_a', 'crimp_b', 'vol'])

    state().releaseSeam()

    expect(ids()).toEqual(['jug'])

    undo()

    expect(ids()).toEqual(['jug', 'vol', 'crimp_a', 'crimp_b'])
  })

  it('keep their mount when a blade moves their volume onto the new panel', () => {
    const root = state().wall.faces.rootId
    state().beginSeam('blade', root, [150, 200])
    state().aimSeam([250, 200])
    state().releaseSeam()

    const upper = state().wall.faces.byId[root].childIds[0]
    const volume = state().wall.holds.find((hold) => hold.id === 'vol')!
    expect(volume.mount).toEqual({ kind: 'face', faceId: upper })
    expect(volume.v).toBeCloseTo(300 - 13 * TNUT_PITCH_CM)
    expect(state().wall.holds.filter((hold) => hold.mount.kind === 'volume').map((hold) => hold.mount))
      .toEqual([{ kind: 'volume', volumeId: 'vol', facet: 0 }, { kind: 'volume', volumeId: 'vol', facet: 1 }])
  })

  it('round-trip through undo and redo of another edit', () => {
    state().removeHold('jug')
    undo()
    redo()

    expect(state().wall.holds.filter((hold) => hold.mount.kind === 'volume'))
      .toEqual([onVolume('crimp_a', 0), onVolume('crimp_b', 1)])
  })
})
