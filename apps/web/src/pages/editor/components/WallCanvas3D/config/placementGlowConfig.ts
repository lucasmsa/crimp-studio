import { DURATION } from '@/lib/motion'
import { colors } from '@/lib/colors'

/** The pointer glow while Place Holds is armed: which T-nuts it reaches, how it draws, how it moves */
export const PLACEMENT_GLOW = {
  /** T-nuts within this many bolt spacings of the pointer darken */
  radiusBolts: 3,
  /** How far a fully lit T-nut goes toward ink */
  darken: 0.85,
  /** A lit T-nut's radius in metres; the texture draws them at 8mm */
  litBoltRadiusM: 0.013,
  /** Dashes around the landing ring */
  ringDashes: 14,
  ink: colors.scene.outline,
  /** The ring where a click would be refused: the red a blocked hold turns */
  refused: colors.error,
  /**
   * How far the refused red goes toward ink. Plain fall-red on lit plywood is
   * 2.9:1, under the 3:1 a thin graphic needs; a quarter of ink makes it 4.3:1
   */
  refusedInk: 0.25,
  fadeMs: DURATION.fast,
  touch: {
    growMs: DURATION.emphasis,
    holdMs: 1200,
    fadeMs: DURATION.base,
  },
} as const
