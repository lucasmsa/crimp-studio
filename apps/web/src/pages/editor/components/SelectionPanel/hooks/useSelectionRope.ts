import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { selectionAnchor } from '../../WallCanvas3D/utils/selectionAnchor'
import { cordEnd, type ScreenRect } from '../../WallCanvas3D/utils/selectionFrame'
import type { RopePoint } from '../utils/rope'
import { createRope, ROPE, ropeFor, ropePath, stepRope } from '../utils/rope'

/** How far above the overlay's bottom edge the cord may sag, in pixels */
const FLOOR_MARGIN = 12

function drawFrame(rect: SVGRectElement | null, frame: ScreenRect | null) {
  if (!rect) return
  if (!frame) {
    rect.setAttribute('width', '0')
    rect.setAttribute('height', '0')
    return
  }
  rect.setAttribute('x', String(frame.left))
  rect.setAttribute('y', String(frame.top))
  rect.setAttribute('width', String(frame.right - frame.left))
  rect.setAttribute('height', String(frame.bottom - frame.top))
}

/**
 * Runs the rope between the pinned card and whatever is selected.
 *
 * The path is written straight to the SVG element each frame rather than held in
 * state: it moves whenever the camera does, and a re-render per frame would cost
 * more than the wall does. The card end is measured from the DOM, so the rope
 * stays attached however the card is laid out.
 */
export function useSelectionRope(
  pathRef: React.RefObject<SVGPathElement | null>,
  cardRef: React.RefObject<HTMLElement | null>,
  overlayRef: React.RefObject<HTMLElement | null>,
  frameRef: React.RefObject<SVGRectElement | null>,
) {
  const rope = useRef<RopePoint[] | null>(null)
  const reduced = usePrefersReducedMotion()

  useEffect(() => {
    let frame = 0
    let last = performance.now()

    const tick = (now: number) => {
      frame = requestAnimationFrame(tick)
      const delta = (now - last) / 1000
      last = now

      const path = pathRef.current
      if (!path) return

      const card = cardRef.current
      const overlay = overlayRef.current

      /* No card means nothing is selected, and a cord to nothing hangs there
         looking like a bug. The rope itself is kept, so the next selection
         swings it over from where it hung instead of starting from a straight
         line and falling again */
      if (!card || !overlay || !selectionAnchor.onScreen) {
        path.setAttribute('d', '')
        drawFrame(frameRef.current, null)
        return
      }

      const cardBox = card.getBoundingClientRect()
      const overlayBox = overlay.getBoundingClientRect()
      /* Off the bottom edge of the card, over on its right: it hangs from the
         card rather than from the edge of the editor */
      const from = {
        x: cardBox.left - overlayBox.left + cardBox.width * 0.75,
        y: cardBox.bottom - overlayBox.top,
      }
      /* A group gets an ink frame around its holds and the cord ends on it,
         where it faces the card; one hold takes the cord on itself */
      /* The anchor is in canvas pixels and the overlay is its own inset box,
         so the canvas's offset inside it moves the anchor onto the holds */
      const canvasBox = overlay.parentElement?.querySelector('canvas')?.getBoundingClientRect()
      const canvasOffset = canvasBox
        ? { x: canvasBox.left - overlayBox.left, y: canvasBox.top - overlayBox.top }
        : { x: 0, y: 0 }
      const end = cordEnd(selectionAnchor, from, { width: overlayBox.width, height: overlayBox.height }, canvasOffset)
      drawFrame(frameRef.current, end.frame)
      const to = end.to

      /* Reduced motion: a straight cord, no swing */
      if (reduced) {
        path.setAttribute('d', ropePath(createRope(from, to)))
        return
      }

      rope.current = ropeFor(rope.current, from, to)
      stepRope(rope.current, from, to, delta, ROPE, overlayBox.height - FLOOR_MARGIN)
      path.setAttribute('d', ropePath(rope.current))
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [pathRef, cardRef, overlayRef, frameRef, reduced])
}
