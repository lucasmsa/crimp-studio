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

/** The size a new hold is added at: the catalogue size, the editor's default */
export const NEW_HOLD_SIZE_CM = 10
