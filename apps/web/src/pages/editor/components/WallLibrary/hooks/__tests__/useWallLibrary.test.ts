import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fromDocument, signatureOf, toDocument, wallStorage } from '@/lib/walls'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { clearHistory } from '@/stores/wallHistory'
import { useWallLibrary } from '../useWallLibrary'

describe('wall library pending actions', () => {
  beforeEach(async () => {
    localStorage.clear()
    useWallStore.getState().replaceWall({ ...createDefaultWall(), id: 'draft', name: 'Cave Project' })
    clearHistory()
    const wall = useWallStore.getState().wall
    useWallLibraryStore.getState().markSaved(signatureOf(wall))
    await wallStorage.write(toDocument(wall, wall.name, '2026-09-15T10:00:00.000Z'))
    useWallStore.getState().addHold(wall.faces.rootId, 100, 100)
    const draft = useWallStore.getState().wall
    await wallStorage.writeCurrent(toDocument(draft, draft.name, '2026-09-15T10:01:00.000Z'))
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('picks a saved slot for overwrite in save mode', async () => {
    const onClose = vi.fn()
    const { result } = renderHook(() => useWallLibrary(onClose, 'save'))
    await act(async () => {})
    const wallBefore = useWallStore.getState().wall

    await act(async () => result.current.pick(result.current.saved[0]))

    const stored = await wallStorage.read(wallBefore.id)
    expect(stored.ok).toBe(true)
    if (!stored.ok) throw new Error('Selected save slot must be readable')
    expect(signatureOf(fromDocument(stored.document))).toBe(signatureOf(wallBefore))
    expect(onClose).toHaveBeenCalledOnce()
    expect(result.current.pending).toBeNull()
  })

  it('picks a saved slot for loading with confirmation in load mode', async () => {
    const onClose = vi.fn()
    const { result } = renderHook(() => useWallLibrary(onClose, 'load'))
    await act(async () => {})
    const entry = result.current.saved[0]
    const wallBefore = useWallStore.getState().wall

    await act(async () => result.current.pick(entry))

    expect(result.current.pending).toEqual({ kind: 'load', entry })
    expect(useWallStore.getState().wall).toBe(wallBefore)
    expect(onClose).not.toHaveBeenCalled()
  })

  it.each([
    ['QuotaExceededError', 'full'],
    ['SecurityError', 'unavailable'],
  ] as const)('keeps the confirmation after %s and retries the save before starting fresh', async (errorName, reason) => {
    const onClose = vi.fn()
    const { result } = renderHook(() => useWallLibrary(onClose, 'new'))
    await act(async () => {})
    const wallBefore = useWallStore.getState().wall
    const historyBefore = useWallStore.temporal.getState().pastStates
    const signatureBefore = useWallLibraryStore.getState().savedSignature
    const savedBefore = localStorage.getItem('crimp.wall.draft')
    const currentBefore = localStorage.getItem('crimp.wall.current')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw Object.assign(new Error('Storage write failed'), { name: errorName })
    })

    await act(async () => result.current.savePendingFirst())

    expect(result.current.problem).toBe(reason)
    expect(result.current.pending).toEqual({ kind: 'new' })
    expect(onClose).not.toHaveBeenCalled()
    expect(useWallStore.getState().wall).toBe(wallBefore)
    expect(useWallStore.temporal.getState().pastStates).toBe(historyBefore)
    expect(useWallLibraryStore.getState().savedSignature).toBe(signatureBefore)
    expect(localStorage.getItem('crimp.wall.draft')).toBe(savedBefore)
    expect(localStorage.getItem('crimp.wall.current')).toBe(currentBefore)

    await act(async () => result.current.savePendingFirst())

    const stored = await wallStorage.read(wallBefore.id)
    expect(stored.ok).toBe(true)
    if (!stored.ok) throw new Error('Retried save must be readable')
    expect(stored.document.name).toBe(wallBefore.name)
    expect(signatureOf(fromDocument(stored.document))).toBe(signatureOf(wallBefore))
    expect(await wallStorage.list()).toHaveLength(1)
    expect(useWallStore.getState().wall.id).not.toBe(wallBefore.id)
    expect(useWallStore.getState().wall.holds).toEqual([])
    expect(useWallStore.temporal.getState().pastStates).toEqual([])
    expect(result.current.pending).toBeNull()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('clears the shapes-changed notice when a new wall starts', async () => {
    useWallLibraryStore.getState().noteRebuiltShapes(1)
    const { result } = renderHook(() => useWallLibrary(vi.fn(), 'new'))
    await act(async () => {})

    await act(async () => result.current.savePendingFirst())

    expect(useWallStore.getState().wall.holds).toEqual([])
    expect(useWallLibraryStore.getState().rebuiltShapes).toBe(0)
  })

  it('allows cancel after a failed save without changing the working wall or saved slot', async () => {
    const onClose = vi.fn()
    const { result } = renderHook(() => useWallLibrary(onClose, 'new'))
    await act(async () => {})
    const stateBefore = useWallStore.getState()
    const historyBefore = useWallStore.temporal.getState().pastStates
    const savedBefore = localStorage.getItem('crimp.wall.draft')
    const currentBefore = localStorage.getItem('crimp.wall.current')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw Object.assign(new Error('Storage write failed'), { name: 'QuotaExceededError' })
    })

    await act(async () => result.current.savePendingFirst())

    expect(result.current.pending).toEqual({ kind: 'new' })
    act(() => result.current.cancelPending())
    expect(onClose).toHaveBeenCalledOnce()
    expect(useWallStore.getState()).toBe(stateBefore)
    expect(useWallStore.temporal.getState().pastStates).toBe(historyBefore)
    expect(localStorage.getItem('crimp.wall.draft')).toBe(savedBefore)
    expect(localStorage.getItem('crimp.wall.current')).toBe(currentBefore)
  })

  it.each(['confirmPending', 'savePendingFirst'] as const)('keeps a failed load available to retry after %s', async (action) => {
    const target = toDocument(createDefaultWall(), 'Other Wall', '2026-09-15T10:02:00.000Z', 'other')
    await wallStorage.write(target)
    const onClose = vi.fn()
    const { result } = renderHook(() => useWallLibrary(onClose, 'load'))
    await act(async () => {})
    const wallBefore = useWallStore.getState().wall
    await act(async () => result.current.load(target))
    vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
      throw new Error('Storage read failed')
    })

    await act(async () => result.current[action]())

    expect(result.current.problem).toBe('unreadable')
    expect(result.current.pending).toEqual({ kind: 'load', entry: target })
    expect(signatureOf(useWallStore.getState().wall)).toBe(signatureOf(wallBefore))
    expect(onClose).not.toHaveBeenCalled()

    await act(async () => result.current.confirmPending())

    expect(useWallStore.getState().wall.id).toBe(target.id)
    expect(useWallStore.getState().wall.name).toBe(target.name)
    expect(useWallStore.temporal.getState().pastStates).toEqual([])
    expect(result.current.pending).toBeNull()
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('whether the wall on screen is kept in the library', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall({ ...createDefaultWall(), id: 'draft', name: 'Cave Project' })
    clearHistory()
    useWallLibraryStore.getState().markSaved(signatureOf(useWallStore.getState().wall))
  })

  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('is not kept before it is saved, and kept right after', async () => {
    const before = renderHook(() => useWallLibrary(vi.fn(), 'new'))
    await act(async () => {})
    expect(before.result.current.kept).toBe(false)
    before.unmount()

    const saving = renderHook(() => useWallLibrary(vi.fn(), 'save'))
    await act(async () => {})
    await act(async () => saving.result.current.save(null))
    saving.unmount()

    const after = renderHook(() => useWallLibrary(vi.fn(), 'new'))
    await act(async () => {})
    expect(after.result.current.kept).toBe(true)
  })

  it('is not kept once the wall changes after the save', async () => {
    const saving = renderHook(() => useWallLibrary(vi.fn(), 'save'))
    await act(async () => {})
    await act(async () => saving.result.current.save(null))
    saving.unmount()
    act(() => useWallStore.getState().addHold(useWallStore.getState().wall.faces.rootId, 100, 100))

    const { result } = renderHook(() => useWallLibrary(vi.fn(), 'new'))
    await act(async () => {})

    expect(result.current.kept).toBe(false)
  })
})

