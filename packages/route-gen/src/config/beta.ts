/** Modelled solver settings and difficulty coefficients; these are not calibrated grades. */
export const BETA = {
  // Measured in headless Chrome on the /problems page: 0.4 to 0.8 ms per expansion, so 36,000 keeps the slowest under 30 s.
  poolExpansions: 36000,
  maxExpansions: 12000,
  pelvisSide: [-.2, 0, .2], pelvisStep: .08, bodyDepth: [.10], torsoLeanDeg: [-20, 0, 20],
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
  crossedFeetCm: 10, crossedFeetDifficulty: .5,
  // Search cost only: matching or sharing even a jug is a move that gains nothing. Above 5 a hand crosses a metre past
  // the other to dodge a match.
  matchAvoidance: 5, sharedFootAvoidance: 4,
  baseCost: .15, costPower: 2,
} as const
