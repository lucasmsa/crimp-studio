import { describe, expect, it } from 'vitest'
import { createMoveScorer, moveFeatures } from '../moveScore'
import type { GenHold, MoveModel } from '../types'

const hold = (id: string, x: number, y: number, panelAngleDeg = 40): GenHold => ({ id, type: 'jug', sizeCm: 10, position: [x, y, 0], panelAngleDeg })

/* One layer whose logit is the candidate's rightward offset in metres */
const rightward: MoveModel = { layers: [{ weights: Array.from({ length: 11 }, (_, i) => [i === 6 ? 1 : 0]), bias: [0] }] }

describe('move scorer', () => {
  it('reads the last two moves, the candidate and the height', () => {
    const features = moveFeatures([hold('a', 0, 100), hold('b', 20, 130)], hold('c', 60, 160), 12)
    expect(features.slice(0, 8)).toEqual([1, -0.2, -0.3, 0, 0, 0, 0.4, 0.3])
    expect(features[8]).toBeCloseTo(0.5)
    expect(features[10]).toBe(1)
  })

  it('favours the move the model likes, and not at all on a vertical panel', () => {
    const score = createMoveScorer(rightward, 6)
    const from = [hold('a', 0, 100)]
    expect(score(from, hold('r', 100, 130)).weight).toBeGreaterThan(score(from, hold('l', -100, 130)).weight)
    const flat = score(from, hold('v', 100, 130, 0))
    expect(flat.weight).toBe(1)
    expect(flat.fit).toBeCloseTo(0)
  })
})
