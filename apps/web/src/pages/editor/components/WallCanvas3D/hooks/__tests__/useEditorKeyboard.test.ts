import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useEditorKeyboard } from '../useEditorKeyboard'
import { faceMount } from '@crimp-studio/wall-geometry'

function press(key: string, modifiers: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, ...modifiers })
  act(() => window.dispatchEvent(event))
  return event
}

describe('useEditorKeyboard', () => {
  beforeEach(() => {
    const wall = createDefaultWall()
    wall.holds = [{ id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 }]
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('holds')
    useWallStore.getState().selectHolds(['h'])
    useWallStore.temporal.getState().clear()
  })
  afterEach(cleanup)

  it.each([
    ['r', { metaKey: true }],
    ['r', { ctrlKey: true }],
    ['s', { metaKey: true }],
    ['a', { metaKey: true }],
    ['Backspace', { metaKey: true }],
    ['d', { altKey: true }],
  ])('leaves %s with %o to the browser', (key, modifiers) => {
    renderHook(() => useEditorKeyboard())
    const wall = useWallStore.getState().wall

    const event = press(key, modifiers)

    expect(event.defaultPrevented).toBe(false)
    expect(useWallStore.getState().wall).toBe(wall)
  })

  it('still rotates, nudges and deletes on the bare keys', () => {
    renderHook(() => useEditorKeyboard())

    press('r')
    press('d')
    expect(useWallStore.getState().wall.holds[0]).toMatchObject({ u: 105, rotation: expect.any(Number) })

    press('Backspace')
    expect(useWallStore.getState().wall.holds).toEqual([])
  })

  it('frames the wall on F, and leaves Cmd+F to the browser', () => {
    renderHook(() => useEditorKeyboard())
    useWallStore.setState({ cameraRequest: null })

    expect(press('f', { metaKey: true }).defaultPrevented).toBe(false)
    expect(useWallStore.getState().cameraRequest).toBeNull()

    press('f')
    expect(useWallStore.getState().cameraRequest?.kind).toBe('frameWall')
  })
})

