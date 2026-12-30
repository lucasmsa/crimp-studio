import { MOTION } from '../config/motion'
import { add, dot, ease, mix, sub, unit } from '../geometry'
import type { GenHold, Vec3 } from '../types'
import { nearestPlane, spotOf, wallOut, type Plane, type Spot } from './body'
import type { Motion } from './planMotion'
import type { Trunk } from './posture'
import { wayOf } from './residuals'
import { phaseAt } from './timeline'

const WALL_PASSES = 8

/** The middle of the head: over the shoulders, tipped toward what the climber looks at, clear of the panels the hands are on and going to */
export function headAt({ tracks, climber, planes }: Motion, seconds: number, { roots, chest }: Trunk, gaze: Vec3, ahead: [GenHold, GenHold], turned: number): Vec3 {
  const neck = mix(roots.LH, roots.RH, .5), length = climber.heightCm * MOTION.headUp
  const wanted = unit(add(add(chest.up, chest.back, MOTION.headBack), unit(sub(gaze, neck)), MOTION.headTurn))
  if (planes[0].edges) return add(neck, clearOfSheets(neck, wanted, planes, length), length)
  const phases = [phaseAt(tracks.LH, seconds), phaseAt(tracks.RH, seconds)]
  const spots = (landed: boolean) => phases.flatMap(phase => phase.kind === 'on' ? [phase.spot] : phase.kind === 'moving' ? [landed || !phase.from ? phase.to : phase.from] : [])
  const way = Math.max(...phases.map(phase => phase.kind === 'moving' ? ease(wayOf(phase, seconds)) : 0))
  const clearOf = (landed: boolean, next: GenHold) => clear(neck, wanted, [...spots(landed), spotOf('LH', next)], length)
  return add(neck, unit(mix(clearOf(false, ahead[0]), clearOf(true, ahead[1]), Math.max(way, turned))), length)
}

/** With the sheets of the wall known, off whichever is nearest */
function clearOfSheets(neck: Vec3, wanted: Vec3, planes: Plane[], length: number): Vec3 {
  let direction = wanted
  for (let pass = 0; pass < WALL_PASSES; pass++) {
    const at = add(neck, direction, length), { point, normal } = nearestPlane(planes, at), short = MOTION.headOutCm - dot(sub(at, point), normal)
    if (short <= 0) break
    direction = unit(add(direction, normal, short / length))
  }
  return direction
}

function clear(neck: Vec3, wanted: Vec3, spots: Spot[], length: number): Vec3 {
  let direction = wanted
  for (let pass = 0; pass < WALL_PASSES; pass++) for (const { point, angle, turn } of spots) {
    const out = wallOut(angle, turn), short = MOTION.headOutCm - MOTION.handOutCm - dot(sub(add(neck, direction, length), point), out)
    if (short > 0) direction = unit(add(direction, out, short / length))
  }
  return direction
}
