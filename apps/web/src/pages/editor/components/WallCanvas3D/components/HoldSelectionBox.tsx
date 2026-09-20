import { normalizeSelectionRectangle } from '../utils/holdBoxSelection'
import type { HoldSelectionRectangle } from '../hooks/useHoldBoxSelection'

export function HoldSelectionBox({ rectangle }: { rectangle: HoldSelectionRectangle | null }) {
  if (!rectangle) return null
  return (
    <div
      data-testid="hold-selection-box"
      aria-hidden="true"
      className="pointer-events-none absolute z-10 border-2 border-primary bg-primary/15"
      style={normalizeSelectionRectangle(rectangle)}
    />
  )
}
