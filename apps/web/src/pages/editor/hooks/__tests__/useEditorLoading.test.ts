import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DURATION } from '@/lib/motion'
import { useEditorLoading } from '../useEditorLoading'

const loading = vi.hoisted(() => ({ active: true, progress: 40 }))
vi.mock('@react-three/drei', () => ({ useProgress: () => loading }))

beforeEach(() => {
  vi.useFakeTimers()
  loading.active = true
  loading.progress = 40
})
afterEach(() => vi.useRealTimers())

it('stays up while models load', () => {
  const { result } = renderHook(() => useEditorLoading())

  act(() => { vi.advanceTimersByTime(2000) })

  expect(result.current).toMatchObject({ ready: false, gone: false, progress: 40 })
})

it('fades for duration.base once loads go quiet, then is gone', () => {
  loading.active = false
  const { result } = renderHook(() => useEditorLoading())

  act(() => { vi.advanceTimersByTime(400) })
  expect(result.current).toMatchObject({ ready: true, gone: false })

  act(() => { vi.advanceTimersByTime(DURATION.base) })
  expect(result.current.gone).toBe(true)
})
