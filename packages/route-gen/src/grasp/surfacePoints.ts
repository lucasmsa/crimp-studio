import type { Vec3 } from '../types'
import type { DistanceField } from './distanceField'

export interface SurfacePoint { at: Vec3; normal: Vec3 }

const STEP_CM = .8

/** The cheapest points on a hold's surface, no two closer than a fingertip, found by walking a grid and stepping onto the surface */
export function surfacePoints(field: DistanceField, most: number, costOf: (point: SurfacePoint) => number): SurfacePoint[] {
  const { low, high } = field, step = Math.max(STEP_CM, Math.cbrt((high[0] - low[0]) * (high[1] - low[1]) * (high[2] - low[2]) / 40_000)), found: (SurfacePoint & { cost: number })[] = []
  for (let x = low[0]; x <= high[0] + step; x += step) for (let y = low[1]; y <= high[1] + step; y += step) for (let z = Math.max(1, low[2]); z <= high[2] + step; z += step) {
    const far = field.at(x, y, z)
    if (Math.abs(far) > step * .6) continue
    const normal = field.normal([x, y, z]), at: Vec3 = [x - normal[0] * far, y - normal[1] * far, z - normal[2] * far]
    if (at[2] < .8) continue
    found.push({ at, normal, cost: costOf({ at, normal }) })
  }
  found.sort((a, b) => a.cost - b.cost)
  const kept: SurfacePoint[] = [], apart = step * 1.3
  for (const point of found) {
    if (kept.length >= most) break
    if (kept.every(({ at }) => Math.hypot(at[0] - point.at[0], at[1] - point.at[1], at[2] - point.at[2]) > apart)) kept.push(point)
  }
  return kept
}
