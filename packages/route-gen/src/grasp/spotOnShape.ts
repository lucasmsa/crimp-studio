import type { Limb } from '../beta/types'
import { GRASP, TYPICAL_CM } from '../config/grasp'
import { MOTION } from '../config/motion'
import { radians } from '../geometry'
import { holdDifficulty } from '../grade'
import { isHand, sideOf, type Spot } from '../motion/body'
import { facing, type Hand } from '../motion/hand'
import type { Climber, GenHold } from '../types'
import { distanceField, type DistanceField } from './distanceField'
import { standFoot } from './footStand'
import { graspHand, type Arm } from './handGrasp'
import { intoFrame, outOfFrame, pointIntoFrame, pointOutOfFrame, type HoldShape } from './holdShape'

/* Every limb that uses a hold, and every replan, reads the same grid */
const fields = new WeakMap<Float32Array, DistanceField>()
function fieldOf(shape: HoldShape): DistanceField {
  const known = fields.get(shape.corners) ?? distanceField(shape)
  fields.set(shape.corners, known)
  return known
}

/** Where a hand or foot goes on the real shape of a hold. `arms` is where its arm is at a few moments of the stay, which a foot does not need. */
export function spotOnShape(limb: Limb, hold: GenHold, shape: HoldShape, arms: Arm[], beside: boolean, climber: Climber): Spot {
  const { frame } = shape, field = fieldOf(shape), angle = radians(hold.panelAngleDeg), turn = radians(hold.panelTurnDeg ?? 0), type = hold.type, hardness = holdDifficulty(hold)
  if (!isHand(limb)) {
    const toes = standFoot(field, { worldUp: intoFrame(frame, [0, 1, 0]), across: beside ? sideOf(limb) * MOTION.besideCm : 0, climber })
    return { point: pointOutOfFrame(frame, toes), angle, turn, type, hardness, clear: outOfFrame(frame, GRASP.footClears), toeUp: GRASP.shoe[0][1] * climber.heightCm / TYPICAL_CM, shared: beside }
  }
  const { pose, wrist, tips, clear } = graspHand(field, { hand: limb as Hand, type, arms: arms.map(({ shoulder, pole }) => ({ shoulder: pointIntoFrame(frame, shoulder), pole: intoFrame(frame, pole) })), aside: beside ? MOTION.besideCm : 0, climber })
  const held = facing(outOfFrame(frame, pose.up), outOfFrame(frame, pose.back), pose.grip)
  return { point: pointOutOfFrame(frame, tips), angle, turn, type, hardness, clear: outOfFrame(frame, clear), grasp: { pose: held, wrist: pointOutOfFrame(frame, wrist) } }
}
