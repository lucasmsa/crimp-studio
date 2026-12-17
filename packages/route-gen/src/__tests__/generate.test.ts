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

  it('orders lines that tie on score by something other than their hold names, which would lean every tie to one side of the wall', () => {
    const lines = searchLines(request)
    const groups = new Map<string, string[]>()
    for (const line of lines) groups.set(`${line.fitness}|${line.estimate}`, [...(groups.get(`${line.fitness}|${line.estimate}`) ?? []), line.key])
    const ties = [...groups.values()].filter((keys) => keys.length >= 4)

    expect(ties.length).toBeGreaterThan(0)
    expect(ties.some((keys) => keys.join() !== [...keys].sort((x, y) => x.localeCompare(y)).join())).toBe(true)
  })

  it('ranks lines that start at about half the climber height first, as set problems do', () => {
    const board = { holds: Array.from({ length: 10 }, (_, y) => Array.from({ length: 11 }, (_, x) => ({
      id: `c${x}_${y}`, position: [x * 20, 40 + y * 20, 0] as const, type: 'jug' as const, sizeCm: 20, panelAngleDeg: 0,
    }))).flat() }
    const startHeights = SEEDS.flatMap((seed) => searchLines({ wall: board, climber: CLIMBER, targetGrade: 3, seed })
      .slice(0, 20).flatMap((line) => line.problem.filter((hold) => hold.role === 'start').map((hold) => 40 + 20 * Number(hold.holdId.split('_')[1]))))

    const middle = 0.55 * CLIMBER.heightCm
    const mean = startHeights.reduce((sum, height) => sum + height, 0) / startHeights.length
    expect(Math.abs(mean - middle)).toBeLessThan(20)
  })

  it('starts most lines on one hold with both hands, as set problems do', () => {
    const lines = SEEDS.flatMap((seed) => searchLines({ ...request, seed }).slice(0, 20))
    const single = lines.filter((line) => line.problem.filter((hold) => hold.role === 'start').length === 1).length

    expect(single / lines.length).toBeGreaterThan(0.8)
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
    expect(SEEDS.flatMap((seed) => searchLines({ ...request, seed })).some((line) => line.problem.filter((hold) => hold.role === 'start').length === 2)).toBe(true)
  })

  it('has no line on an empty, two-hold or out-of-reach wall', () => {
    for (const bare of [{ holds: [] }, gridWall({ cols: 2, rows: 1 }), gridWall({ firstRowCm: 400, rows: 2 })]) {
      expect(generateSolved({ ...request, wall: bare })).toMatchObject({ ok: false, expansions: 0 })
    }
  })
})
