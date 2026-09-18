import { describe, it, expect } from 'vitest'
import type { FaceTree } from '@crimp-studio/wall-geometry'
import { computeFaceTransforms, createRootFaceTree, rectOutline } from '@crimp-studio/wall-geometry'
import { computeWallProfile } from '../faceProfile'

const PANEL = '#E8D5B7'

function bendTopSection(sheetHeight: number, topHeight: number, angle: number): FaceTree {
  const base = createRootFaceTree(400, sheetHeight - topHeight, PANEL)
  const topId = 'face_top'
  const root = base.byId[base.rootId]

  return {
    rootId: base.rootId,
    byId: {
      [base.rootId]: { ...root, childIds: [topId] },
      [topId]: {
        id: topId,
        parentId: base.rootId,
        seamEdge: 2,
        outline: rectOutline(400, topHeight),
        angle,
        color: PANEL,
        childIds: [],
      },
    },
  }
}

describe('computeWallProfile', () => {
  it('reports the plywood size for a flat wall', () => {
    const tree = createRootFaceTree(400, 500, PANEL)

    const profile = computeWallProfile(tree, computeFaceTransforms(tree))

    expect(profile.heightCm).toBeCloseTo(500, 5)
    expect(profile.depthCm).toBeCloseTo(0, 5)
    expect(profile.surfaceAreaCm2).toBe(200000)
  })

  it.each([100, -100])('includes connecting plywood and signed pull reach at depth %s', (depth) => {
    const tree = createRootFaceTree(400, 500, PANEL)
    tree.byId[tree.rootId].shape = { depth, taper: 1, tilt: 0 }

    const profile = computeWallProfile(tree, computeFaceTransforms(tree))

    expect(profile.heightCm).toBeCloseTo(500)
    expect(profile.depthCm).toBeCloseTo(100)
    expect(profile.surfaceAreaCm2).toBeCloseTo(380000)
  })

  it('trades height for depth when the top bends out', () => {
    const tree = bendTopSection(500, 200, 30)

    const profile = computeWallProfile(tree, computeFaceTransforms(tree))

    expect(profile.heightCm).toBeCloseTo(473.2, 1)
    expect(profile.depthCm).toBeCloseTo(100, 1)
    expect(profile.surfaceAreaCm2).toBe(200000)
  })

  it('counts a section folded backwards, which juts out behind the base', () => {
    const tree = bendTopSection(500, 200, -45)

    const profile = computeWallProfile(tree, computeFaceTransforms(tree))

    expect(profile.depthCm).toBeCloseTo(141.4, 1)
  })

  it('keeps the plywood when a roof takes the whole top section out', () => {
    const tree = bendTopSection(500, 200, 90)

    const profile = computeWallProfile(tree, computeFaceTransforms(tree))

    expect(profile.heightCm).toBeCloseTo(300, 5)
    expect(profile.depthCm).toBeCloseTo(200, 5)
    expect(profile.surfaceAreaCm2).toBe(200000)
  })
})
