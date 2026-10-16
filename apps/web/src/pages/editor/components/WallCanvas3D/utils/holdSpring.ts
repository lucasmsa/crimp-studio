import { SPRING } from '@/lib/motion'

export interface HoldSpringInput {
  visualScale: number
  isDeleting: boolean
  /** The hold is being carried by a drag right now, so it tracks the pointer */
  isCarried: boolean
  /** Reduced motion: every key lands at once */
  reduced: boolean
  posX: number
  posY: number
  /** Unwrapped against the previous goal, so a turn takes the short way */
  rotationZ: number
}

/**
 * What a hold's spring animates toward, and how.
 *
 * Only the scale has a fixed start (it grows in, or shrinks from full size when
 * history takes it off). react-spring 10 records a restated `from` as the start
 * of the next animation, so restating position or rotation every render made R
 * and a refused drop jump to their goal in one frame.
 *
 * Tracking the pointer reads whether the hold is carried, a store fact, rather
 * than the gesture's drag flag: that flag is cleared after the store drops the
 * hold, so the render that sends a refused hold home still read "dragging".
 */
export function holdSpringProps({ visualScale, isDeleting, isCarried, reduced, posX, posY, rotationZ }: HoldSpringInput) {
  return {
    scale: isDeleting ? 0 : visualScale,
    rz: rotationZ,
    px: posX,
    py: posY,
    from: { scale: isDeleting ? visualScale : 0 },
    /* The delete shrink clamps so scale never passes zero, which would flip the
       mesh inside-out for a frame */
    config: (key: string) => (key === 'scale' && isDeleting ? { ...SPRING.hold, clamp: true } : SPRING.hold),
    immediate: (key: string) => reduced || ((key === 'px' || key === 'py') && isCarried),
  }
}

const TURN = Math.PI * 2

/**
 * The angle to animate to: the target, moved by whole turns to sit nearest the
 * previous goal. Stored rotations wrap at 360, so 0 to 350 is a 10 degree turn
 * back, not 350 degrees forward.
 */
export function unwrapRotation(previous: number, target: number): number {
  return target + Math.round((previous - target) / TURN) * TURN
}
