import type { Climber, GenHold, GenWall, HoldType } from '../types'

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
