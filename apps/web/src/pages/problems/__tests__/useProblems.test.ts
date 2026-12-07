import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { faceMount } from '@crimp-studio/wall-geometry'
import { generate, type HoldType } from '@crimp-studio/route-gen'
import { createDefaultWall, useWallStore, type Hold } from '@/stores/wallStore'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import '@/i18n'
import { PROBLEM_SWATCHES } from '../config/problemsConfig'
import { useProblems } from '../hooks/useProblems'

/* jsdom has no Worker; the generator itself runs as it would inside one */
vi.mock('../utils/generateInWorker', () => ({
  generateInWorker: vi.fn((request) => Promise.resolve(generate(request))),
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
    expect(Math.abs(shown.breakdown.grade - result.current.target)).toBeLessThanOrEqual(1)
  })

  it('keeps the shown problem as a record and shows it as kept', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    const holds = result.current.shown!.holds

    act(() => result.current.keep())

    const [record] = useWallStore.getState().wall.problems
    expect(record).toMatchObject({ color: PROBLEM_SWATCHES[0].hex, name: 'Red', holds })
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

  it('moves the shown grade when a weight changes', async () => {
    const { result } = renderHook(useProblems)
    await act(() => result.current.setProblem())
    const before = result.current.shown!.breakdown.grade

    act(() => result.current.setWeight('reach', 0))

    expect(result.current.shown!.breakdown.grade).toBeLessThan(before)
    expect(result.current.weightsChanged).toBe(true)
  })

  it('says the wall cannot set the grade when it has too few holds', async () => {
    useWallStore.getState().replaceWall({ ...createDefaultWall(), holds: boardWall().holds.slice(0, 2) })
    const { result } = renderHook(useProblems)

    await act(() => result.current.setProblem())

    await waitFor(() => expect(result.current.status).toBe('refused'))
    expect(result.current.shown).toBeNull()
  })

  it('keeps the asked grade inside V0 to V10', () => {
    const { result } = renderHook(useProblems)

    act(() => { for (let i = 0; i < 20; i++) result.current.stepTarget(1) })

    expect(result.current.targetLabel).toBe('V10')
    expect(result.current.canHarder).toBe(false)
  })
})
