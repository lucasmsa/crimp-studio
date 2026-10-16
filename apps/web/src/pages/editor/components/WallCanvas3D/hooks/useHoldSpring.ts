import { useState } from 'react'
import { useSpring } from '@react-spring/three'
import { useWallStore } from '@/stores/wallStore'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import { holdSpringProps, unwrapRotation } from '../utils/holdSpring'

interface HoldSpringOptions {
  holdId: string
  visualScale: number
  isDeleting: boolean
  posX: number
  posY: number
  rotationZ: number
  /** Runs once the delete shrink has landed */
  onLeft: () => void
}

/** A hold's scale, position and rotation springs (spring.hold, ADR-017) */
export function useHoldSpring({ holdId, visualScale, isDeleting, posX, posY, rotationZ, onLeft }: HoldSpringOptions) {
  const reduced = usePrefersReducedMotion()
  const isCarried = useWallStore((state) => state.heldHolds.some((held) => held.id === holdId))

  /* The last goal, so each new one is reached the short way round. Kept as
     state and updated during render when the stored angle changes */
  const [turn, setTurn] = useState({ stored: rotationZ, goal: rotationZ })
  if (turn.stored !== rotationZ) setTurn({ stored: rotationZ, goal: unwrapRotation(turn.goal, rotationZ) })
  const goal = turn.stored === rotationZ ? turn.goal : unwrapRotation(turn.goal, rotationZ)

  return useSpring({
    ...holdSpringProps({ visualScale, isDeleting, isCarried, reduced, posX, posY, rotationZ: goal }),
    onRest: () => {
      if (isDeleting) onLeft()
    },
  })
}
