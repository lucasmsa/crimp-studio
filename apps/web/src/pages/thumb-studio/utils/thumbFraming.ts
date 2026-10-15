import type { CollisionBox } from '@/stores/wallStore'
import { CM_TO_M } from '@crimp-studio/wall-geometry'

/**
 * How much of a hold a picture shows: the whole hold with room for its shadow
 * (a model tile), the whole hold edge to edge (a family dot), or a patch of
 * its upper surface, where dual-tex grit and chalk sit (a finish dot).
 */
export type ThumbFrame = 'tile' | 'tight' | 'surface'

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

const HALF_SPAN: Record<ThumbFrame, (halfW: number, halfH: number) => number> = {
  tile: (halfW, halfH) => Math.max(halfW, halfH) * 1.35,
  tight: (halfW, halfH) => Math.max(halfW, halfH) * 1.02,
  surface: (halfW, halfH) => Math.min(halfW, halfH) * 0.3,
}

export function frameHold(box: CollisionBox, frame: ThumbFrame, canvasPx: number): ThumbCamera {
  const halfW = box.halfW * CM_TO_M
  const halfH = box.halfH * CM_TO_M
  const depth = box.depth * CM_TO_M
  /* A surface patch sits above the hold's centre, on the face turned up */
  const lift = frame === 'surface' ? halfH * 0.7 : 0
  const target: [number, number, number] = [0, lift, depth * (frame === 'surface' ? 0.9 : 0.5)]
  const length = Math.hypot(...VIEW_DIRECTION)
  const position = target.map((value, axis) => value + (VIEW_DIRECTION[axis] / length) * VIEW_DISTANCE_M) as [number, number, number]
  return { target, position, zoom: canvasPx / (2 * HALF_SPAN[frame](halfW, halfH)) }
}
