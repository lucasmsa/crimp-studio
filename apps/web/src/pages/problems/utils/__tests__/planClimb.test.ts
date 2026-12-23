import { describe, expect, it } from 'vitest'
import { type BetaStep, type Contacts, type GenHold } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER } from '../../config/problemsConfig'
import { planClimb } from '../planClimb'

const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
const low = hold('low', 100, 100)
const next = hold('next', 110, 140)
const start: Contacts = { LH: low, RH: low, LF: 'floor', RF: 'floor' }
const steps = (footDifficulty: number, handDifficulty: number): BetaStep[] => [
  { limb: 'LF', to: low, difficulty: footDifficulty, dynamic: false, stance: { ...start, LF: low } },
  { limb: 'RH', to: next, difficulty: handDifficulty, dynamic: false, stance: { ...start, LF: low, RH: next } },
  { limb: 'LH', to: next, difficulty: 1, dynamic: false, stance: { ...start, LF: low, RH: next, LH: next } },
]

describe('planClimb', () => {
  it('slows down on the hand move the card calls the crux, not on a harder foot move', () => {
    const climb = planClimb({ start, steps: steps(9, 5), cruxIndex: 0 }, DEFAULT_CLIMBER)
    const cruxOnTheHand = planClimb({ start, steps: steps(1, 5), cruxIndex: 1 }, DEFAULT_CLIMBER)

    expect(climb.moves.map((move) => move.seconds)).toEqual(cruxOnTheHand.moves.map((move) => move.seconds))
  })
})
