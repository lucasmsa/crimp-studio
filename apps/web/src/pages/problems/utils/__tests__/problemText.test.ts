import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import type { MoveBreakdown } from '@crimp-studio/route-gen'
import { PROBLEM_SWATCHES } from '../../config/problemsConfig'
import type { Crux } from '../crux'
import { cruxSentence } from '../cruxSentence'
import { nextProblemSwatch } from '../problemSwatch'

const move: MoveBreakdown = { fromHoldId: 'a', toHoldId: 'b', weight: 1, contributions: { reach: 2, hold: 2, angle: 0, feet: 0 } }
const crux = (place: Crux['place'], reasons: Crux['reasons']): Crux => ({ move, place, reasons })

describe('cruxSentence', () => {
  const en = i18n.getFixedT('en-US')
  const pt = i18n.getFixedT('pt-BR')

  it('names the move and what makes it hard', () => {
    expect(cruxSentence(en, crux({ kind: 'first' }, ['reach', 'feet']), 'jug')).toBe('The crux is the first move: a long reach and poor feet.')
  })

  it('names the hold by its type when the hold is the hard part', () => {
    expect(cruxSentence(en, crux({ kind: 'nth', n: 3 }, ['hold']), 'crimp')).toBe('The crux is move 3: a small crimp.')
  })

  it('reads in the reader’s language', () => {
    expect(cruxSentence(pt, crux({ kind: 'last' }, ['reach', 'hold']), 'sloper')).toBe('O crux é o último movimento: uma alcançada longa e um abaulado.')
  })
})

describe('nextProblemSwatch', () => {
  it('takes the first colour no kept problem wears', () => {
    const [first, second] = PROBLEM_SWATCHES

    expect(nextProblemSwatch(PROBLEM_SWATCHES, [first.hex.toLowerCase()]).key).toBe(second.key)
  })

  it('repeats in order once every colour is taken', () => {
    const all = PROBLEM_SWATCHES.map((swatch) => swatch.hex)

    expect(nextProblemSwatch(PROBLEM_SWATCHES, all).key).toBe(PROBLEM_SWATCHES[0].key)
  })

  it('never offers grey, black or white', () => {
    expect(PROBLEM_SWATCHES.map((swatch) => swatch.key)).not.toEqual(expect.arrayContaining(['grey']))
    expect(PROBLEM_SWATCHES.some((swatch) => ['black', 'white'].includes(swatch.key))).toBe(false)
  })
})
