import type { GenerateRequest, GenerateSolvedResult } from '@crimp-studio/route-gen'
import type { GenerateMessage, GenerateReply } from './generate.worker'

interface Pending {
  resolve: (result: GenerateSolvedResult) => void
  reject: (error: unknown) => void
  onProgress: (fraction: number) => void
}

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, Pending>()

function generatorWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<GenerateReply>) => {
    const run = pending.get(data.id)
    if (!run) return
    if ('progress' in data) return run.onProgress(data.progress)
    pending.delete(data.id)
    run.resolve(data.result)
  }
  worker.onerror = (event) => {
    const runs = [...pending.values()]
    cancelGeneration()
    runs.forEach((run) => run.reject(event))
  }
  return worker
}

/** Runs the generator in one shared worker; replies match requests by id */
export function generateInWorker(request: GenerateRequest, onProgress: (fraction: number) => void): Promise<GenerateSolvedResult> {
  const id = nextId++
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onProgress })
    const message: GenerateMessage = { id, request }
    generatorWorker().postMessage(message)
  })
}

/** The search is synchronous and reads no messages, so only ending the worker stops it */
export function cancelGeneration(): void {
  worker?.terminate()
  worker = null
  pending.clear()
}
