import type { Point2 } from '@crimp-studio/wall-geometry'
import { PANEL_WIDTH_M, TNUTS_PER_PANEL } from './wallTexture'

/** The T-nut grid's pitch on the plywood, in cm: 6 inch, eight to a sheet */
export const TNUT_PITCH_CM = (PANEL_WIDTH_M * 100) / TNUTS_PER_PANEL

/** Seams turn in the same 15 degree steps as a box's lean presets (ADR-023) */
export const SEAM_ANGLE_STEP_DEG = 15

/**
 * The crossing between T-nuts nearest a press, in the panel's frame. Each panel
 * lays its grid from its own corner (faceUv), and the nuts sit half a pitch in,
 * so a level or upright seam through a crossing runs between two rows of nuts
 * and, every eighth crossing, along a sheet join (ADR-024).
 */
export function snapSeamAnchor([u, v]: Point2): Point2 {
  return [Math.round(u / TNUT_PITCH_CM) * TNUT_PITCH_CM, Math.round(v / TNUT_PITCH_CM) * TNUT_PITCH_CM]
}

/** The cursor turned about the anchor to the nearest angle step, at the same distance */
export function snapSeamToward(anchor: Point2, toward: Point2): Point2 {
  const du = toward[0] - anchor[0]
  const dv = toward[1] - anchor[1]
  const step = (SEAM_ANGLE_STEP_DEG * Math.PI) / 180
  const angle = Math.round(Math.atan2(dv, du) / step) * step
  const length = Math.hypot(du, dv)
  return [anchor[0] + Math.cos(angle) * length, anchor[1] + Math.sin(angle) * length]
}
