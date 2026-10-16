import { describe, expect, it } from 'vitest'
import { HOLD_FINISHES } from '@/stores/wallStore'
import { FINISH_ORDER } from '../finishOrder'

describe('FINISH_ORDER', () => {
  it('offers every finish exactly once, plain first', () => {
    expect([...FINISH_ORDER].sort()).toEqual([...HOLD_FINISHES].sort())
    expect(FINISH_ORDER[0]).toBe('plain')
  })
})
