import { useWallStore } from '@/stores/wallStore'
import { isPlacedSelection } from '../../../utils/placedSelection'
import { useFocusTrap } from './useFocusTrap'

export function useSelectionCard() {
  /* A card the last tap opened by placing a hold leaves focus on the wall, so
     the next tap and the keyboard shortcuts still go to the wall */
  const placed = useWallStore((state) => isPlacedSelection(state.selectedHoldIds, state.placedHoldId))
  const trapRef = useFocusTrap<HTMLDivElement>({ autoFocus: !placed })
  const selectFace = useWallStore((state) => state.selectFace)
  return { trapRef, dismiss: () => selectFace(null) }
}
