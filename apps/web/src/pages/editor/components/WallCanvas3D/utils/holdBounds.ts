import type { Point2 } from '@crimp-studio/wall-geometry'
import { edgeOf, outlineCentroid } from '@crimp-studio/wall-geometry'
import type { CollisionBox } from '@/stores/wallStore'
import { BOLT_PITCH_M, nearestBolt } from './placementGlow'

/** Below this a distance is rounding, not geometry */
const EPSILON = 1e-9

/**
 * Clamps a hold's centre so its measured extents stay on its face. Clamping
 * the centre alone lets big holds (volumes) hang past the edge.
 *
 * The face is shrunk inward by the hold's reach in each edge's direction, and
 * the centre is pulled to the nearest point of what remains. A rectangle gives
 * exactly the old per-axis clamp; a triangle gives a triangle, so a hold beside
 * a slanted edge stays on plywood. A hold wider than the face gets centred on it
 * rather than an inverted clamp range, as before.
 */
export function clampHoldToFace(
  u: number,
  v: number,
  box: CollisionBox | undefined,
  outline: Point2[],
): { u: number; v: number } {
  const halfW = box?.halfW ?? 0
  const halfH = box?.halfH ?? 0
  return clampInto(u, v, outline, (inward) => halfW * Math.abs(inward[0]) + halfH * Math.abs(inward[1]))
}

/** The same clamp for a disc, which reaches its radius across every edge: a hold's ring on a volume facet */
export function clampDiscToOutline(u: number, v: number, radius: number, outline: Point2[]): { u: number; v: number } {
  return clampInto(u, v, outline, () => radius)
}

function clampInto(
  u: number,
  v: number,
  outline: Point2[],
  reachAcross: (inward: Point2) => number,
): { u: number; v: number } {
  let room: Point2[] = outline
  for (let i = 0; i < outline.length; i++) {
    const [a, b] = edgeOf(outline, i)
    const inward = inwardNormal(a, b)
    /* The hold's reach across this edge, capped at half the face's width across
       it: a hold too big for the face is centred, not pushed out the other side */
    const reach = Math.min(reachAcross(inward), widthAcross(outline, a, inward) / 2)
    room = clipInside(room, a, inward, reach)
  }

  const [cu, cv] = closestPointIn(room, [u, v], outline)
  return { u: cu, v: cv }
}

function inwardNormal(a: Point2, b: Point2): Point2 {
  const du = b[0] - a[0]
  const dv = b[1] - a[1]
  const length = Math.hypot(du, dv)
  return [-dv / length, du / length]
}

/** How far the outline reaches inward from an edge */
function widthAcross(outline: Point2[], a: Point2, inward: Point2): number {
  return Math.max(...outline.map((p) => (p[0] - a[0]) * inward[0] + (p[1] - a[1]) * inward[1]))
}

/** The part of a polygon at least `offset` inside the line through `a` with the given inward normal */
function clipInside(polygon: Point2[], a: Point2, inward: Point2, offset: number): Point2[] {
  const depth = (p: Point2) => (p[0] - a[0]) * inward[0] + (p[1] - a[1]) * inward[1] - offset
  const kept: Point2[] = []

  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i]
    const q = polygon[(i + 1) % polygon.length]
    const dp = depth(p)
    const dq = depth(q)

    if (dp >= -EPSILON) push(kept, p)
    if ((dp > EPSILON && dq < -EPSILON) || (dp < -EPSILON && dq > EPSILON)) {
      const t = dp / (dp - dq)
      push(kept, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }

  return kept
}

function push(points: Point2[], point: Point2): void {
  const last = points[points.length - 1]
  if (last && Math.abs(last[0] - point[0]) < EPSILON && Math.abs(last[1] - point[1]) < EPSILON) return
  const first = points[0]
  if (
    points.length > 1 &&
    Math.abs(first[0] - point[0]) < EPSILON &&
    Math.abs(first[1] - point[1]) < EPSILON
  ) {
    return
  }
  points.push(point)
}

/**
 * The nearest point of `room` to `point`. Room can have collapsed to a segment
 * or a point when the hold is as wide as the face, or to nothing when the face
 * is an odd shape the hold cannot fit at all, in which case the face's centre
 * is the honest answer.
 */
function closestPointIn(room: Point2[], point: Point2, outline: Point2[]): Point2 {
  if (room.length === 0) return outlineCentroid(outline)
  if (room.length === 1) return room[0]
  if (room.length === 2) return closestOnSegment(room[0], room[1], point)

  const inside = room.every((_, i) => {
    const [a, b] = edgeOf(room, i)
    return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) >= -EPSILON
  })
  if (inside) return point

  let best: Point2 = room[0]
  let bestDistance = Infinity
  for (let i = 0; i < room.length; i++) {
    const [a, b] = edgeOf(room, i)
    const candidate = closestOnSegment(a, b, point)
    const distance = Math.hypot(candidate[0] - point[0], candidate[1] - point[1])
    if (distance < bestDistance) {
      bestDistance = distance
      best = candidate
    }
  }
  return best
}

function closestOnSegment(a: Point2, b: Point2, point: Point2): Point2 {
  const du = b[0] - a[0]
  const dv = b[1] - a[1]
  const lengthSq = du * du + dv * dv
  if (lengthSq < EPSILON) return a

  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * du + (point[1] - a[1]) * dv) / lengthSq))
  return [a[0] + du * t, a[1] + dv * t]
}

const PITCH_CM = BOLT_PITCH_M * 100
const NEIGHBOURS = [-1, 0, 1]

/**
 * Where a hold bolts on: the T-nut nearest the spot asked for whose hold stays
 * whole on the face, or the clamped spot itself where no nut nearby does
 * (a hold wider than the face, a sliver). Holds land on the grid the wall is
 * drilled to, so the same click always lands the same hold (ADR-025).
 */
export function clampHoldToBolt(
  u: number,
  v: number,
  box: CollisionBox | undefined,
  outline: Point2[],
): { u: number; v: number } {
  const clamped = clampHoldToFace(u, v, box, outline)
  const nearest = nearestBolt(clamped.u / 100, clamped.v / 100)
  const nuts = NEIGHBOURS.flatMap((du) => NEIGHBOURS.map((dv) => ({
    u: nearest.x * 100 + du * PITCH_CM,
    v: nearest.y * 100 + dv * PITCH_CM,
  })))
  const byDistance = nuts.sort((a, b) =>
    Math.hypot(a.u - clamped.u, a.v - clamped.v) - Math.hypot(b.u - clamped.u, b.v - clamped.v))
  return byDistance.find((nut) => staysWhole(nut, box, outline)) ?? clamped
}

function staysWhole(spot: { u: number; v: number }, box: CollisionBox | undefined, outline: Point2[]): boolean {
  const kept = clampHoldToFace(spot.u, spot.v, box, outline)
  return Math.abs(kept.u - spot.u) < 1e-6 && Math.abs(kept.v - spot.v) < 1e-6
}

/** From `start` toward `end`, the furthest whole number of T-nuts that does not pass `end` */
export function wholeNutsToward(start: number, end: number): number {
  return start + Math.trunc((end - start) / PITCH_CM + 1e-9) * PITCH_CM
}
