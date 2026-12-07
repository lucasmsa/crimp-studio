import { beforeEach, describe, expect, it } from 'vitest'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import { useWallStore, type Problem } from '../wallStore'
import { undo } from '../wallHistory'

const state = () => useWallStore.getState()

function seed() {
  const faces = createRootFaceTree(300, 400, '#E8D5B7')
  const hold = (id: string, v: number) => ({ id, type: 'jug' as const, mount: faceMount(faces.rootId), u: 100, v, size: 10 })
  useWallStore.setState({
    wall: { id: 'test', name: 'My Wall', width: 300, height: 400, faces, holds: [hold('low', 50), hold('mid', 150), hold('high', 300)], problems: [] },
    selectedHoldIds: [], selectedFaceId: null, deletingHoldIds: [], heldHolds: [], leavingHolds: [],
    drawnSeam: null, justCut: null, leavingPanels: [], lastEdit: null, shownProblemId: null,
  })
  useWallStore.temporal.getState().clear()
}

const problem: Problem = {
  id: 'p1',
  name: 'Line',
  color: '#C1121C',
  seed: 1,
  grade: 2,
  holds: [
    { holdId: 'low', role: 'start', hands: 2 },
    { holdId: 'mid', role: 'hand' },
    { holdId: 'high', role: 'top' },
  ],
}

beforeEach(seed)

describe('problems in the store (ADR-026)', () => {
  it('saves a problem as one undo step', () => {
    state().saveProblem(problem)
    expect(state().wall.problems).toEqual([problem])

    undo()

    expect(state().wall.problems).toEqual([])
  })

  it('removes a problem as one undo step', () => {
    state().saveProblem(problem)
    state().removeProblem('p1')
    expect(state().wall.problems).toEqual([])

    undo()

    expect(state().wall.problems).toEqual([problem])
  })

  it('drops a deleted hold from its problems, and undo brings both back', () => {
    state().saveProblem(problem)

    state().removeHolds(['mid'])

    expect(state().wall.problems[0].holds.map((hold) => hold.holdId)).toEqual(['low', 'high'])
    undo()
    expect(state().wall.problems).toEqual([problem])
  })

  it('removes a problem that loses its top', () => {
    state().saveProblem(problem)

    state().removeHolds(['high'])

    expect(state().wall.problems).toEqual([])
  })

  it('shows a problem without touching the wall or its history', () => {
    state().saveProblem(problem)
    const wall = state().wall

    state().showProblem('p1')

    expect(state().shownProblemId).toBe('p1')
    expect(state().wall).toBe(wall)
    undo()
    expect(state().wall.problems).toEqual([])
  })
})

describe('keeping a problem with new holds (ADR-027)', () => {
  const ghost = (id: string, u: number, v: number) => ({ id, type: 'crimp' as const, mount: faceMount(state().wall.faces.rootId), u, v, size: 10, color: '#7D7F7D' })
  const withGhosts: Problem = {
    ...problem,
    holds: [
      { holdId: 'low', role: 'start', hands: 2 },
      { holdId: 'new:a', role: 'hand' },
      { holdId: 'new:b', role: 'top' },
    ],
  }

  it('bolts the new holds on in the problem’s colour and points the problem at them, as one undo step', () => {
    const kept = state().keepProblem(withGhosts, [ghost('new:a', 220, 160), ghost('new:b', 220, 320)])

    expect(kept).toBe(true)
    const added = state().wall.holds.slice(3)
    expect(added).toHaveLength(2)
    expect(added.every((hold) => hold.color === '#C1121C' && hold.type === 'crimp' && !hold.id.startsWith('new:'))).toBe(true)
    expect(state().wall.problems[0].holds.map((hold) => hold.holdId)).toEqual(['low', added[0].id, added[1].id])
    expect(state().shownProblemId).toBe('p1')

    undo()

    expect(state().wall.holds).toHaveLength(3)
    expect(state().wall.problems).toEqual([])
  })

  it('adds nothing when a new hold no longer fits', () => {
    const kept = state().keepProblem(withGhosts, [ghost('new:a', 220, 160), ghost('new:b', 100, 150)])

    expect(kept).toBe(false)
    expect(state().wall.holds).toHaveLength(3)
    expect(state().wall.problems).toEqual([])
  })
})
