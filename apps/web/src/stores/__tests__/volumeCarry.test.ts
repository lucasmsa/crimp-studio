import { beforeEach, describe, expect, it } from 'vitest'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { planFacetPlacement } from '../utils/holdPlacement'
import { collisionPlacements } from '../utils/holdMounts'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { heldHoldWarnings } from '@/pages/editor/components/WallCanvas3D/utils/heldHold'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { cutFaceAlong } from '@/pages/editor/components/WallCanvas3D/utils/faceCut'

const state = () => useWallStore.getState()
const VOLUME = measureHoldFootprint('volume', 'vol_box', 10)
const CRIMP = measureHoldFootprint('crimp', 'bh_5x5_01', 10)
/* vol_box's top facet, the one a crimp fits on at the legible footprint */
const TOP = 2

/*
 * A 300 x 500 wall cut level at 300cm with the upper panel leaning out 135
 * degrees, a roof over the lower one. A box volume on the lower panel carries a
 * crimp on its top facet. Measured on this wall: at v = 252 the volume clears
 * the roof but the crimp, standing 15cm proud of the volume, runs into it; at
 * 230 both clear. Turned 100 degrees at 252 the crimp clears; one more step
 * (to 90) swings it back under the roof. Bolted to the grid, a dragged volume
 * meets those cases on T-nut rows 16 (251.6cm, only the crimp hits) and 15
 * (236.4cm, both clear).
 */
/** The seeded fold, cut exactly rather than drawn, so the measurements above
    hold: a drawn seam snaps to a T-nut gap (ADR-024), and with bolted holds
    that would leave no row between "only the crimp hits" and "both clear" */
const FOLD_V = 300

/** The k-th T-nut from the panel's corner, in cm: where a dragged volume bolts (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

function seed(volumeV: number, rotation?: number) {
  const faces = createRootFaceTree(300, 500, '#E8D5B7')
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 500, faces, holds: [], problems: [] },
    selectedHoldIds: [], selectedFaceId: null, placedHoldId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
    editorMode: 'holds', selectedHoldType: 'crimp', variantByType: { crimp: 'bh_5x5_01' },
  })
  const roof = cutFaceAlong(faces, [], faces.rootId, { a: [0, FOLD_V], b: [300, FOLD_V] })
  useWallStore.setState({ wall: { ...state().wall, faces: roof.tree } })
  state().setFaceAngle(roof.newFaceId, 135)

  const volume: Hold = {
    id: 'box', type: 'volume', variant: 'vol_box', mount: faceMount(faces.rootId),
    u: 150, v: volumeV, rotation, size: 10, collisionBox: VOLUME,
  }
  /* As high up the facet as the crimp goes whole */
  const landing = planFacetPlacement({ faces: state().wall.faces, holds: [volume] }, 'box', TOP, 0, 15, CRIMP)!
  const crimp: Hold = {
    id: 'crimp', type: 'crimp', variant: 'bh_5x5_01', mount: { kind: 'volume', volumeId: 'box', facet: TOP },
    u: landing.u, v: landing.v, size: 10, collisionBox: CRIMP,
  }
  useWallStore.setState({ wall: { ...state().wall, holds: [volume, crimp] }, selectedFaceId: null })
  useWallStore.temporal.getState().clear()
}

const volume = () => state().wall.holds.find((hold) => hold.id === 'box')!
const crimp = () => state().wall.holds.find((hold) => hold.id === 'crimp')!

describe('a volume carries the holds bolted to it (ADR-018)', () => {
  beforeEach(() => seed(200))

  it('takes them along on a drop, their mounts unchanged, and one undo brings both back', () => {
    const { mount, u, v } = crimp()

    state().holdHold('box', 150, nut(15))
    state().dropHold()

    expect([volume().u, volume().v]).toEqual([expect.closeTo(nut(9), 6), expect.closeTo(nut(15), 6)])
    expect(crimp().mount).toEqual(mount)
    expect([crimp().u, crimp().v]).toEqual([u, v])

    undo()

    expect(volume().v).toBe(200)
    expect(crimp().mount).toEqual(mount)
  })

  it('keeps its holds bolted to it when it lands on another panel', () => {
    const roof = Object.values(state().wall.faces.byId).find((face) => face.parentId)!.id
    const { mount } = crimp()

    state().holdHold('box', 150, 100, roof)
    state().dropHold()

    expect(volume().mount).toEqual({ kind: 'face', faceId: roof })
    expect(crimp().mount).toEqual(mount)
    expect(collisionPlacements(state().wall.holds).find((placement) => placement.id === 'crimp')!.faceId).toBe(roof)
  })

  it('goes red and is refused where a carried hold would run into the wall', () => {
    state().holdHold('box', 150, nut(16))

    expect(state().heldHolds[0].clear).toBe(false)

    const before = state().wall
    state().dropHold()

    expect(state().wall).toBe(before)
  })

  it('tints the carried holds red with their volume while the spot is refused', () => {
    state().holdHold('box', 150, nut(16))

    expect(heldHoldWarnings(state().heldHolds, state().wall.holds)).toEqual(expect.arrayContaining(['box', 'crimp']))
  })

  it('is refused in a group drag the same way', () => {
    state().holdGroup([{ id: 'box', faceId: state().wall.faces.rootId, u: 150, v: 252, onWall: true }])

    expect(state().heldHolds[0].clear).toBe(false)
  })

  it('stops a keyboard nudge short of where a carried hold would hit', () => {
    seed(nut(15))

    state().moveHold('box', 150, nut(16))

    expect(volume().v).toBe(nut(15))
  })

  it('is not held back by a carried hold its mesh measured a little past its facet', () => {
    /* The editor re-measures a placed hold from its mesh, which can come out
       wider than the estimate it was placed with; moving the volume cannot
       change how a hold sits on its facet, so only collisions count */
    const wall = state().wall
    useWallStore.setState({ wall: { ...wall, holds: wall.holds.map((hold) =>
      hold.id === 'crimp' ? { ...hold, collisionBox: { ...CRIMP, halfH: CRIMP.halfH + 3 } } : hold) } })

    state().holdHold('box', 150, nut(15))

    expect(state().heldHolds[0].clear).toBe(true)

    state().dropHold()
    state().rotateHold('box')

    expect([volume().v, volume().rotation]).toEqual([expect.closeTo(nut(15), 6), 350])
  })

  it('refuses a turn that swings a carried hold into the wall', () => {
    seed(FOLD_V - 48, 100)

    state().rotateHold('box')

    expect(volume().rotation).toBe(100)
  })
})
