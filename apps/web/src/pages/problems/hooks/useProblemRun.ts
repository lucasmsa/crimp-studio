import { useCallback, useEffect, useRef, useState } from 'react'
import type { GenSlot, GenWall, GenerateSolvedFailureCode, SolvedCandidate, Style } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER, GRADE_RANGE, SETTING_DELAY_MS } from '../config/problemsConfig'
import { closestFirst } from '../utils/closestFirst'
import { cancelGeneration, generateInWorker } from '../utils/generateInWorker'

export type RunStatus = 'idle' | 'setting' | 'refused'
/** 'crashed' is the worker itself failing, which the generator cannot report */
export type RunFailure = GenerateSolvedFailureCode | 'crashed'

export interface Solved {
  candidate: SolvedCandidate
  /** The grade that was asked when it was set */
  asked: number
}

interface Run {
  seed: number
  target: number
  /** The generator's candidates, nearest the asked grade first; shown one at a time */
  queue: SolvedCandidate[]
  index: number
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

/**
 * Sets problems one at a time. The generator answers with up to three; Try
 * another walks them before asking it again with the next seed, so the same
 * wall, grade and seed always give the same sequence (ADR-026, amended).
 * `onLand` fires when a new problem or refusal arrives, never for a cancelled run.
 */
export function useProblemRun(genWall: GenWall, slots: GenSlot[], style: Style, onLand: () => void) {
  const [target, setTarget] = useState<number>(GRADE_RANGE.start)
  const [run, setRun] = useState<Run | null>(null)
  const [failure, setFailure] = useState<RunFailure | null>(null)
  const [busy, setBusy] = useState(false)
  const [isSlow, setSlow] = useState(false)
  const [progress, setProgress] = useState(0)
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /* Only the last request may land: an earlier one finishing late would swap the problem under you */
  const latest = useRef(0)
  const running = useRef(false)

  const stop = useCallback(() => {
    latest.current++
    clearTimeout(slowTimer.current)
    if (running.current) cancelGeneration()
    running.current = false
  }, [])
  useEffect(() => stop, [stop])

  const settle = useCallback(() => {
    clearTimeout(slowTimer.current)
    setBusy(false)
    setSlow(false)
  }, [])

  const cancel = useCallback(() => {
    stop()
    settle()
  }, [stop, settle])

  const generateAt = useCallback(async (grade: number, seed: number, asStyle: Style = style) => {
    stop()
    const ticket = latest.current
    running.current = true
    setBusy(true)
    setSlow(false)
    setProgress(0)
    slowTimer.current = setTimeout(() => setSlow(true), SETTING_DELAY_MS)
    const request = { wall: genWall, climber: DEFAULT_CLIMBER, targetGrade: grade, seed, slots, style: asStyle }
    const result = await generateInWorker(request, (fraction) => ticket === latest.current && setProgress(fraction))
      .catch(() => ({ ok: false, code: 'crashed' }) as const)
    if (ticket !== latest.current) return
    running.current = false
    settle()
    onLand()
    setFailure(result.ok ? null : result.code)
    setRun(result.ok ? { seed, target: grade, queue: closestFirst(result.candidates, grade), index: 0 } : null)
  }, [genWall, slots, style, onLand, stop, settle])

  const setProblem = useCallback(() => generateAt(target, randomSeed()), [generateAt, target])

  const tryAnother = useCallback(() => {
    if (!run) return generateAt(target, randomSeed())
    if (run.index + 1 < run.queue.length) {
      onLand()
      setRun({ ...run, index: run.index + 1 })
      return Promise.resolve()
    }
    return generateAt(run.target, run.seed + 1)
  }, [run, target, generateAt, onLand])

  const setRandom = useCallback(() => generateAt(target, randomSeed(), 'random'), [generateAt, target])

  const stepTarget = useCallback((delta: number) => {
    setTarget((grade) => Math.min(GRADE_RANGE.max, Math.max(GRADE_RANGE.min, grade + delta)))
  }, [])

  const status: RunStatus = isSlow ? 'setting' : failure ? 'refused' : 'idle'

  return {
    target,
    stepTarget,
    canEasier: target > GRADE_RANGE.min,
    canHarder: target < GRADE_RANGE.max,
    setProblem,
    setRandom,
    tryAnother,
    cancel,
    status,
    /** A run is out; the card only says so once it has taken a while (status 'setting') */
    busy,
    progress,
    failure,
    current: run ? { candidate: run.queue[run.index], asked: run.target } : null,
    seed: run?.seed ?? null,
  }
}
