/** Modelled solver settings and difficulty coefficients; these are not calibrated grades. */
export const BETA = {
  // Measured in headless Chrome on the /problems page: all 36,000 take 17 s on the real wall of ADR-033, under the 30 s a run may take.
  poolExpansions: 36000,
  maxExpansions: 12000,
  pelvisSide: [-.2, 0, .2], pelvisStep: .04, bodyDepth: [.10], torsoLeanDeg: [-20, 0, 20],
  clearanceCm: 2, planeCosMin: .05, comTorsoShare: .45,
  jumpReachPerHeight: .22,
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
  baseCost: .15, costPower: 2,
} as const
