import type { GradeWeights, HoldType } from '../types'

/**
 * Default V grades each factor can add. The sources say which way each factor
 * pushes the grade, not by how much, so the sizes are modelled starting points
 * that your own grades retune later (ADR-026). Rows refer to the factor table in
 * docs/prd/problem-generator.md.
 */
export const DEFAULT_WEIGHTS: GradeWeights = {
  /* PRD row 1 (Duh & Chang 2021): move distance relative to reach scores a move */
  reach: 6,
  /* PRD row 2 (Amca et al. 2012): shallower holds need more finger force. Lowered from 5:
     on 12,962 MoonBoard 2016 problems held-out error rose with this weight (1.02 grades at
     0, 1.13 at 1, 1.42 at 5) though the board's small holds cannot place it exactly, and at
     5 a short move to a pinch out-scored long moves (ADR-028). Still a modelled value */
  hold: 1.5,
  /* PRD row 3 (Baláš et al. 2014): ability tracked the steepest angle climbed, r = 0.89 */
  angle: 4,
  /* PRD row 3 (Bonelli et al. 2025): steeper walls move load from the feet to the hands */
  feet: 3,
}

/**
 * Modelled: how hard each hold type is to hold at the reference size, 0 (a jug)
 * to 1. Amca et al. 2012 measured force by depth and grip, not by type, so the
 * ranking is a setter's convention, not a measurement.
 */
export const TYPE_DIFFICULTY: Record<HoldType, number> = {
  jug: 0,
  volume: 0.3,
  pocket: 0.55,
  pinch: 0.6,
  sloper: 0.7,
  crimp: 0.8,
}

/** Modelled: the size a hold's type difficulty refers to; smaller is harder (PRD row 2) */
export const REFERENCE_SIZE_CM = 10

/** Modelled: how much size can scale a hold's difficulty either way */
export const SIZE_SCALE = { min: 0.6, max: 1.6 } as const

/**
 * Modelled: how sharply the hardest moves dominate the grade. A grade is set by
 * its crux, so moves count by exp(score / temperature); a single crux is fine,
 * it just raises the grade.
 */
export const CRUX_TEMPERATURE = 0.75

/**
 * V to Font, the common conversion: one Font label per whole V grade. Not from
 * the PRD sources; conversions differ by a step between tables.
 */
export const FONT_BY_V = [
  '4', '5', '5+', '6A+', '6B+', '6C+', '7A', '7A+', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C', '8C+', '9A',
] as const
