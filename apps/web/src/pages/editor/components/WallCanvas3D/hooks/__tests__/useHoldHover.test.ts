import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import type { ThreeEvent } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { useHoldHover } from '../useHoldHover'

const enter = { stopPropagation: vi.fn(), intersections: [] } as unknown as ThreeEvent<PointerEvent>
const overRider = (volumeId: string) => ({
  stopPropagation: vi.fn(),
  intersections: [{ object: { userData: { holdId: volumeId } } }, { object: { userData: { holdId: 'crimp', ridesOn: volumeId } } }],
}) as unknown as ThreeEvent<PointerEvent>

beforeEach(() => {
  document.body.style.cursor = ''
  useWallStore.getState().setEditorMode('holds')
})

it('offers a grab over a hold that can be carried, and leaves a carry in progress alone', () => {
  const dragging = { current: false }
  const { result } = renderHook(() => useHoldHover('jug', dragging))

  act(() => result.current.onPointerEnter(enter))
  expect(document.body.style.cursor).toBe('grab')

  dragging.current = true
  document.body.style.cursor = 'grabbing'
  act(() => result.current.onPointerLeave())
  expect(document.body.style.cursor).toBe('grabbing')
})

it('lets the pointer through to a hold bolted to the volume, unlit and unaimed, so that hold takes the hover', () => {
  const onAim = vi.fn(() => true)
  const onAimEnd = vi.fn()
  const { result } = renderHook(() => useHoldHover('box', { current: false }, { onAim, onAimEnd }))
  const event = overRider('box')

  act(() => result.current.onPointerEnter(event))
  act(() => result.current.onPointerMove(event))

  expect(event.stopPropagation).not.toHaveBeenCalled()
  expect(result.current.isHovered).toBe(false)
  expect(onAim).not.toHaveBeenCalled()
  expect(onAimEnd).toHaveBeenCalled()
})
