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
  power: { jug: 4, pinch: 3, sloper: 1, crimp: 1, pocket: 1 },
  technical: { crimp: 3, sloper: 3, pinch: 1, pocket: 1, jug: 1 },
}

/** Modelled: grades of fitness a problem fully in its style earns, against the grade gap */
export const STYLE_REWARD = 1

/**
 * Sizes a new hold can come in: a bigger crimp is an easier crimp, so an easy
 * grade can still use small types (ADR-028). They are the editor's resize steps
 * 0, 2 and 4, sizes 10 x 3^(step/12) (ADR-019), so a kept hold resizes like any
 * other; at step 4 (14.4) the widest model is 28.8 cm, which fits between free
 * nuts two apart (30.5 cm)
 */
export const NEW_HOLD_SIZES_CM = [0, 2, 4].map((step) => 10 * 3 ** (step / 12))

export const STYLE_CHECK = {
  /** Modelled: strict majority of distinct hand holds establishes a type style. */
  typeShare: 0.5,
  /** Modelled: positive panel angles count as overhang; zero is vertical. */
  verticalAngleDeg: 0,
  /** Modelled: a big pull travels at least half the climber's arm span. */
  bigPullSpan: 0.5,
  /** Modelled: small supporting feet are holds no larger than 10 cm. */
  smallFootCm: 10,
} as const
