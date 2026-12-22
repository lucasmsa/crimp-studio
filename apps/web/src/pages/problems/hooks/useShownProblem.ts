import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { formatGrade, type BetaStep, type GenHold, type GenWall, type ProblemHold } from '@crimp-studio/route-gen'
import type { Hold, Problem } from '@/stores/wallStore'
import { GRADE_SCALE, SHORT_BELOW_HANDS } from '../config/problemsConfig'
import { cruxOf, type Crux } from '../utils/crux'
import { cruxSentence } from '../utils/cruxSentence'
import type { FreeSlot } from '../utils/freeSlots'
import { ghostHolds } from '../utils/ghostHolds'
import type { Solved } from './useProblemRun'

export interface ShownProblem {
  /** A kept problem has its record's id; a fresh one has none until you keep it */
  id: string | null
  name: string
  color: string
  holds: ProblemHold[]
  /** Holds a fresh problem would add on free T-nuts, drawn as ghosts until kept (ADR-027) */
  ghosts: Hold[]
  grade: number
  gradeLabel: string
  /** Set when the grade misses the one asked by more than one */
  offTargetAsked: string | null
  isShort: boolean
  crux: Crux | null
  cruxText: string | null
  beta: { steps: BetaStep[]; holds: ReadonlyMap<string, GenHold> } | null
}

interface ShownProblemInput {
  genWall: GenWall
  slots: ReadonlyMap<string, FreeSlot>
  /** A kept problem being shown, which wins over the fresh one */
  kept: Problem | null
  /** The kept problem's beta, if it was kept during this visit: betas are not saved (ADR-029) */
  keptSolved: Solved | null
  fresh: Solved | null
  freshLook: { name: string; color: string }
}

/** What the card and the wall show. A kept problem keeps its saved grade (ADR-029). */
export function useShownProblem({ genWall, slots, kept, keptSolved, fresh, freshLook }: ShownProblemInput): ShownProblem | null {
  const { t } = useTranslation()

  return useMemo(() => {
    if (!kept && !fresh) return null
    const solved = kept ? keptSolved : fresh
    const holds = kept ? kept.holds : fresh!.candidate.holds
    const newHolds = kept ? [] : fresh!.candidate.newHolds
    const look = kept ? { id: kept.id, name: kept.name, color: kept.color } : { id: null, ...freshLook }
    const grade = kept ? kept.grade : fresh!.candidate.grade

    const byId = new Map([...genWall.holds, ...(solved?.candidate.newHolds ?? [])].map((hold) => [hold.id, hold]))
    /* A kept beta still names new holds by their ghost ids, which the wall keeps (keepProblem) */
    const crux = solved && holds.every((hold) => byId.has(hold.holdId)) ? cruxOf(holds, byId, solved.candidate.steps) : null
    const toHold = crux && byId.get(crux.toHoldId)
    return {
      ...look,
      holds,
      ghosts: ghostHolds(newHolds, slots, look.color),
      grade,
      gradeLabel: formatGrade(grade, GRADE_SCALE),
      offTargetAsked: solved?.candidate.offTarget ? formatGrade(solved.asked, GRADE_SCALE) : null,
      isShort: holds.filter((hold) => hold.role !== 'foot').length < SHORT_BELOW_HANDS,
      crux,
      beta: solved ? { steps: solved.candidate.steps, holds: byId } : null,
      cruxText: crux && toHold ? cruxSentence(t, crux, toHold.type) : null,
    }
  }, [kept, keptSolved, fresh, freshLook, genWall, slots, t])
}
