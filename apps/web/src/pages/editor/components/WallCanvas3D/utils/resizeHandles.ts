import type { WallState } from '@/stores/wallStore'
import type { ScreenDisc } from './selectionFrame'

export const HANDLE_CORNERS = ['nw', 'ne', 'se', 'sw'] as const

export type HandleCorner = (typeof HANDLE_CORNERS)[number]

export interface ScreenPoint {
  x: number
  y: number
}

const CORNER_SIGNS: Record<HandleCorner, [number, number]> = {
  nw: [-1, -1],
  ne: [1, -1],
  se: [1, 1],
  sw: [-1, 1],
}

/** Where a handle sits: a corner of the square around the hold's reach on screen, padded */
export function handlePosition(hold: ScreenDisc, corner: HandleCorner, paddingPx: number): ScreenPoint {
  const [sx, sy] = CORNER_SIGNS[corner]
  const half = hold.r + paddingPx
  return { x: hold.x + sx * half, y: hold.y + sy * half }
}

/**
 * The size a handle drag asks for: the hold's size when the drag began, scaled
 * by how much farther from the hold's middle the pointer is now than it was
 * then, so the corner stays near the pointer as the hold grows around its middle
 */
export function draggedSize(startSize: number, middle: ScreenPoint, start: ScreenPoint, pointer: ScreenPoint): number {
  const from = Math.hypot(start.x - middle.x, start.y - middle.y)
  if (from === 0) return startSize
  return startSize * (Math.hypot(pointer.x - middle.x, pointer.y - middle.y) / from)
}

/** The cursor that says which way a corner pulls */
export function handleCursor(corner: HandleCorner): 'nwse-resize' | 'nesw-resize' {
  return corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize'
}

/**
 * Handles show on one selected hold that is standing still: a group resizes by
 * keys, and a hold being carried or leaving has nothing to resize (ADR-019)
 */
export function showsResizeHandles(state: Pick<WallState, 'selectedHoldIds' | 'editorMode' | 'heldHolds' | 'deletingHoldIds'>): boolean {
  const [id, ...rest] = state.selectedHoldIds
  return id !== undefined && rest.length === 0 &&
    (state.editorMode === 'holds' || state.editorMode === 'select') &&
    state.heldHolds.length === 0 && !state.deletingHoldIds.includes(id)
}
