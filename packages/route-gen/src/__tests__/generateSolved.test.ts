import { afterEach, describe, expect, it, vi } from 'vitest'
import { generateSolved } from '../generate'
import * as solver from '../beta/solve'
import { BETA } from '../config/beta'
import type { GenerateSolvedResult, GenWall } from '../types'
import { CLIMBER } from './fixtures'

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
    const result = generateSolved({ ...request, targetGrade: 12 }, { poolExpansions: 80 })

    expect(candidates(result)).toHaveLength(1)
    expect(candidates(result)[0].offTarget).toBe(true)
    expect(result.expansions).toBe(80)
    expect(solve.mock.results.some(({ value }) => !value.ok)).toBe(true)
    let left = 80
    for (const [i, call] of solve.mock.calls.entries()) {
      expect(call[3]?.maxExpansions).toBe(Math.min(BETA.maxExpansions, left))
      left -= solve.mock.results[i].value.expansions
    }
    expect(left).toBe(0)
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

  it('keeps skipped feet and reports only new holds remaining after pruning', () => {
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
      expect(generateSolved(request, { poolExpansions })).toMatchObject({ ok: false, expansions: 0 })
    }
    expect(generateSolved({ ...request, wall: { holds: [] } })).toMatchObject({ ok: false, expansions: 0, reason: expect.stringContaining('needs at least') })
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
    expect(result).toMatchObject({ ok: false, expansions: 1, reason: expect.any(String) })
  })
})
