import { describe, expect, it } from 'vitest'
import { LIMBS, type BetaStep, type Contacts, type Limb } from '../beta/types'
import { BALANCE } from '../config/balance'
import { MOTION } from '../config/motion'
import { balanceOf, supportOf, weightOf } from '../motion/balance'
import { bodyAt, frameAt } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import { phaseAt } from '../motion/timeline'
import type { GenHold } from '../types'
import { CLIMBER } from './fixtures'

const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
const step = (limb: BetaStep['limb'], to: GenHold, before: Contacts): BetaStep => ({ limb, to, difficulty: 1, dynamic: false, stance: { ...before, [limb]: to } as Contacts })
const start: Contacts = { LH: hold('a', -25, 195), RH: hold('b', 25, 195), LF: hold('c', -55, 45), RF: hold('d', -25, 45) }

/** How far the weight is, as a limb lifts, from where the others could hold it still */
function missAtLift(from: Contacts, limb: Limb, to: GenHold): number {
  const motion = planMotion({ start: from, steps: [step(limb, to, from)], cruxIndex: -1 }, CLIMBER), { lift } = motion.moves[0]
  const others = LIMBS.filter(other => other !== limb).flatMap((other) => { const phase = phaseAt(motion.tracks[other], lift); return phase.kind === 'on' ? [supportOf(other, phase.spot)] : [] })
  return balanceOf(others, weightOf(bodyAt(motion, lift).trunk), BALANCE.twist.mostCm).missCm
}

describe('the body shifts its weight before it reaches (ADR-035)', () => {
  it('moves off the hand that is about to leave until the others hold it still', () => {
    expect(missAtLift(start, 'LH', hold('next', -25, 235))).toBeLessThan(3)
  })

  it('moves off a foot that is about to leave too', () => {
    const both: Contacts = { ...start, LF: hold('c', -30, 45), RF: hold('d', 30, 45) }
    expect(missAtLift(both, 'RF', hold('up', 30, 80))).toBeLessThan(3)
  })

  it('keeps the hips under the lower hand that holds', () => {
    const low: Contacts = { LH: hold('a', -20, 130), RH: hold('b', 20, 130), LF: hold('c', -20, 60), RF: hold('d', 20, 60) }
    const first = step('RH', hold('e', 25, 190), low), motion = planMotion({ start: low, steps: [first, step('RF', hold('f', 25, 85), first.stance)], cruxIndex: -1 }, CLIMBER)
    const over = Array.from({ length: Math.floor(motion.seconds / MOTION.sampleSeconds) }, (_, k) => {
      const { limbs, pelvis } = frameAt(motion, k * MOTION.sampleSeconds)
      return pelvis.at[1] - Math.min(...[limbs.LH, limbs.RH].filter(({ state }) => state === 'on').map(({ end }) => end[1]))
    })

    expect(Math.max(...over)).toBeLessThan(1)
  })
})
