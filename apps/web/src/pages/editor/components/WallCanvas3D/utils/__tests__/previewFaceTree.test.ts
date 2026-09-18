import { describe, expect, it } from 'vitest'
import { createRootFaceTree, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { previewFaceTree } from '../previewFaceTree'

it('resolves a candidate front without mutating the committed tree', () => {
  const tree = createRootFaceTree(400, 500, '#ffffff')
  const shape = { depth: 100, taper: 0.8, tilt: 10 }

  const preview = previewFaceTree(tree, { faceId: tree.rootId, shape })

  expect(tree.byId[tree.rootId].shape).toBeUndefined()
  expect(preview.byId[tree.rootId].shape).toEqual(shape)
  expect(resolveWallSurfaces(preview).surfaces.length).toBeGreaterThan(1)
  expect(resolveWallSurfaces(tree).surfaces).toHaveLength(1)
})

describe('absent shape preview', () => {
  it.each([null, { faceId: 'removed', shape: { depth: 100, taper: 1, tilt: 0 } }])(
    'reuses the committed tree when there is no live owner', (preview) => {
      const tree = createRootFaceTree(400, 500, '#ffffff')
      expect(previewFaceTree(tree, preview)).toBe(tree)
    },
  )
})
