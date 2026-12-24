import { GRASP, TYPICAL_CM } from '../config/grasp'
import { add, combine, dot, radians, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import type { DistanceField } from './distanceField'
import { surfacePoints } from './surfacePoints'

export interface FootAsk {
  /** Straight up in the world, in the hold's frame */
  worldUp: Vec3
  /** Where to stand across the hold, from its middle */
  across: number
  climber: Climber
}

const W = GRASP.footWeigh
const TOUCHES_CM = .1

/**
 * Where the ball of the toes stands on a hold, in its frame: on a surface that faces up, near
 * its outer edge, with the rest of the shoe clear however the leg turns it.
 */
export function standFoot(field: DistanceField, { worldUp, across, climber }: FootAsk): Vec3 {
  const thick = climber.heightCm / TYPICAL_CM, [toeAlong, toeUp, , toeRadius] = GRASP.shoe[0]
  const ways = GRASP.footPitch.flatMap(pitch => GRASP.footTurns.map((turn) => {
    const p = radians(pitch), t = radians(turn), level: Vec3 = [Math.sin(t), 0, -Math.cos(t)]
    return { along: combine(level, Math.cos(p), [0, 1, 0], -Math.sin(p)), top: combine(level, Math.sin(p), [0, 1, 0], Math.cos(p)), aside: [Math.cos(t), 0, Math.sin(t)] as Vec3 }
  }))

  let best: Vec3 = [across, 0, toeRadius * thick], least = Infinity
  const middle = (field.high[1] + field.low[1]) / 2
  const seedCost = ({ at, normal }: { at: Vec3; normal: Vec3 }) => W.slips * Math.max(0, GRASP.footHoldsFrom - dot(normal, unit(worldUp))) ** 2 + W.aside * (at[0] - across) ** 2
    - W.deep * at[2] + W.high * Math.max(0, Math.abs(at[1] - Math.min(middle, 0)) - GRASP.nearCm) ** 2
  for (const point of surfacePoints(field, GRASP.footSeeds, seedCost)) {
    const ball = settled(field, add(point.at, point.normal, toeRadius * thick), toeRadius * thick)
    if (!ball) continue
    let cost = seedCost(point)
    for (const { along, top, aside } of ways) for (const [far, up, side, radius] of GRASP.shoe) {
      const [x, y, z] = add(add(add(ball, along, (far - toeAlong) * thick), top, (up - toeUp) * thick), aside, side * thick)
      cost += W.inside * Math.max(0, radius * thick - GRASP.skinCm - field.at(x, y, z)) ** 2 / ways.length
      if (cost >= least) break
    }
    if (cost < least) { least = cost; best = ball }
  }
  return best
}

/** In a corner the ball meets a second surface: moved out until it touches without sinking in. Null where it does not fit. */
function settled(field: DistanceField, ball: Vec3, radius: number): Vec3 | null {
  for (let round = 0; round < 6; round++) {
    const short = radius - field.at(...ball)
    if (Math.abs(short) < TOUCHES_CM) return ball
    ball = add(ball, field.normal(ball), short)
  }
  return null
}
