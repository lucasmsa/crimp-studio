import type { PanelShape } from '@crimp-studio/wall-geometry'
import type { ShapeControlKey } from '../config/panelShapeControls'

export function shapeControlValue(shape: PanelShape, key: ShapeControlKey): number {
  return key === 'taper' ? Math.round(shape.taper * 100) : shape[key]
}

export function shapeFromControl(shape: PanelShape, key: ShapeControlKey, value: number): PanelShape {
  const next = { ...shape, [key]: key === 'taper' ? value / 100 : value }
  // A flat section has no connecting sides. Keep its reset deterministic.
  if (key === 'depth' && value === 0) return { ...next, taper: 1, tilt: 0 }
  return next
}
