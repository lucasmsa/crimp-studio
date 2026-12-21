import { distance } from './geometry'
import type { GenHold, MoveModel, Vec3 } from './types'

/** The angle the training board stands at; the scorer counts for less below it (ADR-031) */
const TRAINED_ANGLE_DEG = 40

/** cm across the wall and up its face from one hold to another. Across is read along x, so a face turned side-on reads narrow */
function offset(from: Vec3, to: Vec3): [number, number] {
  const rise = to[1] - from[1]
  return [to[0] - from[0], Math.sign(rise) * Math.hypot(rise, to[2] - from[2])]
}

/** Must match features() in tools/calibrate/trainMoves.py */
export function moveFeatures(history: GenHold[], to: GenHold, grade: number): number[] {
  const here = history[history.length - 1]
  const past = [1, 2].flatMap((back) => {
    if (history.length <= back) return [0, 0, 0]
    const [x, y] = offset(history[history.length - back].position, history[history.length - back - 1].position)
    return [1, x / 100, y / 100]
  })
  const [dx, dy] = offset(here.position, to.position)
  return [...past, dx / 100, dy / 100, distance(here.position, to.position) / 100, here.position[1] / 300,
    (Math.min(8, Math.max(4, grade)) - 6) / 2]
}

/** Plain loops: a search runs this about 100,000 times */
export function moveLogit(model: MoveModel, features: number[]): number {
  let values = features
  for (let depth = 0; depth < model.layers.length; depth++) {
    const { weights, bias } = model.layers[depth]
    const next = [...bias]
    for (let i = 0; i < values.length; i++) {
      const value = values[i]
      const row = weights[i]
      if (value !== 0) for (let out = 0; out < next.length; out++) next[out] += value * row[out]
    }
    if (depth < model.layers.length - 1) for (let out = 0; out < next.length; out++) if (next[out] < 0) next[out] = 0
    values = next
  }
  return values[0]
}

/** How much likelier than an even draw the walk should take a hold next, given the line's hands so far, lowest first; remembers each answer */
export function createMoveScorer(model: MoveModel, grade: number): (history: GenHold[], to: GenHold) => number {
  const known = new Map<string, number>()
  return (history, to) => {
    const key = `${history.slice(-3).map((hold) => hold.id).join(' ')} ${to.id}`
    let weight = known.get(key)
    if (weight === undefined) {
      const fade = Math.min(1, Math.max(0, to.panelAngleDeg / TRAINED_ANGLE_DEG))
      weight = Math.exp(moveLogit(model, moveFeatures(history, to, grade)) * fade)
      known.set(key, weight)
    }
    return weight
  }
}
