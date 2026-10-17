import { renderHook, waitFor } from '@testing-library/react'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Globals } from '@react-spring/three'
import { useSeamFlash } from '../useSeamFlash'

/* @react-spring/three steps springs from R3F's render loop, which tests do not
   run; a timer frame loop stands in for it */
beforeAll(() => {
  Globals.assign({ frameLoop: 'always', requestAnimationFrame: (step: () => void) => setTimeout(step, 16) })
})
afterAll(() => {
  Globals.assign({ frameLoop: 'demand' })
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 80))

describe('useSeamFlash', () => {
  it('flashes a new seam and settles to ink', async () => {
    const { result } = renderHook(() => useSeamFlash(1234))

    expect(result.current.glow.get()).toBeGreaterThan(0.5)
    await waitFor(() => expect(result.current.glow.get()).toBe(0), { timeout: 2000 })
  })

  it('stays ink when the panel re-renders for anything but a new cut', async () => {
    const { result, rerender } = renderHook(({ cutAt }) => useSeamFlash(cutAt), { initialProps: { cutAt: 1234 as number | null } })
    await waitFor(() => expect(result.current.glow.get()).toBe(0), { timeout: 2000 })

    rerender({ cutAt: 1234 })
    await settle()

    expect(result.current.glow.get()).toBe(0)
  })

  it('flashes again for the next cut', async () => {
    const { result, rerender } = renderHook(({ cutAt }) => useSeamFlash(cutAt), { initialProps: { cutAt: 1234 as number | null } })
    await waitFor(() => expect(result.current.glow.get()).toBe(0), { timeout: 2000 })

    rerender({ cutAt: 5678 })
    await settle()

    expect(result.current.glow.get()).toBeGreaterThan(0)
  })

  it('never flashes a seam no blade made', async () => {
    const { result } = renderHook(() => useSeamFlash(null))
    await settle()

    expect(result.current.glow.get()).toBe(0)
  })
})
