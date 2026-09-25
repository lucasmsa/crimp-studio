import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { signatureOf, toDocument, wallStorage } from '@/lib/walls'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { useWallSaveState } from '../useWallSaveState'

async function saveWall() {
  const wall = useWallStore.getState().wall
  await wallStorage.write(toDocument(wall, wall.name, '2026-09-25T10:00:00.000Z'))
  useWallLibraryStore.getState().markSaved(signatureOf(wall))
}

describe('useWallSaveState', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall({ ...createDefaultWall(), id: 'cave', name: 'Cave Project' })
    useWallLibraryStore.getState().markSaved(signatureOf(useWallStore.getState().wall))
  })
  afterEach(() => localStorage.clear())

  it('names the wall and says it is not saved before the first save', async () => {
    const { result } = renderHook(() => useWallSaveState())

    await waitFor(() => expect(result.current).toEqual({ name: 'Cave Project', saved: false }))
  })

  it('says saved once the library holds the wall as it is', async () => {
    const { result } = renderHook(() => useWallSaveState())

    await act(saveWall)

    await waitFor(() => expect(result.current.saved).toBe(true))
  })

  it('goes back to unsaved after the next edit', async () => {
    await saveWall()
    const { result } = renderHook(() => useWallSaveState())
    await waitFor(() => expect(result.current.saved).toBe(true))

    act(() => useWallStore.getState().addHold(useWallStore.getState().wall.faces.rootId, 100, 100))

    await waitFor(() => expect(result.current.saved).toBe(false))
  })
})
