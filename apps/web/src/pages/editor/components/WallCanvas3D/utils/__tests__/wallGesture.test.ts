import { describe, it, expect } from 'vitest'
import { resolveWallTap } from '../wallGesture'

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
})
