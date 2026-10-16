import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { useWallStore } from '@/stores/wallStore'
import { STAMP_VISIBLE_MS } from '@/lib/rive/moments'
import { useEditorStamps } from '../useEditorStamps'

describe('useEditorStamps', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useWallLibraryStore.setState({ lastWrite: null })
    useWallStore.setState({ justCut: null })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays quiet for a save or a cut that happened before the editor mounted', () => {
    useWallLibraryStore.setState({ lastWrite: 1 })
    useWallStore.setState({ justCut: { faceId: 'f', at: 1 } })

    const { result } = renderHook(() => useEditorStamps())

    expect(result.current).toBeNull()
  })

  it('stamps saved when a library write lands, then clears', () => {
    const { result } = renderHook(() => useEditorStamps())

    act(() => useWallLibraryStore.getState().noteWrite())
    expect(result.current?.kind).toBe('saved')

    act(() => { vi.advanceTimersByTime(STAMP_VISIBLE_MS) })
    expect(result.current).toBeNull()
  })

  it('stamps cut when a blade cut commits', () => {
    const { result } = renderHook(() => useEditorStamps())

    act(() => useWallStore.setState({ justCut: { faceId: 'new', at: 2 } }))

    expect(result.current?.kind).toBe('cut')
  })

  it('gives each stamp its own id, so a second save replays it', () => {
    const { result } = renderHook(() => useEditorStamps())

    act(() => useWallLibraryStore.setState({ lastWrite: 10 }))
    const first = result.current?.id
    act(() => useWallLibraryStore.setState({ lastWrite: 20 }))

    expect(result.current?.id).not.toBe(first)
  })
})
