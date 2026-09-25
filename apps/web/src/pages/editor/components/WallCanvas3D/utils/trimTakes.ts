import type { DrawnSeam } from '@/stores/wallStore'

export interface TrimTakes {
  panels: number
  holds: number
}

/** What a clear trim takes with its offcut, or null when it takes nothing beyond the plywood */
export function trimTakes(drawn: DrawnSeam | null): TrimTakes | null {
  if (!drawn || drawn.tool !== 'trim' || !drawn.clear) return null
  const takes = { panels: drawn.leavingFaceIds.length, holds: drawn.leavingHoldIds.length }
  return takes.panels || takes.holds ? takes : null
}
