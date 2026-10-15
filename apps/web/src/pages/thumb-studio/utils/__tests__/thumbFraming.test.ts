import { describe, expect, it } from 'vitest'
import { frameHold } from '../thumbFraming'

const box = { halfW: 10, halfH: 6, depth: 8 }

describe('frameHold', () => {
  it('fits the wider extent with room for a shadow in a tile', () => {
    const view = frameHold(box, 'tile', 512)

    expect(512 / view.zoom).toBeCloseTo(2 * 0.1 * 1.35)
  })

  it('crops a family dot to the hold itself and a finish dot to a patch of it', () => {
    expect(512 / frameHold(box, 'tight', 512).zoom).toBeCloseTo(2 * 0.1 * 1.02)
    expect(512 / frameHold(box, 'surface', 512).zoom).toBeCloseTo(2 * 0.06 * 0.3)
  })

  it('looks from in front of the wall, a little from the right and above', () => {
    const { position, target } = frameHold(box, 'tile', 512)

    expect(position[2]).toBeGreaterThan(target[2])
    expect(position[0]).toBeGreaterThan(target[0])
    expect(position[1]).toBeGreaterThan(target[1])
  })
})
