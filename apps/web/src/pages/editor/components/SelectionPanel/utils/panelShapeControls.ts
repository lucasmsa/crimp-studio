import type { FaceTree, PanelShape } from '@crimp-studio/wall-geometry'
import { boxFront, frontSize, sheetUp } from '@crimp-studio/wall-geometry'
import type { ShapeControlKey } from '../config/panelShapeControls'
import { FRONT_READOUT, SIGNED_READOUTS } from '../config/panelShapeControls'

const FLAT: PanelShape = { depth: 0, lean: 0, tilt: 0 }

export function shapeControlValue(shape: PanelShape, key: ShapeControlKey): number {
  /* 0 - x rather than -x: a negated zero is -0, which reads as "-0" */
  return key === 'lean' ? 0 - shape.lean : shape[key]
}

export function shapeFromControl(shape: PanelShape, key: ShapeControlKey, value: number): PanelShape {
  const next = { ...shape, [key]: key === 'lean' ? 0 - value : value }
  // A flat section has no connecting sides. Keep its reset deterministic.
  if (key === 'depth' && value === 0) return { ...next, lean: 0, tilt: 0 }
  return next
}

/** The front this shape gives the panel, in whole cm across and up the sheet */
export function frontReadoutSize(tree: FaceTree, faceId: string, shape: PanelShape): { width: number; height: number } {
  const face = tree.byId[faceId]
  if (!face) return { width: 0, height: 0 }
  const up = sheetUp(tree, faceId)
  const box = boxFront(face.outline, up, shape) ?? boxFront(face.outline, up, FLAT)
  const size = box ? frontSize(box, up) : { width: 0, height: 0 }
  return { width: Math.round(size.width), height: Math.round(size.height) }
}

/** What a slider's value reads as: the i18n key and the values it takes */
export function shapeReadout(
  key: ShapeControlKey,
  shape: PanelShape,
  front: { width: number; height: number },
): { key: string; values: Record<string, number> } {
  if (key === 'lean') return { key: FRONT_READOUT, values: front }
  const value = shape[key]
  return { key: SIGNED_READOUTS[key][direction(value)], values: { value: Math.abs(value) } }
}

function direction(value: number): 'in' | 'out' | 'flat' {
  if (value > 0) return 'out'
  if (value < 0) return 'in'
  return 'flat'
}
