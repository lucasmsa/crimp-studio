/** Drillis and Contini, as reproduced in Winter; not checked against the book. */
export const SEGMENTS = {
  upperArm: .186, forearm: .146, hand: .108, thigh: .245, shank: .246,
  footHeight: .039, biacromialWidth: .259, hipWidth: .191, hipToShoulder: .288,
  /** Between the shoulder joints, where the arms hinge: the median of 22 climbers (tools/climb-reference/proportions.py). biacromialWidth is the outside of the body. */
  shoulderJointWidth: .185,
  /** Between the hip joints, where the legs hinge, measured the same way. hipWidth is the outside of the body. */
  hipJointWidth: .096,
  /** Modelled: how much of the hand still adds reach once its fingers close on a hold */
  handClosedShare: .7,
} as const

/** Modelled values in degrees, not sourced anatomical measurements. Flexion is zero when straight. */
export const JOINTS = {
  elbow: { min: 0, max: 150 }, knee: { min: 0, max: 155 },
  shoulderDirection: 155, hipDirection: 125,
} as const
