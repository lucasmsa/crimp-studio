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
}

/**
 * Whether a moment may draw this frame. A hidden tab or an off-screen canvas
 * has no one to show it to, and during a drag the frame budget belongs to the
 * wall (ADR-016).
 */
export function riveShouldPlay({ pageHidden, onScreen, gestureActive }: RivePlaybackInputs): boolean {
  return !pageHidden && onScreen && !gestureActive
}
