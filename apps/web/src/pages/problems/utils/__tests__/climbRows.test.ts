import { describe, expect, it } from 'vitest'
import { planMotion, type BetaStep, type Contacts, type GenHold, type HoldType, type ProblemHold, type WallSpot } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER } from '../../config/problemsConfig'
import { climbRows, rowAt } from '../climbRows'

const hold = (id: string, x: number, y: number, type: HoldType = 'jug'): GenHold => ({ id, position: [x, y, 0], type, sizeCm: 10, panelAngleDeg: 0 })
const jug = hold('start', 100, 100)
const crimp = hold('crimp', 120, 160, 'crimp')
const pocket = hold('pocket', 100, 215, 'pocket')
const top = hold('top', 120, 260)
const holds: ProblemHold[] = [{ holdId: 'start', role: 'start', hands: 2 }, { holdId: 'crimp', role: 'hand' }, { holdId: 'pocket', role: 'hand' }, { holdId: 'top', role: 'top' }]
const start: Contacts = { LH: jug, RH: jug, LF: 'floor', RF: 'floor' }

/** A beta from its moves in order, each stance following from the one before */
function betaOf(...moves: [BetaStep['limb'], BetaStep['to'], { difficulty?: number; dynamic?: boolean }?][]) {
  let stance = start
  const steps = moves.map(([limb, to, { difficulty = 1, dynamic = false } = {}]): BetaStep => {
    stance = { ...stance, [limb]: to } as Contacts
    return { limb, to, difficulty, dynamic, stance }
  })
  return { start, steps, cruxIndex: 0 }
}
const rowsOf = (...moves: Parameters<typeof betaOf>) => {
  const beta = betaOf(...moves)
  const motion = planMotion(beta, DEFAULT_CLIMBER)
  return { motion, rows: climbRows(beta, motion, holds) }
}

describe('climbRows', () => {
  it('opens with the start, then gives one row a hand move with its foot moves folded in', () => {
    const { rows, motion } = rowsOf(['RH', crimp], ['LH', crimp], ['LF', jug], ['RF', jug], ['LH', pocket])

    expect(rows.map(({ hand, hold, isMatch }) => [hand, hold, isMatch])).toEqual([
      [null, 'jug', false], ['RH', 'crimp', false], ['LH', 'crimp', true], ['LH', 'pocket', false],
    ])
    expect(rows[3].startsAt).toBe(motion.moves[2].startsAt)
    expect(rows[2].endsAt).toBe(rows[3].startsAt)
    expect(rows[3].endsAt).toBe(motion.seconds)
  })

  it('says where the feet went, only when they moved', () => {
    const { rows } = rowsOf(['RH', crimp], ['LF', jug], ['RF', jug], ['LH', pocket], ['RF', crimp], ['RH', pocket])

    expect(rows.map((row) => row.feet)).toEqual([
      { LF: { at: 'floor' }, RF: { at: 'floor' } },
      null,
      { LF: { at: 'start' }, RF: { at: 'start' } },
      { RF: { at: 'hold', hold: 'crimp', id: 'crimp' } },
    ])
  })

  it('names a flag beside the foot that is on, and feet that are off', () => {
    const { rows } = rowsOf(['RH', crimp], ['LF', jug], ['RF', 'hanging'], ['LH', crimp], ['LF', 'hanging'], ['RH', pocket], ['LH', pocket])

    expect(rows[2].feet).toEqual({ LF: { at: 'start' }, RF: { at: 'flag' } })
    expect(rows[3].feet).toEqual({ LF: { at: 'off' }, RF: { at: 'off' } })
    expect(rows[4].feet).toEqual({ LF: { at: 'stillOff' }, RF: { at: 'stillOff' } })
  })

  it('says when a foot presses on the bare wall, and names it again only for a new spot', () => {
    const spot = (x: number, y: number): WallSpot => ({ kind: 'wall', id: `wall:${x}:${y}`, position: [x, y, 0], panelAngleDeg: 0 })
    const { rows } = rowsOf(['LF', spot(80, 40)], ['RF', jug], ['RH', crimp], ['LH', crimp], ['LF', spot(100, 80)], ['LH', pocket])

    expect(rows.map((row) => row.feet?.LF)).toEqual([{ at: 'floor' }, { at: 'wall', id: 'wall:80:40' }, undefined, { at: 'wall', id: 'wall:100:80' }])
  })

  it('marks a jump, the top and the hardest hand move, even when a foot move is harder', () => {
    const { rows } = rowsOf(['RH', crimp], ['LF', jug, { difficulty: 9 }], ['LH', pocket, { difficulty: 5, dynamic: true }], ['RH', top, { difficulty: 3 }])

    expect(rows.map((row) => row.isCrux)).toEqual([false, false, true, false])
    expect(rows.map((row) => row.isJump)).toEqual([false, false, true, false])
    expect(rows.map((row) => row.isTop)).toEqual([false, false, false, true])
  })

  it('reads the row at a moment, and a climb stopped at the end of a move is still on it', () => {
    const { rows } = rowsOf(['RH', crimp], ['LH', crimp])

    expect(rowAt(rows, 0)).toBe(0)
    expect(rowAt(rows, 0.1)).toBe(1)
    expect(rowAt(rows, rows[1].endsAt)).toBe(1)
    expect(rowAt(rows, rows[1].endsAt + 0.1)).toBe(2)
  })
})
