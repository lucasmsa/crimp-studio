import type { Hold, HoldFinish } from '@/stores/wallStore'
import { colors } from '@/lib/colors'

/** A look several holds may or may not share: null where they differ */
export interface SharedLook {
  color: string | null
  finish: HoldFinish | null
  /** True only when every hold is chalked, so the toggle chalks the rest */
  chalk: boolean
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
  }
}
