import { distance } from './geometry'
import { LEARNED } from './config/search'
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

export function moveLogit(model: MoveModel, features: number[]): number {
  let values = features
  model.layers.forEach((layer, depth) => {
    const last = depth === model.layers.length - 1
    values = layer.bias.map((bias, out) => {
      const sum = values.reduce((total, value, i) => total + value * layer.weights[i][out], bias)
      return last ? sum : Math.max(0, sum)
    })
  })
  return values[0]
}

export interface MoveScore {
  /** How much likelier than an even draw the walk should take this hold */
  weight: number
  /** 0 for a move people set, more negative the less they would */
  fit: number
}

/** Scores the next hand hold after a line's hands so far, lowest first; remembers each answer */
export function createMoveScorer(model: MoveModel, grade: number): (history: GenHold[], to: GenHold) => MoveScore {
  const known = new Map<string, MoveScore>()
  return (history, to) => {
    const key = `${history.slice(-3).map((hold) => hold.id).join(' ')} ${to.id}`
    let score = known.get(key)
    if (!score) {
      const logit = moveLogit(model, moveFeatures(history, to, grade))
      const fade = Math.min(1, Math.max(0, to.panelAngleDeg / TRAINED_ANGLE_DEG))
      score = {
        weight: Math.exp(logit * fade * (model.pickPower ?? LEARNED.pickPower)),
        fit: -fade * Math.log1p(Math.exp(-logit)),
      }
      known.set(key, score)
    }
    return score
  }
}
