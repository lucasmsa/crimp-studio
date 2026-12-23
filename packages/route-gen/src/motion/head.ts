import { MOTION } from '../config/motion'
import { add, mix, sub, unit } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'
import { planeOf, rootsOf, type Body, type Plane } from './body'
import { ease, height } from './frameAt'
import { planesOf, type Move, type RestPose } from './move'

const WALL_PASSES = 8

/** The middle of the head: over the shoulders, tipped toward what the climber looks at, clear of the panels the hands are on and going to */
export function headAt(move: Move, share: number, body: Body, gaze: Vec3, [next, following]: [GenHold, GenHold], climber: Climber): Vec3 {
  const { LH, RH } = rootsOf(body, climber), neck = mix(LH, RH, .5)
  const lean = body.leanDeg * Math.PI / 180, up: Vec3 = [0, Math.cos(lean), Math.sin(lean)], back: Vec3 = [0, -Math.sin(lean), Math.cos(lean)]
  const wanted = unit(add(add(up, back, MOTION.headBack), unit(sub(gaze, neck)), MOTION.headTurn))
  const clearOf = (pose: RestPose, ahead: GenHold) => clear(neck, wanted, [...planesOf(pose, ['LH', 'RH']), planeOf(ahead)], climber)
  return add(neck, unit(mix(clearOf(move.from, next), clearOf(move.to, following), ease(share))), climber.heightCm * MOTION.headUp)
}

function clear(neck: Vec3, wanted: Vec3, planes: Plane[], climber: Climber): Vec3 {
  const length = climber.heightCm * MOTION.headUp
  let direction = wanted
  for (let pass = 0; pass < WALL_PASSES; pass++) for (const plane of planes) {
    const short = MOTION.headOutCm - height(plane, add(neck, direction, length))
    if (short > 0) direction = unit(add(direction, plane.normal, short / length))
  }
  return direction
}
