import { describe, expect, it } from 'vitest'
import { riveShouldPlay } from '../rive/moments'
import { gestureInProgress } from '@/stores/utils/gestureInProgress'
import type { HeldHold } from '@/stores/wallStore'

describe('riveShouldPlay', () => {
  it('plays when the tab is visible, the canvas is on screen and nothing is dragged', () => {
    expect(riveShouldPlay({ pageHidden: false, onScreen: true, gestureActive: false, pointerHeld: false })).toBe(true)
  })

  it.each([
    ['the tab is hidden', { pageHidden: true, onScreen: true, gestureActive: false, pointerHeld: false }],
    ['the canvas is off screen', { pageHidden: false, onScreen: false, gestureActive: false, pointerHeld: false }],
    ['a drag is in progress', { pageHidden: false, onScreen: true, gestureActive: true, pointerHeld: false }],
    ['a pointer is held, as in an orbit the store does not track', { pageHidden: false, onScreen: true, gestureActive: false, pointerHeld: true }],
  ])('pauses when %s', (_, inputs) => {
    expect(riveShouldPlay(inputs)).toBe(false)
  })
})

describe('gestureInProgress', () => {
  const idle = { heldHolds: [] as HeldHold[], drawnSeam: null, shapePreview: null }

  it('is false with nothing carried, drawn or previewed', () => {
    expect(gestureInProgress(idle)).toBe(false)
  })

  it('is true while a hold is carried', () => {
    const held = { id: 'h1', faceId: 'f1', u: 0, v: 0, clear: true, blockedHoldIds: [] } as unknown as HeldHold

    expect(gestureInProgress({ ...idle, heldHolds: [held] })).toBe(true)
  })

  it('is true while a seam is drawn or a shape previewed', () => {
    expect(gestureInProgress({ ...idle, drawnSeam: {} as never })).toBe(true)
    expect(gestureInProgress({ ...idle, shapePreview: {} as never })).toBe(true)
  })
})
