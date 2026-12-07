import { describe, expect, it } from 'vitest'
import { generate } from '../generate'
import { geometricReach } from '../reach'
import { problemMoves } from '../moves'
import type { Candidate, GenWall } from '../types'
import { CLIMBER, gridWall } from './fixtures'

const wall = gridWall()
const request = { wall, climber: CLIMBER, targetGrade: 4, seed: 7 }
const SEEDS = [1, 2, 3, 4, 5, 6]

function candidatesOf(result: ReturnType<typeof generate>): Candidate[] {
  if (!result.ok) throw new Error(`expected candidates, got: ${result.reason}`)
  return result.candidates
}

const holdSet = (candidate: Candidate) => new Set(candidate.holds.map((hold) => hold.holdId))

function jaccardDistance(a: Set<string>, b: Set<string>): number {
  const shared = [...a].filter((id) => b.has(id)).length
  return 1 - shared / new Set([...a, ...b]).size
}

describe('generate', () => {
  it('gives the same three problems for the same wall, grade and seed', () => {
    const first = candidatesOf(generate(request))
    const again = candidatesOf(generate(request))

    expect(first).toHaveLength(3)
    expect(again).toEqual(first)
  })

  it('gives other problems for another seed', () => {
    const first = candidatesOf(generate(request))
    const other = candidatesOf(generate({ ...request, seed: 8 }))

    expect(other.map(holdSet)).not.toEqual(first.map(holdSet))
  })

  it('keeps every move of every candidate within the climber\'s reach', () => {
    const reach = geometricReach(CLIMBER)

    for (const candidate of candidatesOf(generate(request))) {
      const moves = problemMoves(candidate.holds, wall, CLIMBER)
      expect(moves.length).toBeGreaterThan(0)
      for (const move of moves) expect(reach.canReach(move.stance, move.to)).toBe(true)
    }
  })

  it('marks one start with both hands or two starts with one each, and one top', () => {
    const candidates = SEEDS.flatMap((seed) => candidatesOf(generate({ ...request, seed })))

    for (const candidate of candidates) {
      const starts = candidate.holds.filter((hold) => hold.role === 'start')
      const hands = starts.reduce((sum, hold) => sum + (hold.hands ?? 0), 0)

      expect(hands).toBe(2)
      expect(candidate.holds.filter((hold) => hold.role === 'top')).toHaveLength(1)
    }
    expect(candidates.some((candidate) => candidate.holds.filter((hold) => hold.role === 'start').length === 2)).toBe(true)
  })

  it('returns three problems that share at most half their holds', () => {
    for (const seed of SEEDS) {
      for (const targetGrade of [3, 5]) {
        const sets = candidatesOf(generate({ ...request, seed, targetGrade })).map(holdSet)

        for (let i = 0; i < sets.length; i++) {
          for (let j = i + 1; j < sets.length; j++) expect(jaccardDistance(sets[i], sets[j])).toBeGreaterThanOrEqual(0.5)
        }
      }
    }
  })

  it('lands within one grade of the target on a wall that can make it', () => {
    for (const candidate of candidatesOf(generate(request))) expect(Math.abs(candidate.grade - 4)).toBeLessThanOrEqual(1)
  })

  it('says why an empty or two-hold wall has no problem', () => {
    const twoHolds: GenWall = { holds: gridWall({ cols: 2, rows: 1 }).holds }

    for (const sparse of [{ holds: [] }, twoHolds]) {
      const result = generate({ ...request, wall: sparse })

      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.reason).toMatch(/needs at least 3/)
    }
  })

  it('says why a wall whose holds are out of reach from the floor has no problem', () => {
    const high: GenWall = { holds: gridWall({ firstRowCm: 400, rows: 2 }).holds }

    const result = generate({ ...request, wall: high })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toMatch(/floor/i)
  })

  it('offers the nearest grades it can set when the target is out of the wall\'s range', () => {
    const jugLadder = gridWall({ typeAt: () => 'jug', sizeCm: 20 })

    const result = generate({ ...request, wall: jugLadder, targetGrade: 12 })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.nearest.length).toBeGreaterThan(0)
      expect(Math.max(...result.nearest)).toBeLessThan(11)
      expect(result.reason).toMatch(/V12/)
    }
  })
})
