import type { TFunction } from 'i18next'
import type { HoldType } from '@crimp-studio/route-gen'
import type { Crux } from './crux'

/** "The crux is the first move: a long reach and poor feet." in the reader's language */
export function cruxSentence(t: TFunction, crux: Crux, toHoldType: HoldType): string {
  const reasons = crux.reasons.map((reason) =>
    reason === 'hold' ? t(`problems.crux.hold.${toHoldType}`) : t(`problems.crux.reasons.${reason}`))
  const move = crux.place.kind === 'nth'
    ? t('problems.crux.move.nth', { n: crux.place.n })
    : t(`problems.crux.move.${crux.place.kind}`)
  return t('problems.crux.sentence', { move, reasons: reasons.join(` ${t('problems.crux.and')} `) })
}
