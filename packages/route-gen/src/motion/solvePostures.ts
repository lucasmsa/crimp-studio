import { MOTION } from '../config/motion'
import { add } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { heightOver, wallOut } from './body'
import { bandedSolve } from './bandedSolve'
import { G } from './gravity'
import { DOF, DOFS } from './posture'
import { MOST_RESIDUALS, prepare, residualsAt, type Moment, type Prepared } from './residuals'

const BAND = 3 * DOFS - 1, WIDTH = BAND + 1
const NUDGE = 1e-4
const W = MOTION.weigh

/** What one sample and its two neighbours must add up to: before, now and after, each times its share, plus a constant */
interface Link { dof: number; k: number; shares: [number, number, number]; plus: number }

/**
 * Picks the posture at every sample of the climb at once: near the shape a real
 * climber would take at each, with its limbs in reach, and moving smoothly from
 * one to the next. Least squares, by damped Gauss-Newton. A sample only touches
 * its neighbours, so each round costs no more per second of climb on a long one.
 */
export function solvePostures(moments: Moment[], guess: number[][], jumping: (k: number) => boolean, falls: boolean[], climber: Climber): number[][] {
  const count = moments.length, size = count * DOFS
  const ready = moments.map(moment => prepare(moment, climber))
  const links = linksOver(ready.map(moment => moment.dangling ? hangsAt(moment, climber) : null), ready.map(moment => moment.swing), ready.map(speedsUpIn), jumping, falls, climber)
  const q = Float64Array.from(guess.flat()), next = new Float64Array(size)
  const at = (values: Float64Array, k: number) => values.subarray(k * DOFS, (k + 1) * DOFS)
  const misses = new Float64Array(MOST_RESIDUALS), nudged = new Float64Array(MOST_RESIDUALS), slopes = new Float64Array(MOST_RESIDUALS * DOFS)
  const normal = new Float64Array(size * WIDTH), factor = new Float64Array(size * WIDTH), downhill = new Float64Array(size), change = new Float64Array(size)

  const linkMiss = (values: Float64Array, { dof, k, shares, plus }: Link) =>
    plus + (k > 0 ? shares[0] * values[(k - 1) * DOFS + dof] : 0) + shares[1] * values[k * DOFS + dof] + (k < count - 1 ? shares[2] * values[(k + 1) * DOFS + dof] : 0)
  const costOf = (values: Float64Array) => {
    let cost = 0
    for (let k = 0; k < count; k++) { const n = residualsAt(at(values, k), ready[k], climber, misses); for (let i = 0; i < n; i++) cost += misses[i] ** 2 }
    for (const link of links) cost += linkMiss(values, link) ** 2
    return cost
  }

  let cost = costOf(q), damping = 1e-2
  for (let round = 0; round < MOTION.solverRounds; round++) {
    normal.fill(0)
    downhill.fill(0)
    for (let k = 0; k < count; k++) {
      const here = at(q, k), n = residualsAt(here, ready[k], climber, misses)
      for (let d = 0; d < DOFS; d++) {
        const kept = here[d]
        here[d] = kept + NUDGE
        residualsAt(here, ready[k], climber, nudged)
        here[d] = kept
        for (let i = 0; i < n; i++) slopes[i * DOFS + d] = (nudged[i] - misses[i]) / NUDGE
      }
      for (let i = 0; i < n; i++) for (let d = 0; d < DOFS; d++) {
        const slope = slopes[i * DOFS + d]
        if (slope === 0) continue
        const row = k * DOFS + d
        downhill[row] -= slope * misses[i]
        for (let e = 0; e <= d; e++) normal[row * WIDTH + BAND - d + e] += slope * slopes[i * DOFS + e]
      }
    }
    for (const link of links) {
      const miss = linkMiss(q, link)
      for (let a = 0; a < 3; a++) {
        const row = (link.k + a - 1) * DOFS + link.dof
        if (row < 0 || row >= size || link.shares[a] === 0) continue
        downhill[row] -= link.shares[a] * miss
        for (let b = 0; b <= a; b++) {
          const column = (link.k + b - 1) * DOFS + link.dof
          if (column >= 0) normal[row * WIDTH + BAND - row + column] += link.shares[a] * link.shares[b]
        }
      }
    }
    let better = false
    for (let attempt = 0; attempt < 8 && !better; attempt++) {
      factor.set(normal)
      change.set(downhill)
      for (let i = 0; i < size; i++) factor[i * WIDTH + BAND] += damping * (normal[i * WIDTH + BAND] + 1e-3)
      if (bandedSolve(factor, change, BAND)) {
        for (let i = 0; i < size; i++) next[i] = q[i] + change[i]
        const reached = costOf(next)
        if (reached < cost) {
          better = true
          const gained = (cost - reached) / cost
          q.set(next); cost = reached; damping = Math.max(1e-6, damping / 4)
          if (gained < MOTION.solverStopsAt) return split(q, count)
          continue
        }
      }
      damping *= 6
    }
    if (!better) break
  }
  return split(q, count)
}

/** How fast a body swings from its hands, in radians a second */
export const pendulumRate = (climber: Climber) => Math.sqrt(G / (climber.heightCm * MOTION.dangle.length))

/** Where the pelvis comes to rest under the hands: straight below, or against the wall when that is in the way */
function hangsAt({ shape, planes, facing }: Prepared, climber: Climber): Vec3 {
  const below = add(shape.hands, [0, -climber.heightCm * MOTION.dangle.length, 0])
  return add(below, wallOut(0, facing), Math.max(0, MOTION.dangle.offWallCm - heightOver(planes, below)))
}

const split = (q: Float64Array, count: number) => Array.from({ length: count }, (_, k) => Array.from(q.subarray(k * DOFS, (k + 1) * DOFS)))

/** How hard the legs push the hips up or let them down at a sample, in cm a second each second */
function speedsUpIn({ thrownCm, pushCm }: Moment, k: number, all: Moment[]): number {
  const before = all[k - 1], after = all[k + 1]
  if (!before || !after) return 0
  const isThrown = [before, after].every(moment => moment.thrownCm !== null) && thrownCm !== null
  return (isThrown ? before.thrownCm! - 2 * thrownCm + after.thrownCm! : before.pushCm - 2 * pushCm + after.pushCm) / MOTION.sampleSeconds ** 2
}

/** What ties each sample to the next: little acceleration beside the legs' push, a pendulum's swing while the body hangs from its hands, and gravity alone while it holds nothing */
function linksOver(hangsFrom: (Vec3 | null)[], swings: (Vec3 | null)[], speedsUp: number[], jumping: (k: number) => boolean, falls: boolean[], climber: Climber): Link[] {
  const dt = MOTION.sampleSeconds, links: Link[] = []
  const rate = pendulumRate(climber), drag = MOTION.dangle.damping * rate
  const smooth = (dof: number) => dof <= DOF.z ? W.hipAcceleration : dof <= DOF.twist ? W.turnAcceleration : W.swivelAcceleration
  for (let dof = 0; dof < DOFS; dof++) {
    const still = W.startSpeed * (dof <= DOF.z ? 1 : .03) * dt, last = hangsFrom.length - 1
    links.push({ dof, k: 0, shares: [0, -1 / still, 1 / still], plus: 0 }, { dof, k: last, shares: [-1 / still, 1 / still, 0], plus: 0 })
    for (let k = 1; k < last; k++) {
      const hands = hangsFrom[k]
      if (dof <= DOF.z && falls[k - 1] && falls[k]) {
        const share = 1 / dt ** 2 / W.fallAcceleration
        links.push({ dof, k, shares: [share, -2 * share, share], plus: dof === DOF.y ? G / W.fallAcceleration : 0 })
        continue
      }
      if (hands && (dof === DOF.x || dof === DOF.z)) {
        const size = W.swingAcceleration, a = 1 / dt ** 2
        const axis = dof === DOF.x ? 0 : 2, thrown = swings[k]
        if (thrown) links.push({ dof, k, shares: [0, 1 / W.swingCm, 0], plus: -(hands[axis] + thrown[axis]) / W.swingCm })
        links.push({ dof, k, shares: [(a - drag / dt) / size, (rate ** 2 - 2 * a) / size, (a + drag / dt) / size], plus: -(rate ** 2) * hands[axis] / size })
        continue
      }
      const share = 1 / dt ** 2 / smooth(dof) / (jumping(k) ? W.jumpAcceleration : 1)
      links.push({ dof, k, shares: [share, -2 * share, share], plus: dof === DOF.y ? -share * dt ** 2 * speedsUp[k] : 0 })
    }
  }
  return links
}
