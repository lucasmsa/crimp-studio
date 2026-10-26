import { describe, expect, it } from 'vitest'
import { HAND_PAN_IDLE, handPanActive, handPanCursor, leftButtonPans, stepHandPan, type HandPanEvent } from '../handPan'

const run = (...events: HandPanEvent[]) => events.reduce(stepHandPan, HAND_PAN_IDLE)

describe('hand pan', () => {
  it('opens on Space, closes on a left press, and remembers the pan for the key release', () => {
    const open = run({ kind: 'spaceDown', busy: false })
    const closed = stepHandPan(open, { kind: 'pointerDown', button: 0 })

    expect(handPanCursor(open)).toBe('grab')
    expect(handPanCursor(closed)).toBe('grabbing')
    expect(closed.panned).toBe(true)
    expect(open.panned).toBe(false)
  })

  it('ignores Space while another drag holds the pointer', () => {
    expect(run({ kind: 'spaceDown', busy: true })).toEqual(HAND_PAN_IDLE)
  })

  it('leaves a left press without Space to the tools', () => {
    expect(run({ kind: 'pointerDown', button: 0 })).toEqual(HAND_PAN_IDLE)
  })

  it('pans on the middle button with or without Space', () => {
    const middle = run({ kind: 'pointerDown', button: 1 })

    expect(handPanActive(middle)).toBe(true)
    expect(leftButtonPans(middle)).toBe(false)
    expect(run({ kind: 'pointerDown', button: 1 }, { kind: 'pointerUp' })).toEqual(HAND_PAN_IDLE)
  })

  it('keeps the left button panning until its drag ends', () => {
    const released = run({ kind: 'spaceDown', busy: false }, { kind: 'pointerDown', button: 0 }, { kind: 'spaceUp' })

    expect(leftButtonPans(released)).toBe(true)
    expect(stepHandPan(released, { kind: 'pointerUp' })).toEqual(HAND_PAN_IDLE)
  })

  it('drops everything on blur', () => {
    expect(run({ kind: 'spaceDown', busy: false }, { kind: 'pointerDown', button: 0 }, { kind: 'blur' })).toEqual(HAND_PAN_IDLE)
  })
})
