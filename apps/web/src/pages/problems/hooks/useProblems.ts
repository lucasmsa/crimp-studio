import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { formatGrade, type GradeWeights } from '@crimp-studio/route-gen'
import { useWallStore } from '@/stores/wallStore'
import { useWallPersistence } from '@/hooks/useWallPersistence'
import { GRADE_SCALE, PROBLEM_SWATCHES, STARTING_WEIGHTS } from '../config/problemsConfig'
import { nextProblemSwatch } from '../utils/problemSwatch'
import { toGenWall } from '../utils/toGenWall'
import { useProblemRun } from './useProblemRun'
import { useShownProblem } from './useShownProblem'

const createId = () => Math.random().toString(36).substring(2, 9)

/** Everything the Problems page does: set, try another, keep, show and remove problems on your wall */
export function useProblems() {
  const { t } = useTranslation()
  useWallPersistence()

  const { faces, holds, problems, shownProblemId, saveProblem, removeProblem, showProblem } = useWallStore(useShallow((state) => ({
    faces: state.wall.faces,
    holds: state.wall.holds,
    problems: state.wall.problems,
    shownProblemId: state.shownProblemId,
    saveProblem: state.saveProblem,
    removeProblem: state.removeProblem,
    showProblem: state.showProblem,
  })))

  const genWall = useMemo(() => toGenWall({ faces, holds }), [faces, holds])
  const [weights, setWeights] = useState<GradeWeights>(STARTING_WEIGHTS)
  const run = useProblemRun(genWall, weights)

  const swatch = nextProblemSwatch(PROBLEM_SWATCHES, problems.map((problem) => problem.color))
  const freshLook = useMemo(() => {
    const colourName = t(`editor.swatches.${swatch.key}`)
    const sameColour = problems.filter((problem) => problem.color.toLowerCase() === swatch.hex.toLowerCase()).length
    return { name: sameColour ? `${colourName} ${sameColour + 1}` : colourName, color: swatch.hex }
  }, [t, swatch, problems])

  const kept = problems.find((problem) => problem.id === shownProblemId) ?? null
  const shown = useShownProblem({ genWall, weights, kept, fresh: run.current, freshLook })

  const setProblem = useCallback(() => {
    showProblem(null)
    return run.setProblem()
  }, [showProblem, run])

  const tryAnother = useCallback(() => {
    showProblem(null)
    return run.tryAnother()
  }, [showProblem, run])

  const setAt = useCallback((grade: number) => {
    showProblem(null)
    return run.setAt(grade)
  }, [showProblem, run])

  const keep = useCallback(() => {
    if (!shown || shown.id || run.seed === null) return
    const id = createId()
    saveProblem({ id, name: shown.name, color: shown.color, seed: run.seed, grade: shown.breakdown.grade, holds: shown.holds })
    showProblem(id)
  }, [shown, run.seed, saveProblem, showProblem])

  const setWeight = useCallback((factor: keyof GradeWeights, value: number) => {
    setWeights((current) => ({ ...current, [factor]: value }))
  }, [])

  return {
    target: run.target,
    targetLabel: formatGrade(run.target, GRADE_SCALE),
    stepTarget: run.stepTarget,
    canEasier: run.canEasier,
    canHarder: run.canHarder,
    status: run.status,
    busy: run.busy,
    nearest: run.nearest.map((grade) => ({ grade, label: formatGrade(grade, GRADE_SCALE) })),
    setProblem,
    tryAnother,
    setAt,
    keep,
    shown,
    kept: problems.map((problem) => ({ ...problem, gradeLabel: formatGrade(problem.grade, GRADE_SCALE), isShown: problem.id === shownProblemId })),
    showKept: showProblem,
    removeKept: removeProblem,
    weights,
    setWeight,
    resetWeights: () => setWeights(STARTING_WEIGHTS),
    weightsChanged: (Object.keys(weights) as (keyof GradeWeights)[]).some((factor) => weights[factor] !== STARTING_WEIGHTS[factor]),
  }
}
