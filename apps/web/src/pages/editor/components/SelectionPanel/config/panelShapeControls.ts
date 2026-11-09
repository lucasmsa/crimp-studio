import { FRONT_TILT_STEP, MAX_FRONT_TILT, MAX_SHAPE_DEPTH, SHAPE_DEPTH_STEP } from '@crimp-studio/wall-geometry'

/* The sliders step through the kit's sizes, so every stop is a box a builder cuts (ADR-023) */
export const PANEL_SHAPE_CONTROLS = [
  { key: 'depth', min: -MAX_SHAPE_DEPTH, max: MAX_SHAPE_DEPTH, step: SHAPE_DEPTH_STEP },
  { key: 'tilt', min: -MAX_FRONT_TILT, max: MAX_FRONT_TILT, step: FRONT_TILT_STEP },
] as const

export type ShapeControlKey = (typeof PANEL_SHAPE_CONTROLS)[number]['key']

/** A depth or tilt reads by which way it takes the front: in toward the frame, out toward the climber */
export const SIGNED_READOUTS = {
  depth: { in: 'editor.shape.readout.depthIn', out: 'editor.shape.readout.depthOut', flat: 'editor.shape.readout.flat' },
  tilt: { in: 'editor.shape.readout.tiltIn', out: 'editor.shape.readout.tiltOut', flat: 'editor.shape.readout.tiltFlat' },
} as const

export const SHAPE_EDIT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown',
])
