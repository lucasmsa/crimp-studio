import { describe, expect, it } from 'vitest'
import { generateSolved, searchLines } from '../generate'
import { geometricReach, problemMoves } from '../reach'
import { CLIMBER, gridWall, threeLines } from './fixtures'

const wall = gridWall()
const request = { wall, climber: CLIMBER, targetGrade: 4, seed: 7 }
const byId = new Map(wall.holds.map((hold) => [hold.id, hold]))
const SEEDS = [1, 2, 3, 4, 5, 6]

describe('searchLines', () => {
  it('gives the same lines for the same wall, grade and seed', () => {
    const first = searchLines(request)

    expect(first.length).toBeGreaterThan(3)
    expect(searchLines(request)).toEqual(first)
  })

  it('gives other lines for another seed', () => {
    expect(threeLines({ ...request, seed: 8 })).not.toEqual(threeLines(request))
  })

  it('keeps every move of every line within the climber\'s reach', () => {
    const reach = geometricReach(CLIMBER)

    for (const line of searchLines(request)) {
      for (const move of problemMoves(line.problem, byId, CLIMBER)) expect(reach.canReach(move.stance, move.to)).toBe(true)
    }
  })

  it('marks one start with both hands or two starts with one each, and one top', () => {
    const lines = SEEDS.flatMap((seed) => threeLines({ ...request, seed }))

    for (const line of lines) {
      const starts = line.problem.filter((hold) => hold.role === 'start')

      expect(starts.reduce((sum, hold) => sum + (hold.hands ?? 0), 0)).toBe(2)
      expect(line.problem.filter((hold) => hold.role === 'top')).toHaveLength(1)
    }
    expect(lines.some((line) => line.problem.filter((hold) => hold.role === 'start').length === 2)).toBe(true)
  })

  it('has no line on an empty, two-hold or out-of-reach wall', () => {
    for (const bare of [{ holds: [] }, gridWall({ cols: 2, rows: 1 }), gridWall({ firstRowCm: 400, rows: 2 })]) {
      expect(generateSolved({ ...request, wall: bare })).toMatchObject({ ok: false, expansions: 0 })
    }
  })
})
