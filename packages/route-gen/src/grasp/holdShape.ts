import { add, dot, sub } from '../geometry'
import type { Vec3 } from '../types'

/** Where a hold is bolted, in the wall's cm: the bolt, and the surface's right, up and out */
export interface HoldFrame { at: Vec3; right: Vec3; up: Vec3; out: Vec3 }

/** A hold's surface as the wall draws it: corners in cm in its own frame, x to the right, y up the surface, z out of it */
export interface HoldShape { frame: HoldFrame; corners: Float32Array; triangles: Uint32Array | Uint16Array }

/** The real shapes of the holds of a climb, by hold id. A hold that is not here is held at a fixed distance off the wall. */
export type HoldShapes = Readonly<Record<string, HoldShape>>

export const intoFrame = ({ right, up, out }: HoldFrame, direction: Vec3): Vec3 => [dot(direction, right), dot(direction, up), dot(direction, out)]
export const outOfFrame = ({ right, up, out }: HoldFrame, [x, y, z]: Vec3): Vec3 => add(add(add([0, 0, 0], right, x), up, y), out, z)
export const pointIntoFrame = (frame: HoldFrame, point: Vec3): Vec3 => intoFrame(frame, sub(point, frame.at))
export const pointOutOfFrame = (frame: HoldFrame, point: Vec3): Vec3 => add(frame.at, outOfFrame(frame, point))
