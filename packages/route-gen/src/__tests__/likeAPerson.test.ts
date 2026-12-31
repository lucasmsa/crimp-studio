import { describe, expect, it } from 'vitest'
import { MOTION } from '../config/motion'
import { generateSolved } from '../generate'
import { distance, dot, sub } from '../geometry'
import { linksOf } from '../motion/body'
import { frameAt, type Frame } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import { CLIMBER, gridWall } from './fixtures'

/** The lowest and highest any of 22 real climbs gets, from tools/climb-reference/measure.py. Same definitions, vertical wall. */
declare const process: { env: Record<string, string> }, console: { log(text: string): void }
const REAL: Record<string, [number, number]> = {
  'knee bends mostly sideways, %': [7.5, 36],
  'thigh off straight in, deg': [18, 38],
  'hips turned, deg': [10, 28],
  'hips turned, 90th percentile': [27, 54],
  'hips tilted, deg': [3, 8],
  'hips tilted, 90th percentile': [8, 19],
  'hips off the wall, share of height': [.19, .30],
  'longer arm': [.83, .97],
  'longer leg': [.93, .98],
  'shorter leg': [.64, .81],
}

const degrees = (radians: number) => Math.abs(radians) * 180 / Math.PI
const at = (values: number[], share: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(share * values.length))]
/** A leg straighter than this has no knee to speak of: 3 cm out, as the script counts it */
const BENT_CM = 3
/** The script measures the hips from the fingertips and toes, which the figure holds off the wall by this much */
const TIPS_OUT_CM = (MOTION.handOutCm + MOTION.toeOutCm) / 2

function measure(frames: Frame[]): Record<string, number> {
  const sideways: number[] = [], thighs: number[] = [], turns: number[] = [], tilts: number[] = []
  const stretch = (frame: Frame, a: 'LH' | 'LF', b: 'RH' | 'RF', pick: (...values: number[]) => number) =>
    pick(...[a, b].map(limb => distance(frame.limbs[limb].root, frame.limbs[limb].end) / (linksOf(limb, CLIMBER).upper + linksOf(limb, CLIMBER).lower)))
  for (const { limbs, pelvis } of frames) {
    for (const { root, joint, end } of [limbs.LF, limbs.RF]) {
      const leg = sub(end, root), upper = sub(joint, root), share = dot(upper, leg) / dot(leg, leg)
      const bend = upper.map((value, axis) => value - leg[axis] * share)
      if (Math.hypot(...bend) < BENT_CM) continue
      sideways.push(Math.abs(bend[0]) > Math.abs(bend[2]) ? 100 : 0)
      thighs.push(degrees(Math.atan2(Math.abs(upper[0]), Math.abs(upper[2]))))
    }
    tilts.push(degrees(Math.asin(pelvis.up[0])))
    turns.push(degrees(Math.asin(pelvis.right[2])))
  }
  return {
    'knee bends mostly sideways, %': sideways.reduce((sum, value) => sum + value, 0) / sideways.length,
    'thigh off straight in, deg': at(thighs, .5),
    'hips turned, deg': at(turns, .5), 'hips turned, 90th percentile': at(turns, .9),
    'hips tilted, deg': at(tilts, .5), 'hips tilted, 90th percentile': at(tilts, .9),
    'hips off the wall, share of height': at(frames.map(({ pelvis }) => (pelvis.at[2] - TIPS_OUT_CM) / CLIMBER.heightCm), .5),
    'longer arm': at(frames.map(frame => stretch(frame, 'LH', 'RH', Math.max)), .5),
    'longer leg': at(frames.map(frame => stretch(frame, 'LF', 'RF', Math.max)), .5),
    'shorter leg': at(frames.map(frame => stretch(frame, 'LF', 'RF', Math.min)), .5),
  }
}

function climb(seed: number) {
  const result = generateSolved({ wall: gridWall({ spacingCm: 32, rows: 12, cols: 10 }), climber: CLIMBER, targetGrade: 2, seed })
  if (!result.ok) throw new Error(result.reason)
  return planMotion(result.candidates[0], CLIMBER)
}

describe('the figure beside real climbers (ADR-033)', { timeout: 60_000 }, () => {
  const climbs = [1, 2, 3, 4, 5, 6].map(climb)

  it('holds its hips, knees and arms within the range of the climbs measured', () => {
    const frames = climbs.flatMap(motion => Array.from({ length: Math.floor(motion.seconds * 5) }, (_, k) => frameAt(motion, k / 5)))
    const figure = measure(frames)
    if (process.env.SHOW) console.log(JSON.stringify(figure, null, 1))
    const outside = Object.entries(figure).filter(([name, value]) => value < REAL[name][0] || value > REAL[name][1])

    expect(outside.map(([name, value]) => `${name}: ${value.toFixed(2)}, real climbers ${REAL[name].join(' to ')}`)).toEqual([])
  })
})
