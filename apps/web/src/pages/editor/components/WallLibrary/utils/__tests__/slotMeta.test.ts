import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { slotMeta } from '../slotMeta'

describe('slotMeta', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-25T10:00:30.000Z'))
  })

  it('joins when, panels and holds with commas', () => {
    const meta = slotMeta({ id: 'w', name: 'Cave', savedAt: '2026-09-25T10:00:00.000Z', faceCount: 2, holdCount: 14 }, i18n.t)

    expect(meta).toBe('just now, 2 panels, 14 holds')
  })
})
