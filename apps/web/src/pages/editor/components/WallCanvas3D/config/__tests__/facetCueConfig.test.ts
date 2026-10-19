import { describe, expect, it } from 'vitest'
import { FACET_CUE_CODES, facetCue } from '../facetCueConfig'

describe('facetCue', () => {
  it('is the ring alone unless a development build asks for another', () => {
    expect(facetCue('', true)).toBe('ring')
    expect(facetCue('?facetCue=b', false)).toBe('ring')
    expect(facetCue('?facetCue=c', false)).toBe('ring')
  })

  it('takes a candidate by its letter in development', () => {
    expect(facetCue('?facetCue=a', true)).toBe('ring')
    expect(facetCue('?facetCue=b', true)).toBe('tint')
    expect(facetCue('?other=1&facetCue=c', true)).toBe('outline')
  })

  it('falls back to the ring for a letter it does not know', () => {
    expect(facetCue('?facetCue=z', true)).toBe('ring')
  })

  it('gives each cue the number the shader switches on', () => {
    expect(FACET_CUE_CODES).toEqual({ ring: 0, tint: 1, outline: 2 })
  })
})
