import { MOTION } from '../config/motion'
import { clamp, ease, mix } from '../geometry'
import type { Limb } from '../beta/types'
import type { Climber, Vec3 } from '../types'
import { isHand, linksOf, soleLength } from './body'
import { G } from './gravity'
import type { Spots, StepTimes } from './timeline'

/** A jump that holds nothing on its way: how high the hips are as it starts, at the bottom, as the last limb lets go and at the catch, and the seconds in between those two. `hips` is about where they are at the first, third and last of these. */
export interface Throw { hips: [Vec3, Vec3, Vec3]; startsCm: number; bottomCm: number; leavesCm: number; landsCm: number; airSeconds: number }

/** The highest the hips get on these limbs, the last a jump lets go: with legs straight and up on the toes, or under the lower hand */
function highestOn(held: Spots, limbs: Limb[], hips: Vec3, climber: Climber): number {
  return Math.min(...limbs.map((limb) => {
    const { point } = held[limb]!
    if (isHand(limb)) return point[1] - MOTION.hipsUnderHandCm
    const leg = linksOf(limb, climber).max * MOTION.reachMargin, aside = Math.hypot(hips[0] - point[0], hips[2] - point[2])
    return point[1] + soleLength(climber) * Math.sin(MOTION.toeHeel[1]) + Math.sqrt(Math.max(0, leg ** 2 - aside ** 2))
  }))
}

/** `left` are the limbs the jump leaves behind. The hips are given as they start, as the last limb lets go and as the hand catches. */
export function throwOf(held: Spots, left: Limb[], hips: [Vec3, Vec3, Vec3], climber: Climber): Throw {
  const [starts, leaves, lands] = hips
  const { atMostG, leastRiseCm, acrossCmPerSecond, crouchPerHeight } = MOTION.throw, grid = MOTION.sampleSeconds, landsCm = lands[1]
  const pushing = left.filter(limb => !isHand(limb)), feet = pushing.map(foot => held[foot]!.point[1])
  const leavesCm = Math.min(landsCm - leastRiseCm, highestOn(held, pushing.length ? pushing : left, leaves, climber))
  const across = Math.hypot(lands[0] - leaves[0], lands[2] - leaves[2]), highest = Math.sqrt(2 * (landsCm - leavesCm) / G)
  /* Caught at the top of the flight, or later when there is far to go to the side */
  const airSeconds = Math.max(1, Math.round(highest / grid), Math.round(across / acrossCmPerSecond / grid)) * grid
  const lowest = feet.length ? Math.max(...feet) + climber.heightCm * crouchPerHeight : -Infinity
  const pushCm = speedOf({ leavesCm, landsCm, airSeconds }) ** 2 / (2 * atMostG * G)
  return { hips, startsCm: starts[1], leavesCm, landsCm, airSeconds, bottomCm: clamp(leavesCm - pushCm, Math.min(lowest, leavesCm - 1), leavesCm - 1) }
}

/** How fast the hips have to leave to be at the catch in time */
export const speedOf = ({ leavesCm, landsCm, airSeconds }: Pick<Throw, 'leavesCm' | 'landsCm' | 'airSeconds'>) => (landsCm - leavesCm) / airSeconds + G * airSeconds / 2

/** How high the hips are in such a jump: down to the bottom, an even push up, and then only gravity */
export function thrownAt(thrown: Throw, { startsAt, release }: StepTimes, seconds: number): number {
  const { startsCm, bottomCm, leavesCm } = thrown, speed = speedOf(thrown), since = seconds - release
  if (since >= 0) return leavesCm + speed * since - G * since ** 2 / 2
  const push = 2 * (leavesCm - bottomCm) / speed, pushesAt = release - push
  if (seconds >= pushesAt) return bottomCm + (seconds - pushesAt) ** 2 * speed / (2 * push)
  return startsCm + (bottomCm - startsCm) * ease((seconds - startsAt) / (pushesAt - startsAt))
}

/** About where the hips are in such a jump, for the solver to start from: across to where they leave, then straight on */
export function thrownPast(thrown: Throw, times: StepTimes, seconds: number): Vec3 {
  const { hips: [starts, leaves, lands] } = thrown, { startsAt, release, land } = times
  const [x, , z] = seconds < release ? mix(starts, leaves, ease((seconds - startsAt) / (release - startsAt))) : mix(leaves, lands, (seconds - release) / (land - release))
  return [x, thrownAt(thrown, times, seconds), z]
}
