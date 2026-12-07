import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Hold } from '../wallStore'
import { undo } from '../wallHistory'
import { planFacetPlacement } from '../utils/holdPlacement'
import { sizeAtStep } from '../utils/holdResize'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { MAX_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'

const state = () => useWallStore.getState()
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
const ROOT = FACES.rootId

const jug = (id: string, u: number, v: number, size = 10): Hold =>
  ({ id, type: 'jug', variant: 'ch1_xs', mount: faceMount(ROOT), u, v, size, collisionBox: measureHoldFootprint('jug', 'ch1_xs', size) })
const volume = (id: string, variant: string, u = 150, v = 250): Hold =>
  ({ id, type: 'volume', variant, mount: faceMount(ROOT), u, v, size: 10, collisionBox: measureHoldFootprint('volume', variant, 10) })
const crimpOn = (id: string, volumeId: string, facet: number, u = 0, v = 0): Hold =>
  ({ id, type: 'crimp', variant: 'bh_5x5_01', mount: { kind: 'volume', volumeId, facet }, u, v, size: 10, collisionBox: measureHoldFootprint('crimp', 'bh_5x5_01', 10) })

function topFacet(variant: string): number {
  const facets = volumeFacets({ type: 'volume', variant, size: 10 })
  const outward = (facet: (typeof facets)[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
  return facets.reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index
}

function seed(holds: Hold[], selected: string[] = []) {
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 500, faces: FACES, holds, problems: [] },
    selectedHoldIds: selected, selectedFaceId: null, placedHoldId: null, deletingHoldIds: [], blockingHoldIds: [],
    heldHolds: [], heldResize: null, leavingHolds: [], drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null,
    editorMode: 'select', selectedHoldType: 'crimp', variantByType: { crimp: 'bh_5x5_01' },
  })
  useWallStore.temporal.getState().clear()
}

const sizeOf = (id: string) => state().wall.holds.find((hold) => hold.id === id)?.size

describe('resizing by keys (ADR-019)', () => {
  it('grows and shrinks a hold one step per press, and undo puts it back', () => {
    seed([jug('a', 150, 250)])

    expect(state().resizeHolds(['a'], 1)).toEqual({ kind: 'resized', dropped: 0 })
    expect(sizeOf('a')).toBeCloseTo(sizeAtStep(1), 12)

    undo()

    expect(sizeOf('a')).toBe(10)
  })

  it('grows every selected hold around its own middle', () => {
    seed([jug('a', 60, 250), jug('b', 240, 250)])

    state().resizeHolds(['a', 'b'], 2)

    expect(state().wall.holds.map((hold) => [hold.u, hold.v, hold.size])).toEqual([
      [60, 250, sizeAtStep(2)],
      [240, 250, sizeAtStep(2)],
    ])
  })

  it('changes none of them when one would run into something, and says how many it was asked to grow', () => {
    seed([jug('a', 60, 250), jug('b', 150, 250), jug('c', 172, 250)])
    const before = state().wall

    expect(state().resizeHolds(['a', 'b'], 12)).toEqual({ kind: 'noRoom', count: 2 })
    expect(state().wall).toBe(before)
  })

  it('stops at the largest size and says so', () => {
    seed([jug('a', 150, 250, MAX_HOLD_SIZE)])

    expect(state().resizeHolds(['a'], 1)).toEqual({ kind: 'atLimit', grow: true })
  })

  it('takes off a shrunk volume\'s holds that no longer fit, drawing them leaving, in the same undo step', () => {
    const facet = topFacet('vol_box')
    seed([volume('box', 'vol_box'), crimpOn('c', 'box', facet)], ['box'])

    expect(state().resizeHolds(['box'], -6)).toEqual({ kind: 'resized', dropped: 1 })
    expect(state().wall.holds.map((hold) => hold.id)).toEqual(['box'])
    expect(state().leavingHolds.map((hold) => hold.id)).toEqual(['c'])

    undo()

    expect(state().wall.holds.map((hold) => [hold.id, hold.size])).toEqual([['box', 10], ['c', 10]])
  })
})

describe('resizing by a handle (ADR-019)', () => {
  beforeEach(() => seed([jug('a', 150, 250), jug('b', 180, 250)], ['a']))

  it('shows the step size nearest the handle without touching the wall, then keeps it as one edit', () => {
    const before = state().wall

    state().holdResize('a', 10.6)

    expect(state().wall).toBe(before)
    expect(state().heldResize).toMatchObject({ id: 'a', clear: true })
    expect(state().heldResize!.size).toBeCloseTo(sizeAtStep(1), 12)

    state().dropResize()

    expect(state().heldResize).toBeNull()
    expect(sizeOf('a')).toBeCloseTo(sizeAtStep(1), 12)
    undo()
    expect(sizeOf('a')).toBe(10)
  })

  it('goes red with what it would hit, and springs back on release', () => {
    state().holdResize('a', 30)

    expect(state().heldResize).toMatchObject({ clear: false, blockedHoldIds: ['b'] })

    state().dropResize()

    expect(state().heldResize).toBeNull()
    expect(sizeOf('a')).toBe(10)
  })

  it('keeps the wall\'s box when the mesh measures the size being shown', () => {
    state().holdResize('a', 20)
    const box = state().wall.holds[0].collisionBox

    state().reportCollisionBox('a', { halfW: 40, halfH: 40, depth: 9 }, state().heldResize!.size)

    expect(state().wall.holds[0].collisionBox).toBe(box)
  })

  it('names the holds a volume would lose while the handle is out', () => {
    const facet = topFacet('vol_box')
    seed([volume('box', 'vol_box'), crimpOn('c', 'box', facet)], ['box'])

    state().holdResize('box', sizeAtStep(-6))

    expect(state().heldResize!.droppingHoldIds).toEqual(['c'])
    expect(state().heldResize!.holds.map((hold) => hold.id).sort()).toEqual(['box', 'c'])
    expect(state().wall.holds).toHaveLength(2)
  })
})

describe('shrinking to fit a facet (ADR-019)', () => {
  const squatFacets = volumeFacets({ type: 'volume', variant: 'vol_tetra_squat', size: 10 })
  const crimp = measureHoldFootprint('crimp', 'bh_5x5_01', 10)

  it('bolts a crimp to a Plywood SQUAT face too small for it, at a smaller size', () => {
    seed([volume('squat', 'vol_tetra_squat')])
    useWallStore.setState({ editorMode: 'holds' })
    const tight = squatFacets.find((facet) => !planFacetPlacement(state().wall, 'squat', facet.index, 0, 0, crimp)!.fits)!

    state().addHoldOnFacet('squat', tight.index, 0, 0)

    const placed = state().wall.holds.find((hold) => hold.id !== 'squat')!
    expect(placed.mount).toEqual({ kind: 'volume', volumeId: 'squat', facet: tight.index })
    expect(placed.size).toBeLessThan(10)
  })

  it('lands a dragged hold smaller on such a face, and it keeps that size back on the wall', () => {
    seed([volume('squat', 'vol_tetra_squat'), jug('j', 40, 60)])
    const tight = squatFacets.find((facet) => !planFacetPlacement(state().wall, 'squat', facet.index, 0, 0, measureHoldFootprint('jug', 'ch1_xs', 10))!.fits)!

    state().holdHoldOnFacet('j', 'squat', tight.index, 0, 0)
    const shown = state().heldHolds[0].size!
    state().dropHold()

    expect(shown).toBeLessThan(10)
    expect(sizeOf('j')).toBe(shown)

    state().holdHold('j', 40, 60, ROOT)
    state().dropHold()

    expect(state().wall.holds.find((hold) => hold.id === 'j')).toMatchObject({ mount: faceMount(ROOT), size: shown })
  })
})
