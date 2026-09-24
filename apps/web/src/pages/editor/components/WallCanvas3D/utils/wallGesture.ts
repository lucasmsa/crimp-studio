import type { EditorMode } from '@/stores/wallStore'

export type WallTapAction = 'deselectHold' | 'selectFace' | 'place'

interface WallTapOptions {
  mode: EditorMode
  selectedHoldIds: string[]
  /** The face under the pointer */
  hitFaceId: string
}

/**
 * What a tap on a panel does. The mode picker decides rather than the click
 * history: aiming at a panel and aiming at the wall surface are different
 * intentions, and inferring them from click order made the first click on
 * every panel do something other than what it looked like. With a blade or
 * trim armed a tap that drew no seam still picks the panel, so the bend
 * controls stay one tap away.
 */
export function resolveWallTap({ mode, selectedHoldIds }: WallTapOptions): WallTapAction {
  if (mode !== 'holds') return 'selectFace'
  if (selectedHoldIds.length) return 'deselectHold'
  return 'place'
}

/** What a press on the canvas starts when the selection gesture owns it */
export type SelectionGesture = 'rectangle' | 'moveGroup'

interface SelectionGestureOptions {
  mode: EditorMode
  shiftKey: boolean
  selectedCount: number
}

/**
 * Whether a press draws a selection box, carries the selected holds, or is
 * left to the armed tool. Shift always draws a box, in Select and in Place
 * Holds alike, so a box is one key away without changing tools. With holds
 * selected in Select the whole canvas is a handle for them; Place Holds only
 * hands its presses over once there is a group, since one selected hold keeps
 * its own drag there.
 */
export function resolveSelectionGesture({ mode, shiftKey, selectedCount }: SelectionGestureOptions): SelectionGesture | null {
  if (mode === 'select') return shiftKey || selectedCount === 0 ? 'rectangle' : 'moveGroup'
  if (mode !== 'holds') return null
  if (shiftKey) return 'rectangle'
  return selectedCount > 1 ? 'moveGroup' : null
}

const GESTURE_CURSORS: Record<SelectionGesture, string> = { rectangle: 'crosshair', moveGroup: 'grab' }

/** The canvas cursor for a gesture; empty hands the cursor back to the page */
export function selectionGestureCursor(gesture: SelectionGesture | null): string {
  return gesture ? GESTURE_CURSORS[gesture] : ''
}

/** What a tap leaves selected: a tap inside the selection keeps it, anything else replaces it */
export function tapSelection(hitId: string | null, selectedIds: string[]): string[] {
  if (hitId && selectedIds.includes(hitId)) return selectedIds
  return hitId ? [hitId] : []
}
