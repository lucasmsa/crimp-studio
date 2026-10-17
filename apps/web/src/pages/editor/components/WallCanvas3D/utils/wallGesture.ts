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

/**
 * What a press on the canvas starts when the selection gesture owns it:
 * a box, a carry of the selection, or a carry of the one hold pressed, which
 * becomes the selection
 */
export type SelectionGesture = 'rectangle' | 'moveGroup' | 'moveHold'

/** What is under the press: a selected hold, any other hold, or bare wall */
export type PressTarget = 'selected' | 'other' | null

interface SelectionGestureOptions {
  mode: EditorMode
  shiftKey: boolean
  /** Cmd on a Mac, Ctrl elsewhere: the press adds to the selection instead of replacing it */
  additive?: boolean
  selectedCount: number
  pressed?: PressTarget
}

/**
 * Whether a press draws a selection box, carries holds, or is left to the
 * armed tool. Shift always draws a box, in Select and in Place Holds alike, so
 * a box is one key away without changing tools, and Cmd/Ctrl always builds on
 * the selection. Otherwise a press grabs what it lands on: a selected hold
 * carries the selection, another hold is carried alone, and bare wall draws a
 * new box. Place Holds keeps its own presses (a tap there places a hold, and
 * one hold drags itself), handing over only a group carried from one of its
 * holds.
 */
export function resolveSelectionGesture({ mode, shiftKey, additive = false, selectedCount, pressed = null }: SelectionGestureOptions): SelectionGesture | null {
  if (mode !== 'select' && mode !== 'holds') return null
  if (shiftKey || additive) return 'rectangle'
  if (mode === 'holds') return selectedCount > 1 && pressed === 'selected' ? 'moveGroup' : null
  if (selectedCount === 0 || pressed === null) return 'rectangle'
  return pressed === 'selected' ? 'moveGroup' : 'moveHold'
}

const GESTURE_CURSORS: Record<SelectionGesture, string> = { rectangle: 'crosshair', moveGroup: 'grab', moveHold: 'grab' }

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
