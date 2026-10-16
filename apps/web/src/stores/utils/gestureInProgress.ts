import type { WallState } from '../wallStore'

/** A hold carried, a seam drawn or a shape previewed: the editor is mid-drag */
export function gestureInProgress(state: Pick<WallState, 'heldHolds' | 'drawnSeam' | 'shapePreview'>): boolean {
  return state.heldHolds.length > 0 || state.drawnSeam !== null || state.shapePreview !== null
}
