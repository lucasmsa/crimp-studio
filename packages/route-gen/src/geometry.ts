import type { Vec3 } from './types'

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export const add = (a: Vec3, b: Vec3, scale = 1): Vec3 => [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale]
export const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1)
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const combine = (a: Vec3, p: number, b: Vec3, q: number): Vec3 => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, sub(b, a), t)
export function unit(a: Vec3): Vec3 {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const radians = (degrees: number) => degrees * Math.PI / 180
/** Smooth start and stop between 0 and 1 */
export const ease = (t: number) => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s) }
/** Turned about the vertical by an angle in radians, positive to the right as the wall is seen from the front */
export function turnedRight(a: Vec3, angle: number): Vec3 {
  if (angle === 0) return a
  const c = Math.cos(angle), s = Math.sin(angle)
  return [a[0] * c + a[2] * s, a[1], a[2] * c - a[0] * s]
}
/** How far to the right a place is for a climber facing a wall turned by this many degrees */
export const acrossAt = ([x, , z]: Vec3, turnDeg: number): number => turnDeg === 0 ? x : x * Math.cos(radians(turnDeg)) - z * Math.sin(radians(turnDeg))
