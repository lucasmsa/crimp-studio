import { useCallback, useEffect, useRef, useState } from 'react'
import type { Candidate, GenSlot, GenWall, GradeWeights, Style } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER, GRADE_RANGE, SETTING_DELAY_MS } from '../config/problemsConfig'
import { closestFirst } from '../utils/crux'
import { generateInWorker } from '../utils/generateInWorker'

export type RunStatus = 'idle' | 'setting' | 'refused'

interface Run {
  seed: number
  target: number
  /** The generator's candidates, nearest the asked grade first; shown one at a time */
  queue: Candidate[]
  index: number
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

/**
 * Sets problems one at a time. The generator answers with up to three; Try
 * another walks them before asking it again with the next seed, so the same
 * wall, grade and seed always give the same sequence (ADR-026, amended).
 */
export function useProblemRun(genWall: GenWall, weights: GradeWeights, slots: GenSlot[], style: Style) {
  const [target, setTarget] = useState<number>(GRADE_RANGE.start)
  const [run, setRun] = useState<Run | null>(null)
  const [status, setStatus] = useState<RunStatus>('idle')
  const [nearest, setNearest] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const slow = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(slow.current), [])
  /* Only the last request may land: an earlier one finishing late would swap the problem under you */
  const latest = useRef(0)

  const generateAt = useCallback(async (grade: number, seed: number) => {
    const ticket = ++latest.current
    setBusy(true)
    clearTimeout(slow.current)
    slow.current = setTimeout(() => setStatus('setting'), SETTING_DELAY_MS)
    const result = await generateInWorker({ wall: genWall, climber: DEFAULT_CLIMBER, targetGrade: grade, seed, weights, slots, style })
    if (ticket !== latest.current) return
    clearTimeout(slow.current)
    setBusy(false)
    if (!result.ok) {
      setRun(null)
      setNearest(result.nearest)
      setStatus('refused')
      return
    }
    setRun({ seed, target: grade, queue: closestFirst(result.candidates, grade), index: 0 })
    setStatus('idle')
  }, [genWall, weights, slots, style])

  const setProblem = useCallback(() => generateAt(target, randomSeed()), [generateAt, target])

  const tryAnother = useCallback(() => {
    if (!run) return generateAt(target, randomSeed())
    if (run.index + 1 < run.queue.length) {
      setRun({ ...run, index: run.index + 1 })
      return Promise.resolve()
    }
    return generateAt(run.target, run.seed + 1)
  }, [run, target, generateAt])

  const setAt = useCallback((grade: number) => {
    setTarget(grade)
    return generateAt(grade, randomSeed())
  }, [generateAt])

  const stepTarget = useCallback((delta: number) => {
    setTarget((grade) => Math.min(GRADE_RANGE.max, Math.max(GRADE_RANGE.min, grade + delta)))
  }, [])

  return {
    target,
    stepTarget,
    canEasier: target > GRADE_RANGE.min,
    canHarder: target < GRADE_RANGE.max,
    setProblem,
    tryAnother,
    setAt,
    status,
    /** A run is out; the card only says so once it has taken a while (status 'setting') */
    busy,
    nearest,
    current: run ? run.queue[run.index] : null,
    seed: run?.seed ?? null,
  }
}
