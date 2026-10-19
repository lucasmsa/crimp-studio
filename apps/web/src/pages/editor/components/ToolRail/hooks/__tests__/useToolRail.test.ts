import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useToolRail } from '../useToolRail'
import { faceMount } from '@crimp-studio/wall-geometry'

describe('useToolRail hints', () => {
  beforeEach(() => {
    const wall = createDefaultWall()
    wall.holds = [{ id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 }]
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().selectHolds([])
  })

  it.each([
    ['shape', 'editor.rail.hints.shape'],
    ['blade', 'editor.rail.hints.blade'],
    ['trim', 'editor.rail.hints.trim'],
    ['select', 'editor.selection.hint'],
    ['holds', null],
  ] as const)('gives %s the hint %s', (mode, hintKey) => {
    act(() => useWallStore.getState().setEditorMode(mode))

    const { result } = renderHook(() => useToolRail())

    expect(result.current.hint).toBe(hintKey && i18n.t(hintKey))
  })

  it('drops the Select hint once holds are selected, since the options take its place', () => {
    act(() => {
      useWallStore.getState().setEditorMode('select')
      useWallStore.getState().selectHolds(['h'])
    })

    const { result } = renderHook(() => useToolRail())

    expect(result.current.hint).toBeNull()
  })
})
