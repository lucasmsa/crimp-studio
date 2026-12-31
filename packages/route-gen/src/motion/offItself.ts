import { MOTION } from '../config/motion'
import type { Limb } from '../beta/types'
import { add, clamp, dot, mix, sub, unit } from '../geometry'
import type { Vec3 } from '../types'
import type { Trunk } from './posture'

export type Bones = Record<'root' | 'joint' | 'end', Vec3>
/** A part of the body as a rounded rod */
export interface Rod { from: Vec3; to: Vec3; radius: number }

const { radius: R, inHip, inShoulder, trunkEnds } = MOTION.thickness

/** The ends that sit inside the next part are left out: a thigh in the hips, an arm in the shoulder */
export const legOf = ({ root, joint, end }: Bones): Rod[] => [{ from: mix(root, joint, inHip), to: joint, radius: R.thigh }, { from: joint, to: end, radius: R.shin }]
export const armOf = ({ root, joint, end }: Bones): Rod[] => [{ from: mix(root, joint, inShoulder), to: joint, radius: R.upperArm }, { from: joint, to: end, radius: R.forearm }]

/** How far each two parts that could meet are into each other, in cm, negative when apart. A limb that is not given is left out. */
export function overlapsOf(limbs: Record<Limb, Bones | null>, { pelvis, chest, roots }: Trunk, put: (cm: number) => void) {
  const lf = limbs.LF && legOf(limbs.LF), rf = limbs.RF && legOf(limbs.RF), lh = limbs.LH && armOf(limbs.LH), rh = limbs.RH && armOf(limbs.RH)
  const every = (a: Rod[] | null, b: Rod[] | null) => { if (a && b) for (const p of a) for (const q of b) put(overlap(p, q)) }
  every(lf, rf)
  every(lh, rh)
  for (const arm of [lh, rh]) for (const leg of [lf, rf]) every(arm, leg)
  const trunk = [{ from: add(pelvis.at, pelvis.up, trunkEnds), to: add(mix(roots.LH, roots.RH, .5), chest.up, -trunkEnds), radius: R.trunk }]
  every(trunk, lf)
  every(trunk, rf)
  every(trunk, lh && [lh[1]])
  every(trunk, rh && [rh[1]])
}

const overlap = (a: Rod, b: Rod) => a.radius + b.radius - gapBetween(a, b).cm

/** The way out for the first rod from the second, as deep as they overlap, and how far along the first they touch; null when apart */
export function wayOut(a: Rod, b: Rod, roomCm: number): { push: Vec3; along: number } | null {
  const { cm, away, along } = gapBetween(a, b), deep = a.radius + b.radius + roomCm - cm
  return deep > 0 ? { push: add([0, 0, 0], unit(away), deep), along } : null
}

/** Between the nearest points of two segments: how far, from the second to the first, and where along the first (Ericson, Real-Time Collision Detection, 5.1.9; not checked against the book) */
function gapBetween(a: Rod, b: Rod): { cm: number; away: Vec3; along: number } {
  const u = sub(a.to, a.from), v = sub(b.to, b.from), w = sub(a.from, b.from)
  const uu = Math.max(1e-9, dot(u, u)), vv = Math.max(1e-9, dot(v, v)), uv = dot(u, v), uw = dot(u, w), vw = dot(v, w)
  const square = uu * vv - uv * uv
  let s = square > 1e-9 ? clamp((uv * vw - uw * vv) / square, 0, 1) : 0
  const t = clamp((uv * s + vw) / vv, 0, 1)
  s = clamp((uv * t - uw) / uu, 0, 1)
  const away: Vec3 = [w[0] + u[0] * s - v[0] * t, w[1] + u[1] * s - v[1] * t, w[2] + u[2] * s - v[2] * t]
  return { cm: Math.hypot(...away), away, along: s }
}
