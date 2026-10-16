import { variantDisplayNames } from '../config/variantDisplayNames'
import { inFamily, volumeFamilyOf } from '../config/volumeFamilies'

/** Chip label for a model variant: curated climbing name when we have one,
    mechanical prettify ("bh_5x5_01" -> "5X5 01") as fallback. A volume is named
    by its shape, so a Macro ramp and a Plywood ramp carry the same label */
export function formatVariantLabel(variant: string): string {
  const named = volumeFamilyOf(variant) ? inFamily(variant, 'plywood') : variant
  return (
    variantDisplayNames[named] ??
    variant
      .replace(/^(vol_|bh_)/, '')
      .replace(/_/g, ' ')
      .toUpperCase()
  )
}
