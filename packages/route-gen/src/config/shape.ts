/**
 * The shape real climbers take over their holds, fitted by
 * tools/climb-reference/fit_shape.py to 880 frames of The Way Up (vertical wall, roped).
 * Angles are radians and lengths shares of height. `odd` ones flip with left and
 * right and weigh [right hand above left, right foot above left, hands right of
 * feet]; `even` ones weigh [1, hands above feet, hands apart, feet apart, hands'
 * height difference].
 */
export const SHAPE = {
  odd: {
    turn: [0.293, -0.823, 0.615],
    tilt: [0.170, 0.393, -0.627],
    side: [0.386, -0.352, -0.254],
    twist: [0.012, 0.139, -0.354],
    over: [0.048, -0.152, 0.616],
  },
  even: {
    hipHeight: [0.215, 0.294, 0.009, -0.055, -0.296],
    offWall: [0.397, -0.179, -0.012, -0.079, 0.029],
  },
  /** Did not follow from the holds, so the middle of what was measured */
  lean: 0.09,
} as const
