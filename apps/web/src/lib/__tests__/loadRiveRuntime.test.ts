import { expect, it, vi } from 'vitest'

const runtimeEvaluated = vi.fn()

vi.mock('../rive/runtime', () => {
  runtimeEvaluated()
  return { Rive: class {}, Layout: class {}, Fit: { Contain: 'contain', Cover: 'cover' } }
})

it('does not load the runtime until a moment asks for it', async () => {
  await import('../rive/loadRiveRuntime')

  expect(runtimeEvaluated).not.toHaveBeenCalled()
})

it('loads the runtime once, however many moments ask', async () => {
  const { loadRiveRuntime } = await import('../rive/loadRiveRuntime')

  const [first, second] = await Promise.all([loadRiveRuntime(), loadRiveRuntime()])

  expect(first).toBe(second)
  expect(runtimeEvaluated).toHaveBeenCalledTimes(1)
})
