import { describe, expect, it } from 'vitest'
import { createRootFaceTree, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { boardRole } from '../kitBoard'

describe('boardRole', () => {
  it('names a box front and its sides as boards, and leaves a flat panel alone', () => {
    const tree = createRootFaceTree(400, 500, '#F6F4F0')
    const flat = resolveWallSurfaces(tree).byId[tree.rootId]
    tree.byId[tree.rootId].shape = { depth: 40, tilt: 0 }
    const box = resolveWallSurfaces(tree)

    expect(boardRole(flat, createRootFaceTree(400, 500, '#F6F4F0'))).toBeNull()
    expect(boardRole(box.byId[tree.rootId], tree)).toBe('front')
    expect(boardRole(box.byId[`${tree.rootId}:side:0`], tree)).toBe('side')
  })

  it('keeps a panel whose shape is only leftover paint a panel', () => {
    const tree = createRootFaceTree(400, 500, '#F6F4F0')
    tree.byId[tree.rootId].shape = { depth: 0, tilt: 0, sideColors: { x: '#123456' } }

    expect(boardRole(resolveWallSurfaces(tree).byId[tree.rootId], tree)).toBeNull()
  })
})
