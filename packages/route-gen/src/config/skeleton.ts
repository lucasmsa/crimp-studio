/** Drillis and Contini, as reproduced in Winter; not checked against the book. */
export const SEGMENTS = {
  upperArm: .186, forearm: .146, hand: .108, thigh: .245, shank: .246,
  footHeight: .039, biacromialWidth: .259, hipWidth: .191, hipToShoulder: .288,
} as const

/** Modelled values in degrees, not sourced anatomical measurements. Flexion is zero when straight. */
export const JOINTS = {
  elbow: { min: 0, max: 150 }, knee: { min: 0, max: 155 },
  shoulderDirection: 155, hipDirection: 125,
} as const
