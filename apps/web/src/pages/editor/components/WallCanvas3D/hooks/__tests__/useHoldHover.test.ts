import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ThreeEvent } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { useHoldHover } from '../useHoldHover'

const enter = { stopPropagation: vi.fn() } as unknown as ThreeEvent<PointerEvent>

beforeEach(() => {
  document.body.style.cursor = ''
  useWallStore.getState().setEditorMode('holds')
})

it('offers a grab over a hold that can be carried, and leaves a carry in progress alone', () => {
  const dragging = { current: false }
  const { result } = renderHook(() => useHoldHover(dragging))

  act(() => result.current.onPointerEnter(enter))
  expect(document.body.style.cursor).toBe('grab')

  dragging.current = true
  document.body.style.cursor = 'grabbing'
  act(() => result.current.onPointerLeave())
  expect(document.body.style.cursor).toBe('grabbing')
})
