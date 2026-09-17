import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { clearHistory } from '@/stores/wallHistory'
import { useEditor } from '../useEditor'

describe('editor file and history actions', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
    clearHistory()
  })
  afterEach(cleanup)

  it.each(['New', 'Load', 'Save'] as const)('opens and closes %s without replacing the draft', async (action) => {
    const { result } = renderHook(useEditor)
    await act(async () => {})
    const draft = useWallStore.getState().wall

    act(() => result.current[`open${action}`]())

    expect(result.current.library).toBe(action.toLowerCase())
    expect(useWallStore.getState().wall).toBe(draft)
    act(() => result.current.closeLibrary())
    expect(result.current.library).toBeNull()
    expect(useWallStore.getState().wall).toBe(draft)
  })

  it('exposes live undo and redo for the same wall edited by the canvas', async () => {
    const { result } = renderHook(useEditor)
    await act(async () => {})
    const rootId = useWallStore.getState().wall.faces.rootId
    expect(result.current.canUndo).toBe(false)

    act(() => useWallStore.getState().addHold(rootId, 100, 100))
    expect(result.current.canUndo).toBe(true)
    act(() => result.current.undo())
    expect(useWallStore.getState().wall.holds).toHaveLength(0)
    expect(result.current.canRedo).toBe(true)
    act(() => result.current.redo())
    expect(useWallStore.getState().wall.holds).toHaveLength(1)
  })
})
