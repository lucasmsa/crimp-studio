import { create } from 'zustand'

/** How long a pressed unavailable control's reason stays up, in ms */
export const UNAVAILABLE_REASON_MS = 4000

/** The chrome surfaces that show a reason next to their own controls */
export type ReasonSurface = 'rail' | 'hold' | 'panel'

interface UnavailableReasonState {
  reason: { surface: ReasonSurface; text: string } | null
  explain: (surface: ReasonSurface, text: string) => void
  /** Takes a reason down early, if nothing newer has replaced it: a hover preview ends with the hover */
  withdraw: (surface: ReasonSurface, text: string) => void
}

let clearTimer: ReturnType<typeof setTimeout> | undefined

/**
 * Why the control just pressed cannot be used. Hover shows the same text as a
 * tooltip; touch has no hover, so a press writes it beside the control instead
 * (ADR-008). One reason at a time: a newer press replaces it and restarts the clock.
 */
export const useUnavailableReasonStore = create<UnavailableReasonState>()((set, get) => ({
  reason: null,
  explain: (surface, text) => {
    clearTimeout(clearTimer)
    set({ reason: { surface, text } })
    clearTimer = setTimeout(() => set({ reason: null }), UNAVAILABLE_REASON_MS)
  },
  withdraw: (surface, text) => {
    const { reason } = get()
    if (reason?.surface !== surface || reason.text !== text) return
    clearTimeout(clearTimer)
    set({ reason: null })
  },
}))
