import { describe, expect, it } from 'vitest'
import { draggedSize, handleCursor, handlePosition, showsResizeHandles } from '../resizeHandles'

describe('resize handles (ADR-019)', () => {
  const hold = { x: 100, y: 200, r: 20 }

  it('sit on the corners of the square around the hold\'s reach, padded', () => {
    expect(handlePosition(hold, 'nw', 6)).toEqual({ x: 74, y: 174 })
    expect(handlePosition(hold, 'se', 6)).toEqual({ x: 126, y: 226 })
    expect(handlePosition(hold, 'ne', 0)).toEqual({ x: 120, y: 180 })
    expect(handlePosition(hold, 'sw', 0)).toEqual({ x: 80, y: 220 })
  })

  it('scale the size by how far the pointer has moved from the hold\'s middle', () => {
    const middle = { x: 100, y: 200 }

    expect(draggedSize(10, middle, { x: 130, y: 200 }, { x: 160, y: 200 })).toBe(20)
    expect(draggedSize(10, middle, { x: 130, y: 200 }, { x: 115, y: 200 })).toBe(5)
    expect(draggedSize(10, middle, { x: 100, y: 200 }, { x: 160, y: 200 })).toBe(10)
  })

  it('point the cursor along the diagonal each corner pulls', () => {
    expect([handleCursor('nw'), handleCursor('se'), handleCursor('ne'), handleCursor('sw')])
      .toEqual(['nwse-resize', 'nwse-resize', 'nesw-resize', 'nesw-resize'])
  })
})

describe('showsResizeHandles', () => {
  const still = { selectedHoldIds: ['a'], editorMode: 'holds' as const, heldHolds: [], deletingHoldIds: [] }

  it('shows on one selected hold standing still, placing or selecting', () => {
    expect(showsResizeHandles(still)).toBe(true)
    expect(showsResizeHandles({ ...still, editorMode: 'select' })).toBe(true)
  })

  it('hides for a group, nothing, a carried or leaving hold, or a panel tool', () => {
    expect(showsResizeHandles({ ...still, selectedHoldIds: ['a', 'b'] })).toBe(false)
    expect(showsResizeHandles({ ...still, selectedHoldIds: [] })).toBe(false)
    expect(showsResizeHandles({ ...still, heldHolds: [{ id: 'a', faceId: 'f', u: 0, v: 0, clear: true, blockedHoldIds: [] }] })).toBe(false)
    expect(showsResizeHandles({ ...still, deletingHoldIds: ['a'] })).toBe(false)
    expect(showsResizeHandles({ ...still, editorMode: 'shape' })).toBe(false)
  })
})
