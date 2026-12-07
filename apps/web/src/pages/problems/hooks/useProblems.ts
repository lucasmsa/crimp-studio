import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { formatGrade, type GradeWeights, type Style } from '@crimp-studio/route-gen'
import { useWallStore } from '@/stores/wallStore'
import { useWallPersistence } from '@/hooks/useWallPersistence'
import { GRADE_SCALE, PROBLEM_SWATCHES, STARTING_WEIGHTS } from '../config/problemsConfig'
import { nextProblemSwatch } from '../utils/problemSwatch'
import { toGenWall } from '../utils/toGenWall'
import { freeSlots } from '../utils/freeSlots'
import { useProblemRun } from './useProblemRun'
import { useShownProblem } from './useShownProblem'

const createId = () => Math.random().toString(36).substring(2, 9)

/** Everything the Problems page does: set, try another, keep, show and remove problems on your wall */
export function useProblems() {
  const { t } = useTranslation()
  useWallPersistence()

  const { faces, holds, problems, shownProblemId, keepProblem, removeProblem, showProblem } = useWallStore(useShallow((state) => ({
    faces: state.wall.faces,
    holds: state.wall.holds,
    problems: state.wall.problems,
    shownProblemId: state.shownProblemId,
    keepProblem: state.keepProblem,
    removeProblem: state.removeProblem,
    showProblem: state.showProblem,
  })))

  const genWall = useMemo(() => toGenWall({ faces, holds }), [faces, holds])
  const slots = useMemo(() => freeSlots({ faces, holds }), [faces, holds])
  const genSlots = useMemo(() => slots.map(({ id, position, panelAngleDeg }) => ({ id, position, panelAngleDeg })), [slots])
  const slotsById = useMemo(() => new Map(slots.map((slot) => [slot.id, slot])), [slots])
  const [weights, setWeights] = useState<GradeWeights>(STARTING_WEIGHTS)
  const [style, setStyle] = useState<Style>('random')
  /* A keep refused because a new hold no longer fits; cleared by the next problem */
  const [keepRefused, setKeepRefused] = useState(false)
  const run = useProblemRun(genWall, weights, genSlots, style)

  const swatch = nextProblemSwatch(PROBLEM_SWATCHES, problems.map((problem) => problem.color))
  const freshLook = useMemo(() => {
    const colourName = t(`editor.swatches.${swatch.key}`)
    const sameColour = problems.filter((problem) => problem.color.toLowerCase() === swatch.hex.toLowerCase()).length
    return { name: sameColour ? `${colourName} ${sameColour + 1}` : colourName, color: swatch.hex }
  }, [t, swatch, problems])

  const kept = problems.find((problem) => problem.id === shownProblemId) ?? null
  const shown = useShownProblem({ genWall, weights, slots: slotsById, kept, fresh: run.current, freshLook })

  const setProblem = useCallback(() => {
    showProblem(null)
    setKeepRefused(false)
    return run.setProblem()
  }, [showProblem, run])

  const tryAnother = useCallback(() => {
    showProblem(null)
    setKeepRefused(false)
    return run.tryAnother()
  }, [showProblem, run])

  const setAt = useCallback((grade: number) => {
    showProblem(null)
    setKeepRefused(false)
    return run.setAt(grade)
  }, [showProblem, run])

  const keep = useCallback(() => {
    if (!shown || shown.id || run.seed === null) return
    const record = { id: createId(), name: shown.name, color: shown.color, seed: run.seed, grade: shown.breakdown.grade, holds: shown.holds }
    setKeepRefused(!keepProblem(record, shown.ghosts))
  }, [shown, run.seed, keepProblem])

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
    style,
    setStyle,
    keepRefused,
    weights,
    setWeight,
    resetWeights: () => setWeights(STARTING_WEIGHTS),
    weightsChanged: (Object.keys(weights) as (keyof GradeWeights)[]).some((factor) => weights[factor] !== STARTING_WEIGHTS[factor]),
  }
}
