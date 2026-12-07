/**
 * The climber's body as the reach check models it. Every number here is a
 * modelled assumption, not a measurement: the PRD's sources say reach scales
 * with height and ape index, not by how much (docs/prd/problem-generator.md).
 */
export const BODY = {
  /** Modelled: standing overhead reach (fingertips, feet flat) as a share of height */
  standingReachPerHeight: 1.3,
  /** Modelled: start holds sit at most this share of height up, about head height, as problems start standing or sitting */
  startReachPerHeight: 1,
  /** Modelled: half of any ape index lands in one arm's reach */
  apeIndexPerArm: 0.5,
  /** Modelled: the longest hand-to-hand move, as a share of arm span; nobody climbs fully spread */
  moveSpanPerArmSpan: 0.9,
  /** Modelled: highest a foot hold can sit below the hand it supports, as a share of height */
  footBelowHandPerHeight: 1.15,
  /** Modelled: lowest a foot hold can sit below the hand it supports, so it is not at the hip */
  footMinBelowHandCm: 40,
  /** Modelled: the widest a foot strays sideways from the hand above it, as a share of height */
  footSidewaysPerHeight: 0.6,
} as const

/** The floor's height: a start is reached standing on it */
export const FLOOR_Y = 0
