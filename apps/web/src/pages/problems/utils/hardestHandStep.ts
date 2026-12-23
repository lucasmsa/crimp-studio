import type { BetaStep, GenHold } from '@crimp-studio/route-gen'

export type HandStep = BetaStep & { limb: 'LH' | 'RH'; to: GenHold }
export const isHandStep = (step: BetaStep): step is HandStep => step.limb === 'LH' || step.limb === 'RH'

/** The index of the crux among a beta's steps, or -1 with no hand move. The solver's own cruxIndex can land on a foot. */
export function hardestHandStep(steps: BetaStep[]): number {
  return steps.reduce((best, step, i) => (isHandStep(step) && (best < 0 || step.difficulty > steps[best].difficulty) ? i : best), -1)
}
