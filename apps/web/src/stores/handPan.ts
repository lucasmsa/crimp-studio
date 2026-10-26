import { create } from 'zustand'
import { HAND_PAN_IDLE, stepHandPan, type HandPanEvent, type HandPanState } from '@/pages/editor/components/WallCanvas3D/utils/handPan'

interface HandPanStore extends HandPanState {
  dispatch: (event: HandPanEvent) => void
}

/**
 * Out of the wall store, as the selection box is: pressing Space must not
 * re-render the wall or touch undo history. Read with getState by the gestures
 * the hand overrides.
 */
export const useHandPanStore = create<HandPanStore>()((set, get) => ({
  ...HAND_PAN_IDLE,
  dispatch: (event) => {
    const { space, drag, panned } = get()
    const next = stepHandPan({ space, drag, panned }, event)
    if (next.space !== space || next.drag !== drag || next.panned !== panned) set(next)
  },
}))
