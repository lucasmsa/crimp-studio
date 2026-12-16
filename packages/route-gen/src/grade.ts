import { FONT_BY_V, REFERENCE_SIZE_CM, SIZE_SCALE, TYPE_DIFFICULTY } from './config/grading'
import { clamp } from './geometry'
import type { GenHold } from './types'

/** How hard a hold is to hold, 0 for a big jug; smaller holds of a type are harder (PRD row 2) */
export function holdDifficulty(hold: GenHold): number {
  if (hold.difficulty !== undefined) return hold.difficulty
  return TYPE_DIFFICULTY[hold.type] * clamp(REFERENCE_SIZE_CM / hold.sizeCm, SIZE_SCALE.min, SIZE_SCALE.max)
}

export type GradeScale = 'V' | 'Font'

/** A grade as a label, V by default */
export function formatGrade(grade: number, scale: GradeScale = 'V'): string {
  const v = clamp(Math.round(grade), 0, FONT_BY_V.length - 1)
  return scale === 'V' ? `V${v}` : FONT_BY_V[v]
}
