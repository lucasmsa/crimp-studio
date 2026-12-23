import type { HoldType } from '../types'

/** Bones of a hand, as shares of height: the wrist to the knuckles, then each finger's three bones, then the thumb's two */
export const HAND = {
  palm: .053,
  /** Index to little finger: where its knuckle sits across the palm, from the thumb's side, and how far up it */
  knuckles: [{ across: .0175, along: .053 }, { across: .006, along: .0545 }, { across: -.0055, along: .053 }, { across: -.0165, along: .0495 }],
  fingers: [[.0245, .0145, .0125], [.0265, .0165, .013], [.0245, .0155, .013], [.019, .0115, .0115]],
  thumb: { across: .017, along: .016, bones: [.0225, .018] },
} as const

/**
 * How a hand holds, in degrees. `fingers` bends each finger at its three
 * joints, index first. `thumb` is how far it stands out from the palm, then how
 * far it bends across it at its two joints.
 */
export interface Grip { fingers: readonly (readonly [number, number, number])[]; thumb: readonly [number, number, number] }

const all = (...bend: [number, number, number]): Grip['fingers'] => [bend, bend, bend, bend]

/** Modelled from how climbing manuals name the grips, not measured */
export const GRIPS = {
  /** Second joints high and sharp, tips flat on the edge, thumb closed over the index finger */
  crimp: { fingers: [[14, 98, -8], [18, 100, -10], [20, 96, -8], [24, 88, -5]], thumb: [18, 38, 30] },
  /** Wrapped right over the lip */
  jug: { fingers: [[38, 78, 45], [40, 80, 45], [42, 78, 45], [46, 74, 42]], thumb: [32, 45, 35] },
  /** As much skin on as possible: long open fingers over the curve */
  sloper: { fingers: [[30, 20, 14], [28, 22, 14], [30, 20, 14], [36, 18, 12]], thumb: [50, 22, 12] },
  /** Fingers down one side, thumb pressing back from the other */
  pinch: { fingers: [[48, 42, 22], [48, 44, 22], [50, 42, 22], [54, 40, 20]], thumb: [38, 68, 38] },
  /** Two fingers in, the others folded away */
  pocket: { fingers: [[62, 98, 60], [20, 72, 22], [22, 70, 22], [66, 96, 58]], thumb: [24, 45, 35] },
  volume: { fingers: [[26, 16, 10], [24, 16, 10], [26, 16, 10], [32, 14, 10]], thumb: [56, 16, 10] },
} as const satisfies Record<HoldType, Grip>

/** The hand on its way to a hold, and with nothing to hold */
export const REACHING: Grip = { fingers: all(8, 16, 10), thumb: [46, 14, 8] }
export const RELAXED: Grip = { fingers: [[18, 30, 16], [22, 34, 18], [26, 36, 20], [30, 38, 20]], thumb: [30, 24, 16] }
/** The fingers whose tips carry the hold: all, but only the two inside a pocket */
export const LOADED: Partial<Record<HoldType, readonly number[]>> = { pocket: [1, 2] }
