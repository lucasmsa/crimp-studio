import { describe, expect, it } from 'vitest'
import { solveBeta } from '../beta/solve'
import type { GenHold, ProblemHold } from '../types'
import { CLIMBER } from './fixtures'

const jug = (id: string, x: number, y: number): GenHold => ({ id, type: 'jug', sizeCm: 20, panelAngleDeg: 0, position: [x, y, 0] })

describe('a jump between jugs', () => {
  it('is an easy dyno, about V3', () => {
    /* About 2 m above the footholds, just past what the climber reaches with both feet on */
    const holds = [jug('s', 0, 110), jug('t', 0, 235), jug('f1', -20, 30), jug('f2', 20, 30)]
    const problem: ProblemHold[] = [{ holdId: 's', role: 'start', hands: 2 }, { holdId: 't', role: 'top' }, { holdId: 'f1', role: 'foot' }, { holdId: 'f2', role: 'foot' }]

    const beta = solveBeta(problem, { holds }, CLIMBER)

    expect(beta.ok).toBe(true)
    if (!beta.ok) return
    const jumps = beta.steps.filter((step) => step.dynamic)
    expect(jumps.length).toBeGreaterThan(0)
    for (const jump of jumps) {
      expect(jump.difficulty).toBeLessThanOrEqual(3.5)
    }
  })
})
