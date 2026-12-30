import { SHAPE } from '../config/shape'
import { add, dot, mix, sub } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { wallUp, type Spot } from './body'
import { MOTION } from '../config/motion'

/** What a real climber's body would do over these holds, for the solver to lean toward */
export interface Shape {
  lean: number; tilt: number; turn: number; bend: number; side: number; twist: number
  /** Where the body's weight sits to the climber's right, and how high and how far off the wall the pelvis is, in cm */
  over: number; hipHeight: number; offWall: number
  hands: Vec3
}

const weighed = (weights: readonly number[], values: readonly number[]) => weights.reduce((sum, weight, i) => sum + weight * values[i], 0)

/** Hands and feet are given in the climber's own axes */
export function postureFor(hands: Record<'LH' | 'RH', Vec3 | null>, feet: Record<'LF' | 'RF', Vec3 | null>, angle: number, climber: Climber): Shape {
  const h = climber.heightCm, up = wallUp(angle)
  const lh = hands.LH ?? hands.RH ?? [0, 0, 0], rh = hands.RH ?? hands.LH ?? [0, 0, 0], held = mix(lh, rh, .5)
  /* A free foot is taken to hang level with the other one, a little to its side */
  const lf = feet.LF ?? (feet.RF && add(feet.RF, [-h * MOTION.feetApart, 0, 0])) ?? add(held, up, -h), rf = feet.RF ?? (feet.LF && add(feet.LF, [h * MOTION.feetApart, 0, 0])) ?? add(held, up, -h)
  const stood = mix(lf, rf, .5), rise = (a: Vec3, b: Vec3) => dot(sub(a, b), up) / h
  const odd = [rise(rh, lh), rise(rf, lf), (held[0] - stood[0]) / h]
  const even = [1, rise(held, stood), (rh[0] - lh[0]) / h, (rf[0] - lf[0]) / h, Math.abs(odd[0])]
  const { turn, tilt, side, twist, over } = SHAPE.odd
  return {
    turn: weighed(turn, odd) * MOTION.turnGain, tilt: weighed(tilt, odd), side: weighed(side, odd), twist: weighed(twist, odd), bend: 0,
    lean: SHAPE.lean + angle * MOTION.leanWithWall,
    over: stood[0] + h * weighed(over, odd),
    hipHeight: stood[1] + h * weighed(SHAPE.even.hipHeight, even) * Math.cos(angle),
    offWall: h * (weighed(SHAPE.even.offWall, even) + MOTION.sagWithWall * Math.max(0, Math.sin(angle))),
    hands: held,
  }
}

/** The lean of the wall under the climber, between the holds in use */
export const angleOf = (spots: Spot[]) => spots.length ? spots.reduce((sum, spot) => sum + spot.angle, 0) / spots.length : 0
