import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useEmptyWallMoment } from '../useEmptyWallMoment'

describe('useEmptyWallMoment', () => {
  beforeEach(() => {
    useWallStore.getState().replaceWall(createDefaultWall())
  })

  it('shows on a wall with no holds, once the editor has loaded', () => {
    const { result, rerender } = renderHook(({ loaded }) => useEmptyWallMoment(loaded), { initialProps: { loaded: false } })
    expect(result.current).toBe(false)

    rerender({ loaded: true })

    expect(result.current).toBe(true)
  })

  it('leaves on the first hold and comes back on Clear Holds', () => {
    const { result } = renderHook(() => useEmptyWallMoment(true))
    const rootId = useWallStore.getState().wall.faces.rootId

    act(() => { useWallStore.getState().addHold(rootId, 100, 100) })
    expect(result.current).toBe(false)

    act(() => { useWallStore.getState().clearHolds() })
    expect(result.current).toBe(true)
  })
})
