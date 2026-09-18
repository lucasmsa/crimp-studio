import { describe, expect, it } from 'vitest'
import type { PanelShape } from '../faceTree'
import { createRootFaceTree, outlineArea, outlineCentroid } from '../faceTree'
import { computeFaceTransforms, faceLocalToWorld, faceNormal } from '../faceTransform'
import { holdFitsSurface, resolveWallSurfaces } from '../resolvedSurfaces'
import { collectWallSolids } from '../wallSolids'
import { findHoldObstruction, findWallOverlaps, holdPlacementIsClear, validatePanelShape } from '../wallLegality'
import { attach, attachOutline, PANEL, RECT } from './builders'

function shaped(shape: PanelShape = { depth: 100, taper: 0.7, tilt: 15 }) {
  const base = createRootFaceTree(200, 200, PANEL)
  const raised = attach(base, base.rootId, RECT.top, 200)
  const child = attach(raised.tree, raised.id, RECT.top, 100)
  const tree = { ...child.tree, byId: { ...child.tree.byId, [raised.id]: { ...child.tree.byId[raised.id], shape } } }
  return { tree, id: raised.id, childId: child.id }
}

function centeredHold(faceId: string, u: number, v: number) {
  return { id: 'hold', faceId, u, v, collisionBox: { halfW: 4, halfH: 4, depth: 4 } }
}

describe('resolveWallSurfaces', () => {
  it('preserves the old surfaces and transforms for an unshaped wall', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    const resolved = resolveWallSurfaces(tree)
    expect(resolved.surfaces).toHaveLength(1)
    expect(resolved.byId[tree.rootId].outline).toEqual(tree.byId[tree.rootId].outline)
    expect(resolved.transforms).toEqual(computeFaceTransforms(tree))
  })

  it.each([100, -100])('resolves depth %i with a rigid planar front and watertight triangular sides', (depth) => {
    const { tree, id } = shaped({ depth, taper: 0.7, tilt: 15 })
    const resolved = resolveWallSurfaces(tree)
    const own = resolved.surfaces.filter((surface) => surface.ownerId === id)
    expect(own).toHaveLength(9)
    const front = resolved.byId[id]
    expect(outlineArea(front.outline)).toBeCloseTo(200 * 200 * 0.7 ** 2)
    const vertices = front.outline.map(([u, v]) => faceLocalToWorld(front.transform, u, v))
    expect(vertices[0].distanceTo(vertices[1])).toBeCloseTo(1.4)
    expect(vertices[1].distanceTo(vertices[2])).toBeCloseTo(1.4)
    const edgeCounts = new Map<string, number>()
    own.forEach((surface) => {
      const corners = surface.outline.map(([u, v]) => faceLocalToWorld(surface.transform, u, v))
      if (surface.kind === 'side') {
        expect(corners).toHaveLength(3)
        expect(outlineArea(surface.outline)).toBeGreaterThan(0)
      }
      corners.forEach((a, index) => {
        const b = corners[(index + 1) % corners.length]
        const key = [a.toArray(), b.toArray()].map((point) => point.map((n) => (Math.abs(n) < 1e-6 ? 0 : n).toFixed(6)).join(',')).sort().join(':')
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
      })
    })
    // Only the original perimeter remains open to the surrounding wall.
    expect([...edgeCounts.values()].filter((count) => count === 1)).toHaveLength(4)
    expect([...edgeCounts.values()].every((count) => count <= 2)).toBe(true)
    expect(findWallOverlaps(tree, []).map(({ a, b }) => [a.id, b.id])).toEqual([])
  })

  it('allows a side joint along only part of a neighbouring edge', () => {
    const base = createRootFaceTree(200, 200, PANEL)
    const child = attachOutline(base, base.rootId, RECT.top, [[40, 0], [160, 0], [160, 200], [40, 200]])
    child.tree.byId[child.id].shape = { depth: -100, taper: 0.7, tilt: 15 }
    expect(findWallOverlaps(child.tree, []).map(({ a, b }) => [a.id, b.id])).toEqual([])
  })

  it('keeps a malformed preview renderable while validation rejects it', () => {
    const { tree, id } = shaped({ depth: Number.NaN, taper: 1, tilt: Number.POSITIVE_INFINITY })
    const resolved = resolveWallSurfaces(tree)
    expect(resolved.surfaces.every((surface) => surface.outline.every(([u, v]) =>
      faceLocalToWorld(surface.transform, u, v).toArray().every(Number.isFinite),
    ))).toBe(true)
    expect(validatePanelShape(tree, [], id, tree.byId[id].shape!).clear).toBe(false)
  })

  it('keeps descendants fixed when a parent front moves', () => {
    const { tree, id, childId } = shaped()
    const structural = computeFaceTransforms(tree)
    const resolved = resolveWallSurfaces(tree)
    expect(resolved.transforms[childId]).toEqual(structural[childId])
    expect(resolved.transforms[id]).not.toEqual(structural[id])
  })

  it('tilts around sheet-horizontal even on a vertical structural seam', () => {
    const base = createRootFaceTree(200, 200, PANEL)
    const side = attach(base, base.rootId, RECT.right, 200)
    side.tree.byId[side.id].shape = { depth: 100, taper: 0.5, tilt: 30 }
    const normal = faceNormal(resolveWallSurfaces(side.tree).transforms[side.id])
    expect(normal.x).toBeCloseTo(0)
    expect(normal.y).toBeCloseTo(-0.5)
    expect(normal.z).toBeCloseTo(Math.sqrt(3) / 2)
  })

  it('keeps ids and paint stable and hides neutral zero-area sides', () => {
    const { tree, id } = shaped()
    const original = resolveWallSurfaces(tree).surfaces.map((surface) => surface.id)
    const sideId = `${id}:side:1:0`
    tree.byId[id].shape = { depth: -80, taper: 0.8, tilt: 10, sideColors: { [sideId]: '#123456' } }
    expect(resolveWallSurfaces(tree).surfaces.map((surface) => surface.id)).toEqual(original)
    expect(resolveWallSurfaces(tree).byId[sideId].color).toBe('#123456')
    tree.byId[id].shape = { depth: 0, taper: 1, tilt: 0 }
    expect(resolveWallSurfaces(tree).surfaces.filter((surface) => surface.ownerId === id)).toHaveLength(1)
  })

  it('creates collision solids for resolved side panels and their holds', () => {
    const { tree, id } = shaped()
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1:0`]
    const [u, v] = outlineCentroid(side.outline)
    const hold = centeredHold(side.id, u, v)
    const solids = collectWallSolids(tree, [hold])
    expect(solids.some((solid) => solid.kind === 'panel' && solid.id === side.id)).toBe(true)
    expect(solids.some((solid) => solid.kind === 'hold' && solid.id === hold.id)).toBe(true)
    expect(holdPlacementIsClear(tree, [], hold)).toBe(true)
    expect(findHoldObstruction(tree, [], hold).clear).toBe(true)
  })
})

describe('validatePanelShape', () => {
  it.each([100, -100])('accepts a clear %i cm front with taper and tilt', (depth) => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, { depth, taper: 0.7, tilt: 15 })).toMatchObject({ clear: true })
  })

  it('rejects taper that leaves an existing front hold off its panel without moving it', () => {
    const { tree, id } = shaped({ depth: 80, taper: 1, tilt: 0 })
    const hold = centeredHold(id, 15, 100)
    expect(validatePanelShape(tree, [hold], id, { depth: 80, taper: 0.5, tilt: 0 })).toMatchObject({ clear: false, reason: 'off-surface', blockingHoldIds: ['hold'] })
    expect(hold.u).toBe(15)
  })

  it('rejects removing an occupied side and rejects holds across a triangular seam', () => {
    const { tree, id } = shaped()
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1:0`]
    const [u, v] = outlineCentroid(side.outline)
    const hold = centeredHold(side.id, u, v)
    expect(holdFitsSurface(side, hold)).toBe(true)
    expect(validatePanelShape(tree, [hold], id, { depth: 0, taper: 1, tilt: 0 })).toMatchObject({ clear: false, reason: 'occupied-side', blockingHoldIds: ['hold'] })
    const across = { ...hold, u: side.outline[2][0] / 2, v: side.outline[2][1] / 2 }
    expect(holdFitsSurface(side, across)).toBe(false)
    expect(holdPlacementIsClear(tree, [], across)).toBe(false)
  })

  it('rejects jumping through neutral with an occupied side', () => {
    const { tree, id } = shaped({ depth: 100, taper: 1, tilt: 0 })
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1:0`]
    const [u, v] = outlineCentroid(side.outline)
    expect(validatePanelShape(tree, [centeredHold(side.id, u, v)], id, { depth: -100, taper: 1, tilt: 0 }))
      .toMatchObject({ clear: false, reason: 'occupied-side', blockingHoldIds: ['hold'] })
  })

  it('rejects shrinking a side around its existing hold', () => {
    const { tree, id } = shaped({ depth: 100, taper: 1, tilt: 0 })
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1:0`]
    const [u, v] = outlineCentroid(side.outline)
    expect(validatePanelShape(tree, [centeredHold(side.id, u, v)], id, { depth: 5, taper: 1, tilt: 0 })).toMatchObject({ clear: false, reason: 'off-surface' })
  })

  it.each([
    { depth: 201, taper: 1, tilt: 0 },
    { depth: 20, taper: 0, tilt: 0 },
    { depth: 20, taper: 1, tilt: 61 },
    { depth: NaN, taper: 1, tilt: 0 },
    { depth: 0, taper: 0.8, tilt: 0 },
  ])('rejects invalid shape %j', (shape) => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, shape)).toMatchObject({ clear: false, reason: 'degenerate' })
  })

  it('rejects a front tilted through its original perimeter', () => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, { depth: 10, taper: 1, tilt: 60 })).toMatchObject({ clear: false, reason: 'overlap' })
  })

  it('rejects front geometry below the floor even when the structural face stands on it', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    expect(validatePanelShape(tree, [], tree.rootId, { depth: 100, taper: 1.5, tilt: 0 })).toMatchObject({ clear: false, reason: 'floor' })
  })

  it('rejects backing below the floor when the moved front floats above it', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    tree.byId[tree.rootId].angle = -60
    expect(validatePanelShape(tree, [], tree.rootId, { depth: 5, taper: 1, tilt: 0 }))
      .toMatchObject({ clear: false, reason: 'floor' })
  })

  it('accepts a default root recess with its bottom sides meeting the floor', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    expect(validatePanelShape(tree, [], tree.rootId, { depth: -80, taper: 1, tilt: 0 }))
      .toMatchObject({ clear: true })
  })

  it('preserves legacy floor behavior for neutral metadata with retained paint', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    tree.byId[tree.rootId].angle = 60
    const hold = centeredHold(tree.rootId, 100, 1)
    const before = findWallOverlaps(tree, [hold])
    tree.byId[tree.rootId].shape = { depth: 0, taper: 1, tilt: 0, sideColors: { retained: PANEL } }
    expect(findWallOverlaps(tree, [hold])).toEqual(before)
  })

  it('accepts a root prow standing on the floor, with material joint contact', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    expect(validatePanelShape(tree, [], tree.rootId, { depth: 100, taper: 1, tilt: 0 })).toMatchObject({ clear: true })
  })

  it('catches a front expanded into a fixed adjacent roof', () => {
    const { tree, id, childId } = shaped()
    tree.byId[childId].angle = 90
    expect(validatePanelShape(tree, [], id, { depth: 100, taper: 1.5, tilt: 0 }).clear).toBe(false)
  })
})
