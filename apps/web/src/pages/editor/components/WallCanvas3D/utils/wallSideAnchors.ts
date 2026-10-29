/**
 * Where each side of the wall's handle sits on screen, in pixels inside the
 * canvas (ADR-020). The same arrangement as `selectionAnchor`: the scene
 * projects, the handles read, and neither side wants a re-render for a point
 * that moves every frame.
 */
import type { SideHandle, WallSide } from './wallResize'

export interface WallSideRuler {
  x: number
  y: number
  /** The point 100cm further out along the side, on screen: what a drag is measured against */
  outwardX: number
  outwardY: number
}

export interface WallSideAnchor extends WallSideRuler {
  /** The handle's edge on screen, end to end, for the strip that makes the whole side grabbable */
  fromX: number
  fromY: number
  toX: number
  toY: number
  /** False outside Shape Panels, for a side with no edge, or with the side behind the camera */
  onScreen: boolean
  measure: SideHandle['measure']
  lengthCm: number
}

const hidden = (): WallSideAnchor => ({
  x: 0, y: 0, outwardX: 0, outwardY: 0, fromX: 0, fromY: 0, toX: 0, toY: 0, onScreen: false, measure: 'wide', lengthCm: 0,
})

export const wallSideAnchors: Record<WallSide, WallSideAnchor> = { left: hidden(), right: hidden(), top: hidden() }

export function publishWallSideAnchor(side: WallSide, anchor: WallSideAnchor | null): void {
  Object.assign(wallSideAnchors[side], anchor ?? hidden())
}

/** How many cm a pointer's travel moves a side: its travel along the side's on-screen ruler, which is 100cm long */
export function dragDeltaCm(ruler: WallSideRuler, start: { x: number; y: number }, pointer: { x: number; y: number }): number {
  const rx = ruler.outwardX - ruler.x
  const ry = ruler.outwardY - ruler.y
  const lengthSq = rx * rx + ry * ry
  if (lengthSq < 1) return 0
  return (((pointer.x - start.x) * rx + (pointer.y - start.y) * ry) / lengthSq) * 100
}

const OUTWARD_KEYS: Record<WallSide, { out: string; in: string }> = {
  left: { out: 'ArrowLeft', in: 'ArrowRight' },
  right: { out: 'ArrowRight', in: 'ArrowLeft' },
  top: { out: 'ArrowUp', in: 'ArrowDown' },
}

/** Steps an arrow key moves a side: one outward toward the side, one inward, none for any other key */
export function wallSideSteps(side: WallSide, key: string): number {
  if (key === OUTWARD_KEYS[side].out) return 1
  if (key === OUTWARD_KEYS[side].in) return -1
  return 0
}

/** Air between the handle and the chip, and between the chip and the canvas's edge, in px */
const CHIP_GAP = { along: 16, above: 34, edge: 8 }

/**
 * Where the chip beside a dragged side goes: on the wall's side of the handle,
 * so it never covers the holds the side is taking off, and always inside the
 * canvas, so the size and any refusal stay readable when the handle has been
 * dragged out of view.
 */
export function chipPosition(
  side: WallSide,
  handle: { x: number; y: number },
  chip: { width: number; height: number },
  layer: { width: number; height: number },
): { x: number; y: number } {
  const x = side === 'right' ? handle.x - CHIP_GAP.along - chip.width : handle.x + CHIP_GAP.along
  const y = side === 'top' ? handle.y + CHIP_GAP.along : handle.y - CHIP_GAP.above
  const clamp = (value: number, max: number) => Math.min(Math.max(value, CHIP_GAP.edge), max - CHIP_GAP.edge)
  return { x: clamp(x, layer.width - chip.width), y: clamp(y, layer.height - chip.height) }
}
