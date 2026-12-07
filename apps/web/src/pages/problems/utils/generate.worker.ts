import { generate, type GenerateRequest, type GenerateResult } from '@crimp-studio/route-gen'

export interface GenerateMessage {
  id: number
  request: GenerateRequest
}

export interface GenerateReply {
  id: number
  result: GenerateResult
}

/* The search runs hundreds of generations; off the main thread the wall keeps drawing */
self.onmessage = (event: MessageEvent<GenerateMessage>) => {
  const { id, request } = event.data
  const reply: GenerateReply = { id, result: generate(request) }
  self.postMessage(reply)
}
