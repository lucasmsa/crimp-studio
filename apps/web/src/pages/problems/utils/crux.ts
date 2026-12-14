import { holdDifficulty, type BetaStep, type FootContact, type GenHold, type ProblemHold } from '@crimp-studio/route-gen'
import { CRUX_REASONS } from '../config/problemsConfig'

export type CruxPlace = { kind: 'first' } | { kind: 'last' } | { kind: 'nth'; n: number }
export type CruxReason = 'jump' | 'hold' | 'angle' | 'feet' | 'reach'

export interface Crux {
  fromHoldId: string
  toHoldId: string
  place: CruxPlace
  /** What makes the move hard: one or two reasons */
  reasons: CruxReason[]
}

type HandStep = BetaStep & { limb: 'LH' | 'RH'; to: GenHold }
const isHandStep = (step: BetaStep): step is HandStep => step.limb === 'LH' || step.limb === 'RH'

/**
 * The crux is the hardest hand step of the beta, the same steps its grade is made
 * of. Null for a beta with no hand move.
 */
export function cruxOf(problem: ProblemHold[], holds: ReadonlyMap<string, GenHold>, steps: BetaStep[]): Crux | null {
  const hands = steps.filter(isHandStep)
  if (hands.length === 0) return null

  const index = hands.reduce((best, step, i) => (step.difficulty > hands[best].difficulty ? i : best), 0)
  const step = hands[index]
  return {
    fromHoldId: heldBefore(problem, holds, steps, step),
    toHoldId: step.to.id,
    place: placeOf(index, hands.length),
    reasons: reasonsFor(step),
  }
}

/** The hold the moving hand leaves; on the first step, its start hold (left hand takes the left one, as solveBeta does) */
function heldBefore(problem: ProblemHold[], holds: ReadonlyMap<string, GenHold>, steps: BetaStep[], step: HandStep): string {
  const previous = steps[steps.indexOf(step) - 1]
  if (previous) return previous.stance[step.limb].id
  const starts = problem
    .filter((hold) => hold.role === 'start')
    .flatMap((hold) => Array<GenHold>(hold.hands ?? 1).fill(holds.get(hold.holdId)!))
    .sort((a, b) => a.position[0] - b.position[0])
  return starts[step.limb === 'LH' ? 0 : 1].id
}

function reasonsFor({ dynamic, to, stance }: HandStep): CruxReason[] {
  const onHold = (foot: FootContact) => typeof foot !== 'string'
  const checks: [CruxReason, boolean][] = [
    ['jump', dynamic],
    ['hold', holdDifficulty(to) >= CRUX_REASONS.hardHold],
    ['angle', Math.max(stance.LH.panelAngleDeg, stance.RH.panelAngleDeg) > CRUX_REASONS.steepDeg],
    ['feet', [stance.LF, stance.RF].includes('hanging') || ![stance.LF, stance.RF].some((foot) => onHold(foot) || foot === 'floor')],
  ]
  const found = checks.filter(([, holds]) => holds).map(([reason]) => reason)
  return found.length ? found.slice(0, CRUX_REASONS.max) : ['reach']
}

function placeOf(index: number, count: number): CruxPlace {
  if (index === 0) return { kind: 'first' }
  if (index === count - 1) return { kind: 'last' }
  return { kind: 'nth', n: index + 1 }
}
