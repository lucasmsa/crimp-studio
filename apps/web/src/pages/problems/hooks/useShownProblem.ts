import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { formatGrade, gradeProblem, type Candidate, type GenWall, type GradeBreakdown, type GradeWeights, type ProblemHold } from '@crimp-studio/route-gen'
import type { Hold, Problem } from '@/stores/wallStore'
import { DEFAULT_CLIMBER, GRADE_SCALE } from '../config/problemsConfig'
import { cruxOf, type Crux } from '../utils/crux'
import { cruxSentence } from '../utils/cruxSentence'
import type { FreeSlot } from '../utils/freeSlots'
import { ghostHolds } from '../utils/ghostHolds'

export interface ShownProblem {
  /** A kept problem has its record's id; a fresh one has none until you keep it */
  id: string | null
  name: string
  color: string
  holds: ProblemHold[]
  /** Holds a fresh problem would add on free T-nuts, drawn as ghosts until kept (ADR-027) */
  ghosts: Hold[]
  gradeLabel: string
  breakdown: GradeBreakdown
  crux: Crux | null
  cruxText: string | null
}

interface ShownProblemInput {
  genWall: GenWall
  weights: GradeWeights
  slots: ReadonlyMap<string, FreeSlot>
  /** A kept problem being shown, which wins over the fresh one */
  kept: Problem | null
  fresh: Candidate | null
  freshLook: { name: string; color: string }
}

/**
 * What the card and the wall show. Its grade is worked out again from the holds
 * with the weights as they are now, so moving a weight moves the grade you see,
 * kept or not; a fresh problem's new holds count as if they were bolted on.
 */
export function useShownProblem({ genWall, weights, slots, kept, fresh, freshLook }: ShownProblemInput): ShownProblem | null {
  const { t } = useTranslation()

  return useMemo(() => {
    const source = kept
      ? { id: kept.id, name: kept.name, color: kept.color, holds: kept.holds, newHolds: [] }
      : fresh && { id: null, ...freshLook, holds: fresh.holds, newHolds: fresh.newHolds }
    if (!source) return null

    const { newHolds, ...shown } = source
    const wall = { holds: [...genWall.holds, ...newHolds] }
    const breakdown = gradeProblem(shown.holds, wall, DEFAULT_CLIMBER, weights)
    const crux = cruxOf(breakdown)
    const toHold = crux && wall.holds.find((hold) => hold.id === crux.move.toHoldId)
    return {
      ...shown,
      ghosts: ghostHolds(newHolds, slots, shown.color),
      gradeLabel: formatGrade(breakdown.grade, GRADE_SCALE),
      breakdown,
      crux,
      cruxText: crux && toHold ? cruxSentence(t, crux, toHold.type) : null,
    }
  }, [kept, fresh, freshLook, genWall, weights, slots, t])
}
