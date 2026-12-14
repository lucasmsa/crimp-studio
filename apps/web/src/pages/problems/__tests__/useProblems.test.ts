import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { faceMount } from '@crimp-studio/wall-geometry'
import { generateSolved, type HoldType } from '@crimp-studio/route-gen'
import { createDefaultWall, useWallStore, type Hold } from '@/stores/wallStore'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import '@/i18n'
import { PROBLEM_SWATCHES } from '../config/problemsConfig'
import { useProblems } from '../hooks/useProblems'
import { generateInWorker } from '../utils/generateInWorker'

/* jsdom has no Worker; the generator itself runs as it would inside one */
vi.mock('../utils/generateInWorker', () => ({
  generateInWorker: vi.fn((request) => Promise.resolve(generateSolved(request, { poolExpansions: 3000 }))),
  cancelGeneration: vi.fn(),
}))

const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM
const TYPES: HoldType[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket']

/** A board-style grid of holds on the default wall, every third nut each way */
function boardWall() {
  const wall = createDefaultWall()
  const holds: Hold[] = []
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 8; col++) {
      holds.push({
        id: `h${row}-${col}`, type: TYPES[(row + col) % TYPES.length], mount: faceMount(wall.faces.rootId),
        u: nut(1 + col * 3 + (row % 2)), v: nut(1 + row * 3), size: 10,
      })
    }
  }
  return { ...wall, holds }
}

beforeEach(() => {
  localStorage.clear()
  useWallStore.getState().replaceWall(boardWall())
})

afterEach(cleanup)

describe('useProblems', () => {
  it('sets one problem lit in a colour no kept problem wears, with a start, a top and its crux', async () => {
    const { result } = renderHook(useProblems)

    await act(() => result.current.setProblem())

    const shown = result.current.shown!
    expect(shown.id).toBeNull()
    expect(shown.color).toBe(PROBLEM_SWATCHES[0].hex)
    expect(shown.holds.some((hold) => hold.role === 'start')).toBe(true)
    expect(shown.holds.some((hold) => hold.role === 'top')).toBe(true)
    expect(shown.cruxText).toMatch(/^The crux is /)
    expect(shown.offTargetAsked !== null || Math.abs(shown.grade - result.current.target) <= 1).toBe(true)
  })

  it('keeps the shown problem as a record and shows it as kept', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    const holds = result.current.shown!.holds

    act(() => result.current.keep())

    const wall = useWallStore.getState().wall
    const [record] = wall.problems
    expect(record).toMatchObject({ color: PROBLEM_SWATCHES[0].hex, name: 'Red' })
    expect(record.holds.map((hold) => hold.role)).toEqual(holds.map((hold) => hold.role))
    expect(record.holds.every((hold) => wall.holds.some((onWall) => onWall.id === hold.holdId))).toBe(true)
    expect(result.current.shown?.id).toBe(record.id)
    expect(result.current.kept[0].isShown).toBe(true)
  })

  it('gives the next problem the next free colour once one is kept', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    act(() => result.current.keep())

    await act(() => result.current.tryAnother())

    expect(result.current.shown?.id).toBeNull()
    expect(result.current.shown?.color).toBe(PROBLEM_SWATCHES[1].hex)
  })

  it('tries another problem at the same grade with different holds', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    const first = result.current.shown!.holds.map((hold) => hold.holdId).join()

    await act(() => result.current.tryAnother())

    expect(result.current.shown!.holds.map((hold) => hold.holdId).join()).not.toBe(first)
  })

  it('keeps the saved grade and the crux of a problem just kept', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    const { grade, crux } = result.current.shown!

    act(() => result.current.keep())

    expect(useWallStore.getState().wall.problems[0].grade).toBe(grade)
    expect(result.current.shown).toMatchObject({ grade, crux })
  })

  it('reports a worker crash as a refusal instead of leaving the run out', async () => {
    vi.mocked(generateInWorker).mockRejectedValueOnce(new Error('boom'))
    const { result } = renderHook(useProblems)

    await act(() => result.current.setProblem())

    expect(result.current.status).toBe('refused')
    expect(result.current.failure).toBe('crashed')
    expect(result.current.busy).toBe(false)
  })

  it('sets a problem on an empty wall from new holds and bolts them on when kept', async () => {
    useWallStore.getState().replaceWall(createDefaultWall())
    const { result } = renderHook(useProblems)

    await act(() => result.current.setProblem())

    const ghosts = result.current.shown!.ghosts
    expect(ghosts.length).toBeGreaterThanOrEqual(3)
    expect(ghosts.every((ghost) => ghost.color === PROBLEM_SWATCHES[0].hex)).toBe(true)

    const { crux } = result.current.shown!
    act(() => result.current.keep())

    expect(result.current.shown?.crux).toEqual(crux)
    const wall = useWallStore.getState().wall
    expect(wall.holds).toHaveLength(ghosts.length)
    expect(wall.holds.every((hold) => hold.color === PROBLEM_SWATCHES[0].hex)).toBe(true)
    expect(result.current.shown?.id).toBe(wall.problems[0].id)
    expect(result.current.shown?.ghosts).toEqual([])
  })

  it('asks the generator for the style picked, with the wall’s free nuts', async () => {
    useWallStore.getState().replaceWall(createDefaultWall())
    const { result } = renderHook(useProblems)

    act(() => result.current.setStyle('crimps'))
    await act(() => result.current.setProblem())

    const request = vi.mocked(generateInWorker).mock.lastCall![0]
    expect(request.style).toBe('crimps')
    expect(request.slots!.length).toBeGreaterThan(150)
  })

  it('keeps the asked grade inside V0 to V10', () => {
    const { result } = renderHook(useProblems)

    act(() => { for (let i = 0; i < 20; i++) result.current.stepTarget(1) })

    expect(result.current.targetLabel).toBe('V10')
    expect(result.current.canHarder).toBe(false)
  })
})
