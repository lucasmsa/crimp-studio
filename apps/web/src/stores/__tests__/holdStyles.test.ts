import { describe, it, expect, beforeEach } from 'vitest'
import { createRootFaceTree } from '@crimp-studio/wall-geometry'
import { useWallStore } from '../wallStore'
import type { CollisionBox, Hold, HoldType } from '../wallStore'
import { PLAIN_LOOK } from '../utils/holdLook'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { getFamilyVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { volumeFamilyOf, volumeShapeOf } from '@/pages/editor/config/volumeFamilies'
import { HOLD_SWATCHES, WOOD_SWATCHES } from '@/pages/editor/config/holdSwatches'
import { faceMount } from '@crimp-studio/wall-geometry'

const BLUE = HOLD_SWATCHES.find((swatch) => swatch.key === 'blue')!.hex
const OAK = WOOD_SWATCHES.find((swatch) => swatch.key === 'oak')!.hex

function resetStore() {
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 400, height: 500, faces: createRootFaceTree(400, 500, '#E8D5B7'), holds: [], problems: [] },
    selectedHoldIds: [],
    selectedFaceId: null,
    selectedHoldType: 'jug',
    variantByType: {},
    volumeFamily: 'plywood',
    armedLook: PLAIN_LOOK,
    deletingHoldIds: [],
    blockingHoldIds: [],
    heldHolds: [],
    leavingHolds: [],
    lastEdit: null,
  })
  useWallStore.temporal.getState().clear()
}

function seed(...holds: Array<Partial<Hold> & { type: HoldType; u: number; v: number }>) {
  useWallStore.setState((state) => ({
    wall: {
      ...state.wall,
      holds: holds.map((hold, index) => {
        const variant = hold.variant ?? getFamilyVariants(hold.type, null)[0].variant
        return {
          id: `hold_${index}`,
          mount: faceMount(state.wall.faces.rootId),
          size: 10,
          ...hold,
          variant,
          collisionBox: measureHoldFootprint(hold.type, variant, 10),
        }
      }),
    },
  }))
  useWallStore.temporal.getState().clear()
}

const store = () => useWallStore.getState()
const holdsNow = () => store().wall.holds
const ids = () => holdsNow().map((hold) => hold.id)
const historyLength = () => useWallStore.temporal.getState().pastStates.length

describe('hold styles', () => {
  beforeEach(resetStore)

  describe('volume families', () => {
    it('builds every shape at the same footprint in every family', () => {
      const plywood = getFamilyVariants('volume', 'plywood')
      const sizes = (family: 'fibreglass' | 'macro') =>
        getFamilyVariants('volume', family).map((model) => [volumeShapeOf(model.variant), model.sizeMeters])

      expect(plywood).toHaveLength(6)
      expect(sizes('fibreglass')).toEqual(plywood.map((model) => [volumeShapeOf(model.variant), model.sizeMeters]))
      expect(sizes('macro')).toEqual(plywood.map((model) => [volumeShapeOf(model.variant), model.sizeMeters]))
    })

    it('switches a selected group to another family as one undo step, keeping shape, spot and footprint', () => {
      seed(
        { type: 'volume', u: 100, v: 120, variant: 'vol_ramp' },
        { type: 'volume', u: 280, v: 300, variant: 'vol_box', rotation: 90 },
        { type: 'jug', u: 300, v: 80 },
      )
      const before = holdsNow()

      store().setHoldsFamily(ids(), 'macro')

      const after = holdsNow()
      expect(after.map((hold) => hold.variant)).toEqual(['vol_macro_ramp', 'vol_macro_box', before[2].variant])
      after.forEach((hold, index) => {
        expect([hold.mount, hold.u, hold.v, hold.rotation]).toEqual([before[index].mount, before[index].u, before[index].v, before[index].rotation])
        const footprint = ({ halfW, halfH, depth }: CollisionBox) => ({ halfW, halfH, depth })
        expect(footprint(hold.collisionBox!)).toEqual(footprint(before[index].collisionBox!))
      })
      /* The footprint stays; what a volume collides as is its new family's own shape (ADR-018) */
      expect(after[0].collisionBox!.hull).toBeDefined()
      expect(after[0].collisionBox!.hull).not.toEqual(before[0].collisionBox!.hull)
      expect(after[2]).toBe(before[2])
      expect(historyLength()).toBe(1)

      useWallStore.temporal.getState().undo()
      expect(holdsNow()).toEqual(before)
    })

    it('places a volume in the armed family, and random stays inside it', () => {
      store().setSelectedHoldType('volume')
      store().setVolumeFamily('fibreglass')

      for (let i = 0; i < 12; i += 1) store().addHold(store().wall.faces.rootId, 40 + (i % 4) * 100, 60 + Math.floor(i / 4) * 140)

      expect(holdsNow().length).toBeGreaterThan(0)
      expect(holdsNow().every((hold) => volumeFamilyOf(hold.variant) === 'fibreglass')).toBe(true)
    })

    it('carries an armed shape into the new family', () => {
      store().setSelectedHoldType('volume')
      store().setSelectedVariant('vol_tetra_ridge')

      store().setVolumeFamily('macro')

      expect(store().variantByType.volume).toBe('vol_macro_tetra_ridge')
    })

    it('rolls a volume onto another shape of its own family', () => {
      seed({ type: 'volume', u: 200, v: 250, variant: 'vol_glass_box' })

      store().rollHoldsVariant(ids())

      expect(holdsNow()[0].variant).not.toBe('vol_glass_box')
      expect(volumeFamilyOf(holdsNow()[0].variant)).toBe('fibreglass')
    })

    it('arms the family of a selected volume', () => {
      seed({ type: 'volume', u: 200, v: 250, variant: 'vol_macro_rail_long' })

      store().selectHold('hold_0')

      expect(store().volumeFamily).toBe('macro')
    })
  })

  describe('finish and chalk', () => {
    it('gives a whole group a finish as one undo step', () => {
      seed({ type: 'jug', u: 80, v: 150 }, { type: 'crimp', u: 250, v: 300 })

      store().setHoldsFinish(ids(), 'dualtex')

      expect(holdsNow().map((hold) => hold.finish)).toEqual(['dualtex', 'dualtex'])
      expect(historyLength()).toBe(1)
    })

    it('brings a wood tone with Wood, and a colour pick afterwards returns the hold to plain', () => {
      seed({ type: 'jug', u: 80, v: 150 })

      store().setHoldsFinish(ids(), 'wood')
      expect(holdsNow()[0]).toMatchObject({ finish: 'wood', color: WOOD_SWATCHES[0].hex })

      store().setHoldsColor(ids(), OAK)
      expect(holdsNow()[0]).toMatchObject({ finish: 'wood', color: OAK })

      store().setHoldsColor(ids(), BLUE)
      expect(holdsNow()[0].finish).toBeUndefined()
      expect(holdsNow()[0].color).toBe(BLUE)
    })

    it('gives the type colour back when a wood hold changes to another finish', () => {
      seed({ type: 'jug', u: 80, v: 150, finish: 'wood', color: OAK })

      store().setHoldsFinish(ids(), 'dualtex')

      expect(holdsNow()[0].finish).toBe('dualtex')
      expect(holdsNow()[0].color).toBeUndefined()
    })

    it('keeps a colour through dual-tex', () => {
      seed({ type: 'jug', u: 80, v: 150, color: BLUE })

      store().setHoldsFinish(ids(), 'dualtex')

      expect(holdsNow()[0]).toMatchObject({ finish: 'dualtex', color: BLUE })
    })

    it('chalks every hold on the wall as one undo step, and a repeat is no edit', () => {
      seed({ type: 'jug', u: 80, v: 150 }, { type: 'pinch', u: 250, v: 300 }, { type: 'volume', u: 200, v: 60 })

      store().setHoldsChalk(ids(), true)
      store().setHoldsChalk(ids(), true)

      expect(holdsNow().every((hold) => hold.chalk === true)).toBe(true)
      expect(historyLength()).toBe(1)
    })

    it('writes nothing for the defaults, so a plain clean hold keeps its old shape', () => {
      seed({ type: 'jug', u: 80, v: 150, chalk: true, finish: 'dualtex' })

      store().setHoldsChalk(ids(), false)
      store().setHoldsFinish(ids(), 'plain')

      expect('chalk' in holdsNow()[0]).toBe(false)
      expect('finish' in holdsNow()[0]).toBe(false)
    })

    it('places the next hold with the armed look', () => {
      store().setArmedLook({ color: OAK, finish: 'wood', chalk: true })

      store().addHold(store().wall.faces.rootId, 200, 250)

      expect(holdsNow()[0]).toMatchObject({ color: OAK, finish: 'wood', chalk: true })
    })
  })
})
