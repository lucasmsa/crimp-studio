import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { formatGrade, gradeProblem, type Candidate, type GenWall, type GradeBreakdown, type GradeWeights, type ProblemHold } from '@crimp-studio/route-gen'
import type { Problem } from '@/stores/wallStore'
import { DEFAULT_CLIMBER, GRADE_SCALE } from '../config/problemsConfig'
import { cruxOf, type Crux } from '../utils/crux'
import { cruxSentence } from '../utils/cruxSentence'

export interface ShownProblem {
  /** A kept problem has its record's id; a fresh one has none until you keep it */
  id: string | null
  name: string
  color: string
  holds: ProblemHold[]
  gradeLabel: string
  breakdown: GradeBreakdown
  crux: Crux | null
  cruxText: string | null
}

interface ShownProblemInput {
  genWall: GenWall
  weights: GradeWeights
  /** A kept problem being shown, which wins over the fresh one */
  kept: Problem | null
  fresh: Candidate | null
  freshLook: { name: string; color: string }
}

/**
 * What the card and the wall show. Its grade is worked out again from the holds
 * with the weights as they are now, so moving a weight moves the grade you see,
 * kept or not.
 */
export function useShownProblem({ genWall, weights, kept, fresh, freshLook }: ShownProblemInput): ShownProblem | null {
  const { t } = useTranslation()

  return useMemo(() => {
    const source = kept
      ? { id: kept.id, name: kept.name, color: kept.color, holds: kept.holds }
      : fresh && { id: null, ...freshLook, holds: fresh.holds }
    if (!source) return null

    const breakdown = gradeProblem(source.holds, genWall, DEFAULT_CLIMBER, weights)
    const crux = cruxOf(breakdown)
    const toHold = crux && genWall.holds.find((hold) => hold.id === crux.move.toHoldId)
    return {
      ...source,
      gradeLabel: formatGrade(breakdown.grade, GRADE_SCALE),
      breakdown,
      crux,
      cruxText: crux && toHold ? cruxSentence(t, crux, toHold.type) : null,
    }
  }, [kept, fresh, freshLook, genWall, weights, t])
}
