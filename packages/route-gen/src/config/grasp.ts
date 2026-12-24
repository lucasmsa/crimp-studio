import type { HoldType } from '../types'

/** The height the lengths below are given for */
export const TYPICAL_CM = 175

/** How a hand and a foot find their place on a hold's real shape (ADR-033). Lengths are cm on a climber of 175 cm, angles degrees. */
export const GRASP = {
  /** Half the thickness of a finger at its first joint, its second, its last and its tip, and of the thumb */
  fingerRadii: [.85, .8, .75, .75], thumbRadii: [1.15, 1, .9],
  /** Skin gives this much before a finger counts as inside the hold */
  skinCm: .15,
  /** The palm and knuckles as balls: toward the thumb, up the hand, out of its back, and their radius */
  palm: [[-2.4, 7.4, 0, 1.3], [0, 8, 0, 1.3], [2.4, 7.6, 0, 1.3], [-2, 3.6, -.1, 1.7], [1.8, 3.6, -.1, 1.7], [0, .4, 0, 1.7], [-2.9, 8.7, 0, .85], [-1, 9.3, 0, .85], [1, 9.5, 0, .85], [3, 9.3, 0, .85]],
  /** Points down the forearm from the wrist, and its radius there */
  forearm: [[5, 2.6], [11, 3.2], [17, 3.8]],

  /** Turns tried for the hand: about the way off the surface, how far its fingers point into the surface, and about its own length */
  rolls: [-50, -25, 0, 25, 50], intoSurface: [-10, 20, 45, 70, 95], twists: [-25, 0, 25],
  /** How many moments of a stay the hand is suited to */
  armMoments: 3,
  /** Places on the hold tried for the fingertips, and how many of the best are worked out in full */
  seeds: 90, refined: 20, polished: 3,
  /** Steps of the search round the best places, in cm and degrees */
  steps: [[1.2, 12], [.6, 6], [.3, 3], [.15, 1.5]],

  /** How far each finger joint bends, and the thumb: out from the palm, then its two joints */
  fingerRange: [[-25, 95], [0, 112], [-12, 82]], thumbRange: [[5, 75], [-10, 75], [-15, 70]],
  /** What a miss of one costs: a tip off the surface, a finger inside it, a joint away from the usual grip, a palm or forearm inside */
  weigh: {
    tip: 9, inside: 90, bend: 1 / 1800, thumb: .8, palmInside: 30, forearmInside: 2,
    /** A surface that does not hold the pull, the hand turned from its arm, and tips away from where the hold is grabbed */
    slips: 9, wrist: 18, aside: .05, far: .05, crowds: 3, enclosed: 7, outOfReach: 3,
  },
  /** How far up or down a big hold a hand or foot may go before it costs: the beta counts on it being at the bolt */
  nearCm: 10,
  /** The least a surface should face against the pull, as a cosine, the least that pull counts as downward, and how far a wrist turns before it hurts */
  holdsFrom: .8, bearsDown: .5, easyWrist: 25,
  /** Types whose thumb presses back; on the others it may stay clear */
  thumbPresses: ['pinch', 'jug', 'sloper', 'volume'] as readonly HoldType[],

  /** A foot leaves a hold and comes onto it by way of a point this far to the right, up and out of it */
  footClears: [0, 5, 6],
  /** A hand picks its own way off, of these, by which keeps its fingers out of the hold: how far it goes, and the shares of it looked at */
  handClears: [[0, .6, .8], [0, 0, 1], [0, 1, .4], [0, .9, 0], [.6, .3, .7], [-.6, .3, .7], [.8, .6, .2], [-.8, .6, .2], [0, -.5, .9]], clearsBy: 8, clearShares: [.12, .3, .6, 1],

  /** The shoe as balls: along the foot from the ankle, up off its sole, aside, and their radius. The first is the toes. */
  shoe: [[15.6, .8, 0, 1.8], [12, .7, 2, 2], [12, .7, -2, 2], [8, .2, 0, 2.8], [3, -1, 0, 3.3]],
  /** The slopes and turns a planted foot takes while the leg moves over it */
  footPitch: [35, 62], footTurns: [-30, 0, 30],
  footWeigh: { inside: 6, slips: 14, aside: .06, deep: .12, high: .05 }, footSeeds: 500, footHoldsFrom: .85,
} as const
