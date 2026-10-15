import { describe, expect, it } from 'vitest'
import { HOLD_FINISHES } from '@/stores/wallStore'
import { FINISH_LAYOUT } from '../finishLayout'

describe('FINISH_LAYOUT', () => {
  it('lays out every finish exactly once', () => {
    const finishes = FINISH_LAYOUT.map((option) => option.finish)

    expect([...finishes].sort()).toEqual([...HOLD_FINISHES].sort())
  })

  it('fills the two-column grid with no hole: one wide finish, last', () => {
    const wide = FINISH_LAYOUT.filter((option) => option.wide)

    expect(wide).toHaveLength(1)
    expect(FINISH_LAYOUT.at(-1)?.wide).toBe(true)
  })
})
