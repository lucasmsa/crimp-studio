import { useCallback, useState } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { EDITOR_TOOLS } from '../config/tools'

/** Collapsed or not outlives the session, so the rail opens the way it was left */
const RAIL_COLLAPSED_KEY = 'crimp.editor.railCollapsed'

export function useToolRail() {
  const editorMode = useWallStore((state) => state.editorMode)
  const setEditorMode = useWallStore((state) => state.setEditorMode)
  const clearHolds = useWallStore((state) => state.clearHolds)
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

  return {
    editorMode, tools, collapsed, toggleCollapsed, clearHolds, mobileOptionsOpen,
    toggleMobileOptions: () => setMobileOptionsOpen((open) => !open),
  }
}
