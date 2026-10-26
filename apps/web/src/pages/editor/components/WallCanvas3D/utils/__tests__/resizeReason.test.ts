import { describe, expect, it } from 'vitest'
import type { TFunction } from 'i18next'
import { resizeOutcomeReason, resizeStepsFor, wouldDropReason } from '../resizeReason'

const t = ((key: string, options?: { count?: number }) => (options?.count === undefined ? key : `${key}:${options.count}`)) as unknown as TFunction

describe('resize keys (ADR-019)', () => {
  it('grow on + and =, shrink on - and _, and leave every other key alone', () => {
    expect(['+', '=', '-', '_', 'r', '0'].map(resizeStepsFor)).toEqual([1, 1, -1, -1, 0, 0])
  })

  it('say why a resize did not happen, or how many holds came off a volume', () => {
    expect(resizeOutcomeReason({ kind: 'noRoom', count: 2 }, t)).toBe('editor.resize.noRoom:2')
    expect(resizeOutcomeReason({ kind: 'atLimit', grow: true }, t)).toBe('editor.resize.largest')
    expect(resizeOutcomeReason({ kind: 'atLimit', grow: false }, t)).toBe('editor.resize.smallest')
    expect(resizeOutcomeReason({ kind: 'resized', dropped: 3 }, t)).toBe('editor.resize.dropped:3')
  })

  it('say nothing when a resize simply happened', () => {
    expect(resizeOutcomeReason({ kind: 'resized', dropped: 0 }, t)).toBeNull()
    expect(resizeOutcomeReason({ kind: 'none' }, t)).toBeNull()
    expect(wouldDropReason(0, t)).toBeNull()
    expect(wouldDropReason(1, t)).toBe('editor.resize.wouldDrop:1')
  })
})
