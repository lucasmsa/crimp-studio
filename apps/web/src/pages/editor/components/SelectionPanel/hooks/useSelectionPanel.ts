import { useRef } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { useSelectionRope } from './useSelectionRope'

export function useSelectionPanel() {
  const wall = useWallStore((state) => state.wall)
  const selectedHoldId = useWallStore((state) => state.selectedHoldId)
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const overlayRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const ropeRef = useRef<SVGPathElement>(null)
  useSelectionRope(ropeRef, cardRef, overlayRef)

  const hold = wall.holds.find((item) => item.id === selectedHoldId)
  return { overlayRef, cardRef, ropeRef, hold, showsCard: Boolean(hold) || selectedFaceId !== null }
}
