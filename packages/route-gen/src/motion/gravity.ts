import { MOTION } from '../config/motion'
import { LIMBS, type BetaStep, type Limb } from '../beta/types'
import { distance, ease } from '../geometry'
import { isHand } from './body'
import { phaseAt, type Spots, type StepTimes, type Track } from './timeline'

export const G = 981

/** For every sample, whether nothing is held from there to the next one */
export function fallsAfter(tracks: Record<Limb, Track>, count: number): boolean[] {
  return Array.from({ length: count }, (_, k) => k < count - 1 && LIMBS.every(limb => phaseAt(tracks[limb], (k + .5) * MOTION.sampleSeconds).kind !== 'on'))
}

/**
 * How far the hips are over their usual height as a hand reaches (ADR-035): down a little, pushed up by the legs to be highest and still
 * as the hand arrives, then down onto the hold. A longer reach has more of each. A jump only gathers itself, and then flies.
 */
export function pushAt(steps: BetaStep[], spots: Spots[], times: StepTimes[], strength: number, seconds: number): number {
  const i = Math.max(0, times.map(time => time.startsAt <= seconds + 1e-6).lastIndexOf(true)), { startsAt, lift, land, seconds: lasts } = times[i], { limb, dynamic } = steps[i]
  const between = (from: number, to: number) => ease((seconds - from) / (to - from))
  if (dynamic) return seconds < lift ? -MOTION.jumpSinkCm * Math.sin(Math.PI * (seconds - startsAt) / (lift - startsAt)) : 0
  const from = spots[i][limb], to = spots[i + 1][limb]
  if (!isHand(limb) || !from || !to) return 0
  const { dipCm, overCm, fromCm, fullCm, dipShare } = MOTION.push
  const size = strength * ease((distance(from.point, to.point) - fromCm) / (fullCm - fromCm)), dipsAt = startsAt + (lift - startsAt) * dipShare
  if (seconds <= dipsAt) return -size * dipCm * between(startsAt, dipsAt)
  if (seconds <= land) return size * (-dipCm + (dipCm + overCm) * between(dipsAt, land))
  return size * overCm * (1 - between(land, startsAt + lasts))
}
