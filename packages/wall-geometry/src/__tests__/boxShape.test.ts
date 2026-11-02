import { describe, expect, it } from 'vitest'
import { nearestKitShape, panelShapeParametersAreValid } from '../boxShape'

describe('nearestKitShape', () => {
  it.each([
    [-200, -25, { depth: -60, tilt: -30 }],
    [-47, 8, { depth: -50, tilt: 15 }],
    [-45, -7.5, { depth: -50, tilt: -15 }],
    [45, 7.5, { depth: 50, tilt: 15 }],
    [34, -7, { depth: 30, tilt: 0 }],
    [4, 20, { depth: 0, tilt: 0 }],
    [-3, 0, { depth: 0, tilt: 0 }],
  ])('rounds depth %i and tilt %i onto the kit', (depth, tilt, expected) => {
    const kit = nearestKitShape(depth, tilt)

    expect(kit).toEqual(expected)
    expect(Object.is(kit.depth, -0)).toBe(false)
    expect(panelShapeParametersAreValid(kit)).toBe(true)
  })
})
