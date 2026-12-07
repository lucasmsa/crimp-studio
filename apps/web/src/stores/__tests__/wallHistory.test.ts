import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRootFaceTree } from '@crimp-studio/wall-geometry'
import { useWallStore } from '../wallStore'
import { clearHistory, redo, undo } from '../wallHistory'
import { colors } from '@/lib/colors'
import { COALESCE_MS } from '../utils/historyEquality'
import { faceMount } from '@crimp-studio/wall-geometry'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'

const PANEL = '#E8D5B7'
const WIDTH = 300
const HEIGHT = 400
const T0 = 1_000_000
/** The k-th T-nut from the panel's corner, in cm: holds move nut to nut (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

function resetStore() {
  useWallStore.setState({
    wall: {
      id: 'test',
      name: 'My Wall',
      width: WIDTH,
      height: HEIGHT,
      faces: createRootFaceTree(WIDTH, HEIGHT, PANEL),
      holds: [],
      problems: [],
    },
    selectedHoldIds: [],
    selectedFaceId: null,
    selectedHoldType: 'jug',
    variantByType: {},
    deletingHoldIds: [],
    blockingHoldIds: [],
    heldHolds: [],
    leavingHolds: [],
    drawnSeam: null,
    justCut: null,
    leavingPanels: [],
    lastEdit: null,
  })
  useWallStore.temporal.getState().clear()
}

/** Draws a seam through the store, as a drag would: press, aim, let go */
function drawSeam(tool: 'blade' | 'trim', faceId: string, anchor: [number, number], toward: [number, number]) {
  const { beginSeam, aimSeam, releaseSeam } = useWallStore.getState()
  beginSeam(tool, faceId, anchor)
  aimSeam(toward)
  releaseSeam()
}

const rootFaceId = () => useWallStore.getState().wall.faces.rootId
const holds = () => useWallStore.getState().wall.holds
const holdById = (id: string) => holds().find((h) => h.id === id)
const past = () => useWallStore.temporal.getState().pastStates.length
const future = () => useWallStore.temporal.getState().futureStates.length

/**
 * Holds with a stated box, so a test that moves one is not at the mercy of
 * which model its id would have hashed to. Seeding is not an edit, so history
 * is cleared afterwards to keep the slate clean.
 */
function seedHolds(...positions: Array<{ u: number; v: number }>) {
  useWallStore.setState((state) => ({
    wall: {
      ...state.wall,
      holds: positions.map(({ u, v }, index) => ({
        id: `hold_${index}`,
        type: 'jug' as const,
        mount: faceMount(state.wall.faces.rootId),
        size: 10,
        u,
        v,
        collisionBox: { halfW: 10, halfH: 10, depth: 10 },
      })),
    },
  }))
  useWallStore.temporal.getState().clear()
}

describe('wall history', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(T0)
    resetStore()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('undoes a placement and redoes it', () => {
    useWallStore.getState().addHold(rootFaceId(), 100, 100)
    expect(holds()).toHaveLength(1)
    expect(past()).toBe(1)

    undo()
    expect(holds()).toHaveLength(0)
    expect(future()).toBe(1)

    redo()
    expect(holds()).toHaveLength(1)
    expect(future()).toBe(0)
  })

  it('keeps redo alive through a measurement, which is not an edit', () => {
    seedHolds({ u: 100, v: 100 })
    useWallStore.getState().moveHold('hold_0', 150, 100)
    undo()
    expect(future()).toBe(1)

    useWallStore.getState().reportCollisionBox('hold_0', { halfW: 12, halfH: 12, depth: 8 })

    expect(holdById('hold_0')?.collisionBox?.halfW).toBe(12)
    expect(future()).toBe(1)
    expect(past()).toBe(0)
  })

  it('coalesces a nudge run into one entry and separates a later nudge', () => {
    seedHolds({ u: nut(6), v: nut(6) })
    const { moveHold } = useWallStore.getState()

    moveHold('hold_0', nut(7), nut(6))
    vi.setSystemTime(T0 + 100)
    moveHold('hold_0', nut(8), nut(6))
    vi.setSystemTime(T0 + 200)
    moveHold('hold_0', nut(9), nut(6))
    expect(past()).toBe(1)

    vi.setSystemTime(T0 + 200 + COALESCE_MS)
    moveHold('hold_0', nut(10), nut(6))
    expect(past()).toBe(2)

    undo()
    expect(holdById('hold_0')?.u).toBeCloseTo(nut(9))
    undo()
    expect(holdById('hold_0')?.u).toBe(nut(6))
  })

  it('never coalesces nudges of different holds', () => {
    seedHolds({ u: 100, v: 100 }, { u: 200, v: 200 })
    const { moveHold } = useWallStore.getState()

    moveHold('hold_0', 105, 100)
    vi.setSystemTime(T0 + 50)
    moveHold('hold_1', 205, 200)
    expect(past()).toBe(2)
  })

  it('undoes the delete being watched when asked mid-animation', () => {
    seedHolds({ u: 100, v: 100 })
    useWallStore.getState().markHoldDeleting('hold_0')
    expect(holds()).toHaveLength(1)
    expect(useWallStore.getState().deletingHoldIds).toEqual(['hold_0'])

    undo()

    expect(holds()).toHaveLength(1)
    expect(useWallStore.getState().deletingHoldIds).toEqual([])
    expect(future()).toBe(1)

    redo()
    expect(holds()).toHaveLength(0)
  })

  it('does not record a second entry when the animation rests after a flush', () => {
    seedHolds({ u: 100, v: 100 })
    useWallStore.getState().markHoldDeleting('hold_0')
    useWallStore.getState().flushPendingDeletes()
    expect(past()).toBe(1)

    useWallStore.getState().removeHold('hold_0')
    expect(past()).toBe(1)
  })

  it('forgets everything on clearHistory, and a load records nothing', () => {
    useWallStore.getState().addHold(rootFaceId(), 100, 100)
    undo()
    expect(past() + future()).toBe(1)

    clearHistory()
    expect(past()).toBe(0)
    expect(future()).toBe(0)

    useWallStore.getState().replaceWall({
      id: 'other',
      name: 'Other',
      width: WIDTH,
      height: HEIGHT,
      faces: createRootFaceTree(WIDTH, HEIGHT, PANEL),
      holds: [],
      problems: [],
    })
    expect(past()).toBe(0)
  })

  it('restores the exact stored angle', () => {
    useWallStore.getState().setFaceAngle(rootFaceId(), 20)
    expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(20)

    undo()
    expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(0)
    redo()
    expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(20)
  })

  it('does not record a preset that is already in force', () => {
    useWallStore.getState().setFaceAngle(rootFaceId(), 20)
    useWallStore.getState().setFaceAngle(rootFaceId(), 20)
    expect(past()).toBe(1)
  })

  it('records a drag once, at the drop, and not at all when put back where it was', () => {
    seedHolds({ u: nut(6), v: nut(6) })
    const { holdHold, dropHold } = useWallStore.getState()

    holdHold('hold_0', nut(7), nut(6))
    holdHold('hold_0', nut(9), nut(6))
    expect(past()).toBe(0)

    dropHold()
    expect(holdById('hold_0')?.u).toBeCloseTo(nut(9))
    expect(past()).toBe(1)

    holdHold('hold_0', nut(9), nut(6))
    dropHold()
    expect(past()).toBe(1)
  })

  it('selects what the step touched', () => {
    seedHolds({ u: 100, v: 100 }, { u: 200, v: 200 })
    useWallStore.getState().moveHold('hold_1', 220, 200)
    useWallStore.getState().selectHold('hold_0')

    undo()
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_1'])

    useWallStore.getState().setFaceAngle(rootFaceId(), 15)
    undo()
    expect(useWallStore.getState().selectedFaceId).toBe(rootFaceId())
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })

  it('leaves the selection alone when there is nothing to undo', () => {
    seedHolds({ u: 100, v: 100 })
    useWallStore.getState().selectHold('hold_0')
    undo()
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_0'])
  })

  it('lets an undone placement animate out instead of vanishing', () => {
    useWallStore.getState().addHold(rootFaceId(), 100, 100)
    const id = holds()[0].id

    undo()

    expect(holds()).toHaveLength(0)
    expect(useWallStore.getState().leavingHolds.map((h) => h.id)).toEqual([id])

    useWallStore.getState().dismissLeaving(id)
    expect(useWallStore.getState().leavingHolds).toEqual([])
  })

  it('dismisses a leaving hold the moment a redo brings it back', () => {
    useWallStore.getState().addHold(rootFaceId(), 100, 100)
    undo()
    redo()

    expect(holds()).toHaveLength(1)
    expect(useWallStore.getState().leavingHolds).toEqual([])
  })

  it('animates out every hold a step removed, on the face it was on', () => {
    seedHolds({ u: 100, v: 100 }, { u: 200, v: 200 })
    useWallStore.getState().clearHolds()

    undo()
    expect(holds()).toHaveLength(2)
    expect(useWallStore.getState().leavingHolds).toEqual([])

    redo()
    expect(holds()).toHaveLength(0)
    expect(useWallStore.getState().leavingHolds.map((h) => h.id)).toEqual(['hold_0', 'hold_1'])
    expect(useWallStore.getState().leavingHolds[0].mount).toEqual(faceMount(rootFaceId()))
  })

  it('brings plywood, panels and holds back after a trim', () => {
    drawSeam('blade', rootFaceId(), [150, 250], [200, 250])
    const upperId = useWallStore.getState().selectedFaceId!
    useWallStore.getState().addHold(upperId, 100, 50)

    drawSeam('trim', rootFaceId(), [150, 150], [200, 150])
    expect(Object.keys(useWallStore.getState().wall.faces.byId)).toEqual([rootFaceId()])
    expect(holds()).toHaveLength(0)

    undo()

    expect(Object.keys(useWallStore.getState().wall.faces.byId).sort()).toEqual(
      [rootFaceId(), upperId].sort(),
    )
    expect(holds()).toHaveLength(1)
    expect(holds()[0].mount).toEqual(faceMount(upperId))
  })
})


describe('hold group edits', () => {
  beforeEach(resetStore)

  it('filters selection without changing the wall or history and arms the type a group shares', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 })
    const wall = useWallStore.getState().wall
    useWallStore.getState().setSelectedHoldType('crimp')
    useWallStore.getState().selectHolds(['hold_0', 'missing', 'hold_0', 'hold_1'])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_0', 'hold_1'])
    expect(useWallStore.getState().selectedHoldType).toBe('jug')
    expect(useWallStore.getState().wall).toBe(wall)
    expect(past()).toBe(0)
    useWallStore.getState().markHoldDeleting('hold_0')
    useWallStore.getState().selectHolds(['hold_0', 'hold_1'])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_1'])
    expect(useWallStore.getState().selectedHoldType).toBe('jug')
  })

  it('paints a group in one step and restores the group on undo and redo', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 }, { u: 240, v: 250 })
    useWallStore.getState().setHoldsColor(['hold_0', 'hold_1'], '#123456')
    expect(past()).toBe(1)
    expect(holds().map(h => h.color)).toEqual(['#123456', '#123456', undefined])
    undo()
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_0', 'hold_1'])
    redo()
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_0', 'hold_1'])
    expect(holds().map(h => h.color)).toEqual(['#123456', '#123456', undefined])
  })

  it('keeps separate paint actions separate and no-op paint preserves redo', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 })
    useWallStore.getState().setHoldsColor(['hold_0', 'hold_1'], '#123456')
    useWallStore.getState().setHoldsColor(['hold_0', 'hold_1'], '#654321')
    expect(past()).toBe(2)
    undo()
    const wall = useWallStore.getState().wall
    useWallStore.getState().selectHolds(['hold_1'])
    useWallStore.getState().setHoldsColor(['hold_0', 'hold_1', 'missing'], '#123456')
    expect(useWallStore.getState().wall).toBe(wall)
    expect(future()).toBe(1)
  })

  it('removes a group atomically and can undo while the exit animation runs', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 }, { u: 240, v: 250 })
    useWallStore.getState().selectHolds(['hold_0', 'hold_1'])
    useWallStore.getState().removeHolds(['hold_0', 'hold_1', 'hold_0'])
    expect(holds().map(h => h.id)).toEqual(['hold_2'])
    expect(useWallStore.getState().leavingHolds.map(h => h.id)).toEqual(['hold_0', 'hold_1'])
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
    expect(useWallStore.getState().deletingHoldIds).toEqual([])
    expect(past()).toBe(1)
    undo()
    expect(holds()).toHaveLength(3)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_0', 'hold_1'])
    expect(useWallStore.getState().leavingHolds).toEqual([])
    useWallStore.getState().dismissLeaving('hold_0')
    expect(holds()).toHaveLength(3)
    redo()
    expect(holds().map(h => h.id)).toEqual(['hold_2'])
    expect(useWallStore.getState().leavingHolds.map(h => h.id)).toEqual(['hold_0', 'hold_1'])
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })
})


describe('hold group no-ops and transient state', () => {
  beforeEach(resetStore)

  it('does not record painting the existing type color or missing targets', () => {
    seedHolds({ u: 60, v: 100 })
    const wall = useWallStore.getState().wall
    useWallStore.getState().setHoldsColor(['hold_0'], colors.holds.jug)
    useWallStore.getState().setHoldsColor(['missing'], '#123456')
    useWallStore.getState().removeHolds(['missing'])
    expect(useWallStore.getState().wall).toBe(wall)
    expect(past()).toBe(0)
  })

  it('keeps selection out of wall snapshots and resets it on tool changes and loads', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 })
    useWallStore.getState().selectHolds(['hold_0', 'hold_1'])
    useWallStore.getState().setHoldsColor(['hold_0', 'hold_1'], '#123456')
    const snapshot = useWallStore.temporal.getState().pastStates[0]
    expect(snapshot).not.toHaveProperty('selectedHoldIds')
    expect(snapshot.wall).not.toHaveProperty('selectedHoldIds')
    useWallStore.getState().setEditorMode('select')
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
    useWallStore.getState().selectHolds(['hold_0', 'hold_1'])
    useWallStore.getState().replaceWall(useWallStore.getState().wall)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })

  it('preserves unremoved selections and keeps individual group deletes separate', () => {
    seedHolds({ u: 60, v: 100 }, { u: 180, v: 100 }, { u: 240, v: 250 })
    useWallStore.getState().selectHolds(['hold_0', 'hold_1', 'hold_2'])
    useWallStore.getState().removeHolds(['hold_0'])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_1', 'hold_2'])
    useWallStore.getState().removeHolds(['hold_1'])
    expect(past()).toBe(2)
    undo()
    expect(holds().map(h => h.id)).toEqual(['hold_1', 'hold_2'])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['hold_1'])
  })
})


it('does not create history for the same custom color with different hex casing', () => {
  resetStore()
  seedHolds({ u: 60, v: 100 })
  useWallStore.getState().setHoldsColor(['hold_0'], '#aabbcc')
  const wall = useWallStore.getState().wall
  useWallStore.getState().setHoldsColor(['hold_0'], '#AABBCC')
  expect(useWallStore.getState().wall).toBe(wall)
  expect(past()).toBe(1)
})
