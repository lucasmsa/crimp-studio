export const PANEL_SHAPE_CONTROLS = [
  { key: 'depth', min: -200, max: 200, step: 1, unit: 'cm' },
  { key: 'taper', min: 20, max: 150, step: 1, unit: 'percent' },
  { key: 'tilt', min: -60, max: 60, step: 1, unit: 'degrees' },
] as const

export type ShapeControlKey = (typeof PANEL_SHAPE_CONTROLS)[number]['key']

export const SHAPE_EDIT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown',
])
