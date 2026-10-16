import type { CollisionBox } from '@/stores/wallStore'
import { CM_TO_M } from '@crimp-studio/wall-geometry'

export interface ThumbCamera {
  target: [number, number, number]
  position: [number, number, number]
  /** Orthographic zoom: canvas pixels per metre */
  zoom: number
}

/* Slightly from the right and above, so a hold's depth reads as well as its
   outline, and its shadow falls away from the viewer like on the wall */
const VIEW_DIRECTION: [number, number, number] = [0.3, 0.25, 1]
const VIEW_DISTANCE_M = 3

/* The wider extent plus room for the shadow, which falls down and to the left */
const TILE_MARGIN = 1.35

/** Camera for a model tile: the whole hold, centred, with its shadow */
export function frameHold(box: CollisionBox, canvasPx: number): ThumbCamera {
  const halfW = box.halfW * CM_TO_M
  const halfH = box.halfH * CM_TO_M
  const depth = box.depth * CM_TO_M
  const target: [number, number, number] = [0, 0, depth * 0.5]
  const length = Math.hypot(...VIEW_DIRECTION)
  const position = target.map((value, axis) => value + (VIEW_DIRECTION[axis] / length) * VIEW_DISTANCE_M) as [number, number, number]
  return { target, position, zoom: canvasPx / (2 * Math.max(halfW, halfH) * TILE_MARGIN) }
}
