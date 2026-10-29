import { MAX_FRONT_TILT, MAX_SHAPE_DEPTH, MAX_SIDE_LEAN } from '@crimp-studio/wall-geometry'

/* The front slider holds the sides' lean negated, so dragging right squares the
   sides up and makes the front bigger (ADR-021) */
export const PANEL_SHAPE_CONTROLS = [
  { key: 'depth', min: -MAX_SHAPE_DEPTH, max: MAX_SHAPE_DEPTH, step: 1 },
  { key: 'lean', min: -MAX_SIDE_LEAN, max: 0, step: 1 },
  { key: 'tilt', min: -MAX_FRONT_TILT, max: MAX_FRONT_TILT, step: 1 },
] as const

export type ShapeControlKey = (typeof PANEL_SHAPE_CONTROLS)[number]['key']

/** A depth or tilt reads by which way it takes the front: in toward the frame, out toward the climber */
export const SIGNED_READOUTS = {
  depth: { in: 'editor.shape.readout.depthIn', out: 'editor.shape.readout.depthOut', flat: 'editor.shape.readout.flat' },
  tilt: { in: 'editor.shape.readout.tiltIn', out: 'editor.shape.readout.tiltOut', flat: 'editor.shape.readout.tiltFlat' },
} as const

export const FRONT_READOUT = 'editor.shape.readout.front'

export const SHAPE_EDIT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown',
])
