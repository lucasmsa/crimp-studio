import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DURATION, EASE_CSS, EASING, MIN_DAMPING_RATIO, SPRING, dampingRatio, springAtRest, stepSpring } from '../motion'

function settle(spring: { tension: number; friction: number }, frameSeconds: number) {
  const state = { value: 0, velocity: 0 }
  let peak = 0
  let settledAt = 0
  for (let t = 0; t < 3; t += frameSeconds) {
    stepSpring(state, 1, spring, frameSeconds)
    peak = Math.max(peak, state.value)
    if (Math.abs(state.value - 1) > 0.01) settledAt = t + frameSeconds
  }
  return { peak, settledAt, state }
}

describe('motion tokens', () => {
  it('keeps every spring at or above the minimum damping ratio', () => {
    for (const [name, spring] of Object.entries(SPRING)) {
      expect(dampingRatio(spring), name).toBeGreaterThanOrEqual(MIN_DAMPING_RATIO)
    }
  })

  it('flags a spring that wobbles, such as the old hold spring', () => {
    expect(dampingRatio({ tension: 300, friction: 15 })).toBeLessThan(MIN_DAMPING_RATIO)
  })

  it('settles the hold spring in about 0.38s with under 3% overshoot', () => {
    const { peak, settledAt } = settle(SPRING.hold, 1 / 60)

    expect(peak - 1).toBeLessThan(0.03)
    expect(settledAt).toBeCloseTo(0.38, 1)
  })

  it('settles the camera spring in about half a second without overshoot', () => {
    const { peak, settledAt } = settle(SPRING.camera, 1 / 60)

    expect(peak).toBeLessThanOrEqual(1.0001)
    expect(settledAt).toBeGreaterThan(0.45)
    expect(settledAt).toBeLessThan(0.6)
  })

  it('moves the same at 60 and 120 frames a second', () => {
    const sixty = settle(SPRING.camera, 1 / 60)
    const oneTwenty = settle(SPRING.camera, 1 / 120)

    expect(Math.abs(sixty.settledAt - oneTwenty.settledAt)).toBeLessThan(0.02)
  })

  it('stays stable across a one-second frame', () => {
    const state = { value: 0, velocity: 0 }

    stepSpring(state, 1, SPRING.camera, 1)

    expect(springAtRest(state, 1, 0.01)).toBe(true)
  })

  it('declares the same easing curves in CSS', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8')

    expect(css).toContain(`--ease-standard: ${EASE_CSS.standard}`)
    expect(css).toContain(`--ease-exit: ${EASE_CSS.exit}`)
  })

  it('cross-fades the theme switch over duration.base', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8')

    expect(css).toContain(`animation-duration: ${DURATION.base}ms`)
  })

  it('eases the standard curve like the CSS one at its ends and middle', () => {
    expect(EASING.standard(0)).toBe(0)
    expect(EASING.standard(1)).toBe(1)
    expect(EASING.standard(0.5)).toBeGreaterThan(0.7)
    expect(EASING.exit(0.5)).toBe(0.25)
  })

  it('orders the durations from fast to the scene exit', () => {
    expect([DURATION.fast, DURATION.base, DURATION.emphasis, DURATION.exit3d]).toEqual([150, 200, 350, 700])
  })
})
