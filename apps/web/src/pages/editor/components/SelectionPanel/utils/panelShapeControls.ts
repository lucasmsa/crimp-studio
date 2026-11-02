import type { PanelShape } from '@crimp-studio/wall-geometry'
import type { ShapeControlKey } from '../config/panelShapeControls'
import { SIGNED_READOUTS } from '../config/panelShapeControls'

export function shapeControlValue(shape: PanelShape, key: ShapeControlKey): number {
  return shape[key]
}

export function shapeFromControl(shape: PanelShape, key: ShapeControlKey, value: number): PanelShape {
  const next = { ...shape, [key]: value }
  // A flat section has no connecting sides. Keep its reset deterministic.
  if (key === 'depth' && value === 0) return { ...next, tilt: 0 }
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
