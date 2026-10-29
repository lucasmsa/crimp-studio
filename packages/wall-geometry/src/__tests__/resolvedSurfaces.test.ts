import { describe, expect, it } from 'vitest'
import type { PanelShape } from '../faceTree'
import * as THREE from 'three'
import { createRootFaceTree, isConvexCCW, outlineCentroid } from '../faceTree'
import { computeFaceTransforms, faceLocalToWorld, faceNormal } from '../faceTransform'
import type { ResolvedSurface } from '../resolvedSurfaces'
import { holdFitsSurface, resolveWallSurfaces } from '../resolvedSurfaces'
import { collectWallSolids } from '../wallSolids'
import { findHoldObstruction, findWallOverlaps, holdPlacementIsClear, validatePanelShape } from '../wallLegality'
import { attach, attachOutline, PANEL, RECT } from './builders'

function shaped(shape: PanelShape = { depth: 50, lean: 20, tilt: 15 }) {
  const base = createRootFaceTree(200, 200, PANEL)
  const raised = attach(base, base.rootId, RECT.top, 200)
  const child = attach(raised.tree, raised.id, RECT.top, 100)
  const tree = { ...child.tree, byId: { ...child.tree.byId, [raised.id]: { ...child.tree.byId[raised.id], shape } } }
  return { tree, id: raised.id, childId: child.id }
}

function centeredHold(faceId: string, u: number, v: number) {
  return { id: 'hold', faceId, u, v, collisionBox: { halfW: 4, halfH: 4, depth: 4 } }
}

function cornersInWorld(surface: ResolvedSurface) {
  return surface.outline.map(([u, v]) => faceLocalToWorld(surface.transform, u, v))
}

/** The recess reviewed on Lucas's wall (fixture chainedWallAtHeightLimit), hung on a vertical seam */
function reviewedRecess(shape: PanelShape) {
  const tree = createRootFaceTree(300, 800, PANEL)
  tree.byId[tree.rootId] = {
    ...tree.byId[tree.rootId],
    angle: 1.5,
    outline: [[0, 0], [299.993391, 0], [313.58256, 800], [124.081648, 800], [0, 438.793855]],
  }
  const recess = attachOutline(tree, tree.rootId, 1, [[0, 0], [800.115408, 0], [796.830914, 193.359482], [-3.676383, 216.430198]])
  recess.tree.byId[recess.id].shape = shape
  return recess
}

describe('resolveWallSurfaces', () => {
  it('preserves the old surfaces and transforms for an unshaped wall', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    const resolved = resolveWallSurfaces(tree)
    expect(resolved.surfaces).toHaveLength(1)
    expect(resolved.byId[tree.rootId].outline).toEqual(tree.byId[tree.rootId].outline)
    expect(resolved.transforms).toEqual(computeFaceTransforms(tree))
  })

  it.each([[30, 5], [-50, 5]])('builds depth %i, tilt %i as a box: one flat side per edge, sealed against the front', (depth, tilt) => {
    const { tree, id } = shaped({ depth, lean: 20, tilt })
    const resolved = resolveWallSurfaces(tree)
    const own = resolved.surfaces.filter((surface) => surface.ownerId === id)
    expect(own.map((surface) => surface.id)).toEqual([id, `${id}:side:0`, `${id}:side:1`, `${id}:side:2`, `${id}:side:3`])
    const edgeCounts = new Map<string, number>()
    own.forEach((surface) => {
      if (surface.kind === 'side') expect(surface.outline).toHaveLength(4)
      expect(isConvexCCW(surface.outline)).toBe(true)
      const corners = cornersInWorld(surface)
      corners.forEach((a, index) => {
        const b = corners[(index + 1) % corners.length]
        const key = [a.toArray(), b.toArray()].map((point) => point.map((n) => (Math.abs(n) < 1e-6 ? 0 : n).toFixed(6)).join(',')).sort().join(':')
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
      })
    })
    // Each side's flat outline lands exactly on the front's corners, so the sides
    // are flat sheets and only the opening stays open to the wall around it.
    expect([...edgeCounts.values()].filter((count) => count === 1)).toHaveLength(4)
    expect([...edgeCounts.values()].every((count) => count <= 2)).toBe(true)
    expect(findWallOverlaps(tree, []).map(({ a, b }) => [a.id, b.id])).toEqual([])
  })

  it('insets an untilted front by an equal margin all round', () => {
    const { tree, id } = shaped({ depth: -50, lean: 20, tilt: 0 })
    const margin = 50 * Math.tan(THREE.MathUtils.degToRad(20))
    const front = resolveWallSurfaces(tree).byId[id]
    const expected = [[margin, margin], [200 - margin, margin], [200 - margin, 200 - margin], [margin, 200 - margin]]
    front.outline.forEach(([u, v], index) => {
      expect(u).toBeCloseTo(expected[index][0])
      expect(v).toBeCloseTo(expected[index][1])
    })
  })

  it.each([20, -20])('tilts %i degrees on the front\'s bottom edge, positive bringing the top out', (tilt) => {
    const flat = shaped({ depth: -40, lean: 10, tilt: 0 })
    const tilted = shaped({ depth: -40, lean: 10, tilt })
    const flatFront = cornersInWorld(resolveWallSurfaces(flat.tree).byId[flat.id])
    const tiltedFront = cornersInWorld(resolveWallSurfaces(tilted.tree).byId[tilted.id])
    const sheetNormal = faceNormal(computeFaceTransforms(flat.tree)[flat.id])
    // Corners 0 and 1 are the bottom edge: the hinge stays where it was.
    expect(tiltedFront[0].distanceTo(flatFront[0])).toBeCloseTo(0)
    expect(tiltedFront[1].distanceTo(flatFront[1])).toBeCloseTo(0)
    const topMovedOut = tiltedFront[2].clone().sub(flatFront[2]).dot(sheetNormal)
    expect(Math.sign(topMovedOut)).toBe(Math.sign(tilt))
  })

  it('keeps the reviewed recess a box of four flat sides on its vertical seam', () => {
    const { tree, id } = reviewedRecess({ depth: -60, lean: 40, tilt: 0 })
    const resolved = resolveWallSurfaces(tree)
    const sides = resolved.surfaces.filter((surface) => surface.ownerId === id && surface.kind === 'side')
    expect(sides).toHaveLength(4)
    sides.forEach((side) => expect(side.outline).toHaveLength(4))
    const front = resolved.byId[id]
    const margin = 60 * Math.tan(THREE.MathUtils.degToRad(40))
    const opening = tree.byId[id].outline
    // Every front edge sits the same margin in from its edge of the opening.
    front.outline.forEach((corner, edge) => {
      const [a, b] = [opening[edge], opening[(edge + 1) % opening.length]]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const inside = ((b[0] - a[0]) * (corner[1] - a[1]) - (b[1] - a[1]) * (corner[0] - a[0])) / length
      expect(inside).toBeCloseTo(margin)
    })
  })

  it('allows a side joint along only part of a neighbouring edge', () => {
    const base = createRootFaceTree(200, 200, PANEL)
    const child = attachOutline(base, base.rootId, RECT.top, [[40, 0], [160, 0], [160, 200], [40, 200]])
    child.tree.byId[child.id].shape = { depth: -50, lean: 20, tilt: 15 }
    expect(findWallOverlaps(child.tree, []).map(({ a, b }) => [a.id, b.id])).toEqual([])
  })

  it('keeps a malformed preview renderable while validation rejects it', () => {
    const { tree, id } = shaped({ depth: Number.NaN, lean: 0, tilt: Number.POSITIVE_INFINITY })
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
    side.tree.byId[side.id].shape = { depth: 50, lean: 10, tilt: 30 }
    const normal = faceNormal(resolveWallSurfaces(side.tree).transforms[side.id])
    expect(normal.x).toBeCloseTo(0)
    expect(normal.y).toBeCloseTo(-0.5)
    expect(normal.z).toBeCloseTo(Math.sqrt(3) / 2)
  })

  it('keeps ids and paint stable and hides the sides of a flat panel', () => {
    const { tree, id } = shaped()
    const original = resolveWallSurfaces(tree).surfaces.map((surface) => surface.id)
    const sideId = `${id}:side:1`
    tree.byId[id].shape = { depth: -40, lean: 10, tilt: 10, sideColors: { [sideId]: '#123456' } }
    expect(resolveWallSurfaces(tree).surfaces.map((surface) => surface.id)).toEqual(original)
    expect(resolveWallSurfaces(tree).byId[sideId].color).toBe('#123456')
    tree.byId[id].shape = { depth: 0, lean: 0, tilt: 0 }
    expect(resolveWallSurfaces(tree).surfaces.filter((surface) => surface.ownerId === id)).toHaveLength(1)
  })

  it('creates collision solids for resolved side panels and their holds', () => {
    const { tree, id } = shaped()
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1`]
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
  it.each([[30, 5], [-50, 5]])('accepts a clear %i cm box with leaning sides and a front tilted %i', (depth, tilt) => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, { depth, lean: 20, tilt })).toMatchObject({ clear: true })
  })

  it('refuses a recess tilted up toward the sheet when its front frame meets the panel above', () => {
    const { tree, id, childId } = shaped()
    // The top of the front ends 6 cm behind the sheet; its 24 cm frame reaches into the next panel's
    expect(validatePanelShape(tree, [], id, { depth: -50, lean: 20, tilt: 15 })).toMatchObject({ clear: false, reason: 'overlap', blockingFaceIds: expect.arrayContaining([childId]) })
  })

  it('rejects a lean that leaves an existing front hold off its panel without moving it', () => {
    const { tree, id } = shaped({ depth: 50, lean: 0, tilt: 0 })
    const hold = centeredHold(id, 15, 100)
    expect(validatePanelShape(tree, [hold], id, { depth: 50, lean: 30, tilt: 0 })).toMatchObject({ clear: false, reason: 'off-surface', blockingHoldIds: ['hold'] })
    expect(hold.u).toBe(15)
  })

  it('rejects flattening an occupied side, and holds hanging off a side', () => {
    const { tree, id } = shaped()
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1`]
    const [u, v] = outlineCentroid(side.outline)
    const hold = centeredHold(side.id, u, v)
    expect(holdFitsSurface(side, hold)).toBe(true)
    expect(validatePanelShape(tree, [hold], id, { depth: 0, lean: 0, tilt: 0 })).toMatchObject({ clear: false, reason: 'occupied-side', blockingHoldIds: ['hold'] })
    const hanging = { ...hold, v: 2 }
    expect(holdFitsSurface(side, hanging)).toBe(false)
    expect(holdPlacementIsClear(tree, [], hanging)).toBe(false)
  })

  it('rejects jumping through neutral with an occupied side', () => {
    const { tree, id } = shaped({ depth: 50, lean: 0, tilt: 0 })
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1`]
    const [u, v] = outlineCentroid(side.outline)
    expect(validatePanelShape(tree, [centeredHold(side.id, u, v)], id, { depth: -50, lean: 0, tilt: 0 }))
      .toMatchObject({ clear: false, reason: 'occupied-side', blockingHoldIds: ['hold'] })
  })

  it('rejects shrinking a side around its existing hold', () => {
    const { tree, id } = shaped({ depth: 50, lean: 0, tilt: 0 })
    const side = resolveWallSurfaces(tree).byId[`${id}:side:1`]
    const [u, v] = outlineCentroid(side.outline)
    expect(validatePanelShape(tree, [centeredHold(side.id, u, v)], id, { depth: 5, lean: 0, tilt: 0 })).toMatchObject({ clear: false, reason: 'off-surface' })
  })

  it.each([
    { depth: 61, lean: 0, tilt: 0 },
    { depth: 20, lean: -1, tilt: 0 },
    { depth: 20, lean: 61, tilt: 0 },
    { depth: 20, lean: 0, tilt: 31 },
    { depth: NaN, lean: 0, tilt: 0 },
    { depth: 0, lean: 10, tilt: 0 },
  ])('rejects out-of-range shape %j', (shape) => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, shape)).toMatchObject({ clear: false, reason: 'degenerate' })
  })

  it('rejects a front narrower than a climbing panel', () => {
    const { tree, id } = shaped()
    // 60 cm deep at 55 degrees leaves 200 - 2 * 85.7 = 28.6 cm of front
    expect(validatePanelShape(tree, [], id, { depth: 60, lean: 55, tilt: 0 })).toMatchObject({ clear: false, reason: 'small-front' })
    expect(validatePanelShape(tree, [], id, { depth: 60, lean: 45, tilt: 0 })).toMatchObject({ clear: true })
  })

  it('rejects a tilt that carries the top of the front past the depth of a frame', () => {
    const { tree, id } = shaped()
    // 40 cm deep at the hinge, and a 186 cm front tilted 10 degrees reaches 40 + 32.8 at its top
    expect(validatePanelShape(tree, [], id, { depth: -40, lean: 4, tilt: -10 })).toMatchObject({ clear: false, reason: 'too-deep' })
    expect(validatePanelShape(tree, [], id, { depth: -40, lean: 4, tilt: -5 })).toMatchObject({ clear: true })
  })

  it('rejects a front tilted back through its own sheet', () => {
    const { tree, id } = shaped()
    expect(validatePanelShape(tree, [], id, { depth: 10, lean: 0, tilt: -30 })).toMatchObject({ clear: false, reason: 'overlap' })
  })

  it('rejects backing below the floor when the moved front floats above it', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    tree.byId[tree.rootId].angle = -60
    expect(validatePanelShape(tree, [], tree.rootId, { depth: 5, lean: 0, tilt: 0 }))
      .toMatchObject({ clear: false, reason: 'floor' })
  })

  it('accepts a default root recess with its bottom side meeting the floor', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    expect(validatePanelShape(tree, [], tree.rootId, { depth: -60, lean: 0, tilt: 0 }))
      .toMatchObject({ clear: true })
  })

  it('preserves legacy floor behavior for neutral metadata with retained paint', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    tree.byId[tree.rootId].angle = 60
    const hold = centeredHold(tree.rootId, 100, 1)
    const before = findWallOverlaps(tree, [hold])
    tree.byId[tree.rootId].shape = { depth: 0, lean: 0, tilt: 0, sideColors: { retained: PANEL } }
    expect(findWallOverlaps(tree, [hold])).toEqual(before)
  })

  it('accepts a root prow standing on the floor, with material joint contact', () => {
    const tree = createRootFaceTree(200, 200, PANEL)
    expect(validatePanelShape(tree, [], tree.rootId, { depth: 60, lean: 0, tilt: 0 })).toMatchObject({ clear: true })
  })

  it('catches a prow running into a panel folded down over it', () => {
    const { tree, id, childId } = shaped()
    tree.byId[childId].angle = 120
    expect(validatePanelShape(tree, [], id, { depth: 50, lean: 0, tilt: 0 })).toMatchObject({ clear: false, reason: 'overlap' })
  })

  it('refuses a recess whose top frame passes through a slab hinged above it', () => {
    const { tree, id, childId } = shaped()
    tree.byId[childId].angle = -30
    expect(validatePanelShape(tree, [], id, { depth: -50, lean: 0, tilt: 0 })).toMatchObject({ clear: false, reason: 'overlap', blockingFaceIds: expect.arrayContaining([childId]) })
  })

  it('accepts a recess under an overhang hinged above it', () => {
    const { tree, id, childId } = shaped()
    tree.byId[childId].angle = 30
    expect(validatePanelShape(tree, [], id, { depth: -50, lean: 0, tilt: 0 })).toMatchObject({ clear: true })
  })
})
