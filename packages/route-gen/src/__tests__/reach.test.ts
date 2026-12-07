import { describe, expect, it } from 'vitest'
import { geometricReach } from '../reach'
import type { GenHold } from '../types'
import { CLIMBER } from './fixtures'

const at = (id: string, x: number, y: number): GenHold => ({
  id, type: 'jug', sizeCm: 10, position: [x, y, 0], panelAngleDeg: 0,
})

describe('geometricReach', () => {
  const reach = geometricReach(CLIMBER)

  it('reaches a start hold from the floor up to standing reach, not above', () => {
    expect(reach.canReach({ hand: null, feet: [] }, at('low', 100, 150))).toBe(true)
    expect(reach.canReach({ hand: null, feet: [] }, at('high', 100, 260))).toBe(false)
  })

  it('reaches a next hold within its span from the other hand', () => {
    const hand = at('hand', 100, 150)
    const foot = at('foot', 100, 60)

    expect(reach.canReach({ hand, feet: [foot] }, at('near', 140, 220))).toBe(true)
    expect(reach.canReach({ hand, feet: [foot] }, at('far', 100, 350))).toBe(false)
  })

  it('stretches further for a climber with a longer arm span', () => {
    /* 162cm away: past a 175cm arm span's 157.5cm move, inside a 195cm span's 175.5cm */
    const hand = at('hand', 100, 150)
    const foot = at('foot', 100, 100)
    const target = at('target', 100, 312)

    expect(reach.canReach({ hand, feet: [foot] }, target)).toBe(false)
    expect(geometricReach({ heightCm: 175, apeIndexCm: 20 }).canReach({ hand, feet: [foot] }, target)).toBe(true)
  })
})
