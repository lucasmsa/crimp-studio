import type { HoldType } from '../types'

const deg = Math.PI / 180

/** Which ways a surface can push back: a cone about a line this far from straight up the wall (positive toward the wall, negative off it) */
interface Give { leans: number; spread: number }

/**
 * What holds the body up (ADR-035). Forces are shares of the body's weight, lengths cm.
 * Every number here is modelled: no source gives what a hold takes by type.
 */
export const BALANCE = {
  hand: {
    jug: { leans: 40 * deg, spread: 60 * deg },
    crimp: { leans: 20 * deg, spread: 50 * deg },
    pocket: { leans: 30 * deg, spread: 50 * deg },
    pinch: { leans: 15 * deg, spread: 50 * deg },
    sloper: { leans: -10 * deg, spread: 40 * deg },
    volume: { leans: -20 * deg, spread: 40 * deg },
  } satisfies Record<HoldType, Give>,
  /** Toes press on the top of an edge or into the wall behind it. On the top they also claw in, as far as the shoe rubs. */
  foot: { leans: -25 * deg, spread: 65 * deg },
  /** How far off square a shoe can push before it slips: all there is on the wall itself or on the floor */
  rub: 40 * deg,
  /** The most a hand takes on a jug and on the hardest hold */
  most: [1.2, .4],
  /** A foot tires this share as much as a hand under the same load, so hands only carry what feet cannot */
  footEffort: .001,
  /** What the width of hands and shoes and a leg against the wall resist beside plain force: the most twist, in cm of the body's weight, and how tiring it is */
  twist: { mostCm: 8, effort: .003 },
  /** How dear it is to leave some of the weight unheld, and a centimetre of it off balance, beside an effort of one */
  unheld: 1e7, offBalance: 1,
  rounds: 30, stopsAt: 1e-9,
  /** A step stops once it gains less than this share of what it did at its start */
  nearPeak: .3, longestStep: 64, halvings: 20,
} as const
