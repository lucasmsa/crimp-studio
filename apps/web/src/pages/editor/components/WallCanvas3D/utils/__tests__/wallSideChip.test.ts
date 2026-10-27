import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { createRootFaceTree, getFace } from '@crimp-studio/wall-geometry'
import { cutFaceAlong } from '../faceCut'
import { resizeWallSide, type WallSide } from '../wallResize'
import { wallSideChipText } from '../wallSideChip'

const held = (tree: ReturnType<typeof createRootFaceTree>, side: WallSide, delta: number) =>
  ({ ...resizeWallSide(tree, [], side, delta), side, delta })

describe('the chip beside a dragged side (ADR-020)', () => {
  const t = i18n.getFixedT('en-us')

  it('reads the height for a flat top, and a roof\'s own length for a bent one', () => {
    const flat = createRootFaceTree(400, 500, '#fff')
    const { tree, newFaceId } = cutFaceAlong(flat, [], flat.rootId, { a: [0, 300], b: [400, 300] })
    const roof = { ...tree, byId: { ...tree.byId, [newFaceId]: { ...getFace(tree, newFaceId), angle: 135 } } }

    expect(wallSideChipText(held(flat, 'top', 20), t).value).toBe('5.20 m tall')
    expect(wallSideChipText(held(roof, 'top', 40), t).value).toBe('2.40 m long')
  })

  it('names a too-narrow panel with the cut tool\'s words', () => {
    const base = createRootFaceTree(400, 500, '#fff')
    const { tree } = cutFaceAlong(base, [], base.rootId, { a: [60, 0], b: [60, 500] })

    expect(wallSideChipText(held(tree, 'left', -30), t).refusal).toBe('The panel would be too small to climb')
  })
})
