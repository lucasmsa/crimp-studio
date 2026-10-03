/**
 * Volume families: the same six shapes in three builds (ADR-015). A family is
 * a prefix on the model variant id, so Plywood keeps the ids volumes had before
 * families existed and saved walls need no migration. Every shape has the same
 * footprint in every family, which is why a family switch never moves a hold.
 */
export const VOLUME_FAMILIES = ['plywood', 'fibreglass', 'macro'] as const

export type VolumeFamily = (typeof VOLUME_FAMILIES)[number]

const FAMILY_PREFIX: Record<VolumeFamily, string> = {
  plywood: 'vol_',
  fibreglass: 'vol_glass_',
  macro: 'vol_macro_',
}

/** The order shape chips appear in */
export const VOLUME_SHAPES = ['tetra_tall', 'tetra_squat', 'tetra_ridge', 'rail_long', 'ramp', 'box'] as const

/* Longest prefix first: every family's prefix starts with Plywood's */
const PREFIXES_BY_LENGTH = VOLUME_FAMILIES
  .map((family) => [family, FAMILY_PREFIX[family]] as const)
  .sort((a, b) => b[1].length - a[1].length)

export function volumeFamilyOf(variant: string | undefined): VolumeFamily | null {
  if (!variant) return null
  return PREFIXES_BY_LENGTH.find(([, prefix]) => variant.startsWith(prefix))?.[0] ?? null
}

/** The shape a volume variant is, whatever its family: "vol_glass_ramp" is "ramp" */
export function volumeShapeOf(variant: string): string {
  const family = volumeFamilyOf(variant)
  return family ? variant.slice(FAMILY_PREFIX[family].length) : variant
}

export function volumeVariant(family: VolumeFamily, shape: string): string {
  return FAMILY_PREFIX[family] + shape
}

/** The same shape in another family */
export function inFamily(variant: string, family: VolumeFamily): string {
  return volumeVariant(family, volumeShapeOf(variant))
}
