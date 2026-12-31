import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import { add, clamp, mix, unit } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { isHand, linksOf } from './body'
import type { FigureLimb } from './frameAt'
import { armOf, legOf, wayOut, type Bones } from './offItself'
import { bend } from './posture'

/** Of two limbs in the air the later one gives way */
export const GIVES_WAY: Limb[] = ['LF', 'RF', 'LH', 'RH']
const STEP = 1 / 30
const PASSES = 6
/** A push near the knee or elbow moves the foot or hand at most this many times as far */
const LEVERAGE = 3

/**
 * How far a limb in the air moves aside for the others, one offset every STEP
 * seconds. Planned over the whole climb, each from the one before, so it goes round
 * a leg on one side and is back on its line by the time it lands.
 */
export function asideOf(limb: Limb, seconds: number, limbsAt: (seconds: number) => Record<Limb, FigureLimb>, climber: Climber): Vec3[] {
  const count = Math.ceil(seconds / STEP) + 1, most = MOTION.aside.cmPerSecond * STEP
  const isUp: boolean[] = [], asides: Vec3[] = []
  for (let k = 0; k < count; k++) {
    const limbs = limbsAt(Math.min(seconds, k * STEP))
    isUp.push(limbs[limb].state !== 'on')
    asides.push(isUp[k] ? cleared(limb, limbs, shorter(asides[k - 1] ?? [0, 0, 0], most), climber) : [0, 0, 0])
  }
  for (let k = count - 2; k >= 0; k--) { const early = shorter(asides[k + 1], most); if (isUp[k] && Math.hypot(...early) > Math.hypot(...asides[k])) asides[k] = early }

  const room = new Array<number>(count).fill(Infinity)
  for (let k = 0; k < count; k++) room[k] = isUp[k] ? (k ? room[k - 1] + most : Infinity) : 0
  for (let k = count - 2; k >= 0; k--) room[k] = Math.min(room[k], room[k + 1] + most)
  const smooth = asides.map((aside, k) => add(add(add([0, 0, 0], aside, .5), asides[Math.max(0, k - 1)], .25), asides[Math.min(count - 1, k + 1)], .25))
  return smooth.map((aside, k) => atMost(aside, room[k]))
}

export function asideAt(asides: Vec3[], seconds: number): Vec3 {
  if (!asides.length) return [0, 0, 0]
  const at = clamp(seconds / STEP, 0, asides.length - 1), i = Math.floor(at)
  return mix(asides[i], asides[i + 1] ?? asides[i], at - i)
}

const atMost = (a: Vec3, length: number): Vec3 => Math.hypot(...a) > length ? add([0, 0, 0], unit(a), length) : a
const shorter = (a: Vec3, by: number): Vec3 => atMost(a, Math.max(0, Math.hypot(...a) - by))

/** The offset, starting from one that is already there, that brings the limb clear of those it gives way to */
function cleared(limb: Limb, limbs: Record<Limb, FigureLimb>, start: Vec3, climber: Climber): Vec3 {
  const { root, end, bendsTo } = limbs[limb], { upper, lower } = linksOf(limb, climber)
  const rodsOf = (which: Limb, bones: Bones) => isHand(which) ? armOf(bones) : legOf(bones), turn = GIVES_WAY.indexOf(limb)
  const others = GIVES_WAY.filter((other, i) => other !== limb && (limbs[other].state === 'on' || i < turn)).flatMap(other => rodsOf(other, limbs[other]))
  let aside = start
  for (let pass = 0; pass < PASSES; pass++) {
    const at = add(end, aside), rods = rodsOf(limb, { root, joint: bend(root, at, upper, lower, bendsTo), end: at })
    let deepest: Vec3 = [0, 0, 0]
    rods.forEach((rod, i) => { for (const other of others) {
      const out = wayOut(rod, other, MOTION.aside.roomCm)
      if (out && Math.hypot(...out.push) > Math.hypot(...deepest)) deepest = add([0, 0, 0], out.push, Math.min(LEVERAGE, 2 / (i + out.along)))
    } })
    if (Math.hypot(...deepest) < .05) break
    aside = add(aside, deepest, .7)
  }
  return aside
}
