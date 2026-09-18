import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { wallStorage } from '@/lib/walls'
import { useWallPersistence } from '../useWallPersistence'

describe('shaped wall autosave', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall(createDefaultWall())
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    localStorage.clear()
  })

  it('writes the committed shape after settling and restores it on remount', async () => {
    const { unmount } = renderHook(useWallPersistence)
    await act(async () => {})
    const store = useWallStore.getState()
    const faceId = store.wall.faces.rootId
    const shape = { depth: 100, taper: 0.6, tilt: 10 }
    act(() => {
      store.beginShape(faceId)
      store.previewShape(shape)
    })
    await act(async () => vi.advanceTimersByTimeAsync(600))
    expect(localStorage.getItem('crimp.wall.current')).toBeNull()

    act(() => store.commitShape())
    await act(async () => vi.advanceTimersByTimeAsync(399))
    expect(localStorage.getItem('crimp.wall.current')).toBeNull()
    await act(async () => vi.advanceTimersByTimeAsync(1))
    const saved = await wallStorage.readCurrent()
    expect(saved.ok).toBe(true)
    if (!saved.ok) throw new Error(saved.reason)
    expect(saved.document.wall.faces.byId[faceId].shape).toMatchObject(shape)

    unmount()
    useWallStore.getState().replaceWall(createDefaultWall())
    renderHook(useWallPersistence)
    await act(async () => {})
    expect(useWallStore.getState().wall.faces.byId[faceId].shape).toMatchObject(shape)
  })

  it('does not replace the saved shape with an invalid or cancelled preview', async () => {
    renderHook(useWallPersistence)
    await act(async () => {})
    const store = useWallStore.getState()
    const faceId = store.wall.faces.rootId
    act(() => {
      store.beginShape(faceId)
      store.previewShape({ depth: 100, taper: 0.6, tilt: 10 })
      store.commitShape()
    })
    await act(async () => vi.advanceTimersByTimeAsync(400))
    const saved = localStorage.getItem('crimp.wall.current')
    expect(saved).not.toBeNull()

    act(() => {
      store.beginShape(faceId)
      store.previewShape({ depth: 100, taper: -1, tilt: 10 })
      store.commitShape()
      store.beginShape(faceId)
      store.previewShape({ depth: 120, taper: 0.7, tilt: 10 })
      store.cancelShape()
    })
    await act(async () => vi.advanceTimersByTimeAsync(600))
    expect(localStorage.getItem('crimp.wall.current')).toBe(saved)
  })
})
