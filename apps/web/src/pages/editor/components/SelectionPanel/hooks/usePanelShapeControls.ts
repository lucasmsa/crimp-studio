import { useEffect } from 'react'
import type { ChangeEvent, KeyboardEvent, PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { PANEL_SHAPE_CONTROLS, SHAPE_EDIT_KEYS } from '../config/panelShapeControls'
import type { ShapeControlKey } from '../config/panelShapeControls'
import { shapeControlValue, shapeFromControl } from '../utils/panelShapeControls'

const FLAT = { depth: 0, taper: 1, tilt: 0 }

/** A range gesture only changes preview state until release or keyboard keyup. */
export function usePanelShapeControls(faceId: string) {
  const { t } = useTranslation()
  const wall = useWallStore((state) => state.wall)
  const preview = useWallStore((state) => state.shapePreview)
  const current = wall.faces.byId[faceId]?.shape ?? FLAT
  const active = preview?.faceId === faceId ? preview : null
  const shape = active?.shape ?? current

  const begin = () => {
    const state = useWallStore.getState()
    if (state.shapePreview?.faceId !== faceId) state.beginShape(faceId)
  }
  const commit = () => useWallStore.getState().commitShape()
  const cancel = () => useWallStore.getState().cancelShape()
  const pointerDown = (event: PointerEvent<HTMLInputElement>) => {
    begin()
    if (event.pointerId !== undefined) event.currentTarget.setPointerCapture?.(event.pointerId)
  }
  const change = (key: ShapeControlKey) => (event: ChangeEvent<HTMLInputElement>) => {
    begin()
    const state = useWallStore.getState()
    const value = event.currentTarget.valueAsNumber
    if (!Number.isFinite(value) || !state.shapePreview) return
    state.previewShape(shapeFromControl(state.shapePreview.shape, key, value))
  }
  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      cancel()
    } else if (SHAPE_EDIT_KEYS.has(event.key)) begin()
  }
  const keyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (SHAPE_EDIT_KEYS.has(event.key)) commit()
  }

  useEffect(() => {
    const cancelOwnPreview = () => {
      const state = useWallStore.getState()
      if (state.shapePreview?.faceId === faceId) state.cancelShape()
    }
    window.addEventListener('blur', cancelOwnPreview)
    return () => {
      window.removeEventListener('blur', cancelOwnPreview)
      cancelOwnPreview()
    }
  }, [faceId])

  return {
    controls: PANEL_SHAPE_CONTROLS.map(({ unit, ...control }) => ({
      ...control,
      value: shapeControlValue(shape, control.key),
      label: t(`editor.shape.${control.key}`),
      readout: t(`editor.shape.units.${unit}`, { value: shapeControlValue(shape, control.key) }),
      disabled: control.key !== 'depth' && shape.depth === 0,
      onChange: change(control.key),
      onPointerDown: pointerDown,
      onPointerUp: commit,
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
      onBlur: cancel,
      onKeyDown: keyDown,
      onKeyUp: keyUp,
    })),
    invalid: Boolean(active && !active.clear),
    conflict: active && !active.clear ? t(`editor.shape.refusal.${active.reason}`, { defaultValue: t('editor.shape.refusal.overlap') }) : null,
  }
}
