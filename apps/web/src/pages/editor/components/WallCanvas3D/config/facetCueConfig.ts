import { colors } from '@/lib/colors'
import { FRAME_DASH, FRAME_GAP } from '../../SelectionPanel/config/ropeStyle'

/**
 * What marks the volume facet a click would bolt a hold to (ADR-018): the
 * landing ring, and the facet's flat part outlined in the group frame's dashes.
 */
export const FACET_CUE = {
  /** Dash and gap along the facet's edge, pixels, as the group frame draws */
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
