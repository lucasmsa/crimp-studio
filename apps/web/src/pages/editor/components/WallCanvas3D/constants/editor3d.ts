import { MOUSE } from 'three'
import { BOLT_PITCH_M } from '../utils/placementGlow'

export const CAMERA = {
  FOV: 50,
  NEAR: 0.1,
  FAR: 100,
  INITIAL_DISTANCE: 6,
} as const

/** Vertical screen travel to bend, independent of camera orbit or zoom. */
export const BEND_DEGREES_PER_PIXEL = 0.25

export const ORBIT_CONTROLS = {
  MIN_POLAR_ANGLE: Math.PI / 6,       // 30°
  MAX_POLAR_ANGLE: (Math.PI * 2) / 3, // 120°
  MIN_AZIMUTH_ANGLE: -Math.PI / 4,    // -45°
  MAX_AZIMUTH_ANGLE: Math.PI / 4,     // 45°
  MIN_DISTANCE: 2,
  MAX_DISTANCE: 15,
} as const

/* Middle drag pans like the hand in an image editor; the wheel zooms. Space
   held swaps LEFT to a pan at runtime (useHandPan) */
export const ORBIT_MOUSE_BUTTONS = {
  LEFT: MOUSE.ROTATE,
  MIDDLE: MOUSE.PAN,
  RIGHT: MOUSE.PAN,
} as const

/** Held, it turns a left drag into a pan. KeyboardEvent.code, so it holds on any layout */
export const HAND_PAN_KEY = 'Space'

export const KEYBOARD_SHORTCUTS = {
  DELETE_HOLD: ['Backspace', 'Delete'] as readonly string[],
  ROTATE_HOLD: ['r', 'R'] as readonly string[],
  /* Escape alone: Enter activates whatever control the popover has focused,
     so closing the selection on it would undo the click it just made */
  DESELECT: ['Escape'] as readonly string[],
  FRAME_WALL: ['f', 'F'] as readonly string[],
  /* The keypad's + and - arrive as the same keys; with Cmd or Ctrl they stay the browser's zoom */
  GROW_HOLD: ['+', '='] as readonly string[],
  SHRINK_HOLD: ['-', '_'] as readonly string[],
  NUDGE_UP: ['ArrowUp', 'w', 'W'] as readonly string[],
  NUDGE_DOWN: ['ArrowDown', 's', 'S'] as readonly string[],
  NUDGE_LEFT: ['ArrowLeft', 'a', 'A'] as readonly string[],
  NUDGE_RIGHT: ['ArrowRight', 'd', 'D'] as readonly string[],
  /* With Cmd or Ctrl held. Shift turns UNDO into redo; REDO is the Ctrl+Y that
     Windows users reach for instead */
  UNDO: ['z', 'Z'] as readonly string[],
  REDO: ['y', 'Y'] as readonly string[],
} as const

/** Hold nudge distance in cm: one T-nut, since holds bolt to the grid (ADR-025) */
export const NUDGE_DISTANCE = BOLT_PITCH_M * 100

/** Hold nudge distance with Shift key in cm: four T-nuts, half a sheet */
export const NUDGE_DISTANCE_SHIFT = 4 * NUDGE_DISTANCE

/** Rotation step in degrees */
export const ROTATION_STEP = -10

/**
 * Hold stand-ins live on this layer only: the camera never draws them (the
 * instanced batches do), while box selection still reads their geometry and
 * transform
 */
export const HOLD_PROXY_LAYER = 31
