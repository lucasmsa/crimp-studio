import { clamp } from '../geometry'
import type { Vec3 } from '../types'
import type { HoldShape } from './holdShape'

/** How far a point is from the surface of a hold and the wall behind it, in cm: negative inside */
export interface DistanceField {
  at: (x: number, y: number, z: number) => number
  /** Straight out of the nearest surface */
  normal: (point: Vec3) => Vec3
  low: Vec3
  high: Vec3
}

const FINEST_CM = .4, MOST_CELLS = 200_000, MARGIN_CM = 2.4

/**
 * Measured on a grid of points round the hold: exactly beside the surface, then
 * passed on from neighbour to neighbour. Thousands of fingertips are tried per
 * grab, and reading a grid is far cheaper than searching the triangles each time.
 */
export function distanceField({ corners, triangles }: HoldShape): DistanceField {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < corners.length; i++) {
    low[i % 3] = Math.min(low[i % 3], corners[i])
    high[i % 3] = Math.max(high[i % 3], corners[i])
  }
  const span = [0, 1, 2].map(k => high[k] - low[k] + 2 * MARGIN_CM)
  const cell = Math.max(FINEST_CM, Math.cbrt(span[0] * span[1] * span[2] / MOST_CELLS))
  const [nx, ny, nz] = span.map(length => Math.ceil(length / cell) + 1), row = nx, layer = nx * ny, count = layer * nz
  const [ox, oy, oz] = low.map(value => value - MARGIN_CM)

  const nearest = new Float32Array(count * 3).fill(NaN), distances = new Float32Array(count).fill(Infinity)
  measureBeside()
  passOn()
  const inside = insideOf()
  for (let i = 0; i < count; i++) distances[i] = Math.sqrt(distances[i]) * (inside[i] ? -1 : 1)

  function at(x: number, y: number, z: number): number {
    const gx = (x - ox) / cell, gy = (y - oy) / cell, gz = (z - oz) / cell
    const cx = clamp(gx, 0, nx - 1.001), cy = clamp(gy, 0, ny - 1.001), cz = clamp(gz, 0, nz - 1.001)
    const i = Math.floor(cx), j = Math.floor(cy), k = Math.floor(cz), u = cx - i, v = cy - j, w = cz - k, c = i + j * row + k * layer
    const near = (1 - w) * ((1 - v) * ((1 - u) * distances[c] + u * distances[c + 1]) + v * ((1 - u) * distances[c + row] + u * distances[c + row + 1]))
      + w * ((1 - v) * ((1 - u) * distances[c + layer] + u * distances[c + layer + 1]) + v * ((1 - u) * distances[c + layer + row] + u * distances[c + layer + row + 1]))
    const beyond = Math.hypot(gx - cx, gy - cy, gz - cz) * cell
    return Math.min(near + beyond, z)
  }

  function normal([x, y, z]: Vec3): Vec3 {
    const e = cell, a = at(x + e, y, z) - at(x - e, y, z), b = at(x, y + e, z) - at(x, y - e, z), c = at(x, y, z + e) - at(x, y, z - e), length = Math.hypot(a, b, c) || 1
    return [a / length, b / length, c / length]
  }

  return { at, normal, low: [low[0], low[1], low[2]], high: [high[0], high[1], high[2]] }

  /** The exact distance from each triangle to the grid points right beside it */
  function measureBeside() {
    const near = new Float64Array(3)
    for (let t = 0; t < triangles.length; t += 3) {
      const a = triangles[t] * 3, b = triangles[t + 1] * 3, c = triangles[t + 2] * 3
      const first = (k: number, origin: number) => Math.max(0, Math.floor((Math.min(corners[a + k], corners[b + k], corners[c + k]) - origin) / cell - 1))
      const last = (k: number, origin: number, most: number) => Math.min(most - 1, Math.ceil((Math.max(corners[a + k], corners[b + k], corners[c + k]) - origin) / cell + 1))
      const x1 = last(0, ox, nx), y1 = last(1, oy, ny), z1 = last(2, oz, nz)
      for (let k = first(2, oz); k <= z1; k++) for (let j = first(1, oy); j <= y1; j++) for (let i = first(0, ox); i <= x1; i++) {
        const x = ox + i * cell, y = oy + j * cell, z = oz + k * cell, at = i + j * row + k * layer
        nearestOnTriangle(corners, a, b, c, x, y, z, near)
        offer(at, x, y, z, near[0], near[1], near[2])
      }
    }
  }

  function offer(at: number, x: number, y: number, z: number, px: number, py: number, pz: number) {
    const far = (x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2
    if (far >= distances[at]) return
    distances[at] = far
    nearest[at * 3] = px; nearest[at * 3 + 1] = py; nearest[at * 3 + 2] = pz
  }

  /** Every other grid point takes the nearest surface point one of its neighbours knows, swept there and back twice */
  function passOn() {
    const steps: [number, number, number][] = []
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (i + j * 3 + k * 9 < 0) steps.push([i, j, k])
    for (const way of [1, -1, 1, -1]) for (let n = 0; n < count; n++) {
      const at = way > 0 ? n : count - 1 - n, k = Math.floor(at / layer), j = Math.floor((at - k * layer) / row), i = at - k * layer - j * row
      const x = ox + i * cell, y = oy + j * cell, z = oz + k * cell
      for (const [di, dj, dk] of steps) {
        const p = i + di * way, q = j + dj * way, r = k + dk * way
        if (p < 0 || q < 0 || r < 0 || p >= nx || q >= ny || r >= nz) continue
        const from = p + q * row + r * layer
        if (distances[from] < Infinity) offer(at, x, y, z, nearest[from * 3], nearest[from * 3 + 1], nearest[from * 3 + 2])
      }
    }
  }

  /** A point is inside when lines through it cross the surface an odd number of times. Two of three directions must agree, so a small hole in a mesh does no harm. */
  function insideOf(): Uint8Array {
    const votes = new Uint8Array(count), size = [nx, ny, nz], origin = [ox, oy, oz], stride = [1, row, layer]
    for (const along of [0, 1, 2]) {
      const p = (along + 1) % 3, q = (along + 2) % 3, crossings: number[][] = Array.from({ length: size[p] * size[q] }, () => [])
      /* Lines run a hair beside the grid, so none passes exactly through a corner */
      const offP = origin[p] + cell * 1.7e-4, offQ = origin[q] + cell * 2.9e-4
      for (let t = 0; t < triangles.length; t += 3) {
        const [a, b, c] = [triangles[t] * 3, triangles[t + 1] * 3, triangles[t + 2] * 3]
        const ap = corners[a + p], aq = corners[a + q], bp = corners[b + p], bq = corners[b + q], cp = corners[c + p], cq = corners[c + q]
        const area = (bq - cq) * (ap - cp) + (cp - bp) * (aq - cq)
        if (area === 0) continue
        for (let i = Math.max(0, Math.ceil((Math.min(ap, bp, cp) - offP) / cell)); i < size[p] && offP + i * cell <= Math.max(ap, bp, cp); i++)
          for (let j = Math.max(0, Math.ceil((Math.min(aq, bq, cq) - offQ) / cell)); j < size[q] && offQ + j * cell <= Math.max(aq, bq, cq); j++) {
            const x = offP + i * cell - cp, y = offQ + j * cell - cq, u = ((bq - cq) * x + (cp - bp) * y) / area, v = ((cq - aq) * x + (ap - cp) * y) / area
            if (u >= 0 && v >= 0 && u + v <= 1) crossings[i + j * size[p]].push(u * corners[a + along] + v * corners[b + along] + (1 - u - v) * corners[c + along])
          }
      }
      crossings.forEach((found, line) => {
        if (!found.length) return
        found.sort((a, b) => a - b)
        const base = (line % size[p]) * stride[p] + Math.floor(line / size[p]) * stride[q]
        let passed = 0
        for (let i = 0; i < size[along]; i++) {
          while (passed < found.length && found[passed] <= origin[along] + i * cell) passed++
          if (passed % 2) votes[base + i * stride[along]]++
        }
      })
    }
    return votes.map(vote => vote >= 2 ? 1 : 0)
  }
}

/** Ericson, Real-Time Collision Detection, 5.1.5 */
function nearestOnTriangle(p: Float32Array, a: number, b: number, c: number, x: number, y: number, z: number, out: Float64Array) {
  const ax = p[a], ay = p[a + 1], az = p[a + 2], abx = p[b] - ax, aby = p[b + 1] - ay, abz = p[b + 2] - az, acx = p[c] - ax, acy = p[c + 1] - ay, acz = p[c + 2] - az
  const put = (v: number, w: number) => { out[0] = ax + abx * v + acx * w; out[1] = ay + aby * v + acy * w; out[2] = az + abz * v + acz * w }
  const apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return put(0, 0)
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return put(1, 0)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return put(d1 / (d1 - d3), 0)
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return put(0, 1)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return put(0, d2 / (d2 - d6))
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return put(1 - w, w) }
  const all = va + vb + vc
  put(vb / all, vc / all)
}
