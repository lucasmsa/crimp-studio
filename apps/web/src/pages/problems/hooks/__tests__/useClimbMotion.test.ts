import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Beta, Motion } from '@crimp-studio/route-gen'
import type { ShownProblem } from '../useShownProblem'
import { climbShapes } from '../../utils/climbShapes'
import { useClimbMotion } from '../useClimbMotion'

vi.mock('../../utils/climbShapes', () => ({ climbShapes: vi.fn(async () => ({})) }))

const workers: FakeWorker[] = []
class FakeWorker {
  onmessage: ((event: { data: Motion }) => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
  constructor() { workers.push(this) }
}
const problem = (name: string): Pick<ShownProblem, 'beta' | 'ghosts'> => ({ beta: { name } as unknown as Beta, ghosts: [{ id: `${name}-new` }] as ShownProblem['ghosts'] })
const motion = { seconds: 9 } as Motion

beforeEach(() => {
  workers.length = 0
  vi.mocked(climbShapes).mockClear()
  vi.stubGlobal('Worker', FakeWorker)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('useClimbMotion', () => {
  it('sends the beta with the shapes of its holds, new ones included, and answers with the climb', async () => {
    const shown = problem('first'), hook = renderHook(() => useClimbMotion(shown))
    await waitFor(() => expect(workers).toHaveLength(1))

    act(() => workers[0].onmessage!({ data: motion }))

    expect(vi.mocked(climbShapes).mock.calls[0][2]).toBe(shown.ghosts)
    expect(workers[0].postMessage).toHaveBeenCalledWith(expect.objectContaining({ beta: shown.beta, shapes: {} }))
    expect(hook.result.current).toBe(motion)
  })

  it('goes on with the same climb when the problem is kept', async () => {
    const shown = problem('first'), hook = renderHook(({ shown }) => useClimbMotion(shown), { initialProps: { shown } })
    await waitFor(() => expect(workers).toHaveLength(1))
    act(() => workers[0].onmessage!({ data: motion }))

    hook.rerender({ shown: { beta: shown.beta, ghosts: [] } })

    expect(hook.result.current).toBe(motion)
    expect(climbShapes).toHaveBeenCalledTimes(1)
  })

  it('never plans a beta that was replaced while its shapes were loading', async () => {
    const hook = renderHook(({ shown }) => useClimbMotion(shown), { initialProps: { shown: problem('first') } }), second = problem('second')

    hook.rerender({ shown: second })
    await waitFor(() => expect(workers).toHaveLength(1))

    expect(workers[0].postMessage).toHaveBeenCalledWith(expect.objectContaining({ beta: second.beta }))
  })
})
