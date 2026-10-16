import type { EditorMode } from '@/stores/wallStore'
import { isPlacedSelection } from '../../../utils/placedSelection'

export type WallTapAction = 'deselectHold' | 'selectFace' | 'place'

interface WallTapOptions {
  mode: EditorMode
  selectedHoldIds: string[]
  /** The hold the last tap placed, which a placing tap moves on from */
  placedHoldId?: string | null
  /** The face under the pointer */
  hitFaceId: string
}

/**
 * What a tap on a panel does. The mode picker decides rather than the click
 * history: aiming at a panel and aiming at the wall surface are different
 * intentions, and inferring them from click order made the first click on
 * every panel do something other than what it looked like. With a blade or
 * trim armed a tap that drew no seam still picks the panel, so the bend
 * controls stay one tap away. A hold the last tap placed is selected only so
 * its card shows, so the next tap keeps placing rather than letting go of it.
 */
export function resolveWallTap({ mode, selectedHoldIds, placedHoldId = null }: WallTapOptions): WallTapAction {
  if (mode !== 'holds') return 'selectFace'
  if (isPlacedSelection(selectedHoldIds, placedHoldId)) return 'place'
  if (selectedHoldIds.length) return 'deselectHold'
  return 'place'
}

/** What a press on the canvas starts when the selection gesture owns it */
export type SelectionGesture = 'rectangle' | 'moveGroup'

interface SelectionGestureOptions {
  mode: EditorMode
  shiftKey: boolean
  /** Cmd on a Mac, Ctrl elsewhere: the press adds to the selection instead of replacing it */
  additive?: boolean
  selectedCount: number
}

/**
 * Whether a press draws a selection box, carries the selected holds, or is
 * left to the armed tool. Shift always draws a box, in Select and in Place
 * Holds alike, so a box is one key away without changing tools. With holds
 * selected in Select the whole canvas is a handle for them; Place Holds only
 * hands its presses over once there is a group, since one selected hold keeps
 * its own drag there. Cmd/Ctrl always builds on the selection, which is how
 * the scattered holds of one problem end up selected together.
 */
export function resolveSelectionGesture({ mode, shiftKey, additive = false, selectedCount }: SelectionGestureOptions): SelectionGesture | null {
  if (mode !== 'select' && mode !== 'holds') return null
  if (shiftKey || additive) return 'rectangle'
  if (mode === 'select') return selectedCount === 0 ? 'rectangle' : 'moveGroup'
  return selectedCount > 1 ? 'moveGroup' : null
}

const GESTURE_CURSORS: Record<SelectionGesture, string> = { rectangle: 'crosshair', moveGroup: 'grab' }

/** The canvas cursor for a gesture; empty hands the cursor back to the page */
export function selectionGestureCursor(gesture: SelectionGesture | null): string {
  return gesture ? GESTURE_CURSORS[gesture] : ''
}

/**
 * What a tap leaves selected: a tap inside the selection keeps it, anything
 * else replaces it. An additive tap toggles the hold and never clears.
 */
export function tapSelection(hitId: string | null, selectedIds: string[], additive = false): string[] {
  if (additive) return hitId ? toggled(selectedIds, hitId) : selectedIds
  if (hitId && selectedIds.includes(hitId)) return selectedIds
  return hitId ? [hitId] : []
}

/** What a box leaves selected: its holds, or its holds added to the selection */
export function boxSelection(boxIds: string[], selectedIds: string[], additive: boolean): string[] {
  if (!additive) return boxIds
  return [...selectedIds, ...boxIds.filter((id) => !selectedIds.includes(id))]
}

function toggled(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]
}
