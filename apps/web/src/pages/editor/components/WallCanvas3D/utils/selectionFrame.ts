/** A rectangle on the overlay, in pixels */
export interface ScreenRect {
  left: number
  top: number
  right: number
  bottom: number
}

/** A hold on screen: its centre and the radius its silhouette reaches */
export interface ScreenDisc {
  x: number
  y: number
  r: number
}

/** Air between the outermost hold and the frame, in pixels */
export const FRAME_PADDING = 10

/** Keeps the frame's stroke clear of the overlay edge, in pixels */
export const FRAME_INSET = 2

/** The ink frame drawn around a selected group: every hold's reach plus padding */
export function frameAround(discs: ScreenDisc[], padding = FRAME_PADDING): ScreenRect | null {
  if (!discs.length) return null
  return {
    left: Math.min(...discs.map((disc) => disc.x - disc.r)) - padding,
    top: Math.min(...discs.map((disc) => disc.y - disc.r)) - padding,
    right: Math.max(...discs.map((disc) => disc.x + disc.r)) + padding,
    bottom: Math.max(...discs.map((disc) => disc.y + disc.r)) + padding,
  }
}

/**
 * The frame cut to the overlay, so a group running off the canvas keeps a
 * visible border instead of a frame drawn into the page around it. Nothing is
 * left when the whole group is off screen.
 */
export function keepInside(rect: ScreenRect, size: { width: number; height: number }, inset = FRAME_INSET): ScreenRect | null {
  const clamped = {
    left: Math.max(rect.left, inset),
    top: Math.max(rect.top, inset),
    right: Math.min(rect.right, size.width - inset),
    bottom: Math.min(rect.bottom, size.height - inset),
  }
  return clamped.left < clamped.right && clamped.top < clamped.bottom ? clamped : null
}

/** Where the cord meets the frame: the point of its border nearest the card */
export function nearestOnFrame(rect: ScreenRect, target: { x: number; y: number }): { x: number; y: number } {
  const x = Math.min(Math.max(target.x, rect.left), rect.right)
  const y = Math.min(Math.max(target.y, rect.top), rect.bottom)
  const inside = x === target.x && y === target.y
  if (!inside) return { x, y }

  const edges = [
    { distance: target.x - rect.left, point: { x: rect.left, y } },
    { distance: rect.right - target.x, point: { x: rect.right, y } },
    { distance: target.y - rect.top, point: { x, y: rect.top } },
    { distance: rect.bottom - target.y, point: { x, y: rect.bottom } },
  ]
  return edges.reduce((best, edge) => (edge.distance < best.distance ? edge : best)).point
}

/**
 * Where the cord from the card ends, and the frame to draw: on the group's
 * frame where it faces the card, or on the hold itself when one is selected.
 * A frame wholly off the overlay draws nothing and the cord aims at the group.
 * The anchor is in canvas pixels; `canvasOffset` is where the canvas starts
 * inside the overlay, since the two are separate boxes.
 */
export function cordEnd(
  anchor: { x: number; y: number; frame: ScreenRect | null },
  from: { x: number; y: number },
  size: { width: number; height: number },
  canvasOffset = { x: 0, y: 0 },
): { to: { x: number; y: number }; frame: ScreenRect | null } {
  const { x: dx, y: dy } = canvasOffset
  const shifted = anchor.frame && { left: anchor.frame.left + dx, top: anchor.frame.top + dy, right: anchor.frame.right + dx, bottom: anchor.frame.bottom + dy }
  const frame = shifted ? keepInside(shifted, size) : null
  return { to: frame ? nearestOnFrame(frame, from) : { x: anchor.x + dx, y: anchor.y + dy }, frame }
}

type Point = [number, number]

/**
 * The frame as dashes: an L-shaped dash through every corner, then even dashes
 * along each side with the gap stretched to fit, so the corners always read.
 * A frame with a side too short for a dash and a gap is drawn solid.
 */
export function dashedFrame(rect: ScreenRect, dash: number, gap: number): Point[][] {
  const corners: Point[] = [[rect.left, rect.top], [rect.right, rect.top], [rect.right, rect.bottom], [rect.left, rect.bottom]]
  const sides = corners.map((from, i) => [from, corners[(i + 1) % 4]] as const)
  if (sides.some(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) < dash * 2 + gap)) return [[...corners, corners[0]]]

  const half = dash / 2
  const along = ([a, b]: readonly [Point, Point], distance: number): Point => {
    const total = Math.hypot(b[0] - a[0], b[1] - a[1])
    return [a[0] + ((b[0] - a[0]) * distance) / total, a[1] + ((b[1] - a[1]) * distance) / total]
  }
  const strokes: Point[][] = corners.map((corner, i) => {
    const incoming = sides[(i + 3) % 4]
    const outgoing = sides[i]
    const inLength = Math.hypot(incoming[1][0] - incoming[0][0], incoming[1][1] - incoming[0][1])
    return [along(incoming, inLength - half), corner, along(outgoing, half)]
  })
  for (const side of sides) {
    const span = Math.hypot(side[1][0] - side[0][0], side[1][1] - side[0][1]) - dash
    const count = Math.max(0, Math.round((span - gap) / (dash + gap)))
    const stretched = (span - count * dash) / (count + 1)
    for (let j = 0; j < count; j++) {
      const start = half + stretched + j * (dash + stretched)
      strokes.push([along(side, start), along(side, start + dash)])
    }
  }
  return strokes
}

/** Strokes as one SVG path: a move to each stroke's start, lines through the rest */
export function framePath(strokes: Point[][]): string {
  return strokes.map((stroke) => stroke.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)} ${round(y)}`).join('')).join('')
}

const round = (value: number) => Math.round(value * 100) / 100
