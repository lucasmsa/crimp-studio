import type { GenerateRequest, GenerateResult } from '@crimp-studio/route-gen'
import type { GenerateMessage, GenerateReply } from './generate.worker'

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, (result: GenerateResult) => void>()

function generatorWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<GenerateReply>) => {
    pending.get(event.data.id)?.(event.data.result)
    pending.delete(event.data.id)
  }
  return worker
}

/** Runs the generator in one shared worker; replies match requests by id */
export function generateInWorker(request: GenerateRequest): Promise<GenerateResult> {
  const id = nextId++
  return new Promise((resolve) => {
    pending.set(id, resolve)
    const message: GenerateMessage = { id, request }
    generatorWorker().postMessage(message)
  })
}
