import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { PROBLEM_SWATCHES } from '../../config/problemsConfig'
import type { Crux } from '../crux'
import { climbRowText } from '../climbRowText'
import type { ClimbRow } from '../climbRows'
import { cruxSentence } from '../cruxSentence'
import { nextProblemSwatch } from '../problemSwatch'

const crux = (place: Crux['place'], reasons: Crux['reasons']): Crux => ({ fromHoldId: 'a', toHoldId: 'b', place, reasons })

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

describe('climbRowText', () => {
  const row = (feet: ClimbRow['feet']): ClimbRow => ({ hand: 'LH', hold: 'jug', isMatch: false, isTop: false, isJump: false, isCrux: false, feet, startsAt: 0, endsAt: 1 })

  it.each([
    ['en-US', 'Left foot on the wall', 'Both feet on the wall'],
    ['pt-BR', 'Pé esquerdo na parede', 'Os dois pés na parede'],
    ['es-MX', 'Pie izquierdo en la pared', 'Los dos pies en la pared'],
  ])('says a foot is on the wall in %s', (language, one, both) => {
    const t = i18n.getFixedT(language), LF = { at: 'wall', id: 'wall:0:40' } as const

    expect(climbRowText(t, row({ LF }), 1).feet).toBe(one)
    expect(climbRowText(t, row({ LF, RF: { at: 'wall', id: 'wall:20:40' } }), 1).feet).toBe(both)
  })
})
