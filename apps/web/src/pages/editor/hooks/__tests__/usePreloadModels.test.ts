import { renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { usePreloadModels } from '../usePreloadModels'

const preload = vi.hoisted(() => vi.fn())
vi.mock('@react-three/drei', () => ({ useGLTF: { preload } }))

beforeEach(() => preload.mockClear())

it('fetches each path once when the component mounts, not at import', () => {
  const paths = ['/models/holds/a.glb', '/models/holds/b.glb']
  expect(preload).not.toHaveBeenCalled()

  const { rerender } = renderHook(() => usePreloadModels(paths))
  rerender()

  expect(preload.mock.calls.map(([path]) => path)).toEqual(paths)
})

it('fetches nothing for null', () => {
  renderHook(() => usePreloadModels(null))

  expect(preload).not.toHaveBeenCalled()
})
