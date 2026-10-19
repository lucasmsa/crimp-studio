import { useState } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'

export interface HoldAim {
  /** Aims the placement glow; true when a click here places a hold on this hold's facet */
  onAim?: (e: ThreeEvent<PointerEvent>) => boolean
  onAimEnd?: () => void
}

/**
 * Hover state + cursor side effects for a hold's hit area.
 * Cursor changes are suppressed while any hold is being dragged. Over a
 * volume facet that a click would bolt a hold to, the volume is not what the
 * click picks, so it does not light up as if it were (ADR-018).
 */
export function useHoldHover(isDraggingAny: React.RefObject<boolean>, { onAim, onAimEnd }: HoldAim = {}) {
  const [isHovered, setIsHovered] = useState(false)
  const [isPlacingOn, setIsPlacingOn] = useState(false)

  const onPointerEnter = (e: ThreeEvent<PointerEvent>) => {
    if (useWallStore.getState().editorMode !== 'holds') return

    e.stopPropagation()
    setIsHovered(true)
    if (!isDraggingAny.current) document.body.style.cursor = 'grab'
  }

  const onPointerMove = (e: ThreeEvent<PointerEvent>) => {
    const placing = onAim?.(e) ?? false
    setIsPlacingOn(placing)
    if (!isDraggingAny.current && isHovered) document.body.style.cursor = placing ? 'pointer' : 'grab'
  }

  const onPointerLeave = () => {
    setIsHovered(false)
    setIsPlacingOn(false)
    onAimEnd?.()
    if (!isDraggingAny.current) document.body.style.cursor = 'default'
  }

  return { isHovered: isHovered && !isPlacingOn, onPointerEnter, onPointerMove, onPointerLeave }
}
