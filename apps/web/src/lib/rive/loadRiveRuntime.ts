export type RiveRuntime = typeof import('./runtime')

let pending: Promise<RiveRuntime> | null = null

/** The runtime module, fetched once on the first moment that asks for it */
export function loadRiveRuntime(): Promise<RiveRuntime> {
  pending ??= import('./runtime')
  return pending
}
