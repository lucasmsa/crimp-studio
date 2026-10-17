import { DURATION } from '@/lib/motion'
import { colors } from '@/lib/colors'

/** The pointer glow on an empty wall: which T-nuts it reaches, how it draws, how it moves */
export const EMPTY_WALL_GLOW = {
  /** T-nuts within this many bolt spacings of the pointer darken */
  radiusBolts: 3,
  /** How far a fully lit T-nut goes toward ink */
  darken: 0.85,
  /** A lit T-nut's radius in metres; the texture draws them at 8mm */
  litBoltRadiusM: 0.013,
  /** Dashes around the landing ring */
  ringDashes: 14,
  ink: colors.scene.outline,
  fadeMs: DURATION.fast,
  touch: {
    growMs: DURATION.emphasis,
    holdMs: 1200,
    fadeMs: DURATION.base,
  },
} as const
