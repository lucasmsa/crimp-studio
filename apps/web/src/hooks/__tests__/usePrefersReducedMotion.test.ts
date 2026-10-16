import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { usePrefersReducedMotion } from '../usePrefersReducedMotion'

function mockReducedMotion(initial: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    matches: initial,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }
  vi.stubGlobal('matchMedia', vi.fn(() => query))
  return {
    set(matches: boolean) {
      query.matches = matches
      listeners.forEach((listener) => listener())
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

it('reads the reduced-motion setting', () => {
  mockReducedMotion(true)

  const { result } = renderHook(() => usePrefersReducedMotion())

  expect(result.current).toBe(true)
})

it('follows the setting when it changes', () => {
  const media = mockReducedMotion(false)
  const { result } = renderHook(() => usePrefersReducedMotion())

  act(() => media.set(true))

  expect(result.current).toBe(true)
})

it('assumes full motion where the browser cannot say', () => {
  vi.stubGlobal('matchMedia', undefined)

  const { result } = renderHook(() => usePrefersReducedMotion())

  expect(result.current).toBe(false)
})
