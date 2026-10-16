import { useRef } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { useSelectionRope } from './useSelectionRope'

export function useSelectionPanel() {
  const wall = useWallStore((state) => state.wall)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const selectedFaceId = useWallStore((state) => state.selectedFaceId)
  const overlayRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const ropeRef = useRef<SVGPathElement>(null)
  const frameRef = useRef<SVGRectElement>(null)
  useSelectionRope(ropeRef, cardRef, overlayRef, frameRef)

  const holds = wall.holds.filter((item) => selectedHoldIds.includes(item.id))
  return { overlayRef, cardRef, ropeRef, frameRef, holds, hasHolds: holds.length > 0, showsCard: holds.length > 0 || selectedFaceId !== null }
}
