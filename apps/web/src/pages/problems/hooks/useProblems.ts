import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/react/shallow'
import { formatGrade, disabledStyles, type Style } from '@crimp-studio/route-gen'
import { useWallStore } from '@/stores/wallStore'
import { useWallPersistence } from '@/hooks/useWallPersistence'
import { GRADE_SCALE, PROBLEM_SWATCHES } from '../config/problemsConfig'
import { nextProblemSwatch } from '../utils/problemSwatch'
import { toGenWall } from '../utils/toGenWall'
import { freeSlots } from '../utils/freeSlots'
import { useProblemRun, type Solved } from './useProblemRun'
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
  const genSlots = useMemo(() => slots.map(({ id, position, panelAngleDeg, panelTurnDeg }) => ({ id, position, panelAngleDeg, panelTurnDeg })), [slots])
  const slotsById = useMemo(() => new Map(slots.map((slot) => [slot.id, slot])), [slots])
  const [picked, setStyle] = useState<Style>('random')
  const disabled = useMemo(() => disabledStyles(genWall, genSlots), [genWall, genSlots])
  const style: Style = disabled[picked] ? 'random' : picked
  /* A keep refused because a new hold no longer fits; cleared by the next problem */
  const [keepRefused, setKeepRefused] = useState(false)
  const [keptBetas, setKeptBetas] = useState<Record<string, Solved>>({})
  const onLand = useCallback(() => {
    showProblem(null)
    setKeepRefused(false)
  }, [showProblem])
  const run = useProblemRun(genWall, genSlots, style, onLand)

  const swatch = nextProblemSwatch(PROBLEM_SWATCHES, problems.map((problem) => problem.color))
  const freshLook = useMemo(() => {
    const colourName = t(`editor.swatches.${swatch.key}`)
    const sameColour = problems.filter((problem) => problem.color.toLowerCase() === swatch.hex.toLowerCase()).length
    return { name: sameColour ? `${colourName} ${sameColour + 1}` : colourName, color: swatch.hex }
  }, [t, swatch, problems])

  const kept = problems.find((problem) => problem.id === shownProblemId) ?? null
  const shown = useShownProblem({
    genWall, slots: slotsById, kept, keptSolved: (kept && keptBetas[kept.id]) || null, fresh: run.current, freshLook,
  })

  const { seed, current } = run
  const keep = useCallback(() => {
    if (!shown || shown.id || seed === null) return
    const record = { id: createId(), name: shown.name, color: shown.color, seed, grade: shown.grade, holds: shown.holds }
    const ok = keepProblem(record, shown.ghosts)
    setKeepRefused(!ok)
    const solved = current
    if (ok && solved) setKeptBetas((betas) => ({ ...betas, [record.id]: solved }))
  }, [shown, seed, current, keepProblem])

  return {
    target: run.target,
    targetLabel: formatGrade(run.target, GRADE_SCALE),
    stepTarget: run.stepTarget,
    canEasier: run.canEasier,
    canHarder: run.canHarder,
    status: run.status,
    busy: run.busy,
    progress: run.progress,
    failure: run.failure,
    setProblem: run.setProblem,
    tryAnother: run.tryAnother,
    cancel: run.cancel,
    setRandom: () => {
      setStyle('random')
      return run.setRandom()
    },
    keep,
    shown,
    kept: problems.map((problem) => ({ ...problem, gradeLabel: formatGrade(problem.grade, GRADE_SCALE), isShown: problem.id === shownProblemId })),
    showKept: showProblem,
    removeKept: removeProblem,
    style,
    setStyle,
    disabledStyles: disabled,
    keepRefused,
  }
}
