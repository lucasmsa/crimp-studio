/**
 * Two answers to "which edge is this panel turning about", built side by side
 * so they can be compared on the same wall and the loser deleted whole.
 *
 * Switched with `?bend=` on the editor URL: `hinge`, `drag`, `both` or `off`.
 * Each flag guards one block of code and nothing else reads it, so dropping an
 * answer is deleting its block and its entry here.
 */
export interface BendAffordances {
  /** The hinge and the way a positive bend turns are drawn on the wall */
  hinge: boolean
  /** Dragging a panel turns it about that hinge, live */
  drag: boolean
}

const PRESETS: Record<string, BendAffordances> = {
  off: { hinge: false, drag: false },
  hinge: { hinge: true, drag: false },
  drag: { hinge: false, drag: true },
  both: { hinge: true, drag: true },
}

const DEFAULT_PRESET = 'both'

/** Reads the preset out of a query string. Anything unrecognised gets the default */
export function resolveBendAffordances(search: string): BendAffordances {
  const asked = new URLSearchParams(search).get('bend')
  return (asked && PRESETS[asked]) || PRESETS[DEFAULT_PRESET]
}

/* Read once: the editor does not remount on a query change, and a flag that
   varied between two renders of the same session would be worse than useless */
export const BEND_AFFORDANCES = resolveBendAffordances(
  typeof window === 'undefined' ? '' : window.location.search,
)
