import type { ReactNode } from 'react'
import { HoldInstanceContext, useHoldInstanceScope } from '../hooks/useHoldInstanceScope'

/** Holds rendered inside draw through instanced batches at this group's origin (performance audit 6) */
export function HoldInstanceScope({ children }: { children: ReactNode }) {
  const { root, batches } = useHoldInstanceScope()

  return (
    <HoldInstanceContext.Provider value={batches}>
      <primitive object={root} />
      {children}
    </HoldInstanceContext.Provider>
  )
}

/** Holds rendered inside draw as their own meshes, as a falling offcut's do */
export function NoHoldInstances({ children }: { children: ReactNode }) {
  return <HoldInstanceContext.Provider value={null}>{children}</HoldInstanceContext.Provider>
}
