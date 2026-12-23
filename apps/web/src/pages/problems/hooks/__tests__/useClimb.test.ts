import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Motion } from '@crimp-studio/route-gen'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { useClimb } from '../useClimb'

vi.mock('@/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: vi.fn(() => false) }))

const motionOf = (...seconds: number[]) => {
  let startsAt = 0
  const moves = seconds.map((length) => ({ startsAt: (startsAt += length) - length, seconds: length }))
  return { moves, seconds: startsAt } as unknown as Motion
}
/** One row a move, after the start row */
const rowsOf = (motion: Motion) => [{ startsAt: 0, endsAt: 0 }, ...motion.moves.map(({ startsAt, seconds }) => ({ startsAt, endsAt: startsAt + seconds }))]
const start = (motion: Motion) => renderHook(({ motion, rows }) => useClimb(motion, rows)!, { initialProps: { motion, rows: rowsOf(motion) } })
const run = (hook: ReturnType<typeof start>, seconds: number) => {
  let shown = 0
  for (let passed = 0; passed < seconds - 1e-9; passed += 0.05) act(() => { shown = hook.result.current.advance(0.05) })
  return shown
}

afterEach(() => {
  cleanup()
  vi.mocked(usePrefersReducedMotion).mockReturnValue(false)
})

describe('useClimb', () => {
  it('waits at the start until Play, then climbs once and stops at the top', () => {
    const hook = start(motionOf(1, 1))
    expect(run(hook, 1)).toBe(0)
    expect(hook.result.current.phase).toBe('waiting')

    act(() => hook.result.current.act('play'))
    expect(run(hook, 0.5)).toBeCloseTo(0.5)
    expect(run(hook, 3)).toBe(2)
    expect(hook.result.current.phase).toBe('done')
  })

  it('holds still on Pause and goes on from there on Play', () => {
    const hook = start(motionOf(2))
    act(() => hook.result.current.act('play'))
    run(hook, 0.5)
    act(() => hook.result.current.act('pause'))
    expect(run(hook, 1)).toBeCloseTo(0.5)

    act(() => hook.result.current.act('play'))
    expect(run(hook, 0.25)).toBeCloseTo(0.75)
  })

  it('starts over on Replay, from the top or from a pause', () => {
    const hook = start(motionOf(1))
    act(() => hook.result.current.act('play'))
    run(hook, 2)
    act(() => hook.result.current.act('replay'))
    expect(run(hook, 0.25)).toBeCloseTo(0.25)

    act(() => hook.result.current.act('pause'))
    act(() => hook.result.current.act('replay'))
    expect(run(hook, 0.1)).toBeCloseTo(0.1)
  })

  it('waits at the start again when another problem is shown mid-climb', () => {
    const hook = start(motionOf(2))
    act(() => hook.result.current.act('play'))
    run(hook, 1)

    const other = motionOf(3)
    hook.rerender({ motion: other, rows: rowsOf(other) })

    expect(hook.result.current.phase).toBe('waiting')
    expect(run(hook, 0.5)).toBe(0)
  })

  it('does not jump ahead on the first frame after a long still wall', () => {
    const hook = start(motionOf(2))
    act(() => hook.result.current.act('play'))
    let shown = 0
    act(() => { shown = hook.result.current.advance(30) })
    expect(shown).toBeLessThanOrEqual(0.1)
  })

  it('steps from pose to pose with reduced motion and still ends on the top', () => {
    vi.mocked(usePrefersReducedMotion).mockReturnValue(true)
    const hook = start(motionOf(1, 1))
    act(() => hook.result.current.act('play'))
    expect(run(hook, 0.9)).toBe(0)
    expect(run(hook, 0.5)).toBe(1)
    expect(run(hook, 2)).toBe(2)
  })

  it('follows the climb row by row', () => {
    const hook = start(motionOf(1, 1))
    expect(hook.result.current.row).toBe(0)

    act(() => hook.result.current.act('play'))
    run(hook, 0.5)
    expect(hook.result.current.row).toBe(1)
    run(hook, 1)
    expect(hook.result.current.row).toBe(2)
  })

  it('plays only the pressed move, stops on it, and Play goes on from there', () => {
    const hook = start(motionOf(1, 1, 1))

    act(() => hook.result.current.playRow(2))
    expect(hook.result.current.row).toBe(2)
    expect(run(hook, 0.25)).toBeCloseTo(1.25)
    expect(run(hook, 3)).toBe(2)
    expect(hook.result.current).toMatchObject({ phase: 'paused', row: 2 })

    act(() => hook.result.current.act('play'))
    expect(run(hook, 3)).toBe(3)
    expect(hook.result.current).toMatchObject({ phase: 'done', row: 3 })
  })

  it('plays the same move again when it is pressed again', () => {
    const hook = start(motionOf(1, 1))
    act(() => hook.result.current.playRow(1))
    run(hook, 2)

    act(() => hook.result.current.playRow(1))
    expect(run(hook, 0.25)).toBeCloseTo(0.25)
  })

  it('climbs on to the top when a pressed move is paused and then played', () => {
    const hook = start(motionOf(1, 1))
    act(() => hook.result.current.playRow(1))
    run(hook, 0.5)
    act(() => hook.result.current.act('pause'))
    act(() => hook.result.current.act('play'))

    expect(run(hook, 3)).toBe(2)
    expect(hook.result.current.phase).toBe('done')
  })

  it('ends on the top when the last move is pressed, and waits again when the start is', () => {
    const hook = start(motionOf(1, 1))
    act(() => hook.result.current.playRow(2))
    run(hook, 2)
    expect(hook.result.current).toMatchObject({ phase: 'done', row: 2 })

    act(() => hook.result.current.playRow(0))
    expect(hook.result.current).toMatchObject({ phase: 'waiting', row: 0 })
    expect(run(hook, 1)).toBe(0)
  })

  it('stands in the pressed move’s end pose with reduced motion', () => {
    vi.mocked(usePrefersReducedMotion).mockReturnValue(true)
    const hook = start(motionOf(1, 1))
    act(() => hook.result.current.playRow(1))
    expect(run(hook, 2)).toBe(1)
  })
})
