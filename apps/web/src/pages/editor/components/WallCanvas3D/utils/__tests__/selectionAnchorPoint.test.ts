import { describe, it, expect } from 'vitest'
import type { Hold } from '@/stores/wallStore'
import { computeFaceTransforms, createRootFaceTree, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { cutFaceAlong } from '../faceCut'
import { faceSelectionAnchor, holdSelectionAnchor, holdsSelectionAnchor } from '../selectionAnchorPoint'
import { holdFramesOn } from '../holdFrames'
import { faceMount } from '@crimp-studio/wall-geometry'

const PANEL = '#E8D5B7'

const anchorOf = (tree: ReturnType<typeof createRootFaceTree>, faceId: string) =>
  faceSelectionAnchor(tree, computeFaceTransforms(tree), faceId)

describe('faceSelectionAnchor', () => {
  it('sits at the middle of the right border, off the surface', () => {
    const tree = createRootFaceTree(400, 500, PANEL)

    const anchor = anchorOf(tree, tree.rootId)

    expect(anchor.x).toBeCloseTo(4)
    expect(anchor.y).toBeCloseTo(2.5)
    expect(anchor.z).toBeGreaterThan(0)
  })

  it('anchors a generated side in its resolved frame', () => {
    const tree = createRootFaceTree(400, 500, PANEL)
    tree.byId[tree.rootId].shape = { depth: 100, taper: 1, tilt: 0 }
    const resolved = resolveWallSurfaces(tree)
    const side = resolved.surfaces.find((surface) => surface.id.endsWith(':side:1:0'))!

    const anchor = faceSelectionAnchor(tree, resolved.transforms, side.id)
    const local = anchor.clone().sub(side.transform.position).applyQuaternion(side.transform.quaternion.clone().invert())

    expect(local.z).toBeCloseTo(0.12)
    expect(anchor.x).toBeGreaterThan(4)
    expect(anchor.z).toBeGreaterThanOrEqual(0)
    expect(anchor.z).toBeLessThanOrEqual(1)
  })

  it('rides the bend, so the line keeps pointing at the panel it belongs to', () => {
    const flat = createRootFaceTree(400, 500, PANEL)
    const { tree, newFaceId } = cutFaceAlong(flat, [], flat.rootId, { a: [0, 300], b: [400, 300] })
    const bent = {
      rootId: tree.rootId,
      byId: { ...tree.byId, [newFaceId]: { ...tree.byId[newFaceId], angle: 90 } },
    }

    const upright = anchorOf(tree, newFaceId)
    const roofed = anchorOf(bent, newFaceId)

    expect(roofed.y).toBeLessThan(upright.y)
    expect(roofed.z).toBeGreaterThan(upright.z)
    expect(roofed.x).toBeCloseTo(upright.x)
  })
})

describe('holdSelectionAnchor', () => {
  const tree = createRootFaceTree(400, 500, PANEL)
  const transforms = computeFaceTransforms(tree)
  const frameOf = (hold: Hold) => holdFramesOn([hold], transforms)(hold)!

  /* A volume is a long thin wedge at a random angle, so the edge of its box at
     the hold's centre height is air beside it. The only point every silhouette
     covers is the hold's own centre */
  it('sits over the centre of the hold, whatever its silhouette', () => {
    const wedge = {
      id: 'h1',
      mount: faceMount(tree.rootId),
      u: 120,
      v: 250,
      collisionBox: { halfW: 42, halfH: 38, depth: 20 },
    } as Hold

    const anchor = holdSelectionAnchor(frameOf(wedge), wedge)

    expect(anchor.x).toBeCloseTo(1.2)
    expect(anchor.y).toBeCloseTo(2.5)
  })

  it('clears the front of the hold, so the cord lands on it rather than inside it', () => {
    const wedge = {
      id: 'h1',
      mount: faceMount(tree.rootId),
      u: 120,
      v: 250,
      collisionBox: { halfW: 42, halfH: 38, depth: 20 },
    } as Hold

    const anchor = holdSelectionAnchor(frameOf(wedge), wedge)

    expect(anchor.z).toBeGreaterThan(0.2)
    expect(anchor.z).toBeLessThan(0.3)
  })

  it('still lifts off the panel before the hold has been measured', () => {
    const unmeasured = { id: 'h2', mount: faceMount(tree.rootId), u: 120, v: 250 } as Hold

    const anchor = holdSelectionAnchor(frameOf(unmeasured), unmeasured)

    expect(anchor.x).toBeCloseTo(1.2)
    expect(anchor.z).toBeGreaterThan(0)
  })
})


it('centers a hold group across front and connecting side frames', () => {
  const tree = createRootFaceTree(400, 500, PANEL)
  tree.byId[tree.rootId].shape = { depth: 100, taper: 1, tilt: 0 }
  const { transforms } = resolveWallSurfaces(tree)
  const holds: Hold[] = [
    { id: 'front', mount: faceMount(tree.rootId), type: 'crimp', size: 10, u: 100, v: 200 },
    { id: 'side', mount: faceMount(`${tree.rootId}:side:1:0`), type: 'crimp', size: 10, u: 50, v: 30 },
  ]
  const frameOf = holdFramesOn(holds, transforms)
  const expected = holdSelectionAnchor(frameOf(holds[0])!, holds[0]).add(holdSelectionAnchor(frameOf(holds[1])!, holds[1])).divideScalar(2)
  expect(holdsSelectionAnchor(frameOf, holds)?.distanceTo(expected)).toBeCloseTo(0)
  expect(holdsSelectionAnchor(frameOf, [])).toBeNull()
  expect(holdsSelectionAnchor(holdFramesOn(holds, {}), holds)).toBeNull()
})
