import { describe, expect, it } from 'vitest'
import type { Hold } from '@/stores/wallStore'
import {
  computeFaceTransforms,
  createRootFaceTree,
  faceLocalToWorld,
  faceMount,
  getFace,
  isConvexCCW,
  listFaces,
  sideSurfaceId,
  type FaceTree,
} from '@crimp-studio/wall-geometry'
import { cutFaceAlong, type Seam } from '../faceCut'
import chainedWall from './fixtures/chainedWallAtHeightLimit.json'
import { migrateLegacyShapes } from '@/lib/walls/migrateShapes'
import { normalizedWall, refusedResizeFaces, resizeWallSide, sideHandle } from '../wallResize'

const PANEL = '#E8D5B7'
const level = (at: number): Seam => ({ a: [0, at], b: [400, at] })
const upright = (at: number): Seam => ({ a: [at, 0], b: [at, 500] })

const hold = (id: string, faceId: string, u: number, v: number): Hold => ({
  id, type: 'jug', mount: faceMount(faceId), u, v, size: 10, collisionBox: { halfW: 10, halfH: 8, depth: 10 },
})

/** Where each hold on a panel is in the world, metres */
function worldOf(tree: FaceTree, holds: Hold[]): Record<string, number[]> {
  const transforms = computeFaceTransforms(tree)
  return Object.fromEntries(holds.flatMap((h) => h.mount.kind === 'face'
    ? [[h.id, faceLocalToWorld(transforms[h.mount.faceId], h.u, h.v).toArray().map((x) => +x.toFixed(6))]]
    : []))
}

/** A 400 x 500 wall cut level at 300, the upper panel leaning out as a roof */
function roofWall() {
  const base = createRootFaceTree(400, 500, PANEL)
  const { tree, newFaceId } = cutFaceAlong(base, [], base.rootId, level(300))
  return { tree: { ...tree, byId: { ...tree.byId, [newFaceId]: { ...getFace(tree, newFaceId), angle: 135 } } }, roof: newFaceId }
}

describe('moving a side of the wall (ADR-020)', () => {
  it('widens a flat wall on the right, holds staying put', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    const holds = [hold('a', tree.rootId, 100, 100)]

    const resized = resizeWallSide(tree, holds, 'right', 50)

    expect(resized.refusal).toBeNull()
    expect(getFace(resized.tree, tree.rootId).outline).toEqual([[0, 0], [450, 0], [450, 500], [0, 500]])
    expect([resized.width, resized.height, resized.shift]).toEqual([450, 500, 0])
    expect(resized.holds).toEqual(holds)
  })

  it('widens on the left past the origin, and normalizing puts the corner back at it without moving anything on the plywood', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    const holds = [hold('a', tree.rootId, 100, 100)]

    const resized = resizeWallSide(tree, holds, 'left', 50)
    const normal = normalizedWall(resized)

    expect(getFace(resized.tree, tree.rootId).outline).toEqual([[-50, 0], [400, 0], [400, 500], [-50, 500]])
    expect(resized.shift).toBe(50)
    expect(getFace(normal.tree, tree.rootId).outline).toEqual([[0, 0], [450, 0], [450, 500], [0, 500]])
    expect(normal.holds[0]).toMatchObject({ u: 150, v: 100 })
  })

  it('grows a roof along its own slope, and every hold on a bent wall keeps its place in the world', () => {
    const { tree, roof } = roofWall()
    const holds = [hold('low', tree.rootId, 200, 100), hold('high', roof, 200, 100)]

    const resized = resizeWallSide(tree, holds, 'top', 100)

    expect(resized.refusal).toBeNull()
    expect(Math.max(...getFace(resized.tree, roof).outline.map(([, v]) => v))).toBeCloseTo(300)
    expect(resized.height).toBe(600)
    expect(worldOf(resized.tree, resized.holds)).toEqual(worldOf(tree, holds))
  })

  it('widens every panel on a side together, so the roof and the wall under it stay one width', () => {
    const { tree, roof } = roofWall()
    const holds = [hold('low', tree.rootId, 200, 100), hold('high', roof, 200, 100)]

    const resized = resizeWallSide(tree, holds, 'left', 60)

    for (const face of listFaces(resized.tree)) expect(isConvexCCW(face.outline)).toBe(true)
    expect(resized.width).toBe(460)
    expect(worldOf(resized.tree, resized.holds)).toEqual(worldOf(tree, holds))
  })

  it('extends a diagonal cut along its own line where it meets the moved side', () => {
    const base = createRootFaceTree(400, 500, PANEL)
    const { tree, newFaceId } = cutFaceAlong(base, [], base.rootId, { a: [0, 200], b: [400, 300] })

    const onCut = [hold('x', newFaceId, 100, 50)]
    const resized = resizeWallSide(tree, onCut, 'left', 100)
    const lowest = (outline: readonly (readonly number[])[]) => outline.filter(([u]) => u < -99).map(([, v]) => v)

    /* The cut rises 1cm every 4cm across, so 100cm further left it meets the side 25cm lower */
    expect(lowest(getFace(resized.tree, tree.rootId).outline)).toContain(175)
    expect(isConvexCCW(getFace(resized.tree, newFaceId).outline)).toBe(true)
    expect(worldOf(resized.tree, resized.holds)).toEqual(worldOf(tree, onCut))
  })

  it('takes off the holds a shrink leaves off the plywood, straddlers too, and keeps the rest', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    const holds = [hold('past', tree.rootId, 380, 100), hold('straddling', tree.rootId, 345, 200), hold('kept', tree.rootId, 200, 100)]

    const resized = resizeWallSide(tree, holds, 'right', -50)

    expect(resized.refusal).toBeNull()
    expect(resized.droppedHoldIds.sort()).toEqual(['past', 'straddling'])
    expect(resized.holds.map((h) => h.id)).toEqual(['kept'])
  })

  it('takes a dropped volume\'s holds with it', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    const volume: Hold = { id: 'vol', type: 'volume', variant: 'vol_box', mount: faceMount(tree.rootId), u: 370, v: 200, size: 10, collisionBox: { halfW: 25, halfH: 25, depth: 20 } }
    const rider: Hold = { id: 'rider', type: 'crimp', mount: { kind: 'volume', volumeId: 'vol', facet: 2 }, u: 0, v: 0, size: 10 }

    const resized = resizeWallSide(tree, [volume, rider], 'right', -60)

    expect(resized.droppedHoldIds.sort()).toEqual(['rider', 'vol'])
  })

  it('refuses to make a panel narrower than a panel can be', () => {
    const base = createRootFaceTree(400, 500, PANEL)
    const { tree } = cutFaceAlong(base, [], base.rootId, upright(60))

    expect(resizeWallSide(tree, [], 'left', -30).refusal).toBe('too-small')
    expect(resizeWallSide(tree, [], 'left', -10).refusal).toBeNull()
  })

  it('refuses past the size limits, 1 to 20m wide and 1 to 8m tall', () => {
    const tree = createRootFaceTree(400, 500, PANEL)

    expect(resizeWallSide(tree, [], 'right', 1600).refusal).toBeNull()
    expect(resizeWallSide(tree, [], 'right', 1605).refusal).toBe('limit')
    expect(resizeWallSide(tree, [], 'top', 305).refusal).toBe('limit')
    expect(resizeWallSide(tree, [], 'top', -405).refusal).toBe('limit')
  })

  it('refuses to move a side through a shaped panel with holds on it', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    const shaped = { ...tree, byId: { [tree.rootId]: { ...getFace(tree, tree.rootId), shape: { depth: 30, lean: 0, tilt: 0 } } } }

    expect(resizeWallSide(shaped, [hold('on', tree.rootId, 200, 200)], 'right', 50).refusal).toBe('shaped')
  })

  it('reddens only the panels a refused drag would change, and every panel when it could not draw the move', () => {
    const base = createRootFaceTree(400, 500, PANEL)
    const { tree, newFaceId } = cutFaceAlong(base, [], base.rootId, upright(200))
    const tooFar = resizeWallSide(tree, [], 'right', 1700)
    const prow = { ...tree, byId: { ...tree.byId, [newFaceId]: { ...getFace(tree, newFaceId), shape: { depth: 30, lean: 0, tilt: 0 } } } }
    const shaped = resizeWallSide(prow, [hold('on', newFaceId, 50, 250)], 'right', 50)

    expect([...refusedResizeFaces(tree, tooFar)]).toEqual([newFaceId])
    expect(refusedResizeFaces(prow, shaped).size).toBe(2)
    expect(refusedResizeFaces(tree, resizeWallSide(tree, [], 'right', 50)).size).toBe(0)
  })
})

describe('where a side\'s handle sits (ADR-020)', () => {
  it('puts it at the middle of the side, pointing outward along the panel', () => {
    const tree = createRootFaceTree(400, 500, PANEL)

    expect(sideHandle(tree, 'left')).toMatchObject({ faceId: tree.rootId, at: [0, 250], outward: [-100, 250], measure: 'wide' })
    expect(sideHandle(tree, 'top')).toMatchObject({ at: [200, 500], outward: [200, 600], measure: 'tall' })
  })

  it('puts the top handle on a roof, measured along its own length', () => {
    const { tree, roof } = roofWall()

    expect(sideHandle(tree, 'top')).toMatchObject({ faceId: roof, at: [200, 200], outward: [200, 300], measure: 'long', lengthCm: 200 })
  })

  it('takes the longest edge on a side made of several panels', () => {
    const { tree } = roofWall()

    expect(sideHandle(tree, 'right')).toMatchObject({ faceId: tree.rootId, at: [400, 150] })
  })
})

describe('limits on a wall unfolded through a chain of panels (ADR-020)', () => {
  /* A real wall: five panels chained off the root's right edge, its top taken to the 8m limit.
     Saved before ADR-021, so it loads the way the editor loads it */
  const { faces: tree } = migrateLegacyShapes(chainedWall.faces as unknown as FaceTree, [])

  it('lets the left and right sides move on a wall already at its height limit', () => {
    expect(resizeWallSide(tree, [], 'left', 5).refusal).toBeNull()
    expect(resizeWallSide(tree, [], 'right', -5).refusal).toBeNull()
  })

  it('still stops the top past 8m', () => {
    expect(resizeWallSide(tree, [], 'top', 5).refusal).toBe('limit')
  })

  it('moves the top down through its empty recess, which still fits its shape', () => {
    const recess = getFace(tree, 'face_cq2ix4y')
    const withRecess = { ...tree, byId: { ...tree.byId, [recess.id]: { ...recess, shape: { depth: -60, lean: 45, tilt: 0 } } } }

    expect(resizeWallSide(withRecess, [], 'top', -50).refusal).toBeNull()
  })
})

describe('shaped panels on a moved side (ADR-020, ADR-014)', () => {
  /** A 400 x 500 wall cut upright at 200, the right half shaped as a recess */
  function recessWall() {
    const base = createRootFaceTree(400, 500, PANEL)
    const { tree, newFaceId } = cutFaceAlong(base, [], base.rootId, upright(200))
    const shaped = { ...tree, byId: { ...tree.byId, [newFaceId]: { ...getFace(tree, newFaceId), shape: { depth: -60, lean: 25, tilt: 0 } } } }
    return { tree: shaped, recess: newFaceId }
  }

  it('stretches an empty recess with its side, the shape still valid', () => {
    const { tree } = recessWall()

    expect(resizeWallSide(tree, [], 'top', 50).refusal).toBeNull()
  })

  it('refuses to stretch a recess that has holds on it', () => {
    const { tree, recess } = recessWall()

    expect(resizeWallSide(tree, [hold('in', recess, 100, 250)], 'top', 50).refusal).toBe('shaped')
  })

  it('leaves a hold on a recess side alone when the move does not change that panel', () => {
    const { tree, recess } = recessWall()
    const onSide = { ...hold('side', sideSurfaceId(recess, 0), 10, 5) }

    const resized = resizeWallSide(tree, [onSide], 'left', 30)

    expect(resized.refusal).toBeNull()
    expect(resized.holds).toEqual([onSide])
  })
})

describe('a side handle during a drag (ADR-020)', () => {
  const tree = chainedWall.faces as unknown as FaceTree

  it('stays on the edge it started on when another edge of the side grows longer', () => {
    const start = sideHandle(tree, 'left')!
    const moved = resizeWallSide(tree, [], 'left', 20).tree

    expect(sideHandle(moved, 'left')!.faceId).not.toBe(start.faceId)
    expect(sideHandle(moved, 'left', start)).toMatchObject({ faceId: start.faceId, edgeIndex: start.edgeIndex })
  })
})
