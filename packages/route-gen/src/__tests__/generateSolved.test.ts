import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateSolved } from '../generate'
import * as solver from '../beta/solve'
import { BETA } from '../config/beta'
import type { GenerateSolvedResult, GenWall } from '../types'
import { CLIMBER, gridWall, slotGrid } from './fixtures'

const wall: GenWall = { holds: [0, 300, 600].flatMap(x => [110, 130, 150, 175].map(y => ({
  id: `${x}:${y}`, position: [x, y, 0] as const, type: 'jug' as const, sizeCm: 20, panelAngleDeg: 0,
}))) }
const request = { wall, climber: CLIMBER, targetGrade: 1, seed: 7 }
function candidates(result: GenerateSolvedResult) {
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.reason)
  return result.candidates
}
afterEach(() => vi.restoreAllMocks())

describe('generateSolved', () => {
  it('is deterministic without mutating the request', () => {
    const before = JSON.parse(JSON.stringify(request))
    const first = generateSolved(request, { poolExpansions: 200 })

    expect(candidates(first).length).toBeGreaterThan(0)
    expect(generateSolved(request, { poolExpansions: 200 })).toEqual(first)
    expect(request).toEqual(before)
  })

  it('lists no foot hold the beta never steps on', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const candidate of candidates(generateSolved({ wall: gridWall({ cols: 6, rows: 6, spacingCm: 30, firstRowCm: 20 }), climber: CLIMBER, targetGrade: 3, seed }, { poolExpansions: 600 }))) {
        const stepped = new Set(candidate.steps.flatMap(step => typeof step.to === 'string' ? [] : [step.to.id, ...[step.stance.LF, step.stance.RF].filter(f => typeof f !== 'string').map(f => f.id)]))
        const unused = candidate.holds.filter(hold => hold.role === 'foot' && !stepped.has(hold.holdId))

        expect(unused).toEqual([])
      }
    }
  })

  it('reports the share of the pool spent after each solve, without changing the result', () => {
    const spent: number[] = []
    const result = generateSolved(request, { poolExpansions: 200, onProgress: (share) => spent.push(share) })

    expect(result).toEqual(generateSolved(request, { poolExpansions: 200 }))
    expect(spent.length).toBeGreaterThan(0)
    expect(spent).toEqual([...spent].sort((a, b) => a - b))
    expect(spent.at(-1)).toBe(result.expansions / 200)
  })

  it('reaches the asked grade on a wall of new holds, where the estimate sits below the beta', () => {
    const newHoldWall = { wall: { holds: gridWall().holds.slice(0, 2) }, slots: slotGrid(), climber: CLIMBER }

    for (const seed of [1, 2]) {
      const result = generateSolved({ ...newHoldWall, targetGrade: 5, seed }, { poolExpansions: 6000 })

      const best = candidates(result)[0]
      expect(best.offTarget).toBeUndefined()
      expect(Math.abs(best.grade - 5)).toBeLessThanOrEqual(1)
    }
  }, 60000)

  it('drops skipped hand holds and solves again before returning the beta grade', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    const result = generateSolved(request, { poolExpansions: 200 })

    expect(solve.mock.results.some(({ value }) => value.ok && value.skippedHoldIds.length)).toBe(true)
    for (const candidate of candidates(result)) {
      const beta = solver.solveBeta(candidate.holds, wall, CLIMBER)
      expect(beta.ok).toBe(true)
      if (!beta.ok) continue
      expect(beta.skippedHoldIds.filter(id => candidate.holds.some(hold => hold.holdId === id && hold.role !== 'foot'))).toEqual([])
      expect(candidate.grade).toBe(beta.grade)
      expect(candidate.steps).toEqual(beta.steps)
      expect(candidate.cruxIndex).toBe(beta.cruxIndex)
      expect(candidate.short).toBe(true)
      expect(candidate).not.toHaveProperty('breakdown')
    }
  })

  it('returns the closest solved line off target when the pool is exhausted, including failed solve costs', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    const result = generateSolved({ ...request, targetGrade: 12 }, { poolExpansions: 60 })

    expect(candidates(result)).toHaveLength(1)
    expect(candidates(result)[0].offTarget).toBe(true)
    expect(result.expansions).toBeLessThanOrEqual(60)
    expect(solve.mock.results.some(({ value }) => !value.ok)).toBe(true)
    let left = 60
    for (const [i, call] of solve.mock.calls.entries()) {
      expect(call[3]?.maxExpansions).toBe(Math.min(BETA.maxExpansions, left))
      left -= solve.mock.results[i].value.expansions
    }
    expect(left).toBe(60 - result.expansions)
    const finalGrades = solve.mock.results.flatMap(({ value }, i) => {
      if (!value.ok || solve.mock.calls[i][0].some(hold => hold.role !== 'foot' && value.skippedHoldIds.includes(hold.holdId))) return []
      return [Math.abs(value.grade - 12)]
    })
    expect(Math.abs(candidates(result)[0].grade - 12)).toBe(Math.min(...finalGrades))
  })

  it('stops at three different passing lines and reports all expansions', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    const result = generateSolved(request, { poolExpansions: 400 })
    const picked = candidates(result)

    expect(picked).toHaveLength(3)
    expect(result.expansions).toBeLessThan(400)
    expect(result.expansions).toBe(solve.mock.results.reduce((sum, { value }) => sum + value.expansions, 0))
    for (const [i, candidate] of picked.entries()) {
      expect(Math.abs(candidate.grade - request.targetGrade)).toBeLessThanOrEqual(1)
      for (const other of picked.slice(i + 1)) {
        const ids = new Set(candidate.holds.map(hold => hold.holdId))
        const others = new Set(other.holds.map(hold => hold.holdId))
        expect(1 - [...ids].filter(id => others.has(id)).length / new Set([...ids, ...others]).size).toBeGreaterThanOrEqual(0.5)
      }
    }
  })

  it('shares one pose cache across the solves of a run, and none between runs', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    generateSolved(request, { poolExpansions: 200 })
    const first = new Set(solve.mock.calls.map(call => call[3]?.poses))
    solve.mockClear()

    generateSolved(request, { poolExpansions: 200 })

    expect(first.size).toBe(1)
    expect([...first][0]).toBeDefined()
    expect(first.has(solve.mock.calls[0][3]?.poses)).toBe(false)
  })

  it('keeps skipped feet while pruning hands, drops them from the final line, and reports only new holds remaining', () => {
    const withFeet = { holds: [...wall.holds, ...[0, 300, 600].map(x => ({
      ...wall.holds[0], id: `foot:${x}`, position: [x, 30, 0] as const,
    }))].map(hold => ({ ...hold, slotId: `slot:${hold.id}` })) }
    const solve = vi.spyOn(solver, 'solveBeta')
    const result = generateSolved({ ...request, wall: withFeet }, { poolExpansions: 400 })

    let pruned = 0
    let skippedFeet = 0
    for (const [i, call] of solve.mock.calls.entries()) {
      const beta = solve.mock.results[i].value
      if (!beta.ok) continue
      const kept = call[0].filter(hold => hold.role === 'foot' || !beta.skippedHoldIds.includes(hold.holdId))
      skippedFeet += kept.filter(hold => hold.role === 'foot' && beta.skippedHoldIds.includes(hold.holdId)).length
      if (kept.length !== call[0].length && i + 1 < solve.mock.calls.length) {
        expect(solve.mock.calls[i + 1][0]).toEqual(kept)
        pruned++
      }
    }
    expect(pruned).toBeGreaterThan(0)
    expect(skippedFeet).toBeGreaterThan(0)
    for (const candidate of candidates(result)) {
      expect(candidate.newHolds.map(hold => hold.id)).toEqual(candidate.holds.map(hold => hold.holdId))
    }
  })

  it('uses the 4 to 8 hand shortlist before pruning and falls back when none exist', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    generateSolved(request, { poolExpansions: 1 })
    expect(new Set(solve.mock.calls[0][0].filter(hold => hold.role !== 'foot').map(hold => hold.holdId)).size).toBe(4)
    solve.mockClear()
    const sparse = { holds: wall.holds.slice(0, 3) }

    const result = generateSolved({ ...request, wall: sparse }, { poolExpansions: 100 })

    expect(solve.mock.calls[0][0].filter(hold => hold.role !== 'foot')).toHaveLength(3)
    expect(candidates(result).length).toBeLessThan(3)
    expect(candidates(result).every(candidate => !candidate.offTarget)).toBe(true)
  })

  it('refuses invalid pools and impossible walls without spending expansions', () => {
    for (const poolExpansions of [-1, 1.5, Infinity, NaN]) {
      expect(generateSolved(request, { poolExpansions })).toMatchObject({ ok: false, code: 'invalid-pool', expansions: 0 })
    }
    expect(generateSolved({ ...request, wall: { holds: [] } })).toMatchObject({ ok: false, code: 'too-few-holds', expansions: 0, reason: expect.stringContaining('needs at least') })
  })

  it('does not return a beta whose pruned problem could not be re-solved', () => {
    const solve = vi.spyOn(solver, 'solveBeta')
    generateSolved(request, { poolExpansions: 200 })
    const first = solve.mock.results[0].value
    expect(first.ok && first.skippedHoldIds.length > 0).toBe(true)

    const result = generateSolved(request, { poolExpansions: first.expansions })

    expect(result).toMatchObject({ ok: false, expansions: first.expansions })
  })

  it('returns a reason if no line solves', () => {
    const result = generateSolved(request, { poolExpansions: 1 })
    expect(result).toMatchObject({ ok: false, code: 'no-solution', expansions: 1, reason: expect.any(String) })
  })
})

it('returns no-style when solved lines fail style even off target', () => {
  const result = generateSolved({ ...request, style: 'crimps', targetGrade: 12 }, { poolExpansions: 200 })
  expect(result).toMatchObject({ ok: false, code: 'no-style', expansions: expect.any(Number) })
})

it('refuses unavailable styles before solving', () => {
  expect(generateSolved({ ...request, style: 'power' })).toMatchObject({ ok: false, code: 'no-overhang', expansions: 0 })
})

it('is deterministic for technical with the real solver', () => {
  const input = { ...request, style: 'technical' as const }
  const first = generateSolved(input, { poolExpansions: 200 })
  expect(first).toMatchObject({ ok: false, code: 'no-style' })
  expect(generateSolved(input, { poolExpansions: 200 })).toEqual(first)
})

it('assigns codes to unreachable starts and disconnected lines', () => {
  const high = { holds: wall.holds.map(hold => ({ ...hold, position: [hold.position[0], 1000, 0] as const })) }
  expect(generateSolved({ ...request, wall: high })).toMatchObject({ ok: false, code: 'no-start', expansions: 0 })
  const flat = { holds: wall.holds.map(hold => ({ ...hold, position: [hold.position[0], 100, 0] as const })) }
  expect(generateSolved({ ...request, wall: flat })).toMatchObject({ ok: false, code: 'no-line', expansions: 0 })
})

it('only returns matching lines for both in-range picks and off-target fallback', () => {
  const mixed = { holds: wall.holds.map(hold => ({ ...hold, type: hold.position[0] === 300 ? 'jug' as const : 'crimp' as const })) }
  for (const targetGrade of [3, 12]) {
    const result = generateSolved({ ...request, wall: mixed, style: 'crimps', targetGrade }, { poolExpansions: 400 })
    for (const candidate of candidates(result)) {
      const hands = candidate.holds.filter(hold => hold.role !== 'foot')
      expect(hands.filter(hold => mixed.holds.find(h => h.id === hold.holdId)!.type === 'crimp').length / hands.length).toBeGreaterThan(0.5)
    }
    if (targetGrade === 12) expect(candidates(result)[0].offTarget).toBe(true)
  }
})
