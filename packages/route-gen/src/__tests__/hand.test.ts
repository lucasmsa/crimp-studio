import { describe, expect, it } from 'vitest'
import { GRIPS } from '../config/grips'
import { distance, dot, sub } from '../geometry'
import { bandedSolve } from '../motion/bandedSolve'
import { fingerBones, fingertipsAt, gripOn, gripOnTheWay, handOn, wristFor } from '../motion/hand'
import type { HoldType, Vec3 } from '../types'
import { CLIMBER } from './fixtures'

const TIPS: Vec3 = [30, 200, 4], SHOULDER: Vec3 = [20, 150, 35]
const TYPES = Object.keys(GRIPS) as HoldType[]

describe('a hand on a hold', () => {
  it.each(TYPES)('puts the fingertips that carry a %s on the hold, from its wrist', (type) => {
    const pose = handOn({ point: TIPS, angle: 0, turn: 0 }, SHOULDER, gripOn(type)), wrist = wristFor('RH', pose, type, TIPS, CLIMBER)

    expect(distance(fingertipsAt('RH', pose, type, wrist, CLIMBER), TIPS)).toBeLessThan(1e-9)
    expect(wrist[1]).toBeLessThan(TIPS[1])
    expect(wrist[2]).toBeGreaterThan(TIPS[2])
  })

  it('bends the fingers most round a jug and least over a sloper', () => {
    const reachOf = (type: HoldType) => distance(TIPS, wristFor('RH', handOn({ point: TIPS, angle: 0, turn: 0 }, SHOULDER, gripOn(type)), type, TIPS, CLIMBER))
    expect(reachOf('jug')).toBeLessThan(reachOf('crimp'))
    expect(reachOf('crimp')).toBeLessThan(reachOf('sloper'))
  })

  it('has its thumbs on the inside, palms to the wall', () => {
    const thumbX = (hand: 'LH' | 'RH') => {
      const pose = handOn({ point: TIPS, angle: 0, turn: 0 }, [30, 150, 35], gripOn('jug')), wrist = wristFor(hand, pose, 'jug', TIPS, CLIMBER)
      expect(pose.back[2]).toBeGreaterThan(0)
      return fingerBones(hand, pose, wrist, CLIMBER).find(({ part }) => part === 'thumb_0')!.at[0] - wrist[0]
    }
    expect(thumbX('LH')).toBeGreaterThan(1)
    expect(thumbX('RH')).toBeLessThan(-1)
  })

  it('keeps every finger bone joined to the next', () => {
    const pose = handOn({ point: TIPS, angle: .5, turn: 0 }, SHOULDER, gripOn('crimp')), bones = fingerBones('LH', pose, [0, 0, 0], CLIMBER)
    for (let finger = 0; finger < 4; finger++) {
      const [a, b] = bones.filter(({ part }) => part.startsWith(`finger${finger}`)), line = sub(b.at, a.at)
      expect(dot(line, a.along)).toBeCloseTo(Math.hypot(...line), 6)
    }
  })

  it('opens on the way and closes on the hold as it lands', () => {
    const middleJoint = (way: number) => gripOnTheWay(GRIPS.crimp, GRIPS.jug, way).fingers[1][1]
    expect(middleJoint(0)).toBe(GRIPS.crimp.fingers[1][1])
    expect(middleJoint(.5)).toBeLessThan(20)
    expect(middleJoint(1)).toBe(GRIPS.jug.fingers[1][1])
  })
})

describe('bandedSolve', () => {
  it('solves a banded system, and refuses one with no single answer', () => {
    /* [[4, 1, 0], [1, 3, 1], [0, 1, 2]] x = [6, 10, 8], band 1 */
    const b = Float64Array.from([6, 10, 8])
    expect(bandedSolve(Float64Array.from([0, 4, 1, 3, 1, 2]), b, 1)).toBe(true)
    expect(Array.from(b, value => +value.toFixed(9))).toEqual([1, 2, 3])
    expect(bandedSolve(Float64Array.from([0, 1, 2, 1]), Float64Array.from([1, 1]), 1)).toBe(false)
  })
})
