/** How the climber figure moves (ADR-032). Modelled for reading a beta, not measured from climbers. */
export const MOTION = {
  /** Grid the hips are searched on, shared by every stance so they can stay put across steps */
  gridCm: 8, sidewaysCm: 56, belowTopHandCm: 170, aboveTopHandCm: 10,
  leanDeg: [-20, -10, 0, 10, 20], depthPerHeight: [.1, .17],
  /** What the hip path trades off: hip travel squared in cm² against posture */
  travelCost: .2, offBalanceCost: 1.6, highFootCost: 1.5, footBelowHipCm: 25,
  leanCost: .25, bentArmCost: 4000, straightArm: .95, crouchedLegCost: 4000, openLeg: .6, overFootCost: .15, depthCost: .5,
  /** Hands and feet meet a hold this far off the wall, and to their own side of its middle */
  handOutCm: 5, ankleOutCm: 14, sideCm: 4,
  /** Two-link limbs stop just short of locked straight */
  straightest: .995,
  clearanceCm: 9,
  /** Share of a step at which the limb leaves and lands; the body moves first and settles after */
  lift: .32, land: .78, shiftBeforeLift: .4, shiftBeforeLand: .85,
  jumpLift: .38, jumpLand: .76, jumpSinkCm: 14,
  /** How far the hips lean over what holds the climber while a limb is off */
  weightShiftCm: 6,
  /** A floor foot may rise this far onto its toes */
  tiptoeCm: 12,
  limbOutCm: 12,
  /** The middle of the head: this far from the shoulder line as a share of height, tipped off the wall and toward the next hold, and never nearer a panel than headOutCm */
  headUp: .114, headBack: .2, headTurn: .25, headOutCm: 12,
  /** A free limb from its shoulder or hip, as shares of height: to its own side, up, off the wall */
  flag: [.26, -.36, 0], hang: [.04, -.45, 0], freeHand: [.1, -.3, .06],
  /** Where the toes of a free foot point: own side, up, off the wall */
  freeToes: [.35, -.7, -.6],
  /** Where an elbow or knee may point (own side, up, off the wall), most natural first; each later one costs a little more */
  elbowPoles: [[.75, -.75, .45], [.45, -.45, .77], [.3, -.95, .1], [0, -.3, .95], [.95, 0, .3], [.6, .5, .62], [-.3, -.55, .78]],
  kneePoles: [[.95, .35, .3], [.65, .2, .73], [.3, .5, .8], [.9, -.2, .4], [0, .2, .98], [.55, .8, .25], [-.3, .5, .8]],
  lessNaturalBendCost: 4, insideWallCost: 100, jointOutCm: 3,
  /** Which way a limb goes round when it swings far: out to its side and off the wall */
  swingVia: [.9, 0, .25], crossesOver: .15,
  seconds: { hand: 2, foot: 1.1, jump: 1.8 }, cruxSlowdown: 1.5,
  /** A move takes longer than its seconds rather than any joint going faster than this */
  fastestCmPerSecond: { reach: 330, jump: 400 },
} as const
