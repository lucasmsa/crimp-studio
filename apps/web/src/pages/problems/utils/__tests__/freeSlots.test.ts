import { describe, expect, it } from 'vitest'
import { faceMount } from '@crimp-studio/wall-geometry'
import { createDefaultWall, type Hold } from '@/stores/wallStore'
import { planHoldPlacement } from '@/stores/utils/holdPlacement'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { NEW_HOLD_SIZES_CM } from '@crimp-studio/route-gen'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { freeSlots } from '../freeSlots'
import { ghostHolds } from '../ghostHolds'

const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

describe('freeSlots', () => {
  it('offers nuts two apart across an empty wall, each one a place a hold fits', () => {
    const wall = createDefaultWall()

    const slots = freeSlots(wall)

    expect(slots.length).toBeGreaterThan(150)
    const box = measureHoldFootprint('jug', undefined, 20)
    expect(slots.every((slot) => planHoldPlacement(wall, slot.faceId, slot.u, slot.v, box)?.fits)).toBe(true)
    const closest = Math.min(...slots.flatMap((a, i) => slots.slice(i + 1).map((b) => Math.hypot(a.u - b.u, a.v - b.v))))
    expect(closest).toBeGreaterThanOrEqual(2 * TNUT_PITCH_CM - 1)
  })

  it('leaves room for the largest new hold of any model between two neighbouring slots', () => {
    const widest = Math.max(...(['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const).flatMap((type) =>
      getModelVariants(type).map((model) => {
        const box = measureHoldFootprint(type, model.variant, Math.max(...NEW_HOLD_SIZES_CM))
        return 2 * Math.max(box.halfW, box.halfH)
      })))

    expect(widest).toBeLessThan(2 * TNUT_PITCH_CM)
  })

  it('puts each slot at its world point, cm off the floor, with its panel’s angle', () => {
    const slots = freeSlots(createDefaultWall())

    for (const slot of slots) {
      expect(slot.position[0]).toBeCloseTo(slot.u)
      expect(slot.position[1]).toBeCloseTo(slot.v)
      expect(slot.position[2]).toBeCloseTo(0)
      expect(slot.panelAngleDeg).toBeCloseTo(0)
    }
  })

  it('leaves out nuts a hold already takes up', () => {
    const wall = createDefaultWall()
    const emptySlots = freeSlots(wall)
    const [taken] = emptySlots
    const hold: Hold = { id: 'h1', type: 'jug', mount: faceMount(taken.faceId), u: taken.u, v: taken.v, size: 10 }

    const slots = freeSlots({ ...wall, holds: [hold] })

    expect(slots.length).toBeLessThan(emptySlots.length)
    expect(slots.every((slot) => Math.hypot(slot.u - taken.u, slot.v - taken.v) > TNUT_PITCH_CM)).toBe(true)
  })

  it('is quick enough to work out again on every wall change', () => {
    const wall = createDefaultWall()
    const holds: Hold[] = Array.from({ length: 60 }, (_, i) => ({ id: `h${i}`, type: 'crimp', mount: faceMount(wall.faces.rootId), u: nut((i % 8) * 3 + 1), v: nut(Math.floor(i / 8) * 4 + 1), size: 10 }))

    const started = performance.now()
    freeSlots({ ...wall, holds })

    expect(performance.now() - started).toBeLessThan(250)
  })
})

describe('ghostHolds', () => {
  it('turns new holds into holds on their slots, at their size, in the problem’s colour, the same model every time', () => {
    const [slot] = freeSlots(createDefaultWall())
    const slots = new Map([[slot.id, slot]])
    const newHold = { id: `new:${slot.id}`, slotId: slot.id, type: 'crimp' as const, sizeCm: 15, position: slot.position, panelAngleDeg: 0 }

    const [ghost] = ghostHolds([newHold], slots, '#C1121C')

    expect(ghost).toMatchObject({ id: newHold.id, type: 'crimp', u: slot.u, v: slot.v, size: 15, color: '#C1121C', mount: faceMount(slot.faceId) })
    expect(ghostHolds([newHold], slots, '#C1121C')[0].variant).toBe(ghost.variant)
  })
})
