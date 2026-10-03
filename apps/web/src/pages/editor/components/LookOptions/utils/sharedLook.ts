import type { Hold, HoldFinish, HoldType } from '@/stores/wallStore'
import type { HoldLook } from '@/stores/utils/holdLook'
import { colors } from '@/lib/colors'
import { HOLD_SWATCHES, WOOD_SWATCHES } from '../../../config/holdSwatches'

/** A look several holds may or may not share: null where they differ */
export interface SharedLook {
  color: string | null
  finish: HoldFinish | null
  /** True only when every hold is chalked, so the toggle chalks the rest */
  chalk: boolean
  chalkMixed: boolean
}

/** The look holds have in common, read as drawn: an unpainted hold is its type's colour */
export function sharedLook(holds: Hold[]): SharedLook {
  const colorsOf = holds.map((hold) => (hold.color ?? colors.holds[hold.type]).toUpperCase())
  const finishes = holds.map((hold) => hold.finish ?? 'plain')
  const chalked = holds.filter((hold) => hold.chalk).length
  return {
    color: colorsOf.every((color) => color === colorsOf[0]) ? colorsOf[0] ?? null : null,
    finish: finishes.every((finish) => finish === finishes[0]) ? finishes[0] ?? null : null,
    chalk: holds.length > 0 && chalked === holds.length,
    chalkMixed: chalked > 0 && chalked < holds.length,
  }
}

/** The armed look in the same terms, with no colour meaning the type's own */
export function armedAsShared(look: HoldLook, type: HoldType): SharedLook {
  return {
    color: (look.color ?? colors.holds[type]).toUpperCase(),
    finish: look.finish,
    chalk: look.chalk,
    chalkMixed: false,
  }
}

/** The i18n key naming a colour, or null for a colour the swatch sets do not have */
export function colorNameKey(color: string): string | null {
  const hex = color.toUpperCase()
  const swatch = HOLD_SWATCHES.find((entry) => entry.hex === hex)
  if (swatch) return `editor.swatches.${swatch.key}`
  const wood = WOOD_SWATCHES.find((entry) => entry.hex === hex)
  return wood ? `editor.woodSwatches.${wood.key}` : null
}

/**
 * The collapsed row's words, as i18n keys in order: colour, then the finish
 * when it is not plain, then chalk. A part the holds disagree on says mixed.
 */
export function lookSummaryKeys(look: SharedLook): string[] {
  const parts = [look.color === null ? 'editor.look.summary.mixedColor' : colorNameKey(look.color) ?? 'editor.look.summary.customColor']
  if (look.finish === null) parts.push('editor.look.summary.mixedFinish')
  else if (look.finish !== 'plain') parts.push(`editor.look.summary.${look.finish}`)
  if (look.chalk) parts.push('editor.look.summary.chalked')
  else if (look.chalkMixed) parts.push('editor.look.summary.someChalked')
  return parts
}
