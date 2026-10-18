import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import type { EditorMode } from '@/stores/wallStore'
import { EDITOR_TOOLS, TOOL_HINT_KEYS } from '../config/tools'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'

/** Collapsed or not outlives the session, so the rail opens the way it was left */
const RAIL_COLLAPSED_KEY = 'crimp.editor.railCollapsed'

export function useToolRail() {
  const { t } = useTranslation()
  const { reason } = useUnavailableReason('rail')
  const editorMode = useWallStore((state) => state.editorMode)
  const setEditorMode = useWallStore((state) => state.setEditorMode)
  const clearHolds = useWallStore((state) => state.clearHolds)
  const hasSelection = useWallStore((state) => state.selectedHoldIds.length > 0)
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem(RAIL_COLLAPSED_KEY) === 'true',
  )
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false)

  const toggleCollapsed = useCallback(() => {
    setCollapsed((previous) => {
      localStorage.setItem(RAIL_COLLAPSED_KEY, String(!previous))
      return !previous
    })
  }, [])

  const tools = EDITOR_TOOLS.map((tool) => ({
    ...tool,
    selected: tool.mode === editorMode,
    select: () => {
      setEditorMode(tool.mode)
      setMobileOptionsOpen(false)
    },
  }))

  /* In Select the hold options edit the group, so they only show once there is one */
  const showPlacementOptions = editorMode === 'holds' || (editorMode === 'select' && hasSelection)
  const hintKey = toolHintKey(editorMode, hasSelection)
  /* A pressed control's reason takes the hint line while it is up */
  const hint = reason ?? (hintKey ? t(hintKey) : null)

  return {
    editorMode, tools, showPlacementOptions, hint, collapsed, toggleCollapsed, clearHolds, mobileOptionsOpen,
    toggleMobileOptions: () => setMobileOptionsOpen((open) => !open),
  }
}

/* In Select the hint explains how to start a selection, so it goes once there is one */
function toolHintKey(mode: EditorMode, hasSelection: boolean): string | null {
  if (mode !== 'select') return TOOL_HINT_KEYS[mode] ?? null
  return hasSelection ? null : 'editor.selection.hint'
}

