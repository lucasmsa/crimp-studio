import { describe, it, expect, beforeEach } from 'vitest'
import { useWallStore } from '../wallStore'
import type { Hold, HoldType } from '../wallStore'
import { createRootFaceTree, findWallOverlaps, rectOutline, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import {
  measureHoldFootprint,
  measureWorstCaseFootprint,
} from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { faceMount } from '@crimp-studio/wall-geometry'
import { mountedFaceId } from '@crimp-studio/wall-geometry'
import { wallPlacements } from '@/stores/utils/holdMounts'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'

const PANEL = '#E8D5B7'

const WIDTH = 300
const HEIGHT = 400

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

const rootFaceId = () => useWallStore.getState().wall.faces.rootId

/** Places a hold on the root face, which is the whole wall until it is cut */
function place(u: number, v: number) {
  useWallStore.getState().addHold(rootFaceId(), u, v)
}

/** The k-th T-nut from a panel's corner, in cm: where placed and dragged holds bolt (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

/** An outline matcher that ignores float noise from intersecting the seam with the border */
const closeToOutline = (outline: readonly (readonly [number, number])[]) => outline.map((point) => point.map((c) => expect.closeTo(c, 6)))

/** Draws a seam through the store, as a drag would: press, aim, let go */
function drawSeam(tool: 'blade' | 'trim', faceId: string, anchor: [number, number], toward: [number, number]) {
  const { beginSeam, aimSeam, releaseSeam } = useWallStore.getState()
  beginSeam(tool, faceId, anchor)
  aimSeam(toward)
  releaseSeam()
}

/** Cuts the root level, `at` cm up, selecting the new upper face */
function cutLevel(at: number) {
  drawSeam('blade', rootFaceId(), [WIDTH / 2, at], [WIDTH / 2 + 50, at])
}

/** Cuts the root upright, `at` cm across, selecting the new right-hand face */
function cutUpright(at: number) {
  drawSeam('blade', rootFaceId(), [at, HEIGHT / 2], [at, HEIGHT / 2 + 50])
}

/**
 * Holds on the root face with one box each, in placement order. A placed hold
 * takes whichever GLB variant its generated id hashes to, so its footprint
 * differs run to run; a test that measures a gap states the box instead.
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
        collisionBox: { halfW: 20, halfH: 20, depth: 10 },
      })),
    },
  }))
}

const holdsNow = () => useWallStore.getState().wall.holds

/** A hold as a carried position on its surface, which is what a group drag hands the store */
const positionOf = (hold: Hold) => ({ id: hold.id, faceId: mountedFaceId(hold)!, u: hold.u, v: hold.v, onWall: true })

const wallOverlaps = () =>
  findWallOverlaps(useWallStore.getState().wall.faces, wallPlacements(useWallStore.getState().wall.holds))

/* The widest volume, since the small types all draw at the same legible floor */
function wideVolume() {
  return getModelVariants('volume')
    .map((model) => ({ variant: model.variant, halfW: measureHoldFootprint('volume', model.variant, 10).halfW }))
    .reduce((a, b) => (a.halfW > b.halfW ? a : b)).variant
}

function armWideVolume() {
  useWallStore.getState().setSelectedHoldType('volume')
  useWallStore.getState().setSelectedVariant(wideVolume())
}

describe('wallStore', () => {
  beforeEach(() => {
    resetStore()
  })

  describe('addHold', () => {
    it('adds a hold bolted to the T-nut nearest the given position', () => {
      place(100, 200)

      const holds = useWallStore.getState().wall.holds
      expect(holds).toHaveLength(1)
      expect(holds[0].u).toBeCloseTo(6.5 * TNUT_PITCH_CM)
      expect(holds[0].v).toBeCloseTo(13.5 * TNUT_PITCH_CM)
      expect(holds[0].mount).toEqual(faceMount(rootFaceId()))
      expect(holds[0].type).toBe('jug')
      expect(holds[0].size).toBe(10)
    })

    it('selects the hold it placed, so its card opens on it', () => {
      useWallStore.getState().selectFace(rootFaceId())

      place(100, 200)

      const [hold] = useWallStore.getState().wall.holds
      expect(useWallStore.getState().selectedHoldIds).toEqual([hold.id])
      expect(useWallStore.getState().placedHoldId).toBe(hold.id)
      expect(useWallStore.getState().selectedFaceId).toBeNull()
    })

    it('keeps a type on random after placing it, rather than arming the model it rolled', () => {
      useWallStore.getState().setSelectedHoldType('crimp')
      useWallStore.getState().setSelectedVariant(null)

      place(100, 200)

      expect(useWallStore.getState().variantByType.crimp).toBeNull()
    })

    it('forgets where a selection came from once a hold is picked by hand', () => {
      place(100, 200)
      const [hold] = useWallStore.getState().wall.holds

      useWallStore.getState().selectHold(hold.id)

      expect(useWallStore.getState().placedHoldId).toBeNull()
    })

    it('uses the currently selected hold type', () => {
      useWallStore.getState().setSelectedHoldType('crimp')
      place(50, 50)

      expect(useWallStore.getState().wall.holds[0].type).toBe('crimp')
    })

    it('generates unique ids', () => {
      place(10, 10)
      place(100, 100)

      const holds = useWallStore.getState().wall.holds
      expect(holds[0].id).not.toBe(holds[1].id)
    })

    it('assigns a model variant for types with GLB models', () => {
      place(100, 200)

      const hold = useWallStore.getState().wall.holds[0]
      expect(hold.type).toBe('jug')
      expect(hold.variant).toBeDefined()
    })

    it('assigns a model variant for volume holds', () => {
      useWallStore.getState().setSelectedHoldType('volume')
      place(100, 200)

      expect(useWallStore.getState().wall.holds[0].variant).toMatch(/^vol_/)
    })

    it('uses the explicitly selected variant when set', () => {
      useWallStore.getState().setSelectedHoldType('volume')
      useWallStore.getState().setSelectedVariant('vol_rail_long')
      place(100, 200)

      expect(useWallStore.getState().wall.holds[0].variant).toBe('vol_rail_long')
    })

    it('falls back to a random model when the armed one is invalid for the type', () => {
      useWallStore.getState().setSelectedHoldType('jug')
      useWallStore.getState().setSelectedVariant('vol_rail_long')
      place(100, 200)

      const variant = useWallStore.getState().wall.holds[0].variant
      expect(variant).toBeDefined()
      expect(variant).not.toBe('vol_rail_long')
    })

    it('pulls placements at the face edge inward by the hold extents', () => {
      place(300, 400)

      const hold = useWallStore.getState().wall.holds[0]
      expect(hold.u + hold.collisionBox!.halfW).toBeLessThanOrEqual(300)
      expect(hold.v + hold.collisionBox!.halfH).toBeLessThanOrEqual(400)
    })

    it('marks a hold as deleting and deselects it, then removeHold clears both', () => {
      place(100, 200)
      const id = useWallStore.getState().wall.holds[0].id
      useWallStore.getState().selectHold(id)

      useWallStore.getState().markHoldDeleting(id)

      expect(useWallStore.getState().deletingHoldIds).toContain(id)
      expect(useWallStore.getState().selectedHoldIds).toEqual([])

      useWallStore.getState().removeHold(id)

      expect(useWallStore.getState().deletingHoldIds).not.toContain(id)
      expect(useWallStore.getState().wall.holds).toHaveLength(0)
    })

    it('remembers a model per type, so switching type and back keeps the pick', () => {
      useWallStore.getState().setSelectedHoldType('volume')
      useWallStore.getState().setSelectedVariant('vol_box')

      useWallStore.getState().setSelectedHoldType('crimp')
      expect(useWallStore.getState().variantByType.crimp).toBeUndefined()

      useWallStore.getState().setSelectedHoldType('volume')
      expect(useWallStore.getState().variantByType.volume).toBe('vol_box')
    })

    it('sets a collision box from the model dimensions at placement', () => {
      place(100, 200)

      const box = useWallStore.getState().wall.holds[0].collisionBox
      expect(box).toBeDefined()
      expect(box!.halfW).toBeGreaterThan(0)
      expect(box!.halfH).toBeGreaterThan(0)
    })

    it('blocks placement when colliding with an existing hold (same position)', () => {
      place(100, 100)

      place(100, 100)

      expect(useWallStore.getState().wall.holds).toHaveLength(1)
    })

    it('allows placement when far enough from existing holds', () => {
      place(100, 100)

      place(300, 300)

      expect(useWallStore.getState().wall.holds).toHaveLength(2)
    })
  })

  describe('carrying a selected group', () => {
    it('replaces all old positions before collision checks and commits one undo step', () => {
      seedHolds({ u: 100, v: 150 }, { u: 150, v: 150 })
      useWallStore.temporal.getState().clear()
      const original = useWallStore.getState().wall
      const positions = original.holds.map((hold) => ({ ...positionOf(hold), u: hold.u + 50 }))
      useWallStore.getState().holdGroup(positions)
      expect(useWallStore.getState().heldHolds.every((hold) => hold.clear)).toBe(true)
      expect(useWallStore.getState().wall).toBe(original)
      expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
      useWallStore.getState().dropHold()
      expect(holdsNow().map((hold) => hold.u)).toEqual([150, 200])
      expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
      useWallStore.temporal.getState().undo()
      expect(useWallStore.getState().wall).toBe(original)
    })

    it.each(['edge', 'collision', 'missing-target', 'member-overlap'])('rejects the entire group for %s without clamping or history changes', (reason) => {
      seedHolds({ u: 100, v: 150 }, { u: 150, v: 150 }, { u: 200, v: 250 })
      useWallStore.temporal.getState().clear()
      const original = useWallStore.getState().wall
      const positions = original.holds.slice(0, 2).map((hold) => ({ ...positionOf(hold), v: 250 }))
      if (reason === 'edge') positions[0].u = -30
      if (reason === 'collision') positions[0].u = 200
      if (reason === 'missing-target') positions[0].onWall = false
      if (reason === 'member-overlap') positions[0].u = positions[1].u
      useWallStore.getState().holdGroup(positions)
      expect(useWallStore.getState().heldHolds.some((hold) => !hold.clear)).toBe(true)
      expect(useWallStore.getState().heldHolds[0].u).toBe(positions[0].u)
      useWallStore.getState().dropHold()
      expect(useWallStore.getState().wall).toBe(original)
      expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
    })

    it('revalidates on release and cancels without editing', () => {
      seedHolds({ u: 100, v: 150 }, { u: 150, v: 150 }, { u: 200, v: 250 })
      const positions = holdsNow().slice(0, 2).map((hold) => ({ ...positionOf(hold), v: 250 }))
      useWallStore.getState().holdGroup(positions)
      expect(useWallStore.getState().heldHolds.every((hold) => hold.clear)).toBe(true)
      useWallStore.setState((state) => ({ wall: { ...state.wall, holds: state.wall.holds.map((hold, i) => i === 2 ? { ...hold, u: 100 } : hold) } }))
      const original = useWallStore.getState().wall
      useWallStore.getState().dropHold()
      expect(useWallStore.getState().wall).toBe(original)
      useWallStore.getState().holdGroup(positions)
      useWallStore.getState().cancelHoldDrag()
      expect(useWallStore.getState().heldHolds).toEqual([])
      expect(useWallStore.getState().wall).toBe(original)
    })
  })

  describe('carrying a hold with the pointer', () => {
    it('moves the preview without moving the wall', () => {
      seedHolds({ u: 100, v: 250 })
      const [hold] = holdsNow()

      useWallStore.getState().holdHold(hold.id, 200, 300)

      expect(useWallStore.getState().heldHolds[0]).toMatchObject({ u: expect.closeTo(nut(13), 6), v: expect.closeTo(nut(19), 6), clear: true })
      expect(holdsNow()[0]).toMatchObject({ u: 100, v: 250 })
    })

    it('lands the hold on the T-nut where it was let go, when it fits', () => {
      seedHolds({ u: 100, v: 250 })
      const [hold] = holdsNow()
      useWallStore.getState().holdHold(hold.id, 200, 300)

      useWallStore.getState().dropHold()

      expect(holdsNow()[0]).toMatchObject({ u: expect.closeTo(nut(13), 6), v: expect.closeTo(nut(19), 6) })
      expect(useWallStore.getState().heldHolds).toEqual([])
    })

    it('goes where the pointer goes, even onto a neighbour, and says whose spot it is', () => {
      seedHolds({ u: nut(6), v: nut(16) }, { u: nut(13), v: nut(16) })
      const [moving, sitting] = holdsNow()

      useWallStore.getState().holdHold(moving.id, nut(13), nut(16))

      expect(useWallStore.getState().heldHolds[0]).toMatchObject({
        u: expect.closeTo(nut(13), 6),
        v: expect.closeTo(nut(16), 6),
        clear: false,
        blockedHoldIds: [sitting.id],
      })
    })

    it('springs back when it is let go with nowhere to land', () => {
      seedHolds({ u: 100, v: 250 }, { u: 200, v: 250 })
      const [moving] = holdsNow()
      useWallStore.getState().holdHold(moving.id, 200, 250)

      useWallStore.getState().dropHold()

      expect(holdsNow()[0]).toMatchObject({ u: 100, v: 250 })
      expect(useWallStore.getState().heldHolds).toEqual([])
      expect(wallOverlaps()).toHaveLength(0)
    })

    it('keeps the hold on the plywood, since a hold off it is bolted to nothing', () => {
      seedHolds({ u: 100, v: 250 })
      const [hold] = holdsNow()

      useWallStore.getState().holdHold(hold.id, 5000, 5000)

      const held = useWallStore.getState().heldHolds[0]!
      expect(held.u).toBeLessThanOrEqual(WIDTH)
      expect(held.v).toBeLessThanOrEqual(HEIGHT)
      expect(held.clear).toBe(true)
    })

    it('hands the hold to the panel under the pointer', () => {
      place(150, 100)
      const hold = useWallStore.getState().wall.holds[0]
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().holdHold(hold.id, 150, 60, upperId)
      useWallStore.getState().dropHold()

      expect(useWallStore.getState().wall.holds[0].mount).toEqual(faceMount(upperId))
    })

    it('does nothing on a drop that never started', () => {
      seedHolds({ u: 100, v: 250 })

      useWallStore.getState().dropHold()

      expect(holdsNow()[0]).toMatchObject({ u: 100, v: 250 })
    })
  })

  describe('changing a hold that is already on the wall', () => {
    /* The widest jug model, so a retype is a real change in footprint rather
       than whichever model an id happens to hash to */
    const WIDE_JUG = 'ch3_xs'


    function armJugModel() {
      useWallStore.getState().setSelectedHoldType('jug')
      useWallStore.getState().setSelectedVariant(WIDE_JUG)
      useWallStore.getState().setSelectedHoldType('crimp')
    }

    it('retypes a hold and re-measures it for its new shape', () => {
      armJugModel()
      place(150, 250)
      const before = useWallStore.getState().wall.holds[0]

      useWallStore.getState().setHoldType(before.id, 'jug')

      const after = useWallStore.getState().wall.holds[0]
      expect(after.type).toBe('jug')
      expect(after.variant).toBe(WIDE_JUG)
      expect(after.collisionBox).toEqual(measureHoldFootprint('jug', WIDE_JUG, after.size))
    })

    it('refuses a type the wall has no room for', () => {
      armWideVolume()
      useWallStore.getState().setSelectedHoldType('crimp')
      const crimp = measureWorstCaseFootprint('crimp', 10)
      const volume = measureHoldFootprint('volume', wideVolume(), 10)
      /* Far enough apart for two crimps, nowhere near enough for a volume */
      const gap = crimp.halfW * 2 + 2
      expect(gap).toBeLessThan(crimp.halfW + volume.halfW)

      place(150, 250)
      place(150 + gap, 250)
      const [moving] = useWallStore.getState().wall.holds

      useWallStore.getState().setHoldType(moving.id, 'volume')

      expect(useWallStore.getState().wall.holds[0].type).toBe('crimp')
      expect(wallOverlaps()).toHaveLength(0)
    })

    it('gives a hold another model of its own type', () => {
      place(150, 250)
      const hold = useWallStore.getState().wall.holds[0]
      const other = getModelVariants('jug').find((model) => model.variant !== hold.variant)!

      useWallStore.getState().setHoldVariant(hold.id, other.variant)

      const after = useWallStore.getState().wall.holds[0]
      expect(after.variant).toBe(other.variant)
      expect(after.collisionBox).toEqual(measureHoldFootprint('jug', other.variant, after.size))
    })

    it('rolls a hold onto a model it was not already wearing', () => {
      place(150, 250)
      const before = useWallStore.getState().wall.holds[0]

      useWallStore.getState().rollHoldVariant(before.id)

      const after = useWallStore.getState().wall.holds[0]
      expect(after.variant).not.toBe(before.variant)
      expect(getModelVariants('jug').map((model) => model.variant)).toContain(after.variant)
    })

    it('arms random after a roll, since the click asked to be surprised', () => {
      place(150, 250)
      const hold = useWallStore.getState().wall.holds[0]
      useWallStore.getState().setSelectedVariant(hold.variant!)

      useWallStore.getState().rollHoldVariant(hold.id)

      expect(useWallStore.getState().variantByType.jug).toBeNull()
    })

    it('arms what a hold is when it is selected, so letting go leaves the rail there', () => {
      useWallStore.getState().setSelectedHoldType('volume')
      place(150, 250)
      const volume = useWallStore.getState().wall.holds[0]
      useWallStore.getState().setSelectedHoldType('crimp')

      useWallStore.getState().selectHold(volume.id)

      expect(useWallStore.getState().selectedHoldType).toBe('volume')
      expect(useWallStore.getState().variantByType.volume).toBe(volume.variant)
    })
  })

  describe('changing a selected group', () => {
    function seedTyped(...holds: Array<{ type: HoldType; u: number; v: number; variant?: string }>) {
      useWallStore.setState((state) => ({
        wall: {
          ...state.wall,
          holds: holds.map(({ type, u, v, variant }, index) => {
            const model = variant ?? getModelVariants(type)[0].variant
            return {
              id: `hold_${index}`,
              type,
              mount: faceMount(state.wall.faces.rootId),
              size: 10,
              u,
              v,
              variant: model,
              collisionBox: measureHoldFootprint(type, model, 10),
            }
          }),
        },
      }))
      useWallStore.temporal.getState().clear()
    }

    const ids = () => holdsNow().map((hold) => hold.id)
    const historyLength = () => useWallStore.temporal.getState().pastStates.length

    it('turns every hold on its own bolt as one undo step', () => {
      seedTyped({ type: 'pinch', u: 80, v: 150 }, { type: 'pinch', u: 220, v: 300 })
      const before = holdsNow()

      useWallStore.getState().rotateHolds(ids())

      const after = holdsNow()
      after.forEach((hold, index) => {
        expect(hold.rotation).not.toBe(before[index].rotation ?? 0)
        expect([hold.u, hold.v]).toEqual([before[index].u, before[index].v])
        expect(hold.collisionBox).toEqual(measureHoldFootprint('pinch', hold.variant, 10, hold.rotation))
      })
      expect(historyLength()).toBe(1)
      useWallStore.temporal.getState().undo()
      expect(holdsNow()).toEqual(before)
    })

    it('retypes a mixed group, leaving members already of that type alone', () => {
      seedTyped({ type: 'crimp', u: 80, v: 150 }, { type: 'jug', u: 220, v: 300 })
      const [, jug] = holdsNow()

      useWallStore.getState().setHoldsType(ids(), 'jug')

      const after = holdsNow()
      expect(after.map((hold) => hold.type)).toEqual(['jug', 'jug'])
      expect(after[1]).toBe(jug)
      expect(after[0].collisionBox).toEqual(measureHoldFootprint('jug', after[0].variant, 10))
      expect(historyLength()).toBe(1)
    })

    it('refuses the whole group when one member has no room for the type', () => {
      armWideVolume()
      const crimp = measureWorstCaseFootprint('crimp', 10)
      seedTyped(
        { type: 'crimp', u: 150, v: 250 },
        { type: 'crimp', u: 150 + crimp.halfW * 2 + 2, v: 250 },
        { type: 'crimp', u: 60, v: 60 },
      )
      const before = useWallStore.getState().wall

      useWallStore.getState().setHoldsType(['hold_0', 'hold_2'], 'volume')

      expect(useWallStore.getState().wall).toBe(before)
      expect(historyLength()).toBe(0)
    })

    it('checks members against each other, not only against the holds left behind', () => {
      armWideVolume()
      const crimp = measureWorstCaseFootprint('crimp', 10)
      const volume = measureHoldFootprint('volume', wideVolume(), 10)
      /* Room for one volume beside a crimp, not for two volumes side by side */
      const gap = crimp.halfW + volume.halfW + 3
      expect(gap).toBeLessThan(volume.halfW * 2)
      seedTyped({ type: 'crimp', u: 110, v: 250 }, { type: 'crimp', u: 110 + gap, v: 250 })
      useWallStore.getState().setHoldsType(['hold_0'], 'volume')
      expect(holdsNow()[0].type).toBe('volume')
      useWallStore.getState().setHoldsType(['hold_0'], 'crimp')
      const before = useWallStore.getState().wall

      useWallStore.getState().setHoldsType(ids(), 'volume')

      expect(useWallStore.getState().wall).toBe(before)
    })

    it('gives every member the same model of their shared type', () => {
      const [first, second] = getModelVariants('jug')
      seedTyped({ type: 'jug', u: 80, v: 150, variant: first.variant }, { type: 'jug', u: 220, v: 300, variant: second.variant })

      useWallStore.getState().setHoldsVariant(ids(), second.variant)

      expect(holdsNow().map((hold) => hold.variant)).toEqual([second.variant, second.variant])
      expect(historyLength()).toBe(1)
    })

    it('rolls each member onto a model it was not wearing, and arms random', () => {
      seedTyped({ type: 'jug', u: 80, v: 150 }, { type: 'jug', u: 220, v: 300 })
      const before = holdsNow()
      useWallStore.getState().setSelectedVariant(before[0].variant!)

      useWallStore.getState().rollHoldsVariant(ids())

      holdsNow().forEach((hold, index) => expect(hold.variant).not.toBe(before[index].variant))
      expect(useWallStore.getState().variantByType.jug).toBeNull()
      expect(historyLength()).toBe(1)
    })

    it('arms the type a selected group shares, and leaves the rail alone for a mixed one', () => {
      seedTyped({ type: 'pinch', u: 80, v: 150 }, { type: 'pinch', u: 220, v: 300 }, { type: 'jug', u: 60, v: 60 })
      useWallStore.getState().setSelectedHoldType('crimp')

      useWallStore.getState().selectHolds(['hold_0', 'hold_1'])
      expect(useWallStore.getState().selectedHoldType).toBe('pinch')

      useWallStore.getState().setSelectedHoldType('crimp')
      useWallStore.getState().selectHolds(ids())
      expect(useWallStore.getState().selectedHoldType).toBe('crimp')
    })
  })

  describe('removeHold', () => {
    it('removes the hold with the given id', () => {
      place(100, 100)
      const holdId = useWallStore.getState().wall.holds[0].id

      useWallStore.getState().removeHold(holdId)

      expect(useWallStore.getState().wall.holds).toHaveLength(0)
    })

    it('deselects the hold if it was selected', () => {
      place(100, 100)
      const holdId = useWallStore.getState().wall.holds[0].id
      useWallStore.getState().selectHold(holdId)

      useWallStore.getState().removeHold(holdId)

      expect(useWallStore.getState().selectedHoldIds).toEqual([])
    })

    it('keeps selection if a different hold is removed', () => {
      place(100, 100)
      place(200, 200)
      const [hold1, hold2] = useWallStore.getState().wall.holds
      useWallStore.getState().selectHold(hold1.id)

      useWallStore.getState().removeHold(hold2.id)

      expect(useWallStore.getState().selectedHoldIds).toEqual([hold1.id])
    })
  })

  describe('setHoldColor', () => {
    it('sets a custom color on a hold', () => {
      place(100, 100)
      const holdId = useWallStore.getState().wall.holds[0].id

      useWallStore.getState().setHoldColor(holdId, '#FF0000')

      expect(useWallStore.getState().wall.holds[0].color).toBe('#FF0000')
    })
  })

  describe('reportCollisionBox', () => {
    it('does not rewrite the wall when a hold remounts on a different preview panel', () => {
      seedHolds({ u: 100, v: 150 })
      const original = useWallStore.getState().wall
      const hold = original.holds[0]
      useWallStore.getState().reportCollisionBox(hold.id, { ...hold.collisionBox! })
      expect(useWallStore.getState().wall).toBe(original)
    })

    it('replaces the measured box and touches nothing else', () => {
      place(100, 100)
      const before = useWallStore.getState().wall.holds[0]
      const marker = useWallStore.getState().lastEdit

      useWallStore.getState().reportCollisionBox(before.id, { halfW: 7, halfH: 8, depth: 9 })

      const after = useWallStore.getState().wall.holds[0]
      expect(after.collisionBox).toEqual({ halfW: 7, halfH: 8, depth: 9 })
      expect(after.u).toBe(before.u)
      expect(after.v).toBe(before.v)
      /* A measurement leaves the edit marker alone, which is what keeps it out of history */
      expect(useWallStore.getState().lastEdit).toBe(marker)
    })
  })

  describe('selectHold', () => {
    it('selects a hold by id', () => {
      place(100, 100)
      const holdId = useWallStore.getState().wall.holds[0].id

      useWallStore.getState().selectHold(holdId)

      expect(useWallStore.getState().selectedHoldIds).toEqual([holdId])
    })

    it('deselects when null is passed', () => {
      place(100, 100)
      const holdId = useWallStore.getState().wall.holds[0].id
      useWallStore.getState().selectHold(holdId)

      useWallStore.getState().selectHold(null)

      expect(useWallStore.getState().selectedHoldIds).toEqual([])
    })
  })

  describe('clearHolds', () => {
    it('removes all holds', () => {
      place(100, 100)
      place(200, 200)

      useWallStore.getState().clearHolds()

      expect(useWallStore.getState().wall.holds).toHaveLength(0)
    })

    it('deselects the selected hold', () => {
      place(100, 100)
      useWallStore.getState().selectHold(useWallStore.getState().wall.holds[0].id)

      useWallStore.getState().clearHolds()

      expect(useWallStore.getState().selectedHoldIds).toEqual([])
    })
  })

  describe('the wall never clips', () => {
    it('stops a bend where the panel would pass through the one below it', () => {
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!
      useWallStore.getState().setFaceAngle(upperId, 90)

      /* Asking the base to lean out swings the roof above it down into itself */
      useWallStore.getState().setFaceAngle(rootFaceId(), 60)

      const { wall } = useWallStore.getState()
      expect(wall.faces.byId[rootFaceId()].angle).toBeLessThan(60)
      expect(findWallOverlaps(wall.faces, wallPlacements(wall.holds))).toHaveLength(0)
    })

    it('points at the hold that stopped a bend', () => {
      /* An arete swung past a right angle sweeps back over the face it hinges
         on, and a hold near that seam is what it runs into */
      cutUpright(200)
      const finId = useWallStore.getState().selectedFaceId!
      /* Seeded, not placed: a bolted hold sits at least half a pitch plus its
         half-width from the seam, which the fin clears at this angle */
      seedHolds({ u: 13 * TNUT_PITCH_CM - 21, v: 200 })
      const holdId = useWallStore.getState().wall.holds[0].id

      useWallStore.getState().setFaceAngle(finId, 135)

      expect(useWallStore.getState().blockingHoldIds).toContain(holdId)
      expect(useWallStore.getState().wall.faces.byId[finId].angle).toBeLessThan(135)
    })

    it('stops a hold on the last T-nut short of the one it is dragged onto', () => {
      seedHolds({ u: nut(6), v: nut(16) }, { u: nut(13), v: nut(16) })
      const [first, second] = holdsNow()

      useWallStore.getState().moveHold(second.id, first.u, first.v)

      /* 20cm half-boxes and a centimetre of air make contact at 41cm apart; the
         last nut short of that is three nuts, 45.75cm, away (ADR-025) */
      const moved = holdsNow()[1]
      expect(moved.u).toBeCloseTo(nut(9))
      expect(wallOverlaps()).toHaveLength(0)
    })

    it('slides a hold along its neighbour to the last T-nut that fits instead of freezing it', () => {
      seedHolds({ u: nut(6), v: nut(16) }, { u: nut(13), v: nut(16) })
      const [mover] = holdsNow()

      /* Dragged up two nuts and across into the neighbour. It cannot have the
         column, and 30.5cm of climb is not enough to clear the 40cm of boxes
         either, so it takes the climb and stops on the last nut short of contact,
         about 41cm off, which is nut 10 (ADR-025) */
      useWallStore.getState().moveHold(mover.id, nut(13), nut(18))

      const moved = holdsNow()[0]
      expect(moved.v).toBeCloseTo(nut(18))
      expect(moved.u).toBeCloseTo(nut(10))
      expect(wallOverlaps()).toHaveLength(0)
    })

    it('moves a hold that fits', () => {
      place(100, 250)
      const hold = useWallStore.getState().wall.holds[0]

      useWallStore.getState().moveHold(hold.id, 200, 300)

      expect(useWallStore.getState().wall.holds[0]).toMatchObject({ u: expect.closeTo(nut(13), 6), v: expect.closeTo(nut(19), 6) })
    })

    it('hands a hold to the panel it is dragged onto', () => {
      place(150, 100)
      const hold = useWallStore.getState().wall.holds[0]
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().moveHold(hold.id, 150, 60, upperId)

      expect(useWallStore.getState().wall.holds[0]).toMatchObject({
        mount: faceMount(upperId),
        u: expect.closeTo(nut(9), 6),
        v: expect.closeTo(nut(3), 6),
      })
    })

    it('refuses to hand a hold over onto another hold', () => {
      place(150, 100)
      const moving = useWallStore.getState().wall.holds[0]
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!
      useWallStore.getState().addHold(upperId, 150, 60)

      useWallStore.getState().moveHold(moving.id, 150, 60, upperId)

      expect(useWallStore.getState().wall.holds[0].mount).toEqual(faceMount(rootFaceId()))
    })

    it('re-measures a hold when it turns, since a turned box covers different plywood', () => {
      useWallStore.getState().setSelectedHoldType('pinch')
      place(200, 250)
      const before = useWallStore.getState().wall.holds[0]

      useWallStore.getState().rotateHold(before.id)

      const after = useWallStore.getState().wall.holds[0]
      expect(after.rotation).not.toBe(before.rotation)
      expect(after.collisionBox).not.toEqual(before.collisionBox)
    })
  })

  describe('setFaceColor', () => {
    it('paints one panel', () => {
      useWallStore.getState().setFaceColor(rootFaceId(), '#FF5722')

      expect(useWallStore.getState().wall.faces.byId[rootFaceId()].color).toBe('#FF5722')
    })

    it('leaves the neighbouring panel alone', () => {
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().setFaceColor(upperId, '#FF5722')

      expect(useWallStore.getState().wall.faces.byId[rootFaceId()].color).toBe(PANEL)
    })
  })

  describe('trim and a selected side', () => {
    it('keeps a prow side selected when an unrelated panel is trimmed', () => {
      cutUpright(150)
      const rightId = useWallStore.getState().selectedFaceId!
      drawSeam('blade', rightId, [250, 50], [250, 100])
      const shapedId = useWallStore.getState().selectedFaceId!
      drawSeam('blade', rootFaceId(), [50, 250], [100, 250])
      const trimmedId = useWallStore.getState().selectedFaceId!
      const { beginShape, previewShape, commitShape } = useWallStore.getState()
      beginShape(shapedId)
      previewShape({ depth: 60, tilt: 0 })
      commitShape()
      const sideId = Object.values(resolveWallSurfaces(useWallStore.getState().wall.faces).byId)
        .find((surface) => surface.ownerId === shapedId && surface.kind === 'side')!.id
      useWallStore.getState().selectFace(sideId)
      const outline = useWallStore.getState().wall.faces.byId[trimmedId].outline

      drawSeam('trim', trimmedId, [120, 20], [120, 60])

      expect(useWallStore.getState().wall.faces.byId[trimmedId].outline).not.toEqual(outline)
      expect(useWallStore.getState().selectedFaceId).toBe(sideId)
    })
  })

  describe('writes that change nothing', () => {
    it('leave the state object alone, so a still pointer re-renders nothing', () => {
      place(100, 200)
      const id = useWallStore.getState().wall.holds[0].id
      const faceId = rootFaceId()
      const still = () => useWallStore.getState()

      useWallStore.getState().holdHold(id, 150, 220, faceId)
      let before = still()
      useWallStore.getState().holdHold(id, 150, 220, faceId)
      expect(still()).toBe(before)
      useWallStore.getState().cancelHoldDrag()

      useWallStore.getState().holdGroup([{ id, faceId, u: 150, v: 220, onWall: true }])
      before = still()
      useWallStore.getState().holdGroup([{ id, faceId, u: 150, v: 220, onWall: true }])
      expect(still()).toBe(before)
      useWallStore.getState().cancelHoldDrag()

      useWallStore.getState().beginSeam('blade', faceId, [50, 300])
      useWallStore.getState().aimSeam([120, 300])
      before = still()
      useWallStore.getState().aimSeam([120, 300])
      expect(still()).toBe(before)
      useWallStore.getState().cancelSeam()

      cutLevel(250)
      const upperId = still().selectedFaceId!
      useWallStore.getState().setFaceAngle(upperId, 0)
      before = still()
      useWallStore.getState().setFaceAngle(upperId, 0)
      expect(still()).toBe(before)
    })
  })

  describe('paintAllPanels', () => {
    it('paints every panel front and every shaped side in one undo step', () => {
      cutLevel(250)
      const wall = useWallStore.getState().wall
      const root = wall.faces.byId[rootFaceId()]
      useWallStore.setState({ wall: { ...wall, faces: { ...wall.faces, byId: {
        ...wall.faces.byId, [root.id]: { ...root, shape: { depth: 50, tilt: 0 } },
      } } } })
      useWallStore.temporal.getState().clear()

      useWallStore.getState().paintAllPanels('#FF5722')

      const painted = useWallStore.getState().wall
      const surfaces = Object.values(resolveWallSurfaces(painted.faces).byId)
      expect(surfaces.filter((surface) => surface.kind !== 'front').length).toBeGreaterThan(0)
      expect(surfaces.every((surface) => surface.color === '#FF5722')).toBe(true)
      expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    })

    it('adds no undo step when every panel already has the colour', () => {
      useWallStore.getState().paintAllPanels(PANEL)

      expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
    })
  })

  describe('selectHoldsLike', () => {
    it('selects every hold with the same colour, painted or default', () => {
      useWallStore.getState().setSelectedHoldType('crimp')
      place(50, 50)
      place(150, 50)
      place(250, 50)
      const [a, b, c] = useWallStore.getState().wall.holds
      useWallStore.getState().setHoldsColor([a.id, c.id], '#1E88E5')

      useWallStore.getState().selectHoldsLike(a.id)
      expect(useWallStore.getState().selectedHoldIds).toEqual([a.id, c.id])

      useWallStore.getState().selectHoldsLike(b.id)
      expect(useWallStore.getState().selectedHoldIds).toEqual([b.id])
    })
  })

  describe('drawing a seam', () => {
    it('cuts on the T-nut crossing nearest the drawn seam and selects the new face', () => {
      cutLevel(250)

      const { wall, selectedFaceId, drawnSeam, justCut } = useWallStore.getState()
      expect(Object.keys(wall.faces.byId)).toHaveLength(2)
      expect(selectedFaceId).not.toBeNull()
      expect(justCut?.faceId).toBe(selectedFaceId)
      expect(drawnSeam).toBeNull()
      expect(wall.faces.byId[rootFaceId()].outline).toEqual(closeToOutline(rectOutline(WIDTH, 16 * TNUT_PITCH_CM)))
    })

    it('shows a seam through a hold as refused, and lets go of it without cutting', () => {
      /* A stated 20cm half-box: seams run between nuts and bolted holds on them,
         so only a hold taller than a pitch reaches the seam beside it */
      seedHolds({ u: 150, v: 250 })
      const before = useWallStore.getState().wall
      const holdId = before.holds[0].id

      useWallStore.getState().beginSeam('blade', rootFaceId(), [50, 250])
      useWallStore.getState().aimSeam([100, 250])

      const drawn = useWallStore.getState().drawnSeam!
      expect(drawn.clear).toBe(false)
      expect(drawn.reason).toBe('holds-in-the-way')
      expect(drawn.blockedHoldIds).toEqual([holdId])

      useWallStore.getState().releaseSeam()
      expect(useWallStore.getState().wall).toBe(before)
      expect(useWallStore.getState().drawnSeam).toBeNull()
    })

    it('moves holds above the seam onto the new face', () => {
      place(150, 350)
      cutLevel(250)

      const hold = useWallStore.getState().wall.holds[0]
      expect(hold.mount).toEqual(faceMount(useWallStore.getState().selectedFaceId!))
      expect(hold.v).toBeCloseTo(nut(22) - 16 * TNUT_PITCH_CM)
    })

    it('reads the seam angle in the plywood terms, and cancels cleanly', () => {
      useWallStore.getState().beginSeam('blade', rootFaceId(), [150, 200])
      useWallStore.getState().aimSeam([150, 300])
      expect(useWallStore.getState().drawnSeam?.angleDeg).toBe(90)

      useWallStore.getState().cancelSeam()
      expect(useWallStore.getState().drawnSeam).toBeNull()
    })

    it('does nothing on a release that never drew a line', () => {
      const before = useWallStore.getState().wall
      useWallStore.getState().beginSeam('blade', rootFaceId(), [150, 200])

      useWallStore.getState().releaseSeam()

      expect(useWallStore.getState().wall).toBe(before)
      expect(useWallStore.getState().drawnSeam).toBeNull()
    })

    it('trims the far piece away with its holds and the panels hinged on it, and draws the offcut falling', () => {
      cutLevel(250)
      const upperId = useWallStore.getState().selectedFaceId!
      place(150, 100)
      useWallStore.getState().addHold(rootFaceId(), 150, 200)
      useWallStore.getState().addHold(upperId, 150, 50)

      useWallStore.getState().beginSeam('trim', rootFaceId(), [150, 150])
      useWallStore.getState().aimSeam([250, 150])
      const drawn = useWallStore.getState().drawnSeam!
      expect(drawn.clear).toBe(true)
      expect(drawn.leavingFaceIds).toEqual([upperId])
      expect(drawn.leavingHoldIds).toHaveLength(2)
      expect(drawn.offcut).not.toBeNull()

      useWallStore.getState().releaseSeam()

      const { wall, leavingPanels, lastEdit, selectedFaceId } = useWallStore.getState()
      expect(Object.keys(wall.faces.byId)).toEqual([rootFaceId()])
      expect(wall.faces.byId[rootFaceId()].outline).toEqual(closeToOutline(rectOutline(WIDTH, 10 * TNUT_PITCH_CM)))
      expect(wall.holds.map((hold) => hold.v)).toEqual([expect.closeTo(nut(6), 6)])
      expect(lastEdit?.key).toBe(`trimFace:${rootFaceId()}`)
      expect(selectedFaceId).toBeNull()
      expect(leavingPanels).toHaveLength(1)
      expect(leavingPanels[0].faceId).toBe(rootFaceId())
      expect(leavingPanels[0].holds.map((hold) => hold.v)).toEqual([expect.closeTo(nut(13), 6)])

      useWallStore.getState().dismissLeavingPanel(leavingPanels[0].id)
      expect(useWallStore.getState().leavingPanels).toEqual([])
    })
  })

  describe('setFaceAngle', () => {
    it('stores the root tilt as given', () => {
      useWallStore.getState().setFaceAngle(rootFaceId(), 30)

      expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(30)
    })

    it('stops the base panel short of horizontal, since it stands on the floor', () => {
      useWallStore.getState().setFaceAngle(rootFaceId(), 200)
      expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(60)

      useWallStore.getState().setFaceAngle(rootFaceId(), -90)
      expect(useWallStore.getState().wall.faces.byId[rootFaceId()].angle).toBe(-45)
    })

    it('lets a panel above the base go all the way to a roof', () => {
      cutLevel(250)
      const childId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().setFaceAngle(childId, 200)

      expect(useWallStore.getState().wall.faces.byId[childId].angle).toBe(135)
    })

    it('stores a child bend as given, about its own seam; steepness is read, not stored', () => {
      useWallStore.getState().setFaceAngle(rootFaceId(), 20)
      cutLevel(250)
      const childId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().setFaceAngle(childId, 30)

      expect(useWallStore.getState().wall.faces.byId[childId].angle).toBe(30)
    })
  })

  describe('removeFace', () => {
    it('merges a face back into its parent', () => {
      cutLevel(250)
      const childId = useWallStore.getState().selectedFaceId!

      useWallStore.getState().removeFace(childId)

      const { wall, selectedFaceId } = useWallStore.getState()
      expect(Object.keys(wall.faces.byId)).toHaveLength(1)
      expect(wall.faces.byId[rootFaceId()].outline).toEqual(rectOutline(WIDTH, HEIGHT))
      expect(selectedFaceId).toBeNull()
    })

    it('ignores the root, which has nothing to merge into', () => {
      const before = useWallStore.getState().wall.faces

      useWallStore.getState().removeFace(rootFaceId())

      expect(useWallStore.getState().wall.faces).toBe(before)
    })
  })

  describe('selectFace', () => {
    it('selects and clears', () => {
      useWallStore.getState().selectFace(rootFaceId())
      expect(useWallStore.getState().selectedFaceId).toBe(rootFaceId())

      useWallStore.getState().selectFace(null)
      expect(useWallStore.getState().selectedFaceId).toBeNull()
    })
  })

  describe('setSelectedHoldType', () => {
    it('updates the selected hold type', () => {
      useWallStore.getState().setSelectedHoldType('volume')

      expect(useWallStore.getState().selectedHoldType).toBe('volume')
    })
  })
})
