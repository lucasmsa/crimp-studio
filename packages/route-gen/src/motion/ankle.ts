import { MOTION } from '../config/motion'
import { add, dot, mix, sub, unit } from '../geometry'
import type { Vec3 } from '../types'

/**
 * How well toes agree with where a relaxed foot points, as the cosine between them:
 * out of the shin's front, pointed a little down. A cosine and not an angle, so the
 * solver sees a smooth slope even from a foot turned right round.
 */
export function ankleEase(toes: Vec3, root: Vec3, joint: Vec3, end: Vec3): number {
  const { rest } = MOTION.ankle
  const shin = unit(sub(end, joint)), bent = sub(joint, mix(root, end, .5)), front = unit(add(bent, shin, -dot(bent, shin)))
  return dot(toes, shin) * Math.cos(rest) + dot(toes, front) * Math.sin(rest)
}
