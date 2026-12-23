const deg = Math.PI / 180

/**
 * How the climber figure moves (ADR-033). Lengths ending in Cm are cm, other
 * lengths are shares of height, angles are radians. The move times and the
 * posture come from tools/climb-reference; the rest is modelled.
 */
export const MOTION = {
  /** The coarse hip search that gives the solver its first guess */
  gridCm: 8, sidewaysCm: 56, belowTopHandCm: 170, aboveTopHandCm: 10,
  leanDeg: [-20, -10, 0, 10, 20], depthPerHeight: [.1, .17],
  travelCost: .2, offBalanceCost: 1.6, highFootCost: 1.5, footBelowHipCm: 25,
  leanCost: .25, bentArmCost: 4000, straightArm: .95, crouchedLegCost: 4000, openLeg: .6, overFootCost: .15, depthCost: .5,

  /** Fingers and toes meet a hold this far off the wall, and to their own side of its middle */
  handOutCm: 5, toeOutCm: 2.5, sideCm: 4,
  /** Two-link limbs stop just short of locked straight; the solver aims a little shorter still */
  straightest: .995, reachMargin: .985,

  waistUp: .077, shoulderRise: .028, ankleToToes: .089,
  /** Own side, up, ahead: a usual reach, then where the joint points at zero and at a quarter turn. An elbow goes from out to down, a knee from ahead to out. */
  elbowHinge: { reach: [.3, .6, .75], atZero: [1, 0, 0], atQuarter: [0, -1, 0] },
  kneeHinge: { reach: [.25, -.8, .55], atZero: [0, 0, 1], atQuarter: [1, 0, 0] },
  /** A foot turns with its knee, up to a limit */
  footTurnShare: .7, footTurnMax: 65 * deg, footTurnFloor: .15,
  /** The sole's slope from flat to fully up on the toes, and how stretched the leg is when the heel starts and stops rising */
  toeHeel: [35 * deg, 62 * deg], floorHeel: [26 * deg, 72 * deg], heelUpFrom: .85, heelUpTo: 1.02,

  /** Seconds before a limb leaves, off the wall, and after it lands */
  times: {
    hand: { before: .4, flight: .45, flightPerCm: .0037, after: .35 },
    foot: { before: .2, flight: .5, flightPerCm: .005, after: .2 },
    jump: { before: .7, flight: .4, flightPerCm: .0015, after: .5 },
    unknownCm: 110, swing: 1.4, finish: .5,
  },
  pace: 1.15, cruxSlowdown: 1.35,
  /** Limbs the jump leaves behind come off this far into the flight */
  releaseShare: .6,
  sampleSeconds: .1,
  /** The solver stops after this many rounds, or once a round gains less than this share */
  solverRounds: 40, solverStopsAt: 1e-4,

  /** What the solver weighs, each as the size of a miss that costs one: for the posture, about how much real climbers vary */
  weigh: {
    reachCm: .25, movingReachCm: 3, wallCm: .8,
    straightArm: .12, bentArmFrom: .9, bentLeg: .1, bentLength: .72, standingLeg: .05, standingLength: .97,
    offWallCm: 6, balanceCm: 14, hipHeightCm: 8, lean: 9 * deg, tilt: 4.5 * deg, turn: 11 * deg,
    bend: 9 * deg, side: 6 * deg, twist: 9 * deg, knee: 14 * deg, elbow: 15 * deg, limit: 2 * deg, direction: .04,
    hipAcceleration: 70, turnAcceleration: 1.6, swivelAcceleration: 6, jumpAcceleration: 4, startSpeed: 4,
    swingAcceleration: 60, swingCm: 1.5,
  },
  /** Which way a knee and an elbow like to point, and how far they go */
  kneeRest: 22 * deg, kneeRange: [-25 * deg, 85 * deg], elbowRest: 46 * deg, elbowRange: [-20 * deg, 110 * deg],
  bendRange: [-25 * deg, 35 * deg], sideRange: [-25 * deg, 25 * deg], twistRange: [-35 * deg, 35 * deg],
  tiltRange: [-50 * deg, 50 * deg], turnRange: [-65 * deg, 65 * deg], leanRange: [-40 * deg, 60 * deg],
  /** The fit keeps to the average turn over given holds; real hips turn this much more from climb to climb */
  turnGain: 1.5,
  /** Where a free foot counts as standing, beside the other one */
  feetApart: .2,
  /** How much of an overhang the trunk takes on, and how far the hips sag off one, as a share of height at a roof */
  leanWithWall: .75, sagWithWall: .12,
  /** Nearest the wall each part may come, in cm */
  clear: { pelvis: 14, chest: 14, root: 11, knee: 7, elbow: 5 },
  /** A step on the way down to a jump, in cm */
  jumpSinkCm: 14,

  /** How far a limb comes off the wall on its way, and how much of that a hand also goes out to its side, to clear the chest */
  limbOutCm: 10, handAside: 1.2,
  /** The shortest a limb folds to as it passes its shoulder or hip, as a share of its length, and which way it goes round */
  openWhilePassing: .5, handPasses: [.7, .5, 0], footPasses: [.3, -.7, .3],
  /** A free hand goes round its shoulder to the next hold: out to its side and toward the wall, as shares of the arm */
  handRound: [.75, .1, -.45],
  /** The middle of the head over the shoulder line, tipped off the wall and toward the next hold, and never nearer a panel than headOutCm */
  headUp: .114, headBack: .2, headTurn: .25, headOutCm: 12,

  /** A free limb from its shoulder or hip: to its own side, up, off the wall */
  flag: [.1, -.36, -.2], hang: [.03, -.47, .02], freeHand: [.1, -.3, .06],
  /** How a free limb follows the body: swings a second in radians, and the share of critical damping */
  follow: { flag: { rate: 7, damping: .9 }, hang: { rate: 4.1, damping: .18 }, freeHand: { rate: 6, damping: .5 } },
  toesDropSeconds: .25, looseFoot: .7,
  legsFollowTrunk: .5, freeOutCm: 9, freeKneeOutCm: 6, freeElbowOutCm: 2,
  /** One hanging leg swings this much quicker than the other, so they do not move as one */
  legsApart: .08,
  /** The body on its hands alone, as a pendulum: its share of critical damping, its length as a share of height, how near the wall it rests, and how much of the fall's speed the catch lets through */
  dangle: { damping: .14, length: .62, offWallCm: 18, carried: .95, mostCmPerSecond: 110 },
} as const
