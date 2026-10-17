import type * as THREE from 'three'
import { useEmptyWallTouchCue } from '../hooks/useEmptyWallGlow'

/** Plays the empty-wall glow once on devices that cannot hover; draws nothing itself */
export function EmptyWallTouchCue({ wallRef }: { wallRef: React.RefObject<THREE.Group | null> }) {
  useEmptyWallTouchCue(wallRef)
  return null
}
