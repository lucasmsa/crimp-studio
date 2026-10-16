import { useEffect, useRef } from 'react'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { selectionAnchor } from '../../WallCanvas3D/utils/selectionAnchor'
import type { RopePoint } from '../utils/rope'
import { createRope, ROPE, ropeFor, ropePath, stepRope } from '../utils/rope'

/** How far above the overlay's bottom edge the cord may sag, in pixels */
const FLOOR_MARGIN = 12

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
      const to = { x: selectionAnchor.x, y: selectionAnchor.y }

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
  }, [pathRef, cardRef, overlayRef, reduced])
}
