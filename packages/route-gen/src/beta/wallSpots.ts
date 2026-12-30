import { BETA, HOLD_FOOTPRINT_CM } from '../config/beta'
import { REFERENCE_SIZE_CM } from '../config/grading'
import { SEGMENTS as S } from '../config/skeleton'
import { acrossAt, cross, distance, radians, sub } from '../geometry'
import type { Climber, GenPanel, GenWall, Vec3 } from '../types'
import { intoView, outOfView } from './facing'
import { isOnWall, isWallSpot, type FootContact, type Pose, type WallSpot } from './types'

/** The cells from the nearest one out to its neighbours */
const NEAR = [-1, 0, 1].flatMap(col => [-1, 0, 1].map(row => [col, row] as const))

/**
 * Where a foot may press on the wall itself, nearest first: under its hip at a comfortable knee bend, on a grid, on the
 * panel in front there, clear of its edges and of every hold (ADR-029, amended 2026-12-29). Panels that face another way
 * each have a grid of their own, and the one the climber faces most squarely comes first (ADR-034).
 */
export function wallSpots({ holds, panels = [] }: GenWall, inProblem: ReadonlySet<string>, climber: Climber) {
  const { gridCm, clearCm, kneeFlexDeg, mostTurnDeg } = BETA.wallSpot
  const bolted = holds.filter(hold => !hold.slotId || inProblem.has(hold.id))
    .map(({ position, type, sizeCm }) => ({ position, reach: HOLD_FOOTPRINT_CM[type] / 2 * sizeCm / REFERENCE_SIZE_CM + clearCm }))
  const turns = panels.map(panel => panel.panelTurnDeg ?? 0).filter((turn, i, all) => all.findIndex(other => sameWay(other, turn)) === i)
  const grids = turns.map(turnDeg => ({ turnDeg, surfaces: panels.flatMap(panel => surfaceOf(panel, turnDeg)) }))
  const made = new Map<string, WallSpot | null>()

  const make = ({ turnDeg, surfaces }: (typeof grids)[number], id: string, x: number, y: number): WallSpot | null => {
    const inFront = surfaces.filter(surface => surface.insideBy(x, y) >= 0).sort((a, b) => b.depthAt(x, y) - a.depthAt(x, y))[0]
    if (!inFront || !inFront.isSquare || !inFront.holdsFeet || inFront.insideBy(x, y) < clearCm) return null
    const position = outOfView([x, y, inFront.depthAt(x, y)], turnDeg)
    if (bolted.some(hold => distance(hold.position, position) < hold.reach)) return null
    return { kind: 'wall', id, position, panelAngleDeg: inFront.panelAngleDeg, ...(turnDeg ? { panelTurnDeg: turnDeg } : {}) }
  }
  const spotAt = (grid: (typeof grids)[number], col: number, row: number) => {
    const id = grid.turnDeg ? `wall:${Math.round(grid.turnDeg)}:${col}:${row}` : `wall:${col}:${row}`
    if (!made.has(id)) made.set(id, make(grid, id, col * gridCm, row * gridCm))
    return made.get(id)!
  }

  const h = climber.heightCm
  const leg = Math.sqrt(S.thigh ** 2 + S.shank ** 2 + 2 * S.thigh * S.shank * Math.cos(radians(kneeFlexDeg)))
  const below = h * (Math.sqrt(leg ** 2 - BETA.bodyDepth[0] ** 2) + S.footHeight)

  return (foot: 'LF' | 'RF', { pelvis, turnDeg: facing }: Pick<Pose, 'pelvis' | 'turnDeg'>, other: FootContact): WallSpot[] => {
    /* Never where the other foot is, and never across it */
    const side = foot === 'LF' ? -1 : 1
    const under = outOfView(add(intoView(pelvis, facing), side * h * S.hipJointWidth / 2, -below), facing)
    const offOf = (grid: (typeof grids)[number]) => Math.abs(grid.turnDeg - facing)
    return grids.filter(grid => offOf(grid) <= mostTurnDeg).sort((a, b) => offOf(a) - offOf(b)).flatMap((grid) => {
      const x = acrossAt(under, grid.turnDeg), y = under[1], col = Math.round(x / gridCm), row = Math.round(y / gridCm)
      const farFrom = (c: number, r: number) => Math.hypot(c * gridCm - x, r * gridCm - y)
      const cells = NEAR.map(([dc, dr]) => [col + dc, row + dr] as const).sort((a, b) => farFrom(...a) - farFrom(...b))
      return cells.flatMap(([c, r]) => {
        const spot = spotAt(grid, c, r)
        return spot && !(isOnWall(other) && (acrossAt(spot.position, facing) - acrossAt(other.position, facing)) * side < 0) && !(isWallSpot(other) && other.id === spot.id) ? [spot] : []
      })
    })
  }
}

const add = ([x, y, z]: Vec3, dx: number, dy: number): Vec3 => [x + dx, y + dy, z]
const sameWay = (a: number, b: number) => Math.abs(a - b) <= BETA.facing.sameTurnDeg

/** A panel as seen by a climber facing `turnDeg`: how far inside its edges a point is, and how far out from the back it sits there */
function surfaceOf({ outline: corners, panelAngleDeg, panelTurnDeg = 0 }: GenPanel, turnDeg: number) {
  const outline = corners.map(at => intoView(at, turnDeg))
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
    isSquare: sameWay(panelTurnDeg, turnDeg),
    holdsFeet: panelAngleDeg <= BETA.wallSpot.steepestDeg,
    insideBy: (x: number, y: number) => Math.min(...edges.map(({ ax, ay, dx, dy }) => dx * (y - ay) - dy * (x - ax))),
    depthAt: (x: number, y: number) => oz - (nx * (x - ox) + ny * (y - oy)) / nz,
  }]
}
