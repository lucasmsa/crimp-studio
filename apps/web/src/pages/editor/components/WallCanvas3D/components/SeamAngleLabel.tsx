import { cn } from '@/lib/utils'
import { useSeamChip } from '../hooks/useSeamChip'

const DETAIL = 'mt-0.5 block max-w-56 font-body text-[11px] font-medium normal-case tracking-normal'

/**
 * The seam's angle on the plywood, in a chip that follows the cursor end of
 * the line while it is drawn. Red, like the line, where the cut is refused,
 * and then it says why: a refusal with no reason reads as the tool being
 * broken. A trim that takes panels or holds along says how many.
 */
export function SeamAngleLabel() {
  const { chip, drawn, degrees, takes, refusal } = useSeamChip()

  if (!drawn) return null

  return (
    <div
      ref={chip}
      className={cn(
        'pointer-events-none absolute left-0 top-0 border-2 bg-card px-2 py-0.5 font-heading text-xs font-semibold uppercase tracking-wider',
        drawn.clear ? 'border-foreground text-foreground' : 'border-destructive text-destructive',
      )}
      style={{ visibility: 'hidden' }}
      data-testid="seam-angle"
    >
      {degrees}
      {takes && <span className={DETAIL} data-testid="seam-takes">{takes}</span>}
      {refusal && <span className={DETAIL} data-testid="seam-refusal">{refusal}</span>}
    </div>
  )
}
