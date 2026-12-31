import { BALANCE } from '../config/balance'
import type { Limb } from '../beta/types'
import { BETA } from '../config/beta'
import { combine, mix, sub } from '../geometry'
import type { Vec3 } from '../types'
import { isHand, wallOut, wallUp, type Spot } from './body'
import type { Trunk } from './posture'

/** Something a limb is on: where, the cone of ways it can push back (its line, and the sine and cosine of how far it opens), and how tiring it is per squared share of the body's weight */
export interface Support { point: Vec3; axis: Vec3; sin: number; cos: number; most: number; effort: number }

export interface Balance {
  /** What each support does to the body, as shares of its weight */
  forces: Vec3[]
  /** Each force over the most its hold takes: past 1 no one could hold it */
  strains: number[]
  /** What still tips the body about each axis, in cm of its whole weight, and how much that is in all: how far the weight is from where it could be held still */
  tips: Vec3
  missCm: number
}

/** Where the body's weight sits */
export const weightOf = ({ pelvis, roots }: Pick<Trunk, 'pelvis' | 'roots'>): Vec3 => mix(pelvis.at, mix(roots.LH, roots.RH, .5), BETA.comTorsoShare)

export function supportOf(limb: Limb, { point, angle, turn, type, hardness, floor }: Spot): Support {
  const up = wallUp(angle, turn), out = wallOut(angle, turn), [easy, hard] = BALANCE.most
  const cone = (axis: Vec3, spread: number) => ({ axis, sin: Math.sin(spread), cos: Math.cos(spread) })
  const leaning = ({ leans, spread }: { leans: number; spread: number }) => cone(combine(up, Math.cos(leans), out, -Math.sin(leans)), spread)
  if (isHand(limb)) {
    const most = easy + (hard - easy) * Math.min(1, hardness)
    return { point, ...leaning(BALANCE.hand[type ?? 'jug']), most, effort: 1 / most ** 2 }
  }
  const effort = BALANCE.footEffort
  if (floor) return { point, ...cone([0, 1, 0], BALANCE.rub), most: Infinity, effort }
  return type ? { point, ...leaning(BALANCE.foot), most: Infinity, effort } : { point, ...cone(out, BALANCE.rub), most: Infinity, effort }
}

const SIZE = 6
/** Which part of its cone a support answers from: none of it, inside it, or along its edge */
const NOTHING = 0, INSIDE = 1, EDGE = 2

/**
 * The forces that hold a body still with the least effort of the hands.
 *
 * Every support pushes back only within its cone, and together they must carry the weight without tipping it. Rather than search over
 * twelve numbers of force, this searches over the six of a small shift and turn of the body: each support answers a shift with the force
 * nearest it in its cone, as a spring would, and the right shift is the one whose answers add up to the weight. That is the dual of the
 * least effort problem, so it has one answer, and Newton's method finds it in a few rounds. `shift` is where to start, and is left at the
 * answer: the solver asks about many bodies a hair apart. The loops run on plain numbers because it asks thousands of times a climb.
 */
export function balanceOf(supports: Support[], weightAt: Vec3, twistCm = 0, shift = new Float64Array(SIZE)): Balance {
  const arms = supports.map(({ point }) => sub(point, weightAt)), force = new Float64Array(3)
  const tried = new Float64Array(SIZE), slope = new Float64Array(SIZE), curve = new Float64Array(SIZE * SIZE)

  /** What is left over at a shift: force, then tipping. One body's weight, upward, less what each support answers. */
  const leftAt = (at: Float64Array) => {
    for (let a = 0; a < SIZE; a++) slope[a] = -GIVE[a] * at[a]
    slope[1] += 1
    for (let i = 0; i < supports.length; i++) {
      const [x, y, z] = arms[i]
      answer(at, arms[i], supports[i], force)
      slope[0] -= force[0]; slope[1] -= force[1]; slope[2] -= force[2]
      slope[3] -= y * force[2] - z * force[1]; slope[4] -= z * force[0] - x * force[2]; slope[5] -= x * force[1] - y * force[0]
    }
    if (twistCm) { const share = twistShare(at, twistCm); for (let a = 3; a < SIZE; a++) slope[a] -= share * at[a] }
  }
  /** How much further along a step still gains: it falls all the way, and is nothing at the best place to stop */
  const gainAt = (share: number, step: Float64Array) => {
    for (let a = 0; a < SIZE; a++) tried[a] = shift[a] + share * step[a]
    leftAt(tried)
    return sumOf(slope, step)
  }

  for (let round = 0; round < BALANCE.rounds; round++) {
    leftAt(shift)
    curve.fill(0)
    for (let a = 0; a < SIZE; a++) curve[a * SIZE + a] = GIVE[a]
    for (let i = 0; i < supports.length; i++) addGrowth(shift, arms[i], supports[i], curve)
    if (twistCm) addTwist(shift, twistCm, curve)
    const step = solveSix(curve, slope), gain = sumOf(step, slope)
    if (gain < BALANCE.stopsAt) break
    let low = 0, high = 1, end = gainAt(1, step)
    for (; end > BALANCE.nearPeak * gain && high < BALANCE.longestStep; end = gainAt(high, step)) { low = high; high *= 2 }
    for (let half = 0; Math.abs(end) > BALANCE.nearPeak * gain && half < BALANCE.halvings; half++) {
      const middle = (low + high) / 2
      end = gainAt(middle, step)
      if (end > 0) low = middle
      else high = middle
    }
    shift.set(tried)
  }

  const tips: Vec3 = [GIVE[3] * shift[3], GIVE[4] * shift[4], GIVE[5] * shift[5]]
  const forces = supports.map((support, i): Vec3 => { answer(shift, arms[i], support, force); return [force[0], force[1], force[2]] })
  return { forces, strains: forces.map((carried, i) => Math.hypot(...carried) / supports[i].most), tips, missCm: Math.hypot(...tips) }
}

/** How far the supports may fall short on each of the six, per unit of shift */
const GIVE = [BALANCE.unheld, BALANCE.unheld, BALANCE.unheld, BALANCE.offBalance, BALANCE.offBalance, BALANCE.offBalance].map(cost => 1 / cost)

/** The part of a pull along a cone's line and square to it, left by the last answer */
let along = 0, across = 0, asideX = 0, asideY = 0, asideZ = 0

/** The force nearest to what a shift of the body asks of a support that its cone can give */
function answer(shift: Float64Array, [x, y, z]: Vec3, { axis, effort, sin, cos }: Support, out: Float64Array): number {
  const px = (shift[0] + shift[4] * z - shift[5] * y) / effort, py = (shift[1] + shift[5] * x - shift[3] * z) / effort, pz = (shift[2] + shift[3] * y - shift[4] * x) / effort
  along = px * axis[0] + py * axis[1] + pz * axis[2]
  asideX = px - along * axis[0]; asideY = py - along * axis[1]; asideZ = pz - along * axis[2]
  across = Math.sqrt(asideX * asideX + asideY * asideY + asideZ * asideZ)
  if (across * cos <= along * sin) { out[0] = px; out[1] = py; out[2] = pz; return INSIDE }
  if (across * sin <= -along * cos) { out[0] = out[1] = out[2] = 0; return NOTHING }
  asideX /= across; asideY /= across; asideZ /= across
  const size = along * cos + across * sin
  out[0] = size * (cos * axis[0] + sin * asideX); out[1] = size * (cos * axis[1] + sin * asideY); out[2] = size * (cos * axis[2] + sin * asideZ)
  return EDGE
}

const pushed = new Float64Array(3), growth = new Float64Array(9), turning = new Float64Array(9)

/** Adds how fast one support's answer grows with the shift. Only the lower half is filled: the rest mirrors it. */
function addGrowth(shift: Float64Array, arm: Vec3, support: Support, curve: Float64Array) {
  const { axis, effort, sin, cos } = support, where = answer(shift, arm, support, pushed), [x, y, z] = arm
  if (where === NOTHING) return
  const aside = [asideX, asideY, asideZ], rolls = where === INSIDE ? 0 : (along * cos + across * sin) * sin / across
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const same = Number(a === b)
    growth[a * 3 + b] = where === INSIDE ? same / effort : ((cos * axis[a] + sin * aside[a]) * (cos * axis[b] + sin * aside[b]) + rolls * (same - axis[a] * axis[b] - aside[a] * aside[b])) / effort
  }
  /* The arm crossed with each column: how fast the tipping grows with a shift */
  for (let b = 0; b < 3; b++) {
    turning[b] = y * growth[6 + b] - z * growth[3 + b]
    turning[3 + b] = z * growth[b] - x * growth[6 + b]
    turning[6 + b] = x * growth[3 + b] - y * growth[b]
  }
  for (let a = 0; a < 3; a++) {
    const row = (a + 3) * SIZE, tx = turning[a * 3], ty = turning[a * 3 + 1], tz = turning[a * 3 + 2]
    for (let b = 0; b < 3; b++) { curve[a * SIZE + b] += growth[a * 3 + b]; curve[row + b] += turning[a * 3 + b] }
    curve[row + 3] += y * tz - z * ty; curve[row + 4] += z * tx - x * tz; curve[row + 5] += x * ty - y * tx
  }
}

/** The twist that hands and feet put up against a turn of the body, as a share of that turn: up to the most they can */
function twistShare(shift: Float64Array, most: number): number {
  const { effort } = BALANCE.twist, size = Math.hypot(shift[3], shift[4], shift[5])
  return size / effort <= most ? 1 / effort : most / size
}

function addTwist(shift: Float64Array, most: number, curve: Float64Array) {
  const share = twistShare(shift, most), size = Math.hypot(shift[3], shift[4], shift[5]), isFree = share === 1 / BALANCE.twist.effort
  for (let a = 3; a < SIZE; a++) for (let b = 3; b < SIZE; b++) curve[a * SIZE + b] += share * (Number(a === b) - (isFree ? 0 : shift[a] * shift[b] / size ** 2))
}

const sumOf = (a: Float64Array, b: Float64Array) => { let sum = 0; for (let i = 0; i < SIZE; i++) sum += a[i] * b[i]; return sum }

/** Solves for a symmetric positive matrix by Cholesky, in place */
function solveSix(matrix: Float64Array, right: Float64Array): Float64Array {
  const x = Float64Array.from(right)
  for (let i = 0; i < SIZE; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = matrix[i * SIZE + j]
      for (let k = 0; k < j; k++) sum -= matrix[i * SIZE + k] * matrix[j * SIZE + k]
      matrix[i * SIZE + j] = i === j ? Math.sqrt(Math.max(sum, 1e-12)) : sum / matrix[j * SIZE + j]
    }
    for (let k = 0; k < i; k++) x[i] -= matrix[i * SIZE + k] * x[k]
    x[i] /= matrix[i * SIZE + i]
  }
  for (let i = SIZE - 1; i >= 0; i--) {
    for (let k = i + 1; k < SIZE; k++) x[i] -= matrix[k * SIZE + i] * x[k]
    x[i] /= matrix[i * SIZE + i]
  }
  return x
}
