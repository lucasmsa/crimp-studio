import { describe, expect, it } from 'vitest'
import { LIMBS, type BetaStep, type Contacts } from '../beta/types'
import { distance } from '../geometry'
import { linksOf } from '../motion/body'
import { frameAt } from '../motion/frameAt'
import { planMotion, type Motion } from '../motion/planMotion'
import { phaseAt } from '../motion/timeline'
import type { GenHold } from '../types'
import { CLIMBER } from './fixtures'

const GRAVITY = 981, DT = .01

const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
const step = (limb: BetaStep['limb'], to: GenHold, before: Contacts, dynamic = false): BetaStep => ({ limb, to, difficulty: 1, dynamic, stance: { ...before, [limb]: to } as Contacts })
const start: Contacts = { LH: hold('a', -20, 130), RH: hold('b', 20, 130), LF: hold('c', -20, 45), RF: hold('d', 20, 45) }

const hipsAt = (motion: Motion, at: number) => frameAt(motion, at).pelvis.at[1]
const speedAt = (motion: Motion, at: number) => (hipsAt(motion, at + DT) - hipsAt(motion, at - DT)) / (2 * DT)
const times = (from: number, to: number) => Array.from({ length: Math.floor((to - from) / DT + 1e-6) + 1 }, (_, k) => from + k * DT)

describe('a body in the air falls as bodies do (ADR-035)', { timeout: 60_000 }, () => {
  const jumps = [[60, 330], [0, 320], [80, 310]].map(([x, y]) => {
    const far = step('RH', hold('far', x, y), start, true)
    return planMotion({ start, steps: [far, step('LH', far.to as GenHold, far.stance)], cruxIndex: -1 }, CLIMBER)
  })
  const inTheAir = (motion: Motion) => times(motion.moves[0].lift, motion.moves[0].land).filter(at => LIMBS.every(limb => [at - 2 * DT, at + 2 * DT].every(near => phaseAt(motion.tracks[limb], near).kind !== 'on')))

  it('speeds up downward as gravity has it while nothing is held', () => {
    for (const motion of jumps) {
      const air = inTheAir(motion)
      expect(air.length).toBeGreaterThan(5)
      for (const at of air) expect(Math.abs((speedAt(motion, at + DT) - speedAt(motion, at - DT)) / (2 * DT) + GRAVITY)).toBeLessThan(GRAVITY * .1)
    }
  })

  it('leaves as fast as it has to, without a jolt as the last limb lets go', () => {
    for (const motion of jumps) {
      const { release } = motion.moves[0]
      expect(speedAt(motion, release + 2 * DT)).toBeGreaterThan(80)
      expect(Math.abs(speedAt(motion, release + 2 * DT) - speedAt(motion, release - 2 * DT))).toBeLessThan(60)
    }
  })

  it('goes up and over on a leap to the side, instead of being whipped across', () => {
    const side: Contacts = { LH: hold('a', 249, 256), RH: hold('b', 249, 256), LF: hold('c', 331, 187), RF: hold('d', 340, 200) }, far = step('RH', hold('far', 355, 368), side, true)
    const motion = planMotion({ start: side, steps: [far, step('LH', far.to as GenHold, far.stance)], cruxIndex: -1 }, CLIMBER), { lift, release, land, startsAt, seconds } = motion.moves[0]
    const frames = Array.from({ length: Math.floor(seconds * 60) }, (_, k) => frameAt(motion, startsAt + k / 60).limbs)

    expect(land - release).toBeGreaterThan(.15)
    expect(Math.max(...times(lift, land).map(at => hipsAt(motion, at))) - hipsAt(motion, release)).toBeGreaterThan(4)
    expect(Math.max(...frames.slice(1).flatMap((limbs, k) => LIMBS.flatMap(limb => (['root', 'joint', 'end'] as const).map(part => distance(limbs[limb][part], frames[k][limb][part])))))).toBeLessThan(8)
  })

  it('does not kick a foot out as it comes loose with its knee against the wall', () => {
    const low: Contacts = { LH: hold('a', 252, 99), RH: hold('b', 364, 90), LF: hold('c', 311, 36), RF: hold('d', 340, 40) }, far = step('RH', hold('far', 380, 211), low, true)
    const motion = planMotion({ start: low, steps: [far, step('LH', far.to as GenHold, far.stance)], cruxIndex: -1 }, CLIMBER), { release, land } = motion.moves[0]
    const feet = Array.from({ length: Math.ceil((land - release) * 60) + 1 }, (_, k) => frameAt(motion, release + k / 60).limbs)

    expect(Math.max(...feet.slice(1).flatMap((limbs, k) => (['LF', 'RF'] as const).map(foot => distance(limbs[foot].end, feet[k][foot].end))))).toBeLessThan(8)
  })

  it('catches near the top of the flight, not on a long way down', () => {
    for (const motion of jumps) {
      const { release, land } = motion.moves[0]
      expect(Math.max(...times(release, land).map(at => hipsAt(motion, at))) - hipsAt(motion, land)).toBeLessThan(6)
    }
  })
})

describe('the three signs of gravity on a long reach (ADR-035)', { timeout: 60_000 }, () => {
  const reach = step('RH', hold('n', 25, 190), start), motion = planMotion({ start, steps: [reach, step('LH', hold('m', -15, 195), reach.stance)], cruxIndex: -1 }, CLIMBER)
  const { startsAt, seconds, lift, land } = motion.moves[0], ends = startsAt + seconds
  const highest = Math.max(...times(startsAt, ends).map(at => hipsAt(motion, at)))

  it('sinks a little first, then the legs push it up fastest early in the reach', () => {
    expect(hipsAt(motion, startsAt) - Math.min(...times(startsAt, lift + .1).map(at => hipsAt(motion, at)))).toBeGreaterThan(1.5)
    const fastest = times(startsAt + DT, land).reduce((a, b) => speedAt(motion, b) > speedAt(motion, a) ? b : a)
    expect((fastest - lift) / (land - lift)).toBeLessThan(.5)
  })

  it('is at its highest and almost still as the hand arrives', () => {
    expect(highest - hipsAt(motion, land)).toBeLessThan(1)
    expect(Math.abs(speedAt(motion, land))).toBeLessThan(8)
  })

  it('sinks onto the hold after the catch until the arm is straight', () => {
    const { root, end } = frameAt(motion, ends).limbs.RH
    expect(hipsAt(motion, land) - Math.min(...times(land, ends).map(at => hipsAt(motion, at)))).toBeGreaterThan(2)
    expect(distance(root, end) / linksOf('RH', CLIMBER).max).toBeGreaterThan(.8)
  })
})
