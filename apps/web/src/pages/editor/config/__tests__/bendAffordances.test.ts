import { describe, it, expect } from 'vitest'
import { resolveBendAffordances } from '../bendAffordances'

describe('resolveBendAffordances', () => {
  it('gives both answers when nothing is asked for', () => {
    expect(resolveBendAffordances('')).toEqual({ hinge: true, drag: true })
  })

  it('gives one answer on its own so it can be judged alone', () => {
    expect(resolveBendAffordances('?bend=hinge')).toEqual({ hinge: true, drag: false })
    expect(resolveBendAffordances('?bend=drag')).toEqual({ hinge: false, drag: true })
  })

  it('turns both off, which is the editor as it shipped', () => {
    expect(resolveBendAffordances('?bend=off')).toEqual({ hinge: false, drag: false })
  })

  it('falls back rather than turning everything off on a typo', () => {
    expect(resolveBendAffordances('?bend=hing')).toEqual({ hinge: true, drag: true })
  })
})
