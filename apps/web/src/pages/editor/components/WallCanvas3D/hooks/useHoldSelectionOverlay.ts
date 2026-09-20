import { useState } from 'react'
import type { HoldSelectionRectangle } from './useHoldBoxSelection'

export function useHoldSelectionOverlay() {
  const [rectangle, setRectangle] = useState<HoldSelectionRectangle | null>(null)
  return { rectangle, setRectangle }
}
