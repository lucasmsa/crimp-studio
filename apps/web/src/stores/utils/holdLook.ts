import type { Hold, HoldFinish } from '../wallStore'
import { isWoodTone, WOOD_SWATCHES } from '@/pages/editor/config/holdSwatches'

/**
 * What a hold's surface looks like, apart from its shape (ADR-015). Colour is
 * absent for a hold that keeps its type's default colour.
 */
export interface HoldLook {
  color?: string
  finish: HoldFinish
  chalk: boolean
}

export const PLAIN_LOOK: HoldLook = { finish: 'plain', chalk: false }

export function lookOf(hold: Pick<Hold, 'color' | 'finish' | 'chalk'>): HoldLook {
  return { color: hold.color, finish: hold.finish ?? 'plain', chalk: hold.chalk ?? false }
}

/**
 * A finish change. Wood carries a wood tone in place of a colour, so picking
 * Wood brings one along and leaving Wood gives the type's colour back rather
 * than leaving a plastic hold the colour of birch.
 */
export function withFinish(look: HoldLook, finish: HoldFinish): HoldLook {
  if (finish === 'wood') {
    return { ...look, finish, color: isWoodTone(look.color) ? look.color : WOOD_SWATCHES[0].hex }
  }
  if (look.finish === 'wood') return { ...look, finish, color: undefined }
  return { ...look, finish }
}

/** A colour pick. A colour that is not a wood tone turns a wood hold back to plain */
export function withColor(look: HoldLook, color: string): HoldLook {
  const finish = look.finish === 'wood' && !isWoodTone(color) ? 'plain' : look.finish
  return { ...look, color, finish }
}

export function withChalk(look: HoldLook, chalk: boolean): HoldLook {
  return { ...look, chalk }
}

/**
 * The hold wearing a look. Defaults are left out rather than written, so a
 * plain, unchalked hold is the same object shape it was before finishes existed
 * and an old wall's signature does not change by being opened.
 */
export function wearing(hold: Hold, look: HoldLook): Hold {
  const next: Hold = { ...hold }
  delete next.color
  delete next.finish
  delete next.chalk
  if (look.color !== undefined) next.color = look.color
  if (look.finish !== 'plain') next.finish = look.finish
  if (look.chalk) next.chalk = true
  return next
}

export function sameLook(a: HoldLook, b: HoldLook): boolean {
  return a.finish === b.finish && a.chalk === b.chalk &&
    (a.color ?? '').toUpperCase() === (b.color ?? '').toUpperCase()
}
