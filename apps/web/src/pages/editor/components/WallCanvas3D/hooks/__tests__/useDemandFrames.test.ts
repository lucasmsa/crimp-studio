import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SpringValue, update } from '@react-spring/three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useDemandFrames } from '../useDemandFrames'

const scene = vi.hoisted(() => ({
  invalidate: vi.fn(),
  frame: () => {},
}))
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@react-three/fiber')>()),
  useThree: (select: (state: { invalidate: () => void }) => unknown) => select({ invalidate: scene.invalidate }),
  useFrame: (frame: () => void) => { scene.frame = frame },
}))

beforeEach(() => {
  useWallStore.getState().replaceWall(createDefaultWall())
  renderHook(() => useDemandFrames())
  scene.invalidate.mockClear()
})
afterEach(cleanup)

it('asks for a frame when the wall changes', () => {
  const faceId = useWallStore.getState().wall.faces.rootId

  act(() => useWallStore.getState().addHold(faceId, 100, 100))

  expect(scene.invalidate).toHaveBeenCalled()
})

it('draws nothing while nothing changes', () => {
  scene.frame()

  expect(scene.invalidate).not.toHaveBeenCalled()
})

it('asks for the next frame after a frame in which a spring moved, once', () => {
  const spring = new SpringValue(0)
  spring.start(1)
  update(16)

  scene.frame()
  scene.frame()

  expect(scene.invalidate).toHaveBeenCalledOnce()
  spring.stop()
})
