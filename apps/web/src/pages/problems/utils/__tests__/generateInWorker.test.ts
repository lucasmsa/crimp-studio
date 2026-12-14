import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GenerateRequest } from '@crimp-studio/route-gen'
import { cancelGeneration, generateInWorker } from '../generateInWorker'

class FakeWorker {
  static made: FakeWorker[] = []
  onmessage?: (event: { data: unknown }) => void
  onerror?: (event: unknown) => void
  terminate = vi.fn()
  postMessage = vi.fn()
  constructor() { FakeWorker.made.push(this) }
}

const request = {} as GenerateRequest
const sent = (worker: FakeWorker) => worker.postMessage.mock.lastCall![0].id as number

describe('generateInWorker', () => {
  vi.stubGlobal('Worker', FakeWorker)
  afterEach(() => {
    cancelGeneration()
    FakeWorker.made = []
  })

  it('reports progress, then answers with the result', async () => {
    const onProgress = vi.fn()
    const run = generateInWorker(request, onProgress)
    const [worker] = FakeWorker.made

    worker.onmessage!({ data: { id: sent(worker), progress: 0.5 } })
    worker.onmessage!({ data: { id: sent(worker), result: { ok: true } } })

    await expect(run).resolves.toEqual({ ok: true })
    expect(onProgress).toHaveBeenCalledWith(0.5)
  })

  it('ends the worker on cancel and starts a new one for the next run', () => {
    void generateInWorker(request, vi.fn())
    cancelGeneration()
    void generateInWorker(request, vi.fn())

    expect(FakeWorker.made).toHaveLength(2)
    expect(FakeWorker.made[0].terminate).toHaveBeenCalled()
  })

  it('fails the run when the worker itself fails', async () => {
    const run = generateInWorker(request, vi.fn())

    FakeWorker.made[0].onerror!(new Error('boom'))

    await expect(run).rejects.toThrow('boom')
  })
})
