import { MOTION } from '../config/motion'
import { SEGMENTS as S } from '../config/skeleton'
import { mix, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { sideOf } from './body'
import { ease, limbShare } from './frameAt'
import type { Move, RestLimb } from './move'

export type Foot = 'LF' | 'RF'

/** Which way a foot points, ankle to toes, as a unit vector: onto its hold, flat on the floor, or dropped when free */
export function toesAt(move: Move, foot: Foot, share: number, climber: Climber): Vec3 {
  const from = toward(move.from.limbs[foot], foot, climber), to = toward(move.to.limbs[foot], foot, climber)
  return unit(mix(from, to, ease(limbShare(move, share))))
}

function toward(at: RestLimb, foot: Foot, climber: Climber): Vec3 {
  if (!at.held) return unit([sideOf(foot) * MOTION.freeToes[0], MOTION.freeToes[1], MOTION.freeToes[2]])
  if (!at.plane) return unit([sideOf(foot) * MOTION.sideCm, -at.end[1], -MOTION.ankleOutCm])
  const { normal } = at.plane
  return unit([0, -climber.heightCm * S.footHeight - normal[1] * MOTION.ankleOutCm, -normal[2] * MOTION.ankleOutCm])
}
