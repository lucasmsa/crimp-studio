import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWall, useWallStore } from '../wallStore'
import { clearHistory, redo, undo } from '../wallHistory'
import { signatureOf } from '@/lib/walls'
import { outlineCentroid, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { faceBendIsLocked, faceStructureIsLocked } from '../utils/faceStructureIsLocked'
import { faceMount } from '@crimp-studio/wall-geometry'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'

/** The T-nut nearest a coordinate on a panel's own grid, in cm (ADR-025) */
const nearestNut = (cm: number) => (Math.round(cm / TNUT_PITCH_CM - 0.5) + 0.5) * TNUT_PITCH_CM

const shape = { depth: 50, tilt: 0 }
const state = () => useWallStore.getState()

describe('panel shape transactions', () => {
  beforeEach(() => {
    state().replaceWall(createDefaultWall())
    state().setSelectedHoldType('jug')
    state().setSelectedVariant('ch1_xs')
    clearHistory()
  })

  it('previews outside the document and commits once on release', () => {
    const wall = state().wall
    const signature = signatureOf(wall)
    state().beginShape(wall.faces.rootId)
    state().previewShape(shape)

    expect(state().shapePreview?.clear).toBe(true)
    expect(state().wall).toBe(wall)
    expect(signatureOf(state().wall)).toBe(signature)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)

    state().commitShape()
    expect(state().shapePreview).toBeNull()
    expect(state().wall.faces.byId[wall.faces.rootId].shape).toMatchObject(shape)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    undo()
    expect(signatureOf(state().wall)).toBe(signature)
    redo()
    expect(state().wall.faces.byId[wall.faces.rootId].shape).toMatchObject(shape)
  })

  it('discards invalid or cancelled previews without an edit', () => {
    const wall = state().wall
    state().beginShape(wall.faces.rootId)
    state().previewShape({ ...shape, depth: 23 })
    expect(state().shapePreview?.clear).toBe(false)
    state().commitShape()
    expect(state().wall).toBe(wall)
    state().beginShape(wall.faces.rootId)
    state().previewShape(shape)
    state().cancelShape()
    expect(state().wall).toBe(wall)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('separates rapid gestures and preserves a concurrent paint edit', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape(shape)
    state().setFaceColor(id, '#123456')
    state().commitShape()
    expect(state().wall.faces.byId[id].color).toBe('#123456')
    const first = state().wall
    state().beginShape(id)
    state().previewShape({ ...shape, depth: 40 })
    state().commitShape()
    undo()
    expect(state().wall).toBe(first)
  })

  it('ignores unchanged release and cancels on replacement and history', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().commitShape()
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
    state().beginShape(id)
    state().previewShape(shape)
    undo()
    expect(state().shapePreview).toBeNull()
    state().beginShape(id)
    state().replaceWall(createDefaultWall())
    expect(state().shapePreview).toBeNull()
  })

  it('paints a side, flattens and bends, then restores that paint when extended again', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape(shape)
    state().commitShape()
    const sideId = `${id}:side:1`
    state().setFaceColor(sideId, '#CAFE00')
    expect(resolveWallSurfaces(state().wall.faces).byId[sideId].color).toBe('#CAFE00')
    undo()
    expect(state().selectedFaceId).toBe(sideId)
    redo()
    expect(state().selectedFaceId).toBe(sideId)

    state().beginShape(id)
    state().previewShape({ depth: 0, tilt: 0 })
    state().commitShape()
    expect(resolveWallSurfaces(state().wall.faces).byId[sideId]).toBeUndefined()
    expect(faceBendIsLocked(state().wall.faces, id)).toBe(false)
    expect(faceStructureIsLocked(state().wall.faces, id)).toBe(true)
    state().setFaceAngle(id, 5)
    expect(state().wall.faces.byId[id].angle).toBe(5)
    /* A recess: on a panel leaning out, a prow's square bottom board would run into the floor */
    state().beginShape(id)
    state().previewShape({ depth: -50, tilt: 0 })
    state().commitShape()
    expect(resolveWallSurfaces(state().wall.faces).byId[sideId].color).toBe('#CAFE00')
  })

  it('supports placement, movement, rotation and model changes on a generated side', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape(shape)
    state().commitShape()
    const side = resolveWallSurfaces(state().wall.faces).byId[`${id}:side:1`]
    const [u, v] = outlineCentroid(side.outline)
    state().addHold(side.id, u, v)
    expect(state().wall.holds).toHaveLength(1)
    const holdId = state().wall.holds[0].id
    const placed = state().wall.holds[0]
    state().moveHold(holdId, placed.u, placed.v + TNUT_PITCH_CM)
    expect(state().wall.holds[0].mount).toEqual(faceMount(side.id))
    expect(state().wall.holds[0]).not.toBe(placed)
    state().rotateHold(holdId)
    expect(state().wall.holds[0].rotation).toBeGreaterThan(0)
    state().setHoldType(holdId, 'crimp')
    expect(state().wall.holds[0].type).toBe('crimp')
    const variant = getModelVariants('crimp').find((model) => model.variant !== state().wall.holds[0].variant)!.variant
    state().setHoldVariant(holdId, variant)
    expect(state().wall.holds[0].variant).toBe(variant)
    state().rollHoldVariant(holdId)
    expect(state().wall.holds[0].variant).not.toBe(variant)

    const wall = state().wall
    state().beginShape(id)
    state().previewShape({ depth: 0, tilt: 0 })
    expect(state().shapePreview).toMatchObject({ clear: false, reason: 'occupied-side' })
    state().commitShape()
    expect(state().wall).toBe(wall)
  })

  it('revalidates on release when a hold was placed after a valid preview', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape({ depth: -50, tilt: 0 })
    state().commitShape()
    state().beginShape(id)
    state().previewShape({ depth: -20, tilt: 0 })
    expect(state().shapePreview?.clear).toBe(true)
    state().addHold(`${id}:side:1`, 250, 35)
    expect(state().wall.holds).toHaveLength(1)
    const wall = state().wall
    state().commitShape()
    expect(state().wall).toBe(wall)
    expect(state().wall.faces.byId[id].shape?.depth).toBe(-50)
  })

  it('refuses seams, bends and merges on a box side, and bends or merges on a shaped panel', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape(shape)
    state().commitShape()
    const wall = state().wall

    state().beginSeam('blade', `${id}:side:1`, [100, 10])
    state().aimSeam([100, 40])
    expect(state().drawnSeam).toMatchObject({ clear: false, reason: 'box-side' })
    state().releaseSeam()
    expect(state().drawnSeam).toBeNull()
    for (const faceId of [id, `${id}:side:1`]) {
      state().setFaceAngle(faceId, 20)
      state().removeFace(faceId)
    }
    expect(state().wall).toBe(wall)
    state().beginShape(`${id}:side:1`)
    expect(state().shapePreview).toBeNull()
  })

  it('cuts through a box, keeping it on the piece that stands on the floor (ADR-023)', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape({ depth: -40, tilt: 0 })
    state().commitShape()

    state().beginSeam('blade', id, [0, 300])
    state().aimSeam([400, 300])
    expect(state().drawnSeam).toMatchObject({ clear: true })
    state().releaseSeam()

    const faces = state().wall.faces
    const far = state().selectedFaceId!
    expect(faces.byId[id].shape).toEqual({ depth: -40, tilt: 0 })
    const fold = 20 * TNUT_PITCH_CM
    expect(faces.byId[id].outline.map(([u, v]) => [u, v])).toEqual(
      [[0, 0], [400, 0], [400, fold], [0, fold]].map((point) => point.map((c) => expect.closeTo(c, 6))),
    )
    expect(faces.byId[far].shape).toBeUndefined()
  })

  it('cuts beside a shaped child, and still will not merge it into its parent', () => {
    const rootId = state().wall.faces.rootId
    state().beginSeam('blade', rootId, [200, 250])
    state().aimSeam([250, 250])
    state().releaseSeam()
    const childId = state().selectedFaceId!
    state().beginShape(childId)
    state().previewShape(shape)
    expect(state().shapePreview?.clear).toBe(true)
    state().commitShape()

    state().beginSeam('trim', rootId, [100, 100])
    state().aimSeam([160, 100])
    expect(state().drawnSeam?.reason).not.toBe('shaped')
    state().cancelSeam()
    const wall = state().wall
    state().removeFace(childId)
    expect(state().wall).toBe(wall)
  })

  it('keeps a paused gesture as one entry and preserves redo after an invalid release', () => {
    const clock = vi.spyOn(Date, 'now')
    try {
      clock.mockReturnValue(1000)
      const id = state().wall.faces.rootId
      state().beginShape(id)
      state().previewShape(shape)
      clock.mockReturnValue(6000)
      state().previewShape({ ...shape, depth: 40 })
      state().commitShape()
      expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
      undo()
      state().beginShape(id)
      state().previewShape({ ...shape, depth: 23 })
      state().commitShape()
      expect(useWallStore.temporal.getState().futureStates).toHaveLength(1)
      redo()
      expect(state().wall.faces.byId[id].shape?.depth).toBe(40)
    } finally {
      clock.mockRestore()
    }
  })

  it('carries a hold onto a generated side without changing the wall until drop', () => {
    const id = state().wall.faces.rootId
    state().beginShape(id)
    state().previewShape(shape)
    state().commitShape()
    state().addHold(id, 200, 250)
    const hold = state().wall.holds[0]
    const side = resolveWallSurfaces(state().wall.faces).byId[`${id}:side:1`]
    const [u, v] = outlineCentroid(side.outline)
    const wall = state().wall
    state().holdHold(hold.id, u, v, side.id)
    expect(state().heldHolds[0]?.clear).toBe(true)
    expect(state().wall).toBe(wall)
    state().dropHold()
    expect(state().wall.holds[0]).toMatchObject({ mount: faceMount(side.id), u: expect.closeTo(nearestNut(u), 6), v: expect.closeTo(nearestNut(v), 6) })
    undo()
    expect(state().wall.holds[0].mount).toEqual(faceMount(id))
    redo()
    expect(state().wall.holds[0].mount).toEqual(faceMount(side.id))
  })
})
