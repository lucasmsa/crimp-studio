/**
 * The cord's two strokes, in pixels: ink underneath, line on top, the same
 * idiom the wall uses (ADR-005). Thin enough that a cord crossing the wall
 * reads as an annotation over the design rather than as part of it.
 */
export const ROPE_INK_WIDTH = 3
export const ROPE_LINE_WIDTH = 1.25

/**
 * The dashed frame around a selected group, in pixels: long enough to read as
 * a dash at 1x, a gap a little shorter so the frame still reads as one line
 */
export const FRAME_DASH = 8
export const FRAME_GAP = 6
