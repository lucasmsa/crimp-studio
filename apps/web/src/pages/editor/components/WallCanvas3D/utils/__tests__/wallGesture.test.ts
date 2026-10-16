import { describe, it, expect } from 'vitest'
import { boxSelection, resolveSelectionGesture, resolveWallTap, selectionGestureCursor, tapSelection } from '../wallGesture'

describe('resolveWallTap', () => {
  it('picks the panel while shaping, whatever is selected', () => {
    expect(
      resolveWallTap({ mode: 'shape', selectedHoldIds: [], hitFaceId: 'face_1' }),
    ).toBe('selectFace')

    expect(
      resolveWallTap({ mode: 'shape', selectedHoldIds: ['hold_1'], hitFaceId: 'face_1' }),
    ).toBe('selectFace')
  })

  it('picks the panel from a tap with a blade or trim armed, since a tap draws no seam', () => {
    expect(
      resolveWallTap({ mode: 'blade', selectedHoldIds: ['hold_1'], hitFaceId: 'face_1' }),
    ).toBe('selectFace')
    expect(
      resolveWallTap({ mode: 'trim', selectedHoldIds: [], hitFaceId: 'face_1' }),
    ).toBe('selectFace')
  })

  it('places a hold when that is what clicks are aimed at', () => {
    expect(
      resolveWallTap({ mode: 'holds', selectedHoldIds: [], hitFaceId: 'face_1' }),
    ).toBe('place')
  })

  it('dismisses a selected hold first, so one click does not both deselect and place', () => {
    expect(
      resolveWallTap({ mode: 'holds', selectedHoldIds: ['hold_1'], hitFaceId: 'face_1' }),
    ).toBe('deselectHold')
  })

  it('keeps placing while the selection is only the hold the last tap placed', () => {
    expect(
      resolveWallTap({ mode: 'holds', selectedHoldIds: ['hold_1'], placedHoldId: 'hold_1', hitFaceId: 'face_1' }),
    ).toBe('place')
    expect(
      resolveWallTap({ mode: 'holds', selectedHoldIds: ['hold_1', 'hold_2'], placedHoldId: 'hold_1', hitFaceId: 'face_1' }),
    ).toBe('deselectHold')
    expect(
      resolveWallTap({ mode: 'holds', selectedHoldIds: ['hold_2'], placedHoldId: 'hold_1', hitFaceId: 'face_1' }),
    ).toBe('deselectHold')
  })
})

describe('resolveSelectionGesture', () => {
  it('draws a box in Select while nothing is selected, wherever the press lands', () => {
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 0 })).toBe('rectangle')
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 0, pressed: 'other' })).toBe('rectangle')
  })

  it('draws a new box from bare wall in Select even with holds selected', () => {
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 1, pressed: null })).toBe('rectangle')
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 4, pressed: null })).toBe('rectangle')
  })

  it('grabs what the press lands on in Select: the selection from a selected hold, one hold from any other', () => {
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 4, pressed: 'selected' })).toBe('moveGroup')
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: false, selectedCount: 4, pressed: 'other' })).toBe('moveHold')
  })

  it('draws a fresh box with Shift, whatever is selected', () => {
    expect(resolveSelectionGesture({ mode: 'select', shiftKey: true, selectedCount: 3 })).toBe('rectangle')
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: true, selectedCount: 0 })).toBe('rectangle')
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: true, selectedCount: 3 })).toBe('rectangle')
  })

  it('leaves Place Holds its own presses except a group carried from one of its holds', () => {
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: false, selectedCount: 0 })).toBeNull()
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: false, selectedCount: 1, pressed: 'selected' })).toBeNull()
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: false, selectedCount: 2, pressed: 'selected' })).toBe('moveGroup')
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: false, selectedCount: 2, pressed: 'other' })).toBeNull()
    expect(resolveSelectionGesture({ mode: 'holds', shiftKey: false, selectedCount: 2, pressed: null })).toBeNull()
  })

  it('never takes the panel tools', () => {
    for (const mode of ['shape', 'blade', 'trim'] as const) {
      expect(resolveSelectionGesture({ mode, shiftKey: true, selectedCount: 2 })).toBeNull()
    }
  })

  it('shows grab for carrying, a crosshair for a box, and hands back otherwise', () => {
    expect(selectionGestureCursor('moveGroup')).toBe('grab')
    expect(selectionGestureCursor('moveHold')).toBe('grab')
    expect(selectionGestureCursor('rectangle')).toBe('crosshair')
    expect(selectionGestureCursor(null)).toBe('')
  })
})

describe('tapSelection', () => {
  it('keeps the group when the tap lands inside it, and replaces or clears otherwise', () => {
    expect(tapSelection('b', ['a', 'b'])).toEqual(['a', 'b'])
    expect(tapSelection('c', ['a', 'b'])).toEqual(['c'])
    expect(tapSelection(null, ['a', 'b'])).toEqual([])
  })
})

describe('additive selection', () => {
  it('takes Cmd/Ctrl presses in Select and Place Holds as a box or toggle, whatever is selected', () => {
    for (const mode of ['select', 'holds'] as const) {
      for (const selectedCount of [0, 1, 3]) {
        expect(resolveSelectionGesture({ mode, shiftKey: false, additive: true, selectedCount })).toBe('rectangle')
      }
    }
    expect(resolveSelectionGesture({ mode: 'shape', shiftKey: false, additive: true, selectedCount: 2 })).toBeNull()
  })

  it('toggles a tapped hold in or out and keeps the selection on an empty tap', () => {
    expect(tapSelection('c', ['a', 'b'], true)).toEqual(['a', 'b', 'c'])
    expect(tapSelection('a', ['a', 'b'], true)).toEqual(['b'])
    expect(tapSelection(null, ['a', 'b'], true)).toEqual(['a', 'b'])
  })

  it('adds a box to the selection, or replaces it without the modifier', () => {
    expect(boxSelection(['b', 'c'], ['a', 'b'], true)).toEqual(['a', 'b', 'c'])
    expect(boxSelection(['b', 'c'], ['a', 'b'], false)).toEqual(['b', 'c'])
  })
})

