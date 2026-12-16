import { describe, expect, it } from 'vitest'
import { moveEstimate } from '../beta/difficulty'
import { formatGrade, holdDifficulty } from '../grade'
import type { GenHold } from '../types'

const hold = (y: number, extra: Partial<GenHold> = {}): GenHold =>
  ({ id: `${y}`, type: 'pinch', sizeCm: 10, position: [0, y, 0], panelAngleDeg: 0, ...extra })

describe('moveEstimate', () => {
  const easy = moveEstimate(hold(100), hold(150), 150)

  it('rates a smaller hold, a longer move and a steeper panel harder', () => {
    expect(moveEstimate(hold(100), hold(150, { sizeCm: 6 }), 150)).toBeGreaterThan(easy)
    expect(moveEstimate(hold(100), hold(240), 150)).toBeGreaterThan(easy)
    expect(moveEstimate(hold(100), hold(150, { panelAngleDeg: 40 }), 150)).toBeGreaterThan(easy)
  })
})

describe('formatGrade', () => {
  it('labels in V by default and in Font on request', () => {
    expect(formatGrade(4.3)).toBe('V4')
    expect(formatGrade(4.3, 'Font')).toBe('6B+')
    expect(formatGrade(-0.4)).toBe('V0')
  })
})

describe('a measured hold difficulty (ADR-028)', () => {
  it('takes the place of the estimate from type and size', () => {
    const measured = hold(100, { type: 'jug', difficulty: 0.9 })

    expect(holdDifficulty(measured)).toBe(0.9)
    expect(holdDifficulty({ ...measured, difficulty: undefined })).toBe(0)
  })
})
