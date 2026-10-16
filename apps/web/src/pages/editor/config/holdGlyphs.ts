import { colors } from '@/lib/colors'
import type { HoldFinish } from '@/stores/wallStore'
import { WOOD_SWATCHES } from './holdSwatches'
import type { VolumeFamily } from './volumeFamilies'

/**
 * Two-tone glyphs for the hold card's family and finish buttons (ADR-015):
 * an ink outline over the material colour, drawn on a 24-unit grid. Every
 * family is the same box with one trait exaggerated (Ply: sharp corners and
 * bolt holes; Glass: rounded edges and a gloss streak; Macro: a lumpy outline
 * and eroded pits), and every finish is a hold seen face on.
 */
export interface GlyphLayer {
  d: string
  fill: string
  stroke: string
  width: number
  join: 'round' | 'miter'
}

/* The outline follows the button's text colour, so it flips with the selected state */
const INK = 'currentColor'
const NONE = 'none'
/* Gloss and chalk: the cream the dark theme writes its text in */
const MARK = colors.dark.text
const GRIT = colors.scene.outline
const GRAIN = WOOD_SWATCHES.find((swatch) => swatch.key === 'walnut')!.hex

export const FAMILY_GLYPHS: Record<VolumeFamily, GlyphLayer[]> = {
  plywood: [
    { d: 'M3.5 9.5L8 5H19V16L14.5 20.5H3.5Z', fill: colors.glyphs.volume, stroke: NONE, width: 0, join: 'round' },
    { d: 'M3.5 9.5H14.5V20.5H3.5Z M3.5 9.5L8 5H19L14.5 9.5 M19 5V16L14.5 20.5', fill: NONE, stroke: INK, width: 1.5, join: 'miter' },
    { d: 'M5.65 13.2A1.35 1.35 0 1 0 8.35 13.2A1.35 1.35 0 1 0 5.65 13.2Z', fill: NONE, stroke: INK, width: 1.1, join: 'round' },
    { d: 'M6.65 13.2A0.35 0.35 0 1 0 7.35 13.2A0.35 0.35 0 1 0 6.65 13.2Z', fill: INK, stroke: NONE, width: 0, join: 'round' },
    { d: 'M9.65 17A1.35 1.35 0 1 0 12.35 17A1.35 1.35 0 1 0 9.65 17Z', fill: NONE, stroke: INK, width: 1.1, join: 'round' },
    { d: 'M10.65 17A0.35 0.35 0 1 0 11.35 17A0.35 0.35 0 1 0 10.65 17Z', fill: INK, stroke: NONE, width: 0, join: 'round' },
  ],
  fibreglass: [
    { d: 'M6.2 20.5H12.4Q14.4 20.5 15.8 19.1L18.1 16.8Q19.5 15.4 19.5 13.4V7.8Q19.5 5 16.7 5H10.6Q8.6 5 7.2 6.4L4.9 8.7Q3.5 10.1 3.5 12.1V17.8Q3.5 20.5 6.2 20.5Z', fill: colors.glyphs.volume, stroke: NONE, width: 0, join: 'round' },
    { d: 'M6.2 20.5H12.4Q14.4 20.5 15.8 19.1L18.1 16.8Q19.5 15.4 19.5 13.4V7.8Q19.5 5 16.7 5H10.6Q8.6 5 7.2 6.4L4.9 8.7Q3.5 10.1 3.5 12.1V17.8Q3.5 20.5 6.2 20.5Z M4.3 10.4Q5.6 9.5 8 9.5H12.4Q14.5 9.5 14.5 11.6V20.2 M14.6 10.1L18.9 5.9', fill: NONE, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M6.3 12.6Q6.6 11.6 8.4 11.6', fill: NONE, stroke: MARK, width: 1.6, join: 'round' },
  ],
  macro: [
    { d: 'M4 10Q3 12.2 3.9 14.2Q3.1 17.2 4.3 19.7Q7 21 9.6 20.2Q12.1 21.2 14.8 20L17 17.8Q19.9 16.5 19.3 13.4Q20.3 10.4 19 7.8Q19.4 5.1 16.4 5Q13.5 4.1 11 5.2Q8.5 4.7 7.1 6.6Q4.5 7.6 4 10Z', fill: colors.glyphs.volume, stroke: NONE, width: 0, join: 'round' },
    { d: 'M4 10Q3 12.2 3.9 14.2Q3.1 17.2 4.3 19.7Q7 21 9.6 20.2Q12.1 21.2 14.8 20L17 17.8Q19.9 16.5 19.3 13.4Q20.3 10.4 19 7.8Q19.4 5.1 16.4 5Q13.5 4.1 11 5.2Q8.5 4.7 7.1 6.6Q4.5 7.6 4 10Z M4.2 10.3Q6.9 9.1 9.5 10Q12.1 9.3 14.6 10.2Q15.4 13.8 14.6 17Q15.1 18.8 14.8 20 M14.6 10.2Q16.6 8.1 18.9 7.7', fill: NONE, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M5.04 13.03A1.5 0.75 -25 1 0 7.76 11.77A1.5 0.75 -25 1 0 5.04 13.03Z', fill: INK, stroke: NONE, width: 0, join: 'round' },
    { d: 'M10.42 14.06A0.95 0.55 35 1 0 11.98 15.14A0.95 0.55 35 1 0 10.42 14.06Z', fill: INK, stroke: NONE, width: 0, join: 'round' },
    { d: 'M6.86 17.77A0.75 0.5 10 1 0 8.34 18.03A0.75 0.5 10 1 0 6.86 17.77Z', fill: INK, stroke: NONE, width: 0, join: 'round' },
  ],
}

export const FINISH_GLYPHS: Record<HoldFinish | 'chalk', GlyphLayer[]> = {
  plain: [
    { d: 'M12 3.5A8.5 8.5 0 1 0 12.01 3.5Z', fill: colors.glyphs.hold, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M7.4 9.6Q8.6 7.4 11 6.9', fill: NONE, stroke: MARK, width: 1.4, join: 'round' },
  ],
  dualtex: [
    { d: 'M12 3.5A8.5 8.5 0 1 0 12.01 3.5Z', fill: colors.glyphs.hold, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M3.6 11.2Q12 13.6 20.4 11.2', fill: NONE, stroke: GRIT, width: 1.4, join: 'round' },
    { d: 'M8.5 7A0.8 0.8 0 1 0 10.1 7A0.8 0.8 0 1 0 8.5 7ZM10.8 7A0.8 0.8 0 1 0 12.4 7A0.8 0.8 0 1 0 10.8 7ZM13.1 7A0.8 0.8 0 1 0 14.7 7A0.8 0.8 0 1 0 13.1 7ZM15.4 7A0.8 0.8 0 1 0 17 7A0.8 0.8 0 1 0 15.4 7ZM6.2 9.3A0.8 0.8 0 1 0 7.8 9.3A0.8 0.8 0 1 0 6.2 9.3ZM8.5 9.3A0.8 0.8 0 1 0 10.1 9.3A0.8 0.8 0 1 0 8.5 9.3ZM10.8 9.3A0.8 0.8 0 1 0 12.4 9.3A0.8 0.8 0 1 0 10.8 9.3ZM13.1 9.3A0.8 0.8 0 1 0 14.7 9.3A0.8 0.8 0 1 0 13.1 9.3ZM15.4 9.3A0.8 0.8 0 1 0 17 9.3A0.8 0.8 0 1 0 15.4 9.3ZM7.35 8.1A0.8 0.8 0 1 0 8.95 8.1A0.8 0.8 0 1 0 7.35 8.1ZM9.65 8.1A0.8 0.8 0 1 0 11.25 8.1A0.8 0.8 0 1 0 9.65 8.1ZM11.95 8.1A0.8 0.8 0 1 0 13.55 8.1A0.8 0.8 0 1 0 11.95 8.1ZM14.25 8.1A0.8 0.8 0 1 0 15.85 8.1A0.8 0.8 0 1 0 14.25 8.1ZM16.55 8.1A0.8 0.8 0 1 0 18.15 8.1A0.8 0.8 0 1 0 16.55 8.1Z', fill: GRIT, stroke: NONE, width: 0, join: 'round' },
  ],
  wood: [
    { d: 'M12 3.5A8.5 8.5 0 1 0 12.01 3.5Z', fill: colors.glyphs.wood, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M6 8.5Q9 7.4 12 8.6T18 8.3 M4.4 12.6Q8.5 11.2 12.6 12.8T19.6 12.4 M5.6 16.6Q9 15.3 12.3 16.7T18.2 16.3 M13.6 10.6A1.1 0.7 0 1 0 13.61 10.6Z', fill: NONE, stroke: GRAIN, width: 1.4, join: 'round' },
  ],
  chalk: [
    { d: 'M12 3.5A8.5 8.5 0 1 0 12.01 3.5Z', fill: colors.glyphs.hold, stroke: INK, width: 1.5, join: 'round' },
    { d: 'M7.2 14.8Q9.8 11.4 14.6 12.2 M8.8 17.1Q11.6 14.3 15.9 15.1 M10.6 19.1Q12.9 17.4 15.6 17.8', fill: NONE, stroke: MARK, width: 1.9, join: 'round' },
    { d: 'M15.6 9.2A1 1 0 1 0 17.6 9.2A1 1 0 1 0 15.6 9.2ZM14.2 7.6A1 1 0 1 0 16.2 7.6A1 1 0 1 0 14.2 7.6ZM16.6 11.4A1 1 0 1 0 18.6 11.4A1 1 0 1 0 16.6 11.4Z', fill: MARK, stroke: NONE, width: 0, join: 'round' },
  ],
}
