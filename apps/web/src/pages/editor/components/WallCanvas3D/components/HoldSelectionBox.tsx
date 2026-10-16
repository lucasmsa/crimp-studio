import { normalizeSelectionRectangle } from '../utils/holdBoxSelection'
import { useSelectionRectangleStore } from '@/stores/selectionRectangle'

/** The Select drag's box, drawn over the canvas; the only thing that re-renders as it grows */
export function HoldSelectionBox() {
  const rectangle = useSelectionRectangleStore((state) => state.rectangle)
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
