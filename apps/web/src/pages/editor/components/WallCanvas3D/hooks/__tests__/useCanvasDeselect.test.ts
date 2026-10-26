import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useHandPanStore } from '@/stores/handPan'
import { faceMount } from '@crimp-studio/wall-geometry'
import { useCanvasDeselect } from '../useCanvasDeselect'

function clickCanvas(handle: (event: MouseEvent) => void) {
  const event = new MouseEvent('click')
  Object.defineProperty(event, 'target', { value: document.createElement('canvas') })
  act(() => handle(event))
}

describe('useCanvasDeselect', () => {
  beforeEach(() => {
    const wall = createDefaultWall()
    wall.holds = [{ id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 }]
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('holds')
    useWallStore.getState().selectHolds(['h'])
  })
  afterEach(() => useHandPanStore.getState().dispatch({ kind: 'blur' }))

  it('lets go of the selection on a click past the wall', () => {
    const { result } = renderHook(() => useCanvasDeselect())

    clickCanvas(result.current)

    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })

  it('keeps the selection on a click with Space held', () => {
    const { result } = renderHook(() => useCanvasDeselect())
    useHandPanStore.getState().dispatch({ kind: 'spaceDown', busy: false })

    clickCanvas(result.current)

    expect(useWallStore.getState().selectedHoldIds).toEqual(['h'])
  })
})
