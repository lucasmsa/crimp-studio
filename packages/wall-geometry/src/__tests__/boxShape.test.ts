import { describe, expect, it } from 'vitest'
import { nearestKitShape, panelShapeParametersAreValid } from '../boxShape'

describe('nearestKitShape', () => {
  it.each([
    [22, 15],
    [10, 15],
    [27, 30],
    [60, 30],
  ])('rounds a lean of %i degrees to the %i preset', (lean, preset) => {
    expect(nearestKitShape(-50, 0, lean)).toEqual({ depth: -50, tilt: 0, lean: preset })
  })

  it('leaves a square box without a lean, as one saved today', () => {
    expect(nearestKitShape(-50, 0, 5)).toEqual({ depth: -50, tilt: 0 })
  })

  it.each([
    [-200, -25, { depth: -60, tilt: -25 }],
    [-47, 8, { depth: -45, tilt: 10 }],
    [-42.5, -7.5, { depth: -45, tilt: -10 }],
    [42.5, 7.5, { depth: 45, tilt: 10 }],
    [34, -7, { depth: 35, tilt: -5 }],
    [2, 20, { depth: 0, tilt: 0 }],
    [-2, 0, { depth: 0, tilt: 0 }],
  ])('rounds depth %i and tilt %i onto the kit', (depth, tilt, expected) => {
    const kit = nearestKitShape(depth, tilt)

    expect(kit).toEqual(expected)
    expect(Object.is(kit.depth, -0)).toBe(false)
    expect(panelShapeParametersAreValid(kit)).toBe(true)
  })
})
