import type { TFunction } from 'i18next'
import type { ClimbRow, Foot, FootPlace } from './climbRows'

export interface ClimbRowText {
  /** What the hand goes to: "crimp", "match", "jump, jug" */
  word: string
  feet: string | null
  /** The whole row in words, for a screen reader */
  label: string
}

export function climbRowText(t: TFunction, row: ClimbRow, n: number): ClimbRowText {
  const word = wordOf(t, row)
  const feet = row.feet && feetText(t, row.feet)
  const move = row.hand ? t(`problems.moves.label.${row.hand}`, { n, word }) : t('problems.moves.label.start', { word })
  return { word, feet, label: [move, feet, row.isCrux && t('problems.tape.crux')].filter(Boolean).join('. ') }
}

function wordOf(t: TFunction, { hold, isMatch, isTop, isJump }: ClimbRow): string {
  if (isMatch) return t('problems.moves.match')
  const target = isTop ? t('problems.moves.top') : t(`problems.moves.hold.${hold}`)
  return isJump ? t('problems.moves.jump', { target }) : target
}

function feetText(t: TFunction, { LF, RF }: NonNullable<ClimbRow['feet']>): string {
  const together = LF && RF && LF.at !== 'flag' && placeText(t, LF) === placeText(t, RF) && LF.at === RF.at
  if (together) return t(`problems.moves.feet.both.${LF.at}`, { on: placeText(t, LF) })
  const one = (foot: Foot, place: FootPlace | undefined) => place && t(`problems.moves.feet.${foot}.${place.at}`, { on: placeText(t, place) })
  const text = [one('LF', LF), one('RF', RF)].filter(Boolean).join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const placeText = (t: TFunction, place: FootPlace) => (place.at === 'hold' ? t(`problems.moves.on.${place.hold}`) : '')
