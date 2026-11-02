import type { FaceTree, HoldPlacement, PanelShape } from '@crimp-studio/wall-geometry'
import { SIDE_LEAN_PRESETS, validatePanelShape } from '@crimp-studio/wall-geometry'
import type { ShapeControlKey } from '../config/panelShapeControls'
import { SIGNED_READOUTS } from '../config/panelShapeControls'

export function shapeControlValue(shape: PanelShape, key: ShapeControlKey): number {
  return shape[key]
}

export function shapeFromControl(shape: PanelShape, key: ShapeControlKey, value: number): PanelShape {
  const next = { ...shape, [key]: value }
  // A flat section has no connecting sides. Keep its reset deterministic.
  if (key === 'depth' && value === 0) return withLean({ ...next, tilt: 0 }, 0)
  return next
}

/** A square box carries no lean, so it saves the same as one made before the presets */
export function withLean(shape: PanelShape, lean: number): PanelShape {
  const next: PanelShape = { ...shape, lean }
  if (lean === 0) delete next.lean
  return next
}

/** What a slider's value reads as: the i18n key and the value it takes */
export function shapeReadout(key: ShapeControlKey, shape: PanelShape): { key: string; values: Record<string, number> } {
  const value = shape[key]
  return { key: SIGNED_READOUTS[key][direction(value)], values: { value: Math.abs(value) } }
}

function direction(value: number): 'in' | 'out' | 'flat' {
  if (value > 0) return 'out'
  if (value < 0) return 'in'
  return 'flat'
}

export interface SideLeanOption {
  lean: number
  chosen: boolean
  /** Whether the box this lean gives is one the wall accepts */
  fits: boolean
}

/** Square sides and the two lean presets, each checked against the wall as it is (ADR-023) */
export function sideLeanOptions(faces: FaceTree, holds: HoldPlacement[], faceId: string, shape: PanelShape): SideLeanOption[] {
  const current = shape.lean ?? 0
  return SIDE_LEAN_PRESETS.map((lean) => ({
    lean,
    chosen: lean === current,
    fits: lean === current || (shape.depth !== 0 && validatePanelShape(faces, holds, faceId, withLean(shape, lean)).clear),
  }))
}
