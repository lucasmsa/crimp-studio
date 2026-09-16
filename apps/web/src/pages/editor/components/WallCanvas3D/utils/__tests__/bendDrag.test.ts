import { describe, it, expect } from 'vitest'
import { beginBendDrag, bendDragAngle } from '../bendDrag'
import { BEND_DEGREES_PER_PIXEL } from '../../constants/editor3d'

describe('screen bend drag', () => {
  it.each([0, 30, -15])('keeps the starting bend of %s when the pointer has not moved', (angle) => {
    const drag = beginBendDrag('panel', angle, 200)

    expect(bendDragAngle(drag, 200)).toBe(angle)
  })

  it('increases overhang when dragging up and decreases it when dragging down', () => {
    const drag = beginBendDrag('panel', 20, 200)

    expect(bendDragAngle(drag, 160)).toBe(20 + 40 * BEND_DEGREES_PER_PIXEL)
    expect(bendDragAngle(drag, 240)).toBe(20 - 40 * BEND_DEGREES_PER_PIXEL)
  })

  it('uses the original press on every read rather than accumulating angle changes', () => {
    const drag = beginBendDrag('panel', 20, 200)

    bendDragAngle(drag, 160)
    expect(bendDragAngle(drag, 180)).toBe(20 + 20 * BEND_DEGREES_PER_PIXEL)
    expect(bendDragAngle(drag, 200)).toBe(20)
  })

  it('leaves angle limits to the store', () => {
    const drag = beginBendDrag('panel', 20, 200)

    expect(bendDragAngle(drag, -1000)).toBe(20 + 1200 * BEND_DEGREES_PER_PIXEL)
  })
})
