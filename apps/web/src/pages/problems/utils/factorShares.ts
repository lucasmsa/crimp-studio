import type { GradeBreakdown, GradeFactor } from '@crimp-studio/route-gen'

export const FACTOR_ORDER: GradeFactor[] = ['reach', 'hold', 'angle', 'feet']

/** Each factor's part of the grade, 0 to 1, for bars that show proportion without a number */
export function factorShares(breakdown: GradeBreakdown): { factor: GradeFactor; share: number }[] {
  const total = FACTOR_ORDER.reduce((sum, factor) => sum + breakdown.factors[factor], 0)
  return FACTOR_ORDER.map((factor) => ({ factor, share: total > 0 ? breakdown.factors[factor] / total : 0 }))
}
