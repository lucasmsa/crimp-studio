import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useWallReadout } from '../useWallReadout'

describe('useWallReadout', () => {
  beforeEach(() => {
    const wall = createDefaultWall()
    wall.faces.byId[wall.faces.rootId].shape = { depth: 70, taper: 0.8, tilt: 0 }
    useWallStore.getState().replaceWall(wall)
  })

  it('counts a shaped panel as one panel', () => {
    const { result } = renderHook(() => useWallReadout())

    expect(result.current.panelCount).toBe(1)
  })
})
