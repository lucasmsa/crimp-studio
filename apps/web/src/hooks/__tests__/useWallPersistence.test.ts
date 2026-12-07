import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { wallStorage } from '@/lib/walls'
import { useWallLibraryStore } from '@/stores/wallLibrary'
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

  it('saves group movement only after release and restores all positions on remount', async () => {
    const { unmount } = renderHook(useWallPersistence)
    await act(async () => {})
    const store = useWallStore.getState()
    const faceId = store.wall.faces.rootId
    act(() => { store.addHold(faceId, 100, 200); store.addHold(faceId, 200, 200) })
    await act(async () => vi.advanceTimersByTimeAsync(400))
    const before = localStorage.getItem('crimp.wall.current')
    const positions = useWallStore.getState().wall.holds.map((hold) => ({ id: hold.id, faceId: faceId, u: hold.u, v: 250, onWall: true }))
    act(() => store.holdGroup(positions))
    await act(async () => vi.advanceTimersByTimeAsync(600))
    expect(localStorage.getItem('crimp.wall.current')).toBe(before)
    act(() => store.dropHold())
    await act(async () => vi.advanceTimersByTimeAsync(400))
    const saved = JSON.parse(localStorage.getItem('crimp.wall.current')!)
    expect(saved.wall.holds.map((hold: { v: number }) => hold.v)).toEqual([250, 250])
    expect(saved).not.toHaveProperty('heldHolds')
    expect(saved.wall).not.toHaveProperty('heldHolds')
    unmount()
    useWallStore.getState().replaceWall(createDefaultWall())
    renderHook(useWallPersistence)
    await act(async () => {})
    expect(useWallStore.getState().wall.holds.map((hold) => hold.v)).toEqual([250, 250])
  })

  it('writes the committed shape after settling and restores it on remount', async () => {
    const { unmount } = renderHook(useWallPersistence)
    await act(async () => {})
    const store = useWallStore.getState()
    const faceId = store.wall.faces.rootId
    const shape = { depth: -50, tilt: 0 }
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
      store.previewShape({ depth: -50, tilt: 0 })
      store.commitShape()
    })
    await act(async () => vi.advanceTimersByTimeAsync(400))
    const saved = localStorage.getItem('crimp.wall.current')
    expect(saved).not.toBeNull()

    act(() => {
      store.beginShape(faceId)
      store.previewShape({ depth: -50, tilt: 7 })
      store.commitShape()
      store.beginShape(faceId)
      store.previewShape({ depth: 40, tilt: 0 })
      store.cancelShape()
    })
    await act(async () => vi.advanceTimersByTimeAsync(600))
    expect(localStorage.getItem('crimp.wall.current')).toBe(saved)
  })

  it('keeps an edit not yet written when another page takes over the wall', async () => {
    const { unmount } = renderHook(useWallPersistence)
    await act(async () => {})
    const store = useWallStore.getState()
    const faceId = store.wall.faces.rootId
    act(() => store.addHold(faceId, 100, 200))
    await act(async () => vi.advanceTimersByTimeAsync(400))
    act(() => store.addHold(faceId, 200, 200))
    await act(async () => vi.advanceTimersByTimeAsync(100))

    unmount()
    renderHook(useWallPersistence)
    await act(async () => {})

    expect(useWallStore.getState().wall.holds).toHaveLength(2)
  })

  it('says how many shapes changed when it restores a wall saved before ADR-021', async () => {
    const faces = createDefaultWall().faces
    faces.byId[faces.rootId].shape = { depth: -200, taper: 0.46, tilt: 0 } as never
    localStorage.setItem('crimp.wall.current', JSON.stringify({
      version: 4, id: 'old', name: 'Old', savedAt: '2026-10-28T00:00:00.000Z', wall: { width: 400, height: 500, faces, holds: [] },
    }))
    useWallLibraryStore.getState().noteRebuiltShapes(0)

    renderHook(useWallPersistence)
    await act(async () => {})

    expect(useWallStore.getState().wall.faces.byId[faces.rootId].shape?.depth).toBe(-60)
    expect(useWallLibraryStore.getState().rebuiltShapes).toBe(1)
  })
})
