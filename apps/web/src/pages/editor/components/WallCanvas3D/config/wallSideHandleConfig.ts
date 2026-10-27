import type { CSSProperties } from 'react'
import type { WallSide } from '../utils/wallResize'
import { RESIZE_HANDLE } from './resizeHandleConfig'

/** Left and right pull sideways, the top pulls up and down */
export const WALL_SIDE_CURSOR: Record<WallSide, CSSProperties['cursor']> = {
  left: 'ew-resize',
  right: 'ew-resize',
  top: 'ns-resize',
}

/** How thick the grabbable strip along a side is, in screen pixels */
const STRIP_PX = 12

/** The pressable square around a side's handle, the hold handle's size (ADR-019, ADR-020) */
export function wallSideHitStyle(side: WallSide): CSSProperties {
  return {
    width: RESIZE_HANDLE.hitPx,
    height: RESIZE_HANDLE.hitPx,
    marginLeft: -RESIZE_HANDLE.hitPx / 2,
    marginTop: -RESIZE_HANDLE.hitPx / 2,
    cursor: WALL_SIDE_CURSOR[side],
    touchAction: 'none',
  }
}

/** The invisible strip along the side's edge, laid end to end by its own transform each frame */
export function wallSideStripStyle(side: WallSide): CSSProperties {
  return {
    height: STRIP_PX,
    marginTop: -STRIP_PX / 2,
    transformOrigin: '0 50%',
    cursor: WALL_SIDE_CURSOR[side],
    touchAction: 'none',
  }
}
