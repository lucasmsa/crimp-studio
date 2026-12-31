import type { HoldType } from '../types'

/** The longer side of each type of hold at size 10, as the editor draws it (holdGeometryConfig.ts) */
export const HOLD_FOOTPRINT_CM: Record<HoldType, number> = { jug: 15, crimp: 8, sloper: 20, pinch: 12, pocket: 10, volume: 60 }

/** Modelled solver settings and difficulty coefficients; these are not calibrated grades. */
export const BETA = {
  // Measured in headless Chrome on the /problems page: all 36,000 take 11 to 17 s on the real wall of ADR-033, under the 30 s a run may take.
  poolExpansions: 36000,
  maxExpansions: 12000,
  pelvisSide: [-.2, 0, .2], pelvisStep: .04, bodyDepth: [.10], torsoLeanDeg: [-20, 0, 20],
  /** Panels turned by less than this from one another count as one way to face (ADR-034) */
  facing: { sameTurnDeg: 2 },
  clearanceCm: 2, planeCosMin: .05, comTorsoShare: .45,
  jumpReachPerHeight: .22,
  /**
   * Hips stay under the lower hand, and a foot this far under it. On 661 frames of 22 real climbs with both hands on, the
   * hips are above it in 0.6% and the higher foot is 29 cm or more under it in 99% (ADR-034).
   */
  footUnderHandPerHeight: .143,
  /** No unsupported mantles: shoulders stay at or below the lower hand without feet. */
  hangingShoulderRisePerHeight: 0,
  footLoad: .42, footHardnessLoss: .5, overhangFootLoss: .7,
  loadWeight: 3, gripBase: 1, extensionWeight: 2, extensionPower: 6,
  barnDoorWeight: 2,
  // A jump pays this in place of the reach cost, so a jug-to-jug dyno lands about V3.
  jumpDifficulty: 1,
  // Search cost only: a climber jumps when they cannot reach, not to skip a rung.
  jumpAvoidance: 5,
  /** Two hands or two feet on one hold, times how hard the hold is: nothing on a jug (ADR-029, amended 2026-12-29). */
  matchWeight: .5, sharedFootWeight: .5,
  crossedCm: 10, crossedFeetDifficulty: .5,
  // Search cost only: these moves gain nothing, even on jugs. Set on a real wall against real climbers' shares
  // (tools/climb-reference/sharing.py). Without a price on crossed hands, matches turn into crossings.
  matchAvoidance: 9, sharedFootAvoidance: 4, crossedHandsAvoidance: 7,
  /**
   * A foot on bare wall (ADR-029, amended 2026-12-29). Its support goes from the first value on vertical to the second at
   * fullLeanDeg of slab, under the .36 of the smallest crimp. At .2 on vertical, a V7 on the real wall of ADR-033 falls 1.3 grades short. clearCm is the room a shoe needs beside an edge or a hold.
   */
  wallSpot: { gridCm: 20, kneeFlexDeg: 60, clearCm: 5, steepestDeg: 0, mostTurnDeg: 45, support: [.1, .34], fullLeanDeg: 30 },
  baseCost: .15, costPower: 2,
} as const
