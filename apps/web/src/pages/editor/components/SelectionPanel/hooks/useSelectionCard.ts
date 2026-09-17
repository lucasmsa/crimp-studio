import { useWallStore } from '@/stores/wallStore'
import { useFocusTrap } from './useFocusTrap'

export function useSelectionCard() {
  const trapRef = useFocusTrap<HTMLDivElement>()
  const selectFace = useWallStore((state) => state.selectFace)
  return { trapRef, dismiss: () => selectFace(null) }
}
