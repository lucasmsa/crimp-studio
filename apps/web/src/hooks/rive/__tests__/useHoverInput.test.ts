import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOVER_PULSE_MS, useHoverInput } from '../useHoverInput'

describe('useHoverInput', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('rests until the pointer comes over the moment', () => {
    const setBoolean = vi.fn()

    renderHook(() => useHoverInput(setBoolean, true, false))

    expect(setBoolean).not.toHaveBeenCalledWith('hover', true)
  })

  it('plays while hovered and settles when the pointer leaves', () => {
    const setBoolean = vi.fn()
    const { result } = renderHook(() => useHoverInput(setBoolean, true, false))

    act(() => result.current.onPointerEnter())
    expect(setBoolean).toHaveBeenLastCalledWith('hover', true)

    act(() => result.current.onPointerLeave())
    expect(setBoolean).toHaveBeenLastCalledWith('hover', false)
  })

  it('plays on keyboard focus and settles on blur', () => {
    const setBoolean = vi.fn()
    const { result } = renderHook(() => useHoverInput(setBoolean, true, false))

    act(() => result.current.onFocus())
    expect(setBoolean).toHaveBeenLastCalledWith('hover', true)

    act(() => result.current.onBlur())
    expect(setBoolean).toHaveBeenLastCalledWith('hover', false)
  })

  it('plays once on first show where there is no hover, then rests', () => {
    const setBoolean = vi.fn()
    const { rerender } = renderHook(({ ready }) => useHoverInput(setBoolean, ready, true), { initialProps: { ready: false } })

    expect(setBoolean).not.toHaveBeenCalled()

    rerender({ ready: true })
    expect(setBoolean).toHaveBeenLastCalledWith('hover', true)

    act(() => { vi.advanceTimersByTime(HOVER_PULSE_MS) })
    expect(setBoolean).toHaveBeenLastCalledWith('hover', false)

    rerender({ ready: true })
    act(() => { vi.advanceTimersByTime(HOVER_PULSE_MS * 2) })
    expect(setBoolean).toHaveBeenCalledTimes(2)
  })

  it('does not pulse on a device with hover', () => {
    const setBoolean = vi.fn()

    renderHook(() => useHoverInput(setBoolean, true, false))
    act(() => { vi.advanceTimersByTime(HOVER_PULSE_MS) })

    expect(setBoolean).not.toHaveBeenCalled()
  })
})
