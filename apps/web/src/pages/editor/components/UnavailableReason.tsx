import type { ReasonSurface } from '@/stores/unavailableReason'
import { useUnavailableReason } from '../hooks/useUnavailableReason'
import { reasonLine } from '../config/editorControlStyles'

/**
 * Why the control just pressed on this card is greyed out. Stuck to the bottom
 * of the card's scroll area, so it shows whatever the card is scrolled to and
 * nothing above it moves under the finger.
 */
export function UnavailableReason({ surface }: { surface: ReasonSurface }) {
  const { reason } = useUnavailableReason(surface)

  /* Not rendered while empty: a hidden last child still gives the card's rows
     above it their space-y gap */
  if (!reason) return null

  return (
    <p role="status" className={reasonLine} data-testid={`${surface}-unavailable-reason`}>
      {reason}
    </p>
  )
}
