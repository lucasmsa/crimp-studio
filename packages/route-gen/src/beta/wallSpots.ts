import { BETA, HOLD_FOOTPRINT_CM } from '../config/beta'
import { REFERENCE_SIZE_CM } from '../config/grading'
import { SEGMENTS as S } from '../config/skeleton'
import { cross, distance, radians, sub } from '../geometry'
import type { Climber, GenPanel, GenWall, Vec3 } from '../types'
import { isOnWall, isWallSpot, type FootContact, type WallSpot } from './types'

/** The cells from the nearest one out to its neighbours */
const NEAR = [-1, 0, 1].flatMap(col => [-1, 0, 1].map(row => [col, row] as const))

/**
 * Where a foot may press on the wall itself, nearest first: under its hip at a comfortable knee bend, on a grid, on the
 * panel in front there, clear of its edges and of every hold (ADR-029, amended 2026-12-29).
 */
export function wallSpots({ holds, panels = [] }: GenWall, inProblem: ReadonlySet<string>, climber: Climber) {
  const { gridCm, clearCm, kneeFlexDeg } = BETA.wallSpot
  const bolted = holds.filter(hold => !hold.slotId || inProblem.has(hold.id))
    .map(({ position, type, sizeCm }) => ({ position, reach: HOLD_FOOTPRINT_CM[type] / 2 * sizeCm / REFERENCE_SIZE_CM + clearCm }))
  const surfaces = panels.flatMap(surfaceOf)
  const made = new Map<string, WallSpot | null>()

  const make = (id: string, x: number, y: number): WallSpot | null => {
    const inFront = surfaces.filter(surface => surface.insideBy(x, y) >= 0).sort((a, b) => b.depthAt(x, y) - a.depthAt(x, y))[0]
    if (!inFront || !inFront.holdsFeet || inFront.insideBy(x, y) < clearCm) return null
    const position: Vec3 = [x, y, inFront.depthAt(x, y)]
    if (bolted.some(hold => distance(hold.position, position) < hold.reach)) return null
    return { kind: 'wall', id, position, panelAngleDeg: inFront.panelAngleDeg }
  }
  const spotAt = (col: number, row: number) => {
    const id = `wall:${col}:${row}`
    if (!made.has(id)) made.set(id, make(id, col * gridCm, row * gridCm))
    return made.get(id)!
  }

  const h = climber.heightCm
  const leg = Math.sqrt(S.thigh ** 2 + S.shank ** 2 + 2 * S.thigh * S.shank * Math.cos(radians(kneeFlexDeg)))
  const below = h * (Math.sqrt(leg ** 2 - BETA.bodyDepth[0] ** 2) + S.footHeight)

  return (foot: 'LF' | 'RF', pelvis: Vec3, other: FootContact): WallSpot[] => {
    const x = pelvis[0] + (foot === 'LF' ? -1 : 1) * h * S.hipJointWidth / 2, y = pelvis[1] - below
    const col = Math.round(x / gridCm), row = Math.round(y / gridCm)
    const farFrom = (c: number, r: number) => Math.hypot(c * gridCm - x, r * gridCm - y)
    const cells = NEAR.map(([dc, dr]) => [col + dc, row + dr] as const).sort((a, b) => farFrom(...a) - farFrom(...b))
    /* Never where the other foot is, and never across it */
    const side = foot === 'LF' ? -1 : 1
    return cells.flatMap(([c, r]) => {
      const spot = spotAt(c, r)
      return spot && !(isOnWall(other) && (spot.position[0] - other.position[0]) * side < 0) && !(isWallSpot(other) && other.id === spot.id) ? [spot] : []
    })
  }
}

/** A panel as seen from the front: how far inside its edges a point is, and how far out from the back it sits there */
function surfaceOf({ outline, panelAngleDeg }: GenPanel) {
  const [nx, ny, nz] = outline.reduce<Vec3>((sum, at, i) => {
    const part = cross(sub(at, outline[0]), sub(outline[(i + 1) % outline.length], outline[0]))
    return [sum[0] + part[0], sum[1] + part[1], sum[2] + part[2]]
  }, [0, 0, 0])
  const size = Math.hypot(nx, ny, nz)
  if (!size || Math.abs(nz) / size < BETA.planeCosMin) return []
  const winding = Math.sign(nz), [ox, oy, oz] = outline[0]
  const edges = outline.flatMap(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, by - ay)
    return length ? [{ ax, ay, dx: winding * (bx - ax) / length, dy: winding * (by - ay) / length }] : []
  })
  return [{
    panelAngleDeg,
    holdsFeet: panelAngleDeg <= BETA.wallSpot.steepestDeg && Math.atan2(Math.abs(nx), Math.abs(nz)) <= radians(BETA.wallSpot.mostTurnDeg),
    insideBy: (x: number, y: number) => Math.min(...edges.map(({ ax, ay, dx, dy }) => dx * (y - ay) - dy * (x - ax))),
    depthAt: (x: number, y: number) => oz - (nx * (x - ox) + ny * (y - oy)) / nz,
  }]
}
