import { beforeEach, describe, expect, it } from 'vitest'
import { faceMount, getFace } from '@crimp-studio/wall-geometry'
import { createDefaultWall, useWallStore, type Hold, type Wall } from '../wallStore'
import chainedWall from '@/pages/editor/components/WallCanvas3D/utils/__tests__/fixtures/chainedWallAtHeightLimit.json'
import { undo } from '../wallHistory'
import { migrateLegacyShapes } from '@/lib/walls/migrateShapes'

const state = () => useWallStore.getState()
const root = () => state().wall.faces.rootId

const jug = (id: string, u: number, v: number): Hold => ({
  id, type: 'jug', mount: faceMount(root()), u, v, size: 10, collisionBox: { halfW: 10, halfH: 8, depth: 10 },
})

function seed(holds: (() => Hold)[] = []) {
  state().replaceWall(createDefaultWall())
  useWallStore.setState((current) => ({ wall: { ...current.wall, holds: holds.map((make) => make()) }, cameraRequest: null }))
  useWallStore.temporal.getState().clear()
}

describe('dragging a side of the wall (ADR-020)', () => {
  beforeEach(() => seed([() => jug('near', 380, 100), () => jug('far', 100, 100)]))

  it('previews the move in 5cm steps without touching the wall', () => {
    const before = state().wall

    state().holdWallResize('right', 48)

    expect(state().heldWallResize).toMatchObject({ side: 'right', delta: 50, width: 450, refusal: null })
    expect(state().wall).toBe(before)
  })

  it('lands on release as one undo step, the corner back at the origin and the view told how far the wall moved', () => {
    state().holdWallResize('left', 100)
    state().dropWallResize()

    expect(state().wall).toMatchObject({ width: 500, height: 500 })
    expect(getFace(state().wall.faces, root()).outline).toEqual([[0, 0], [500, 0], [500, 500], [0, 500]])
    expect(state().wall.holds.find((hold) => hold.id === 'far')).toMatchObject({ u: 200, v: 100 })
    /* Left grew 100 and the wall is now centred on 500: the plywood sits 50cm further right */
    expect(state().cameraRequest).toMatchObject({ kind: 'shift', offset: [0.5, 0, 0] })
    expect(state().heldWallResize).toBeNull()

    undo()

    expect(state().wall.width).toBe(400)
    expect(state().wall.holds.find((hold) => hold.id === 'far')).toMatchObject({ u: 100 })
  })

  it('names the holds a shrink takes off while dragging, and takes them off on release', () => {
    state().holdWallResize('right', -50)

    expect(state().heldWallResize?.droppedHoldIds).toEqual(['near'])

    state().dropWallResize()

    expect(state().wall.holds.map((hold) => hold.id)).toEqual(['far'])
    expect(state().leavingHolds.map((hold) => hold.id)).toEqual(['near'])
  })

  it('snaps back when let go somewhere it cannot land', () => {
    const before = state().wall

    state().holdWallResize('top', 400)

    expect(state().heldWallResize?.refusal).toBe('limit')

    state().dropWallResize()

    expect(state().wall).toBe(before)
    expect(state().heldWallResize).toBeNull()
  })

  it('cancels without editing', () => {
    const before = state().wall

    state().holdWallResize('right', 100)
    state().cancelWallResize()

    expect(state().wall).toBe(before)
    expect(state().heldWallResize).toBeNull()
  })

  it('moves a side by keyboard steps, a held key one undo step, and says why it stops', () => {
    expect(state().nudgeWallSide('top', 1)).toEqual({ kind: 'resized', dropped: 0 })
    expect(state().nudgeWallSide('top', 1)).toEqual({ kind: 'resized', dropped: 0 })

    expect(state().wall.height).toBe(510)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    expect(state().nudgeWallSide('top', 60)).toEqual({ kind: 'refused', refusal: 'limit' })
  })
})

describe('dragging a side past where the wall can be drawn (ADR-020)', () => {
  beforeEach(() => {
    const saved = chainedWall as unknown as Pick<Wall, 'width' | 'height' | 'faces'>
    state().replaceWall({ ...createDefaultWall(), ...saved, faces: migrateLegacyShapes(saved.faces, []).faces })
    useWallStore.temporal.getState().clear()
  })

  it('keeps showing the last step it could draw, red, rather than snapping back to the wall', () => {
    state().holdWallResize('left', 140)
    const lastDrawn = state().heldWallResize!.tree

    state().holdWallResize('left', 200)

    expect(state().heldWallResize).toMatchObject({ delta: 200, refusal: 'limit' })
    expect(state().heldWallResize!.tree).toBe(lastDrawn)
    expect(state().heldWallResize!.tree).not.toBe(state().wall.faces)
  })
})
