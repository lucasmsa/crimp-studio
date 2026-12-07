import * as THREE from 'three'
import { CM_TO_M, pointOnSurface, type SurfaceFrame } from '@crimp-studio/wall-geometry'

export type TapeLabel = 'top' | 'crux' | null

/** One strip of masking tape on the wall; its length runs along the strip's own X */
export interface TapeStrip {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  lengthM: number
  widthM: number
  label: TapeLabel
}

/* About twice real masking tape (2.5 cm wide): life size, a strip is a few
   pixels across with the whole wall in view and TOP cannot be read */
const START = { lengthCm: 16, widthCm: 5, splayDeg: 28, gapCm: 3 }
const TOP = { lengthCm: 30, widthCm: 9, gapCm: 3, tiltDeg: -3 }
const CRUX = { lengthCm: 34, widthCm: 9.5, tiltDeg: -4 }
/** Off the plywood just enough to never fight it for depth */
const TAPE_LIFT_M = 0.003
/** A hold that has not measured itself yet is taken as this tall, scaled by its size */
const FALLBACK_HALF_HEIGHT_CM = 6
/** The crux arrow floats this far off the wall, so it passes over the holds rather than through them */
const ARROW_LIFT_M = 0.05

const Z = new THREE.Vector3(0, 0, 1)
const turned = (frame: SurfaceFrame, deg: number) =>
  frame.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, THREE.MathUtils.degToRad(deg)))

/** Half a hold's height on its surface, in cm, from its measured box when it has one */
export function holdHalfHeightCm(hold: { size: number; collisionBox?: { halfH: number } }): number {
  return hold.collisionBox?.halfH ?? (FALLBACK_HALF_HEIGHT_CM * hold.size) / 10
}

/**
 * Start tape under a start hold, pointing up at it: one strip per hand, and two
 * splayed into a V, the way a setter tapes a two-hand start.
 */
export function startStrips(frame: SurfaceFrame, hands: 1 | 2, halfHeightCm: number): TapeStrip[] {
  const reach = START.lengthCm / 2
  const v = -(halfHeightCm + START.gapCm + reach * Math.cos(THREE.MathUtils.degToRad(START.splayDeg)))
  const spread = reach * Math.sin(THREE.MathUtils.degToRad(START.splayDeg)) + 0.6
  const placed = hands === 2
    ? [{ u: -spread, angle: 90 - START.splayDeg }, { u: spread, angle: 90 + START.splayDeg }]
    : [{ u: 0, angle: 90 }]
  return placed.map(({ u, angle }) => ({
    position: pointOnSurface(frame, u, v, TAPE_LIFT_M),
    quaternion: turned(frame, angle),
    lengthM: START.lengthCm * CM_TO_M,
    widthM: START.widthCm * CM_TO_M,
    label: null,
  }))
}

/** One strip lettered TOP under the top hold, laid a little askew as a hand would */
export function topStrip(frame: SurfaceFrame, halfHeightCm: number): TapeStrip {
  return {
    position: pointOnSurface(frame, 0, -(halfHeightCm + TOP.gapCm + TOP.widthCm / 2), TAPE_LIFT_M),
    quaternion: turned(frame, TOP.tiltDeg),
    lengthM: TOP.lengthCm * CM_TO_M,
    widthM: TOP.widthCm * CM_TO_M,
    label: 'top',
  }
}

export interface CruxArrow {
  /** The dashed arc, from just off the first hold to just short of the second */
  points: THREE.Vector3[]
  /** The arrowhead: one arm, the tip, the other arm */
  head: [THREE.Vector3, THREE.Vector3, THREE.Vector3]
  label: TapeStrip
}

/**
 * The crux move drawn on the wall: an arc bowed to one side so it does not run
 * over the holds in between, an arrowhead at the hold you move to, and a strip
 * lettered CRUX beside the bow.
 */
export function cruxArrow(from: SurfaceFrame, to: SurfaceFrame): CruxArrow {
  const start = pointOnSurface(from, 0, 0, ARROW_LIFT_M)
  const end = pointOnSurface(to, 0, 0, ARROW_LIFT_M)
  const span = end.clone().sub(start)
  const length = span.length()
  const along = span.clone().normalize()
  const out = Z.clone().applyQuaternion(from.quaternion)
  const side = along.clone().cross(out).normalize()
  if (side.lengthSq() === 0) side.set(1, 0, 0).applyQuaternion(from.quaternion)

  const trim = Math.min(0.07, length * 0.2)
  const a = start.clone().addScaledVector(along, trim)
  const b = end.clone().addScaledVector(along, -trim)
  const bow = start.clone().add(end).multiplyScalar(0.5).addScaledVector(side, length * 0.25)
  const curve = new THREE.QuadraticBezierCurve3(a, bow, b)
  const points = curve.getPoints(24)

  const tangent = curve.getTangent(1)
  const across = tangent.clone().cross(out).normalize()
  const back = b.clone().addScaledVector(tangent, -0.06)
  const head: CruxArrow['head'] = [back.clone().addScaledVector(across, 0.035), b.clone(), back.clone().addScaledVector(across, -0.035)]

  const label: TapeStrip = {
    position: curve.getPoint(0.5).addScaledVector(side, 0.2).addScaledVector(out, TAPE_LIFT_M - ARROW_LIFT_M),
    quaternion: turned(from, CRUX.tiltDeg),
    lengthM: CRUX.lengthCm * CM_TO_M,
    widthM: CRUX.widthCm * CM_TO_M,
    label: 'crux',
  }
  return { points, head, label }
}
