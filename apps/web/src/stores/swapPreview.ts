import { create } from 'zustand'

interface SwapPreviewStore {
  /** Holds a hovered model or family would take off their volume (ADR-018) */
  droppingHoldIds: string[]
  show: (ids: string[]) => void
  clear: () => void
}

/**
 * Out of the wall store, as the selection box is: hovering a card option must
 * not touch the wall or its undo history. The scene reads it to tint the
 * holds that would come off.
 */
export const useSwapPreviewStore = create<SwapPreviewStore>()((set, get) => ({
  droppingHoldIds: [],
  show: (ids) => {
    const current = get().droppingHoldIds
    if (current.length === ids.length && current.every((id, index) => id === ids[index])) return
    set({ droppingHoldIds: ids })
  },
  clear: () => {
    if (get().droppingHoldIds.length) set({ droppingHoldIds: [] })
  },
}))
