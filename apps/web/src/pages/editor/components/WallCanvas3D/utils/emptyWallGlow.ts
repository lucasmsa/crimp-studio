import { CM_TO_M } from '@crimp-studio/wall-geometry'
import type { CollisionBox, EditorMode, HoldType } from '@/stores/wallStore'
import { PANEL_WIDTH_M, TNUTS_PER_PANEL } from './wallTexture'
import { measureHoldFootprint, measureWorstCaseFootprint } from './holdFootprint'
import { getModelVariant } from './holdModels'

/** Distance between neighbouring T-nuts, in metres: the texture's own grid */
export const BOLT_PITCH_M = PANEL_WIDTH_M / TNUTS_PER_PANEL

/** The size the store places every hold at (wallStore addHold) */
const PLACED_HOLD_SIZE = 10

/** The glow shows on a wall with no holds while Place Holds is armed, the moment it can answer "where do I click" */
export function showsEmptyWallGlow(holdCount: number, mode: EditorMode): boolean {
  return holdCount === 0 && mode === 'holds'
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
 * The ring's radius in metres: the footprint the next placement would take.
 * An armed model is measured as itself; with none armed the placement rolls
 * one, so the ring takes the widest model of the type.
 */
export function landingRingRadius(type: HoldType, armedVariant: string | null | undefined): number {
  const box: CollisionBox = armedVariant && getModelVariant(type, armedVariant)
    ? measureHoldFootprint(type, armedVariant, PLACED_HOLD_SIZE)
    : measureWorstCaseFootprint(type, PLACED_HOLD_SIZE)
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
