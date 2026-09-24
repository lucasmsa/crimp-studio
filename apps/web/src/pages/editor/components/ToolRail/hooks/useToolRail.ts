import { useCallback, useState } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { EDITOR_TOOLS } from '../config/tools'

/** Collapsed or not outlives the session, so the rail opens the way it was left */
const RAIL_COLLAPSED_KEY = 'crimp.editor.railCollapsed'

export function useToolRail() {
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
  const showSelectHint = editorMode === 'select' && !hasSelection

  return {
    editorMode, tools, showPlacementOptions, showSelectHint, collapsed, toggleCollapsed, clearHolds, mobileOptionsOpen,
    toggleMobileOptions: () => setMobileOptionsOpen((open) => !open),
  }
}
