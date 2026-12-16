import { describe, expect, it } from 'vitest'
import { searchLines } from '../generate'
import { geometricReach, problemMoves } from '../reach'
import { distance } from '../geometry'
import type { GenerateRequest, GenHold, ProblemHold, Style } from '../types'
import { CLIMBER, gridWall, slotGrid, threeLines } from './fixtures'

const empty = { holds: [] as GenHold[] }
const SEEDS = [1, 2, 3, 4, 5, 6]

const request = (style: Style, seed: number, extra: Partial<GenerateRequest> = {}): GenerateRequest =>
  ({ wall: empty, climber: CLIMBER, targetGrade: 4, seed, slots: slotGrid(), style, ...extra })

/** The three lines of a request, each with the holds it adds */
function candidatesOf(req: GenerateRequest): { holds: ProblemHold[]; newHolds: GenHold[] }[] {
  const nuts = new Map((req.slots ?? []).map((slot) => [slot.id, slot]))
  return threeLines(req).map((line) => ({
    holds: line.problem,
    newHolds: line.problem.filter((hold) => hold.holdId.startsWith('new:')).map((hold) => {
      const [, slotId, type, sizeCm] = hold.holdId.split(':')
      const { position, panelAngleDeg } = nuts.get(slotId)!
      return { id: hold.holdId, slotId, type: type as GenHold['type'], sizeCm: Number(sizeCm), position, panelAngleDeg }
    }),
  }))
}

const movesOf = (problem: ProblemHold[], holds: GenHold[]) => problemMoves(problem, new Map(holds.map((hold) => [hold.id, hold])), CLIMBER)

/** Hand holds of every candidate over a few seeds, with the holds they use */
function handHoldsAcross(style: Style): GenHold[] {
  return SEEDS.flatMap((seed) => candidatesOf(request(style, seed)).flatMap((candidate) => {
    const byId = new Map(candidate.newHolds.map((hold) => [hold.id, hold]))
    return candidate.holds.filter((hold) => hold.role !== 'foot').map((hold) => byId.get(hold.holdId)!)
  }))
}

const shareOf = (holds: GenHold[], type: GenHold['type']) => holds.filter((hold) => hold.type === type).length / holds.length

/* Each run searches a whole board of free nuts; a few take longer than vitest's 5 s default */
describe('generate with free T-nuts', { timeout: 30_000 }, () => {
  it('sets problems on an empty wall from new holds, each on its own slot', () => {
    const [candidate] = candidatesOf(request('random', 1))

    const ids = candidate.holds.map((hold) => hold.holdId)
    expect(candidate.newHolds.map((hold) => hold.id).sort()).toEqual([...new Set(ids)].sort())
    expect(new Set(candidate.newHolds.map((hold) => hold.slotId)).size).toBe(candidate.newHolds.length)
    expect(candidate.newHolds.every((hold) => [0, 2, 4].map((step) => 10 * 3 ** (step / 12)).includes(hold.sizeCm))).toBe(true)
  })

  it('offers new holds in three of the editor’s resize steps, so an easier grade can still use small types', () => {
    const sizes = new Set(SEEDS.flatMap((seed) => candidatesOf(request('crimps', seed)).flatMap((candidate) => candidate.newHolds.map((hold) => hold.sizeCm))))

    /* The editor's sizes are 10 x 3^(step/12) (ADR-019); these are steps 0, 2 and 4 */
    expect([...sizes].sort((a, b) => a - b)).toEqual([0, 2, 4].map((step) => 10 * 3 ** (step / 12)))
  })

  it('keeps every move of a problem on new holds within reach', () => {
    const reach = geometricReach(CLIMBER)

    for (const candidate of candidatesOf(request('random', 2))) {
      const moves = movesOf(candidate.holds, candidate.newHolds)
      expect(moves.every((move) => reach.canReach(move.stance, move.to))).toBe(true)
    }
  })

  it('climbs most of an empty wall instead of topping out near the start', () => {
    const tops = SEEDS.flatMap((seed) => candidatesOf(request('random', seed)).map((candidate) => {
      const top = candidate.holds.find((hold) => hold.role === 'top')!
      return candidate.newHolds.find((hold) => hold.id === top.holdId)!.position[1]
    }))

    /* Measured on the 5 m board: about 3.8 m on average; 1.8 m while the wall's top ignored new holds */
    expect(tops.reduce((sum, top) => sum + top, 0) / tops.length).toBeGreaterThan(300)
  })

  it('gives the same problems and the same new holds for the same request', () => {
    expect(searchLines(request('crimps', 3))).toEqual(searchLines(request('crimps', 3)))
  })

  it('leans a crimp problem toward crimps and a sloper problem toward slopers', () => {
    const random = handHoldsAcross('random')

    /* Measured: crimps 0.22 against 0.04, slopers 0.48 against 0.04 */
    expect(shareOf(handHoldsAcross('crimps'), 'crimp')).toBeGreaterThan(shareOf(random, 'crimp') + 0.12)
    expect(shareOf(handHoldsAcross('slopers'), 'sloper')).toBeGreaterThan(shareOf(random, 'sloper') + 0.25)
  })

  it('reaches further between holds on a dynamic problem', () => {
    const meanMove = (style: Style) => {
      const lengths = SEEDS.flatMap((seed) => candidatesOf(request(style, seed)).flatMap((candidate) =>
        movesOf(candidate.holds, candidate.newHolds)
          .filter((move) => move.stance.hand)
          .map((move) => distance(move.stance.hand!.position, move.to.position))))
      return lengths.reduce((sum, length) => sum + length, 0) / lengths.length
    }

    expect(meanMove('dynamic')).toBeGreaterThan(meanMove('random'))
  })

  it('prefers the wall’s own holds when a line through them is as good', () => {
    const own: GenHold[] = slotGrid().map((slot) => ({ id: `own-${slot.id}`, type: 'jug', sizeCm: 10, position: slot.position, panelAngleDeg: 0 }))
    const free = slotGrid().map((slot) => ({ ...slot, id: `free-${slot.id}`, position: [slot.position[0] + 15.25, slot.position[1], 0] as const }))
    let added = 0
    let total = 0

    for (const seed of SEEDS) {
      for (const candidate of candidatesOf({ wall: { holds: own }, climber: CLIMBER, targetGrade: 2, seed, slots: free, style: 'random' })) {
        added += candidate.newHolds.length
        total += new Set(candidate.holds.map((hold) => hold.holdId)).size
      }
    }

    /* Measured: 0.31 with the cost on the share of new holds, 0.49 without it */
    expect(added / total).toBeLessThan(0.4)
  })

  it('leans toward its style on the wall’s own holds too, with no free nuts to add', () => {
    const wall = gridWall()
    const byId = new Map(wall.holds.map((hold) => [hold.id, hold]))
    const crimpShare = (style: Style) => {
      const hands = SEEDS.flatMap((seed) => candidatesOf({ wall, climber: CLIMBER, targetGrade: 5, seed, style })
        .flatMap((candidate) => candidate.holds.filter((hold) => hold.role !== 'foot').map((hold) => byId.get(hold.holdId)!)))
      return shareOf(hands, 'crimp')
    }

    /* Measured: about 0.24 for Crimps against 0.125 for Random */
    expect(crimpShare('crimps')).toBeGreaterThan(crimpShare('random') + 0.06)
  })

  it('searches exactly as before when no slots are given', () => {
    const own = slotGrid().map((slot): GenHold => ({ id: slot.id, type: 'crimp', sizeCm: 10, position: slot.position, panelAngleDeg: 0 }))
    const base = { wall: { holds: own }, climber: CLIMBER, targetGrade: 7, seed: 9 }

    const lines = searchLines(base)

    expect(lines).toEqual(searchLines({ ...base, slots: [], style: 'random' }))
    expect(candidatesOf(base).every((candidate) => candidate.newHolds.length === 0)).toBe(true)
  })
})
