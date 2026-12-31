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

  /** Which way to face where panels meet: how much a stretched body costs, and a turn of the whole body by fullTurnDeg between two moves */
  facing: { stretchPower: 6, turnCost: .3, fullTurnDeg: 35 },

  /** Fingers and toes meet a hold this far off the wall, and beside its middle when two share it. On the floor a foot stands this far out from its hip. */
  handOutCm: 4, toeOutCm: 2.5, toeOnWallCm: 1, sideCm: 4, besideCm: 4.6,
  /** Fingers go over the top of a hold: this share of its size above the middle, up to a limit */
  handOver: .2, handOverMostCm: 4,
  /** How a hand lies: least it points up the wall, how much it follows the pull across and into the wall */
  handRisesAtLeast: .3, handAcross: .7, handIntoWall: .55,
  /** Shares of the way at which a leaving hand is fully open, and at which it starts to close */
  gripOpens: [.3, .72],
  /** Two-link limbs stop just short of locked straight; the solver aims a little shorter still */
  straightest: .995, reachMargin: .985,

  waistUp: .077, shoulderRise: .028, ankleToToes: .089,
  /** Own side, up, ahead: a usual reach, then where the joint points at zero and at a quarter turn. An elbow goes from out to down, a knee from ahead to out. */
  elbowHinge: { reach: [.3, .6, .75], atZero: [1, 0, 0], atQuarter: [0, -1, 0] },
  kneeHinge: { reach: [.25, -.8, .55], atZero: [0, 0, 1], atQuarter: [1, 0, 0] },
  /** A foot turns with its knee, up to a limit. Two feet on one hold stay nearly straight, or their heels would meet. */
  footTurnShare: .7, footTurnMax: 65 * deg, footTurnShared: 4 * deg, footTurnFloor: .15,
  /** Where relaxed toes point, from the shin toward its front, and how far an ankle turns them from there before it hurts */
  ankle: { rest: 52 * deg, easy: 36 * deg },
  /** The sole's slope from flat to fully up on the toes, and how stretched the leg is when the heel starts and stops rising */
  toeHeel: [35 * deg, 62 * deg], floorHeel: [26 * deg, 72 * deg], heelUpFrom: .85, heelUpTo: 1.02,

  /** Seconds before a limb leaves, off the wall, and after it lands */
  times: {
    hand: { before: .35, flight: .52, flightPerCm: .0037, after: .35 },
    foot: { before: .2, flight: .5, flightPerCm: .005, after: .2 },
    jump: { before: .7, flight: .4, flightPerCm: .0015, after: .5 },
    unknownCm: 110, swing: 1.4, finish: .5,
  },
  /** A move is given longer until no joint goes faster than this, at most this much longer each time it is planned */
  fastestCmPerSecond: 420, slowerRounds: 4, slowerMost: 1.6,
  pace: 1.15, cruxSlowdown: 1.35,
  /** Limbs the jump leaves behind come off this far into the flight, or as soon as they are this far out of reach: they would pin a body that has to rise, which then leaps when they let go */
  releaseShare: .6, outOfReachCm: 1, releaseRounds: 4,
  sampleSeconds: .1,
  /** The solver stops after this many rounds, or once a round gains less than this share */
  solverRounds: 40, solverStopsAt: 1e-3,

  /** What the solver weighs, each as the size of a miss that costs one: for the posture, about how much real climbers vary */
  weigh: {
    reachCm: .25, movingReachCm: 3, wallCm: .8, itselfCm: .4,
    straightArm: .12, bentArmFrom: .84, lockedArm: .04, lockedArmFrom: .94, bentLeg: .08, bentLength: .64, standingLeg: .03, standingLength: .97,
    offWallCm: 6, balanceCm: 14, hipHeightCm: 8, lean: 9 * deg, tilt: 4.5 * deg, turn: 11 * deg,
    bend: 9 * deg, side: 6 * deg, twist: 9 * deg, knee: 14 * deg, elbow: 15 * deg, limit: 2 * deg, direction: .04,
    hipAcceleration: 60, turnAcceleration: 1.6, swivelAcceleration: 6, jumpAcceleration: 4, startSpeed: 4,
    swingAcceleration: 60, swingCm: 1.5, ankle: .2,
    /** How far from gravity a body in the air speeds up, in cm a second each second */
    fallAcceleration: 5, thrownCm: 2,
    /** The body's weight: off where it can be held still, how much of what a hold takes a hand uses, and hips over the lower hand */
    offBalanceCm: 1, handStrain: .5, overHandCm: .6,
  },
  /** Modelled (ADR-035): a limb hands its load over in the last seconds before it leaves and takes it up in the first after it lands, how tiring it is to load it in between, and from how far off balance on the body stops trying harder */
  weight: { shiftSeconds: .6, unloaded: 1e5, easesOffCm: 3 },
  /** Hips stay at least this far under the wrist of the lower hand that holds */
  hipsUnderHandCm: 1,
  /** Which way a knee and an elbow like to point, and how far they go */
  kneeRest: 29 * deg, kneeRange: [-25 * deg, 85 * deg], elbowRest: 46 * deg, elbowRange: [-20 * deg, 110 * deg],
  bendRange: [-25 * deg, 35 * deg], sideRange: [-25 * deg, 25 * deg], twistRange: [-35 * deg, 35 * deg],
  tiltRange: [-50 * deg, 50 * deg], turnRange: [-65 * deg, 65 * deg], leanRange: [-40 * deg, 60 * deg],
  /** The fit keeps to the average turn over given holds; real hips turn this much more from climb to climb */
  turnGain: 1.5,
  /** Where a free foot counts as standing, beside the other one */
  feetApart: .2,
  /** How much of an overhang the trunk takes on, and how far the hips sag off one, as a share of height at a roof */
  leanWithWall: .75, sagWithWall: .12,
  /** Nearest the wall each part may come, in cm */
  clear: { pelvis: 14, chest: 19, root: 12, knee: 7, elbow: 5 },
  /** Modelled: how thick the body is, in cm, and the ends that sit inside the next part, as a share of the bone and in cm for the trunk */
  thickness: { radius: { thigh: 6, shin: 4, upperArm: 4, forearm: 3, trunk: 10 }, inHip: .35, inShoulder: .4, trunkEnds: 6 },
  /** The fastest a limb in the air moves aside for the rest of the body, and the room it leaves */
  aside: { cmPerSecond: 60, roomCm: 1 },
  /** A step on the way down to a jump, in cm */
  jumpSinkCm: 14,
  /** Modelled (ADR-035): a jump that holds nothing on its way is pushed off this hard at most, as a share of gravity, rises at least this far in the air, crosses the wall no faster than this, and crouches no lower over its feet than this share of height */
  throw: { atMostG: 1.3, leastRiseCm: 3, acrossCmPerSecond: 200, crouchPerHeight: .22 },
  /** Modelled (ADR-035): how far the hips dip before a reach and how far over their usual height the legs push them by the catch, in full from a reach of fullCm and not at all under fromCm. The dip is deepest this far into the time before the hand lifts. */
  push: { dipCm: 4, overCm: 6, fromCm: 25, fullCm: 60, dipShare: .6 },

  /** How far a limb comes off the wall on its way, and how much of that a hand also goes out to its side, to clear the chest */
  limbOutCm: 10, handAside: 1.2,
  /** The shortest a limb folds to as it passes its shoulder or hip, as a share of its length, and which way it goes round */
  openWhilePassing: .6, handPasses: [1, 0, 0], footPasses: [.3, -.7, .3],
  /** A free hand goes round its shoulder to the next hold: out to its side and toward the wall, as shares of the arm */
  handRound: [.75, .1, -.45],
  /** The middle of the head over the shoulder line, tipped off the wall and toward the next hold, and never nearer a panel than headOutCm */
  headUp: .114, headBack: .2, headTurn: .25, headOutCm: 12,

  /** A free limb from its shoulder or hip: to its own side, up, off the wall */
  flag: [.1, -.36, -.2], hang: [.03, -.47, .02], freeHand: [.08, -.16, -.17],
  /** How a free limb follows the body: swings a second in radians, and the share of critical damping */
  follow: { flag: { rate: 7, damping: .9 }, hang: { rate: 4.1, damping: .18 }, freeHand: { rate: 6, damping: .8 } },
  letGoSeconds: .25, looseFoot: .7,
  /** A hand let go close to its shoulder drifts out to this share of the arm, in this many seconds, rather than folding up */
  freeHandOpen: .6, freeHandOpensIn: .35,
  /** How near the wall a free limb's end, knee and elbow come, and how fast the whole limb drifts off it for the last two */
  legsFollowTrunk: .5, freeOutCm: 9, freeKneeOutCm: 6, freeElbowOutCm: 2, freeOutCmPerSecond: 150, clearingTurn: 9,
  /** One hanging leg swings this much quicker than the other, so they do not move as one */
  legsApart: .08,
  /** The body on its hands alone, as a pendulum: its share of critical damping, its length as a share of height, how near the wall it rests, and how much of the fall's speed the catch lets through */
  dangle: { damping: .14, length: .62, offWallCm: 18, carried: .95, mostCmPerSecond: 110 },
} as const
