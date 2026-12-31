import { BALANCE } from '../config/balance'
import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { add, distance, ease, sub } from '../geometry'
import type { Vec3 } from '../types'
import { balanceOf, supportOf, type Support } from './balance'
import { isHand } from './body'
import { phaseAt, type Track } from './timeline'

/** How badly a place for the body's weight suits the limbs that hold it, as misses to be squared and summed */
export type WeightSense = (weightAt: Vec3) => readonly number[]

const NUDGE_CM = .05

/** A small miss counts by its square and a big one only by its size, so a stance no one could balance on does not fold the body up to try */
function easedOff(missCm: number): number {
  const share = missCm / MOTION.weight.easesOffCm
  return share < 1e-4 ? 1 : Math.sqrt(2 * (Math.sqrt(1 + share ** 2) - 1)) / share
}

/** What holds the body at one moment. A limb about to leave, or just landed, tires so fast that the others carry all they can. */
export function supportsAt(tracks: Record<Limb, Track>, seconds: number): { limb: Limb; support: Support }[] {
  return LIMBS.flatMap((limb) => {
    const track = tracks[limb], phase = phaseAt(track, seconds)
    if (phase.kind !== 'on') return []
    const stays = track.indexOf(phase), support = supportOf(limb, phase.spot), { shiftSeconds, unloaded } = MOTION.weight
    const leaving = stays < track.length - 1 ? ease(1 - (phase.endsAt - seconds) / shiftSeconds) : 0, landed = stays > 0 ? ease(1 - (seconds - phase.startsAt) / shiftSeconds) : 0
    return [{ limb, support: { ...support, effort: support.effort * (unloaded / support.effort) ** Math.max(leaving, landed) } }]
  })
}

/** The solver asks about many bodies a hair apart: around the last place it worked out, the misses are taken to change in straight lines */
export function weightSense(held: { limb: Limb; support: Support }[]): WeightSense {
  const supports = held.map(({ support }) => support), hands = held.flatMap(({ limb }, i) => isHand(limb) ? [i] : [])
  const shift = new Float64Array(6)
  const exactly = (weightAt: Vec3): number[] => {
    const { tips, strains, missCm } = balanceOf(supports, weightAt, BALANCE.twist.mostCm, shift)
    return [...tips.map(tip => tip * easedOff(missCm) / MOTION.weigh.offBalanceCm), ...hands.map(i => strains[i] / MOTION.weigh.handStrain)]
  }
  let known: Vec3 | null = null, misses: number[] = [], slopes: number[][] | null = null
  return (weightAt) => {
    if (!known || distance(known, weightAt) > NUDGE_CM) { known = weightAt; misses = exactly(weightAt); slopes = null }
    const off = sub(weightAt, known)
    if (off.every(way => way === 0)) return misses
    const here = known
    slopes ??= ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map(way => exactly(add(here, way, NUDGE_CM)).map((miss, i) => (miss - misses[i]) / NUDGE_CM))
    return misses.map((miss, i) => miss + off[0] * slopes![0][i] + off[1] * slopes![1][i] + off[2] * slopes![2][i])
  }
}
