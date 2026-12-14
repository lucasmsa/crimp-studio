import { generateSolved, type GenerateRequest, type GenerateSolvedResult } from '@crimp-studio/route-gen'

export interface GenerateMessage {
  id: number
  request: GenerateRequest
}

export type GenerateReply = { id: number } & ({ progress: number } | { result: GenerateSolvedResult })

/* The search and solver run for seconds; off the main thread the wall keeps drawing */
self.onmessage = (event: MessageEvent<GenerateMessage>) => {
  const { id, request } = event.data
  const post = (reply: GenerateReply) => self.postMessage(reply)
  post({ id, result: generateSolved(request, { onProgress: (progress) => post({ id, progress }) }) })
}
