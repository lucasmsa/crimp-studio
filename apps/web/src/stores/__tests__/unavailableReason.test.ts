import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UNAVAILABLE_REASON_MS, useUnavailableReasonStore } from '../unavailableReason'

const state = () => useUnavailableReasonStore.getState()

describe('unavailable reason', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    useUnavailableReasonStore.setState({ reason: null })
  })
  afterEach(() => vi.useRealTimers())

  it('lets a newer press replace the reason and restart the clock', () => {
    state().explain('rail', 'first')
    vi.advanceTimersByTime(UNAVAILABLE_REASON_MS - 100)

    state().explain('hold', 'second')
    vi.advanceTimersByTime(200)

    expect(state().reason).toEqual({ surface: 'hold', text: 'second' })
    vi.advanceTimersByTime(UNAVAILABLE_REASON_MS)
    expect(state().reason).toBeNull()
  })

  it('withdraws a reason only while it is still the one showing', () => {
    state().explain('hold', 'preview')
    state().withdraw('hold', 'preview')

    expect(state().reason).toBeNull()

    state().explain('hold', 'newer')
    state().withdraw('hold', 'preview')

    expect(state().reason).toEqual({ surface: 'hold', text: 'newer' })
  })
})
