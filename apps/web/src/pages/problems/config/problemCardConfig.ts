import type { ShownProblem } from '../hooks/useShownProblem'
import type { RunStatus } from '../hooks/useProblemRun'

export type ProblemCardState = 'empty' | 'setting' | 'shown' | 'refused'

/** What the card beside the wall shows: setting and refusal win over a problem left from before */
export function problemCardState(status: RunStatus, shown: ShownProblem | null): ProblemCardState {
  if (status === 'setting') return 'setting'
  if (status === 'refused' && !shown) return 'refused'
  return shown ? 'shown' : 'empty'
}
