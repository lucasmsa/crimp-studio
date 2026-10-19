import { colors } from '@/lib/colors'
import { FRAME_DASH, FRAME_GAP } from '../../SelectionPanel/config/ropeStyle'

/**
 * What marks the volume facet a click would bolt a hold to (ADR-018). The
 * ring alone ships; the tint and the outline are development-only candidates,
 * shown with ?facetCue=b or ?facetCue=c, until one is picked.
 */
export type FacetCue = 'ring' | 'tint' | 'outline'

const CUE_BY_LETTER: Record<string, FacetCue> = { a: 'ring', b: 'tint', c: 'outline' }

/** The value the shader switches on, one per cue */
export const FACET_CUE_CODES: Record<FacetCue, number> = { ring: 0, tint: 1, outline: 2 }

export function facetCue(
  search: string = typeof location === 'undefined' ? '' : location.search,
  development: boolean = import.meta.env.DEV,
): FacetCue {
  if (!development) return 'ring'
  return CUE_BY_LETTER[new URLSearchParams(search).get('facetCue') ?? 'a'] ?? 'ring'
}

export const FACET_CUE = {
  /** Candidate B: how far the facet goes toward white */
  tint: 0.22,
  /** Candidate C: dash and gap along the facet's edge, pixels, as the group frame draws */
  dashPx: FRAME_DASH,
  gapPx: FRAME_GAP,
  /**
   * Under the dashes on a volume: the plywood's own colour, so the ring and
   * outline read as they do on the wall. Ink on it is 14.5:1 and the refused
   * red 5.1:1, where on the volume itself they measured 2.7:1 and 1.0:1; the
   * halo clears 4:1 on the grey and blue volumes measured (ADR-018)
   */
  halo: colors.wall.surface,
  /** A fragment this close to the facet's plane is on it, metres */
  onPlaneM: 0.004,
  /** The most corners a facet's flat part has; the measured ones reach 26 */
  maxCorners: 32,
} as const
