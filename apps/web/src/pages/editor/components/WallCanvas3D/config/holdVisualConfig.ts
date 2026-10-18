interface HoldVisualState {
  scale: number
  emissiveIntensity: number
  colorOverride?: string
  opacity: number
}

const selectedState: HoldVisualState = {
  scale: 1.06,
  emissiveIntensity: 0.25,
  opacity: 1,
}

const hoveredState: HoldVisualState = {
  scale: 1.03,
  emissiveIntensity: 0.1,
  opacity: 1,
}

const defaultState: HoldVisualState = {
  scale: 1,
  emissiveIntensity: 0,
  opacity: 1,
}

/**
 * Collision state: the hold grows 10% and turns red with a strong emissive
 * glow, fully opaque, so it reads as "warning/error" rather than as a hold
 * that happens to be painted red.
 */
const blockingState: HoldVisualState = {
  scale: 1.1,
  emissiveIntensity: 1.2,
  colorOverride: '#EF4444',
  opacity: 1,
}

interface HoldVisualOptions {
  isSelected: boolean
  isHovered: boolean
  /** This hold is what stopped the last bend, and is being pointed at */
  isBlocking?: boolean
}

export function getHoldVisualState({ isSelected, isHovered, isBlocking }: HoldVisualOptions): HoldVisualState {
  if (isBlocking) return blockingState
  if (isSelected) return selectedState
  if (isHovered) return hoveredState
  return defaultState
}
