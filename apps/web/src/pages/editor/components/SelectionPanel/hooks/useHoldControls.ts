import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { colors } from '@/lib/colors'

/** What the hold popover needs about the selected hold */
export function useHoldControls(hold: Hold) {
  const setHoldColor = useWallStore((state) => state.setHoldColor)
  const markHoldDeleting = useWallStore((state) => state.markHoldDeleting)
  const rotateHold = useWallStore((state) => state.rotateHold)

  return {
    color: hold.color ?? colors.holds[hold.type],
    setColor: (color: string) => setHoldColor(hold.id, color),
    rotate: () => rotateHold(hold.id),
    remove: () => markHoldDeleting(hold.id),
  }
}
