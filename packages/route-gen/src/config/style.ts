import type { HoldType, Style } from '../types'

/**
 * Modelled: how likely each type is for a hold the generator adds, by style. A
 * style draws mostly its own type and keeps a few of the rest, so a crimp
 * problem still has somewhere to rest.
 */
export const STYLE_MIX: Record<Style, Partial<Record<HoldType, number>>> = {
  random: { jug: 1, crimp: 1, sloper: 1, pinch: 1, pocket: 1 },
  crimps: { crimp: 6, jug: 1, pinch: 1, pocket: 1, sloper: 1 },
  slopers: { sloper: 6, jug: 1, pinch: 1, pocket: 1, crimp: 1 },
  /* Big moves want holds you can catch */
  dynamic: { jug: 4, pinch: 2, sloper: 1, crimp: 1, pocket: 1 },
}

/** Modelled: grades of fitness a problem fully in its style earns, against the grade gap */
export const STYLE_REWARD = 1

/**
 * Sizes a new hold can come in, on the editor's scale where 10 is the catalogue
 * size: a bigger crimp is an easier crimp, so an easy grade can still use small
 * types (ADR-028). 20 stays inside the editor's resize range
 */
export const NEW_HOLD_SIZES_CM = [10, 15, 20] as const
