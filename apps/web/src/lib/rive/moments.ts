/**
 * A Rive moment: one compiled .riv from design/rive (ADR-016), its artboard
 * and state machine. Every machine takes a `reduceMotion` boolean.
 */
export interface RiveMomentSpec {
  /** Path under the app's public folder, e.g. `/rive/stamp-saved.riv` */
  src: string
  artboard: string
  stateMachine: string
  /** Contain keeps the whole artboard; cover fills the box and crops */
  fit?: 'contain' | 'cover'
}

export interface RivePlaybackInputs {
  /** The tab is in the background */
  pageHidden: boolean
  /** Any part of the canvas is inside the viewport */
  onScreen: boolean
  /** A hold, seam or shape is being dragged in the editor */
  gestureActive: boolean
  /** A pointer is pressed anywhere, which covers orbits and pans the store does not track */
  pointerHeld: boolean
}

/**
 * Whether a moment may draw this frame. A hidden tab or an off-screen canvas
 * has no one to show it to, and during a drag the frame budget belongs to the
 * wall (ADR-016).
 */
export function riveShouldPlay({ pageHidden, onScreen, gestureActive, pointerHeld }: RivePlaybackInputs): boolean {
  return !pageHidden && onScreen && !gestureActive && !pointerHeld
}

/**
 * How long a stamp stays mounted: the tape's 66-frame play (1.1s at 60fps)
 * plus a margin, after which its canvas is released
 */
export const STAMP_VISIBLE_MS = 1400

export type StampKind = 'saved' | 'cut'

/** True on devices whose main pointer cannot hover (touch), read once at mount */
export function deviceHasNoHover(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none)').matches
}
