import { create } from 'zustand'
import type { SelectionRectangle } from '@/pages/editor/components/WallCanvas3D/utils/holdBoxSelection'

interface SelectionRectangleState {
  /** The box a Select drag is drawing, in canvas pixels; null when none is */
  rectangle: SelectionRectangle | null
  setRectangle: (rectangle: SelectionRectangle | null) => void
}

/**
 * Kept out of React state and out of the wall store: it changes on every pointer
 * move, and only the overlay that draws it should re-render. Held in component
 * state it re-rendered the Canvas and the whole wall each move (performance audit 2).
 */
export const useSelectionRectangleStore = create<SelectionRectangleState>()((set) => ({
  rectangle: null,
  setRectangle: (rectangle) => set({ rectangle }),
}))
