import type { HoldType } from '@/stores/wallStore'

export interface HoldGeometryConfig {
  /**
   * A size-10 hold's footprint on the wall, the longer side, in cm: what a
   * setter would measure on the real thing. Size scales it linearly.
   */
  footprintCm: number
  /** Z-offset from wall surface (meters). 0 = geometry center at wall face (half embeds, half protrudes) */
  zOffset: number
}

/**
 * Real hold sizes, so a wall reads at the scale it would be built. Volumes are
 * not listed by size: they keep the dimensions they were modelled at, and
 * their footprint here only sizes the procedural fallback.
 */
export const holdGeometryConfigs: Record<HoldType, HoldGeometryConfig> = {
  jug: { footprintCm: 15, zOffset: 0 },
  crimp: { footprintCm: 8, zOffset: 0 },
  sloper: { footprintCm: 20, zOffset: 0 },
  pinch: { footprintCm: 12, zOffset: 0 },
  pocket: { footprintCm: 10, zOffset: 0 },
  volume: { footprintCm: 60, zOffset: 0 },
}

/**
 * The smallest long side a hold is drawn at, in cm. At the default framing of a
 * 4 m wall on a 1440 px screen a centimetre is about 1.25 px, so a real 8 cm
 * crimp draws at 10 px and cannot be picked out without zooming. 19 cm keeps
 * every hold at about 24 px or more; holds bigger than this stay at real size.
 */
export const LEGIBLE_FOOTPRINT_CM = 19

/** Types whose models keep their modelled size instead of a common footprint */
export const NATIVE_SIZE_TYPES: ReadonlySet<HoldType> = new Set(['volume'])

/** The size a hold is placed at, and the size the footprints above describe */
export const DEFAULT_HOLD_SIZE = 10

/** How far a hold resizes either way, as a multiple of the default (ADR-019) */
export const HOLD_SIZE_RANGE = 3

/**
 * Resize steps from the default to either end. Each multiplies the size by the
 * range's twelfth root, about 1.096, so both ends are whole steps and a hold
 * only ever takes one of 25 sizes, which keeps one shared geometry per model
 * and size (ADR-019)
 */
export const HOLD_SIZE_STEPS = 12

export const MIN_HOLD_SIZE = DEFAULT_HOLD_SIZE / HOLD_SIZE_RANGE
export const MAX_HOLD_SIZE = DEFAULT_HOLD_SIZE * HOLD_SIZE_RANGE
