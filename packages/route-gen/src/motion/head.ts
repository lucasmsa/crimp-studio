import { MOTION } from '../config/motion'
import { add, dot, ease, mix, sub, unit } from '../geometry'
import type { GenHold, Vec3 } from '../types'
import { spotOf, wallOut, type Spot } from './body'
import type { Motion } from './planMotion'
import type { Trunk } from './posture'
import { wayOf } from './residuals'
import { phaseAt } from './timeline'

const WALL_PASSES = 8

/** The middle of the head: over the shoulders, tipped toward what the climber looks at, clear of the panels the hands are on and going to */
export function headAt({ tracks, climber }: Motion, seconds: number, { roots, chest }: Trunk, gaze: Vec3, ahead: [GenHold, GenHold], turned: number): Vec3 {
  const neck = mix(roots.LH, roots.RH, .5), length = climber.heightCm * MOTION.headUp
  const wanted = unit(add(add(chest.up, chest.back, MOTION.headBack), unit(sub(gaze, neck)), MOTION.headTurn))
  const phases = [phaseAt(tracks.LH, seconds), phaseAt(tracks.RH, seconds)]
  const spots = (landed: boolean) => phases.flatMap(phase => phase.kind === 'on' ? [phase.spot] : phase.kind === 'moving' ? [landed || !phase.from ? phase.to : phase.from] : [])
  const way = Math.max(...phases.map(phase => phase.kind === 'moving' ? ease(wayOf(phase, seconds)) : 0))
  const clearOf = (landed: boolean, next: GenHold) => clear(neck, wanted, [...spots(landed), spotOf('LH', next)], length)
  return add(neck, unit(mix(clearOf(false, ahead[0]), clearOf(true, ahead[1]), Math.max(way, turned))), length)
}

function clear(neck: Vec3, wanted: Vec3, spots: Spot[], length: number): Vec3 {
  let direction = wanted
  for (let pass = 0; pass < WALL_PASSES; pass++) for (const { point, angle } of spots) {
    const out = wallOut(angle), short = MOTION.headOutCm - MOTION.handOutCm - dot(sub(add(neck, direction, length), point), out)
    if (short > 0) direction = unit(add(direction, out, short / length))
  }
  return direction
}
