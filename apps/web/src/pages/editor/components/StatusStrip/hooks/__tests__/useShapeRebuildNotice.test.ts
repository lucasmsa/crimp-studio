import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import '@/i18n'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { useShapeRebuildNotice } from '../useShapeRebuildNotice'

describe('useShapeRebuildNotice', () => {
  beforeEach(() => useWallLibraryStore.getState().noteRebuiltShapes(0))

  it('stays hidden when the loaded wall kept every shape', () => {
    const { result } = renderHook(() => useShapeRebuildNotice())

    expect(result.current.visible).toBe(false)
  })

  it('says how many shapes changed until dismissed', () => {
    act(() => useWallLibraryStore.getState().noteRebuiltShapes(2))
    const { result } = renderHook(() => useShapeRebuildNotice())

    expect(result.current.visible).toBe(true)
    expect(result.current.message).toBe('2 shapes changed to fit the box rules')

    act(() => result.current.dismiss())

    expect(result.current.visible).toBe(false)
  })
})
