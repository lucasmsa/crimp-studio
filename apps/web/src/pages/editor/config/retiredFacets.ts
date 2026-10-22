/**
 * Facets the generator once listed twice and no longer does (ADR-019). A wall
 * saved before then can name the copy; it loads onto the facet that stays, at
 * the same spot on the volume: `shift` is the copy's middle from the kept
 * facet's middle along the kept facet's own axes, metres at the default size.
 */
export interface RetiredFacet {
  variant: string
  facet: number
  keptFacet: number
  shift: [number, number]
}

export const RETIRED_FACETS: readonly RetiredFacet[] = [
  { variant: 'vol_glass_tetra_tall', facet: 4, keptFacet: 3, shift: [0, 0] },
  { variant: 'vol_glass_tetra_squat', facet: 6, keptFacet: 4, shift: [0.00257, 0.00318] },
  { variant: 'vol_glass_rail_long', facet: 12, keptFacet: 10, shift: [0, 0] },
]
