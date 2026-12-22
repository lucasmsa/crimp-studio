import { MOTION } from '../config/motion'
import { LIMBS, type Limb } from '../beta/types'
import { distance, mix } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { isHand, sideOf } from './body'
import { ease, figureAt, height, jointOf } from './frameAt'
import { planesOf, type Move } from './move'

const SAMPLES = 80

/**
 * Which way every elbow and knee points at each rest, chosen over the whole
 * climb. A limb pointing straight along its bend direction would flip its
 * joint, so each limb takes the chain of directions that moves its joint least.
 */
export function bendsFor(moves: Move[], climber: Climber): Record<Limb, Vec3>[] {
  const frames = moves.map(move => Array.from({ length: SAMPLES + 1 }, (_, k) => figureAt(move, k / SAMPLES, climber)))
  const chains = LIMBS.map(limb => [limb, chain(limb, moves, frames.map(samples => samples.map(sample => sample.limbs[limb])), climber)] as const)
  return Array.from({ length: moves.length + 1 }, (_, i) => Object.fromEntries(chains.map(([limb, poles]) => [limb, poles[i]])) as Record<Limb, Vec3>)
}

function chain(limb: Limb, moves: Move[], reaches: { root: Vec3; end: Vec3 }[][], climber: Climber): Vec3[] {
  const poles = (isHand(limb) ? MOTION.elbowPoles : MOTION.kneePoles).map(([x, y, z]): Vec3 => [sideOf(limb) * x, y, z])
  let costs = poles.map((_, i) => i * MOTION.lessNaturalBendCost)
  const cameFrom: number[][] = []
  moves.forEach((move, m) => {
    const planes = planesOf(move.from, LIMBS), from: number[] = []
    costs = poles.map((to, k) => {
      let least = Infinity
      poles.forEach((was, j) => {
        let quickest = 0, inside = 0, before: Vec3 | null = null
        reaches[m].forEach((reach, i) => {
          const joint = jointOf(limb, reach, mix(was, to, ease(i / SAMPLES)), climber)
          if (before) quickest = Math.max(quickest, distance(before, joint))
          for (const plane of planes) inside = Math.max(inside, MOTION.jointOutCm - height(plane, joint))
          before = joint
        })
        const total = costs[j] + quickest ** 2 + MOTION.insideWallCost * inside ** 2
        if (total < least) { least = total; from[k] = j }
      })
      return least + k * MOTION.lessNaturalBendCost
    })
    cameFrom.push(from)
  })
  let at = costs.indexOf(Math.min(...costs))
  const chosen = [poles[at]]
  for (let m = moves.length - 1; m >= 0; m--) { at = cameFrom[m][at]; chosen.unshift(poles[at]) }
  return chosen
}
