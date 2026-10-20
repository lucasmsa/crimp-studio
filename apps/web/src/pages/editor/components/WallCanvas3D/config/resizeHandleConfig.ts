import type { CSSProperties } from 'react'
import { colors } from '@/lib/colors'
import { handleCursor, type HandleCorner } from '../utils/resizeHandles'

/**
 * How a selected hold's resize handles look (ADR-019, look A): square, white
 * with an ink edge, filling with ink and growing a little while hovered or
 * dragged. Sizes are screen pixels, so the handles read the same at any zoom.
 */
export const RESIZE_HANDLE = {
  /** The square inside its edge; the 2px edge makes it 12px across */
  facePx: 10,
  /** The same square while hovered or dragged */
  activeFacePx: 12,
  strokePx: 2,
  /** The pressable area around each handle */
  hitPx: 24,
  fill: colors.scene.handle,
  activeFill: colors.scene.outline,
  stroke: colors.scene.outline,
  /** Air between the hold's reach and the square the handles sit on */
  paddingPx: 6,
} as const

/** The pressable square around a handle, placed by its own transform each frame */
export function handleHitStyle(corner: HandleCorner): CSSProperties {
  return {
    width: RESIZE_HANDLE.hitPx,
    height: RESIZE_HANDLE.hitPx,
    marginLeft: -RESIZE_HANDLE.hitPx / 2,
    marginTop: -RESIZE_HANDLE.hitPx / 2,
    cursor: handleCursor(corner),
    touchAction: 'none',
  }
}

/** The drawn square: white with an ink edge, ink and a little larger while hovered or dragged */
export function handleFaceStyle(active: boolean): CSSProperties {
  const face = active ? RESIZE_HANDLE.activeFacePx : RESIZE_HANDLE.facePx
  return {
    width: face,
    height: face,
    boxSizing: 'content-box',
    border: `${RESIZE_HANDLE.strokePx}px solid ${RESIZE_HANDLE.stroke}`,
    background: active ? RESIZE_HANDLE.activeFill : RESIZE_HANDLE.fill,
  }
}
