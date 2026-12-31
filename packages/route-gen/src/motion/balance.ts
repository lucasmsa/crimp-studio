import { BALANCE } from '../config/balance'
import type { Limb } from '../beta/types'
import { add, combine, cross, dot, sub } from '../geometry'
import type { Vec3 } from '../types'
import { isHand, wallOut, wallUp, type Spot } from './body'

/** Something a limb is on: where, the cone of ways it can push back, and how tiring it is per squared share of the body's weight */
export interface Support { point: Vec3; axis: Vec3; spread: number; most: number; effort: number }

export interface Balance {
  /** What each support does to the body, as shares of its weight */
  forces: Vec3[]
  /** Each force over the most its hold takes: past 1 no one could hold it */
  strains: number[]
  /** How far the weight is from where the supports could hold it still */
  missCm: number
}

export function supportOf(limb: Limb, { point, angle, turn, type, hardness, floor }: Spot): Support {
  const up = wallUp(angle, turn), out = wallOut(angle, turn), [easy, hard] = BALANCE.most
  const leaning = ({ leans, spread }: { leans: number; spread: number }) => ({ axis: combine(up, Math.cos(leans), out, -Math.sin(leans)), spread })
  if (isHand(limb)) {
    const most = easy + (hard - easy) * Math.min(1, hardness)
    return { point, ...leaning(BALANCE.hand[type ?? 'jug']), most, effort: 1 / most ** 2 }
  }
  const effort = BALANCE.footEffort
  if (floor) return { point, axis: [0, 1, 0], spread: BALANCE.rub, most: Infinity, effort }
  return type ? { point, ...leaning(BALANCE.foot), most: Infinity, effort } : { point, axis: out, spread: BALANCE.rub, most: Infinity, effort }
}

const SIZE = 6

/**
 * The forces that hold a body still with the least effort of the hands.
 *
 * Every support pushes back only within its cone, and together they must carry the weight without tipping it. Rather than search over
 * twelve numbers of force, this searches over the six of a small shift and turn of the body: each support answers a shift with the force
 * nearest it in its cone, as a spring would, and the right shift is the one whose answers add up to the weight. That is the dual of the
 * least effort problem, so it has one answer, and Newton's method finds it in a few rounds.
 */
export function balanceOf(supports: Support[], weightAt: Vec3): Balance {
  const arms = supports.map(({ point }) => sub(point, weightAt))
  const { unheld, offBalance } = BALANCE, give = [1 / unheld, 1 / unheld, 1 / unheld, 1 / offBalance, 1 / offBalance, 1 / offBalance]
  /* Force left over, then tipping left over. Only the force has something to match: one body's weight, upward */
  const wanted = [0, 1, 0, 0, 0, 0]
  const shift = new Float64Array(SIZE), tried = new Float64Array(SIZE), slope = new Float64Array(SIZE), curve = new Float64Array(SIZE * SIZE)

  const pullAt = (at: Float64Array, i: number): Vec3 =>
    add([0, 0, 0], add([at[0], at[1], at[2]], cross([at[3], at[4], at[5]], arms[i])), 1 / supports[i].effort)
  const leftAt = (at: Float64Array) => {
    for (let a = 0; a < SIZE; a++) slope[a] = wanted[a] - give[a] * at[a]
    supports.forEach((support, i) => { const force = within(pullAt(at, i), support), tips = cross(arms[i], force); for (let a = 0; a < 3; a++) { slope[a] -= force[a]; slope[a + 3] -= tips[a] } })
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
    for (let a = 0; a < SIZE; a++) curve[a * SIZE + a] = give[a]
    supports.forEach((support, i) => addGrowth(support, arms[i], pullAt(shift, i), curve))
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

  const forces = supports.map((support, i) => within(pullAt(shift, i), support))
  return {
    forces,
    strains: forces.map((force, i) => Math.hypot(...force) / supports[i].most),
    missCm: Math.hypot(give[3] * shift[3], give[4] * shift[4], give[5] * shift[5]),
  }
}

/** The force nearest to this one that the support can give */
function within(pull: Vec3, { axis, spread }: Support): Vec3 {
  const { along, aside, across } = partsOf(pull, axis), sin = Math.sin(spread), cos = Math.cos(spread)
  if (across * cos <= along * sin) return pull
  if (across * sin <= -along * cos) return [0, 0, 0]
  return combine(axis, cos * (along * cos + across * sin), aside, sin * (along * cos + across * sin))
}

function partsOf(pull: Vec3, axis: Vec3): { along: number; aside: Vec3; across: number } {
  const along = dot(pull, axis), off = add(pull, axis, -along), across = Math.hypot(...off)
  return { along, aside: across > 0 ? add([0, 0, 0], off, 1 / across) : off, across }
}

const sumOf = (a: Float64Array, b: Float64Array) => a.reduce((sum, value, i) => sum + value * b[i], 0)

/** Adds how fast one support's answer grows with the shift */
function addGrowth({ axis, spread, effort }: Support, arm: Vec3, pull: Vec3, curve: Float64Array) {
  const { along, aside, across } = partsOf(pull, axis), sin = Math.sin(spread), cos = Math.cos(spread)
  if (across * cos > along * sin && across * sin <= -along * cos) return
  const free = across * cos <= along * sin
  const edge = combine(axis, cos, aside, sin), rolls = free ? 0 : (along * cos + across * sin) * sin / across
  /* The columns: how the answer changes as the pull does along each axis, seen as a force and as a tipping */
  const growth = (way: Vec3): Vec3 => {
    if (free) return way
    const square = add(add(way, axis, -dot(way, axis)), aside, -dot(way, aside))
    return add(add([0, 0, 0], edge, dot(edge, way)), square, rolls)
  }
  for (let b = 0; b < SIZE; b++) {
    const unitWay: Vec3 = [Number(b % 3 === 0), Number(b % 3 === 1), Number(b % 3 === 2)]
    const force = growth(b < 3 ? unitWay : cross(unitWay, arm)), tips = cross(arm, force)
    for (let a = 0; a < 3; a++) { curve[a * SIZE + b] += force[a] / effort; curve[(a + 3) * SIZE + b] += tips[a] / effort }
  }
}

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
