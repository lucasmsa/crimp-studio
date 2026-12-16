import { searchLines, type Line } from '../generate'
import type { Climber, GenerateRequest, GenHold, GenSlot, GenWall, HoldType } from '../types'

export const CLIMBER: Climber = { heightCm: 175, apeIndexCm: 0 }

interface GridOptions {
  cols?: number
  rows?: number
  spacingCm?: number
  firstRowCm?: number
  angleDeg?: number
  /** Picks a type per hold, so a grid can mix them */
  typeAt?: (col: number, row: number) => HoldType
  sizeCm?: number
}

/** A wall of holds on a regular grid, the way a board is laid out */
export function gridWall({
  cols = 8,
  rows = 9,
  spacingCm = 45,
  firstRowCm = 30,
  angleDeg = 0,
  typeAt = (col, row) => (['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const)[(col * 3 + row) % 5],
  sizeCm = 10,
}: GridOptions = {}): GenWall {
  const holds: GenHold[] = []
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      /* Odd rows shift half a step, so moves are not all straight up */
      const x = 40 + col * spacingCm + (row % 2) * (spacingCm / 2)
      holds.push({
        id: `h${row}-${col}`,
        type: typeAt(col, row),
        sizeCm,
        position: [x, firstRowCm + row * spacingCm, 0],
        panelAngleDeg: angleDeg,
      })
    }
  }
  return { holds }
}

/** Free T-nuts on a 4 m by 5 m board, two nuts (30.5 cm) apart, as the page offers them */
export function slotGrid({ angleDeg = 0, skip = (_x: number, _y: number) => false } = {}): GenSlot[] {
  const slots: GenSlot[] = []
  for (let y = 22.9; y < 500; y += 30.5) {
    for (let x = 22.9; x < 400; x += 30.5) {
      if (!skip(x, y)) slots.push({ id: `n${Math.round(x)}-${Math.round(y)}`, position: [x, y, 0], panelAngleDeg: angleDeg })
    }
  }
  return slots
}

/** The first three lines in solve order that share at most half their holds */
export function threeLines(request: GenerateRequest): Line[] {
  const picked: Line[] = []
  for (const line of searchLines(request)) {
    const ids = new Set(line.problem.map(hold => hold.holdId))
    if (picked.every(other => {
      const theirs = new Set(other.problem.map(hold => hold.holdId))
      return 1 - [...ids].filter(id => theirs.has(id)).length / new Set([...ids, ...theirs]).size >= 0.5
    })) picked.push(line)
    if (picked.length === 3) break
  }
  return picked
}
