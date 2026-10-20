import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { useUnavailableReasonStore } from '@/stores/unavailableReason'
import { redo, undo } from '@/stores/wallHistory'
import {
  KEYBOARD_SHORTCUTS,
  NUDGE_DISTANCE,
  NUDGE_DISTANCE_SHIFT,
} from '../constants/editor3d'
import { ownsKeys } from '../utils/keyTargets'
import { resizeOutcomeReason, resizeStepsFor } from '../utils/resizeReason'

/**
 * Handles all keyboard shortcuts for the wall editor:
 * - Cmd/Ctrl+Z: undo; with Shift, or as Ctrl+Y: redo
 * - R: rotate selected hold 45°
 * - + and -: grow or shrink every selected hold one step (ADR-019)
 * - Delete/Backspace: remove selected hold
 * - Escape: deselect
 * - F: frame the whole wall straight on
 * - WASD/Arrows: nudge selected hold (Shift = larger nudge)
 */
export function useEditorKeyboard() {
  const wall = useWallStore((state) => state.wall)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const editorMode = useWallStore((state) => state.editorMode)
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const removeHolds = useWallStore((state) => state.removeHolds)
  const moveHold = useWallStore((state) => state.moveHold)
  const rotateHolds = useWallStore((state) => state.rotateHolds)
  const selectHold = useWallStore((state) => state.selectHold)
  const selectFace = useWallStore((state) => state.selectFace)
  const resizeHolds = useWallStore((state) => state.resizeHolds)
  const { t } = useTranslation()

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      /* A text field owns its own keys, its undo included */
      if (ownsKeys(e.target)) return

      if ((e.metaKey || e.ctrlKey) && KEYBOARD_SHORTCUTS.UNDO.includes(e.key)) {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }

      if (e.ctrlKey && KEYBOARD_SHORTCUTS.REDO.includes(e.key)) {
        e.preventDefault()
        redo()
        return
      }

      /* Escape drops a seam being drawn before it closes anything else */
      if (KEYBOARD_SHORTCUTS.DESELECT.includes(e.key) && useWallStore.getState().drawnSeam) {
        e.preventDefault()
        useWallStore.getState().cancelSeam()
        return
      }

      /* Escape closes whatever popover is open, which is the keyboard's version
         of clicking empty canvas */
      if (KEYBOARD_SHORTCUTS.DESELECT.includes(e.key) && (selectedHoldIds.length || selectedFaceId)) {
        e.preventDefault()
        selectHold(null)
        selectFace(null)
        return
      }

      /* Cmd+R, Cmd+S, Cmd+A and the like belong to the browser */
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (KEYBOARD_SHORTCUTS.FRAME_WALL.includes(e.key)) {
        e.preventDefault()
        useWallStore.getState().requestCamera('frameWall')
        return
      }

      if (!selectedHoldIds.length) return

      if (KEYBOARD_SHORTCUTS.DELETE_HOLD.includes(e.key)) {
        e.preventDefault()
        removeHolds(selectedHoldIds)
        return
      }

      if (KEYBOARD_SHORTCUTS.ROTATE_HOLD.includes(e.key)) {
        e.preventDefault()
        rotateHolds(selectedHoldIds)
        return
      }

      const resizeSteps = resizeStepsFor(e.key)
      if (resizeSteps !== 0) {
        e.preventDefault()
        /* A key either resizes or is refused, and a refusal says why in the rail's hint line */
        const reason = resizeOutcomeReason(resizeHolds(selectedHoldIds, resizeSteps), t)
        if (reason) useUnavailableReasonStore.getState().explain('rail', reason)
        return
      }

      if (selectedHoldIds.length !== 1 || editorMode === 'select') return
      const selectedHoldId = selectedHoldIds[0]

      const nudge = e.shiftKey ? NUDGE_DISTANCE_SHIFT : NUDGE_DISTANCE
      const hold = wall.holds.find((h) => h.id === selectedHoldId)
      if (!hold) return

      let dx = 0
      let dy = 0
      if (KEYBOARD_SHORTCUTS.NUDGE_UP.includes(e.key)) dy = nudge
      else if (KEYBOARD_SHORTCUTS.NUDGE_DOWN.includes(e.key)) dy = -nudge
      else if (KEYBOARD_SHORTCUTS.NUDGE_LEFT.includes(e.key)) dx = -nudge
      else if (KEYBOARD_SHORTCUTS.NUDGE_RIGHT.includes(e.key)) dx = nudge
      else return

      e.preventDefault()
      moveHold(selectedHoldId, hold.u + dx, hold.v + dy)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    selectedHoldIds,
    editorMode,
    selectedFaceId,
    removeHolds,
    moveHold,
    rotateHolds,
    resizeHolds,
    selectHold,
    selectFace,
    wall.holds,
    t,
  ])
}
