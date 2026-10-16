import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { signatureOf, wallStorage } from '@/lib/walls'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useWallLibraryStore } from '@/stores/wallLibrary'
import { clearHistory } from '@/stores/wallHistory'
import { useWallLibrary } from '../useWallLibrary'

describe('the saved stamp follows the storage write, not the click', () => {
  beforeEach(() => {
    localStorage.clear()
    useWallStore.getState().replaceWall({ ...createDefaultWall(), id: 'draft', name: 'Cave Project' })
    clearHistory()
    useWallLibraryStore.setState({ savedSignature: signatureOf(useWallStore.getState().wall), lastWrite: null })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('records a library write once the storage write has resolved', async () => {
    let finish: (value: Awaited<ReturnType<typeof wallStorage.write>>) => void = () => {}
    const real = wallStorage.write.bind(wallStorage)
    vi.spyOn(wallStorage, 'write').mockImplementationOnce(async (document) => {
      const result = await real(document)
      return new Promise((resolve) => { finish = () => resolve(result) })
    })
    const { result } = renderHook(() => useWallLibrary(vi.fn(), 'save'))
    await act(async () => {})

    let saving: Promise<void> = Promise.resolve()
    await act(async () => { saving = result.current.save(null) })
    expect(useWallLibraryStore.getState().lastWrite).toBeNull()

    await act(async () => { finish({ ok: true }); await saving })
    expect(useWallLibraryStore.getState().lastWrite).not.toBeNull()
  })

  it('records nothing when the storage write fails', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw Object.assign(new Error('Storage write failed'), { name: 'QuotaExceededError' })
    })
    const { result } = renderHook(() => useWallLibrary(vi.fn(), 'save'))
    await act(async () => {})

    await act(async () => result.current.save(null))

    expect(result.current.problem).toBe('full')
    expect(useWallLibraryStore.getState().lastWrite).toBeNull()
  })
})
