import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { CollisionBox, EditorMode, HoldType } from '@/stores/wallStore'
import { resolveWallTap } from './wallGesture'
import { PANEL_WIDTH_M, TNUTS_PER_PANEL } from './wallTexture'
import { measureHoldFootprint, measureWorstCaseFootprint } from './holdFootprint'
import { getModelVariant } from './holdModels'
import { DEFAULT_HOLD_SIZE } from '../config/holdGeometryConfig'

/** Distance between neighbouring T-nuts, in metres: the texture's own grid */
export const BOLT_PITCH_M = PANEL_WIDTH_M / TNUTS_PER_PANEL

/** The size the store places every hold at, before a facet shrinks it (wallStore addHold) */
const PLACED_HOLD_SIZE = DEFAULT_HOLD_SIZE

/** The touch cue plays on a wall with no holds while Place Holds is armed: where nothing hovers, it answers "where do I click" once */
export function showsEmptyWallGlow(holdCount: number, mode: EditorMode): boolean {
  return holdCount === 0 && mode === 'holds'
}

export interface PlacementGlowState {
  mode: EditorMode
  selectedHoldIds: string[]
  placedHoldId: string | null
  /** The panel under the pointer, as a tap sees it */
  faceId: string
  /** A button is down: a drag, an orbit or a box is under way */
  pointerHeld: boolean
  /** Holds are carried, a box is drawn or a seam is drawn */
  gestureInProgress: boolean
  /** The nearest thing under the pointer is a hold, which a click would select */
  overHold: boolean
}

/**
 * The pointer glow shows while a click on the wall would place a hold, and
 * only then: the ring is a promise about the click, so it is gone wherever the
 * click would deselect, select a hold or finish another gesture.
 */
export function showsPlacementGlow(state: PlacementGlowState): boolean {
  if (state.pointerHeld || state.gestureInProgress || state.overHold) return false
  return resolveWallTap({ mode: state.mode, selectedHoldIds: state.selectedHoldIds, placedHoldId: state.placedHoldId, hitFaceId: state.faceId }) === 'place'
}

/**
 * The T-nut nearest a point in a panel's own frame, in metres. Each sheet
 * starts its grid half a pitch in from its corner, and the panel's UVs run
 * from the same corner, so the grid is the same in both.
 */
export function nearestBolt(x: number, y: number): { x: number; y: number } {
  const snap = (value: number) => (Math.round(value / BOLT_PITCH_M - 0.5) + 0.5) * BOLT_PITCH_M
  return { x: snap(x), y: snap(y) }
}

/**
 * The footprint the next placement would take. An armed model is measured as
 * itself; with none armed the placement rolls one, so the ring takes the
 * widest model of the type and is red wherever that one has no room.
 */
export function placementFootprint(type: HoldType, armedVariant: string | null | undefined, size = PLACED_HOLD_SIZE): CollisionBox {
  return armedVariant && getModelVariant(type, armedVariant)
    ? measureHoldFootprint(type, armedVariant, size)
    : measureWorstCaseFootprint(type, size)
}

/** The ring's radius in metres: the placement footprint's larger half-extent */
export function landingRingRadius(type: HoldType, armedVariant: string | null | undefined): number {
  const box = placementFootprint(type, armedVariant)
  return Math.max(box.halfW, box.halfH) * CM_TO_M
}

/**
 * One step of a linear fade toward its target. Under reduced motion it lands
 * at once: the glow appears and disappears without travelling.
 */
export function advanceFade(value: number, target: number, deltaMs: number, durationMs: number, reduced: boolean): number {
  if (reduced || durationMs <= 0) return target
  const step = deltaMs / durationMs
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step)
}
